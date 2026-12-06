import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createSeededRng,
  hashBrandSeed,
  classifyFounderResult,
  formatMrr,
  buildBrandReadyDrops,
  compressGhostFrames,
  sampleGhostAtTime,
  encodeDuelPayload,
  decodeDuelPayload
} from '../viralCodec.js';
import { TASK_DEFS } from '../characters.js';
import { JAMMIE_CONFIG, getJammieWaitlistUrl, getShareableGameUrl } from '../config.js';
import {
  generatePlaygroundCode,
  normalizeRoomCode,
  createRoomState,
  addPlayerToRoom,
  removePlayerFromRoom,
  transitionRoomState,
  canJoinRoom
} from '../features/multiplayer/roomSync.js';
import {
  stepBallPhysics,
  checkJemmyCapture,
  checkPlayerTag,
  computeStandings
} from '../features/multiplayer/gameLogic.js';

test('TASK_DEFS includes all 5 marketing squad task characters', () => {
  const ids = TASK_DEFS.map((t) => t.id);
  assert.deepEqual(ids, ['content', 'engagement', 'followers', 'campaigns', 'customers']);
  for (const t of TASK_DEFS) {
    assert.ok(t.shipToast('ChaiCraft').includes('ChaiCraft'));
  }
});

test('createSeededRng generates identical sequences for identical seeds', () => {
  const rngA = createSeededRng(123456);
  const rngB = createSeededRng(123456);
  const seqA = Array.from({ length: 10 }, () => rngA());
  const seqB = Array.from({ length: 10 }, () => rngB());
  assert.deepEqual(seqA, seqB);
  assert.notEqual(hashBrandSeed('ChaiCraft'), hashBrandSeed('GlowLab'));
});

test('Ghost frame compression & interpolation reconstructs smooth rival playback', () => {
  const raw = [
    { t: 0, nx: 0.2, ny: 0.4, mrr: 0 },
    { t: 1.0, nx: 0.6, ny: 0.8, mrr: 2400 },
    { t: 2.0, nx: 0.8, ny: 0.5, mrr: 5100 }
  ];
  const compressed = compressGhostFrames(raw, 20);
  const mid = sampleGhostAtTime(compressed, 0.5);
  assert.ok(Math.abs(mid.nx - 0.4) < 0.01);
  assert.ok(Math.abs(mid.ny - 0.6) < 0.01);
  assert.equal(mid.mrr, 1200);
});

test('encodeDuelPayload & decodeDuelPayload roundtrip multiplayer leaderboard & ghost frames', () => {
  const token = encodeDuelPayload({
    seed: 98765,
    founder: 'Dhruv 🚀',
    brand: 'ChaiCraft',
    mrr: 18450,
    soloMrr: 4200,
    jammieMrr: 14250,
    tasksCaught: 19,
    hop: 3,
    ghostFrames: [
      { t: 0, nx: 0.5, ny: 0.5, mrr: 0 },
      { t: 15, nx: 0.7, ny: 0.3, mrr: 18450 }
    ],
    leaderboard: [
      { founder: 'Aarav', brand: 'GlowLab', mrr: 14100 },
      { founder: 'Dhruv 🚀', brand: 'ChaiCraft', mrr: 18450 }
    ]
  });

  const decoded = decodeDuelPayload(token);
  assert.ok(decoded);
  assert.equal(decoded.seed, 98765);
  assert.equal(decoded.brand, 'ChaiCraft');
  assert.equal(decoded.mrr, 18450);
  assert.equal(decoded.hop, 3);
  assert.equal(decoded.leaderboard[0].brand, 'ChaiCraft');
  assert.equal(decodeDuelPayload('invalid!!'), null);
});

test('classifyFounderResult, formatMrr & buildBrandReadyDrops personalize brand copy', () => {
  assert.equal(formatMrr(18450), '$18,450');
  assert.equal(classifyFounderResult(23000).title, 'Category Kingmaker');
  const drops = buildBrandReadyDrops('GlowLab', { topTask: 'campaigns' });
  assert.equal(drops.length, 3);
  assert.ok(drops[0].copy.includes('GlowLab'));
  assert.ok(JAMMIE_CONFIG.tagline.toLowerCase().includes('doomscrolling'));
  assert.equal(JAMMIE_CONFIG.whatsappShareTarget, 5);
  assert.ok(getShareableGameUrl().startsWith('https://'));
  assert.equal(getJammieWaitlistUrl(2, 'GlowLab'), '#jammie-waitlist');
});

test('Jemmy Playground room lifecycle, host migration, and FINISHED join guard work cleanly', () => {
  const code = generatePlaygroundCode(() => 0.1);
  assert.ok(code.startsWith('JEM-'));
  assert.equal(normalizeRoomCode('492'), 'JEM-492');

  let room = createRoomState(code, { id: 'p1', name: 'Dhruv', brand: 'ChaiCraft' });
  assert.equal(room.status, 'LOBBY');
  assert.equal(room.players.length, 1);

  const joinRes = addPlayerToRoom(room, { id: 'p2', name: 'Aarav', brand: 'GlowLab' });
  assert.equal(joinRes.joined, true);
  room = joinRes.room;
  assert.equal(room.players.length, 2);

  // Host leaves -> p2 becomes new Host automatically
  const leaveRes = removePlayerFromRoom(room, 'p1');
  assert.equal(leaveRes.hostChanged, true);
  assert.equal(leaveRes.newHostId, 'p2');
  assert.equal(leaveRes.room.players[0].isHost, true);

  // Empty room cleanup when last player leaves
  const emptyRes = removePlayerFromRoom(leaveRes.room, 'p2');
  assert.equal(emptyRes.room, null);

  // Block joins once match is FINISHED
  const active = transitionRoomState(room, 'ACTIVE');
  const finished = transitionRoomState(active, 'FINISHED');
  assert.equal(finished.status, 'FINISHED');
  assert.equal(canJoinRoom(finished).ok, false);
});

test('Jemmy Lifeline ball physics, capture advantage, player tagging & podium standings', () => {
  const bounced = stepBallPhysics({ x: 710, y: 240, vx: 200, vy: 0, active: true }, 0.1, 720, 480, 24);
  assert.ok(bounced.vx < 0);

  const players = [
    { id: 'p1', name: 'Dhruv', x: 360, y: 240, vx: 200, vy: 0, catches: 1, hasJemmy: false, tagCooldown: 0 },
    { id: 'p2', name: 'Aarav', x: 370, y: 242, vx: 0, vy: 0, catches: 2, hasJemmy: false, tagCooldown: 0 }
  ];
  const catcher = checkJemmyCapture(players, { x: 362, y: 241, active: true, capturedBy: null }, 40);
  assert.equal(catcher.id, 'p1');

  const tags = checkPlayerTag(players);
  assert.equal(tags.length, 1);
  assert.equal(tags[0].taggerId, 'p1');

  players[0].hasJemmy = true;
  const standings = computeStandings(players);
  assert.equal(standings[0].id, 'p1');
  assert.equal(standings[0].score, 4); // 1 catch + 3 Jemmy advantage
});
