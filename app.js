/**
 * Doomscroll to Profit × Jammie AI — Main Application Controller
 * --------------------------------------------------------------
 * Connects:
 * 1. Professional Founder Lobby + Animated Character Lineup
 * 2. 60fps Doomscroll-to-Profit Canvas Engine (Ghost Duel / Live 2P Room / Local 2P)
 * 3. Post-Game Viral Duel Verdict + 9:16 Instagram Story Studio + Waitlist Funnel
 */

import { JAMMIE_CONFIG, getJammieWaitlistUrl, getShareableGameUrl } from './config.js';
import {
  TASK_DEFS,
  drawCreatorSprite,
  drawJammieSprite,
  drawTaskSprite,
  onJammieMascotReady
} from './characters.js';
import {
  hashBrandSeed,
  classifyFounderResult,
  formatMrr,
  buildBrandReadyDrops,
  encodeDuelPayload,
  decodeDuelPayload
} from './viralCodec.js';
import { DoomscrollEngine } from './gameEngine.js';
import { RoomConnection, generateRoomCode } from './multiplayer.js';
import { generateIgStoryPng, dataUrlToPngFile } from './storyCard.js';
import { JemmyPlaygroundController } from './features/multiplayer/playgroundUI.js';
import { normalizeRoomCode } from './features/multiplayer/roomSync.js';

const STATS_KEY = 'jammie_doomscroll_stats_v1';

const appMain = document.getElementById('app-main');
const hopPill = document.getElementById('hop-pill');
const btnSoundToggle = document.getElementById('btn-sound-toggle');
const toastEl = document.getElementById('toast');
const jammieLogoImg = document.getElementById('jammie-logo-img');

const waitlistModal = document.getElementById('waitlist-modal');
const waitlistForm = document.getElementById('waitlist-form');
const waitlistSuccessMsg = document.getElementById('waitlist-success-msg');
const modalRefCode = document.getElementById('modal-ref-code');

const statsModal = document.getElementById('stats-modal');
const statsGrid = document.getElementById('stats-grid');

const state = {
  screen: 'lobby', // 'lobby' | 'arena' | 'results'
  mode: 'ghost', // 'ghost' | 'room' | 'local2p'
  roomSubMode: 'versus', // 'versus' | 'coop'
  brand: '',
  founder: '',
  p2Brand: 'Rival Co',
  p2Founder: 'CO-FOUNDER',
  muted: false,
  incomingDuel: null,
  roomCode: '',
  roomStatus: 'Create a 4-letter room or join a friend',
  roomConnected: false,
  remoteMeta: null,
  engine: null,
  roomConn: null,
  lastResult: null,
  duelShareUrl: '',
  igStoryDataUrl: '',
  shippedDrops: {},
  playgroundCtrl: null
};

function loadStats() {
  const defaults = {
    runsPlayed: 0,
    duelLinksOpened: 0,
    sharesTriggered: 0,
    whatsappShares: 0,
    igStoriesExported: 0,
    waitlistSignups: 0
  };
  try {
    const raw = localStorage.getItem(STATS_KEY);
    return raw ? { ...defaults, ...JSON.parse(raw) } : defaults;
  } catch {
    return defaults;
  }
}

function bumpStat(key) {
  try {
    const stats = loadStats();
    stats[key] = (stats[key] || 0) + 1;
    localStorage.setItem(STATS_KEY, JSON.stringify(stats));
  } catch {
    // Ignore storage errors
  }
}

let toastTimer = null;
function showToast(msg) {
  toastEl.textContent = msg;
  toastEl.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.add('hidden'), 2600);
}

function fireConfetti() {
  const canvas = document.getElementById('confetti-canvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
  const colors = ['#D91D32', '#F5B700', '#16A34A', '#3B82F6', '#1B1310'];
  const pieces = Array.from({ length: 75 }, () => ({
    x: Math.random() * canvas.width,
    y: -20 - Math.random() * 140,
    vx: (Math.random() - 0.5) * 220,
    vy: 180 + Math.random() * 260,
    size: 5 + Math.random() * 6,
    color: colors[Math.floor(Math.random() * colors.length)],
    life: 2.2
  }));

  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    let alive = false;
    for (const p of pieces) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
      if (p.life > 0) {
        alive = true;
        ctx.globalAlpha = Math.min(1, p.life);
        ctx.fillStyle = p.color;
        ctx.fillRect(p.x, p.y, p.size, p.size * 0.7);
      }
    }
    if (alive) requestAnimationFrame(frame);
    else ctx.clearRect(0, 0, canvas.width, canvas.height);
  }
  requestAnimationFrame(frame);
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function getBaseShareUrl() {
  return `${window.location.origin}${window.location.pathname}`;
}

function openWaitlistModal(prefillBrand = '', prefillFounder = '') {
  modalRefCode.textContent = JAMMIE_CONFIG.referralCode;
  const wlName = document.getElementById('wl-name');
  const wlBrand = document.getElementById('wl-brand');
  if (prefillFounder && !wlName.value) wlName.value = prefillFounder;
  if (prefillBrand && !wlBrand.value) wlBrand.value = prefillBrand;
  waitlistSuccessMsg.classList.add('hidden');
  document.getElementById('waitlist-post-cta')?.classList.add('hidden');
  waitlistForm?.classList.remove('hidden');
  waitlistModal.classList.remove('hidden');
}

