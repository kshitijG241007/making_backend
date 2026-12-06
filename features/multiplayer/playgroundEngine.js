/**
 * Jemmy Lifeline Playground — Decoupled 2D Arena Physics & Canvas Renderer
 * ------------------------------------------------------------------------
 * Uses Socket.io server-authoritative snapshots when connected to server.js,
 * or falls back to local host-authoritative simulation in BroadcastChannel mode.
 */

import { drawCreatorSprite, drawJammieSprite } from '../../characters.js';
import {
  ARENA_W,
  ARENA_H,
  stepBallPhysics,
  checkJemmyCapture,
  checkPlayerTag,
  computeStandings
} from './gameLogic.js';

export { ARENA_W, ARENA_H, stepBallPhysics, checkJemmyCapture, checkPlayerTag, computeStandings };

export class JemmyPlaygroundEngine {
  constructor(canvas, syncClient, callbacks = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.syncClient = syncClient;
    this.callbacks = callbacks;

    this.width = ARENA_W;
    this.height = ARENA_H;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);

    this.running = false;
    this.rafId = null;
    this.lastTime = 0;
    this.elapsed = 0;
    this.syncAccum = 0;

    this.keys = new Set();
    this.pointerActive = false;
    this.pointerTarget = null;
    this.guestInputs = new Map();
    this.floatTexts = [];
    this.particles = [];

