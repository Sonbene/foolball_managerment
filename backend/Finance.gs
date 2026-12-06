/**
 * Finance.gs
 * Team fund income/expense ledger, automatic balance calculation,
 * and immutable audit trail on edits and cancellations.
 */

const VALID_TX_TYPES = ['Income', 'Expense'];

/**
 * Validates finance transaction input.
 */
function validateTransactionInput_(payload) {
  const txDate = sanitizeString_(payload && payload.transactionDate, 20);
  const type = sanitizeString_(payload && payload.type, 20);
  const amount = Number(payload && payload.amount);
  const actor = sanitizeString_(payload && payload.actor, 80);
  const category = sanitizeString_(payload && payload.category, 60);
  const description = sanitizeString_(payload && payload.description, 250);
  const notes = sanitizeString_(payload && payload.notes, 300);

  assert_(isValidDateStr_(txDate), 'Ngày giao dịch phải đúng định dạng YYYY-MM-DD.', 400);
  assert_(VALID_TX_TYPES.indexOf(type) !== -1, 'Loại giao dịch phải là Income hoặc Expense.', 400);
  assert_(Number.isFinite(amount) && amount > 0, 'Số tiền phải lớn hơn 0.', 400);
  assert_(actor.length >= 1, 'Vui lòng nhập người thực hiện.', 400);
  assert_(category.length >= 1, 'Vui lòng chọn danh mục.', 400);
  assert_(description.length >= 2, 'Nội dung giao dịch phải có ít nhất 2 ký tự.', 400);

  return {
    TransactionDate: txDate,
    Type: type,
    Amount: Math.round(amount),
    Actor: actor,
    Category: category,
    Description: description,
    Notes: notes,
  };
}

/**
 * Formats a transaction row and parses its AuditLog safely.
 */
function formatTransactionRecord_(row) {
  const clean = cleanRecord_(row);
  clean.TransactionDate = clean.TransactionDate ? String(clean.TransactionDate).slice(0, 10) : '';
  clean.Amount = Number(clean.Amount) || 0;
  clean.Status = clean.Status || 'Active';
  clean.AuditLog = safeJsonParse_(String(clean.AuditLog || '[]'), []);
  return clean;
}

/**
 * Computes fund summary strictly from Active transactions.
 * Current Balance = Total Income - Total Expense
 */
function computeFinanceSummary_(transactions) {
  let totalIncome = 0;
  let totalExpense = 0;
  let activeCount = 0;

  transactions.forEach(function (tx) {
    if (tx.Status !== 'Active') return;
    activeCount += 1;
    if (tx.Type === 'Income') {
      totalIncome += Number(tx.Amount) || 0;
    } else if (tx.Type === 'Expense') {
      totalExpense += Number(tx.Amount) || 0;
    }
  });

  return {
    totalIncome: totalIncome,
    totalExpense: totalExpense,
    currentBalance: totalIncome - totalExpense,
    activeCount: activeCount,
  };
}

/**
 * Lists all transactions (newest first) + calculated fund summary.
 */
function handleListFinance_() {
  const rows = readSheetBatch_('Transactions').rows.map(formatTransactionRecord_);
  rows.sort(function (a, b) {
    if (b.TransactionDate !== a.TransactionDate) {
      return String(b.TransactionDate).localeCompare(String(a.TransactionDate));
    }
    return String(b.CreatedAt).localeCompare(String(a.CreatedAt));
  });

  return {
    summary: computeFinanceSummary_(rows),
    transactions: rows,
  };
}

/**
 * Admin: Creates a new Income or Expense transaction.
 */
function handleCreateTransaction_(authUser, payload) {
  assert_(authUser.Role === 'Admin', 'Chỉ Admin mới có quyền thêm giao dịch tài chính.', 403);
  const valid = validateTransactionInput_(payload);

  return withWriteLock_(function () {
    const now = nowIso_();
    const audit = [
      {
        at: now,
        by: authUser.Username,
        action: 'CREATE',
        changes: 'Tạo giao dịch mới',
      },
    ];
    const txObj = Object.assign(
      {
        TransactionID: generateId_('TRX'),
        Status: 'Active',
        AuditLog: JSON.stringify(audit),
        CreatedBy: authUser.Username,
        CreatedAt: now,
        UpdatedBy: authUser.Username,
        UpdatedAt: now,
      },
      valid
    );
    insertRowsBatch_('Transactions', [txObj]);
    return formatTransactionRecord_(txObj);
  });
}

/**
 * Admin: Updates an Active transaction and appends field-level diff to AuditLog.
 */
function handleUpdateTransaction_(authUser, payload) {
  assert_(authUser.Role === 'Admin', 'Chỉ Admin mới có quyền chỉnh sửa giao dịch.', 403);
  const txId = sanitizeString_(payload && payload.transactionId, 40);
  assert_(txId, 'Thiếu TransactionID.', 400);
  const valid = validateTransactionInput_(payload);
  const editReason = sanitizeString_(payload && payload.editReason, 200);

  return withWriteLock_(function () {
    const updated = updateRowById_('Transactions', 'TransactionID', txId, function (row) {
      assert_(row.Status !== 'Cancelled', 'Không thể chỉnh sửa giao dịch đã bị hủy.', 400);

      const trackedFields = [
        'TransactionDate',
        'Type',
        'Amount',
        'Actor',
        'Category',
        'Description',
        'Notes',
      ];
      const diffs = [];
      trackedFields.forEach(function (field) {
        const oldVal = field === 'TransactionDate'
          ? String(row[field] || '').slice(0, 10)
          : row[field];
        const newVal = valid[field];
        if (String(oldVal) !== String(newVal)) {
          diffs.push(`${field}: "${oldVal}" -> "${newVal}"`);
        }
      });

      const now = nowIso_();
      const history = safeJsonParse_(String(row.AuditLog || '[]'), []);
      history.push({
        at: now,
        by: authUser.Username,
        action: 'UPDATE',
        changes: diffs.length > 0 ? diffs.join('; ') : 'Cập nhật thông tin',
        reason: editReason || '',
      });

      Object.assign(row, valid);
      row.AuditLog = JSON.stringify(history);
      row.UpdatedBy = authUser.Username;
      row.UpdatedAt = now;
      return row;
    });

    return formatTransactionRecord_(updated);
  });
}

/**
 * Admin: Cancels a transaction while preserving it in Google Sheets with AuditLog entry.
 */
function handleCancelTransaction_(authUser, payload) {
  assert_(authUser.Role === 'Admin', 'Chỉ Admin mới có quyền hủy giao dịch.', 403);
  const txId = sanitizeString_(payload && payload.transactionId, 40);
  const reason = sanitizeString_(payload && payload.reason, 200) || 'Hủy giao dịch';
  assert_(txId, 'Thiếu TransactionID.', 400);

  return withWriteLock_(function () {
    const updated = updateRowById_('Transactions', 'TransactionID', txId, function (row) {
      assert_(row.Status !== 'Cancelled', 'Giao dịch này đã được hủy trước đó.', 400);

      const now = nowIso_();
      const history = safeJsonParse_(String(row.AuditLog || '[]'), []);
      history.push({
        at: now,
        by: authUser.Username,
        action: 'CANCEL',
        changes: `Hủy giao dịch (trước đó Active, số tiền ${row.Amount})`,
        reason: reason,
      });

      row.Status = 'Cancelled';
      row.AuditLog = JSON.stringify(history);
      row.UpdatedBy = authUser.Username;
      row.UpdatedAt = now;
      return row;
    });

    return formatTransactionRecord_(updated);
  });
}

