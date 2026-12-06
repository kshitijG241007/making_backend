/**
 * Deterministic Seeded PRNG, Ghost Replay Compression & Viral Multi-Hop Duel Codec
 * --------------------------------------------------------------------------------
 * Enables stateless multiplayer Ghost Duels (?duel=...) where any friend opening
 * a shared link races the challenger's exact recorded run on the identical feed seed,
 * building a multi-founder Squad Leaderboard across hops (#1 -> #2 -> #3...).
 */

const ARCHETYPES = [
  { minMrr: 22000, title: 'Category Kingmaker', badge: '👑', rarity: 'Top 2% Elite' },
  { minMrr: 16000, title: 'ROAS Alchemist', badge: '⚡', rarity: 'Top 5% Rare' },
  { minMrr: 11500, title: 'Growth Maverick', badge: '🔥', rarity: 'Top 11% Rare' },
  { minMrr: 7500, title: 'Zero-Budget Hustler', badge: '🎯', rarity: 'Top 18% Operator' },
  { minMrr: 0, title: 'Midnight Brand Builder', badge: '🍓', rarity: 'Founder Mode' }
];

/**
 * Deterministic mulberry32 PRNG so two duelists get the exact same feed spawns.
 */
export function createSeededRng(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hashBrandSeed(str = '') {
  let h = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h) % 999983 + 1000;
}

export function classifyFounderResult(mrr) {
  return ARCHETYPES.find((a) => mrr >= a.minMrr) || ARCHETYPES[ARCHETYPES.length - 1];
}

export function formatMrr(amount) {
  const n = Math.max(0, Math.round(amount));
  return `$${n.toLocaleString('en-US')}`;
}

/**
 * Generates personalized "Ready to Ship" morning drops for the player's actual brand.
 */
export function buildBrandReadyDrops(brandName = 'Your Brand', stats = {}) {
  const brand = (brandName || 'Your Brand').trim().slice(0, 32) || 'Your Brand';
  const topTask = stats.topTask || 'customers';
  return [
    {
      id: 'hook',
      channel: 'META + REELS HOOK',
      title: `3-Sec Scroll-Stopper for ${brand}`,
      copy: `"Stop scrolling if your ${brand} feed still runs on midnight guesswork — here is what shipped while you slept."`,
      impact: '+2.4× Hook Retention'
    },
    {
      id: 'recovery',
      channel: 'CART + DM RECOVERY',
      title: `${brand} Plain-Text Founder Follow-Up`,
      copy: `"Hey — noticed you checked out ${brand} earlier. Reply with your question and I'll personally match your bundle."`,
      impact: '+18% Recovered Carts'
    },
    {
      id: 'campaign',
      channel: 'MORNING JAM BRIEF',
      title: `Automated ${topTask.toUpperCase()} Drop`,
      copy: `Jammie scanned competitor ad fatigue around ${brand} and queued 2 fresh comparison angles ready for your approval.`,
      impact: 'Ready to Ship ✓'
    }
  ];
}

/**
 * UTF-8 safe URL-safe Base64 encode/decode.
 */
