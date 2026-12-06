/**
 * Authoritative Socket.io Multiplayer Room Registry
 * -------------------------------------------------
 * Manages 4-letter playground rooms, up to 4 human racers per heat,
 * host reassignment on disconnect, and empty room cleanup.
 */

export function sanitizeRoomCode(raw) {
  return String(raw || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 6);
}

export function generateRoomCode(existingRooms = new Map(), rng = Math.random) {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  for (let tries = 0; tries < 25; tries += 1) {
    let code = '';
    for (let i = 0; i < 4; i += 1) {
      code += chars[Math.floor(rng() * chars.length)];
    }
    if (!existingRooms.has(code)) return code;
  }
  return `J${Date.now().toString(36).toUpperCase().slice(-3)}`;
}

export class MultiplayerRoomManager {
  constructor() {
    this.rooms = new Map(); // code -> { code, status, hostId, players: Map<playerId, playerObj> }
  }

  createRoom(player, requestedCode = '') {
    let code = sanitizeRoomCode(requestedCode);
    if (code.length < 3 || this.rooms.has(code)) {
      code = generateRoomCode(this.rooms);
    }

    const hostEntry = {
      id: String(player.id),
      name: String(player.name || 'CREATOR').toUpperCase().slice(0, 24),
      score: 0,
      catches: 0,
      boostRemaining: 0,
      isHost: true,
      joinedAt: Date.now()
    };

    const room = {
      code,
      status: 'LOBBY',
      hostId: hostEntry.id,
      players: new Map([[hostEntry.id, hostEntry]])
    };
    this.rooms.set(code, room);
    return this.serializeRoom(room);
  }

  joinRoom(rawCode, player) {
    const code = sanitizeRoomCode(rawCode);
    const room = this.rooms.get(code);
    if (!room) {
      return { ok: false, error: `Playground "${code || '?'}" not found.` };
    }
    if (room.status === 'FINISHED') {
      return { ok: false, error: `Playground "${code}" has already finished.` };
    }
    if (room.status === 'ACTIVE' && !room.players.has(player.id)) {
      return { ok: false, error: `Match in "${code}" already started.` };
    }
    if (room.players.size >= 4 && !room.players.has(player.id)) {
      return { ok: false, error: `Playground "${code}" is full (4/4 humans).` };
    }

    const existing = room.players.get(player.id);
    if (!existing) {
      room.players.set(String(player.id), {
        id: String(player.id),
        name: String(player.name || 'RIVAL').toUpperCase().slice(0, 24),
        score: 0,
        catches: 0,
        boostRemaining: 0,
        isHost: false,
        joinedAt: Date.now()
      });
    } else if (player.name) {
      existing.name = String(player.name).toUpperCase().slice(0, 24);
    }

    return { ok: true, room: this.serializeRoom(room) };
  }

  renamePlayer(rawCode, playerId, newName) {
    const code = sanitizeRoomCode(rawCode);
    const room = this.rooms.get(code);
    if (!room) return null;
    const p = room.players.get(playerId);
    if (!p) return null;
    p.name = String(newName || 'CREATOR').toUpperCase().slice(0, 24);
    return this.serializeRoom(room);
  }

  startRoom(rawCode, requesterId) {
    const code = sanitizeRoomCode(rawCode);
    const room = this.rooms.get(code);
    if (!room) return { ok: false, error: 'Room not found' };
    if (room.hostId !== requesterId) return { ok: false, error: 'Only host can start' };
    room.status = 'ACTIVE';
    return { ok: true, room: this.serializeRoom(room) };
  }

  resetRoomToLobby(rawCode, requesterId) {
    const code = sanitizeRoomCode(rawCode);
    const room = this.rooms.get(code);
    if (!room) return null;
    if (requesterId && room.hostId !== requesterId) return null;
    room.status = 'LOBBY';
    return this.serializeRoom(room);
  }

  leaveRoom(rawCode, playerId) {
    const code = sanitizeRoomCode(rawCode);
    const room = this.rooms.get(code);
    if (!room) return { room: null, hostChanged: false };

    room.players.delete(playerId);
    if (room.players.size === 0) {
      this.rooms.delete(code);
      return { room: null, hostChanged: false };
    }

    let hostChanged = false;
    if (room.hostId === playerId) {
      const sorted = Array.from(room.players.values()).sort((a, b) => a.joinedAt - b.joinedAt);
      const nextHost = sorted[0];
      room.hostId = nextHost.id;
      for (const p of room.players.values()) {
        p.isHost = p.id === nextHost.id;
      }
      hostChanged = true;
    }

    return {
      room: this.serializeRoom(room),
      hostChanged,
      newHostId: room.hostId
    };
  }

  serializeRoom(room) {
    return {
      code: room.code,
      status: room.status,
      hostId: room.hostId,
      players: Array.from(room.players.values())
    };
  }
}
