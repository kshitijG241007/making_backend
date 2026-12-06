/**
 * Zero-Backend 2-Player Real-Time Room Manager
 * ---------------------------------------------
 * Supports cross-device WebRTC P2P rooms (via PeerJS cloud signaling when online)
 * PLUS instant BroadcastChannel sync across browser tabs on the same device.
 * Gracefully falls back with clear feedback if offline or blocked.
 */

const PEER_PREFIX = 'jammie-dsp-room-';

let peerJsPromise = null;
function loadPeerJs() {
  if (typeof window === 'undefined') return Promise.reject(new Error('No window'));
  if (window.Peer) return Promise.resolve(window.Peer);
  if (peerJsPromise) return peerJsPromise;

  peerJsPromise = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://unpkg.com/peerjs@1.5.4/dist/peerjs.min.js';
    script.async = true;
    const timer = setTimeout(() => reject(new Error('PeerJS load timeout')), 5000);
    script.onload = () => {
      clearTimeout(timer);
      if (window.Peer) resolve(window.Peer);
      else reject(new Error('PeerJS unavailable'));
    };
    script.onerror = () => {
      clearTimeout(timer);
      reject(new Error('Network blocked PeerJS CDN'));
    };
    document.head.appendChild(script);
  });
  return peerJsPromise;
}

export function generateRoomCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 4; i += 1) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

export class RoomConnection {
  constructor(callbacks = {}) {
    this.callbacks = callbacks;
    this.roomCode = '';
    this.isHost = false;
    this.peer = null;
    this.conn = null;
    this.bc = null;
    this.connected = false;
    this.transport = 'none'; // 'webrtc' | 'broadcast'
    this.localId = Math.random().toString(36).slice(2, 9);
  }

  emitStatus(status, detail = '') {
    if (this.callbacks.onStatus) this.callbacks.onStatus(status, detail);
  }

  emitMessage(msg) {
    if (this.callbacks.onMessage) this.callbacks.onMessage(msg);
  }

  async hostRoom(code, meta = {}) {
    this.close();
    this.roomCode = code.toUpperCase();
    this.isHost = true;
    this.emitStatus('connecting', `Opening room ${this.roomCode}...`);

    this.setupBroadcast(meta);

    try {
      const Peer = await loadPeerJs();
      this.peer = new Peer(`${PEER_PREFIX}${this.roomCode}`);
      this.peer.on('open', () => {
        this.emitStatus('waiting', `Room ${this.roomCode} live — share code with a founder`);
      });
      this.peer.on('connection', (conn) => {
        this.conn = conn;
        this.transport = 'webrtc';
        this.bindPeerConn(conn, meta);
      });
      this.peer.on('error', () => {
        // BroadcastChannel still works across local tabs
        this.emitStatus('waiting', `Room ${this.roomCode} ready (local tab sync active)`);
      });
    } catch {
      this.emitStatus('waiting', `Room ${this.roomCode} ready (local tab sync active)`);
    }
  }

  async joinRoom(code, meta = {}) {
    this.close();
    this.roomCode = code.toUpperCase().trim();
    this.isHost = false;
    this.emitStatus('connecting', `Joining room ${this.roomCode}...`);

    this.setupBroadcast(meta);
    this.sendBroadcast({ type: 'hello', from: this.localId, meta });

    try {
      const Peer = await loadPeerJs();
      this.peer = new Peer();
      this.peer.on('open', () => {
        const conn = this.peer.connect(`${PEER_PREFIX}${this.roomCode}`, { reliable: false });
        this.conn = conn;
        this.bindPeerConn(conn, meta);
      });
      this.peer.on('error', () => {
        if (!this.connected) {
          this.emitStatus('waiting', `Searching local tabs for ${this.roomCode}...`);
        }
      });
    } catch {
      this.emitStatus('waiting', `Searching local tabs for ${this.roomCode}...`);
    }
  }

  setupBroadcast(meta) {
    if (typeof BroadcastChannel === 'undefined') return;
    this.bc = new BroadcastChannel(`${PEER_PREFIX}${this.roomCode}`);
    this.bc.onmessage = (ev) => {
      const msg = ev.data;
      if (!msg || msg.from === this.localId) return;
      if (msg.type === 'hello') {
        this.connected = true;
        if (this.transport === 'none') this.transport = 'broadcast';
        this.sendBroadcast({ type: 'welcome', from: this.localId, meta });
        this.emitStatus('connected', `Opponent connected via tab sync`);
        this.emitMessage({ type: 'peer_meta', meta: msg.meta });
        return;
      }
      if (msg.type === 'welcome') {
        this.connected = true;
        if (this.transport === 'none') this.transport = 'broadcast';
        this.emitStatus('connected', `Connected to room ${this.roomCode}`);
        this.emitMessage({ type: 'peer_meta', meta: msg.meta });
        return;
      }
      this.emitMessage(msg);
    };
  }

  bindPeerConn(conn, meta) {
    conn.on('open', () => {
      this.connected = true;
      this.transport = 'webrtc';
      this.emitStatus('connected', `Live P2P link established`);
      conn.send({ type: 'peer_meta', meta });
    });
    conn.on('data', (data) => {
      this.emitMessage(data);
    });
    conn.on('close', () => {
      this.connected = false;
      this.emitStatus('disconnected', 'Opponent left the room');
    });
  }

  send(payload) {
    const msg = { ...payload, from: this.localId };
    if (this.conn && this.conn.open) {
      try {
        this.conn.send(msg);
      } catch {
        // Ignore transient data channel drops
      }
    }
    this.sendBroadcast(msg);
  }

  sendBroadcast(msg) {
    if (this.bc) {
      try {
        this.bc.postMessage(msg);
      } catch {
        // Ignore closed channel
      }
    }
  }

  close() {
    this.connected = false;
    this.transport = 'none';
    if (this.conn) {
      try {
        this.conn.close();
      } catch {
        // Ignore
      }
      this.conn = null;
    }
    if (this.peer) {
      try {
        this.peer.destroy();
      } catch {
        // Ignore
      }
      this.peer = null;
    }
    if (this.bc) {
      try {
        this.bc.close();
      } catch {
        // Ignore
      }
      this.bc = null;
    }
  }
}