function openPlayground(prefillCode = '') {
  if (state.engine) {
    state.engine.destroy();
    state.engine = null;
  }
  if (state.playgroundCtrl) {
    state.playgroundCtrl.destroy();
  }
  state.screen = 'playground';
  state.playgroundCtrl = new JemmyPlaygroundController(appMain, {
    playerName: state.founder,
    brandName: state.brand,
    prefillCode,
    onToast: showToast,
    onBackToWaitlist: () => openWaitlistModal(state.brand, state.founder),
    onBackToSolo: () => renderLobby()
  });
  state.playgroundCtrl.renderEntry();
}

function renderLobby() {
  state.screen = 'lobby';
  if (state.engine) {
    state.engine.destroy();
    state.engine = null;
  }

  const duel = state.incomingDuel;
  const duelBanner = duel
    ? `
      <div class="duel-banner">
        <div>
          <div class="duel-banner-title">Live Ghost Challenge • Hop #${duel.hop}</div>
          <div class="duel-banner-main">Beat ${escapeHtml(duel.brand)} (${formatMrr(duel.mrr)} MRR) in 30 seconds</div>
          <div style="font-size:12.5px; opacity:0.85; margin-top:3px;">
            You'll race ${escapeHtml(duel.founder)}'s recorded Ghost run on the exact same feed.
          </div>
        </div>
        <span class="badge badge-gold">${duel.leaderboard.length || 1} Founders in Thread</span>
      </div>
    `
    : '';

  appMain.innerHTML = `
    ${duelBanner}
    <section class="lobby-grid">
      <div>
        <span class="eyebrow">Jammie AI • Multiplayer Growth Toy</span>
        <h1 class="hero-title">What if doomscrolling made your brand money?</h1>
        <p class="hero-sub">
          <strong>Jammie</strong> is your AI marketing teammate — it does the boring bits of marketing, so your brand can bring the madness.
          Race solo, duel a founder's Ghost link, or play live 2-player co-op in 30 seconds.
        </p>
        <div class="tagline-quote">
          "${JAMMIE_CONFIG.tagline}"
        </div>

        <div class="squad-strip">
          <div class="squad-strip-head">
            <span>The Marketing Squad (All 7 Characters Active)</span>
            <span>Scroll Depth = Profit Multiplier</span>
          </div>
          <canvas id="lobby-squad-canvas" class="squad-canvas"></canvas>
          <div class="squad-legend">
            ${TASK_DEFS.map(
              (t) => `
              <div class="squad-chip">
                <strong style="color:${t.color}">${t.label}</strong>
                <span>${t.shortDesc}</span>
              </div>
            `
            ).join('')}
          </div>
        </div>
      </div>

      <div class="card">
        <div style="font-family:'Space Grotesk',sans-serif; font-size:12px; font-weight:700; color:var(--jam); text-transform:uppercase; letter-spacing:0.06em; margin-bottom:10px;">
          Select Multiplayer Mode
        </div>
        <div class="mode-tabs">
          <button type="button" class="mode-tab ${state.mode === 'ghost' ? 'active' : ''}" data-mode="ghost">
            <strong>Ghost Duel</strong>
            <span>${duel ? 'Race challenger' : 'Viral link battle'}</span>
          </button>
          <button type="button" class="mode-tab ${state.mode === 'room' ? 'active' : ''}" data-mode="room">
            <strong>Live 2P Room</strong>
            <span>Online / Multi-tab</span>
          </button>
          <button type="button" class="mode-tab ${state.mode === 'local2p' ? 'active' : ''}" data-mode="local2p">
            <strong>2P Desk Duel</strong>
            <span>WASD vs Arrows</span>
          </button>
        </div>

        <form id="start-game-form">
          <label class="field-group">
            <span>Your Brand Name</span>
            <input id="inp-brand" type="text" placeholder="e.g. ChaiCraft, GlowLab, Acme" value="${escapeHtml(state.brand)}" maxlength="28" required />
          </label>
          <div class="quick-brands">
            <button type="button" class="quick-chip" data-brand="ChaiCraft">ChaiCraft</button>
            <button type="button" class="quick-chip" data-brand="GlowLab">GlowLab</button>
            <button type="button" class="quick-chip" data-brand="Veloce Run">Veloce Run</button>
            <button type="button" class="quick-chip" data-brand="Kinetix AI">Kinetix AI</button>
          </div>

          <label class="field-group">
            <span>Founder / Marketer Handle</span>
            <input id="inp-founder" type="text" placeholder="e.g. Dhruv" value="${escapeHtml(state.founder)}" maxlength="18" />
          </label>

          ${
            state.mode === 'local2p'
              ? `
            <label class="field-group">
              <span>Player 2 Rival Brand (Arrows + Enter)</span>
              <input id="inp-p2-brand" type="text" value="${escapeHtml(state.p2Brand)}" maxlength="22" />
            </label>
          `
              : ''
          }

          ${
            state.mode === 'room'
              ? `
            <div class="room-box">
              <div class="room-row" style="margin-bottom:8px;">
                <button type="button" id="btn-host-room" class="btn btn-dark" style="padding:8px 12px; font-size:12.5px;">Create Room</button>
                <input id="inp-room-code" type="text" placeholder="CODE" maxlength="4" value="${escapeHtml(state.roomCode)}" style="width:92px; padding:8px; text-transform:uppercase; font-family:'Space Grotesk',sans-serif; font-weight:700; text-align:center; border:var(--border-strong); border-radius:8px;" />
                <button type="button" id="btn-join-room" class="btn btn-soft" style="padding:8px 12px; font-size:12.5px;">Join</button>
              </div>
              ${
                state.roomCode
                  ? `<div class="room-row" style="justify-content:space-between; flex-wrap:wrap;"><span class="room-code-badge">${escapeHtml(state.roomCode)}</span><button type="button" id="btn-copy-room-url" class="btn btn-soft" style="padding:6px 10px; font-size:11.5px;">Copy Room Link</button></div>`
                  : ''
              }
              <div id="room-status-text" class="room-status">${escapeHtml(state.roomStatus)}</div>
            </div>
          `
              : ''
          }

          <button type="submit" class="btn btn-primary btn-full">
            ${
              state.mode === 'room' && state.roomConnected
                ? 'Launch Live 2P Match →'
                : state.mode === 'local2p'
                ? 'Start 2P Desk Duel →'
                : duel
                ? `Race ${escapeHtml(duel.brand)} Now →`
                : 'Start 30s Scroll Sprint →'
            }
          </button>
        </form>
      </div>
    </section>
  `;

  renderLobbySquadCanvas();

  appMain.querySelectorAll('.mode-tab').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.mode = btn.dataset.mode;
      renderLobby();
    });
  });

  appMain.querySelectorAll('.quick-chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      const inp = document.getElementById('inp-brand');
      if (inp) inp.value = chip.dataset.brand;
      state.brand = chip.dataset.brand;
    });
  });

  if (state.mode === 'room') {
    document.getElementById('btn-host-room')?.addEventListener('click', () => {
      const brandVal = document.getElementById('inp-brand')?.value.trim() || 'Founder 1';
      const founderVal = document.getElementById('inp-founder')?.value.trim() || 'HOST';
      state.brand = brandVal;
      state.founder = founderVal;
      state.roomCode = generateRoomCode();
      initRoomConnection(true);
      renderLobby();
    });
    document.getElementById('btn-join-room')?.addEventListener('click', () => {
      const code = document.getElementById('inp-room-code')?.value.trim().toUpperCase();
      if (!code || code.length < 4) {
        showToast('Enter a 4-letter Room Code');
        return;
      }
      state.brand = document.getElementById('inp-brand')?.value.trim() || 'Founder 2';
      state.founder = document.getElementById('inp-founder')?.value.trim() || 'GUEST';
      state.roomCode = code;
      initRoomConnection(false);
    });
    document.getElementById('btn-copy-room-url')?.addEventListener('click', async () => {
      const link = `${getBaseShareUrl()}?room=${state.roomCode}`;
      try {
        await navigator.clipboard.writeText(link);
        showToast(`Room link copied (${state.roomCode})!`);
      } catch {
        showToast(`Share code: ${state.roomCode}`);
      }
    });
  }

  document.getElementById('start-game-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const brand = document.getElementById('inp-brand')?.value.trim();
    if (!brand) {
      showToast('Enter your brand name to personalize your run');
      return;
    }
    state.brand = brand;
    state.founder = document.getElementById('inp-founder')?.value.trim() || brand.toUpperCase().slice(0, 10);
    if (state.mode === 'local2p') {
      state.p2Brand = document.getElementById('inp-p2-brand')?.value.trim() || 'Rival Co';
      state.p2Founder = state.p2Brand.toUpperCase().slice(0, 10);
    }
    if (state.mode === 'room' && state.roomConn && state.roomConnected) {
      const seed = hashBrandSeed(`${state.roomCode}-${Date.now()}`);
      state.roomConn.send({ type: 'start_match', seed });
      startArena(seed);
      return;
    }
    const seed =
      state.mode === 'ghost' && state.incomingDuel
        ? state.incomingDuel.seed
        : hashBrandSeed(`${brand}-${Date.now()}`);
    startArena(seed);
  });
}

