/**
 * Jemmy Lifeline Playground — Socket.io Real-Time Room Sync & State Machine
 * -------------------------------------------------------------------------
 * Primary Transport: Socket.io (WebSockets against server.js for cross-device
 * & multi-tab authoritative state synchronization).
 * Fallback Transport: BroadcastChannel when served statically without server.js.
 *
 * Room Lifecycle: 'LOBBY' -> 'ACTIVE' -> 'FINISHED'
 */

const PG_PREFIX = 'jammie-pg-';

export const PLAYER_COLORS = [
  '#D91D32',
  '#2563EB',
  '#16A34A',
  '#F59E0B',
  '#9333EA',
  '#EC4899'
];

export function generatePlaygroundCode(rng = Math.random) {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  for (let i = 0; i < 3; i += 1) {
    suffix += chars[Math.floor(rng() * chars.length)];
  }
  return `JEM-${suffix}`;
}

export function normalizeRoomCode(raw = '') {
  const clean = String(raw).trim().toUpperCase().replace(/[^A-Z0-9-]/g, '');
  if (!clean) return '';
  if (clean.startsWith('JEM-')) return clean.slice(0, 8);
  if (clean.length === 3) return `JEM-${clean}`;
  return clean.slice(0, 8);
}

export function createRoomState(code, hostPlayer) {
  const now = Date.now();
  return {
    code,
    status: 'LOBBY',
    hostId: hostPlayer.id,
    createdAt: now,
    players: [
      {
        id: hostPlayer.id,
        name: hostPlayer.name,
        brand: hostPlayer.brand || 'Brand',
        color: PLAYER_COLORS[0],
        isHost: true,
        joinedAt: now,
        x: 160,
        y: 220,
        vx: 0,
        vy: 0,
        catches: 0,
        hasJemmy: false,
        tagCooldown: 0,
        shieldTimer: 0
      }
    ],
    jemmyBall: {
      x: 360,
      y: 240,
      vx: 145,
      vy: 115,
      active: true,
      capturedBy: null,
      capturedByName: ''
    },
    timeLeft: 35,
    winnerId: null
  };
}

export function canJoinRoom(room) {
  if (!room) return { ok: false, reason: 'Room not found' };
  if (room.status === 'FINISHED') {
    return { ok: false, reason: 'This match is already FINISHED. Start a new playground!' };
  }
  if (room.status === 'ACTIVE') {
    return { ok: false, reason: 'Match is already in progress. Ask the host to Play Again!' };
  }
  if (room.players.length >= 6) {
    return { ok: false, reason: 'Playground is full (max 6 players).' };
  }
  return { ok: true };
}

export function addPlayerToRoom(room, player) {
  const check = canJoinRoom(room);
  if (!check.ok) return { room, joined: false, reason: check.reason };
  const existing = room.players.find((p) => p.id === player.id);
  if (existing) return { room, joined: true };

  const idx = room.players.length;
  const angle = (Math.PI * 2 * idx) / 6;
  const newPlayer = {
    id: player.id,
    name: String(player.name || `Player ${idx + 1}`).slice(0, 20),
    brand: String(player.brand || 'Brand').slice(0, 24),
    color: PLAYER_COLORS[idx % PLAYER_COLORS.length],
    isHost: false,
    joinedAt: Date.now() + idx,
    x: 360 + Math.cos(angle) * 180,
    y: 240 + Math.sin(angle) * 140,
    vx: 0,
    vy: 0,
    catches: 0,
    hasJemmy: false,
    tagCooldown: 0,
    shieldTimer: 0
  };
  return {
    room: {
      ...room,
      players: [...room.players, newPlayer]
    },
    joined: true
  };
}

export function removePlayerFromRoom(room, playerId) {
  const remaining = room.players.filter((p) => p.id !== playerId);
  if (remaining.length === 0) {
    return { room: null, hostChanged: false, newHostId: null };
  }

  let hostId = room.hostId;
  let hostChanged = false;
  if (hostId === playerId) {
    const sorted = [...remaining].sort((a, b) => a.joinedAt - b.joinedAt);
    hostId = sorted[0].id;
    hostChanged = true;
  }

  const updatedPlayers = remaining.map((p) => ({
    ...p,
    isHost: p.id === hostId
  }));

  return {
    room: {
      ...room,
      hostId,
      players: updatedPlayers
    },
    hostChanged,
    newHostId: hostId
  };
}

export function transitionRoomState(room, nextStatus) {
  const allowed = {
    LOBBY: ['ACTIVE'],
    ACTIVE: ['FINISHED'],
    FINISHED: ['LOBBY']
  };
  if (!allowed[room.status]?.includes(nextStatus)) {
    return room;
  }
  if (nextStatus === 'LOBBY') {
    return {
      ...room,
      status: 'LOBBY',
      timeLeft: 35,
      winnerId: null,
      jemmyBall: {
        x: 360,
        y: 240,
        vx: 145,
        vy: 115,
        active: true,
        capturedBy: null,
        capturedByName: ''
      },
      players: room.players.map((p, idx) => {
        const angle = (Math.PI * 2 * idx) / Math.max(1, room.players.length);
        return {
          ...p,
          x: 360 + Math.cos(angle) * 170,
          y: 240 + Math.sin(angle) * 130,
          vx: 0,
          vy: 0,
          catches: 0,
          hasJemmy: false,
          tagCooldown: 0,
          shieldTimer: 0
        };
      })
    };
  }
  return { ...room, status: nextStatus };
}

