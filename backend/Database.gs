/**
 * Database.gs
 * Batch Google Sheets data layer with automatic schema initialization
 * and concurrency protection via LockService.
 */

const SHEET_SCHEMAS = {
  Users: [
    'UserID',
    'Username',
    'PasswordHash',
    'Role',
    'PlayerID',
    'AccountStatus',
    'TokenVersion',
    'CreatedAt',
    'UpdatedAt',
  ],
  Players: [
    'PlayerID',
    'FullName',
    'Nickname',
    'AvatarUrl',
    'JerseyNumber',
    'DateOfBirth',
    'Phone',
    'PrimaryPosition',
    'SecondaryPositions',
    'PreferredFoot',
    'HeightCm',
    'JoinedDate',
    'Status',
    'OverallRating',
    'CreatedAt',
    'UpdatedAt',
  ],
  PlayerRatings: [
    'RatingID',
    'PlayerID',
    'Speed',
    'Shooting',
    'Passing',
    'Dribbling',
    'Defending',
    'Physical',
    'Teamwork',
    'Overall',
    'UpdatedBy',
    'UpdatedAt',
  ],
  Lineups: [
    'LineupID',
    'Name',
    'Formation',
    'IsActive',
    'Notes',
    'CreatedBy',
    'CreatedAt',
    'UpdatedAt',
  ],
  LineupPlayers: [
    'LineupPlayerID',
    'LineupID',
    'PlayerID',
    'SlotKey',
    'RoleType',
    'PositionLabel',
    'PosX',
    'PosY',
  ],
  Transactions: [
    'TransactionID',
    'TransactionDate',
    'Type',
    'Amount',
    'Actor',
    'Category',
    'Description',
    'Notes',
    'Status',
    'AuditLog',
    'CreatedBy',
    'CreatedAt',
    'UpdatedBy',
    'UpdatedAt',
  ],
  Settings: ['Key', 'Value', 'UpdatedAt'],
};

const DEFAULT_POSITION_WEIGHTS = {
  GK: { Speed: 1, Shooting: 1, Passing: 1, Dribbling: 1, Defending: 1, Physical: 1, Teamwork: 1 },
  CB: { Speed: 1, Shooting: 1, Passing: 1, Dribbling: 1, Defending: 1, Physical: 1, Teamwork: 1 },
  'LB/RB': { Speed: 1, Shooting: 1, Passing: 1, Dribbling: 1, Defending: 1, Physical: 1, Teamwork: 1 },
  CM: { Speed: 1, Shooting: 1, Passing: 1, Dribbling: 1, Defending: 1, Physical: 1, Teamwork: 1 },
  'LM/RM': { Speed: 1, Shooting: 1, Passing: 1, Dribbling: 1, Defending: 1, Physical: 1, Teamwork: 1 },
  CAM: { Speed: 1, Shooting: 1, Passing: 1, Dribbling: 1, Defending: 1, Physical: 1, Teamwork: 1 },
  ST: { Speed: 1, Shooting: 1, Passing: 1, Dribbling: 1, Defending: 1, Physical: 1, Teamwork: 1 },
};

let dbInitializedInRequest_ = false;
let cachedSpreadsheet_ = null;

/**
 * Resolves the target Spreadsheet: uses active bound spreadsheet first,
 * or falls back to SPREADSHEET_ID in ScriptProperties for standalone deployments.
 */
function getSpreadsheet_() {
  if (cachedSpreadsheet_) {
    return cachedSpreadsheet_;
  }
  let ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) {
    const spreadsheetId = PropertiesService.getScriptProperties().getProperty('SPREADSHEET_ID');
    assert_(
      spreadsheetId,
      'Chưa cấu hình SPREADSHEET_ID trong Script Properties (hoặc chưa gắn script vào Google Sheets).',
      500
    );
    ss = SpreadsheetApp.openById(spreadsheetId);
  }
  cachedSpreadsheet_ = ss;
  return ss;
}

/**
 * Executes a write operation inside a ScriptLock to handle concurrent users safely.
 */
function withWriteLock_(fn) {
  const lock = LockService.getScriptLock();
  const acquired = lock.tryLock(15000);
  assert_(acquired, 'Hệ thống đang bận xử lý dữ liệu khác, vui lòng thử lại sau giây lát.', 503);
  try {
    ensureDatabaseInitialized_();
    return fn();
  } finally {
    lock.releaseLock();
  }
}

/**
 * Public 0-argument helper runnable from the Google Apps Script Editor
 * to initialize all 7 sheets and headers without overwriting existing data.
 */
function initializeDatabase() {
  dbInitializedInRequest_ = false;
  ensureDatabaseInitialized_();
  return 'Khởi tạo 7 sheets thành công!';
}

/**
 * Ensures all 7 sheets and their header rows exist without overwriting existing data.
 */
