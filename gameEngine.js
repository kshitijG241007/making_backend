/**
 * Doomscroll to Profit — 60fps Canvas Game Engine
 * -----------------------------------------------
 * Core concept: "What if doomscrolling made your brand money? Keep scrolling.
 * It gets profitable. Ready to ship."
 *
 * Modes:
 * - 'ghost': Solo + live Ghost Replay of challenger (?duel=...)
 * - 'room': Real-time 2P Online/Tab-Sync Room (Versus or Co-Op)
 * - 'local2p': Same-screen 2P Desk Duel (WASD vs Arrow Keys)
 */

import {
  TASK_DEFS,
  drawCreatorSprite,
  drawJammieSprite,
  drawTaskSprite,
  drawTrapSprite
} from './characters.js';
import { createSeededRng, sampleGhostAtTime, formatMrr } from './viralCodec.js';

const TRAP_DEFS = [
  { kind: 'burnout', label: 'BURNOUT' },
  { kind: 'blank', label: 'BLANK PAGE' },
  { kind: 'copycat', label: 'COPYCAT AD' },
  { kind: 'leak', label: 'CART LEAK' }
];

const FEED_SNIPPETS = [
  'HOOK TEST #14 • CTR 3.8%',
  'UNBOXING REEL • 42K VIEWS',
  'CART RECOVERY • +$420',
  'CREATOR BRIEF • APPROVED',
  'AD FATIGUE CHECK • ROTATING',
  'MORNING JAM • READY TO SHIP'
];

class SoundSynth {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  ensureCtx() {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) this.ctx = new AC();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  playTone(freq, dur = 0.08, type = 'triangle', gainVal = 0.07) {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    gain.gain.setValueAtTime(gainVal, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + dur);
  }

  catchTask(combo = 1) {
    const base = 440 + Math.min(combo, 8) * 55;
    this.playTone(base, 0.08, 'triangle', 0.08);
    setTimeout(() => this.playTone(base * 1.25, 0.09, 'sine', 0.06), 35);
  }

  jammieDrop() {
    this.playTone(523.25, 0.12, 'triangle', 0.1);
    setTimeout(() => this.playTone(659.25, 0.12, 'triangle', 0.1), 80);
    setTimeout(() => this.playTone(783.99, 0.18, 'sine', 0.11), 160);
  }

  hitTrap() {
    this.playTone(155, 0.14, 'sawtooth', 0.07);
  }

  dash() {
    this.playTone(320, 0.06, 'sine', 0.05);
  }
}

export class DoomscrollEngine {
  constructor(canvas, options = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.options = options;
    this.sound = new SoundSynth();

    this.width = 720;
    this.height = 480;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);

    this.running = false;
    this.paused = false;
    this.lifelineShown = false;
    this.rafId = null;
    this.lastTime = 0;

    this.durationSec = options.durationSec || 30;
    this.jammieTriggerSec = options.jammieTriggerSec || 15;
    this.mode = options.mode || 'ghost'; // 'ghost' | 'room' | 'local2p'
    this.roomSubMode = options.roomSubMode || 'versus'; // 'versus' | 'coop'
    this.seed = options.seed || 424242;
    this.rng = createSeededRng(this.seed);

    this.brand = options.brand || 'Your Brand';
    this.founder = options.founder || 'FOUNDER';
    this.rival = options.rival || null; // { brand, founder, mrr, ghostFrames }

    this.onHudUpdate = options.onHudUpdate || (() => {});
    this.onToast = options.onToast || (() => {});
    this.onLifelinePrompt = options.onLifelinePrompt || null;
    this.onFinish = options.onFinish || (() => {});
    this.onSyncSend = options.onSyncSend || null;

    this.keys = new Set();
    this.pointerActive = false;
    this.pointerTarget = null;
    this.lastTapTime = 0;

