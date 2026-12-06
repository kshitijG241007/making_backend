/**
 * Shared Pure Physics & Standings Logic (Node Server + Browser Canvas)
 * --------------------------------------------------------------------
 * Zero DOM/Canvas dependencies so both server.js (Socket.io authoritative tick)
 * and playgroundEngine.js (browser rendering/fallback) share identical rules.
 */

export const ARENA_W = 720;
export const ARENA_H = 480;

export function stepBallPhysics(ball, dt, width = ARENA_W, height = ARENA_H, radius = 26) {
  if (!ball || !ball.active) return ball;
  let x = ball.x + ball.vx * dt;
  let y = ball.y + ball.vy * dt;
  let vx = ball.vx;
  let vy = ball.vy;

  if (x < radius) {
    x = radius;
    vx = Math.abs(vx);
  } else if (x > width - radius) {
    x = width - radius;
    vx = -Math.abs(vx);
  }
  if (y < radius) {
    y = radius;
    vy = Math.abs(vy);
  } else if (y > height - radius) {
    y = height - radius;
    vy = -Math.abs(vy);
  }

  return { ...ball, x, y, vx, vy };
}

export function checkJemmyCapture(players, ball, captureRadius = 42) {
  if (!ball || !ball.active || ball.capturedBy) return null;
  for (const p of players) {
    const dist = Math.hypot(p.x - ball.x, p.y - ball.y);
    if (dist <= captureRadius) {
      return p;
    }
  }
  return null;
}

export function checkPlayerTag(players) {
  const tags = [];
  for (let i = 0; i < players.length; i += 1) {
    for (let j = i + 1; j < players.length; j += 1) {
      const a = players[i];
      const b = players[j];
      const radiusA = a.hasJemmy ? 44 : 32;
      const radiusB = b.hasJemmy ? 44 : 32;
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      if (dist > Math.max(radiusA, radiusB)) continue;

      if (a.hasJemmy && !b.hasJemmy && b.tagCooldown <= 0) {
        tags.push({ taggerId: a.id, targetId: b.id });
      } else if (b.hasJemmy && !a.hasJemmy && a.tagCooldown <= 0) {
        tags.push({ taggerId: b.id, targetId: a.id });
      } else if (!a.hasJemmy && !b.hasJemmy) {
        const spdA = Math.hypot(a.vx || 0, a.vy || 0);
        const spdB = Math.hypot(b.vx || 0, b.vy || 0);
        if (spdA >= spdB && b.tagCooldown <= 0) {
          tags.push({ taggerId: a.id, targetId: b.id });
        } else if (spdB > spdA && a.tagCooldown <= 0) {
          tags.push({ taggerId: b.id, targetId: a.id });
        }
      }
    }
  }
  return tags;
}

export function computeStandings(players = []) {
  return [...players]
    .map((p) => ({
      ...p,
      score: p.catches + (p.hasJemmy ? 3 : 0)
    }))
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      if (b.hasJemmy !== a.hasJemmy) return b.hasJemmy ? 1 : -1;
      return b.catches - a.catches;
    });
}