function renderLobbySquadCanvas() {
  const canvas = document.getElementById('lobby-squad-canvas');
  if (!canvas) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = canvas.clientWidth || 560;
  const h = 118;
  canvas.width = w * dpr;
  canvas.height = h * dpr;
  const ctx = canvas.getContext('2d');
  ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, w, h);

  const slots = 7;
  const padX = Math.max(36, w * 0.08);
  const step = (w - padX * 2) / (slots - 1);
  const cy = 50;

  drawCreatorSprite(ctx, padX, cy, { scale: 0.92, variant: 'p1', label: 'FOUNDER' });
  drawJammieSprite(ctx, padX + step, cy, { scale: 0.94, label: 'JAMMIE AI', pulse: 0.5 });
  TASK_DEFS.forEach((def, idx) => {
    drawTaskSprite(ctx, def.id, padX + step * (idx + 2), cy, {
      scale: 0.86,
      showLabel: true,
      bob: idx * 0.9
    });
  });
}

function initRoomConnection(isHost) {
  if (state.roomConn) state.roomConn.close();
  state.roomConnected = false;
  state.remoteMeta = null;
  state.roomConn = new RoomConnection({
    onStatus: (status, detail) => {
      state.roomStatus = detail;
      state.roomConnected = status === 'connected';
      const el = document.getElementById('room-status-text');
      if (el) el.textContent = detail;
    },
    onMessage: (msg) => {
      if (msg.type === 'peer_meta' && msg.meta) {
        state.remoteMeta = msg.meta;
        showToast(`${msg.meta.brand} joined Room ${state.roomCode}!`);
      } else if (msg.type === 'start_match' && state.screen === 'lobby') {
        startArena(msg.seed);
      } else if (msg.type === 'state' && state.engine) {
        state.engine.receiveRemoteState(msg);
      }
    }
  });
  const meta = { brand: state.brand || 'Founder', founder: state.founder || 'P1' };
  if (isHost) state.roomConn.hostRoom(state.roomCode, meta);
  else state.roomConn.joinRoom(state.roomCode, meta);
}

