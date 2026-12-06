/**
 * Players.gs
 * Player management CRUD, validation, and cascade cleanup.
 */

/**
 * Validates and normalizes player input fields.
 */
function validatePlayerInput_(payload) {
  const fullName = sanitizeString_(payload && payload.fullName, 80);
  const nickname = sanitizeString_(payload && payload.nickname, 40);
  const avatarUrl = sanitizeString_(payload && payload.avatarUrl, 500);
  const jerseyRaw = payload && payload.jerseyNumber;
  assert_(
    jerseyRaw !== '' && jerseyRaw !== null && jerseyRaw !== undefined,
    'Vui lòng nhập số áo (0–99).',
    400
  );
  const jerseyNumber = Number(jerseyRaw);
  const dateOfBirth = sanitizeString_(payload && payload.dateOfBirth, 20);
  const phone = sanitizeString_(payload && payload.phone, 25);
  const primaryPosition = sanitizeString_(payload && payload.primaryPosition, 10);
  const preferredFoot = sanitizeString_(payload && payload.preferredFoot, 20);
  const heightRaw = payload && payload.heightCm !== '' && payload.heightCm !== null && payload.heightCm !== undefined
    ? Number(payload.heightCm)
    : '';
  const joinedDate = sanitizeString_(payload && payload.joinedDate, 20) || nowIso_().slice(0, 10);
  const status = VALID_STATUSES.indexOf(payload && payload.status) !== -1 ? payload.status : 'Active';

  assert_(fullName.length >= 2, 'Họ và tên cầu thủ phải có ít nhất 2 ký tự.', 400);
  assert_(Number.isInteger(jerseyNumber) && jerseyNumber >= 0 && jerseyNumber <= 99, 'Số áo phải là số nguyên từ 0 đến 99.', 400);
  assert_(VALID_POSITIONS.indexOf(primaryPosition) !== -1, 'Vị trí chính không hợp lệ.', 400);
  assert_(VALID_FEET.indexOf(preferredFoot) !== -1, 'Chân thuận phải là Trái, Phải hoặc Hai chân.', 400);

  if (dateOfBirth) {
    assert_(isValidDateStr_(dateOfBirth), 'Ngày sinh không đúng định dạng YYYY-MM-DD.', 400);
  }
  if (joinedDate) {
    assert_(isValidDateStr_(joinedDate), 'Ngày tham gia không đúng định dạng YYYY-MM-DD.', 400);
  }
  if (heightRaw !== '') {
    assert_(Number.isFinite(heightRaw) && heightRaw >= 100 && heightRaw <= 230, 'Chiều cao phải nằm trong khoảng 100–230 cm.', 400);
  }
  if (avatarUrl) {
    assert_(/^https?:\/\/.+/i.test(avatarUrl), 'URL ảnh đại diện phải bắt đầu bằng http:// hoặc https://.', 400);
  }

  let secondaryArr = [];
  if (Array.isArray(payload && payload.secondaryPositions)) {
    secondaryArr = payload.secondaryPositions;
  } else if (typeof (payload && payload.secondaryPositions) === 'string') {
    secondaryArr = payload.secondaryPositions.split(',').map(function (s) { return s.trim(); });
  }
  secondaryArr = secondaryArr.filter(function (pos, idx, arr) {
    return pos && pos !== primaryPosition && VALID_POSITIONS.indexOf(pos) !== -1 && arr.indexOf(pos) === idx;
  });

  return {
    FullName: fullName,
    Nickname: nickname,
    AvatarUrl: avatarUrl,
    JerseyNumber: jerseyNumber,
    DateOfBirth: dateOfBirth,
    Phone: phone,
    PrimaryPosition: primaryPosition,
    SecondaryPositions: secondaryArr.join(', '),
    PreferredFoot: preferredFoot,
    HeightCm: heightRaw,
    JoinedDate: joinedDate,
    Status: status,
  };
}

/**
 * Formats a player row cleanly for API output.
 */
function formatPlayerRecord_(row) {
  const clean = cleanRecord_(row);
  clean.JerseyNumber = clean.JerseyNumber !== '' ? Number(clean.JerseyNumber) : '';
  clean.HeightCm = clean.HeightCm !== '' ? Number(clean.HeightCm) : '';
  clean.OverallRating = clean.OverallRating !== '' ? Number(clean.OverallRating) : 0;
  clean.DateOfBirth = clean.DateOfBirth ? String(clean.DateOfBirth).slice(0, 10) : '';
  clean.JoinedDate = clean.JoinedDate ? String(clean.JoinedDate).slice(0, 10) : '';
  return clean;
}