let socketIoLoadPromise = null;
async function ensureSocketIoClient() {
  if (typeof window === 'undefined') return null;
  if (window.io) return window.io;
  if (socketIoLoadPromise) return socketIoLoadPromise;

  socketIoLoadPromise = new Promise((resolve) => {
    const script = document.createElement('script');
    script.src = '/socket.io/socket.io.js';
    script.async = true;
    const timer = setTimeout(() => resolve(null), 2500);
    script.onload = () => {
      clearTimeout(timer);
      resolve(window.io || null);
    };
    script.onerror = () => {
      clearTimeout(timer);
      resolve(null);
    };
    document.head.appendChild(script);
  });

  return socketIoLoadPromise;
}

/**
 * Real-Time Sync Client (Socket.io Primary + BroadcastChannel Static Fallback).
 */
export class PlaygroundSyncClient {
  constructor(callbacks = {}) {
    this.callbacks = callbacks;
    this.localId = `p_${Math.random().toString(36).slice(2, 9)}`;
    this.roomCode = '';
    this.room = null;
    this.isHost = false;
    this.transport = 'pending'; // 'socketio' | 'broadcast'
    this.socket = null;
    this.bc = null;

    this._onUnload = () => this.leave();
    if (typeof window !== 'undefined') {
      window.addEventListener('beforeunload', this._onUnload);
    }
  }

  emitRoom() {
    if (this.callbacks.onRoomUpdate && this.room) {
      this.callbacks.onRoomUpdate(this.room, this.isHost, this.localId);
    }
  }

  emitStatus(status, detail) {
    if (this.callbacks.onStatus) this.callbacks.onStatus(status, detail);
  }

  emitError(msg) {
    if (this.callbacks.onError) this.callbacks.onError(msg);
  }

  async connectSocketIo() {
    const ioFn = await ensureSocketIoClient();
    if (!ioFn) return false;

    return new Promise((resolve) => {
      const sock = ioFn({ transports: ['websocket', 'polling'] });
      const timer = setTimeout(() => {
        if (!sock.connected) {
          sock.close();
          resolve(false);
        }
      }, 2500);

      sock.on('connect', () => {
        clearTimeout(timer);
        this.socket = sock;
        this.transport = 'socketio';
        this.bindSocketEvents(sock);
        resolve(true);
      });
      sock.on('connect_error', () => {
        clearTimeout(timer);
        sock.close();
        resolve(false);
      });
    });
  }

  bindSocketEvents(sock) {
    sock.on('room_snapshot', ({ room, events }) => {
      if (!room) return;
      const wasHost = this.isHost;
      this.room = room;
      this.isHost = room.hostId === this.localId;
      if (!wasHost && this.isHost) {
        this.emitStatus('host_migrated', 'Previous host left — you are now the Host!');
      } else {
        this.emitStatus('lobby', `Socket.io Connected • Room ${room.code}`);
      }
      this.emitRoom();
      if (this.callbacks.onSnapshot) {
        this.callbacks.onSnapshot(room, events || []);
      }
    });

    sock.on('join_rejected', ({ reason }) => {
      this.emitError(reason || 'Unable to join room');
      this.leave();
    });
  }

  async hostPlayground(code, playerMeta) {
    this.leave();
    this.roomCode = normalizeRoomCode(code);
    const player = {
      id: this.localId,
      name: playerMeta.name || 'Host',
      brand: playerMeta.brand || 'Brand'
    };

    const okSocket = await this.connectSocketIo();
    if (okSocket && this.socket) {
      this.isHost = true;
      this.socket.emit('create_room', { code: this.roomCode, player });
      return;
    }

    // Fallback: BroadcastChannel for static hosting without server.js
    this.transport = 'broadcast';
    this.isHost = true;
    this.room = createRoomState(this.roomCode, player);
    this.setupBroadcast();
    this.emitStatus('lobby', `Room ${this.roomCode} ready (Local Tab Sync)`);
    this.emitRoom();
  }