function startArena(seed) {
  state.screen = 'arena';
  bumpStat('runsPlayed');

  const rivalInfo =
    state.mode === 'ghost' && state.incomingDuel
      ? state.incomingDuel
      : state.mode === 'room' && state.remoteMeta
      ? { brand: state.remoteMeta.brand, founder: state.remoteMeta.founder, mrr: 0 }
      : state.mode === 'local2p'
      ? { brand: state.p2Brand, founder: state.p2Founder, mrr: 0 }
      : null;

  appMain.innerHTML = `
    <section class="arena-shell">
      <div class="arena-hud">
        <div class="hud-box">
          <div class="hud-label">${escapeHtml(state.brand)} MRR</div>
          <div id="hud-mrr" class="hud-val green">$0</div>
        </div>
        <div class="hud-box">
          <div class="hud-label">Scroll Multiplier</div>
          <div id="hud-mult" class="hud-val gold">1.0×</div>
        </div>
        <div class="hud-box">
          <div class="hud-label">Time Left</div>
          <div id="hud-time" class="hud-val">30.0s</div>
        </div>
        <div class="hud-box">
          <div class="hud-label">${rivalInfo ? escapeHtml(rivalInfo.brand) : 'Scroll Depth'}</div>
          <div id="hud-rival" class="hud-val jam">${rivalInfo ? '$0' : '0px'}</div>
        </div>
      </div>

      <div id="arena-phase-bar" class="arena-phase-bar">
        <span id="phase-text">SOLO HUSTLE — DODGE BURNOUT • CATCH MARKETING TASKS</span>
        <span id="jammie-live-toast" style="color:var(--gold);">Keep scrolling. It gets profitable.</span>
      </div>

      <div class="canvas-wrap">
        <canvas id="game-canvas"></canvas>
        <div id="lifeline-overlay" class="lifeline-overlay hidden" role="dialog" aria-label="Jammie Lifeline">
          <div class="lifeline-card">
            <div class="lifeline-top">
              <img src="./assets/jammie-logo.png" alt="Jammie AI" class="lifeline-brand-logo" />
              <span class="badge badge-gold">LIFELINE READY</span>
            </div>
            <img src="./assets/jammie-mascot.png" alt="Jammie AI Mascot" class="lifeline-mascot-img" />
            <h3 class="lifeline-title">Wait... You don't have to do this alone.</h3>
            <p class="lifeline-sub" id="lifeline-sub-copy">
              Jammie handles the boring bits of marketing so your brand can bring the madness.
            </p>
            <button id="btn-activate-lifeline" type="button" class="btn btn-primary btn-full">
              Call Jammie AI (2.5× Boost) →
            </button>
          </div>
        </div>
      </div>

      <div class="arena-controls-row">
        <div class="arena-hint">
          ${
            state.mode === 'local2p'
              ? 'P1: WASD + Shift Dash  |  P2: Arrow Keys + Enter Dash'
              : 'Move: WASD / Arrows / Drag  •  Dash: Space or Double-Tap'
          }
        </div>
        <div class="arena-btns">
          <button id="btn-dash" type="button" class="btn btn-gold" style="padding:8px 14px; font-size:12.5px;">Dash (Space)</button>
          <button id="btn-call-jammie" type="button" class="btn btn-primary" style="padding:8px 14px; font-size:12.5px;">Call Jammie AI</button>
          <button id="btn-quit-arena" type="button" class="btn btn-soft" style="padding:8px 14px; font-size:12.5px;">Exit</button>
        </div>
      </div>
    </section>
  `;

  const canvas = document.getElementById('game-canvas');
  const engine = new DoomscrollEngine(canvas, {
    durationSec: JAMMIE_CONFIG.roundDurationSec,
    jammieTriggerSec: JAMMIE_CONFIG.jammieDropTimeSec,
    mode: state.mode,
    roomSubMode: state.roomSubMode,
    seed,
    brand: state.brand,
    founder: state.founder,
    rival: rivalInfo,
    onSyncSend: (payload) => {
      if (state.roomConn) state.roomConn.send(payload);
    },
    onToast: (msg) => {
      const el = document.getElementById('jammie-live-toast');
      if (el) el.textContent = msg;
    },
    onLifelinePrompt: (snap) => {
      const overlay = document.getElementById('lifeline-overlay');
      const subCopy = document.getElementById('lifeline-sub-copy');
      if (subCopy) {
        subCopy.textContent = `You generated ${formatMrr(snap.soloMrr)} solo across ${snap.tasksCaught} tasks. Deploy Jammie AI to auto-draft, block traps & multiply MRR.`;
      }
      renderLifelineMascot();
      overlay?.classList.remove('hidden');
    },
    onHudUpdate: (hud) => {
      const mrrEl = document.getElementById('hud-mrr');
      const multEl = document.getElementById('hud-mult');
      const timeEl = document.getElementById('hud-time');
      const rivalEl = document.getElementById('hud-rival');
      const phaseBar = document.getElementById('arena-phase-bar');
      const phaseText = document.getElementById('phase-text');
      const btnJammie = document.getElementById('btn-call-jammie');

      if (mrrEl) mrrEl.textContent = formatMrr(hud.mrr);
      if (multEl) multEl.textContent = `${hud.multiplier.toFixed(1)}×`;
      if (timeEl) timeEl.textContent = `${hud.timeLeft.toFixed(1)}s`;
      if (rivalEl) {
        rivalEl.textContent = rivalInfo ? formatMrr(hud.p2Mrr) : `${hud.scrollMeters}px`;
      }
      if (hud.jammieActive && phaseBar && !phaseBar.classList.contains('jammie-on')) {
        phaseBar.classList.add('jammie-on');
        if (phaseText) phaseText.textContent = 'JAMMIE AI ACTIVE • 2.5×–5× PROFIT OVERRIDE — READY TO SHIP!';
        if (btnJammie) {
          btnJammie.textContent = 'Jammie Active ✓';
          btnJammie.disabled = true;
        }
      }
    },
    onFinish: (result) => handleMatchFinished(result)
  });

  engine.setMuted(state.muted);
  state.engine = engine;
  engine.start();

  document.getElementById('btn-dash')?.addEventListener('click', () => engine.triggerDash());
  document.getElementById('btn-call-jammie')?.addEventListener('click', () => {
    document.getElementById('lifeline-overlay')?.classList.add('hidden');
    engine.callJammieEarly();
  });
  document.getElementById('btn-activate-lifeline')?.addEventListener('click', () => {
    document.getElementById('lifeline-overlay')?.classList.add('hidden');
    engine.callJammieEarly();
  });
  document.getElementById('btn-quit-arena')?.addEventListener('click', () => {
    engine.destroy();
    state.engine = null;
    renderLobby();
  });
}