function ensureDatabaseInitialized_() {
  if (dbInitializedInRequest_) {
    return;
  }
  const ss = getSpreadsheet_();
  const existingSheets = {};
  ss.getSheets().forEach(function (s) {
    existingSheets[s.getName()] = s;
  });

  Object.keys(SHEET_SCHEMAS).forEach(function (sheetName) {
    const expectedHeaders = SHEET_SCHEMAS[sheetName];
    let sheet = existingSheets[sheetName];
    if (!sheet) {
      sheet = ss.insertSheet(sheetName);
      sheet.getRange(1, 1, 1, expectedHeaders.length).setValues([expectedHeaders]);
      sheet.setFrozenRows(1);
    } else if (sheet.getLastRow() === 0) {
      sheet.getRange(1, 1, 1, expectedHeaders.length).setValues([expectedHeaders]);
      sheet.setFrozenRows(1);
    } else {
      // Append any newly added schema columns at the right without touching existing data
      const lastCol = Math.max(sheet.getLastColumn(), 1);
      const currentHeaders = sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(String);
      const missingHeaders = expectedHeaders.filter(function (h) {
        return currentHeaders.indexOf(h) === -1;
      });
      if (missingHeaders.length > 0) {
        sheet.getRange(1, currentHeaders.length + 1, 1, missingHeaders.length).setValues([missingHeaders]);
      }
    }
  });

  // Seed default Settings only if empty
  const settingsSheet = ss.getSheetByName('Settings');
  if (settingsSheet.getLastRow() <= 1) {
    const now = nowIso_();
    const defaults = [
      ['teamName', 'FC Phong Trào 7x', now],
      ['teamLogoUrl', '', now],
      ['homePitch', 'Sân bóng đá mini 7 người', now],
      ['teamDescription', 'Đội bóng đá phong trào sân 7 — Đoàn kết & Fair-play', now],
      ['foundedYear', String(new Date().getFullYear()), now],
      ['positionWeights', JSON.stringify(DEFAULT_POSITION_WEIGHTS), now],
    ];
    settingsSheet.getRange(2, 1, defaults.length, 3).setValues(defaults);
  }

  dbInitializedInRequest_ = true;
}

/**
 * Reads an entire sheet in a single batch call and maps rows to plain objects.
 * Returns { sheet, headers, rows } where rows preserve _rowIndex (1-based).
 */
function readSheetBatch_(sheetName) {
  ensureDatabaseInitialized_();
  const sheet = getSpreadsheet_().getSheetByName(sheetName);
  assert_(sheet, `Không tìm thấy sheet ${sheetName}.`, 500);
  const lastRow = sheet.getLastRow();
  const lastCol = sheet.getLastColumn();
  if (lastRow <= 1 || lastCol === 0) {
    const headers = SHEET_SCHEMAS[sheetName].slice();
    return { sheet: sheet, headers: headers, rows: [] };
  }
  const values = sheet.getRange(1, 1, lastRow, lastCol).getValues();
  const headers = values[0].map(String);
  const rows = [];
  for (let r = 1; r < values.length; r++) {
    const rowArr = values[r];
    // Skip completely empty rows
    const hasContent = rowArr.some(function (cell) {
      return cell !== '' && cell !== null && cell !== undefined;
    });
    if (!hasContent) continue;
    const obj = { _rowIndex: r + 1 };
    for (let c = 0; c < headers.length; c++) {
      const val = rowArr[c];
      const headerName = headers[c];
      if (val instanceof Date) {
        if (headerName === 'DateOfBirth' || headerName === 'JoinedDate' || headerName === 'TransactionDate') {
          const tz = getSpreadsheet_().getSpreadsheetTimeZone() || 'Asia/Ho_Chi_Minh';
          obj[headerName] = Utilities.formatDate(val, tz, 'yyyy-MM-dd');
        } else {
          obj[headerName] = val.toISOString();
        }
      } else {
        obj[headerName] = val === undefined || val === null ? '' : val;
      }
    }
    rows.push(obj);
  }
  return { sheet: sheet, headers: headers, rows: rows };
}

/**
 * Converts an object to a flat array aligned with headers.
 */
function objectToRowArray_(headers, obj) {
  return headers.map(function (h) {
    const val = obj[h];
    return val === undefined || val === null ? '' : val;
  });
}

/**
 * Inserts one or more objects at the end of a sheet in a single batch write.
 */
function insertRowsBatch_(sheetName, objects) {
  if (!objects || objects.length === 0) return;
  const data = readSheetBatch_(sheetName);
  const startRow = data.sheet.getLastRow() + 1;
  const matrix = objects.map(function (obj) {
    return objectToRowArray_(data.headers, obj);
  });
  data.sheet.getRange(startRow, 1, matrix.length, data.headers.length).setValues(matrix);
}

/**
 * Finds and updates a single row by primary key in batch.
 */
function updateRowById_(sheetName, idKey, idValue, updaterFn) {
  const data = readSheetBatch_(sheetName);
  const target = data.rows.find(function (r) {
    return String(r[idKey]) === String(idValue);
  });
  assert_(target, `Không tìm thấy bản ghi ${idKey}=${idValue} trong ${sheetName}.`, 404);
  const updatedObj = updaterFn(Object.assign({}, target));
  const rowArr = objectToRowArray_(data.headers, updatedObj);
  data.sheet.getRange(target._rowIndex, 1, 1, data.headers.length).setValues([rowArr]);
  delete updatedObj._rowIndex;
  return updatedObj;
}

/**
 * Replaces the full body of a sheet after filtering/transforming existing rows in memory.
 */
function rewriteSheetRows_(sheetName, transformFn) {
  const data = readSheetBatch_(sheetName);
  const cleanRows = data.rows.map(function (r) {
    const copy = Object.assign({}, r);
    delete copy._rowIndex;
    return copy;
  });
  const nextRows = transformFn(cleanRows);
  const lastRow = data.sheet.getLastRow();
  if (lastRow > 1) {
    data.sheet.getRange(2, 1, lastRow - 1, data.headers.length).clearContent();
  }
  if (nextRows.length > 0) {
    const matrix = nextRows.map(function (obj) {
      return objectToRowArray_(data.headers, obj);
    });
    data.sheet.getRange(2, 1, matrix.length, data.headers.length).setValues(matrix);
  }
  return nextRows;
}

/**
 * Strips internal _rowIndex field before returning records to clients.
 */
function cleanRecord_(record) {
  if (!record) return null;
  const copy = Object.assign({}, record);
  delete copy._rowIndex;
  return copy;
}
