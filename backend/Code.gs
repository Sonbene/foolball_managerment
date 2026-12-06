/**
 * Code.gs
 * HTTP Entry Points (doGet / doPost), API Router,
 * Dashboard Aggregation, and Team Settings Management.
 */

/**
 * Health check endpoint for GET requests.
 */
function doGet() {
  try {
    ensureDatabaseInitialized_();
    return jsonResponse_(true, {
      service: 'Football Team Manager API',
      status: 'online',
    });
  } catch (err) {
    return jsonResponse_(false, null, err.message, err.code || 500);
  }
}

/**
 * Main API endpoint for POST requests.
 * Accepts text/plain JSON body to avoid CORS preflight in browsers.
 */
function doPost(e) {
  try {
    ensureDatabaseInitialized_();
    const rawBody = e && e.postData && e.postData.contents ? e.postData.contents : '{}';
    let req;
    try {
      req = JSON.parse(rawBody);
    } catch (parseErr) {
      throw new AppError('Payload JSON không hợp lệ.', 400);
    }

    const action = sanitizeString_(req && req.action, 60);
    const token = sanitizeString_(req && req.token, 1000);
    const payload = req && req.payload ? req.payload : {};

    assert_(action, 'Thiếu tham số action.', 400);

    const data = dispatchAction_(action, token, payload);
    return jsonResponse_(true, data, null, 200);
  } catch (err) {
    const code = err instanceof AppError ? err.code : 500;
    return jsonResponse_(false, null, err.message || 'Lỗi máy chủ nội bộ.', code);
  }
}

/**
 * Routes action strings to domain handlers with strict backend auth & RBAC checks.
 */
function dispatchAction_(action, token, payload) {
  // Public endpoints
  if (action === 'auth.setupStatus') {
    return handleSetupStatus_();
  }
  if (action === 'auth.setupInitialAdmin') {
    return handleSetupInitialAdmin_(payload);
  }
  if (action === 'auth.login') {
    return handleLogin_(payload);
  }

  // Authenticated endpoints
  const authUser = authenticateRequest_(token);

  switch (action) {
    case 'auth.logout':
      return handleLogout_(authUser);
    case 'auth.me':
      return {
        user: authUser,
        settings: handleGetSettings_(),
      };

    // Users (Admin enforced inside handlers)
    case 'users.list':
      return handleListUsers_(authUser);
    case 'users.create':
      return handleCreateUser_(authUser, payload);
    case 'users.update':
      return handleUpdateUser_(authUser, payload);

    // Dashboard
    case 'dashboard.get':
      return handleGetDashboard_();

    // Players
    case 'players.list':
      return handleListPlayers_();
    case 'players.create':
      return handleCreatePlayer_(authUser, payload);
    case 'players.update':
      return handleUpdatePlayer_(authUser, payload);
    case 'players.delete':
      return handleDeletePlayer_(authUser, payload);

    // Ranking
    case 'ranking.list':
      return handleListRanking_();
    case 'ranking.update':
      return handleUpdateRating_(authUser, payload);

    // Lineups
    case 'lineups.list':
      return handleListLineups_();
    case 'lineups.save':
      return handleSaveLineup_(authUser, payload);
    case 'lineups.setActive':
      return handleSetActiveLineup_(authUser, payload);
    case 'lineups.delete':
      return handleDeleteLineup_(authUser, payload);

    // Finance
    case 'finance.list':
      return handleListFinance_();
    case 'finance.create':
      return handleCreateTransaction_(authUser, payload);
    case 'finance.update':
      return handleUpdateTransaction_(authUser, payload);
    case 'finance.cancel':
      return handleCancelTransaction_(authUser, payload);

    // Settings
    case 'settings.get':
      return handleGetSettings_();
    case 'settings.update':
      return handleUpdateSettings_(authUser, payload);

    default:
      throw new AppError(`Action "${action}" không được hỗ trợ.`, 404);
  }
}

/**
 * Reads Settings sheet into a structured object.
 */
function handleGetSettings_() {
  const rows = readSheetBatch_('Settings').rows;
  const map = {};
  rows.forEach(function (r) {
    map[String(r.Key)] = String(r.Value || '');
  });

  const weights = safeJsonParse_(map.positionWeights, DEFAULT_POSITION_WEIGHTS);
  return {
    teamName: map.teamName || 'FC Phong Trào 7x',
    teamLogoUrl: map.teamLogoUrl || '',
    homePitch: map.homePitch || '',
    teamDescription: map.teamDescription || '',
    foundedYear: map.foundedYear || '',
    positionWeights: weights,
  };
}