function renderLifelineMascot() {
  // Handled directly by ./assets/jammie-mascot.png in #lifeline-overlay
}

async function handleMatchFinished(result) {
  const prevDuel = state.incomingDuel;
  const hop = prevDuel ? prevDuel.hop + 1 : 1;

  // Build updated multi-founder Squad Leaderboard across hops
  const baseLb = prevDuel?.leaderboard ? [...prevDuel.leaderboard] : [];
  if (prevDuel && baseLb.length === 0) {
    baseLb.push({ founder: prevDuel.founder, brand: prevDuel.brand, mrr: prevDuel.mrr });
  }
  baseLb.push({ founder: result.founder, brand: result.brand, mrr: result.mrr });
  baseLb.sort((a, b) => b.mrr - a.mrr);

  const token = encodeDuelPayload({
    seed: result.seed,
    founder: result.founder,
    brand: result.brand,
    mrr: result.mrr,
    soloMrr: result.soloMrr,
    jammieMrr: result.jammieMrr,
    tasksCaught: result.tasksCaught,
    hop,
    ghostFrames: result.ghostFrames,
    leaderboard: baseLb
  });

  state.duelShareUrl = `${getBaseShareUrl()}?duel=${token}`;
  state.lastResult = {
    ...result,
    hop,
    gameUrl: getShareableGameUrl(),
    rival: prevDuel,
    leaderboard: baseLb.slice(0, 5)
  };
  state.shippedDrops = {};

  fireConfetti();
  renderResults();

  // Generate 9:16 Instagram Story PNG right away
  try {
    state.igStoryDataUrl = await generateIgStoryPng(state.lastResult, jammieLogoImg);
    const imgEl = document.getElementById('ig-story-preview-img');
    if (imgEl) imgEl.src = state.igStoryDataUrl;
  } catch {
    state.igStoryDataUrl = '';
  }
}

