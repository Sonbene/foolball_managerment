/**
 * Ranking.gs
 * 7-criteria player evaluation, Overall score calculation (0-100)
 * with configurable position weights, and team leaderboard.
 */

/**
 * Loads positionWeights map from Settings with fallback to equal weights.
 */
function getPositionWeights_() {
  const settingsRows = readSheetBatch_('Settings').rows;
  const row = settingsRows.find(function (s) {
    return String(s.Key) === 'positionWeights';
  });
  const parsed = row ? safeJsonParse_(String(row.Value), null) : null;
  if (!parsed || typeof parsed !== 'object') {
    return DEFAULT_POSITION_WEIGHTS;
  }
  return parsed;
}

/**
 * Computes Overall score (0..100) from 7 criteria (1..10).
 * Default formula when weights are equal:
 *   Overall = (Speed + Shooting + Passing + Dribbling + Defending + Physical + Teamwork) / 7 * 10
 */
function computeOverallScore_(scores, primaryPosition, weightsByPos) {
  const posWeights = (weightsByPos && weightsByPos[primaryPosition]) || {};
  let weightedSum = 0;
  let weightTotal = 0;

  RATING_CRITERIA.forEach(function (key) {
    const score = Number(scores[key]) || 0;
    const wRaw = Number(posWeights[key]);
    const weight = Number.isFinite(wRaw) && wRaw > 0 ? wRaw : 1;
    weightedSum += score * weight;
    weightTotal += weight;
  });

  if (weightTotal <= 0) return 0;
  const rawOverall = (weightedSum / weightTotal) * 10;
  return Math.round(rawOverall * 10) / 10;
}

/**
 * Returns full leaderboard joining Players and PlayerRatings, sorted by Overall desc.
 */
function handleListRanking_() {
  const players = readSheetBatch_('Players').rows.map(formatPlayerRecord_);
  const ratings = readSheetBatch_('PlayerRatings').rows;

  const ratingByPlayer = {};
  ratings.forEach(function (r) {
    ratingByPlayer[String(r.PlayerID)] = cleanRecord_(r);
  });

  const combined = players.map(function (p) {
    const r = ratingByPlayer[p.PlayerID];
    const hasRating = Boolean(r);
    const stats = {
      Speed: hasRating ? Number(r.Speed) : 0,
      Shooting: hasRating ? Number(r.Shooting) : 0,
      Passing: hasRating ? Number(r.Passing) : 0,
      Dribbling: hasRating ? Number(r.Dribbling) : 0,
      Defending: hasRating ? Number(r.Defending) : 0,
      Physical: hasRating ? Number(r.Physical) : 0,
      Teamwork: hasRating ? Number(r.Teamwork) : 0,
    };
    const overall = hasRating ? Number(r.Overall) : 0;

    return {
      PlayerID: p.PlayerID,
      FullName: p.FullName,
      Nickname: p.Nickname,
      AvatarUrl: p.AvatarUrl,
      JerseyNumber: p.JerseyNumber,
      PrimaryPosition: p.PrimaryPosition,
      SecondaryPositions: p.SecondaryPositions,
      Status: p.Status,
      HasRating: hasRating,
      RatingID: hasRating ? r.RatingID : '',
      Overall: overall,
      Stats: stats,
      UpdatedBy: hasRating ? r.UpdatedBy : '',
      UpdatedAt: hasRating ? r.UpdatedAt : '',
    };
  });

  combined.sort(function (a, b) {
    if (b.Overall !== a.Overall) return b.Overall - a.Overall;
    if (a.Status !== b.Status) return a.Status === 'Active' ? -1 : 1;
    return String(a.FullName).localeCompare(String(b.FullName), 'vi');
  });

  // Assign dense/standard rank numbers
  let currentRank = 0;
  let lastOverall = null;
  combined.forEach(function (item, idx) {
    if (!item.HasRating) {
      item.Rank = null;
      return;
    }
    if (item.Overall !== lastOverall) {
      currentRank = idx + 1;
      lastOverall = item.Overall;
    }
    item.Rank = currentRank;
  });

  return combined;
}

/**
 * Admin: Creates or updates a player's 7 rating criteria and syncs OverallRating.
 */
function handleUpdateRating_(authUser, payload) {
  assert_(authUser.Role === 'Admin', 'Chỉ Admin mới có quyền cập nhật điểm đánh giá.', 403);
  const playerId = sanitizeString_(payload && payload.playerId, 40);
  assert_(playerId, 'Thiếu PlayerID.', 400);

  const scores = {};
  RATING_CRITERIA.forEach(function (key) {
    const val = Number(payload && payload.stats ? payload.stats[key] : payload[key]);
    assert_(
      Number.isFinite(val) && val >= 1 && val <= 10,
      `Tiêu chí ${key} phải có giá trị từ 1 đến 10.`,
      400
    );
    scores[key] = Math.round(val * 10) / 10;
  });

  return withWriteLock_(function () {
    const players = readSheetBatch_('Players').rows;
    const player = players.find(function (p) {
      return String(p.PlayerID) === playerId;
    });
    assert_(player, 'Không tìm thấy cầu thủ.', 404);

    const weights = getPositionWeights_();
    const overall = computeOverallScore_(scores, player.PrimaryPosition, weights);
    const now = nowIso_();

    const ratings = readSheetBatch_('PlayerRatings').rows;
    const existing = ratings.find(function (r) {
      return String(r.PlayerID) === playerId;
    });

    let savedRating;
    if (existing) {
      savedRating = updateRowById_('PlayerRatings', 'RatingID', existing.RatingID, function (row) {
        RATING_CRITERIA.forEach(function (k) {
          row[k] = scores[k];
        });
        row.Overall = overall;
        row.UpdatedBy = authUser.Username;
        row.UpdatedAt = now;
        return row;
      });
    } else {
      savedRating = Object.assign(
        {
          RatingID: generateId_('RAT'),
          PlayerID: playerId,
          Overall: overall,
          UpdatedBy: authUser.Username,
          UpdatedAt: now,
        },
        scores
      );
      insertRowsBatch_('PlayerRatings', [savedRating]);
    }

    updateRowById_('Players', 'PlayerID', playerId, function (p) {
      p.OverallRating = overall;
      p.UpdatedAt = now;
      return p;
    });

    return {
      RatingID: savedRating.RatingID,
      PlayerID: playerId,
      Overall: overall,
      Stats: scores,
      UpdatedBy: authUser.Username,
      UpdatedAt: now,
    };
  });
}

/**
 * Recalculates all existing player ratings using current positionWeights in Settings.
 */
function recalculateAllOveralls_(weights) {
  const players = readSheetBatch_('Players').rows;
  const posByPlayer = {};
  players.forEach(function (p) {
    posByPlayer[String(p.PlayerID)] = p.PrimaryPosition;
  });

  const overallByPlayer = {};
  rewriteSheetRows_('PlayerRatings', function (rows) {
    return rows.map(function (r) {
      const pos = posByPlayer[String(r.PlayerID)] || 'CM';
      const nextOverall = computeOverallScore_(r, pos, weights);
      r.Overall = nextOverall;
      overallByPlayer[String(r.PlayerID)] = nextOverall;
      return r;
    });
  });

  rewriteSheetRows_('Players', function (rows) {
    return rows.map(function (p) {
      if (overallByPlayer[String(p.PlayerID)] !== undefined) {
        p.OverallRating = overallByPlayer[String(p.PlayerID)];
      }
      return p;
    });
  });
}

