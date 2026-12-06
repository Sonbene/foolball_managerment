/**
 * js/ranking.js
 * Player Ranking leaderboard, 7-criteria evaluation modal, and custom SVG Radar Chart.
 */

window.FTM = window.FTM || {};

(function () {
  const POSITIONS = ['GK', 'CB', 'LB/RB', 'CM', 'LM/RM', 'CAM', 'ST'];
  const CRITERIA = [
    { key: 'Speed', label: 'Tốc độ', short: 'SPD' },
    { key: 'Shooting', label: 'Dứt điểm', short: 'SHO' },
    { key: 'Passing', label: 'Chuyền bóng', short: 'PAS' },
    { key: 'Dribbling', label: 'Rê bóng', short: 'DRI' },
    { key: 'Defending', label: 'Phòng ngự', short: 'DEF' },
    { key: 'Physical', label: 'Thể lực', short: 'PHY' },
    { key: 'Teamwork', label: 'Phối hợp', short: 'TEM' },
  ];

  let state = {
    list: [],
    posFilter: 'ALL',
    selectedPlayerId: null,
  };

  async function render(container) {
    state.list = await window.FTM.api.call('ranking.list', {});
    if (!state.selectedPlayerId && state.list.length > 0) {
      state.selectedPlayerId = state.list[0].PlayerID;
    }
    draw(container);
  }

  function getFiltered() {
    return state.list.filter(function (item) {
      if (state.posFilter === 'ALL') return true;
      return item.PrimaryPosition === state.posFilter;
    });
  }

  function draw(container) {
    const admin = window.FTM.auth.isAdmin();
    const filtered = getFiltered();
    const selected = state.list.find(function (r) { return r.PlayerID === state.selectedPlayerId; }) || filtered[0] || null;
    const esc = window.FTM.escapeHtml;

    container.innerHTML = `
      <div class="toolbar">
        <div class="toolbar-filters">
          <select id="ranking-pos-filter" class="filter-select">
            <option value="ALL" ${state.posFilter === 'ALL' ? 'selected' : ''}>Tất cả vị trí</option>
            ${POSITIONS.map(function (pos) {
              return `<option value="${pos}" ${state.posFilter === pos ? 'selected' : ''}>${pos}</option>`;
            }).join('')}
          </select>
          <span class="help-text">Chọn một cầu thủ trong bảng để xem biểu đồ Radar chi tiết.</span>
        </div>
      </div>

      ${filtered.length === 0 ? `
        <div class="card empty-state">
          <i data-lucide="award"></i>
          <h3>Chưa có dữ liệu xếp hạng</h3>
          <p>Thêm cầu thủ và chấm điểm đánh giá để hiển thị bảng xếp hạng.</p>
        </div>
      ` : `
        <div class="ranking-layout">
          <div class="card">
            <div class="card-header">
              <h3 class="card-title"><i data-lucide="trophy"></i> Bảng xếp hạng cầu thủ</h3>
            </div>
            <div class="table-wrap">
              <table class="data-table">
                <thead>
                  <tr>
                    <th>Hạng</th>
                    <th>Cầu thủ</th>
                    <th>Vị trí</th>
                    <th>Overall</th>
                    <th>SPD</th>
                    <th>SHO</th>
                    <th>PAS</th>
                    <th>DRI</th>
                    <th>DEF</th>
                    <th>PHY</th>
                    <th>TEM</th>
                    ${admin ? '<th>Chấm điểm</th>' : ''}
                  </tr>
                </thead>
                <tbody>
                  ${filtered.map(function (item) {
                    const isSel = selected && selected.PlayerID === item.PlayerID;
                    const rankClass = item.Rank && item.Rank <= 3 ? `rank-${item.Rank}` : '';
                    return `
                      <tr class="${isSel ? 'is-selected' : ''}" data-select-player="${esc(item.PlayerID)}" style="cursor:pointer;">
                        <td>
                          <span class="rank-num ${rankClass}">${item.Rank ? item.Rank : '—'}</span>
                        </td>
                        <td>
                          <div class="player-cell">
                            ${window.FTM.renderAvatar(item, 'avatar-sm')}
                            <div>
                              <div style="font-weight:600;">#${esc(item.JerseyNumber)} ${esc(item.FullName)}</div>
                              <div style="font-size:11px;color:var(--text-muted);">${item.Nickname ? esc(item.Nickname) : ''}</div>
                            </div>
                          </div>
                        </td>
                        <td>${window.FTM.renderPositionBadge(item.PrimaryPosition)}</td>
                        <td style="min-width:115px;">
                          <div class="overall-bar-wrap">
                            <strong style="color:var(--primary);min-width:34px;">${item.HasRating ? item.Overall : '—'}</strong>
                            <div class="overall-bar">
                              <div class="overall-bar-fill" style="width:${item.HasRating ? Math.min(100, item.Overall) : 0}%;"></div>
                            </div>
                          </div>
                        </td>
                        ${CRITERIA.map(function (c) {
                          return `<td>${item.HasRating ? item.Stats[c.key] : '—'}</td>`;
                        }).join('')}
                        ${admin ? `
                          <td>
                            <button class="btn btn-secondary btn-xs" data-rate-id="${esc(item.PlayerID)}" type="button">
                              <i data-lucide="sliders-horizontal"></i> Chấm
                            </button>
                          </td>
                        ` : ''}
                      </tr>
                    `;
                  }).join('')}
                </tbody>
              </table>
            </div>
          </div>

          <div class="card">
            <div class="card-header">
              <h3 class="card-title"><i data-lucide="radar"></i> Phân tích chỉ số</h3>
              ${selected && admin ? `
                <button class="btn btn-primary btn-xs" id="radar-rate-btn" data-rate-id="${esc(selected.PlayerID)}" type="button">
                  <i data-lucide="sliders-horizontal"></i> Cập nhật điểm
                </button>
              ` : ''}
            </div>
            ${selected ? renderRadarPanel(selected) : ''}
          </div>
        </div>
      `}
    `;

    bindEvents(container);
    window.FTM.refreshIcons();
  }

  function renderRadarPanel(player) {
    const esc = window.FTM.escapeHtml;
    return `
      <div class="radar-wrap">
        <div style="display:flex;align-items:center;gap:12px;width:100%;">
          ${window.FTM.renderAvatar(player, 'avatar-sm')}
          <div style="flex:1;min-width:0;">
            <div style="font-weight:700;">#${esc(player.JerseyNumber)} ${esc(player.FullName)}</div>
            <div style="font-size:12px;color:var(--text-muted);">
              ${window.FTM.renderPositionBadge(player.PrimaryPosition)}
              <span style="margin-left:6px;">Overall: <strong style="color:var(--primary);">${player.HasRating ? player.Overall + '/100' : 'Chưa chấm'}</strong></span>
            </div>
          </div>
        </div>
        ${buildRadarSvg(player.Stats)}
        <div class="criteria-list">
          ${CRITERIA.map(function (c) {
            const val = player.HasRating ? player.Stats[c.key] : '—';
            return `
              <div class="criteria-item">
                <span style="color:var(--text-muted);">${c.label}</span>
                <strong style="color:var(--text-main);">${val}${player.HasRating ? '/10' : ''}</strong>
              </div>
            `;
          }).join('')}
        </div>
      </div>
    `;
  }

  /**
   * Generates a crisp 7-axis SVG Radar Chart without external charting dependencies.
   */
  function buildRadarSvg(stats) {
    const size = 260;
    const cx = size / 2;
    const cy = size / 2;
    const maxRadius = 88;
    const levels = 5; // 2, 4, 6, 8, 10
    const total = CRITERIA.length;

    function polarPoint(index, ratio) {
      const angle = (-Math.PI / 2) + (index * 2 * Math.PI) / total;
      return {
        x: cx + Math.cos(angle) * maxRadius * ratio,
        y: cy + Math.sin(angle) * maxRadius * ratio,
      };
    }

    let ringsSvg = '';
    for (let lv = 1; lv <= levels; lv++) {
      const ratio = lv / levels;
      const pts = CRITERIA.map(function (_, i) {
        const p = polarPoint(i, ratio);
        return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
      }).join(' ');
      ringsSvg += `<polygon points="${pts}" fill="none" stroke="rgba(255,255,255,0.10)" stroke-width="1" />`;
    }

    let axesSvg = '';
    let labelsSvg = '';
    CRITERIA.forEach(function (c, i) {
      const edge = polarPoint(i, 1);
      const lbl = polarPoint(i, 1.22);
      axesSvg += `<line x1="${cx}" y1="${cy}" x2="${edge.x.toFixed(1)}" y2="${edge.y.toFixed(1)}" stroke="rgba(255,255,255,0.12)" stroke-width="1" />`;
      labelsSvg += `<text x="${lbl.x.toFixed(1)}" y="${lbl.y.toFixed(1)}" fill="#9CA3AF" font-size="11" font-weight="600" text-anchor="middle" dominant-baseline="middle">${c.short}</text>`;
    });

    const dataPoints = CRITERIA.map(function (c, i) {
      const val = Math.max(0, Math.min(10, Number(stats[c.key]) || 0));
      const p = polarPoint(i, val / 10);
      return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
    }).join(' ');

    const dotsSvg = CRITERIA.map(function (c, i) {
      const val = Math.max(0, Math.min(10, Number(stats[c.key]) || 0));
      const p = polarPoint(i, val / 10);
      return `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="3.5" fill="#32CD70" />`;
    }).join('');

    return `
      <svg class="radar-svg" viewBox="0 0 ${size} ${size}" aria-label="Biểu đồ Radar 7 chỉ số">
        ${ringsSvg}
        ${axesSvg}
        <polygon points="${dataPoints}" fill="rgba(50, 205, 112, 0.25)" stroke="#32CD70" stroke-width="2" />
        ${dotsSvg}
        ${labelsSvg}
      </svg>
    `;
  }

  function bindEvents(container) {
    const posSelect = document.getElementById('ranking-pos-filter');
    if (posSelect) {
      posSelect.addEventListener('change', function (e) {
        state.posFilter = e.target.value;
        draw(container);
      });
    }

    container.querySelectorAll('[data-select-player]').forEach(function (row) {
      row.addEventListener('click', function (e) {
        if (e.target.closest('[data-rate-id]')) return;
        state.selectedPlayerId = row.getAttribute('data-select-player');
        draw(container);
      });
    });

    container.querySelectorAll('[data-rate-id]').forEach(function (btn) {
      btn.addEventListener('click', function (e) {
        e.stopPropagation();
        const pid = btn.getAttribute('data-rate-id');
        const player = state.list.find(function (r) { return r.PlayerID === pid; });
        if (player) openRatingModal(player, container);
      });
    });
  }

  function computePreviewOverall(scores, primaryPos) {
    const weightsMap = (window.FTM.state.settings && window.FTM.state.settings.positionWeights) || {};
    const posW = weightsMap[primaryPos] || {};
    let wSum = 0;
    let wTotal = 0;
    CRITERIA.forEach(function (c) {
      const w = Number(posW[c.key]);
      const weight = Number.isFinite(w) && w > 0 ? w : 1;
      wSum += (Number(scores[c.key]) || 0) * weight;
      wTotal += weight;
    });
    if (wTotal <= 0) return 0;
    return Math.round(((wSum / wTotal) * 10) * 10) / 10;
  }

  function openRatingModal(player, container) {
    const esc = window.FTM.escapeHtml;
    const initialStats = {};
    CRITERIA.forEach(function (c) {
      initialStats[c.key] = player.HasRating ? Number(player.Stats[c.key]) : 6;
    });

    const html = `
      <form id="rating-form">
        <div style="display:flex;align-items:center;justify-content:space-between;padding:12px;background:var(--bg-input);border-radius:var(--radius-sm);margin-bottom:16px;">
          <div>
            <strong>#${esc(player.JerseyNumber)} ${esc(player.FullName)}</strong>
            <div class="help-text">Vị trí chính: ${esc(player.PrimaryPosition)}</div>
          </div>
          <div style="text-align:right;">
            <div class="help-text">Overall dự kiến</div>
            <div id="rating-preview-overall" style="font-size:24px;font-weight:800;color:var(--primary);">
              ${computePreviewOverall(initialStats, player.PrimaryPosition)}
            </div>
          </div>
        </div>

        ${CRITERIA.map(function (c) {
          const val = initialStats[c.key];
          return `
            <div class="form-group">
              <div style="display:flex;justify-content:space-between;align-items:center;">
                <label for="rate-${c.key}">${c.label} (${c.short})</label>
                <strong id="rate-val-${c.key}" style="color:var(--primary);">${val}</strong>
              </div>
              <input id="rate-${c.key}" data-crit="${c.key}" type="range" min="1" max="10" step="0.5" value="${val}" style="accent-color:var(--primary);width:100%;" />
            </div>
          `;
        }).join('')}

        <div class="modal-actions">
          <button type="button" class="btn btn-secondary" onclick="window.FTM.closeModal()">Hủy</button>
          <button type="submit" class="btn btn-primary" id="save-rating-btn">Lưu điểm đánh giá</button>
        </div>
      </form>
    `;

    window.FTM.openModal('Chấm điểm cầu thủ', html);

    const form = document.getElementById('rating-form');
    const previewEl = document.getElementById('rating-preview-overall');

    form.querySelectorAll('input[type="range"]').forEach(function (slider) {
      slider.addEventListener('input', function () {
        const key = slider.getAttribute('data-crit');
        document.getElementById(`rate-val-${key}`).textContent = slider.value;
        const current = {};
        CRITERIA.forEach(function (c) {
          current[c.key] = Number(document.getElementById(`rate-${c.key}`).value);
        });
        previewEl.textContent = computePreviewOverall(current, player.PrimaryPosition);
      });
    });

    form.addEventListener('submit', async function (e) {
      e.preventDefault();
      const btn = document.getElementById('save-rating-btn');
      btn.disabled = true;
      const stats = {};
      CRITERIA.forEach(function (c) {
        stats[c.key] = Number(document.getElementById(`rate-${c.key}`).value);
      });

      try {
        await window.FTM.api.call('ranking.update', {
          playerId: player.PlayerID,
          stats: stats,
        });
        state.selectedPlayerId = player.PlayerID;
        window.FTM.toast('Cập nhật điểm đánh giá thành công!', 'success');
        window.FTM.closeModal();
        await render(container);
      } catch (err) {
        window.FTM.toast(err.message, 'error');
      } finally {
        btn.disabled = false;
      }
    });
  }

  window.FTM.ranking = {
    render: render,
  };
})();