function renderResults() {
  state.screen = 'results';
  const r = state.lastResult;
  const archetype = classifyFounderResult(r.mrr);
  const drops = buildBrandReadyDrops(r.brand, r);
  const liftCopy =
    r.soloMrr > 0
      ? `(+${Math.round((r.jammieMrr / r.soloMrr) * 100)}% Jammie Teammate Lift)`
      : '(powered by Jammie AI teammate override)';

  let duelVerdictHtml = '';
  if (r.rival) {
    const won = r.mrr >= r.rival.mrr;
    const diff = Math.abs(r.mrr - r.rival.mrr);
    duelVerdictHtml = `
      <div class="duel-banner" style="margin-bottom:16px;">
        <div>
          <div class="duel-banner-title">${won ? 'Ghost Duel Won!' : 'Ghost Duel Finished'}</div>
          <div class="duel-banner-main">
            ${won ? `You beat ${escapeHtml(r.rival.brand)} by +${formatMrr(diff)}` : `${escapeHtml(r.rival.brand)} beat you by +${formatMrr(diff)}`}
          </div>
        </div>
        <span class="badge badge-gold">Hop #${r.hop}</span>
      </div>
    `;
  } else if (r.mode === 'local2p' || r.mode === 'room') {
    const won = r.mrr >= r.p2.mrr;
    duelVerdictHtml = `
      <div class="duel-banner" style="margin-bottom:16px;">
        <div>
          <div class="duel-banner-title">Live 2P Result</div>
          <div class="duel-banner-main">
            ${escapeHtml(r.brand)} (${formatMrr(r.mrr)}) vs ${escapeHtml(r.p2.brand)} (${formatMrr(r.p2.mrr)}) — ${won ? 'P1 Wins!' : 'P2 Wins!'}
          </div>
        </div>
      </div>
    `;
  }

  appMain.innerHTML = `
    ${duelVerdictHtml}
    <section class="results-grid">
      <div>
        <div class="mrr-hero">
          <span class="badge badge-gold">${archetype.badge} ${archetype.title} • ${archetype.rarity}</span>
          <div class="mrr-amount">${formatMrr(r.mrr)} <span style="font-size:20px; font-weight:600;">MRR</span></div>
          <div style="font-size:14.5px; opacity:0.94;">
            <strong>${escapeHtml(r.brand)}</strong> kept scrolling &amp; turned 30s of feed chaos into profit ${liftCopy}.
          </div>
          <div class="mrr-split">
            <div class="mrr-stat">
              <span>Solo Hustle</span>
              <strong>${formatMrr(r.soloMrr)}</strong>
            </div>
            <div class="mrr-stat">
              <span>With Jammie AI</span>
              <strong>+${formatMrr(r.jammieMrr)}</strong>
            </div>
            <div class="mrr-stat">
              <span>Tasks Shipped</span>
              <strong>${r.tasksCaught}</strong>
            </div>
          </div>
        </div>

        <div class="card" style="margin-bottom:18px;">
          <div style="display:flex; justify-content:space-between; align-items:center; gap:10px; flex-wrap:wrap;">
            <div>
              <h3 style="margin:0; font-family:'Fraunces',serif; font-size:21px;">Challenge Other Founders (Multiplayer)</h3>
              <p style="margin:4px 0 0; font-size:13px; color:var(--ink-soft);">
                Anyone who opens your link races <strong>${escapeHtml(r.brand)}'s live Ghost run</strong> on the exact same feed.
              </p>
            </div>
            <button id="btn-play-again" type="button" class="btn btn-soft" style="padding:8px 14px; font-size:13px;">Play Again</button>
          </div>
          <div class="share-bar">
            <button id="btn-copy-duel" type="button" class="btn btn-dark">Copy Duel Link</button>
            <button id="btn-wa-share" type="button" class="btn btn-whatsapp">WhatsApp Contact</button>
            <button id="btn-x-share" type="button" class="btn btn-soft">Post on X</button>
          </div>

          <div class="wa-unlock-panel">
            ${(() => {
              const target = JAMMIE_CONFIG.whatsappShareTarget || 5;
              const current = Math.min(target, loadStats().whatsappShares || 0);
              const pct = Math.round((current / target) * 100);
              const pips = Array.from({ length: target }, (_, idx) => {
                const done = idx < current;
                return `<div class="wa-pip ${done ? 'done' : ''}">${done ? `✓ #${idx + 1}` : `WA #${idx + 1}`}</div>`;
              }).join('');
              return `
                <div class="wa-unlock-head">
                  <strong>${current >= target ? 'VIP Priority Access Unlocked!' : `Share with ${target} WhatsApp Contacts to Skip the Line`}</strong>
                  <span id="wa-progress-pill" class="wa-count-pill">${current}/${target} Sent</span>
                </div>
                <div class="wa-track"><div id="wa-track-fill" class="wa-track-fill" style="width:${pct}%"></div></div>
                <div class="wa-pips" id="wa-pips">${pips}</div>
                <button id="btn-wa-contact-step" type="button" class="btn btn-whatsapp btn-full" style="padding:10px 14px; font-size:13.5px;">
                  ${current >= target ? 'Send Another WhatsApp Challenge →' : `Share to WhatsApp Contact (${current}/${target}) →`}
                </button>
              `;
            })()}
          </div>

          <div class="lb-table">
            <div style="font-family:'Space Grotesk',sans-serif; font-size:11.5px; font-weight:700; color:var(--ink-soft); text-transform:uppercase; margin-top:8px;">
              Squad Leaderboard (Hop #${r.hop})
            </div>
            ${r.leaderboard
              .map(
                (row, i) => `
              <div class="lb-row ${row.brand === r.brand && row.mrr === r.mrr ? 'me' : ''}">
                <span>#${i + 1} ${escapeHtml(row.brand)} (${escapeHtml(row.founder)})</span>
                <span>${formatMrr(row.mrr)}</span>
              </div>
            `
              )
              .join('')}
          </div>
        </div>

        <div class="card">
          <div style="display:flex; justify-content:space-between; align-items:center; gap:10px; flex-wrap:wrap;">
            <div>
              <span class="badge badge-gold">Jammie AI Live Preview</span>
              <h3 style="margin:6px 0 2px; font-family:'Fraunces',serif; font-size:21px;">Ready to Ship for ${escapeHtml(r.brand)}</h3>
              <p style="margin:0; font-size:13px; color:var(--ink-soft);">Jammie handles the boring bits of marketing. Approve what goes live:</p>
            </div>
            <button id="btn-result-waitlist" type="button" class="btn btn-primary">${JAMMIE_CONFIG.ctaButtonText} →</button>
          </div>
          <div class="drops-list">
            ${drops
              .map(
                (d) => `
              <div class="drop-card">
                <div>
                  <div class="drop-channel">${d.channel} • ${d.impact}</div>
                  <div class="drop-title">${escapeHtml(d.title)}</div>
                  <div class="drop-copy">${escapeHtml(d.copy)}</div>
                </div>
                <button type="button" class="ship-btn ${state.shippedDrops[d.id] ? 'shipped' : ''}" data-drop-id="${d.id}">
                  ${state.shippedDrops[d.id] ? 'Shipped ✓' : 'Ship It'}
                </button>
              </div>
            `
              )
              .join('')}
          </div>
        </div>
      </div>

      <!-- Right Column: End-of-Game Instagram Story Studio -->
      <div class="card">
        <span class="eyebrow">Instagram Story Studio (9:16)</span>
        <h3 style="font-family:'Fraunces',serif; font-size:23px; margin:10px 0 6px;">Post Your Run to Instagram Story</h3>
        <p style="font-size:13px; color:var(--ink-soft); margin:0 0 14px;">
          Includes your <strong>${escapeHtml(r.brand)}</strong> yield, all 7 squad characters, and a clean bottom slot for your IG Story Link Sticker.
        </p>

        <div class="ig-preview-frame">
          <img id="ig-story-preview-img" class="ig-preview-img" src="${state.igStoryDataUrl || ''}" alt="9:16 Instagram Story Banner Preview" />
          <div class="ig-actions">
            <button id="btn-share-ig-story" type="button" class="btn btn-primary btn-full">Share to Instagram Stories →</button>
            <button id="btn-download-ig-png" type="button" class="btn btn-gold btn-full">Download IG Story Banner (9:16 PNG)</button>
            <button id="btn-copy-ig-caption" type="button" class="btn btn-soft btn-full">Copy Game Link &amp; Story Caption</button>
          </div>
        </div>

        <div style="margin-top:14px; background:var(--bg-warm); border-radius:12px; padding:12px; font-size:12.5px; color:var(--ink-soft); line-height:1.45;">
          <strong>Waitlist Priority Boost:</strong> Drop this on your Instagram Story with the Link Sticker — every founder who duels your link bumps <strong>${escapeHtml(r.brand)}</strong> up Jammie's early-access queue.
        </div>
      </div>
    </section>
  `;

  document.getElementById('btn-play-again')?.addEventListener('click', () => {
    renderLobby();
  });

  document.getElementById('btn-result-waitlist')?.addEventListener('click', () => {
    openWaitlistModal(r.brand, r.founder);
  });

  appMain.querySelectorAll('.ship-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.dropId;
      state.shippedDrops[id] = !state.shippedDrops[id];
      btn.classList.toggle('shipped', state.shippedDrops[id]);
      btn.textContent = state.shippedDrops[id] ? 'Shipped ✓' : 'Ship It';
      if (state.shippedDrops[id]) {
        showToast(`Queued for ${r.brand} — join waitlist to automate daily!`);
      }
    });
  });

  document.getElementById('btn-copy-duel')?.addEventListener('click', async () => {
    bumpStat('sharesTriggered');
    try {
      await navigator.clipboard.writeText(state.duelShareUrl);
      showToast('Multiplayer Ghost Duel link copied!');
    } catch {
      showToast('Copy failed — share URL from address bar');
    }
  });

  const triggerWhatsappContactShare = () => {
    bumpStat('sharesTriggered');
    bumpStat('whatsappShares');
    const target = JAMMIE_CONFIG.whatsappShareTarget || 5;
    const current = Math.min(target, loadStats().whatsappShares || 0);
    const pill = document.getElementById('wa-progress-pill');
    const fill = document.getElementById('wa-track-fill');
    const pipsEl = document.getElementById('wa-pips');
    const stepBtn = document.getElementById('btn-wa-contact-step');
    if (pill) pill.textContent = `${current}/${target} Sent`;
    if (fill) fill.style.width = `${Math.round((current / target) * 100)}%`;
    if (pipsEl) {
      pipsEl.innerHTML = Array.from({ length: target }, (_, idx) => {
        const done = idx < current;
        return `<div class="wa-pip ${done ? 'done' : ''}">${done ? `✓ #${idx + 1}` : `WA #${idx + 1}`}</div>`;
      }).join('');
    }
    if (stepBtn) {
      stepBtn.textContent =
        current >= target
          ? 'VIP Unlocked! Send Another Challenge →'
          : `Share to WhatsApp Contact (${current}/${target}) →`;
    }
    if (current >= target) {
      showToast('5/5 WhatsApp contacts reached! Priority waitlist unlocked ✓');
    } else {
      showToast(`WhatsApp share ${current}/${target} logged!`);
    }
    const txt = `Turned 30s of doomscrolling into ${formatMrr(r.mrr)} MRR for ${r.brand} on Jammie AI.\n\nBeat my Ghost run here → ${state.duelShareUrl}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(txt)}`, '_blank', 'noopener');
  };

  document.getElementById('btn-wa-share')?.addEventListener('click', triggerWhatsappContactShare);
  document.getElementById('btn-wa-contact-step')?.addEventListener('click', triggerWhatsappContactShare);

  document.getElementById('btn-x-share')?.addEventListener('click', () => {
    bumpStat('sharesTriggered');
    const txt = `What if doomscrolling made your brand money? Just hit ${formatMrr(r.mrr)} MRR for ${r.brand} in 30s on @jammie_ai. Race my Ghost run:`;
    window.open(
      `https://twitter.com/intent/tweet?text=${encodeURIComponent(txt)}&url=${encodeURIComponent(state.duelShareUrl)}`,
      '_blank',
      'noopener'
    );
  });

  const downloadStory = () => {
    if (!state.igStoryDataUrl) return;
    bumpStat('igStoriesExported');
    const a = document.createElement('a');
    a.href = state.igStoryDataUrl;
    a.download = `${r.brand.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-jammie-story.png`;
    a.click();
    showToast('9:16 Instagram Story PNG downloaded!');
  };

  document.getElementById('btn-download-ig-png')?.addEventListener('click', downloadStory);

  document.getElementById('btn-copy-ig-caption')?.addEventListener('click', async () => {
    const caption = `${JAMMIE_CONFIG.tagline}\n\nBeat ${r.brand}'s ${formatMrr(r.mrr)} MRR Ghost run → ${state.duelShareUrl}`;
    try {
      await navigator.clipboard.writeText(caption);
      showToast('Story caption + duel link copied for IG Link Sticker!');
    } catch {
      showToast('Copied!');
    }
  });

  document.getElementById('btn-share-ig-story')?.addEventListener('click', async () => {
    bumpStat('igStoriesExported');
    bumpStat('sharesTriggered');
    if (state.igStoryDataUrl && navigator.share && navigator.canShare) {
      try {
        const file = await dataUrlToPngFile(state.igStoryDataUrl);
        if (navigator.canShare({ files: [file] })) {
          await navigator.share({
            files: [file],
            title: `${r.brand} × Jammie AI`,
            text: `Beat ${r.brand}'s ${formatMrr(r.mrr)} MRR run! ${state.duelShareUrl}`
          });
          showToast('Shared to Instagram Story!');
          return;
        }
      } catch {
        // Fall through to PNG download + link copy on desktop or user cancel
      }
    }
    downloadStory();
    try {
      await navigator.clipboard.writeText(state.duelShareUrl);
      showToast('Story PNG saved + Challenge Link copied for IG Link Sticker!');
    } catch {
      showToast('Story PNG saved — upload to IG Stories!');
    }
  });
}

