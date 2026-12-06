/**
 * js/settings.js
 * Team Settings, Position Rating Weights, Admin User Account Management,
 * and Backend Connection settings.
 */

window.FTM = window.FTM || {};

(function () {
  const POSITIONS = ['GK', 'CB', 'LB/RB', 'CM', 'LM/RM', 'CAM', 'ST'];
  const CRITERIA = ['Speed', 'Shooting', 'Passing', 'Dribbling', 'Defending', 'Physical', 'Teamwork'];

  let state = {
    activeTab: 'team', // 'team' | 'accounts' | 'weights' | 'connection'
    settings: null,
    users: [],
    players: [],
  };

  async function render(container) {
    const admin = window.FTM.auth.isAdmin();
    if (!admin && (state.activeTab === 'accounts' || state.activeTab === 'weights')) {
      state.activeTab = 'team';
    }

    const calls = [window.FTM.api.call('settings.get', {})];
    if (admin) {
      calls.push(window.FTM.api.call('users.list', {}));
      calls.push(window.FTM.api.call('players.list', {}));
    }

    const results = await Promise.all(calls);
    state.settings = results[0];
    window.FTM.state.settings = state.settings;
    window.FTM.applyTeamBranding(state.settings);

    if (admin) {
      state.users = results[1] || [];
      state.players = results[2] || [];
    }

    draw(container);
  }

  function draw(container) {
    const admin = window.FTM.auth.isAdmin();

    container.innerHTML = `
      <div class="tabs-bar">
        <button class="tab-btn ${state.activeTab === 'team' ? 'active' : ''}" data-tab="team" type="button">Thông tin đội bóng</button>
        ${admin ? `
          <button class="tab-btn ${state.activeTab === 'accounts' ? 'active' : ''}" data-tab="accounts" type="button">Quản lý tài khoản</button>
          <button class="tab-btn ${state.activeTab === 'weights' ? 'active' : ''}" data-tab="weights" type="button">Trọng số xếp hạng</button>
        ` : ''}
        <button class="tab-btn ${state.activeTab === 'connection' ? 'active' : ''}" data-tab="connection" type="button">Kết nối Backend</button>
      </div>

      <div id="settings-tab-body"></div>
    `;

    container.querySelectorAll('[data-tab]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        state.activeTab = btn.getAttribute('data-tab');
        draw(container);
      });
    });

    const body = document.getElementById('settings-tab-body');
    if (state.activeTab === 'team') renderTeamTab(body, container, admin);
    if (state.activeTab === 'accounts' && admin) renderAccountsTab(body, container);
    if (state.activeTab === 'weights' && admin) renderWeightsTab(body, container);
    if (state.activeTab === 'connection') renderConnectionTab(body);

    window.FTM.refreshIcons();
  }

  function renderTeamTab(body, container, admin) {
    const s = state.settings;
    const esc = window.FTM.escapeHtml;

    body.innerHTML = `
      <div class="card">
        <div class="card-header">
          <h3 class="card-title"><i data-lucide="shield"></i> Hồ sơ đội bóng</h3>
        </div>
        <form id="team-settings-form">
          <div class="form-grid">
            <div class="form-group">
              <label for="st-team-name">Tên đội bóng *</label>
              <input id="st-team-name" type="text" value="${esc(s.teamName)}" ${admin ? 'required' : 'disabled'} />
            </div>
            <div class="form-group">
              <label for="st-founded">Năm thành lập</label>
              <input id="st-founded" type="text" value="${esc(s.foundedYear)}" ${admin ? '' : 'disabled'} />
            </div>
            <div class="form-group">
              <label for="st-pitch">Sân nhà / Địa điểm đá</label>
              <input id="st-pitch" type="text" value="${esc(s.homePitch)}" ${admin ? '' : 'disabled'} />
            </div>
            <div class="form-group">
              <label for="st-logo">URL Logo đội bóng</label>
              <input id="st-logo" type="url" value="${esc(s.teamLogoUrl)}" placeholder="https://..." ${admin ? '' : 'disabled'} />
            </div>
            <div class="form-group full-width">
              <label for="st-desc">Giới thiệu ngắn</label>
              <textarea id="st-desc" rows="3" ${admin ? '' : 'disabled'}>${esc(s.teamDescription)}</textarea>
            </div>
          </div>
          ${admin ? `
            <div class="modal-actions" style="margin-top:8px;">
              <button type="submit" class="btn btn-primary" id="save-team-settings-btn">Lưu cài đặt</button>
            </div>
          ` : ''}
        </form>
      </div>
    `;

    if (admin) {
      document.getElementById('team-settings-form').addEventListener('submit', async function (e) {
        e.preventDefault();
        const btn = document.getElementById('save-team-settings-btn');
        btn.disabled = true;
        try {
          await window.FTM.api.call('settings.update', {
            teamName: document.getElementById('st-team-name').value.trim(),
            foundedYear: document.getElementById('st-founded').value.trim(),
            homePitch: document.getElementById('st-pitch').value.trim(),
            teamLogoUrl: document.getElementById('st-logo').value.trim(),
            teamDescription: document.getElementById('st-desc').value.trim(),
          });
          window.FTM.toast('Đã lưu thông tin đội bóng!', 'success');
          await render(container);
        } catch (err) {
          window.FTM.toast(err.message, 'error');
        } finally {
          btn.disabled = false;
        }
      });
    }
  }

  function renderAccountsTab(body, container) {
    const esc = window.FTM.escapeHtml;
    const currentUser = window.FTM.state.user;

    body.innerHTML = `
      <div class="card">
        <div class="card-header">
          <h3 class="card-title"><i data-lucide="user-cog"></i> Danh sách tài khoản thành viên</h3>
          <button id="create-user-btn" class="btn btn-primary btn-sm" type="button">
            <i data-lucide="user-plus"></i><span>Tạo tài khoản</span>
          </button>
        </div>
        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>Username</th>
                <th>Quyền</th>
                <th>Hồ sơ cầu thủ liên kết</th>
                <th>Trạng thái</th>
                <th>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              ${state.users.map(function (u) {
                const isSelf = currentUser && currentUser.UserID === u.UserID;
                return `
                  <tr>
                    <td>
                      <strong>${esc(u.Username)}</strong>
                      ${isSelf ? '<span class="badge badge-info" style="margin-left:6px;">Bạn</span>' : ''}
                    </td>
                    <td><span class="badge ${u.Role === 'Admin' ? 'badge-primary' : 'badge-muted'}">${esc(u.Role)}</span></td>
                    <td>${esc(u.PlayerName || 'Chưa liên kết')}</td>
                    <td>
                      <span class="badge ${u.AccountStatus === 'Active' ? 'badge-primary' : 'badge-danger'}">
                        ${u.AccountStatus === 'Active' ? 'Đang hoạt động' : 'Đã khóa'}
                      </span>
                    </td>
                    <td>
                      <div class="input-row">
                        <button class="btn btn-secondary btn-xs" data-edit-user="${esc(u.UserID)}" type="button">Sửa / Đổi MK</button>
                        ${!isSelf ? `
                          <button
                            class="btn ${u.AccountStatus === 'Active' ? 'btn-danger' : 'btn-primary'} btn-xs"
                            data-toggle-user="${esc(u.UserID)}"
                            type="button"
                          >
                            ${u.AccountStatus === 'Active' ? 'Khóa' : 'Kích hoạt'}
                          </button>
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

    document.getElementById('create-user-btn').addEventListener('click', function () {
      openUserModal(null, container);
    });

    body.querySelectorAll('[data-edit-user]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const uid = btn.getAttribute('data-edit-user');
        const user = state.users.find(function (u) { return u.UserID === uid; });
        if (user) openUserModal(user, container);
      });
    });

    body.querySelectorAll('[data-toggle-user]').forEach(function (btn) {
      btn.addEventListener('click', async function () {
        const uid = btn.getAttribute('data-toggle-user');
        const user = state.users.find(function (u) { return u.UserID === uid; });
        if (!user) return;
        const nextStatus = user.AccountStatus === 'Active' ? 'Inactive' : 'Active';
        try {
          await window.FTM.api.call('users.update', {
            userId: uid,
            accountStatus: nextStatus,
          });
          window.FTM.toast(`Đã ${nextStatus === 'Active' ? 'kích hoạt' : 'khóa'} tài khoản ${user.Username}.`, 'success');
          await render(container);
        } catch (err) {
          window.FTM.toast(err.message, 'error');
        }
      });
    });
  }

  function openUserModal(user, container) {
    const isEdit = Boolean(user);
    const esc = window.FTM.escapeHtml;

    const html = `
      <form id="user-account-form">
        <div class="form-group">
          <label for="ua-username">Tên đăng nhập *</label>
          <input id="ua-username" type="text" value="${esc(user ? user.Username : '')}" ${isEdit ? 'disabled' : 'required'} placeholder="vd: minh_st" />
        </div>
        <div class="form-group">
          <label for="ua-password">${isEdit ? 'Mật khẩu mới (để trống nếu không đổi)' : 'Mật khẩu * (tối thiểu 6 ký tự)'}</label>
          <input id="ua-password" type="password" ${isEdit ? '' : 'required'} placeholder="Nhập mật khẩu" />
        </div>
        <div class="form-grid">
          <div class="form-group">
            <label for="ua-role">Vai trò</label>
            <select id="ua-role">
              <option value="Member" ${!user || user.Role === 'Member' ? 'selected' : ''}>Member</option>
              <option value="Admin" ${user && user.Role === 'Admin' ? 'selected' : ''}>Admin</option>
            </select>
          </div>
          <div class="form-group">
            <label for="ua-status">Trạng thái</label>
            <select id="ua-status">
              <option value="Active" ${!user || user.AccountStatus === 'Active' ? 'selected' : ''}>Active</option>
              <option value="Inactive" ${user && user.AccountStatus === 'Inactive' ? 'selected' : ''}>Inactive (Khóa)</option>
            </select>
          </div>
        </div>
        <div class="form-group">
          <label for="ua-player">Liên kết hồ sơ cầu thủ</label>
          <select id="ua-player">
            <option value="">-- Không liên kết --</option>
            ${state.players.map(function (p) {
              return `<option value="${esc(p.PlayerID)}" ${user && user.PlayerID === p.PlayerID ? 'selected' : ''}>#${esc(p.JerseyNumber)} ${esc(p.FullName)} (${esc(p.PrimaryPosition)})</option>`;
            }).join('')}
          </select>
        </div>
        <div class="modal-actions">
          <button type="button" class="btn btn-secondary" onclick="window.FTM.closeModal()">Hủy</button>
          <button type="submit" class="btn btn-primary" id="ua-save-btn">${isEdit ? 'Cập nhật' : 'Tạo tài khoản'}</button>
        </div>
      </form>
    `;

    window.FTM.openModal(isEdit ? `Sửa tài khoản: ${user.Username}` : 'Tạo tài khoản mới', html);

    document.getElementById('user-account-form').addEventListener('submit', async function (e) {
      e.preventDefault();
      const btn = document.getElementById('ua-save-btn');
      btn.disabled = true;

      try {
        if (isEdit) {
          await window.FTM.api.call('users.update', {
            userId: user.UserID,
            role: document.getElementById('ua-role').value,
            accountStatus: document.getElementById('ua-status').value,
            playerId: document.getElementById('ua-player').value,
            newPassword: document.getElementById('ua-password').value,
          });
          window.FTM.toast('Cập nhật tài khoản thành công!', 'success');
        } else {
          await window.FTM.api.call('users.create', {
            username: document.getElementById('ua-username').value.trim(),
            password: document.getElementById('ua-password').value,
            role: document.getElementById('ua-role').value,
            status: document.getElementById('ua-status').value,
            playerId: document.getElementById('ua-player').value,
          });
          window.FTM.toast('Tạo tài khoản mới thành công!', 'success');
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

  function renderWeightsTab(body, container) {
    const weights = state.settings.positionWeights || {};

    body.innerHTML = `
      <div class="card">
        <div class="card-header">
          <h3 class="card-title"><i data-lucide="sliders"></i> Trọng số tính điểm Overall theo vị trí</h3>
          <button id="reset-weights-btn" class="btn btn-secondary btn-sm" type="button">Mặc định (1.0 bằng nhau)</button>
        </div>
        <p class="help-text" style="margin-top:0;">
          Khi tất cả trọng số bằng 1, công thức là <code>(Speed + Shooting + Passing + Dribbling + Defending + Physical + Teamwork) / 7 × 10</code>. Thay đổi trọng số sẽ tự động tính lại Overall cho toàn đội.
        </p>
        <form id="weights-form">
          <div class="table-wrap">
            <table class="data-table">
              <thead>
                <tr>
                  <th>Vị trí</th>
                  ${CRITERIA.map(function (c) { return `<th>${c}</th>`; }).join('')}
                </tr>
              </thead>
              <tbody>
                ${POSITIONS.map(function (pos) {
                  const pw = weights[pos] || {};
                  return `
                    <tr>
                      <td>${window.FTM.renderPositionBadge(pos)}</td>
                      ${CRITERIA.map(function (c) {
                        const val = pw[c] !== undefined ? pw[c] : 1;
                        return `
                          <td style="min-width:85px;">
                            <input type="number" step="0.1" min="0.1" max="5" data-w-pos="${pos}" data-w-crit="${c}" value="${val}" />
                          </td>
                        `;
                      }).join('')}
                    </tr>
                  `;
                }).join('')}
              </tbody>
            </table>
          </div>
          <div class="modal-actions">
            <button type="submit" class="btn btn-primary" id="save-weights-btn">Lưu & Tính lại xếp hạng</button>
          </div>
        </form>
      </div>
    `;

    document.getElementById('reset-weights-btn').addEventListener('click', function () {
      body.querySelectorAll('[data-w-pos]').forEach(function (inp) {
        inp.value = '1';
      });
    });

    document.getElementById('weights-form').addEventListener('submit', async function (e) {
      e.preventDefault();
      const btn = document.getElementById('save-weights-btn');
      btn.disabled = true;
      const nextWeights = {};
      POSITIONS.forEach(function (pos) { nextWeights[pos] = {}; });
      body.querySelectorAll('[data-w-pos]').forEach(function (inp) {
        const pos = inp.getAttribute('data-w-pos');
        const crit = inp.getAttribute('data-w-crit');
        nextWeights[pos][crit] = Number(inp.value);
      });

      try {
        await window.FTM.api.call('settings.update', {
          teamName: state.settings.teamName,
          teamLogoUrl: state.settings.teamLogoUrl,
          homePitch: state.settings.homePitch,
          teamDescription: state.settings.teamDescription,
          foundedYear: state.settings.foundedYear,
          positionWeights: nextWeights,
        });
        window.FTM.toast('Đã lưu trọng số và tính lại điểm Overall!', 'success');
        await render(container);
      } catch (err) {
        window.FTM.toast(err.message, 'error');
      } finally {
        btn.disabled = false;
      }
    });
  }

  function renderConnectionTab(body) {
    const esc = window.FTM.escapeHtml;
    const currentUrl = window.FTM.api.getApiUrl();
    body.innerHTML = `
      <div class="card">
        <div class="card-header">
          <h3 class="card-title"><i data-lucide="link"></i> Kết nối Google Apps Script Web App</h3>
        </div>
        <form id="settings-api-form">
          <div class="form-group">
            <label for="settings-api-url">Web App URL</label>
            <input id="settings-api-url" type="url" value="${esc(currentUrl)}" required />
          </div>
          <div class="modal-actions" style="margin-top:8px;">
            <button type="submit" class="btn btn-primary">Kiểm tra & Lưu URL</button>
          </div>
        </form>
      </div>
    `;

    document.getElementById('settings-api-form').addEventListener('submit', async function (e) {
      e.preventDefault();
      const url = document.getElementById('settings-api-url').value.trim();
      try {
        await window.FTM.api.healthCheck(url);
        window.FTM.api.setApiUrl(url);
        window.FTM.toast('Kết nối thành công và đã lưu URL!', 'success');
      } catch (err) {
        window.FTM.toast(err.message, 'error');
      }
    });
  }

  window.FTM.settings = {
    render: render,
  };
})();

