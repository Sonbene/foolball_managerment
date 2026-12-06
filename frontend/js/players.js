/**
 * js/players.js
 * Player Management module: List (Cards/Table), Search, Position Filter,
 * Profile Detail Modal, and Admin CRUD Modals.
 */

window.FTM = window.FTM || {};

(function () {
  const POSITIONS = ['GK', 'CB', 'LB/RB', 'CM', 'LM/RM', 'CAM', 'ST'];
  const FEET = ['Phải', 'Trái', 'Hai chân'];

  let state = {
    players: [],
    search: '',
    positionFilter: 'ALL',
    statusFilter: 'ALL',
    viewMode: 'cards', // 'cards' | 'table'
  };

  async function render(container) {
    state.players = await window.FTM.api.call('players.list', {});
    window.FTM.state.players = state.players;
    draw(container);
  }

  function getFilteredPlayers() {
    const q = state.search.trim().toLowerCase();
    return state.players.filter(function (p) {
      if (state.statusFilter !== 'ALL' && p.Status !== state.statusFilter) return false;
      if (state.positionFilter !== 'ALL') {
        const secList = String(p.SecondaryPositions || '').split(',').map(function (s) { return s.trim(); });
        if (p.PrimaryPosition !== state.positionFilter && secList.indexOf(state.positionFilter) === -1) {
          return false;
        }
      }
      if (q) {
        const hay = `${p.FullName} ${p.Nickname} ${p.JerseyNumber} ${p.PrimaryPosition}`.toLowerCase();
        if (hay.indexOf(q) === -1) return false;
      }
      return true;
    });
  }

  function draw(container) {
    const admin = window.FTM.auth.isAdmin();
    const filtered = getFilteredPlayers();
    const esc = window.FTM.escapeHtml;

    container.innerHTML = `
      <div class="toolbar">
        <div class="toolbar-filters">
          <div class="search-box">
            <i data-lucide="search"></i>
            <input id="player-search-input" type="search" placeholder="Tìm tên, biệt danh, số áo..." value="${esc(state.search)}" />
          </div>
          <select id="player-pos-filter" class="filter-select">
            <option value="ALL" ${state.positionFilter === 'ALL' ? 'selected' : ''}>Tất cả vị trí</option>
            ${POSITIONS.map(function (pos) {
              return `<option value="${pos}" ${state.positionFilter === pos ? 'selected' : ''}>${pos}</option>`;
            }).join('')}
          </select>
          <select id="player-status-filter" class="filter-select">
            <option value="ALL" ${state.statusFilter === 'ALL' ? 'selected' : ''}>Tất cả trạng thái</option>
            <option value="Active" ${state.statusFilter === 'Active' ? 'selected' : ''}>Active</option>
            <option value="Inactive" ${state.statusFilter === 'Inactive' ? 'selected' : ''}>Inactive</option>
          </select>
          <div class="input-row">
            <button id="view-cards-btn" type="button" class="btn btn-sm ${state.viewMode === 'cards' ? 'btn-primary' : 'btn-secondary'}" title="Dạng thẻ">
              <i data-lucide="layout-grid"></i>
            </button>
            <button id="view-table-btn" type="button" class="btn btn-sm ${state.viewMode === 'table' ? 'btn-primary' : 'btn-secondary'}" title="Dạng bảng">
              <i data-lucide="list"></i>
            </button>
          </div>
        </div>
        ${admin ? `
          <button id="add-player-btn" class="btn btn-primary" type="button">
            <i data-lucide="user-plus"></i>
            <span>Thêm cầu thủ</span>
          </button>
        ` : ''}
      </div>

      <div id="players-list-area">
        ${filtered.length === 0 ? renderEmptyState(admin) : (state.viewMode === 'cards' ? renderCards(filtered, admin) : renderTable(filtered, admin))}
      </div>
    `;

    bindEvents(container);
    window.FTM.refreshIcons();
  }

  function renderEmptyState(admin) {
    return `
      <div class="card empty-state">
        <i data-lucide="users"></i>
        <h3>Chưa có cầu thủ phù hợp</h3>
        <p>${state.players.length === 0 ? 'Hãy thêm cầu thủ đầu tiên để bắt đầu quản lý đội bóng.' : 'Không tìm thấy cầu thủ nào khớp bộ lọc hiện tại.'}</p>
        ${admin && state.players.length === 0 ? `<button id="empty-add-player-btn" class="btn btn-primary" type="button"><i data-lucide="user-plus"></i><span>Thêm cầu thủ</span></button>` : ''}
      </div>
    `;
  }

  function renderCards(list, admin) {
    const esc = window.FTM.escapeHtml;
    return `
      <div class="players-grid">
        ${list.map(function (p) {
          return `
            <article class="player-card">
              <div class="player-card-top">
                ${window.FTM.renderAvatar(p, 'avatar-sm')}
                <div style="min-width:0;flex:1;">
                  <div style="display:flex;align-items:center;gap:6px;">
                    <span class="jersey-pill">#${esc(p.JerseyNumber)}</span>
                    <strong style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${esc(p.FullName)}</strong>
                  </div>
                  <div style="font-size:12px;color:var(--text-muted);margin-top:2px;">
                    ${p.Nickname ? `"${esc(p.Nickname)}" · ` : ''}${window.FTM.renderPositionBadge(p.PrimaryPosition)}
                    ${p.SecondaryPositions ? ` <span title="Vị trí phụ">+ ${esc(p.SecondaryPositions)}</span>` : ''}
                  </div>
                </div>
                <span class="badge ${p.Status === 'Active' ? 'badge-primary' : 'badge-muted'}">${esc(p.Status)}</span>
              </div>

              <div class="player-card-meta">
                <div>Chân thuận: <strong style="color:var(--text-main);">${esc(p.PreferredFoot)}</strong></div>
                <div>Overall: <strong style="color:var(--primary);">${p.OverallRating ? p.OverallRating : '—'}</strong></div>
                <div>SĐT: <strong style="color:var(--text-main);">${esc(p.Phone || '—')}</strong></div>
                <div>Gia nhập: <strong style="color:var(--text-main);">${esc(p.JoinedDate || '—')}</strong></div>
              </div>

              <div class="player-card-actions">
                <button class="btn btn-secondary btn-sm" style="flex:1;" data-action="detail" data-id="${esc(p.PlayerID)}" type="button">
                  <i data-lucide="eye"></i><span>Hồ sơ</span>
                </button>
                ${admin ? `
                  <button class="btn btn-secondary btn-sm" data-action="edit" data-id="${esc(p.PlayerID)}" type="button" title="Chỉnh sửa">
                    <i data-lucide="pencil"></i>
                  </button>
                  <button class="btn btn-danger btn-sm" data-action="delete" data-id="${esc(p.PlayerID)}" type="button" title="Xóa">
                    <i data-lucide="trash-2"></i>
                  </button>
                ` : ''}
              </div>
            </article>
          `;
        }).join('')}
      </div>
    `;
  }

  function renderTable(list, admin) {
    const esc = window.FTM.escapeHtml;
    return `
      <div class="card">
        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>Số áo</th>
                <th>Cầu thủ</th>
                <th>Vị trí chính</th>
                <th>Vị trí phụ</th>
                <th>Chân thuận</th>
                <th>SĐT</th>
                <th>Overall</th>
                <th>Trạng thái</th>
                <th>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              ${list.map(function (p) {
                return `
                  <tr>
                    <td><span class="jersey-pill">#${esc(p.JerseyNumber)}</span></td>
                    <td>
                      <div class="player-cell">
                        ${window.FTM.renderAvatar(p, 'avatar-sm')}
                        <div>
                          <div style="font-weight:600;">${esc(p.FullName)}</div>
                          <div style="font-size:12px;color:var(--text-muted);">${p.Nickname ? esc(p.Nickname) : ''}</div>
                        </div>
                      </div>
                    </td>
                    <td>${window.FTM.renderPositionBadge(p.PrimaryPosition)}</td>
                    <td style="color:var(--text-muted);font-size:12px;">${esc(p.SecondaryPositions || '—')}</td>
                    <td>${esc(p.PreferredFoot)}</td>
                    <td>${esc(p.Phone || '—')}</td>
                    <td><strong style="color:var(--primary);">${p.OverallRating ? p.OverallRating : '—'}</strong></td>
                    <td><span class="badge ${p.Status === 'Active' ? 'badge-primary' : 'badge-muted'}">${esc(p.Status)}</span></td>
                    <td>
                      <div class="input-row">
                        <button class="btn btn-secondary btn-xs" data-action="detail" data-id="${esc(p.PlayerID)}" type="button">Hồ sơ</button>
                        ${admin ? `
                          <button class="btn btn-secondary btn-xs" data-action="edit" data-id="${esc(p.PlayerID)}" type="button">Sửa</button>
                          <button class="btn btn-danger btn-xs" data-action="delete" data-id="${esc(p.PlayerID)}" type="button">Xóa</button>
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
    `;
  }

  function bindEvents(container) {
    const searchInput = document.getElementById('player-search-input');
    const posFilter = document.getElementById('player-pos-filter');
    const statusFilter = document.getElementById('player-status-filter');
    const cardsBtn = document.getElementById('view-cards-btn');
    const tableBtn = document.getElementById('view-table-btn');
    const addBtn = document.getElementById('add-player-btn') || document.getElementById('empty-add-player-btn');

    if (searchInput) {
      searchInput.addEventListener('input', function (e) {
        state.search = e.target.value;
        draw(container);
        // Restore focus and cursor at end
        const nextInput = document.getElementById('player-search-input');
        if (nextInput) {
          nextInput.focus();
          nextInput.setSelectionRange(nextInput.value.length, nextInput.value.length);
        }
      });
    }

    if (posFilter) {
      posFilter.addEventListener('change', function (e) {
        state.positionFilter = e.target.value;
        draw(container);
      });
    }

    if (statusFilter) {
      statusFilter.addEventListener('change', function (e) {
        state.statusFilter = e.target.value;
        draw(container);
      });
    }

    if (cardsBtn) {
      cardsBtn.addEventListener('click', function () {
        state.viewMode = 'cards';
        draw(container);
      });
    }

    if (tableBtn) {
      tableBtn.addEventListener('click', function () {
        state.viewMode = 'table';
        draw(container);
      });
    }

    if (addBtn) {
      addBtn.addEventListener('click', function () {
        openPlayerFormModal(null, container);
      });
    }

    container.querySelectorAll('[data-action]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const action = btn.getAttribute('data-action');
        const id = btn.getAttribute('data-id');
        const player = state.players.find(function (p) { return p.PlayerID === id; });
        if (!player) return;

        if (action === 'detail') openPlayerDetailModal(player);
        if (action === 'edit') openPlayerFormModal(player, container);
        if (action === 'delete') confirmDeletePlayer(player, container);
      });
    });
  }

  function openPlayerDetailModal(player) {
    const esc = window.FTM.escapeHtml;
    const html = `
      <div style="display:flex;align-items:center;gap:16px;margin-bottom:18px;">
        ${window.FTM.renderAvatar(player, 'avatar-lg')}
        <div>
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
            <span class="jersey-pill">#${esc(player.JerseyNumber)}</span>
            <h3 style="margin:0;font-size:19px;">${esc(player.FullName)}</h3>
            <span class="badge ${player.Status === 'Active' ? 'badge-primary' : 'badge-muted'}">${esc(player.Status)}</span>
          </div>
          <p style="margin:4px 0 8px;color:var(--text-muted);">
            ${player.Nickname ? `Biệt danh: "${esc(player.Nickname)}"` : 'Chưa có biệt danh'}
          </p>
          <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
            ${window.FTM.renderPositionBadge(player.PrimaryPosition)}
            ${player.SecondaryPositions ? `<span class="badge badge-muted">Phụ: ${esc(player.SecondaryPositions)}</span>` : ''}
            <span class="badge badge-info">Overall: ${player.OverallRating ? player.OverallRating : 'Chưa chấm'}</span>
          </div>
        </div>
      </div>
      <div class="form-grid" style="background:var(--bg-input);padding:14px;border-radius:var(--radius-sm);border:1px solid var(--border);">
        <div><span class="help-text">Chân thuận</span><div style="font-weight:600;">${esc(player.PreferredFoot)}</div></div>
        <div><span class="help-text">Chiều cao</span><div style="font-weight:600;">${player.HeightCm ? esc(player.HeightCm) + ' cm' : '—'}</div></div>
        <div><span class="help-text">Ngày sinh</span><div style="font-weight:600;">${esc(player.DateOfBirth || '—')}</div></div>
        <div><span class="help-text">Số điện thoại</span><div style="font-weight:600;">${esc(player.Phone || '—')}</div></div>
        <div><span class="help-text">Ngày tham gia đội</span><div style="font-weight:600;">${esc(player.JoinedDate || '—')}</div></div>
        <div><span class="help-text">Player ID</span><div style="font-weight:600;">${esc(player.PlayerID)}</div></div>
      </div>
      <div class="modal-actions">
        <button type="button" class="btn btn-secondary" onclick="window.FTM.closeModal()">Đóng</button>
      </div>
    `;
    window.FTM.openModal('Hồ sơ cầu thủ', html);
  }

  function openPlayerFormModal(player, container) {
    const isEdit = Boolean(player);
    const esc = window.FTM.escapeHtml;
    const secSet = String(player ? player.SecondaryPositions : '')
      .split(',')
      .map(function (s) { return s.trim(); })
      .filter(Boolean);

    const html = `
      <form id="player-form">
        <div class="form-grid">
          <div class="form-group">
            <label for="pf-fullname">Họ và tên *</label>
            <input id="pf-fullname" type="text" value="${esc(player ? player.FullName : '')}" required />
          </div>
          <div class="form-group">
            <label for="pf-nickname">Biệt danh</label>
            <input id="pf-nickname" type="text" value="${esc(player ? player.Nickname : '')}" placeholder="vd: Tuấn Sói" />
          </div>
          <div class="form-group">
            <label for="pf-jersey">Số áo (0–99) *</label>
            <input id="pf-jersey" type="number" min="0" max="99" value="${player ? esc(player.JerseyNumber) : ''}" required />
          </div>
          <div class="form-group">
            <label for="pf-phone">Số điện thoại</label>
            <input id="pf-phone" type="text" value="${esc(player ? player.Phone : '')}" placeholder="09xx..." />
          </div>
          <div class="form-group">
            <label for="pf-primary-pos">Vị trí chính *</label>
            <select id="pf-primary-pos" required>
              ${POSITIONS.map(function (pos) {
                return `<option value="${pos}" ${player && player.PrimaryPosition === pos ? 'selected' : ''}>${pos}</option>`;
              }).join('')}
            </select>
          </div>
          <div class="form-group">
            <label for="pf-foot">Chân thuận *</label>
            <select id="pf-foot" required>
              ${FEET.map(function (f) {
                return `<option value="${f}" ${player && player.PreferredFoot === f ? 'selected' : ''}>${f}</option>`;
              }).join('')}
            </select>
          </div>
          <div class="form-group full-width">
            <label>Vị trí phụ (chọn nhiều)</label>
            <div style="display:flex;flex-wrap:wrap;gap:10px;padding:8px 10px;background:var(--bg-input);border:1px solid var(--border-strong);border-radius:var(--radius-sm);">
              ${POSITIONS.map(function (pos) {
                const checked = secSet.indexOf(pos) !== -1 ? 'checked' : '';
                return `
                  <label style="display:inline-flex;align-items:center;gap:5px;cursor:pointer;color:var(--text-main);font-size:13px;">
                    <input type="checkbox" name="pf-sec-pos" value="${pos}" ${checked} />
                    <span>${pos}</span>
                  </label>
                `;
              }).join('')}
            </div>
          </div>
          <div class="form-group">
            <label for="pf-dob">Ngày sinh (không bắt buộc)</label>
            <input id="pf-dob" type="date" value="${esc(player ? player.DateOfBirth : '')}" />
          </div>
          <div class="form-group">
            <label for="pf-height">Chiều cao cm (không bắt buộc)</label>
            <input id="pf-height" type="number" min="100" max="230" value="${esc(player ? player.HeightCm : '')}" placeholder="175" />
          </div>
          <div class="form-group">
            <label for="pf-joined">Ngày tham gia đội</label>
            <input id="pf-joined" type="date" value="${esc(player && player.JoinedDate ? player.JoinedDate : new Date().toISOString().slice(0, 10))}" />
          </div>
          <div class="form-group">
            <label for="pf-status">Trạng thái</label>
            <select id="pf-status">
              <option value="Active" ${!player || player.Status === 'Active' ? 'selected' : ''}>Active</option>
              <option value="Inactive" ${player && player.Status === 'Inactive' ? 'selected' : ''}>Inactive</option>
            </select>
          </div>
          <div class="form-group full-width">
            <label for="pf-avatar">URL Ảnh đại diện (https://...)</label>
            <input id="pf-avatar" type="url" value="${esc(player ? player.AvatarUrl : '')}" placeholder="https://..." />
          </div>
        </div>
        <div class="modal-actions">
          <button type="button" class="btn btn-secondary" onclick="window.FTM.closeModal()">Hủy</button>
          <button type="submit" class="btn btn-primary" id="pf-save-btn">${isEdit ? 'Lưu thay đổi' : 'Thêm cầu thủ'}</button>
        </div>
      </form>
    `;

    window.FTM.openModal(isEdit ? 'Chỉnh sửa cầu thủ' : 'Thêm cầu thủ mới', html);

    document.getElementById('player-form').addEventListener('submit', async function (e) {
      e.preventDefault();
      const saveBtn = document.getElementById('pf-save-btn');
      saveBtn.disabled = true;

      const secondary = Array.from(document.querySelectorAll('input[name="pf-sec-pos"]:checked')).map(function (el) {
        return el.value;
      });

      const payload = {
        fullName: document.getElementById('pf-fullname').value.trim(),
        nickname: document.getElementById('pf-nickname').value.trim(),
        jerseyNumber: document.getElementById('pf-jersey').value,
        phone: document.getElementById('pf-phone').value.trim(),
        primaryPosition: document.getElementById('pf-primary-pos').value,
        secondaryPositions: secondary,
        preferredFoot: document.getElementById('pf-foot').value,
        dateOfBirth: document.getElementById('pf-dob').value,
        heightCm: document.getElementById('pf-height').value,
        joinedDate: document.getElementById('pf-joined').value,
        status: document.getElementById('pf-status').value,
        avatarUrl: document.getElementById('pf-avatar').value.trim(),
      };

      try {
        if (isEdit) {
          payload.playerId = player.PlayerID;
          await window.FTM.api.call('players.update', payload);
          window.FTM.toast('Cập nhật cầu thủ thành công!', 'success');
        } else {
          await window.FTM.api.call('players.create', payload);
          window.FTM.toast('Thêm cầu thủ mới thành công!', 'success');
        }
        window.FTM.closeModal();
        await render(container);
      } catch (err) {
        window.FTM.toast(err.message, 'error');
      } finally {
        saveBtn.disabled = false;
      }
    });
  }

  function confirmDeletePlayer(player, container) {
    window.FTM.confirmDialog(
      'Xóa cầu thủ',
      `Bạn có chắc muốn xóa cầu thủ "${player.FullName}" (#${player.JerseyNumber})? Dữ liệu điểm đánh giá và vị trí trong đội hình của cầu thủ này cũng sẽ bị gỡ bỏ.`,
      async function () {
        await window.FTM.api.call('players.delete', { playerId: player.PlayerID });
        window.FTM.toast('Đã xóa cầu thủ.', 'success');
        await render(container);
      }
    );
  }

  window.FTM.players = {
    render: render,
    openDetailModal: openPlayerDetailModal,
  };
})();

