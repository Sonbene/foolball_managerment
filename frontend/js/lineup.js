/**
 * js/lineup.js
 * 7-a-side Tactical Lineup Builder:
 * - Presets: 2-3-1, 3-2-1, 2-1-2-1, 3-1-2
 * - Supports both Drag-and-Drop and Click-to-Assign (mobile-friendly)
 * - Strictly prevents duplicate players across starters & substitutes
 */

window.FTM = window.FTM || {};

(function () {
  const FORMATIONS = {
    '2-3-1': [
      { slotKey: 'GK', label: 'GK', x: 50, y: 87 },
      { slotKey: 'S1', label: 'CB', x: 32, y: 68 },
      { slotKey: 'S2', label: 'CB', x: 68, y: 68 },
      { slotKey: 'S3', label: 'LM', x: 18, y: 44 },
      { slotKey: 'S4', label: 'CM', x: 50, y: 46 },
      { slotKey: 'S5', label: 'RM', x: 82, y: 44 },
      { slotKey: 'S6', label: 'ST', x: 50, y: 18 },
    ],
    '3-2-1': [
      { slotKey: 'GK', label: 'GK', x: 50, y: 87 },
      { slotKey: 'S1', label: 'LB', x: 20, y: 67 },
      { slotKey: 'S2', label: 'CB', x: 50, y: 70 },
      { slotKey: 'S3', label: 'RB', x: 80, y: 67 },
      { slotKey: 'S4', label: 'CM', x: 34, y: 43 },
      { slotKey: 'S5', label: 'CM', x: 66, y: 43 },
      { slotKey: 'S6', label: 'ST', x: 50, y: 18 },
    ],
    '2-1-2-1': [
      { slotKey: 'GK', label: 'GK', x: 50, y: 87 },
      { slotKey: 'S1', label: 'CB', x: 32, y: 70 },
      { slotKey: 'S2', label: 'CB', x: 68, y: 70 },
      { slotKey: 'S3', label: 'CM', x: 50, y: 53 },
      { slotKey: 'S4', label: 'LM', x: 26, y: 34 },
      { slotKey: 'S5', label: 'RM', x: 74, y: 34 },
      { slotKey: 'S6', label: 'ST', x: 50, y: 16 },
    ],
    '3-1-2': [
      { slotKey: 'GK', label: 'GK', x: 50, y: 87 },
      { slotKey: 'S1', label: 'LB', x: 20, y: 68 },
      { slotKey: 'S2', label: 'CB', x: 50, y: 71 },
      { slotKey: 'S3', label: 'RB', x: 80, y: 68 },
      { slotKey: 'S4', label: 'CM', x: 50, y: 46 },
      { slotKey: 'S5', label: 'ST', x: 34, y: 20 },
      { slotKey: 'S6', label: 'ST', x: 66, y: 20 },
    ],
  };

  let state = {
    lineups: [],
    players: [],
    selectedLineupId: null,
    draft: null, // { lineupId, name, formation, notes, isActive, slotAssignments: { slotKey: playerId }, subs: [playerId] }
    poolSearch: '',
  };

  async function render(container) {
    const [lineups, players] = await Promise.all([
      window.FTM.api.call('lineups.list', {}),
      window.FTM.api.call('players.list', {}),
    ]);
    state.lineups = lineups;
    state.players = players;

    if (!state.selectedLineupId && lineups.length > 0) {
      const active = lineups.find(function (l) { return l.IsActive; }) || lineups[0];
      loadLineupIntoDraft(active);
    } else if (state.selectedLineupId) {
      const found = lineups.find(function (l) { return l.LineupID === state.selectedLineupId; });
      if (found) {
        loadLineupIntoDraft(found);
      } else if (lineups.length > 0) {
        loadLineupIntoDraft(lineups[0]);
      } else {
        createEmptyDraft();
      }
    } else {
      createEmptyDraft();
    }

    draw(container);
  }

  function createEmptyDraft() {
    state.selectedLineupId = null;
    state.draft = {
      lineupId: '',
      name: 'Đội hình sân 7 mới',
      formation: '2-3-1',
      notes: '',
      isActive: state.lineups.length === 0,
      slotAssignments: {},
      subs: [],
    };
  }

  function loadLineupIntoDraft(lineup) {
    state.selectedLineupId = lineup.LineupID;
    const slotAssignments = {};
    (lineup.Starters || []).forEach(function (s) {
      if (s.PlayerID) slotAssignments[s.SlotKey] = s.PlayerID;
    });
    const subs = (lineup.Subs || [])
      .map(function (sub) { return sub.PlayerID; })
      .filter(Boolean);

    state.draft = {
      lineupId: lineup.LineupID,
      name: lineup.Name,
      formation: FORMATIONS[lineup.Formation] ? lineup.Formation : '2-3-1',
      notes: lineup.Notes || '',
      isActive: Boolean(lineup.IsActive),
      slotAssignments: slotAssignments,
      subs: subs,
    };
  }

  function getPlayerById(pid) {
    return state.players.find(function (p) { return p.PlayerID === pid; }) || null;
  }

  function isPlayerAssigned(pid) {
    if (!state.draft) return false;
    const inStarter = Object.values(state.draft.slotAssignments).indexOf(pid) !== -1;
    const inSub = state.draft.subs.indexOf(pid) !== -1;
    return inStarter || inSub;
  }

  /**
   * Assigns a player to a starter slot, removing them from any prior slot or bench
   * so one player can never appear twice simultaneously.
   */
  function assignPlayerToSlot(playerId, targetSlotKey) {
    if (!state.draft) return;
    // Remember if target slot already held a different player
    const displacedPlayerId = state.draft.slotAssignments[targetSlotKey] || null;
    let sourceSlotKey = null;

    Object.keys(state.draft.slotAssignments).forEach(function (k) {
      if (state.draft.slotAssignments[k] === playerId) {
        sourceSlotKey = k;
        delete state.draft.slotAssignments[k];
      }
    });
    state.draft.subs = state.draft.subs.filter(function (id) { return id !== playerId; });

    state.draft.slotAssignments[targetSlotKey] = playerId;

    // If dragged from another starter slot onto an occupied slot, swap cleanly
    if (sourceSlotKey && sourceSlotKey !== targetSlotKey && displacedPlayerId) {
      state.draft.slotAssignments[sourceSlotKey] = displacedPlayerId;
    }
  }

  function assignPlayerToBench(playerId) {
    if (!state.draft) return;
    Object.keys(state.draft.slotAssignments).forEach(function (k) {
      if (state.draft.slotAssignments[k] === playerId) {
        delete state.draft.slotAssignments[k];
      }
    });
    if (state.draft.subs.indexOf(playerId) === -1) {
      state.draft.subs.push(playerId);
    }
  }

  /**
   * Shared SVG + Nodes pitch renderer (used in both Team Lineup & Dashboard preview).
   */
  function renderPitchHtml(formation, slotAssignments, playersList, options) {
    const opts = options || {};
    const slots = FORMATIONS[formation] || FORMATIONS['2-3-1'];
    const esc = window.FTM.escapeHtml;

    const nodesHtml = slots.map(function (slot) {
      const pid = slotAssignments[slot.slotKey];
      const player = pid ? playersList.find(function (p) { return p.PlayerID === pid; }) : null;
      const displayName = player ? (player.Nickname || player.FullName.split(' ').slice(-2).join(' ')) : slot.label;

      let nodeInner = `<span style="font-size:12px;">${opts.readonly ? slot.label : '+'}</span>`;
      if (player) {
        const initials = esc(window.FTM.getInitials(player.FullName));
        if (player.AvatarUrl) {
          nodeInner = `<img src="${esc(player.AvatarUrl)}" alt="${esc(player.FullName)}" onerror="this.parentElement.textContent='${initials}'" />`;
        } else {
          nodeInner = `<span>${initials}</span>`;
        }
      }

      return `
        <div
          class="pitch-slot"
          data-slot-key="${esc(slot.slotKey)}"
          data-pos-label="${esc(slot.label)}"
          style="left:${slot.x}%;top:${slot.y}%;"
          ${!opts.readonly && player ? `draggable="true" data-drag-player="${esc(player.PlayerID)}"` : ''}
        >
          <div class="pitch-node-wrap">
            <div class="pitch-node ${player ? '' : 'empty'}">${nodeInner}</div>
            ${player ? `<span class="pitch-jersey">#${esc(player.JerseyNumber)}</span>` : ''}
          </div>
          <div class="pitch-label">
            <span class="pitch-pos-tag">${esc(slot.label)}</span>
            ${player ? `<span>${esc(displayName)}</span>` : `<span style="color:var(--text-muted);">${opts.readonly ? 'Trống' : 'Chọn'}</span>`}
          </div>
        </div>
      `;
    }).join('');

    return `
      <div class="pitch-container ${opts.mini ? 'pitch-mini' : ''}">
        <svg class="pitch-lines" viewBox="0 0 300 400" preserveAspectRatio="none" aria-hidden="true">
          <!-- Outer boundary -->
          <rect x="12" y="12" width="276" height="376" fill="none" stroke="rgba(255,255,255,0.42)" stroke-width="2" />
          <!-- Halfway line & center circle -->
          <line x1="12" y1="200" x2="288" y2="200" stroke="rgba(255,255,255,0.38)" stroke-width="2" />
          <circle cx="150" cy="200" r="36" fill="none" stroke="rgba(255,255,255,0.38)" stroke-width="2" />
          <circle cx="150" cy="200" r="3" fill="rgba(255,255,255,0.6)" />
          <!-- Top penalty area -->
          <rect x="78" y="12" width="144" height="58" fill="none" stroke="rgba(255,255,255,0.38)" stroke-width="2" />
          <rect x="114" y="12" width="72" height="22" fill="none" stroke="rgba(255,255,255,0.38)" stroke-width="2" />
          <!-- Bottom penalty area -->
          <rect x="78" y="330" width="144" height="58" fill="none" stroke="rgba(255,255,255,0.38)" stroke-width="2" />
          <rect x="114" y="366" width="72" height="22" fill="none" stroke="rgba(255,255,255,0.38)" stroke-width="2" />
        </svg>
        ${nodesHtml}
      </div>
    `;
  }

  function draw(container) {
    const admin = window.FTM.auth.isAdmin();
    const esc = window.FTM.escapeHtml;
    const d = state.draft;

    const poolPlayers = state.players.filter(function (p) {
      if (p.Status !== 'Active') return false;
      if (!state.poolSearch.trim()) return true;
      const q = state.poolSearch.trim().toLowerCase();
      return `${p.FullName} ${p.Nickname} ${p.JerseyNumber} ${p.PrimaryPosition}`.toLowerCase().indexOf(q) !== -1;
    });

    const startersCount = Object.keys(d.slotAssignments).length;

    container.innerHTML = `
      <div class="toolbar">
        <div class="toolbar-filters">
          <select id="lineup-select" class="filter-select" style="min-width:220px;">
            ${state.lineups.length === 0 ? `<option value="">-- Chưa có đội hình lưu --</option>` : ''}
            ${state.lineups.map(function (l) {
              return `<option value="${esc(l.LineupID)}" ${l.LineupID === d.lineupId ? 'selected' : ''}>${esc(l.Name)} (${esc(l.Formation)})${l.IsActive ? ' ★ Đang dùng' : ''}</option>`;
            }).join('')}
            ${!d.lineupId && state.lineups.length > 0 ? `<option value="" selected>+ Đội hình mới (chưa lưu)</option>` : ''}
          </select>
          ${d.isActive && d.lineupId ? `<span class="badge badge-primary">Đội hình đang sử dụng</span>` : ''}
        </div>
        ${admin ? `
          <div class="input-row" style="flex-wrap:wrap;">
            <button id="lineup-new-btn" class="btn btn-secondary btn-sm" type="button">
              <i data-lucide="plus"></i><span>Tạo mới</span>
            </button>
            ${d.lineupId && !d.isActive ? `
              <button id="lineup-activate-btn" class="btn btn-secondary btn-sm" type="button">
                <i data-lucide="star"></i><span>Chọn sử dụng</span>
              </button>
            ` : ''}
            ${d.lineupId ? `
              <button id="lineup-delete-btn" class="btn btn-danger btn-sm" type="button">
                <i data-lucide="trash-2"></i><span>Xóa</span>
              </button>
            ` : ''}
            <button id="lineup-save-btn" class="btn btn-primary btn-sm" type="button">
              <i data-lucide="save"></i><span>Lưu đội hình</span>
            </button>
          </div>
        ` : ''}
      </div>

      <div class="lineup-layout">
        <div class="card">
          <div class="card-header">
            <h3 class="card-title"><i data-lucide="shield"></i> Sơ đồ sân 7 người (${startersCount}/7)</h3>
            <span class="help-text">${admin ? 'Kéo thả hoặc nhấn vào vị trí để xếp cầu thủ' : 'Chế độ xem đội hình'}</span>
          </div>
          ${renderPitchHtml(d.formation, d.slotAssignments, state.players, { readonly: !admin })}
        </div>

        <div style="display:flex;flex-direction:column;gap:16px;">
          <div class="card">
            <div class="card-header">
              <h3 class="card-title"><i data-lucide="sliders"></i> Thông tin đội hình</h3>
            </div>
            <div class="form-grid">
              <div class="form-group">
                <label for="lineup-name-input">Tên đội hình</label>
                <input id="lineup-name-input" type="text" value="${esc(d.name)}" ${admin ? '' : 'disabled'} />
              </div>
              <div class="form-group">
                <label for="lineup-formation-select">Sơ đồ chiến thuật</label>
                <select id="lineup-formation-select" ${admin ? '' : 'disabled'}>
                  ${Object.keys(FORMATIONS).map(function (f) {
                    return `<option value="${f}" ${d.formation === f ? 'selected' : ''}>${f}</option>`;
                  }).join('')}
                </select>
              </div>
              <div class="form-group full-width" style="margin-bottom:0;">
                <label for="lineup-notes-input">Ghi chú chiến thuật</label>
                <textarea id="lineup-notes-input" rows="2" placeholder="Ghi chú lối chơi, người đá phạt..." ${admin ? '' : 'disabled'}>${esc(d.notes)}</textarea>
              </div>
            </div>
          </div>

          <div class="card">
            <div class="card-header">
              <h3 class="card-title"><i data-lucide="users"></i> Cầu thủ dự bị (${d.subs.length})</h3>
              ${admin ? `<button id="add-sub-btn" class="btn btn-secondary btn-xs" type="button"><i data-lucide="plus"></i> Thêm dự bị</button>` : ''}
            </div>
            <div id="bench-dropzone" class="bench-dropzone">
              ${d.subs.length === 0 ? `<span class="help-text" style="margin:auto;">${admin ? 'Kéo cầu thủ vào đây hoặc nhấn "Thêm dự bị"' : 'Chưa có cầu thủ dự bị'}</span>` : ''}
              ${d.subs.map(function (pid) {
                const p = getPlayerById(pid);
                if (!p) return '';
                return `
                  <span class="bench-pill" ${admin ? `draggable="true" data-drag-player="${esc(pid)}"` : ''}>
                    <span>#${esc(p.JerseyNumber)} ${esc(p.Nickname || p.FullName)}</span>
                    <span class="pos-badge pos-${esc(p.PrimaryPosition)}">${esc(p.PrimaryPosition)}</span>
                    ${admin ? `<button type="button" class="link-btn" data-remove-sub="${esc(pid)}" title="Gỡ khỏi dự bị" style="color:var(--danger);">×</button>` : ''}
                  </span>
                `;
              }).join('')}
            </div>
          </div>

          ${admin ? `
            <div class="card">
              <div class="card-header">
                <h3 class="card-title"><i data-lucide="user-check"></i> Danh sách cầu thủ (Active)</h3>
              </div>
              <div class="form-group">
                <input id="pool-search-input" type="search" placeholder="Tìm nhanh cầu thủ để kéo vào sân..." value="${esc(state.poolSearch)}" />
              </div>
              <div class="squad-pool">
                ${poolPlayers.length === 0 ? `<span class="help-text">Không có cầu thủ khả dụng.</span>` : poolPlayers.map(function (p) {
                  const assigned = isPlayerAssigned(p.PlayerID);
                  return `
                    <div class="pool-player-item ${assigned ? 'assigned' : ''}" draggable="true" data-drag-player="${esc(p.PlayerID)}">
                      <div class="player-cell">
                        ${window.FTM.renderAvatar(p, 'avatar-sm')}
                        <div>
                          <div style="font-weight:600;font-size:13px;">#${esc(p.JerseyNumber)} ${esc(p.FullName)}</div>
                          <div style="font-size:11px;color:var(--text-muted);">${p.OverallRating ? 'OVR ' + p.OverallRating : 'Chưa chấm điểm'}</div>
                        </div>
                      </div>
                      <div style="display:flex;align-items:center;gap:6px;">
                        ${window.FTM.renderPositionBadge(p.PrimaryPosition)}
                        ${assigned ? `<span class="badge badge-primary">Đã xếp</span>` : ''}
                      </div>
                    </div>
                  `;
                }).join('')}
              </div>
            </div>
          ` : ''}
        </div>
      </div>
    `;

    bindEvents(container);
    window.FTM.refreshIcons();
  }

  function bindEvents(container) {
    const admin = window.FTM.auth.isAdmin();

    const lineupSelect = document.getElementById('lineup-select');
    if (lineupSelect) {
      lineupSelect.addEventListener('change', function (e) {
        const id = e.target.value;
        const found = state.lineups.find(function (l) { return l.LineupID === id; });
        if (found) {
          loadLineupIntoDraft(found);
          draw(container);
        }
      });
    }

    if (!admin) return;

    const nameInput = document.getElementById('lineup-name-input');
    const formationSelect = document.getElementById('lineup-formation-select');
    const notesInput = document.getElementById('lineup-notes-input');
    const poolSearchInput = document.getElementById('pool-search-input');

    nameInput.addEventListener('input', function (e) { state.draft.name = e.target.value; });
    notesInput.addEventListener('input', function (e) { state.draft.notes = e.target.value; });
    formationSelect.addEventListener('change', function (e) {
      state.draft.formation = e.target.value;
      draw(container);
    });

    if (poolSearchInput) {
      poolSearchInput.addEventListener('input', function (e) {
        state.poolSearch = e.target.value;
        draw(container);
        const el = document.getElementById('pool-search-input');
        if (el) {
          el.focus();
          el.setSelectionRange(el.value.length, el.value.length);
        }
      });
    }

    document.getElementById('lineup-new-btn').addEventListener('click', function () {
      createEmptyDraft();
      draw(container);
    });

    document.getElementById('lineup-save-btn').addEventListener('click', async function () {
      await saveDraft(container);
    });

    const activateBtn = document.getElementById('lineup-activate-btn');
    if (activateBtn) {
      activateBtn.addEventListener('click', async function () {
        await window.FTM.api.call('lineups.setActive', { lineupId: state.draft.lineupId });
        window.FTM.toast('Đã đặt làm đội hình sử dụng chính!', 'success');
        await render(container);
      });
    }

    const deleteBtn = document.getElementById('lineup-delete-btn');
    if (deleteBtn) {
      deleteBtn.addEventListener('click', function () {
        window.FTM.confirmDialog('Xóa đội hình', `Bạn chắc chắn muốn xóa đội hình "${state.draft.name}"?`, async function () {
          await window.FTM.api.call('lineups.delete', { lineupId: state.draft.lineupId });
          state.selectedLineupId = null;
          window.FTM.toast('Đã xóa đội hình.', 'success');
          await render(container);
        });
      });
    }

    document.getElementById('add-sub-btn').addEventListener('click', function () {
      openPickerModal(null, 'SUB', container);
    });

    container.querySelectorAll('[data-remove-sub]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const pid = btn.getAttribute('data-remove-sub');
        state.draft.subs = state.draft.subs.filter(function (id) { return id !== pid; });
        draw(container);
      });
    });

    // Click slot to assign / swap / clear
    container.querySelectorAll('.pitch-slot').forEach(function (slotEl) {
      const slotKey = slotEl.getAttribute('data-slot-key');
      const posLabel = slotEl.getAttribute('data-pos-label');
      slotEl.addEventListener('click', function () {
        openPickerModal(slotKey, posLabel, container);
      });

      slotEl.addEventListener('dragover', function (e) {
        e.preventDefault();
        slotEl.classList.add('drag-over');
      });
      slotEl.addEventListener('dragleave', function () {
        slotEl.classList.remove('drag-over');
      });
      slotEl.addEventListener('drop', function (e) {
        e.preventDefault();
        slotEl.classList.remove('drag-over');
        const pid = e.dataTransfer.getData('text/plain');
        if (pid) {
          assignPlayerToSlot(pid, slotKey);
          draw(container);
        }
      });
    });

    // Bench drag & drop
    const benchEl = document.getElementById('bench-dropzone');
    benchEl.addEventListener('dragover', function (e) {
      e.preventDefault();
      benchEl.classList.add('drag-over');
    });
    benchEl.addEventListener('dragleave', function () {
      benchEl.classList.remove('drag-over');
    });
    benchEl.addEventListener('drop', function (e) {
      e.preventDefault();
      benchEl.classList.remove('drag-over');
      const pid = e.dataTransfer.getData('text/plain');
      if (pid) {
        assignPlayerToBench(pid);
        draw(container);
      }
    });

    // Draggable players (pool, pitch nodes, bench pills)
    container.querySelectorAll('[data-drag-player]').forEach(function (el) {
      el.addEventListener('dragstart', function (e) {
        e.dataTransfer.setData('text/plain', el.getAttribute('data-drag-player'));
      });
    });
  }

  function openPickerModal(slotKey, posLabel, container) {
    const esc = window.FTM.escapeHtml;
    const isSub = slotKey === null;
    const currentAssignedPid = !isSub ? state.draft.slotAssignments[slotKey] : null;
    const activePlayers = state.players.filter(function (p) { return p.Status === 'Active'; });

    const html = `
      <div>
        ${currentAssignedPid ? `
          <div style="margin-bottom:12px;">
            <button id="picker-clear-slot" type="button" class="btn btn-danger btn-sm btn-block">
              Gỡ cầu thủ hiện tại khỏi vị trí ${esc(posLabel)}
            </button>
          </div>
        ` : ''}
        <div class="form-group">
          <input id="picker-search" type="search" placeholder="Tìm cầu thủ..." />
        </div>
        <div id="picker-list" style="max-height:340px;overflow-y:auto;display:flex;flex-direction:column;gap:8px;">
          ${activePlayers.map(function (p) {
            const assigned = isPlayerAssigned(p.PlayerID);
            const isHere = p.PlayerID === currentAssignedPid;
            return `
              <button
                type="button"
                class="pool-player-item"
                data-pick-pid="${esc(p.PlayerID)}"
                data-pick-text="${esc((p.FullName + ' ' + p.Nickname + ' ' + p.JerseyNumber + ' ' + p.PrimaryPosition).toLowerCase())}"
                style="width:100%;text-align:left;cursor:pointer;"
              >
                <div class="player-cell">
                  ${window.FTM.renderAvatar(p, 'avatar-sm')}
                  <div>
                    <div style="font-weight:600;color:var(--text-main);">#${esc(p.JerseyNumber)} ${esc(p.FullName)}</div>
                    <div style="font-size:12px;color:var(--text-muted);">${p.Nickname ? esc(p.Nickname) + ' · ' : ''}OVR ${p.OverallRating || '—'}</div>
                  </div>
                </div>
                <div style="display:flex;align-items:center;gap:6px;">
                  ${window.FTM.renderPositionBadge(p.PrimaryPosition)}
                  ${isHere ? '<span class="badge badge-primary">Đang ở đây</span>' : (assigned ? '<span class="badge badge-warning">Đổi chỗ</span>' : '')}
                </div>
              </button>
            `;
          }).join('')}
        </div>
      </div>
    `;

    window.FTM.openModal(isSub ? 'Thêm cầu thủ dự bị' : `Chọn cầu thủ cho vị trí ${posLabel}`, html);

    const clearBtn = document.getElementById('picker-clear-slot');
    if (clearBtn) {
      clearBtn.addEventListener('click', function () {
        delete state.draft.slotAssignments[slotKey];
        window.FTM.closeModal();
        draw(container);
      });
    }

    document.getElementById('picker-search').addEventListener('input', function (e) {
      const q = e.target.value.trim().toLowerCase();
      document.querySelectorAll('#picker-list [data-pick-pid]').forEach(function (btn) {
        const hay = btn.getAttribute('data-pick-text');
        btn.style.display = !q || hay.indexOf(q) !== -1 ? 'flex' : 'none';
      });
    });

    document.querySelectorAll('#picker-list [data-pick-pid]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const pid = btn.getAttribute('data-pick-pid');
        if (isSub) {
          assignPlayerToBench(pid);
        } else {
          assignPlayerToSlot(pid, slotKey);
        }
        window.FTM.closeModal();
        draw(container);
      });
    });
  }

  async function saveDraft(container) {
    const d = state.draft;
    if (!d.name || d.name.trim().length < 2) {
      window.FTM.toast('Tên đội hình phải có ít nhất 2 ký tự.', 'error');
      return;
    }

    const formationSlots = FORMATIONS[d.formation] || FORMATIONS['2-3-1'];
    const starters = [];
    formationSlots.forEach(function (slot) {
      const pid = d.slotAssignments[slot.slotKey];
      if (pid) {
        starters.push({
          playerId: pid,
          slotKey: slot.slotKey,
          positionLabel: slot.label,
          posX: slot.x,
          posY: slot.y,
        });
      }
    });

    const subs = d.subs.map(function (pid, idx) {
      return {
        playerId: pid,
        slotKey: `SUB${idx + 1}`,
      };
    });

    const btn = document.getElementById('lineup-save-btn');
    if (btn) btn.disabled = true;

    try {
      const saved = await window.FTM.api.call('lineups.save', {
        lineupId: d.lineupId,
        name: d.name.trim(),
        formation: d.formation,
        notes: d.notes.trim(),
        isActive: d.isActive,
        starters: starters,
        subs: subs,
      });
      state.selectedLineupId = saved.LineupID;
      window.FTM.toast('Lưu đội hình thành công!', 'success');
      await render(container);
    } catch (err) {
      window.FTM.toast(err.message, 'error');
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  window.FTM.lineup = {
    render: render,
    renderPitchHtml: renderPitchHtml,
  };
})();
