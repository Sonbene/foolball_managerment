/**
 * js/app.js
 * Application bootstrapper, Sidebar Router, Dashboard view,
 * and shared UI utilities (Toast, Modal, Formatting, XSS-safe escaping).
 */

window.FTM = window.FTM || {};

(function () {
  const VIEW_META = {
    dashboard: { title: 'Dashboard', subtitle: 'Tổng quan tình hình đội bóng' },
    players: { title: 'Players', subtitle: 'Quản lý danh sách và hồ sơ cầu thủ' },
    ranking: { title: 'Player Ranking', subtitle: 'Bảng xếp hạng và đánh giá 7 chỉ số' },
    lineup: { title: 'Team Lineup', subtitle: 'Sắp xếp đội hình chiến thuật sân 7' },
    finance: { title: 'Team Finance', subtitle: 'Quản lý thu chi và số dư quỹ đội bóng' },
    settings: { title: 'Settings', subtitle: 'Cài đặt đội bóng, tài khoản và hệ thống' },
  };

  window.FTM.state = {
    user: null,
    settings: null,
    players: [],
    currentView: 'dashboard',
  };

  /* ---------- Shared Utilities ---------- */
  window.FTM.escapeHtml = function (str) {
    return String(str === null || str === undefined ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  };

  window.FTM.getInitials = function (name) {
    const parts = String(name || 'P').trim().split(/\s+/);
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  };

  window.FTM.renderAvatar = function (player, sizeClass) {
    const esc = window.FTM.escapeHtml;
    const cls = sizeClass || 'avatar-sm';
    const initials = esc(window.FTM.getInitials(player && player.FullName));
    if (player && player.AvatarUrl) {
      return `<div class="${cls}"><img src="${esc(player.AvatarUrl)}" alt="${esc(player.FullName)}" onerror="this.parentElement.textContent='${initials}'" /></div>`;
    }
    return `<div class="${cls}">${initials}</div>`;
  };

  window.FTM.renderPositionBadge = function (pos) {
    const esc = window.FTM.escapeHtml;
    return `<span class="pos-badge pos-${esc(pos)}">${esc(pos)}</span>`;
  };

  window.FTM.formatCurrency = function (amount) {
    const num = Number(amount) || 0;
    return new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(num);
  };

  window.FTM.formatDateTime = function (isoStr) {
    if (!isoStr) return '';
    try {
      return new Date(isoStr).toLocaleString('vi-VN');
    } catch (e) {
      return String(isoStr);
    }
  };

  window.FTM.refreshIcons = function () {
    if (window.lucide && typeof window.lucide.createIcons === 'function') {
      window.lucide.createIcons();
    }
  };

  window.FTM.toast = function (message, type) {
    const container = document.getElementById('toast-container');
    if (!container) return;
    const el = document.createElement('div');
    el.className = `toast ${type || 'info'}`;
    el.textContent = message;
    container.appendChild(el);
    setTimeout(function () {
      el.remove();
    }, 4000);
  };

  window.FTM.openModal = function (title, bodyHtml) {
    document.getElementById('modal-title').textContent = title;
    document.getElementById('modal-body').innerHTML = bodyHtml;
    document.getElementById('modal-overlay').classList.remove('hidden');
    window.FTM.refreshIcons();
  };

  window.FTM.closeModal = function () {
    document.getElementById('modal-overlay').classList.add('hidden');
    document.getElementById('modal-body').innerHTML = '';
  };

  window.FTM.confirmDialog = function (title, message, onConfirm) {
    const esc = window.FTM.escapeHtml;
    const html = `
      <p style="margin-top:0;color:var(--text-muted);">${esc(message)}</p>
      <div class="modal-actions">
        <button type="button" class="btn btn-secondary" onclick="window.FTM.closeModal()">Hủy</button>
        <button type="button" class="btn btn-danger" id="confirm-dialog-yes">Xác nhận</button>
      </div>
    `;
    window.FTM.openModal(title, html);
    document.getElementById('confirm-dialog-yes').addEventListener('click', async function () {
      const btn = this;
      btn.disabled = true;
      try {
        await onConfirm();
        window.FTM.closeModal();
      } catch (err) {
        window.FTM.toast(err.message, 'error');
        btn.disabled = false;
      }
    });
  };

  window.FTM.applyTeamBranding = function (settings) {
    if (!settings) return;
    const nameEl = document.getElementById('sidebar-team-name');
    const logoBox = document.getElementById('sidebar-team-logo');
    if (nameEl) nameEl.textContent = settings.teamName || 'FC Phong Trào 7x';
    if (logoBox) {
      if (settings.teamLogoUrl) {
        const esc = window.FTM.escapeHtml;
        logoBox.innerHTML = `<img src="${esc(settings.teamLogoUrl)}" alt="Logo" />`;
        const img = logoBox.querySelector('img');
        if (img) {
          img.addEventListener('error', function () {
            logoBox.innerHTML = '<i data-lucide="trophy"></i>';
            window.FTM.refreshIcons();
          });
        }
      } else {
        logoBox.innerHTML = `<i data-lucide="trophy"></i>`;
      }
    }
  };

  /* ---------- Screen Switching & Navigation ---------- */
  window.FTM.showAuthScreen = function () {
    document.getElementById('auth-screen').classList.remove('hidden');
    document.getElementById('app-shell').classList.add('hidden');
    window.FTM.refreshIcons();
  };

  window.FTM.enterApp = async function (user) {
    window.FTM.state.user = user;
    document.getElementById('auth-screen').classList.add('hidden');
    document.getElementById('app-shell').classList.remove('hidden');

    document.getElementById('sidebar-username').textContent = user.Username;
    document.getElementById('sidebar-user-avatar').textContent = user.Username.slice(0, 1).toUpperCase();
    document.getElementById('sidebar-role-badge').textContent = user.Role;

    if (window.FTM.state.settings) {
      window.FTM.applyTeamBranding(window.FTM.state.settings);
    }

    await navigateTo('dashboard');
  };

  async function navigateTo(view) {
    window.FTM.state.currentView = view;
    const meta = VIEW_META[view] || VIEW_META.dashboard;
    document.getElementById('page-title').textContent = meta.title;
    document.getElementById('page-subtitle').textContent = meta.subtitle;

    document.querySelectorAll('.nav-item').forEach(function (btn) {
      btn.classList.toggle('active', btn.getAttribute('data-view') === view);
    });

    closeMobileSidebar();

    const loader = document.getElementById('view-loader');
    const container = document.getElementById('view-container');
    loader.classList.remove('hidden');
    container.innerHTML = '';

    try {
      if (view === 'dashboard') await renderDashboard(container);
      else if (view === 'players') await window.FTM.players.render(container);
      else if (view === 'ranking') await window.FTM.ranking.render(container);
      else if (view === 'lineup') await window.FTM.lineup.render(container);
      else if (view === 'finance') await window.FTM.finance.render(container);
      else if (view === 'settings') await window.FTM.settings.render(container);
    } catch (err) {
      container.innerHTML = `
        <div class="card empty-state">
          <i data-lucide="alert-triangle"></i>
          <h3>Không thể tải dữ liệu</h3>
          <p>${window.FTM.escapeHtml(err.message)}</p>
          <button class="btn btn-primary btn-sm" type="button" id="retry-view-btn">Thử lại</button>
        </div>
      `;
      const retryBtn = document.getElementById('retry-view-btn');
      if (retryBtn) retryBtn.addEventListener('click', function () { navigateTo(view); });
      window.FTM.refreshIcons();
    } finally {
      loader.classList.add('hidden');
    }
  }

  /* ---------- Dashboard View ---------- */
  async function renderDashboard(container) {
    const data = await window.FTM.api.call('dashboard.get', {});
    window.FTM.state.settings = data.settings;
    window.FTM.applyTeamBranding(data.settings);

    const esc = window.FTM.escapeHtml;
    const fmt = window.FTM.formatCurrency;
    const s = data.settings;
    const st = data.stats;
    const positions = ['GK', 'CB', 'LB/RB', 'CM', 'LM/RM', 'CAM', 'ST'];

    let lineupHtml = `
      <div class="empty-state" style="padding:28px 10px;">
        <i data-lucide="clipboard-list"></i>
        <h3>Chưa có đội hình nào</h3>
        <p>Vào mục Team Lineup để tạo sơ đồ đội hình sân 7 đầu tiên.</p>
        <button class="btn btn-primary btn-sm" data-goto="lineup" type="button">Mở Team Lineup</button>
      </div>
    `;

    if (data.latestLineup) {
      const slotMap = {};
      const playersList = [];
      (data.latestLineup.Starters || []).forEach(function (item) {
        if (item.PlayerID) {
          slotMap[item.SlotKey] = item.PlayerID;
          if (item.Player) playersList.push(item.Player);
        }
      });
      lineupHtml = `
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;font-size:13px;">
          <strong>${esc(data.latestLineup.Name)}</strong>
          <span class="badge badge-primary">Sơ đồ ${esc(data.latestLineup.Formation)}</span>
        </div>
        ${window.FTM.lineup.renderPitchHtml(data.latestLineup.Formation, slotMap, playersList, { readonly: true, mini: true })}
      `;
    }

    container.innerHTML = `
      <div class="card dashboard-hero">
        <div class="hero-team">
          <div class="hero-logo">
            ${s.teamLogoUrl ? `<img src="${esc(s.teamLogoUrl)}" alt="Logo" onerror="this.remove()" />` : `<i data-lucide="trophy"></i>`}
          </div>
          <div>
            <h2>${esc(s.teamName)}</h2>
            <div class="hero-meta">
              ${s.homePitch ? `<span><i data-lucide="map-pin" style="width:14px;height:14px;vertical-align:-2px;"></i> ${esc(s.homePitch)}</span>` : ''}
              ${s.foundedYear ? `<span>Thành lập: ${esc(s.foundedYear)}</span>` : ''}
            </div>
            ${s.teamDescription ? `<p style="margin:6px 0 0;color:var(--text-muted);font-size:13px;">${esc(s.teamDescription)}</p>` : ''}
          </div>
        </div>
        <button class="btn btn-secondary btn-sm" data-goto="players" type="button">
          <i data-lucide="users"></i><span>Xem đội hình cầu thủ</span>
        </button>
      </div>

      <div class="stats-grid">
        <div class="stat-card">
          <div>
            <div class="stat-label">Tổng số cầu thủ</div>
            <div class="stat-value">${st.totalPlayers}</div>
            <div class="stat-sub">${st.activePlayers} đang hoạt động (Active)</div>
          </div>
          <div class="stat-icon"><i data-lucide="users"></i></div>
        </div>

        <div class="stat-card" style="cursor:pointer;" data-goto="finance">
          <div>
            <div class="stat-label">Số dư quỹ hiện tại</div>
            <div class="stat-value" style="color:${st.currentBalance >= 0 ? 'var(--primary)' : 'var(--danger)'};">${fmt(st.currentBalance)}</div>
            <div class="stat-sub">Thu ${fmt(st.totalIncome)} · Chi ${fmt(st.totalExpense)}</div>
          </div>
          <div class="stat-icon"><i data-lucide="wallet"></i></div>
        </div>

        <div class="stat-card" style="cursor:pointer;" data-goto="ranking">
          <div>
            <div class="stat-label">Điểm đánh giá TB</div>
            <div class="stat-value" style="color:var(--primary);">${st.averageOverall || '—'}</div>
            <div class="stat-sub">Thang điểm 0–100</div>
          </div>
          <div class="stat-icon"><i data-lucide="award"></i></div>
        </div>

        <div class="stat-card" style="cursor:pointer;" data-goto="lineup">
          <div>
            <div class="stat-label">Đội hình đã lưu</div>
            <div class="stat-value">${st.totalLineups}</div>
            <div class="stat-sub">${data.latestLineup ? 'Đang dùng: ' + esc(data.latestLineup.Formation) : 'Chưa thiết lập'}</div>
          </div>
          <div class="stat-icon"><i data-lucide="clipboard-list"></i></div>
        </div>
      </div>

      <div class="card" style="margin-bottom:18px;">
        <div class="card-header">
          <h3 class="card-title"><i data-lucide="grid"></i> Phân bố cầu thủ Active theo vị trí</h3>
        </div>
        <div class="pos-counts-grid">
          ${positions.map(function (pos) {
            return `
              <div class="pos-count-tile">
                ${window.FTM.renderPositionBadge(pos)}
                <div class="count">${st.positionCounts[pos] || 0}</div>
              </div>
            `;
          }).join('')}
        </div>
      </div>

      <div class="dashboard-grid">
        <div class="card">
          <div class="card-header">
            <h3 class="card-title"><i data-lucide="star"></i> Top 5 cầu thủ xếp hạng cao nhất</h3>
            <button class="btn btn-ghost btn-xs" data-goto="ranking" type="button">Xem tất cả</button>
          </div>
          ${data.top5Players.length === 0 ? `
            <div class="empty-state" style="padding:24px 10px;">
              <p>Chưa có cầu thủ nào được chấm điểm đánh giá.</p>
            </div>
          ` : `
            <div style="display:flex;flex-direction:column;gap:10px;">
              ${data.top5Players.map(function (p, i) {
                return `
                  <div style="display:flex;align-items:center;gap:12px;padding:10px;background:var(--bg-input);border-radius:var(--radius-sm);border:1px solid var(--border);">
                    <span class="rank-num ${i < 3 ? 'rank-' + (i + 1) : ''}">${p.Rank || i + 1}</span>
                    ${window.FTM.renderAvatar(p, 'avatar-sm')}
                    <div style="flex:1;min-width:0;">
                      <div style="font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
                        #${esc(p.JerseyNumber)} ${esc(p.FullName)}
                      </div>
                      <div style="font-size:12px;color:var(--text-muted);">${window.FTM.renderPositionBadge(p.PrimaryPosition)}</div>
                    </div>
                    <div style="text-align:right;">
                      <strong style="font-size:16px;color:var(--primary);">${p.Overall}</strong>
                      <div class="help-text">OVR</div>
                    </div>
                  </div>
                `;
              }).join('')}
            </div>
          `}
        </div>

        <div class="card">
          <div class="card-header">
            <h3 class="card-title"><i data-lucide="shield"></i> Đội hình gần nhất</h3>
            <button class="btn btn-ghost btn-xs" data-goto="lineup" type="button">Chi tiết</button>
          </div>
          ${lineupHtml}
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <h3 class="card-title"><i data-lucide="receipt"></i> Giao dịch quỹ gần đây</h3>
          <button class="btn btn-ghost btn-xs" data-goto="finance" type="button">Quản lý quỹ</button>
        </div>
        ${data.recentTransactions.length === 0 ? `
          <p class="help-text" style="margin:0;">Chưa có giao dịch tài chính nào.</p>
        ` : `
          <div class="table-wrap">
            <table class="data-table">
              <thead>
                <tr><th>Ngày</th><th>Loại</th><th>Nội dung</th><th>Người thực hiện</th><th>Số tiền</th></tr>
              </thead>
              <tbody>
                ${data.recentTransactions.map(function (tx) {
                  const inc = tx.Type === 'Income';
                  return `
                    <tr class="${tx.Status === 'Cancelled' ? 'is-cancelled' : ''}">
                      <td>${esc(tx.TransactionDate)}</td>
                      <td><span class="badge ${inc ? 'badge-primary' : 'badge-danger'}">${inc ? 'Thu' : 'Chi'}</span></td>
                      <td>${esc(tx.Description)}</td>
                      <td>${esc(tx.Actor)}</td>
                      <td style="font-weight:700;color:${inc ? 'var(--primary)' : '#FCA5A5'};">${inc ? '+' : '-'}${fmt(tx.Amount)}</td>
                    </tr>
                  `;
                }).join('')}
              </tbody>
            </table>
          </div>
        `}
      </div>
    `;

    container.querySelectorAll('[data-goto]').forEach(function (el) {
      el.addEventListener('click', function () {
        navigateTo(el.getAttribute('data-goto'));
      });
    });

    window.FTM.refreshIcons();
  }

  /* ---------- Sidebar & Global Events ---------- */
  function openMobileSidebar() {
    document.getElementById('sidebar').classList.add('open');
    document.getElementById('sidebar-backdrop').classList.remove('hidden');
  }

  function closeMobileSidebar() {
    document.getElementById('sidebar').classList.remove('open');
    document.getElementById('sidebar-backdrop').classList.add('hidden');
  }

  document.addEventListener('DOMContentLoaded', function () {
    document.querySelectorAll('.nav-item').forEach(function (btn) {
      btn.addEventListener('click', function () {
        navigateTo(btn.getAttribute('data-view'));
      });
    });

    document.getElementById('refresh-view-btn').addEventListener('click', function () {
      navigateTo(window.FTM.state.currentView);
    });

    document.getElementById('mobile-menu-btn').addEventListener('click', openMobileSidebar);
    document.getElementById('sidebar-close-btn').addEventListener('click', closeMobileSidebar);
    document.getElementById('sidebar-backdrop').addEventListener('click', closeMobileSidebar);

    document.getElementById('modal-close-btn').addEventListener('click', window.FTM.closeModal);
    document.getElementById('modal-overlay').addEventListener('click', function (e) {
      if (e.target === this) window.FTM.closeModal();
    });

    window.FTM.refreshIcons();
    window.FTM.auth.init();
  });
})();