/**
 * Lists all players sorted by JerseyNumber then FullName.
 */
function handleListPlayers_() {
  const rows = readSheetBatch_('Players').rows.map(formatPlayerRecord_);
  rows.sort(function (a, b) {
    if (a.Status !== b.Status) return a.Status === 'Active' ? -1 : 1;
    const jA = a.JerseyNumber === '' ? 999 : Number(a.JerseyNumber);
    const jB = b.JerseyNumber === '' ? 999 : Number(b.JerseyNumber);
    if (jA !== jB) return jA - jB;
    return String(a.FullName).localeCompare(String(b.FullName), 'vi');
  });
  return rows;
}

/**
 * Admin: Creates a new player.
 */
function handleCreatePlayer_(authUser, payload) {
  assert_(authUser.Role === 'Admin', 'Chỉ Admin mới có quyền thêm cầu thủ.', 403);
  const valid = validatePlayerInput_(payload);

  return withWriteLock_(function () {
    const now = nowIso_();
    const playerObj = Object.assign(
      {
        PlayerID: generateId_('PLY'),
        OverallRating: 0,
        CreatedAt: now,
        UpdatedAt: now,
      },
      valid
    );
    insertRowsBatch_('Players', [playerObj]);
    return formatPlayerRecord_(playerObj);
  });
}

/**
 * Admin: Updates an existing player.
 */
function handleUpdatePlayer_(authUser, payload) {
  assert_(authUser.Role === 'Admin', 'Chỉ Admin mới có quyền sửa thông tin cầu thủ.', 403);
  const playerId = sanitizeString_(payload && payload.playerId, 40);
  assert_(playerId, 'Thiếu PlayerID.', 400);
  const valid = validatePlayerInput_(payload);

  return withWriteLock_(function () {
    const updated = updateRowById_('Players', 'PlayerID', playerId, function (row) {
      const next = Object.assign(row, valid);
      next.UpdatedAt = nowIso_();
      return next;
    });

    // If primary position changed, recalculate player's Overall in case position weights differ
    const ratings = readSheetBatch_('PlayerRatings').rows;
    const playerRating = ratings.find(function (r) {
      return String(r.PlayerID) === playerId;
    });
    if (playerRating) {
      const weights = getPositionWeights_();
      const newOverall = computeOverallScore_(playerRating, updated.PrimaryPosition, weights);
      updateRowById_('PlayerRatings', 'RatingID', playerRating.RatingID, function (r) {
        r.Overall = newOverall;
        return r;
      });
      updated.OverallRating = newOverall;
      updateRowById_('Players', 'PlayerID', playerId, function (p) {
        p.OverallRating = newOverall;
        return p;
      });
    }

    return formatPlayerRecord_(updated);
  });
}

/**
 * Admin: Deletes a player and cleans up PlayerRatings, LineupPlayers, and Users links.
 */
function handleDeletePlayer_(authUser, payload) {
  assert_(authUser.Role === 'Admin', 'Chỉ Admin mới có quyền xóa cầu thủ.', 403);
  const playerId = sanitizeString_(payload && payload.playerId, 40);
  assert_(playerId, 'Thiếu PlayerID.', 400);

  return withWriteLock_(function () {
    const players = readSheetBatch_('Players').rows;
    const exists = players.some(function (p) {
      return String(p.PlayerID) === playerId;
    });
    assert_(exists, 'Không tìm thấy cầu thủ cần xóa.', 404);

    rewriteSheetRows_('Players', function (rows) {
      return rows.filter(function (r) {
        return String(r.PlayerID) !== playerId;
      });
    });

    rewriteSheetRows_('PlayerRatings', function (rows) {
      return rows.filter(function (r) {
        return String(r.PlayerID) !== playerId;
      });
    });

    rewriteSheetRows_('LineupPlayers', function (rows) {
      return rows.filter(function (r) {
        return String(r.PlayerID) !== playerId;
      });
    });

    rewriteSheetRows_('Users', function (rows) {
      return rows.map(function (u) {
        if (String(u.PlayerID) === playerId) {
          u.PlayerID = '';
          u.UpdatedAt = nowIso_();
        }
        return u;
      });
    });

    return { deleted: true, playerId: playerId };
  });
}