    this.resetState();
    this.bindInputs();
  }

  setMuted(muted) {
    this.sound.muted = Boolean(muted);
  }

  resetState() {
    this.rng = createSeededRng(this.seed);
    this.elapsed = 0;
    this.scrollOffset = 0;
    this.scrollSpeed = 90; // px/s, ramps as you keep scrolling
    this.scrollMeters = 0;

    this.p1 = {
      x: this.width * (this.mode === 'local2p' ? 0.35 : 0.5),
      y: this.height * 0.65,
      vx: 0,
      vy: 0,
      mrr: 0,
      soloMrr: 0,
      jammieMrr: 0,
      tasksCaught: 0,
      trapsHit: 0,
      combo: 0,
      comboTimer: 0,
      shieldTimer: 0,
      magnetBonus: 0,
      dashCooldown: 0,
      dashTimer: 0,
      hitFlash: 0,
      taskCounts: { content: 0, engagement: 0, followers: 0, campaigns: 0, customers: 0 }
    };

    this.p2 = {
      x: this.width * 0.65,
      y: this.height * 0.65,
      vx: 0,
      vy: 0,
      mrr: 0,
      tasksCaught: 0,
      combo: 0,
      shieldTimer: 0,
      dashCooldown: 0,
      dashTimer: 0,
      brand: this.rival?.brand || 'RIVAL',
      founder: this.rival?.founder || 'P2'
    };

    this.jammie = {
      active: false,
      x: this.width * 0.5,
      y: -40,
      vx: 0,
      vy: 0,
      targetId: null,
      flashTimer: 0
    };

    this.tasks = [];
    this.traps = [];
    this.particles = [];
    this.floatTexts = [];
    this.feedCards = [];
    this.ghostFrames = [];
    this.lastGhostSample = -1;
    this.lastSyncSend = 0;
    this.spawnTimer = 0;
    this.trapTimer = 0.8;
    this.feedCardTimer = 0;
    this.nextEntityId = 1;

    // Seed initial feed cards & 4 starting tasks
    for (let i = 0; i < 4; i += 1) {
      this.spawnTask(true, (i + 1) * (this.height / 5));
      this.spawnFeedCard(i * 130);
    }
  }

  resize() {
    const rect = this.canvas.parentElement?.getBoundingClientRect();
    const w = Math.max(320, Math.floor(rect?.width || 720));
    const h = Math.max(400, Math.floor(rect?.height || 480));
    this.width = w;
    this.height = h;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.floor(w * this.dpr);
    this.canvas.height = Math.floor(h * this.dpr);
    this.canvas.style.width = `${w}px`;
    this.canvas.style.height = `${h}px`;
  }

  bindInputs() {
    this._onKeyDown = (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) {
        if (this.running) e.preventDefault();
      }
      const k = e.key.toLowerCase();
      this.keys.add(k);
      if (k === ' ' || (this.mode === 'local2p' && k === 'shift')) {
        this.triggerDash(this.p1);
      }
      if (this.mode === 'local2p' && k === 'enter') {
        this.triggerDash(this.p2);
      }
    };

    this._onKeyUp = (e) => {
      this.keys.delete(e.key.toLowerCase());
    };

    const getLocalCoords = (clientX, clientY) => {
      const rect = this.canvas.getBoundingClientRect();
      return {
        x: ((clientX - rect.left) / rect.width) * this.width,
        y: ((clientY - rect.top) / rect.height) * this.height
      };
    };

    this._onPointerDown = (e) => {
      if (!this.running) return;
      this.pointerActive = true;
      this.pointerTarget = getLocalCoords(e.clientX, e.clientY);
      const now = performance.now();
      if (now - this.lastTapTime < 280) {
        this.triggerDash(this.p1);
      }
      this.lastTapTime = now;
    };

    this._onPointerMove = (e) => {
      if (!this.pointerActive || !this.running) return;
      this.pointerTarget = getLocalCoords(e.clientX, e.clientY);
    };

    this._onPointerUp = () => {
      this.pointerActive = false;
      this.pointerTarget = null;
    };

    window.addEventListener('keydown', this._onKeyDown, { passive: false });
    window.addEventListener('keyup', this._onKeyUp);
    this.canvas.addEventListener('pointerdown', this._onPointerDown);
    window.addEventListener('pointermove', this._onPointerMove);
    window.addEventListener('pointerup', this._onPointerUp);
  }

  destroy() {
    this.stop();
    window.removeEventListener('keydown', this._onKeyDown);
    window.removeEventListener('keyup', this._onKeyUp);
    this.canvas.removeEventListener('pointerdown', this._onPointerDown);
    window.removeEventListener('pointermove', this._onPointerMove);
    window.removeEventListener('pointerup', this._onPointerUp);
  }

  triggerDash(player = this.p1) {
    if (!this.running || player.dashCooldown > 0) return;
    player.dashTimer = 0.24;
    player.dashCooldown = 1.6;
    this.sound.dash();
    this.spawnBurst(player.x, player.y, '#F5B700', 8);
  }

  callJammieEarly() {
    if (!this.running || this.jammie.active) return;
    this.paused = false;
    this.lifelineShown = true;
    this.activateJammie();
  }

  pause() {
    this.paused = true;
  }

  resume() {
    this.paused = false;
    this.lastTime = performance.now();
  }

  activateJammie() {
    if (this.jammie.active) return;
    this.jammie.active = true;
    this.jammie.x = this.p1.x;
    this.jammie.y = -30;
    this.jammie.flashTimer = 1.2;
    this.sound.jammieDrop();
    this.spawnBurst(this.p1.x, this.p1.y, '#D91D32', 20);
    this.spawnBurst(this.p1.x, this.p1.y, '#F5B700', 16);
    this.onToast('JAMMIE JOINED! 2.5×–5× Profit Override — Ready to Ship');
  }

  receiveRemoteState(payload) {
    if (!payload || payload.type !== 'state') return;
    this.p2.x = (payload.nx || 0.5) * this.width;
    this.p2.y = (payload.ny || 0.5) * this.height;
    this.p2.mrr = Number(payload.mrr) || 0;
    this.p2.tasksCaught = Number(payload.tc) || 0;
    this.p2.dashTimer = payload.dashing ? 0.15 : 0;
  }

  start() {
    this.resize();
    this.resetState();
    this.running = true;
    this.lastTime = performance.now();
    const tick = (now) => {
      if (!this.running) return;
      const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
      this.lastTime = now;
      if (!this.paused) {
        this.update(dt);
      }
      this.render();
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  stop() {
    this.running = false;
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  getMultiplier() {
    const progress = this.elapsed / this.durationSec;
    const base = 1 + progress * 1.5; // 1.0x -> 2.5x just by keeping scrolling
    const jammieBoost = this.jammie.active ? 1.5 : 0;
    const comboBoost = Math.min(1.0, this.p1.combo * 0.15);
    return Number((base + jammieBoost + comboBoost).toFixed(1));
  }

  spawnFeedCard(yPos = -60) {
    const snippet = FEED_SNIPPETS[Math.floor(this.rng() * FEED_SNIPPETS.length)];
    const lane = Math.floor(this.rng() * 3);
    const cardW = Math.min(240, this.width * 0.31);
    const laneX = 18 + lane * ((this.width - cardW - 36) / 2);
    this.feedCards.push({
      x: laneX,
      y: yPos,
      w: cardW,
      h: 72,
      text: snippet,
      metric: `+$${(120 + Math.floor(this.rng() * 680)).toLocaleString()}`
    });
  }

  spawnTask(initial = false, customY = null) {
    const def = TASK_DEFS[Math.floor(this.rng() * TASK_DEFS.length)];
    const margin = 44;
    const x = margin + this.rng() * (this.width - margin * 2);
    const y = customY !== null ? customY : initial ? 80 + this.rng() * (this.height - 160) : -32;
    const angle = this.rng() * Math.PI * 2;
    const speed = def.id === 'followers' ? 92 : 58 + this.rng() * 28;
    this.tasks.push({
      id: this.nextEntityId++,
      def,
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed * 0.5 + 24,
      bob: this.rng() * Math.PI * 2
    });
  }

  spawnTrap() {
    const trapDef = TRAP_DEFS[Math.floor(this.rng() * TRAP_DEFS.length)];
    const margin = 44;
    const x = margin + this.rng() * (this.width - margin * 2);
    this.traps.push({
      id: this.nextEntityId++,
      kind: trapDef.kind,
      label: trapDef.label,
      x,
      y: -30,
      vx: (this.rng() - 0.5) * 75,
      vy: this.scrollSpeed * (0.9 + this.rng() * 0.45)
    });
  }

  spawnBurst(x, y, color, count = 10) {
    for (let i = 0; i < count; i += 1) {
      const a = (Math.PI * 2 * i) / count + Math.random() * 0.3;
      const spd = 65 + Math.random() * 140;
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        life: 0.45 + Math.random() * 0.25,
        maxLife: 0.7,
        color,
        r: 2.5 + Math.random() * 3
      });
    }
  }

  addFloatText(x, y, text, color = '#16A34A') {
    this.floatTexts.push({ x, y, text, color, life: 1.05 });
  }

  update(dt) {
    this.elapsed += dt;
    if (this.elapsed >= this.durationSec) {
      this.finishRound();
      return;
    }

    // Feed accelerates as you keep scrolling -> gets more profitable!
    const progress = this.elapsed / this.durationSec;
    this.scrollSpeed = 95 + progress * 155 + (this.jammie.active ? 45 : 0);
    this.scrollOffset = (this.scrollOffset + this.scrollSpeed * dt) % 48;
    this.scrollMeters += Math.round((this.scrollSpeed * dt) / 3);

    // Trigger Jammie Lifeline halfway through (15s) or if player catches 5 tasks solo
    if (!this.jammie.active && !this.lifelineShown && (this.elapsed >= this.jammieTriggerSec || this.p1.tasksCaught >= 5)) {
      this.lifelineShown = true;
      if (this.mode !== 'room' && this.onLifelinePrompt) {
        this.pause();
        this.onLifelinePrompt({
          soloMrr: Math.round(this.p1.mrr),
          tasksCaught: this.p1.tasksCaught
        });
        return;
      }
      this.activateJammie();
    }
    if (this.jammie.flashTimer > 0) this.jammie.flashTimer = Math.max(0, this.jammie.flashTimer - dt);

    // Update players
    this.updatePlayer1(dt);
    if (this.mode === 'local2p') {
      this.updateLocalP2(dt);
    } else if (this.mode === 'ghost' && this.rival?.ghostFrames?.length) {
      const sample = sampleGhostAtTime(this.rival.ghostFrames, this.elapsed);
      this.p2.x = sample.nx * this.width;
      this.p2.y = sample.ny * this.height;
      this.p2.mrr = sample.mrr;
    }

    // Update Jammie AI autonomous helper
    if (this.jammie.active) {
      this.updateJammieAI(dt);
    }

    // Spawn tasks, traps, and scrolling feed cards
    this.spawnTimer -= dt;
    const desiredTasks = this.jammie.active ? 7 : 5;
    if (this.spawnTimer <= 0 && this.tasks.length < desiredTasks) {
      this.spawnTask(false);
      this.spawnTimer = this.jammie.active ? 0.55 : 0.85;
    }

    this.trapTimer -= dt;
    const trapInterval = Math.max(0.75, 1.85 - progress * 1.05);
    if (this.trapTimer <= 0 && this.traps.length < 6) {
      this.spawnTrap();
      this.trapTimer = trapInterval;
    }

    this.feedCardTimer -= dt;
    if (this.feedCardTimer <= 0) {
      this.spawnFeedCard(-80);
      this.feedCardTimer = 0.9;
    }

    // Move feed cards
    for (let i = this.feedCards.length - 1; i >= 0; i -= 1) {
      this.feedCards[i].y += this.scrollSpeed * 0.72 * dt;
      if (this.feedCards[i].y > this.height + 90) this.feedCards.splice(i, 1);
    }

    // Move tasks & check collections
    for (let i = this.tasks.length - 1; i >= 0; i -= 1) {
      const t = this.tasks[i];
      t.bob += dt * 5;
      t.x += t.vx * dt;
      t.y += (t.vy + this.scrollSpeed * 0.28) * dt;

      // Subtle evade from P1 when solo (feels alive!)
      const dx1 = t.x - this.p1.x;
      const dy1 = t.y - this.p1.y;
      const dist1 = Math.hypot(dx1, dy1);
      if (!this.jammie.active && dist1 < 120 && dist1 > 1) {
        t.x += (dx1 / dist1) * 42 * dt;
        t.y += (dy1 / dist1) * 42 * dt;
      }

      if (t.x < 34 || t.x > this.width - 34) t.vx *= -1;
      t.x = Math.max(30, Math.min(this.width - 30, t.x));
      if (t.y > this.height + 40) {
        this.tasks.splice(i, 1);
        continue;
      }

      const pickupRadius = 34 + (this.p1.magnetBonus > 0 ? 18 : 0);
      if (dist1 <= pickupRadius) {
        this.collectTask(t, this.p1, 'YOU');
        this.tasks.splice(i, 1);
        continue;
      }

      if (this.mode === 'local2p') {
        const dist2 = Math.hypot(t.x - this.p2.x, t.y - this.p2.y);
        if (dist2 <= 34) {
          this.collectTask(t, this.p2, this.p2.founder);
          this.tasks.splice(i, 1);
          continue;
        }
      }

      if (this.jammie.active) {
        const distJ = Math.hypot(t.x - this.jammie.x, t.y - this.jammie.y);
        if (distJ <= 38) {
          this.collectTask(t, this.p1, 'JAMMIE');
          this.tasks.splice(i, 1);
        }
      }
    }

    // Move traps & check collisions
    for (let i = this.traps.length - 1; i >= 0; i -= 1) {
      const tr = this.traps[i];
      tr.x += tr.vx * dt;
      tr.y += tr.vy * dt;
      if (tr.x < 32 || tr.x > this.width - 32) tr.vx *= -1;
      if (tr.y > this.height + 40) {
        this.traps.splice(i, 1);
        continue;
      }

      // Jammie vaporizes nearby traps automatically!
      if (this.jammie.active && Math.hypot(tr.x - this.jammie.x, tr.y - this.jammie.y) < 58) {
        this.spawnBurst(tr.x, tr.y, '#F5B700', 8);
        this.addFloatText(tr.x, tr.y - 10, 'JAMMIE BLOCKED ✓', '#F5B700');
        this.p1.mrr += 180;
        this.p1.jammieMrr += 180;
        this.traps.splice(i, 1);
        continue;
      }

      if (Math.hypot(tr.x - this.p1.x, tr.y - this.p1.y) < 30 && this.p1.dashTimer <= 0) {
        this.hitTrap(this.p1, tr);
        this.traps.splice(i, 1);
        continue;
      }

      if (this.mode === 'local2p' && Math.hypot(tr.x - this.p2.x, tr.y - this.p2.y) < 30 && this.p2.dashTimer <= 0) {
        this.hitTrap(this.p2, tr);
        this.traps.splice(i, 1);
      }
    }

    // Particles & floating text
    for (let i = this.particles.length - 1; i >= 0; i -= 1) {
      const p = this.particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
      if (p.life <= 0) this.particles.splice(i, 1);
    }

    for (let i = this.floatTexts.length - 1; i >= 0; i -= 1) {
      const ft = this.floatTexts[i];
      ft.y -= 36 * dt;
      ft.life -= dt;
      if (ft.life <= 0) this.floatTexts.splice(i, 1);
    }

    // Record ghost frame every ~0.4s
    if (this.elapsed - this.lastGhostSample >= 0.4) {
      this.lastGhostSample = this.elapsed;
      this.ghostFrames.push({
        t: this.elapsed,
        nx: this.p1.x / this.width,
        ny: this.p1.y / this.height,
        mrr: this.p1.mrr
      });
    }

    // Stream live multiplayer room state at 20Hz
    if (this.mode === 'room' && this.onSyncSend && this.elapsed - this.lastSyncSend >= 0.05) {
      this.lastSyncSend = this.elapsed;
      this.onSyncSend({
        type: 'state',
        nx: this.p1.x / this.width,
        ny: this.p1.y / this.height,
        mrr: Math.round(this.p1.mrr),
        tc: this.p1.tasksCaught,
        dashing: this.p1.dashTimer > 0
      });
    }

    this.onHudUpdate({
      timeLeft: Math.max(0, this.durationSec - this.elapsed),
      mrr: Math.round(this.p1.mrr),
      p2Mrr: Math.round(this.p2.mrr),
      multiplier: this.getMultiplier(),
      combo: this.p1.combo,
      scrollMeters: this.scrollMeters,
      jammieActive: this.jammie.active,
      tasksCaught: this.p1.tasksCaught,
      dashReady: this.p1.dashCooldown <= 0
    });
  }

  updatePlayer1(dt) {
    const p = this.p1;
    p.dashCooldown = Math.max(0, p.dashCooldown - dt);
    p.dashTimer = Math.max(0, p.dashTimer - dt);
    p.shieldTimer = Math.max(0, p.shieldTimer - dt);
    p.magnetBonus = Math.max(0, p.magnetBonus - dt);
    p.hitFlash = Math.max(0, p.hitFlash - dt);
    if (p.comboTimer > 0) {
      p.comboTimer -= dt;
      if (p.comboTimer <= 0) p.combo = 0;
    }

    let ix = 0;
    let iy = 0;
    if (this.keys.has('w') || (this.mode !== 'local2p' && this.keys.has('arrowup'))) iy -= 1;
    if (this.keys.has('s') || (this.mode !== 'local2p' && this.keys.has('arrowdown'))) iy += 1;
    if (this.keys.has('a') || (this.mode !== 'local2p' && this.keys.has('arrowleft'))) ix -= 1;
    if (this.keys.has('d') || (this.mode !== 'local2p' && this.keys.has('arrowright'))) ix += 1;

    if (ix === 0 && iy === 0 && this.pointerActive && this.pointerTarget) {
      const dx = this.pointerTarget.x - p.x;
      const dy = this.pointerTarget.y - p.y;
      const d = Math.hypot(dx, dy);
      if (d > 8) {
        ix = dx / d;
        iy = dy / d;
      }
    } else if (ix !== 0 || iy !== 0) {
      const len = Math.hypot(ix, iy);
      ix /= len;
      iy /= len;
    }

    const baseSpeed = 275 + (this.jammie.active ? 55 : 0) + (p.magnetBonus > 0 ? 45 : 0);
    const speed = p.dashTimer > 0 ? baseSpeed * 1.95 : baseSpeed;
    p.vx = ix * speed;
    p.vy = iy * speed;
    p.x = Math.max(26, Math.min(this.width - 26, p.x + p.vx * dt));
    p.y = Math.max(36, Math.min(this.height - 34, p.y + p.vy * dt));
  }

  updateLocalP2(dt) {
    const p = this.p2;
    p.dashCooldown = Math.max(0, p.dashCooldown - dt);
    p.dashTimer = Math.max(0, p.dashTimer - dt);
    p.shieldTimer = Math.max(0, p.shieldTimer - dt);

    let ix = 0;
    let iy = 0;
    if (this.keys.has('arrowup')) iy -= 1;
    if (this.keys.has('arrowdown')) iy += 1;
    if (this.keys.has('arrowleft')) ix -= 1;
    if (this.keys.has('arrowright')) ix += 1;

    if (ix !== 0 || iy !== 0) {
      const len = Math.hypot(ix, iy);
      ix /= len;
      iy /= len;
    }

    const baseSpeed = 275 + (this.jammie.active ? 55 : 0);
    const speed = p.dashTimer > 0 ? baseSpeed * 1.95 : baseSpeed;
    p.vx = ix * speed;
    p.vy = iy * speed;
    p.x = Math.max(26, Math.min(this.width - 26, p.x + p.vx * dt));
    p.y = Math.max(36, Math.min(this.height - 34, p.y + p.vy * dt));
  }

  updateJammieAI(dt) {
    const j = this.jammie;
    let nearest = null;
    let bestDist = Infinity;
    for (const t of this.tasks) {
      const d = Math.hypot(t.x - j.x, t.y - j.y);
      if (d < bestDist) {
        bestDist = d;
        nearest = t;
      }
    }

    const targetX = nearest ? nearest.x : this.p1.x + 48;
    const targetY = nearest ? nearest.y : this.p1.y - 20;
    const dx = targetX - j.x;
    const dy = targetY - j.y;
    const dist = Math.hypot(dx, dy);
    if (dist > 4) {
      const spd = 340;
      j.x += (dx / dist) * spd * dt;
      j.y += (dy / dist) * spd * dt;
    }
  }

  collectTask(task, player, actor) {
    const def = task.def;
    const mult = this.getMultiplier();
    const earned = Math.round(def.baseMrr * mult);

    player.mrr += earned;
    player.tasksCaught += 1;
    player.combo += 1;
    player.comboTimer = 3.2;

    if (player === this.p1) {
      if (this.jammie.active) this.p1.jammieMrr += earned;
      else this.p1.soloMrr += earned;
      this.p1.taskCounts[def.id] = (this.p1.taskCounts[def.id] || 0) + 1;
      this.sound.catchTask(player.combo);
    }

    // Distinct character powers!
    if (def.id === 'content') {
      // Pulls nearby tasks inward!
      for (const other of this.tasks) {
        if (other.id !== task.id) {
          other.x += (player.x - other.x) * 0.35;
          other.y += (player.y - other.y) * 0.35;
        }
      }
      this.addFloatText(task.x, task.y, `+${formatMrr(earned)} HOOK SURGE`, '#F59E0B');
    } else if (def.id === 'engagement') {
      player.shieldTimer = 4.5;
      this.addFloatText(task.x, task.y, `+${formatMrr(earned)} SHIELD ON`, '#EC4899');
    } else if (def.id === 'followers') {
      if (player === this.p1) this.p1.magnetBonus = 5.0;
      this.addFloatText(task.x, task.y, `+${formatMrr(earned)} +MAGNET`, '#3B82F6');
    } else if (def.id === 'campaigns') {
      // Clears up to 2 traps into bonus MRR!
      const cleared = this.traps.splice(0, 2);
      const bonus = cleared.length * 250;
      player.mrr += bonus;
      if (player === this.p1 && this.jammie.active) this.p1.jammieMrr += bonus;
      for (const c of cleared) this.spawnBurst(c.x, c.y, '#16A34A', 8);
      this.addFloatText(task.x, task.y, `+${formatMrr(earned + bonus)} AD BLAST`, '#F97316');
    } else {
      this.addFloatText(task.x, task.y, `+${formatMrr(earned)} MRR`, '#16A34A');
    }

    this.spawnBurst(task.x, task.y, def.color, 12);

    if (actor === 'JAMMIE') {
      this.onToast(`Jammie: ${def.shipToast(this.brand)}`);
    }
  }

  hitTrap(player, trap) {
    if (player.shieldTimer > 0) {
      player.shieldTimer = 0;
      this.spawnBurst(trap.x, trap.y, '#EC4899', 12);
      this.addFloatText(player.x, player.y - 16, 'SHIELD ABSORBED!', '#EC4899');
      return;
    }
    const penalty = Math.min(player.mrr, 450);
    player.mrr -= penalty;
    player.combo = 0;
    if (player === this.p1) {
      player.trapsHit += 1;
      player.hitFlash = 0.35;
      this.sound.hitTrap();
    }
    this.spawnBurst(trap.x, trap.y, '#D91D32', 12);
    this.addFloatText(player.x, player.y - 16, `-${formatMrr(penalty)} ${trap.label}`, '#D91D32');
  }

  finishRound() {
    this.stop();
    const counts = this.p1.taskCounts;
    let topTask = 'customers';
    let topCount = -1;
    for (const [k, v] of Object.entries(counts)) {
      if (v > topCount) {
        topCount = v;
        topTask = k;
      }
    }

    // Push final ghost keyframe
    this.ghostFrames.push({
      t: this.durationSec,
      nx: this.p1.x / this.width,
      ny: this.p1.y / this.height,
      mrr: Math.round(this.p1.mrr)
    });

    this.onFinish({
      brand: this.brand,
      founder: this.founder,
      seed: this.seed,
      mode: this.mode,
      roomSubMode: this.roomSubMode,
      mrr: Math.round(this.p1.mrr),
      soloMrr: Math.round(this.p1.soloMrr),
      jammieMrr: Math.round(this.p1.jammieMrr),
      tasksCaught: this.p1.tasksCaught,
      trapsHit: this.p1.trapsHit,
      scrollMeters: this.scrollMeters,
      topTask,
      ghostFrames: this.ghostFrames,
      p2: {
        brand: this.p2.brand,
        founder: this.p2.founder,
        mrr: Math.round(this.p2.mrr)
      }
    });
  }

  render() {
    const ctx = this.ctx;
    ctx.save();
    ctx.scale(this.dpr, this.dpr);

    // Warm editorial cream feed canvas
    ctx.fillStyle = this.jammie.flashTimer > 0 ? '#FFF7E0' : '#FCF7EB';
    ctx.fillRect(0, 0, this.width, this.height);

    // Scrolling subtle grid
    ctx.strokeStyle = 'rgba(27, 19, 16, 0.06)';
    ctx.lineWidth = 1;
    const cell = 48;
    for (let x = 0; x < this.width; x += cell) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, this.height);
      ctx.stroke();
    }
    for (let y = this.scrollOffset - cell; y < this.height; y += cell) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(this.width, y);
      ctx.stroke();
    }

    // Background scrolling social-feed metric cards
    for (const card of this.feedCards) {
      ctx.save();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.66)';
      ctx.strokeStyle = 'rgba(27, 19, 16, 0.08)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.roundRect(card.x, card.y, card.w, card.h, 12);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = 'rgba(27, 19, 16, 0.34)';
      ctx.font = '700 10px "Space Grotesk", sans-serif';
      ctx.fillText(card.text, card.x + 12, card.y + 24);
      ctx.fillStyle = 'rgba(22, 163, 74, 0.55)';
      ctx.font = '800 16px "Space Grotesk", sans-serif';
      ctx.fillText(card.metric, card.x + 12, card.y + 48);
      ctx.restore();
    }

    // Center watermark tagline
    ctx.save();
    ctx.fillStyle = 'rgba(27, 19, 16, 0.07)';
    ctx.textAlign = 'center';
    ctx.font = '800 15px "Space Grotesk", sans-serif';
    ctx.fillText(
      this.jammie.active ? 'JAMMIE OVERRIDE • READY TO SHIP' : 'KEEP SCROLLING • IT GETS PROFITABLE',
      this.width / 2,
      this.height / 2
    );
    ctx.restore();

    // Traps
    for (const tr of this.traps) {
      drawTrapSprite(ctx, tr, 0.95);
    }

    // Marketing tasks
    for (const t of this.tasks) {
      drawTaskSprite(ctx, t.def.id, t.x, t.y, { scale: 1, bob: t.bob });
    }

    // Ghost / P2 Rival or Co-Op Teammate
    if (this.mode === 'local2p' || this.mode === 'room' || (this.mode === 'ghost' && this.rival)) {
      const isGhost = this.mode === 'ghost';
      drawCreatorSprite(ctx, this.p2.x, this.p2.y, {
        scale: 0.96,
        variant: 'p2',
        label: `${this.p2.founder} • ${formatMrr(this.p2.mrr)}`,
        alpha: isGhost ? 0.62 : 1,
        dashing: this.p2.dashTimer > 0
      });
    }

    // Jammie AI Teammate
    if (this.jammie.active) {
      drawJammieSprite(ctx, this.jammie.x, this.jammie.y, {
        scale: 1.05,
        label: 'JAMMIE AI (2.5×)',
        pulse: this.elapsed
      });
    }

    // Player 1 (Founder)
    const tilt = Math.max(-0.22, Math.min(0.22, this.p1.vx * 0.0007));
    drawCreatorSprite(ctx, this.p1.x, this.p1.y, {
      scale: 1.05,
      variant: 'p1',
      label: this.founder,
      tilt,
      shielded: this.p1.shieldTimer > 0,
      dashing: this.p1.dashTimer > 0,
      alpha: this.p1.hitFlash > 0 ? 0.55 : 1
    });

    // Particles
    for (const p of this.particles) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Floating MRR / powerups
    for (const ft of this.floatTexts) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, ft.life * 1.3);
      ctx.font = '800 13px "Space Grotesk", sans-serif';
      ctx.textAlign = 'center';
      ctx.strokeStyle = '#FCF7EB';
      ctx.lineWidth = 3.5;
      ctx.strokeText(ft.text, ft.x, ft.y);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
      ctx.restore();
    }

    ctx.restore();
  }
}