/**
 * Admin: Updates team settings and optionally recalculates rankings if positionWeights changed.
 */
function handleUpdateSettings_(authUser, payload) {
  assert_(authUser.Role === 'Admin', 'Chỉ Admin mới có quyền cập nhật cài đặt đội bóng.', 403);

  const teamName = sanitizeString_(payload && payload.teamName, 80);
  const teamLogoUrl = sanitizeString_(payload && payload.teamLogoUrl, 500);
  const homePitch = sanitizeString_(payload && payload.homePitch, 120);
  const teamDescription = sanitizeString_(payload && payload.teamDescription, 300);
  const foundedYear = sanitizeString_(payload && payload.foundedYear, 10);

  assert_(teamName.length >= 2, 'Tên đội bóng phải có ít nhất 2 ký tự.', 400);
  if (teamLogoUrl) {
    assert_(/^https?:\/\/.+/i.test(teamLogoUrl), 'URL logo phải bắt đầu bằng http:// hoặc https://.', 400);
  }

  let nextWeights = null;
  let weightsChanged = false;
  if (payload && payload.positionWeights && typeof payload.positionWeights === 'object') {
    nextWeights = {};
    VALID_POSITIONS.forEach(function (pos) {
      nextWeights[pos] = {};
      const src = payload.positionWeights[pos] || {};
      RATING_CRITERIA.forEach(function (crit) {
        const w = Number(src[crit]);
        assert_(Number.isFinite(w) && w > 0 && w <= 5, `Trọng số ${pos}.${crit} phải từ 0.1 đến 5.`, 400);
        nextWeights[pos][crit] = Math.round(w * 100) / 100;
      });
    });
    weightsChanged = true;
  }

  return withWriteLock_(function () {
    const now = nowIso_();
    const current = handleGetSettings_();
    const finalWeights = nextWeights || current.positionWeights;

    const entries = {
      teamName: teamName,
      teamLogoUrl: teamLogoUrl,
      homePitch: homePitch,
      teamDescription: teamDescription,
      foundedYear: foundedYear,
      positionWeights: JSON.stringify(finalWeights),
    };

    rewriteSheetRows_('Settings', function () {
      return Object.keys(entries).map(function (k) {
        return {
          Key: k,
          Value: entries[k],
          UpdatedAt: now,
        };
      });
    });

    if (weightsChanged) {
      recalculateAllOveralls_(finalWeights);
    }

    return handleGetSettings_();
  });
}

/**
 * Aggregates overview statistics for the Dashboard view.
 */
function handleGetDashboard_() {
  const settings = handleGetSettings_();
  const players = handleListPlayers_();
  const ranking = handleListRanking_();
  const lineups = handleListLineups_();
  const finance = handleListFinance_();

  const positionCounts = {};
  VALID_POSITIONS.forEach(function (pos) {
    positionCounts[pos] = 0;
  });

  let activePlayersCount = 0;
  players.forEach(function (p) {
    if (p.Status === 'Active') {
      activePlayersCount += 1;
      if (positionCounts[p.PrimaryPosition] !== undefined) {
        positionCounts[p.PrimaryPosition] += 1;
      }
    }
  });

  const top5Players = ranking
    .filter(function (r) {
      return r.HasRating && r.Status === 'Active';
    })
    .slice(0, 5);

  const activeLineup = lineups.find(function (l) {
    return l.IsActive;
  }) || lineups[0] || null;

  // Compute average team rating across rated active players
  const ratedActive = ranking.filter(function (r) {
    return r.HasRating && r.Status === 'Active';
  });
  const avgOverall = ratedActive.length > 0
    ? Math.round(
        (ratedActive.reduce(function (sum, r) {
          return sum + r.Overall;
        }, 0) /
          ratedActive.length) *
          10
      ) / 10
    : 0;

  return {
    settings: settings,
    stats: {
      totalPlayers: players.length,
      activePlayers: activePlayersCount,
      positionCounts: positionCounts,
      currentBalance: finance.summary.currentBalance,
      totalIncome: finance.summary.totalIncome,
      totalExpense: finance.summary.totalExpense,
      averageOverall: avgOverall,
      totalLineups: lineups.length,
    },
    top5Players: top5Players,
    latestLineup: activeLineup,
    recentTransactions: finance.transactions.slice(0, 5),
  };
}