  async joinPlayground(code, playerMeta) {
    this.leave();
    this.roomCode = normalizeRoomCode(code);
    const player = {
      id: this.localId,
      name: playerMeta.name || 'Founder',
      brand: playerMeta.brand || 'Brand'
    };

    const okSocket = await this.connectSocketIo();
    if (okSocket && this.socket) {
      this.isHost = false;
      this.emitStatus('connecting', `Joining ${this.roomCode} via Socket.io...`);
      this.socket.emit('join_room', { code: this.roomCode, player });
      return;
    }

    // Fallback: BroadcastChannel
    this.transport = 'broadcast';
    this.isHost = false;
    this.emitStatus('connecting', `Joining ${this.roomCode}...`);
    this.setupBroadcast();
    this.sendBroadcast({ type: 'join_request', player });

    setTimeout(() => {
      if (!this.room) {
        this.emitError(`Could not find active playground "${this.roomCode}". Check code or ask host to create room.`);
      }
    }, 4500);
  }

  setupBroadcast() {
    if (typeof BroadcastChannel === 'undefined') return;
    this.bc = new BroadcastChannel(`${PG_PREFIX}${this.roomCode}`);
    this.bc.onmessage = (ev) => {
      const msg = ev.data;
      if (!msg || msg._sender === this.localId) return;
      if (this.isHost) {
        this.handleBcHostIncoming(msg);
      } else {
        this.handleBcGuestIncoming(msg);
      }
    };
  }

  handleBcHostIncoming(msg) {
    if (!this.room || !msg) return;
    if (msg.type === 'join_request' && msg.player) {
      const res = addPlayerToRoom(this.room, msg.player);
      if (!res.joined) {
        this.sendBroadcast({ type: 'join_rejected', targetId: msg.player.id, reason: res.reason });
        return;
      }
      this.room = res.room;
      this.broadcastRoomSnapshot();
      this.emitRoom();
    } else if (msg.type === 'player_input' && msg.playerId) {
      if (this.callbacks.onGuestInput) this.callbacks.onGuestInput(msg.playerId, msg.input);
    } else if (msg.type === 'player_leave' && msg.playerId) {
      const res = removePlayerFromRoom(this.room, msg.playerId);
      if (!res.room) {
        this.room = null;
        return;
      }
      this.room = res.room;
      this.broadcastRoomSnapshot();
      this.emitRoom();
    }
  }

  handleBcGuestIncoming(msg) {
    if (!msg) return;
    if (msg.type === 'join_rejected' && msg.targetId === this.localId) {
      this.emitError(msg.reason || 'Unable to join room');
      this.leave();
      return;
    }
    if (msg.type === 'room_snapshot' && msg.room) {
      this.room = msg.room;
      if (this.room.hostId === this.localId && !this.isHost) {
        this.isHost = true;
        this.emitStatus('host_migrated', 'Previous host left — you are now the Host!');
      }
      this.emitRoom();
      if (this.callbacks.onSnapshot) this.callbacks.onSnapshot(msg.room, msg.events || []);
    } else if (msg.type === 'player_leave' && this.room && msg.playerId) {
      const res = removePlayerFromRoom(this.room, msg.playerId);
      if (res.room) {
        this.room = res.room;
        if (res.hostChanged && res.newHostId === this.localId) {
          this.isHost = true;
          this.emitStatus('host_migrated', 'Host disconnected — you took over as Host!');
        }
        this.emitRoom();
      }
    }
  }

  startMatch() {
    if (!this.isHost || !this.room || this.room.players.length < 2) return false;
    if (this.transport === 'socketio' && this.socket) {
      this.socket.emit('start_match', { code: this.roomCode });
      return true;
    }
    this.room = transitionRoomState(this.room, 'ACTIVE');
    this.broadcastRoomSnapshot([{ type: 'match_started' }]);
    this.emitRoom();
    return true;
  }

  resetToLobby() {
    if (!this.isHost || !this.room) return;
    if (this.transport === 'socketio' && this.socket) {
      this.socket.emit('play_again', { code: this.roomCode });
      return;
    }
    this.room = transitionRoomState(this.room, 'LOBBY');
    this.broadcastRoomSnapshot([{ type: 'back_to_lobby' }]);
    this.emitRoom();
  }

  sendInput(input) {
    if (this.transport === 'socketio' && this.socket) {
      this.socket.emit('player_input', { code: this.roomCode, input });
      return;
    }
    this.sendBroadcast({ type: 'player_input', playerId: this.localId, input });
  }

  broadcastRoomSnapshot(events = []) {
    if (!this.room || this.transport !== 'broadcast') return;
    this.sendBroadcast({ type: 'room_snapshot', room: this.room, events });
  }

  sendBroadcast(msg) {
    if (!this.bc) return;
    try {
      this.bc.postMessage({ ...msg, _sender: this.localId });
    } catch {
      // Ignore closed channel
    }
  }

  leave() {
    if (this.socket) {
      try {
        this.socket.emit('leave_room');
        this.socket.disconnect();
      } catch {
        // Ignore
      }
      this.socket = null;
    }
    if (this.bc) {
      if (this.roomCode) {
        this.sendBroadcast({ type: 'player_leave', playerId: this.localId });
      }
      try {
        this.bc.close();
      } catch {
        // Ignore
      }
      this.bc = null;
    }
    this.room = null;
    this.roomCode = '';
    this.isHost = false;
  }
}
