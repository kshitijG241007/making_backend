/**
 * Jemmy Lifeline Playground — Modular Lobby, Arena HUD & Podium Controller
 * ------------------------------------------------------------------------
 * Decouples all UI rendering (Entry, Waiting Lobby, Share/Invite, Live HUD,
 * End-of-Match Podium) from PlaygroundSyncClient and JemmyPlaygroundEngine.
 */

import {
  PlaygroundSyncClient,
  generatePlaygroundCode,
  normalizeRoomCode
} from './roomSync.js';
import {
  JemmyPlaygroundEngine,
  computeStandings
} from './playgroundEngine.js';

function esc(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export class JemmyPlaygroundController {
  constructor(mountEl, options = {}) {
    this.mountEl = mountEl;
    this.onBackToWaitlist = options.onBackToWaitlist || (() => {});
    this.onBackToSolo = options.onBackToSolo || (() => {});
    this.onToast = options.onToast || (() => {});
    this.defaultName = options.playerName || '';
    this.defaultBrand = options.brandName || '';
    this.prefillCode = options.prefillCode || '';

    this.syncClient = null;
    this.engine = null;
    this.view = 'entry'; // 'entry' | 'lobby' | 'arena' | 'podium'
    this.statusBanner = '';
  }

  getInviteUrl(code) {
    const base = `${window.location.origin}${window.location.pathname}`;
    return `${base}?playground=${encodeURIComponent(code)}`;
  }

  destroy() {
    if (this.engine) {
      this.engine.destroy();
      this.engine = null;
    }
    if (this.syncClient) {
      this.syncClient.leave();
      this.syncClient = null;
    }
  }

  initSyncClient() {
    if (this.syncClient) this.syncClient.leave();
    this.syncClient = new PlaygroundSyncClient({
      onStatus: (status, detail) => {
        this.statusBanner = detail;
        if (status === 'host_migrated') {
          this.onToast(detail);
        }
        const el = document.getElementById('pg-status-line');
        if (el) el.textContent = detail;
      },
      onError: (msg) => {
        this.onToast(msg);
        const errEl = document.getElementById('pg-entry-error');
        if (errEl) {
          errEl.textContent = msg;
          errEl.classList.remove('hidden');
        }
      },
      onGuestInput: (playerId, input) => {
        if (this.engine) this.engine.setGuestInput(playerId, input);
      },
      onRoomUpdate: (room) => {
        if (room.status === 'LOBBY' && this.view !== 'lobby') {
          if (this.engine) {
            this.engine.destroy();
            this.engine = null;
          }
          this.renderWaitingLobby(room);
        } else if (room.status === 'LOBBY') {
          this.renderWaitingLobby(room);
        } else if (room.status === 'ACTIVE' && this.view !== 'arena') {
          this.renderArena(room);
        } else if (room.status === 'ACTIVE') {
          this.updateArenaHud(room);
        } else if (room.status === 'FINISHED' && this.view !== 'podium') {
          this.renderPodium(room);
        }
      },
      onSnapshot: (room, events) => {
        if (this.engine && events?.length) {
          this.engine.applyServerEvents(events);
        }
        for (const ev of events) {
          if (ev.type === 'jemmy_captured') {
            this.onToast(`${ev.name} caught the Jemmy Lifeline Ball!`);
          }
        }
        if (room.status === 'ACTIVE' && this.view === 'arena') {
          this.updateArenaHud(room);
        }
      }
    });
  }

  renderEntry() {
    this.view = 'entry';
    this.mountEl.innerHTML = `
      <section class="pg-entry-shell">
        <div style="display:flex; justify-content:space-between; align-items:center; gap:12px; flex-wrap:wrap; margin-bottom:16px;">
          <div>
            <span class="eyebrow">Multiplayer Mode • Jemmy Lifeline</span>
            <h1 class="hero-title" style="margin:10px 0 6px; font-size:clamp(26px,3.6vw,38px);">
              Jemmy Lifeline Playground
            </h1>
            <p class="hero-sub" style="margin:0;">
              Tag rival founders, dodge catches, and race to capture the bouncing <strong>Jemmy Lifeline</strong> ball for a 1.5× speed &amp; magnet boost.
            </p>
          </div>
          <button id="pg-btn-back-solo" type="button" class="btn btn-soft">← Back to Game</button>
        </div>

        <div class="pg-entry-grid">
          <div class="card">
            <h3 style="font-family:'Fraunces',serif; font-size:22px; margin:0 0 12px;">Your Founder Profile</h3>
            <label class="field-group">
              <span>Nickname</span>
              <input id="pg-name" type="text" placeholder="e.g. Dhruv" value="${esc(this.defaultName)}" maxlength="20" />
            </label>
            <label class="field-group">
              <span>Brand Name</span>
              <input id="pg-brand" type="text" placeholder="e.g. ChaiCraft" value="${esc(this.defaultBrand)}" maxlength="24" />
            </label>

            <button id="pg-btn-create" type="button" class="btn btn-primary btn-full" style="margin-top:6px;">
              Create Playground Room →
            </button>
            <p style="font-size:12px; color:var(--ink-soft); margin:10px 0 0;">
              Generates a shareable code (e.g. <code>JEM-492</code>) for up to 6 players in real time.
            </p>
          </div>

          <div class="card">
            <h3 style="font-family:'Fraunces',serif; font-size:22px; margin:0 0 12px;">Join a Friend's Playground</h3>
            <p style="font-size:13.5px; color:var(--ink-soft); margin:0 0 14px;">
              Got a room code like <code>JEM-492</code>? Enter it below to jump straight into the lobby.
            </p>
            <label class="field-group">
              <span>Room Code</span>
              <input id="pg-join-code" type="text" placeholder="JEM-492" value="${esc(this.prefillCode)}" maxlength="8" style="text-transform:uppercase; font-family:'Space Grotesk',sans-serif; letter-spacing:0.12em;" />
            </label>
            <button id="pg-btn-join" type="button" class="btn btn-dark btn-full">
              Join Playground →
            </button>
            <p id="pg-entry-error" class="waitlist-success hidden" style="background:rgba(217,29,50,0.1); color:var(--jam);"></p>
          </div>
        </div>
      </section>
    `;

    document.getElementById('pg-btn-back-solo')?.addEventListener('click', () => {
      this.destroy();
      this.onBackToSolo();
    });

    const getProfile = () => {
      const name = document.getElementById('pg-name')?.value.trim() || 'Founder';
      const brand = document.getElementById('pg-brand')?.value.trim() || 'Brand';
      this.defaultName = name;
      this.defaultBrand = brand;
      return { name, brand };
    };

    document.getElementById('pg-btn-create')?.addEventListener('click', () => {
      const profile = getProfile();
      const code = generatePlaygroundCode();
      this.initSyncClient();
      this.syncClient.hostPlayground(code, profile);
    });

    document.getElementById('pg-btn-join')?.addEventListener('click', () => {
      const raw = document.getElementById('pg-join-code')?.value;
      const code = normalizeRoomCode(raw);
      if (!code || code.length < 4) {
        this.onToast('Enter a valid room code (e.g. JEM-492)');
        return;
      }
      const profile = getProfile();
      this.initSyncClient();
      this.syncClient.joinPlayground(code, profile);
    });
  }

  renderWaitingLobby(room) {
    this.view = 'lobby';
    const isHost = this.syncClient.isHost;
    const canStart = room.players.length >= 2;
    const inviteUrl = this.getInviteUrl(room.code);

    this.mountEl.innerHTML = `
      <section class="pg-lobby-shell">
        <div class="card">
          <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:14px; flex-wrap:wrap;">
            <div>
              <span class="eyebrow">Waiting Lobby • ${room.players.length}/6 Players</span>
              <h2 style="font-family:'Fraunces',serif; font-size:28px; margin:8px 0 4px;">
                Invite Your Friends to Play
              </h2>
              <div id="pg-status-line" style="font-size:13px; color:var(--ink-soft);">
                ${esc(this.statusBanner || `Room ${room.code} active`)}
              </div>
            </div>
            <div style="text-align:right;">
              <div style="font-size:11px; font-weight:700; color:var(--ink-soft); text-transform:uppercase;">Room Code</div>
              <div class="room-code-badge" style="margin-top:4px;">${esc(room.code)}</div>
            </div>
          </div>

          <!-- Invite & Share Mechanism -->
          <div class="pg-invite-bar">
            <button id="pg-copy-link" type="button" class="btn btn-dark">Copy Invite Link</button>
            <button id="pg-copy-code" type="button" class="btn btn-soft">Copy Code (${esc(room.code)})</button>
            <button id="pg-web-share" type="button" class="btn btn-whatsapp">Invite Friends (Share)</button>
          </div>

          <!-- Live Connected Players -->
          <div style="margin-top:18px;">
            <div style="font-family:'Space Grotesk',sans-serif; font-size:12px; font-weight:700; color:var(--ink-soft); text-transform:uppercase; margin-bottom:8px;">
              Connected Players
            </div>
            <div class="pg-player-list">
              ${room.players
                .map(
                  (p) => `
                <div class="pg-player-row">
                  <div style="display:flex; align-items:center; gap:10px;">
                    <span class="pg-avatar-dot" style="background:${p.color};">${esc(p.name.slice(0, 1).toUpperCase())}</span>
                    <div>
                      <strong>${esc(p.name)}</strong> ${p.id === this.syncClient.localId ? '<span class="badge badge-gold">You</span>' : ''}
                      <div style="font-size:12px; color:var(--ink-soft);">${esc(p.brand)}</div>
                    </div>
                  </div>
                  ${p.isHost ? '<span class="badge" style="background:var(--espresso); color:var(--gold);">HOST</span>' : '<span class="badge" style="background:var(--bg-warm);">READY</span>'}
                </div>
              `
                )
                .join('')}
            </div>
          </div>

          <div style="display:flex; gap:10px; margin-top:20px; flex-wrap:wrap;">
            ${
              isHost
                ? `<button id="pg-btn-start" type="button" class="btn btn-primary" style="flex:1;" ${canStart ? '' : 'disabled'}>
                    ${canStart ? 'Start Game →' : `Waiting for at least 2 players (${room.players.length}/2)...`}
                  </button>`
                : `<div class="btn btn-soft" style="flex:1; cursor:default;">Waiting for Host to start the game...</div>`
            }
            <button id="pg-btn-leave" type="button" class="btn btn-soft">Leave Room</button>
          </div>
        </div>
      </section>
    `;

    document.getElementById('pg-copy-link')?.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(inviteUrl);
        this.onToast(`Invite link copied for ${room.code}!`);
      } catch {
        this.onToast(`Share code: ${room.code}`);
      }
    });

    document.getElementById('pg-copy-code')?.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(room.code);
        this.onToast(`Room code ${room.code} copied!`);
      } catch {
        this.onToast(`Room code: ${room.code}`);
      }
    });

    document.getElementById('pg-web-share')?.addEventListener('click', async () => {
      const shareText = `Join my Jemmy Playground! Use code ${room.code} to play: ${inviteUrl}`;
      if (navigator.share) {
        try {
          await navigator.share({
            title: 'Jemmy Lifeline Playground',
            text: `Join my Jemmy Playground! Use code ${room.code} to play:`,
            url: inviteUrl
          });
          return;
        } catch {
          // Fall back to WhatsApp share
        }
      }
      window.open(`https://wa.me/?text=${encodeURIComponent(shareText)}`, '_blank', 'noopener');
    });

    document.getElementById('pg-btn-start')?.addEventListener('click', () => {
      this.syncClient.startMatch();
    });

    document.getElementById('pg-btn-leave')?.addEventListener('click', () => {
      this.syncClient.leave();
      this.renderEntry();
    });
  }

  renderArena(room) {
    this.view = 'arena';
    this.mountEl.innerHTML = `
      <section class="arena-shell">
        <div class="arena-hud" style="grid-template-columns: 1fr 1.3fr 0.8fr;">
          <div class="hud-box">
            <div class="hud-label">Room ${esc(room.code)}</div>
            <div id="pg-hud-timer" class="hud-val gold">${room.timeLeft.toFixed(1)}s</div>
          </div>
          <div class="hud-box">
            <div class="hud-label">Jemmy Lifeline Status</div>
            <div id="pg-hud-jemmy" class="hud-val jam" style="font-size:15px;">LOOSE IN ARENA — GRAB IT!</div>
          </div>
          <div class="hud-box">
            <div class="hud-label">Your Catches</div>
            <div id="pg-hud-my-catches" class="hud-val green">0</div>
          </div>
        </div>

        <div class="pg-arena-layout">
          <div class="canvas-wrap">
            <canvas id="pg-arena-canvas"></canvas>
          </div>
          <aside class="pg-live-lb">
            <div style="font-family:'Space Grotesk',sans-serif; font-size:11.5px; font-weight:700; text-transform:uppercase; color:var(--gold); margin-bottom:8px;">
              Live Catch Leaderboard
            </div>
            <div id="pg-live-lb-rows" class="pg-live-lb-rows"></div>
            <div style="margin-top:12px; font-size:11.5px; color:rgba(252,247,235,0.72); line-height:1.45;">
              Catch Jemmy first for <strong>1.5× Speed</strong>, magnetic catch radius &amp; <strong>+3 decisive pts</strong>.
            </div>
          </aside>
        </div>

        <div class="arena-controls-row">
          <div class="arena-hint">Move: WASD / Arrow Keys / Touch Drag</div>
          <button id="pg-arena-leave" type="button" class="btn btn-soft" style="padding:8px 14px; font-size:12.5px;">Leave Match</button>
        </div>
      </section>
    `;

    const canvas = document.getElementById('pg-arena-canvas');
    this.engine = new JemmyPlaygroundEngine(canvas, this.syncClient, {
      onHudTick: (r) => this.updateArenaHud(r),
      onFinish: (r) => this.renderPodium(r)
    });
    this.engine.start();
    this.updateArenaHud(room);

    document.getElementById('pg-arena-leave')?.addEventListener('click', () => {
      this.destroy();
      this.renderEntry();
    });
  }

  updateArenaHud(room) {
    const timerEl = document.getElementById('pg-hud-timer');
    const jemmyEl = document.getElementById('pg-hud-jemmy');
    const myCatchesEl = document.getElementById('pg-hud-my-catches');
    const lbRowsEl = document.getElementById('pg-live-lb-rows');

    if (timerEl) timerEl.textContent = `${Math.max(0, room.timeLeft).toFixed(1)}s`;
    if (jemmyEl) {
      jemmyEl.textContent = room.jemmyBall?.capturedBy
        ? `CAPTURED BY ${room.jemmyBall.capturedByName.toUpperCase()}!`
        : 'LOOSE IN ARENA — GRAB IT!';
    }
    const me = room.players.find((p) => p.id === this.syncClient.localId);
    if (myCatchesEl && me) myCatchesEl.textContent = String(me.catches);

    if (lbRowsEl) {
      const sorted = computeStandings(room.players);
      lbRowsEl.innerHTML = sorted
        .map(
          (p, i) => `
          <div class="pg-live-lb-row ${p.id === this.syncClient.localId ? 'me' : ''}">
            <span>#${i + 1} ${esc(p.name)} ${p.hasJemmy ? '★' : ''}</span>
            <strong>${p.catches} catches</strong>
          </div>
        `
        )
        .join('');
    }
  }

  renderPodium(room) {
    this.view = 'podium';
    if (this.engine) {
      this.engine.destroy();
      this.engine = null;
    }

    const standings = computeStandings(room.players);
    const winner = standings[0];
    const jemmyHolder = room.players.find((p) => p.hasJemmy);
    const medals = ['🥇', '🥈', '🥉'];
    const isHost = this.syncClient.isHost;

    this.mountEl.innerHTML = `
      <section class="pg-podium-shell">
        <div class="mrr-hero" style="text-align:center;">
          <span class="badge badge-gold">Match Finished • Room ${esc(room.code)}</span>
          <div class="mrr-amount" style="font-size:clamp(30px,4.5vw,46px); margin-top:12px;">
            🏆 ${esc(winner?.name || 'Winner')} Wins!
          </div>
          <div style="font-size:15px; opacity:0.92;">
            ${
              jemmyHolder
                ? `<strong>${esc(jemmyHolder.name)}</strong> captured the Jemmy Lifeline first (+3 decisive advantage) • ${winner.catches} catches`
                : `Victory with ${winner?.catches || 0} catches`
            }
          </div>
        </div>

        <div class="card">
          <h3 style="font-family:'Fraunces',serif; font-size:22px; margin:0 0 12px;">Final Podium &amp; Catches</h3>
          <div class="lb-table">
            ${standings
              .map(
                (p, idx) => `
              <div class="lb-row ${idx === 0 ? 'me' : ''}">
                <span>
                  ${medals[idx] || `#${idx + 1}`} <strong>${esc(p.name)}</strong> (${esc(p.brand)})
                  ${p.hasJemmy ? '<span class="badge badge-gold" style="margin-left:6px;">Caught Jemmy ★</span>' : ''}
                </span>
                <span>${p.catches} catches (${p.score} pts)</span>
              </div>
            `
              )
              .join('')}
          </div>

          <div style="display:flex; gap:10px; margin-top:18px; flex-wrap:wrap;">
            ${
              isHost
                ? `<button id="pg-btn-play-again" type="button" class="btn btn-primary" style="flex:1;">Play Again →</button>`
                : `<div class="btn btn-soft" style="flex:1; cursor:default;">Host can click Play Again for rematch</div>`
            }
            <button id="pg-btn-back-waitlist" type="button" class="btn btn-dark">Back to Waitlist</button>
          </div>
        </div>
      </section>
    `;

    document.getElementById('pg-btn-play-again')?.addEventListener('click', () => {
      this.syncClient.resetToLobby();
    });

    document.getElementById('pg-btn-back-waitlist')?.addEventListener('click', () => {
      this.destroy();
      this.onBackToWaitlist();
    });
  }
}
