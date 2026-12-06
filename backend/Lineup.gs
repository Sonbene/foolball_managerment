/**
 * Lineup.gs
 * 7-a-side pitch lineup management (2-3-1, 3-2-1, 2-1-2-1, 3-1-2).
 * Enforces no duplicate players per lineup and batch persistence.
 */

/**
 * Lists all saved lineups enriched with their Starters and Subs.
 */
function handleListLineups_() {
  const lineups = readSheetBatch_('Lineups').rows.map(cleanRecord_);
  const lpRows = readSheetBatch_('LineupPlayers').rows.map(cleanRecord_);
  const players = readSheetBatch_('Players').rows.map(formatPlayerRecord_);

  const playerMap = {};
  players.forEach(function (p) {
    playerMap[p.PlayerID] = p;
  });

  const slotsByLineup = {};
  lpRows.forEach(function (lp) {
    const lid = String(lp.LineupID);
    if (!slotsByLineup[lid]) {
      slotsByLineup[lid] = { starters: [], subs: [] };
    }
    const player = playerMap[String(lp.PlayerID)] || null;
    const item = {
      LineupPlayerID: lp.LineupPlayerID,
      PlayerID: String(lp.PlayerID),
      SlotKey: String(lp.SlotKey),
      RoleType: String(lp.RoleType),
      PositionLabel: String(lp.PositionLabel),
      PosX: Number(lp.PosX) || 0,
      PosY: Number(lp.PosY) || 0,
      Player: player,
    };
    if (lp.RoleType === 'Sub') {
      slotsByLineup[lid].subs.push(item);
    } else {
      slotsByLineup[lid].starters.push(item);
    }
  });

  const result = lineups.map(function (l) {
    const lid = String(l.LineupID);
    const attached = slotsByLineup[lid] || { starters: [], subs: [] };
    return {
      LineupID: lid,
      Name: String(l.Name),
      Formation: String(l.Formation),
      IsActive: String(l.IsActive).toLowerCase() === 'true' || l.IsActive === true,
      Notes: String(l.Notes || ''),
      CreatedBy: String(l.CreatedBy || ''),
      CreatedAt: String(l.CreatedAt || ''),
      UpdatedAt: String(l.UpdatedAt || ''),
      Starters: attached.starters,
      Subs: attached.subs,
    };
  });

  result.sort(function (a, b) {
    if (a.IsActive !== b.IsActive) return a.IsActive ? -1 : 1;
    return String(b.UpdatedAt).localeCompare(String(a.UpdatedAt));
  });

  return result;
}

/**
 * Admin: Creates or updates a 7-a-side lineup with Starters and Subs.
 */
