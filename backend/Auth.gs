/**
 * Auth.gs
 * Authentication, signed token verification, initial Admin setup,
 * and Admin-only User account management.
 */

/**
 * Returns whether the system has zero users and needs initial Admin setup.
 */
function handleSetupStatus_() {
  const users = readSheetBatch_('Users').rows;
  return {
    needsSetup: users.length === 0,
    totalUsers: users.length,
  };
}

/**
 * Creates the very first Admin account. Permanently disabled once any user exists.
 */
function handleSetupInitialAdmin_(payload) {
  const username = sanitizeString_(payload && payload.username, 40).toLowerCase();
  const password = payload && payload.password ? String(payload.password) : '';

  assert_(/^[a-z0-9_.-]{3,30}$/.test(username), 'Username dài 3–30 ký tự, chỉ gồm chữ thường, số, ., _, -.', 400);
  assert_(password.length >= 6, 'Mật khẩu phải có ít nhất 6 ký tự.', 400);

  return withWriteLock_(function () {
    const existing = readSheetBatch_('Users').rows;
    assert_(existing.length === 0, 'Hệ thống đã được khởi tạo Admin trước đó.', 403);

    const now = nowIso_();
    const userObj = {
      UserID: generateId_('USR'),
      Username: username,
      PasswordHash: hashPassword_(password),
      Role: 'Admin',
      PlayerID: '',
      AccountStatus: 'Active',
      TokenVersion: '1',
      CreatedAt: now,
      UpdatedAt: now,
    };
    insertRowsBatch_('Users', [userObj]);

    const token = signToken_({
      sub: userObj.UserID,
      usr: userObj.Username,
      role: userObj.Role,
      tv: userObj.TokenVersion,
    });

    return {
      token: token,
      user: sanitizeUserForClient_(userObj),
    };
  });
}

/**
 * Convenience helper runnable from Apps Script Editor or setup script
 * when passing username and password explicitly.
 */
function createInitialAdmin(username, password) {
  if (!username || !password) {
    throw new Error('Vui lòng truyền username và password: createInitialAdmin("admin", "MatKhauManh123")');
  }
  return handleSetupInitialAdmin_({ username: username, password: password });
}

/**
 * Public 0-argument helper runnable directly from the Google Apps Script Editor dropdown.
 * Reads INIT_ADMIN_USERNAME and INIT_ADMIN_PASSWORD from Script Properties,
 * creates the first Admin, and immediately deletes INIT_ADMIN_PASSWORD.
 */
function createInitialAdminFromProperties() {
  const props = PropertiesService.getScriptProperties();
  const username = props.getProperty('INIT_ADMIN_USERNAME');
  const password = props.getProperty('INIT_ADMIN_PASSWORD');
  if (!username || !password) {
    throw new Error('Hãy thêm INIT_ADMIN_USERNAME và INIT_ADMIN_PASSWORD vào Script Properties trước khi chạy hàm này.');
  }
  try {
    return handleSetupInitialAdmin_({ username: username, password: password });
  } finally {
    props.deleteProperty('INIT_ADMIN_PASSWORD');
    props.deleteProperty('INIT_ADMIN_USERNAME');
  }
}

/**
 * Authenticates username + password and issues a signed HMAC token.
 */
function handleLogin_(payload) {
  const username = sanitizeString_(payload && payload.username, 40).toLowerCase();
  const password = payload && payload.password ? String(payload.password) : '';

  assert_(username && password, 'Vui lòng nhập đầy đủ tên đăng nhập và mật khẩu.', 400);

  const users = readSheetBatch_('Users').rows;
  const user = users.find(function (u) {
    return String(u.Username).toLowerCase() === username;
  });

  assert_(user && verifyPassword_(password, user.PasswordHash), 'Tên đăng nhập hoặc mật khẩu không đúng.', 401);
  assert_(user.AccountStatus === 'Active', 'Tài khoản của bạn đã bị khóa. Vui lòng liên hệ Admin.', 403);

  const token = signToken_({
    sub: user.UserID,
    usr: user.Username,
    role: user.Role,
    tv: String(user.TokenVersion || '1'),
  });

  return {
    token: token,
    user: sanitizeUserForClient_(user),
  };
}

/**
 * Invalidates all currently issued tokens for the authenticated user by incrementing TokenVersion.
 */
function handleLogout_(authUser) {
  return withWriteLock_(function () {
    updateRowById_('Users', 'UserID', authUser.UserID, function (row) {
      const nextVer = (Number(row.TokenVersion) || 1) + 1;
      row.TokenVersion = String(nextVer);
      row.UpdatedAt = nowIso_();
      return row;
    });
    return { loggedOut: true };
  });
}

/**
 * Verifies request token against signature, expiry, and latest Users row in Google Sheets.
 * Enforces AccountStatus and current Role on every request.
 */