    this.bindInputs();
  }

  bindInputs() {
    this._onKeyDown = (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) {
        if (this.running) e.preventDefault();
      }
      this.keys.add(e.key.toLowerCase());
    };
    this._onKeyUp = (e) => {
      this.keys.delete(e.key.toLowerCase());
    };
    const toLocal = (clientX, clientY) => {
      const rect = this.canvas.getBoundingClientRect();
      return {
        x: ((clientX - rect.left) / rect.width) * this.width,
        y: ((clientY - rect.top) / rect.height) * this.height
      };
    };
    this._onPointerDown = (e) => {
      if (!this.running) return;
      this.pointerActive = true;
      this.pointerTarget = toLocal(e.clientX, e.clientY);
    };
    this._onPointerMove = (e) => {
      if (!this.pointerActive || !this.running) return;
      this.pointerTarget = toLocal(e.clientX, e.clientY);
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

  resize() {
    const rect = this.canvas.parentElement?.getBoundingClientRect();
    const w = Math.max(320, Math.floor(rect?.width || ARENA_W));
    const h = Math.max(360, Math.floor(rect?.height || ARENA_H));
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.floor(this.width * this.dpr);
    this.canvas.height = Math.floor(this.height * this.dpr);
    this.canvas.style.width = `${w}px`;
    this.canvas.style.height = `${h}px`;
  }

  setGuestInput(playerId, input) {
    this.guestInputs.set(playerId, input);
  }

  applyServerEvents(events = []) {
    for (const ev of events) {
      if (ev.type === 'jemmy_captured') {
        this.spawnBurst(ev.x || 360, ev.y || 240, '#F5B700', 18);
        this.floatTexts.push({
          x: ev.x || 360,
          y: (ev.y || 240) - 20,
          text: `${ev.name} CAUGHT JEMMY!`,
          color: '#D91D32',
          life: 1.5
        });
      } else if (ev.type === 'player_tag') {
        this.spawnBurst(ev.x || 360, ev.y || 240, ev.color || '#16A34A', 10);
        this.floatTexts.push({
          x: ev.x || 360,
          y: (ev.y || 240) - 18,
          text: '+1 CATCH!',
          color: '#16A34A',
          life: 1.0
        });
      }
    }
  }

  getLocalInputVector(localPlayer) {
    let ix = 0;
    let iy = 0;
    if (this.keys.has('w') || this.keys.has('arrowup')) iy -= 1;
    if (this.keys.has('s') || this.keys.has('arrowdown')) iy += 1;
    if (this.keys.has('a') || this.keys.has('arrowleft')) ix -= 1;
    if (this.keys.has('d') || this.keys.has('arrowright')) ix += 1;

    if (ix === 0 && iy === 0 && this.pointerActive && this.pointerTarget && localPlayer) {
      const dx = this.pointerTarget.x - localPlayer.x;
      const dy = this.pointerTarget.y - localPlayer.y;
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

    return { ix, iy };
  }

  start() {
    this.resize();
    this.running = true;
    this.lastTime = performance.now();
    const loop = (now) => {
      if (!this.running) return;
      const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
      this.lastTime = now;
      this.elapsed += dt;
      this.step(dt);
      this.render();
      this.rafId = requestAnimationFrame(loop);
    };
    this.rafId = requestAnimationFrame(loop);
  }

  stop() {
    this.running = false;
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  spawnBurst(x, y, color, count = 12) {
    for (let i = 0; i < count; i += 1) {
      const a = (Math.PI * 2 * i) / count;
      const spd = 70 + Math.random() * 120;
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        life: 0.5,
        color,
        r: 3 + Math.random() * 2.5
      });
    }
  }

  step(dt) {
    const room = this.syncClient.room;
    if (!room || room.status !== 'ACTIVE') return;

    const localPlayer = room.players.find((p) => p.id === this.syncClient.localId);
    const localInput = this.getLocalInputVector(localPlayer);

    // Socket.io mode: server.js runs authoritative physics; client streams inputs at 20Hz
    if (this.syncClient.transport === 'socketio' || !this.syncClient.isHost) {
      this.syncAccum += dt;
      if (this.syncAccum >= 0.05) {
        this.syncAccum = 0;
        this.syncClient.sendInput(localInput);
      }
      this.stepFx(dt);
      return;
    }

    // Fallback BroadcastChannel Host simulation
    const events = [];
    room.timeLeft = Math.max(0, room.timeLeft - dt);

    for (const p of room.players) {
      p.tagCooldown = Math.max(0, (p.tagCooldown || 0) - dt);
      const inp = p.id === this.syncClient.localId ? localInput : this.guestInputs.get(p.id) || { ix: 0, iy: 0 };
      const speed = p.hasJemmy ? 345 : 245;
      p.vx = (inp.ix || 0) * speed;
      p.vy = (inp.iy || 0) * speed;
      p.x = Math.max(26, Math.min(this.width - 26, p.x + p.vx * dt));
      p.y = Math.max(30, Math.min(this.height - 28, p.y + p.vy * dt));
    }

    if (room.jemmyBall && room.jemmyBall.active && !room.jemmyBall.capturedBy) {
      room.jemmyBall = stepBallPhysics(room.jemmyBall, dt, this.width, this.height, 26);
      const catcher = checkJemmyCapture(room.players, room.jemmyBall, 42);
      if (catcher) {
        catcher.hasJemmy = true;
        room.jemmyBall.active = false;
        room.jemmyBall.capturedBy = catcher.id;
        room.jemmyBall.capturedByName = catcher.name;
        room.timeLeft = Math.min(room.timeLeft, 10);
        events.push({ type: 'jemmy_captured', playerId: catcher.id, name: catcher.name, x: catcher.x, y: catcher.y });
      }
    }

    const tags = checkPlayerTag(room.players);
    for (const t of tags) {
      const tagger = room.players.find((p) => p.id === t.taggerId);
      const target = room.players.find((p) => p.id === t.targetId);
      if (tagger && target) {
        tagger.catches += 1;
        target.tagCooldown = 1.6;
        const dx = target.x - tagger.x || 1;
        const dy = target.y - tagger.y || 1;
        const dist = Math.hypot(dx, dy) || 1;
        target.x = Math.max(26, Math.min(this.width - 26, target.x + (dx / dist) * 58));
        target.y = Math.max(30, Math.min(this.height - 28, target.y + (dy / dist) * 58));
        events.push({ type: 'player_tag', tagger: tagger.name, target: target.name, x: target.x, y: target.y, color: tagger.color });
      }
    }

    if (events.length) this.applyServerEvents(events);

    if (room.timeLeft <= 0) {
      room.status = 'FINISHED';
      const standings = computeStandings(room.players);
      room.winnerId = standings[0]?.id || null;
      this.syncClient.broadcastRoomSnapshot([...events, { type: 'match_finished' }]);
      this.syncClient.emitRoom();
      this.stop();
      if (this.callbacks.onFinish) this.callbacks.onFinish(room);
      return;
    }

    this.syncAccum += dt;
    if (this.syncAccum >= 0.05 || events.length > 0) {
      this.syncAccum = 0;
      this.syncClient.broadcastRoomSnapshot(events);
    }
    if (this.callbacks.onHudTick) this.callbacks.onHudTick(room);
    this.stepFx(dt);
  }

  stepFx(dt) {
    for (let i = this.particles.length - 1; i >= 0; i -= 1) {
      const p = this.particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
      if (p.life <= 0) this.particles.splice(i, 1);
    }
    for (let i = this.floatTexts.length - 1; i >= 0; i -= 1) {
      const f = this.floatTexts[i];
      f.y -= 34 * dt;
      f.life -= dt;
      if (f.life <= 0) this.floatTexts.splice(i, 1);
    }
  }

  render() {
    const ctx = this.ctx;
    const room = this.syncClient.room;
    ctx.save();
    ctx.scale(this.dpr, this.dpr);

    ctx.fillStyle = '#FCF7EB';
    ctx.fillRect(0, 0, this.width, this.height);

    ctx.strokeStyle = 'rgba(27, 19, 16, 0.07)';
    ctx.lineWidth = 1;
    for (let x = 0; x < this.width; x += 48) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, this.height);
      ctx.stroke();
    }
    for (let y = 0; y < this.height; y += 48) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(this.width, y);
      ctx.stroke();
    }

    ctx.fillStyle = 'rgba(27, 19, 16, 0.07)';
    ctx.font = '800 16px "Space Grotesk", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('JEMMY LIFELINE PLAYGROUND • CATCH PLAYERS & GRAB JEMMY', this.width / 2, this.height / 2);

    if (room) {
      if (room.jemmyBall && room.jemmyBall.active && !room.jemmyBall.capturedBy) {
        const bx = room.jemmyBall.x;
        const by = room.jemmyBall.y;
        const pulseR = 34 + Math.sin(this.elapsed * 6) * 5;

        const grad = ctx.createRadialGradient(bx, by, 8, bx, by, pulseR);
        grad.addColorStop(0, 'rgba(245, 183, 0, 0.55)');
        grad.addColorStop(0.6, 'rgba(217, 29, 50, 0.25)');
        grad.addColorStop(1, 'rgba(217, 29, 50, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(bx, by, pulseR, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = '#F5B700';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(bx, by, 26, 0, Math.PI * 2);
        ctx.stroke();

        drawJammieSprite(ctx, bx, by, {
          scale: 0.95,
          label: 'JEMMY LIFELINE',
          pulse: this.elapsed,
          boostActive: true
        });
      }

      room.players.forEach((p, idx) => {
        const isMe = p.id === this.syncClient.localId;
        const variant = isMe ? 'p1' : idx % 2 === 1 ? 'p2' : 'p1';
        drawCreatorSprite(ctx, p.x, p.y, {
          scale: p.hasJemmy ? 1.12 : 0.98,
          variant,
          label: `${p.name}${p.hasJemmy ? ' ★' : ''} (${p.catches})`,
          shielded: p.hasJemmy || p.tagCooldown > 0,
          dashing: p.hasJemmy,
          alpha: p.tagCooldown > 0 ? 0.65 : 1
        });
      });
    }

    for (const pt of this.particles) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, pt.life * 2);
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    for (const ft of this.floatTexts) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, ft.life * 1.4);
      ctx.font = '800 13px "Space Grotesk", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
      ctx.restore();
    }

    ctx.restore();
  }
}