function renderTelemetryModal() {
  const s = loadStats();
  const k = s.runsPlayed > 0 ? ((s.sharesTriggered / s.runsPlayed) * 0.45).toFixed(2) : '0.00';
  statsGrid.innerHTML = `
    <div class="stat-cell"><span>Runs Completed</span><strong>${s.runsPlayed}</strong></div>
    <div class="stat-cell"><span>Shares &amp; Duels</span><strong>${s.sharesTriggered}</strong></div>
    <div class="stat-cell"><span>IG Stories Exported</span><strong>${s.igStoriesExported}</strong></div>
    <div class="stat-cell"><span>Waitlist Signups</span><strong>${s.waitlistSignups}</strong></div>
    <div class="stat-cell"><span>Duel Links Opened</span><strong>${s.duelLinksOpened}</strong></div>
    <div class="stat-cell"><span>Estimated Local K</span><strong>${k}</strong></div>
  `;
}

function bindGlobalModals() {
  btnSoundToggle?.addEventListener('click', () => {
    state.muted = !state.muted;
    btnSoundToggle.textContent = state.muted ? 'Sound: Off' : 'Sound: On';
    if (state.engine) state.engine.setMuted(state.muted);
  });

  document.getElementById('btn-nav-playground')?.addEventListener('click', () => {
    openPlayground('');
  });

  document.getElementById('btn-nav-waitlist')?.addEventListener('click', () => {
    openWaitlistModal(state.brand, state.founder);
  });
  document.getElementById('btn-close-waitlist')?.addEventListener('click', () => {
    waitlistModal.classList.add('hidden');
  });

  waitlistForm?.addEventListener('submit', (e) => {
    e.preventDefault();
    const name = document.getElementById('wl-name').value.trim();
    const brand = document.getElementById('wl-brand').value.trim();
    const email = document.getElementById('wl-email').value.trim();
    state.founder = name || state.founder;
    state.brand = brand || state.brand;
    bumpStat('waitlistSignups');

    const url = getJammieWaitlistUrl(state.lastResult?.hop || 1, brand);
    if (url !== '#jammie-waitlist') {
      window.open(url, '_blank', 'noopener');
    }
    waitlistSuccessMsg.textContent = `Spot reserved for ${name} (${brand}) under ${email} • Ref: ${JAMMIE_CONFIG.referralCode}`;
    waitlistSuccessMsg.classList.remove('hidden');
    waitlistForm.classList.add('hidden');
    document.getElementById('waitlist-post-cta')?.classList.remove('hidden');
    fireConfetti();
    showToast('Welcome to Jammie AI Waitlist!');
  });

  document.getElementById('btn-post-waitlist-multiplayer')?.addEventListener('click', () => {
    waitlistModal.classList.add('hidden');
    openPlayground('');
  });

  const openStats = () => {
    renderTelemetryModal();
    statsModal.classList.remove('hidden');
  };
  document.getElementById('btn-nav-stats')?.addEventListener('click', openStats);
  document.getElementById('btn-open-stats')?.addEventListener('click', openStats);
  document.getElementById('btn-close-stats')?.addEventListener('click', () => {
    statsModal.classList.add('hidden');
  });
  document.getElementById('btn-reset-stats')?.addEventListener('click', () => {
    localStorage.removeItem(STATS_KEY);
    renderTelemetryModal();
    showToast('Telemetry counters reset');
  });
}

function boot() {
  bindGlobalModals();
  const params = new URLSearchParams(window.location.search);
  const duelToken = params.get('duel');
  const roomParam = params.get('room');
  const playgroundParam = params.get('playground');

  if (playgroundParam) {
    onJammieMascotReady(() => {});
    openPlayground(normalizeRoomCode(playgroundParam));
    return;
  }

  if (duelToken) {
    const decoded = decodeDuelPayload(duelToken);
    if (decoded) {
      state.incomingDuel = decoded;
      state.mode = 'ghost';
      bumpStat('duelLinksOpened');
      hopPill.textContent = `Hop #${decoded.hop + 1}`;
      hopPill.classList.remove('hidden');
    }
  } else if (roomParam) {
    state.mode = 'room';
    state.roomCode = roomParam.toUpperCase().slice(0, 4);
  }

  onJammieMascotReady(() => {
    if (state.screen === 'lobby') renderLobbySquadCanvas();
  });

  renderLobby();
}

boot();
