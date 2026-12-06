/**
 * js/finance.js
 * Team Finance management: Balance summary, Income/Expense ledger,
 * Month/Type filters, Admin CRUD + Cancel with full AuditLog modal.
 */

window.FTM = window.FTM || {};

(function () {
  const INCOME_CATEGORIES = [
    'Thành viên đóng quỹ',
    'Thu tiền đá bóng',
    'Thu tiền tài trợ',
    'Các khoản thu khác',
  ];
  const EXPENSE_CATEGORIES = [
    'Tiền thuê sân',
    'Tiền nước uống',
    'Tiền đồng phục',
    'Tiền giải đấu',
    'Các khoản chi khác',
  ];

  let state = {
    summary: { currentBalance: 0, totalIncome: 0, totalExpense: 0, activeCount: 0 },
    transactions: [],
    monthFilter: '',
    typeFilter: 'ALL',
    statusFilter: 'Active',
    search: '',
  };

  async function render(container) {
    const res = await window.FTM.api.call('finance.list', {});
    state.summary = res.summary;
    state.transactions = res.transactions;
    draw(container);
  }

  function getFiltered() {
    const q = state.search.trim().toLowerCase();
    return state.transactions.filter(function (tx) {
      if (state.monthFilter && !String(tx.TransactionDate).startsWith(state.monthFilter)) return false;
      if (state.typeFilter !== 'ALL' && tx.Type !== state.typeFilter) return false;
      if (state.statusFilter !== 'ALL' && tx.Status !== state.statusFilter) return false;
      if (q) {
        const hay = `${tx.Description} ${tx.Category} ${tx.Actor} ${tx.Notes}`.toLowerCase();
        if (hay.indexOf(q) === -1) return false;
      }
      return true;
    });
  }

  function draw(container) {
    const admin = window.FTM.auth.isAdmin();
    const filtered = getFiltered();
    const fmt = window.FTM.formatCurrency;
    const esc = window.FTM.escapeHtml;

    container.innerHTML = `
      <div class="stats-grid" style="grid-template-columns:repeat(3,minmax(0,1fr));">
        <div class="stat-card">
          <div>
            <div class="stat-label">Số dư quỹ hiện tại</div>
            <div class="stat-value" style="color:${state.summary.currentBalance >= 0 ? 'var(--primary)' : 'var(--danger)'};">
              ${fmt(state.summary.currentBalance)}
            </div>
            <div class="stat-sub">Tự động tính: Tổng thu - Tổng chi</div>
          </div>
          <div class="stat-icon"><i data-lucide="wallet"></i></div>
        </div>
        <div class="stat-card">
          <div>
            <div class="stat-label">Tổng thu (Active)</div>
            <div class="stat-value" style="color:var(--primary);">+${fmt(state.summary.totalIncome)}</div>
            <div class="stat-sub">Từ các giao dịch hợp lệ</div>
          </div>
          <div class="stat-icon"><i data-lucide="arrow-down-left"></i></div>
        </div>
        <div class="stat-card">
          <div>
            <div class="stat-label">Tổng chi (Active)</div>
            <div class="stat-value" style="color:#FCA5A5;">-${fmt(state.summary.totalExpense)}</div>
            <div class="stat-sub">${state.summary.activeCount} giao dịch đang hiệu lực</div>
          </div>
          <div class="stat-icon" style="background:var(--danger-soft);color:#FCA5A5;"><i data-lucide="arrow-up-right"></i></div>
        </div>
      </div>

      <div class="toolbar">
        <div class="toolbar-filters">
          <div class="search-box">
            <i data-lucide="search"></i>
            <input id="fin-search-input" type="search" placeholder="Tìm nội dung, người thực hiện..." value="${esc(state.search)}" />
          </div>
          <input id="fin-month-filter" class="filter-select" type="month" value="${esc(state.monthFilter)}" title="Lọc theo tháng" />
          <select id="fin-type-filter" class="filter-select">
            <option value="ALL" ${state.typeFilter === 'ALL' ? 'selected' : ''}>Tất cả Thu/Chi</option>
            <option value="Income" ${state.typeFilter === 'Income' ? 'selected' : ''}>Khoản thu (Income)</option>
            <option value="Expense" ${state.typeFilter === 'Expense' ? 'selected' : ''}>Khoản chi (Expense)</option>
          </select>
          <select id="fin-status-filter" class="filter-select">
            <option value="Active" ${state.statusFilter === 'Active' ? 'selected' : ''}>Đang hiệu lực</option>
            <option value="Cancelled" ${state.statusFilter === 'Cancelled' ? 'selected' : ''}>Đã hủy</option>
            <option value="ALL" ${state.statusFilter === 'ALL' ? 'selected' : ''}>Tất cả trạng thái</option>
          </select>
          ${state.monthFilter ? `<button id="fin-clear-month" class="btn btn-ghost btn-sm" type="button">Xóa tháng</button>` : ''}
        </div>
        ${admin ? `
          <button id="add-tx-btn" class="btn btn-primary" type="button">
            <i data-lucide="plus-circle"></i><span>Thêm giao dịch</span>
          </button>
        ` : ''}
      </div>

      ${filtered.length === 0 ? `
        <div class="card empty-state">
          <i data-lucide="receipt"></i>
          <h3>Chưa có giao dịch phù hợp</h3>
          <p>${state.transactions.length === 0 ? 'Chưa có giao dịch thu chi nào được ghi nhận.' : 'Không có giao dịch nào khớp điều kiện lọc.'}</p>
        </div>
      ` : `
        <div class="card">
          <div class="table-wrap">
            <table class="data-table">
              <thead>
                <tr>
                  <th>Ngày</th>
                  <th>Loại</th>
                  <th>Danh mục</th>
                  <th>Nội dung & Ghi chú</th>
                  <th>Người thực hiện</th>
                  <th>Số tiền</th>
                  <th>Trạng thái</th>
                  <th>Thao tác</th>
                </tr>
              </thead>
              <tbody>
                ${filtered.map(function (tx) {
                  const isIncome = tx.Type === 'Income';
                  const isCancelled = tx.Status === 'Cancelled';
                  return `
                    <tr class="${isCancelled ? 'is-cancelled' : ''}">
                      <td style="white-space:nowrap;">${esc(tx.TransactionDate)}</td>
                      <td>
                        <span class="badge ${isIncome ? 'badge-primary' : 'badge-danger'}">
                          ${isIncome ? 'Thu' : 'Chi'}
                        </span>
                      </td>
                      <td>${esc(tx.Category)}</td>
                      <td>
                        <div style="font-weight:600;">${esc(tx.Description)}</div>
                        ${tx.Notes ? `<div class="help-text">${esc(tx.Notes)}</div>` : ''}
                      </td>
                      <td>${esc(tx.Actor)}</td>
                      <td style="white-space:nowrap;font-weight:700;color:${isIncome ? 'var(--primary)' : '#FCA5A5'};">
                        ${isIncome ? '+' : '-'}${fmt(tx.Amount)}
                      </td>
                      <td>
                        <span class="badge ${isCancelled ? 'badge-muted' : 'badge-info'}">
                          ${isCancelled ? 'Đã hủy' : 'Hợp lệ'}
                        </span>
                      </td>
                      <td>
                        <div class="input-row">
                          <button class="btn btn-secondary btn-xs" data-tx-audit="${esc(tx.TransactionID)}" type="button" title="Xem dấu vết thay đổi">
                            Lịch sử (${(tx.AuditLog || []).length})
                          </button>
                          ${admin && !isCancelled ? `
                            <button class="btn btn-secondary btn-xs" data-tx-edit="${esc(tx.TransactionID)}" type="button">Sửa</button>
                            <button class="btn btn-danger btn-xs" data-tx-cancel="${esc(tx.TransactionID)}" type="button">Hủy</button>
                          ` : ''}
                        </div>
                      </td>
                    </tr>
                  `;
                }).join('')}
              </tbody>
            </table>
          </div>
        </div>
      `}
    `;

    bindEvents(container);
    window.FTM.refreshIcons();
  }

  function bindEvents(container) {
    const searchInput = document.getElementById('fin-search-input');
    const monthFilter = document.getElementById('fin-month-filter');
    const typeFilter = document.getElementById('fin-type-filter');
    const statusFilter = document.getElementById('fin-status-filter');
    const clearMonthBtn = document.getElementById('fin-clear-month');
    const addBtn = document.getElementById('add-tx-btn');

    searchInput.addEventListener('input', function (e) {
      state.search = e.target.value;
      draw(container);
      const next = document.getElementById('fin-search-input');
      if (next) {
        next.focus();
        next.setSelectionRange(next.value.length, next.value.length);
      }
    });

    monthFilter.addEventListener('change', function (e) {
      state.monthFilter = e.target.value;
      draw(container);
    });

    typeFilter.addEventListener('change', function (e) {
      state.typeFilter = e.target.value;
      draw(container);
    });

    statusFilter.addEventListener('change', function (e) {
      state.statusFilter = e.target.value;
      draw(container);
    });

    if (clearMonthBtn) {
      clearMonthBtn.addEventListener('click', function () {
        state.monthFilter = '';
        draw(container);
      });
    }

    if (addBtn) {
      addBtn.addEventListener('click', function () {
        openTxModal(null, container);
      });
    }

    container.querySelectorAll('[data-tx-audit]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const id = btn.getAttribute('data-tx-audit');
        const tx = state.transactions.find(function (t) { return t.TransactionID === id; });
        if (tx) openAuditModal(tx);
      });
    });

    container.querySelectorAll('[data-tx-edit]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const id = btn.getAttribute('data-tx-edit');
        const tx = state.transactions.find(function (t) { return t.TransactionID === id; });
        if (tx) openTxModal(tx, container);
      });
    });

    container.querySelectorAll('[data-tx-cancel]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const id = btn.getAttribute('data-tx-cancel');
        const tx = state.transactions.find(function (t) { return t.TransactionID === id; });
        if (tx) openCancelModal(tx, container);
      });
    });
  }

  function openTxModal(tx, container) {
    const isEdit = Boolean(tx);
    const esc = window.FTM.escapeHtml;
    const initialType = tx ? tx.Type : 'Income';

    function categoryOptions(type, selectedCat) {
      const list = type === 'Income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
      return list.map(function (c) {
        return `<option value="${esc(c)}" ${selectedCat === c ? 'selected' : ''}>${esc(c)}</option>`;
      }).join('');
    }

    const html = `
      <form id="tx-form">
        <div class="form-grid">
          <div class="form-group">
            <label for="tx-type">Loại giao dịch *</label>
            <select id="tx-type" required>
              <option value="Income" ${initialType === 'Income' ? 'selected' : ''}>Thu (Income)</option>
              <option value="Expense" ${initialType === 'Expense' ? 'selected' : ''}>Chi (Expense)</option>
            </select>
          </div>
          <div class="form-group">
            <label for="tx-category">Danh mục *</label>
            <select id="tx-category" required>
              ${categoryOptions(initialType, tx ? tx.Category : '')}
            </select>
          </div>
          <div class="form-group">
            <label for="tx-date">Ngày giao dịch *</label>
            <input id="tx-date" type="date" value="${esc(tx ? tx.TransactionDate : new Date().toISOString().slice(0, 10))}" required />
          </div>
          <div class="form-group">
            <label for="tx-amount">Số tiền (VNĐ) *</label>
            <input id="tx-amount" type="number" min="1000" step="1000" value="${tx ? esc(tx.Amount) : ''}" placeholder="500000" required />
          </div>
          <div class="form-group full-width">
            <label for="tx-actor">Người thực hiện / Đóng góp *</label>
            <input id="tx-actor" type="text" value="${esc(tx ? tx.Actor : '')}" placeholder="vd: Nguyễn Văn A / Thủ quỹ" required />
          </div>
          <div class="form-group full-width">
            <label for="tx-desc">Nội dung giao dịch *</label>
            <input id="tx-desc" type="text" value="${esc(tx ? tx.Description : '')}" placeholder="vd: Đóng quỹ tháng 12" required />
          </div>
          <div class="form-group full-width">
            <label for="tx-notes">Ghi chú</label>
            <textarea id="tx-notes" rows="2">${esc(tx ? tx.Notes : '')}</textarea>
          </div>
          ${isEdit ? `
            <div class="form-group full-width">
              <label for="tx-edit-reason">Lý do chỉnh sửa (lưu vào dấu vết thay đổi)</label>
              <input id="tx-edit-reason" type="text" placeholder="vd: Nhập nhầm số tiền" />
            </div>
          ` : ''}
        </div>
        <div class="modal-actions">
          <button type="button" class="btn btn-secondary" onclick="window.FTM.closeModal()">Hủy</button>
          <button type="submit" class="btn btn-primary" id="tx-save-btn">${isEdit ? 'Lưu chỉnh sửa' : 'Thêm giao dịch'}</button>
        </div>
      </form>
    `;

    window.FTM.openModal(isEdit ? 'Chỉnh sửa giao dịch' : 'Thêm giao dịch mới', html);

    const typeEl = document.getElementById('tx-type');
    const catEl = document.getElementById('tx-category');
    typeEl.addEventListener('change', function () {
      catEl.innerHTML = categoryOptions(typeEl.value, '');
    });

    document.getElementById('tx-form').addEventListener('submit', async function (e) {
      e.preventDefault();
      const btn = document.getElementById('tx-save-btn');
      btn.disabled = true;

      const payload = {
        type: typeEl.value,
        category: catEl.value,
        transactionDate: document.getElementById('tx-date').value,
        amount: Number(document.getElementById('tx-amount').value),
        actor: document.getElementById('tx-actor').value.trim(),
        description: document.getElementById('tx-desc').value.trim(),
        notes: document.getElementById('tx-notes').value.trim(),
      };

      try {
        if (isEdit) {
          payload.transactionId = tx.TransactionID;
          payload.editReason = document.getElementById('tx-edit-reason').value.trim();
          await window.FTM.api.call('finance.update', payload);
          window.FTM.toast('Cập nhật giao dịch thành công!', 'success');
        } else {
          await window.FTM.api.call('finance.create', payload);
          window.FTM.toast('Thêm giao dịch mới thành công!', 'success');
        }
        window.FTM.closeModal();
        await render(container);
      } catch (err) {
        window.FTM.toast(err.message, 'error');
      } finally {
        btn.disabled = false;
      }
    });
  }

  function openCancelModal(tx, container) {
    const esc = window.FTM.escapeHtml;
    const html = `
      <form id="cancel-tx-form">
        <p style="margin-top:0;color:var(--text-muted);">
          Giao dịch <strong style="color:var(--text-main);">${esc(tx.Description)}</strong> (${window.FTM.formatCurrency(tx.Amount)}) sẽ chuyển sang trạng thái <strong>Đã hủy</strong> và không tính vào số dư, nhưng vẫn được lưu lại lịch sử kiểm toán.
        </p>
        <div class="form-group">
          <label for="cancel-tx-reason">Lý do hủy giao dịch *</label>
          <input id="cancel-tx-reason" type="text" placeholder="vd: Giao dịch bị trùng" required />
        </div>
        <div class="modal-actions">
          <button type="button" class="btn btn-secondary" onclick="window.FTM.closeModal()">Đóng</button>
          <button type="submit" class="btn btn-danger" id="cancel-tx-submit">Xác nhận hủy giao dịch</button>
        </div>
      </form>
    `;

    window.FTM.openModal('Hủy giao dịch', html);

    document.getElementById('cancel-tx-form').addEventListener('submit', async function (e) {
      e.preventDefault();
      const btn = document.getElementById('cancel-tx-submit');
      btn.disabled = true;
      try {
        await window.FTM.api.call('finance.cancel', {
          transactionId: tx.TransactionID,
          reason: document.getElementById('cancel-tx-reason').value.trim(),
        });
        window.FTM.toast('Đã hủy giao dịch và lưu dấu vết.', 'success');
        window.FTM.closeModal();
        await render(container);
      } catch (err) {
        window.FTM.toast(err.message, 'error');
      } finally {
        btn.disabled = false;
      }
    });
  }

  function openAuditModal(tx) {
    const esc = window.FTM.escapeHtml;
    const logs = Array.isArray(tx.AuditLog) ? tx.AuditLog : [];
    const html = `
      <div style="margin-bottom:14px;">
        <strong>${esc(tx.Description)}</strong>
        <div class="help-text">Mã GD: ${esc(tx.TransactionID)} · Ngày: ${esc(tx.TransactionDate)}</div>
      </div>
      ${logs.length === 0 ? '<p class="help-text">Chưa có lịch sử.</p>' : `
        <div style="display:flex;flex-direction:column;gap:10px;">
          ${logs.slice().reverse().map(function (entry) {
            return `
              <div style="padding:10px 12px;background:var(--bg-input);border:1px solid var(--border);border-radius:var(--radius-sm);">
                <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;">
                  <span class="badge ${entry.action === 'CANCEL' ? 'badge-danger' : (entry.action === 'CREATE' ? 'badge-primary' : 'badge-info')}">${esc(entry.action)}</span>
                  <span class="help-text">${esc(window.FTM.formatDateTime(entry.at))} · bởi <strong>${esc(entry.by)}</strong></span>
                </div>
                <div style="font-size:13px;">${esc(entry.changes)}</div>
                ${entry.reason ? `<div class="help-text" style="margin-top:4px;">Lý do: ${esc(entry.reason)}</div>` : ''}
              </div>
            `;
          }).join('')}
        </div>
      `}
      <div class="modal-actions">
        <button type="button" class="btn btn-secondary" onclick="window.FTM.closeModal()">Đóng</button>
      </div>
    `;
    window.FTM.openModal('Dấu vết thay đổi giao dịch', html);
  }

  window.FTM.finance = {
    render: render,
  };
})();