function handleSaveLineup_(authUser, payload) {
  assert_(authUser.Role === 'Admin', 'Chỉ Admin mới có quyền lưu đội hình.', 403);

  const lineupId = sanitizeString_(payload && payload.lineupId, 40);
  const name = sanitizeString_(payload && payload.name, 80);
  const formation = sanitizeString_(payload && payload.formation, 20);
  const notes = sanitizeString_(payload && payload.notes, 500);
  const setAsActive = Boolean(payload && payload.isActive);
  const starters = Array.isArray(payload && payload.starters) ? payload.starters : [];
  const subs = Array.isArray(payload && payload.subs) ? payload.subs : [];

  assert_(name.length >= 2, 'Tên đội hình phải có ít nhất 2 ký tự.', 400);
  assert_(VALID_FORMATIONS.indexOf(formation) !== -1, 'Sơ đồ đội hình không hợp lệ (2-3-1, 3-2-1, 2-1-2-1, 3-1-2).', 400);
  assert_(starters.length <= 7, 'Đội hình sân 7 tối đa 7 cầu thủ đá chính.', 400);

  return withWriteLock_(function () {
    const players = readSheetBatch_('Players').rows;
    const validPlayerIds = {};
    players.forEach(function (p) {
      validPlayerIds[String(p.PlayerID)] = true;
    });

    // Enforce unique player IDs across both starters and subs
    const seenPlayers = {};
    const seenSlots = {};
    const newLpRows = [];

    starters.forEach(function (s) {
      const pid = sanitizeString_(s.playerId, 40);
      const slotKey = sanitizeString_(s.slotKey, 20);
      const posLabel = sanitizeString_(s.positionLabel, 15) || 'POS';
      const posX = Number(s.posX);
      const posY = Number(s.posY);

      assert_(pid && validPlayerIds[pid], `Cầu thủ ${pid} không tồn tại.`, 400);
      assert_(slotKey, 'Thiếu mã vị trí trên sân.', 400);
      assert_(!seenSlots[slotKey], `Vị trí ${slotKey} bị trùng lặp.`, 400);
      assert_(!seenPlayers[pid], 'Một cầu thủ không thể xuất hiện ở hai vị trí cùng lúc.', 400);

      seenSlots[slotKey] = true;
      seenPlayers[pid] = true;

      newLpRows.push({
        LineupPlayerID: generateId_('LP'),
        LineupID: '', // filled below
        PlayerID: pid,
        SlotKey: slotKey,
        RoleType: 'Starter',
        PositionLabel: posLabel,
        PosX: Number.isFinite(posX) ? posX : 50,
        PosY: Number.isFinite(posY) ? posY : 50,
      });
    });

    subs.forEach(function (sub, idx) {
      const pid = sanitizeString_(sub.playerId, 40);
      assert_(pid && validPlayerIds[pid], `Cầu thủ dự bị ${pid} không tồn tại.`, 400);
      assert_(!seenPlayers[pid], 'Cầu thủ đã có mặt trong đội hình, không thể thêm trùng vào dự bị.', 400);
      seenPlayers[pid] = true;

      newLpRows.push({
        LineupPlayerID: generateId_('LP'),
        LineupID: '',
        PlayerID: pid,
        SlotKey: sanitizeString_(sub.slotKey, 20) || `SUB${idx + 1}`,
        RoleType: 'Sub',
        PositionLabel: 'SUB',
        PosX: 0,
        PosY: 0,
      });
    });

    const now = nowIso_();
    let targetId = lineupId;

    if (lineupId) {
      const existingLineups = readSheetBatch_('Lineups').rows;
      const found = existingLineups.some(function (l) {
        return String(l.LineupID) === lineupId;
      });
      assert_(found, 'Không tìm thấy đội hình cần chỉnh sửa.', 404);

      rewriteSheetRows_('Lineups', function (rows) {
        return rows.map(function (r) {
          if (String(r.LineupID) === lineupId) {
            r.Name = name;
            r.Formation = formation;
            r.Notes = notes;
            if (setAsActive) r.IsActive = 'true';
            r.UpdatedAt = now;
          } else if (setAsActive) {
            r.IsActive = 'false';
          }
          return r;
        });
      });
    } else {
      targetId = generateId_('LNP');
      const existingLineups = readSheetBatch_('Lineups').rows;
      const shouldBeActive = setAsActive || existingLineups.length === 0;

      if (shouldBeActive && existingLineups.length > 0) {
        rewriteSheetRows_('Lineups', function (rows) {
          return rows.map(function (r) {
            r.IsActive = 'false';
            return r;
          });
        });
      }

      insertRowsBatch_('Lineups', [
        {
          LineupID: targetId,
          Name: name,
          Formation: formation,
          IsActive: shouldBeActive ? 'true' : 'false',
          Notes: notes,
          CreatedBy: authUser.Username,
          CreatedAt: now,
          UpdatedAt: now,
        },
      ]);
    }

    newLpRows.forEach(function (r) {
      r.LineupID = targetId;
    });

    rewriteSheetRows_('LineupPlayers', function (rows) {
      const remaining = rows.filter(function (r) {
        return String(r.LineupID) !== targetId;
      });
      return remaining.concat(newLpRows);
    });

    const all = handleListLineups_();
    return all.find(function (l) {
      return l.LineupID === targetId;
    });
  });
}

/**
 * Admin: Sets a specific lineup as the currently active team lineup.
 */
function handleSetActiveLineup_(authUser, payload) {
  assert_(authUser.Role === 'Admin', 'Chỉ Admin mới có quyền chọn đội hình sử dụng.', 403);
  const lineupId = sanitizeString_(payload && payload.lineupId, 40);
  assert_(lineupId, 'Thiếu LineupID.', 400);

  return withWriteLock_(function () {
    const lineups = readSheetBatch_('Lineups').rows;
    const found = lineups.some(function (l) {
      return String(l.LineupID) === lineupId;
    });
    assert_(found, 'Không tìm thấy đội hình.', 404);

    const now = nowIso_();
    rewriteSheetRows_('Lineups', function (rows) {
      return rows.map(function (r) {
        if (String(r.LineupID) === lineupId) {
          r.IsActive = 'true';
          r.UpdatedAt = now;
        } else {
          r.IsActive = 'false';
        }
        return r;
      });
    });

    return { activeLineupId: lineupId };
  });
}

/**
 * Admin: Deletes a saved lineup and its LineupPlayers entries.
 */
function handleDeleteLineup_(authUser, payload) {
  assert_(authUser.Role === 'Admin', 'Chỉ Admin mới có quyền xóa đội hình.', 403);
  const lineupId = sanitizeString_(payload && payload.lineupId, 40);
  assert_(lineupId, 'Thiếu LineupID.', 400);

  return withWriteLock_(function () {
    const lineups = readSheetBatch_('Lineups').rows;
    const exists = lineups.some(function (l) {
      return String(l.LineupID) === lineupId;
    });
    assert_(exists, 'Không tìm thấy đội hình cần xóa.', 404);

    rewriteSheetRows_('Lineups', function (rows) {
      const filtered = rows.filter(function (r) {
        return String(r.LineupID) !== lineupId;
      });
      const hasActive = filtered.some(function (r) {
        return String(r.IsActive).toLowerCase() === 'true' || r.IsActive === true;
      });
      if (!hasActive && filtered.length > 0) {
        filtered[0].IsActive = 'true';
      }
      return filtered;
    });

    rewriteSheetRows_('LineupPlayers', function (rows) {
      return rows.filter(function (r) {
        return String(r.LineupID) !== lineupId;
      });
    });

    return { deleted: true, lineupId: lineupId };
  });
}