export function toBase64Url(str) {
  if (typeof TextEncoder !== 'undefined') {
    const bytes = new TextEncoder().encode(str);
    let bin = '';
    for (let i = 0; i < bytes.length; i += 1) {
      bin += String.fromCharCode(bytes[i]);
    }
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  return Buffer.from(str, 'utf8')
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

export function fromBase64Url(token) {
  const pad = token.length % 4 === 0 ? '' : '='.repeat(4 - (token.length % 4));
  const base64 = token.replace(/-/g, '+').replace(/_/g, '/') + pad;
  if (typeof TextDecoder !== 'undefined') {
    const bin = atob(base64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i += 1) {
      bytes[i] = bin.charCodeAt(i);
    }
    return new TextDecoder().decode(bytes);
  }
  return Buffer.from(base64, 'base64').toString('utf8');
}

/**
 * Compresses ghost keyframes [{ t, x, y, mrr }] into compact integer tuples
 * with normalized coordinates (0..1000) so URLs stay compact for WhatsApp / IG Story stickers.
 */
export function compressGhostFrames(frames = [], maxFrames = 60) {
  if (!Array.isArray(frames) || frames.length === 0) return [];
  const step = Math.max(1, Math.floor(frames.length / maxFrames));
  const out = [];
  for (let i = 0; i < frames.length; i += step) {
    const f = frames[i];
    out.push([
      Math.round((f.t || 0) * 10),
      Math.max(0, Math.min(1000, Math.round((f.nx || 0.5) * 1000))),
      Math.max(0, Math.min(1000, Math.round((f.ny || 0.5) * 1000))),
      Math.max(0, Math.round(f.mrr || 0))
    ]);
    if (out.length >= maxFrames) break;
  }
  const last = frames[frames.length - 1];
  if (last && out.length < maxFrames + 1) {
    const lastT = Math.round((last.t || 0) * 10);
    if (out.length === 0 || out[out.length - 1][0] !== lastT) {
      out.push([
        lastT,
        Math.max(0, Math.min(1000, Math.round((last.nx || 0.5) * 1000))),
        Math.max(0, Math.min(1000, Math.round((last.ny || 0.5) * 1000))),
        Math.max(0, Math.round(last.mrr || 0))
      ]);
    }
  }
  return out;
}

/**
 * Samples interpolated ghost position & MRR at elapsed time t (seconds).
 */
export function sampleGhostAtTime(compressedFrames, tSec) {
  if (!Array.isArray(compressedFrames) || compressedFrames.length === 0) {
    return { nx: 0.5, ny: 0.5, mrr: 0 };
  }
  const targetT = tSec * 10;
  if (targetT <= compressedFrames[0][0]) {
    return {
      nx: compressedFrames[0][1] / 1000,
      ny: compressedFrames[0][2] / 1000,
      mrr: compressedFrames[0][3]
    };
  }
  for (let i = 1; i < compressedFrames.length; i += 1) {
    const prev = compressedFrames[i - 1];
    const curr = compressedFrames[i];
    if (targetT <= curr[0]) {
      const span = Math.max(1, curr[0] - prev[0]);
      const ratio = (targetT - prev[0]) / span;
      return {
        nx: (prev[1] + (curr[1] - prev[1]) * ratio) / 1000,
        ny: (prev[2] + (curr[2] - prev[2]) * ratio) / 1000,
        mrr: Math.round(prev[3] + (curr[3] - prev[3]) * ratio)
      };
    }
  }
  const tail = compressedFrames[compressedFrames.length - 1];
  return { nx: tail[1] / 1000, ny: tail[2] / 1000, mrr: tail[3] };
}

/**
 * Encodes a complete Viral Multiplayer Ghost Duel payload into a compact URL token.
 * Keeps up to top 5 founders in the thread leaderboard (`lb`) across hops!
 */
export function encodeDuelPayload(data) {
  const cleanLeaderboard = Array.isArray(data.leaderboard)
    ? data.leaderboard
        .slice(0, 6)
        .map((row) => ({
          f: String(row.founder || 'Founder').slice(0, 18),
          b: String(row.brand || 'Brand').slice(0, 22),
          m: Math.max(0, Math.round(row.mrr || 0))
        }))
        .sort((a, b) => b.m - a.m)
        .slice(0, 5)
    : [];

  const payload = {
    v: 1,
    s: Number(data.seed) || 424242,
    f: String(data.founder || 'Founder').slice(0, 20),
    b: String(data.brand || 'Brand').slice(0, 24),
    m: Math.max(0, Math.round(data.mrr || 0)),
    sm: Math.max(0, Math.round(data.soloMrr || 0)),
    jm: Math.max(0, Math.round(data.jammieMrr || 0)),
    tc: Math.max(0, Math.round(data.tasksCaught || 0)),
    hop: Math.max(1, Math.round(data.hop || 1)),
    gf: compressGhostFrames(data.ghostFrames || [], 55),
    lb: cleanLeaderboard
  };
  return toBase64Url(JSON.stringify(payload));
}

export function decodeDuelPayload(token) {
  if (!token || typeof token !== 'string') return null;
  try {
    const parsed = JSON.parse(fromBase64Url(token));
    if (!parsed || parsed.v !== 1 || typeof parsed.m !== 'number') return null;
    const leaderboard = Array.isArray(parsed.lb)
      ? parsed.lb.map((r) => ({
          founder: String(r.f || 'Founder'),
          brand: String(r.b || 'Brand'),
          mrr: Number(r.m) || 0
        }))
      : [];
    return {
      seed: Number(parsed.s) || 424242,
      founder: String(parsed.f || 'Founder'),
      brand: String(parsed.b || 'Brand'),
      mrr: Number(parsed.m) || 0,
      soloMrr: Number(parsed.sm) || 0,
      jammieMrr: Number(parsed.jm) || 0,
      tasksCaught: Number(parsed.tc) || 0,
      hop: Number(parsed.hop) || 1,
      ghostFrames: Array.isArray(parsed.gf) ? parsed.gf : [],
      leaderboard
    };
  } catch {
    return null;
  }
}