function authenticateRequest_(token, requiredRole) {
  const claims = verifyToken_(token);
  assert_(claims, 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn. Vui lòng đăng nhập lại.', 401);

  const users = readSheetBatch_('Users').rows;
  const user = users.find(function (u) {
    return String(u.UserID) === String(claims.sub);
  });

  assert_(user, 'Tài khoản không tồn tại.', 401);
  assert_(user.AccountStatus === 'Active', 'Tài khoản đã bị khóa.', 403);
  assert_(String(user.TokenVersion || '1') === String(claims.tv || '1'), 'Phiên đăng nhập đã bị thu hồi.', 401);

  if (requiredRole && user.Role !== requiredRole) {
    throw new AppError('Bạn không có quyền thực hiện thao tác này (yêu cầu quyền Admin).', 403);
  }

  return sanitizeUserForClient_(user);
}

/**
 * Strips PasswordHash before returning user data.
 */
function sanitizeUserForClient_(user) {
  return {
    UserID: String(user.UserID),
    Username: String(user.Username),
    Role: String(user.Role),
    PlayerID: String(user.PlayerID || ''),
    AccountStatus: String(user.AccountStatus),
    CreatedAt: String(user.CreatedAt || ''),
    UpdatedAt: String(user.UpdatedAt || ''),
  };
}

/**
 * Admin: Lists all accounts (never returning PasswordHash) enriched with linked player name.
 */
function handleListUsers_(authUser) {
  assert_(authUser.Role === 'Admin', 'Chỉ Admin mới có quyền xem danh sách tài khoản.', 403);
  const users = readSheetBatch_('Users').rows;
  const players = readSheetBatch_('Players').rows;
  const playerMap = {};
  players.forEach(function (p) {
    playerMap[p.PlayerID] = p.FullName + (p.JerseyNumber !== '' ? ` (#${p.JerseyNumber})` : '');
  });

  return users.map(function (u) {
    const clean = sanitizeUserForClient_(u);
    clean.PlayerName = u.PlayerID ? playerMap[u.PlayerID] || '' : '';
    return clean;
  });
}

/**
 * Admin: Creates a new Member or Admin account.
 */
function handleCreateUser_(authUser, payload) {
  assert_(authUser.Role === 'Admin', 'Chỉ Admin mới có quyền tạo tài khoản.', 403);
  const username = sanitizeString_(payload && payload.username, 40).toLowerCase();
  const password = payload && payload.password ? String(payload.password) : '';
  const role = VALID_ROLES.indexOf(payload && payload.role) !== -1 ? payload.role : 'Member';
  const playerId = sanitizeString_(payload && payload.playerId, 40);
  const status = VALID_STATUSES.indexOf(payload && payload.status) !== -1 ? payload.status : 'Active';

  assert_(/^[a-z0-9_.-]{3,30}$/.test(username), 'Username dài 3–30 ký tự, chỉ gồm chữ thường, số, ., _, -.', 400);
  assert_(password.length >= 6, 'Mật khẩu phải có ít nhất 6 ký tự.', 400);

  return withWriteLock_(function () {
    const users = readSheetBatch_('Users').rows;
    const dup = users.some(function (u) {
      return String(u.Username).toLowerCase() === username;
    });
    assert_(!dup, `Tên đăng nhập "${username}" đã tồn tại.`, 409);

    if (playerId) {
      const players = readSheetBatch_('Players').rows;
      const foundPlayer = players.some(function (p) {
        return String(p.PlayerID) === playerId;
      });
      assert_(foundPlayer, 'Cầu thủ liên kết không tồn tại.', 400);
    }

    const now = nowIso_();
    const userObj = {
      UserID: generateId_('USR'),
      Username: username,
      PasswordHash: hashPassword_(password),
      Role: role,
      PlayerID: playerId,
      AccountStatus: status,
      TokenVersion: '1',
      CreatedAt: now,
      UpdatedAt: now,
    };
    insertRowsBatch_('Users', [userObj]);
    return sanitizeUserForClient_(userObj);
  });
}

/**
 * Admin: Updates user role, linked player, status (Active/Inactive), or resets password.
 */
function handleUpdateUser_(authUser, payload) {
  assert_(authUser.Role === 'Admin', 'Chỉ Admin mới có quyền cập nhật tài khoản.', 403);
  const userId = sanitizeString_(payload && payload.userId, 40);
  assert_(userId, 'Thiếu UserID.', 400);

  return withWriteLock_(function () {
    const users = readSheetBatch_('Users').rows;
    const target = users.find(function (u) {
      return String(u.UserID) === userId;
    });
    assert_(target, 'Không tìm thấy tài khoản.', 404);

    if (payload.role !== undefined) {
      assert_(VALID_ROLES.indexOf(payload.role) !== -1, 'Vai trò không hợp lệ.', 400);
      // Prevent demoting the last active Admin
      if (target.Role === 'Admin' && payload.role !== 'Admin') {
        const otherActiveAdmins = users.filter(function (u) {
          return u.UserID !== userId && u.Role === 'Admin' && u.AccountStatus === 'Active';
        });
        assert_(otherActiveAdmins.length > 0, 'Không thể hạ quyền Admin hoạt động cuối cùng.', 400);
      }
    }

    if (payload.accountStatus !== undefined) {
      assert_(VALID_STATUSES.indexOf(payload.accountStatus) !== -1, 'Trạng thái tài khoản không hợp lệ.', 400);
      if (target.UserID === authUser.UserID && payload.accountStatus !== 'Active') {
        throw new AppError('Không thể tự khóa tài khoản đang đăng nhập.', 400);
      }
    }

    if (payload.playerId !== undefined && payload.playerId !== '') {
      const players = readSheetBatch_('Players').rows;
      const exists = players.some(function (p) {
        return String(p.PlayerID) === String(payload.playerId);
      });
      assert_(exists, 'Cầu thủ liên kết không tồn tại.', 400);
    }

    const updated = updateRowById_('Users', 'UserID', userId, function (row) {
      if (payload.role !== undefined) row.Role = payload.role;
      if (payload.playerId !== undefined) row.PlayerID = sanitizeString_(payload.playerId, 40);
      if (payload.accountStatus !== undefined) row.AccountStatus = payload.accountStatus;
      if (payload.newPassword && String(payload.newPassword).length > 0) {
        assert_(String(payload.newPassword).length >= 6, 'Mật khẩu mới phải có ít nhất 6 ký tự.', 400);
        row.PasswordHash = hashPassword_(String(payload.newPassword));
        row.TokenVersion = String((Number(row.TokenVersion) || 1) + 1);
      }
      row.UpdatedAt = nowIso_();
      return row;
    });

    return sanitizeUserForClient_(updated);
  });
}

