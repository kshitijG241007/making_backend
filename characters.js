/**
 * High-Craft Vector Character Renderer
 * ------------------------------------
 * Preserves all 7 characters from the Marketing Mayhem prototype
 * (Creator, Jammie, Content, Engagement, Followers, Campaigns, Customers)
 * upgraded with crisp editorial outlines, depth, and animations for Canvas & 9:16 IG Story export.
 */

export const TASK_DEFS = [
  {
    id: 'content',
    label: 'CONTENT',
    shortDesc: 'Hook Surge + Pulls Tasks',
    color: '#F59E0B',
    accent: '#FEF3C7',
    baseMrr: 650,
    shipToast: (brand) => `${brand}: 3 scroll-stopping UGC hooks drafted`
  },
  {
    id: 'engagement',
    label: 'ENGAGEMENT',
    shortDesc: '+Focus Shield & Combo',
    color: '#EC4899',
    accent: '#FCE7F3',
    baseMrr: 550,
    shipToast: (brand) => `${brand}: +420 replies & DM flows queued`
  },
  {
    id: 'followers',
    label: 'FOLLOWERS',
    shortDesc: 'Wider Magnet & Speed',
    color: '#3B82F6',
    accent: '#DBEAFE',
    baseMrr: 700,
    shipToast: (brand) => `${brand}: Creator seeding brief ready`
  },
  {
    id: 'campaigns',
    label: 'CAMPAIGNS',
    shortDesc: 'Clears Traps into MRR',
    color: '#F97316',
    accent: '#FFEDD5',
    baseMrr: 850,
    shipToast: (brand) => `${brand}: Meta ROAS variant cleared for launch`
  },
  {
    id: 'customers',
    label: 'CUSTOMERS',
    shortDesc: 'High-Ticket Checkout',
    color: '#16A34A',
    accent: '#DCFCE7',
    baseMrr: 1200,
    shipToast: (brand) => `${brand}: Abandoned cart recovered (+MRR)`
  }
];

function drawRoundedBox(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

function drawEyes(ctx, yOffset, mood = 'happy', scale = 1) {
  const eyeX = 6.2 * scale;
  const eyeY = yOffset;
  ctx.fillStyle = '#FFFFFF';
  ctx.strokeStyle = '#1B1310';
  ctx.lineWidth = 1.6 * scale;

  for (const dir of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(dir * eyeX, eyeY, 3.6 * scale, 4.3 * scale, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#1B1310';
    ctx.beginPath();
    const pupilY = mood === 'focused' ? eyeY + 0.3 * scale : eyeY - 0.2 * scale;
    ctx.arc(dir * eyeX + (mood === 'dash' ? 1 * scale : 0), pupilY, 1.9 * scale, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(dir * eyeX - 0.7 * scale, pupilY - 1 * scale, 0.75 * scale, 0, Math.PI * 2);
    ctx.fill();
  }
}

/**
 * Draws the Founder / Creator avatar (red-and-gold visor headset mascot, or cobalt P2/ghost variant).
 */
export function drawCreatorSprite(ctx, x, y, opts = {}) {
  const {
    scale = 1,
    label = 'FOUNDER',
    variant = 'p1', // 'p1' | 'p2' | 'ghost'
    tilt = 0,
    shielded = false,
    dashing = false,
    alpha = 1
  } = opts;

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(x, y);

  // Drop shadow
  ctx.fillStyle = 'rgba(22, 16, 14, 0.22)';
  ctx.beginPath();
  ctx.ellipse(0, 22 * scale, 18 * scale, 6 * scale, 0, 0, Math.PI * 2);
  ctx.fill();

  if (shielded) {
    ctx.strokeStyle = '#EC4899';
    ctx.lineWidth = 2.5 * scale;
    ctx.setLineDash([4 * scale, 3 * scale]);
    ctx.beginPath();
    ctx.arc(0, 0, 27 * scale, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  ctx.rotate(tilt);

  const primary = variant === 'p1' ? '#D91D32' : '#2563EB';
  const trim = variant === 'p1' ? '#F5B700' : '#38BDF8';
  const dark = '#1B1310';

  // Headset earcups
  ctx.fillStyle = trim;
  ctx.strokeStyle = dark;
  ctx.lineWidth = 2.4 * scale;
  drawRoundedBox(ctx, -21 * scale, -7 * scale, 6 * scale, 15 * scale, 3 * scale);
  ctx.fill();
  ctx.stroke();
  drawRoundedBox(ctx, 15 * scale, -7 * scale, 6 * scale, 15 * scale, 3 * scale);
  ctx.fill();
  ctx.stroke();

  // Head / Hood
  ctx.fillStyle = primary;
  drawRoundedBox(ctx, -16 * scale, -17 * scale, 32 * scale, 34 * scale, 11 * scale);
  ctx.fill();
  ctx.stroke();

  // Top visor / headband
  ctx.fillStyle = dark;
  drawRoundedBox(ctx, -13 * scale, -18 * scale, 26 * scale, 7 * scale, 4 * scale);
  ctx.fill();

  // Gold stripe on headband
  ctx.fillStyle = trim;
  drawRoundedBox(ctx, -8 * scale, -16.5 * scale, 16 * scale, 3.2 * scale, 1.5 * scale);
  ctx.fill();

  // Face plate
  ctx.fillStyle = '#FFFDF7';
  drawRoundedBox(ctx, -11.5 * scale, -8 * scale, 23 * scale, 18 * scale, 6 * scale);
  ctx.fill();
  ctx.stroke();

  drawEyes(ctx, -1.5 * scale, dashing ? 'dash' : 'focused', scale * 0.9);

  // Confident smirk / mic smile
  ctx.strokeStyle = dark;
  ctx.lineWidth = 2 * scale;
  ctx.beginPath();
  ctx.arc(0, 4.5 * scale, 4.5 * scale, 0.15 * Math.PI, 0.85 * Math.PI);
  ctx.stroke();

  ctx.restore();

  if (label) {
    drawTagPill(ctx, x, y + 29 * scale, label, variant === 'p1' ? '#1B1310' : '#1E3A8A', '#FCF7EB', scale, alpha);
  }
}

/**
 * Preloads the actual transparent Jammie mascot PNG (assets/jammie-mascot.png)
 * so both the game arena, lobby squad strip, and 9:16 Story Card render the exact icon.
 */
let jammieMascotImg = null;
const mascotReadyListeners = [];

if (typeof Image !== 'undefined') {
  jammieMascotImg = new Image();
  jammieMascotImg.onload = () => {
    while (mascotReadyListeners.length) {
      const fn = mascotReadyListeners.shift();
      try {
        fn();
      } catch {
        // Ignore callback errors
      }
    }
  };
  jammieMascotImg.src = './assets/jammie-mascot.png';
}

export function onJammieMascotReady(cb) {
  if (jammieMascotImg && jammieMascotImg.complete && jammieMascotImg.naturalWidth > 0) {
    cb();
  } else {
    mascotReadyListeners.push(cb);
  }
}

export function ensureJammieMascotLoaded() {
  if (!jammieMascotImg) return Promise.resolve(false);
  if (jammieMascotImg.complete && jammieMascotImg.naturalWidth > 0) return Promise.resolve(true);
  return new Promise((resolve) => {
    const done = () => resolve(Boolean(jammieMascotImg.naturalWidth > 0));
    jammieMascotImg.addEventListener('load', done, { once: true });
    jammieMascotImg.addEventListener('error', () => resolve(false), { once: true });
  });
}

/**
 * Helper to draw a small heart shape centered at (cx, cy) for Jammie's lid eyes.
 */
function drawHeart(ctx, cx, cy, size, fill) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.moveTo(0, size * 0.45);
  ctx.bezierCurveTo(-size * 0.9, -size * 0.15, -size * 0.55, -size * 0.85, 0, -size * 0.3);
  ctx.bezierCurveTo(size * 0.55, -size * 0.85, size * 0.9, -size * 0.15, 0, size * 0.45);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/**
 * Draws Jammie AI (the uploaded Jam Jar mascot: popped ridged lid with heart eyes,
 * strawberry jam drip, glossy jar highlight, and big toothy grin).
 */
export function drawJammieSprite(ctx, x, y, opts = {}) {
  const { scale = 1, label = 'JAMMIE AI', pulse = 0, alpha = 1, boostActive = true } = opts;

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(x, y);

  if (boostActive) {
    const auraR = (28 + Math.sin(pulse * 5) * 3) * scale;
    const grad = ctx.createRadialGradient(0, 0, 8 * scale, 0, 0, auraR);
    grad.addColorStop(0, 'rgba(245, 183, 0, 0.34)');
    grad.addColorStop(1, 'rgba(245, 183, 0, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, auraR, 0, Math.PI * 2);
    ctx.fill();
  }

  // Drop shadow
  ctx.fillStyle = 'rgba(22, 16, 14, 0.22)';
  ctx.beginPath();
  ctx.ellipse(0, 23 * scale, 18 * scale, 5.5 * scale, 0, 0, Math.PI * 2);
  ctx.fill();

  if (jammieMascotImg && jammieMascotImg.complete && jammieMascotImg.naturalWidth > 0) {
    const drawH = 50 * scale;
    const drawW = drawH * (jammieMascotImg.naturalWidth / jammieMascotImg.naturalHeight);
    const bobY = Math.sin(pulse * 5) * 1.4 * scale;
    ctx.drawImage(jammieMascotImg, -drawW / 2, -drawH / 2 - 2 * scale + bobY, drawW, drawH);
    ctx.restore();
    if (label) {
      drawTagPill(ctx, x, y + 29 * scale, label, '#D91D32', '#FCF7EB', scale, alpha);
    }
    return;
  }

  const dark = '#1B1310';
  const cream = '#F7F2E7';
  const ridge = '#B9B0A0';

  // --- Jar Body ---
  ctx.lineWidth = 2.3 * scale;
  ctx.strokeStyle = dark;

  // Jar glass rounded belly
  ctx.fillStyle = '#DF3547';
  drawRoundedBox(ctx, -16 * scale, -6 * scale, 32 * scale, 26 * scale, 9 * scale);
  ctx.fill();

  // Lighter pink wavy jam layer at top of jar
  ctx.save();
  ctx.clip();
  ctx.fillStyle = '#F597A3';
  ctx.beginPath();
  ctx.moveTo(-18 * scale, -7 * scale);
  ctx.lineTo(18 * scale, -7 * scale);
  ctx.lineTo(18 * scale, 1 * scale);
  ctx.quadraticCurveTo(8 * scale, 3.5 * scale, 0, 0.5 * scale);
  ctx.quadraticCurveTo(-8 * scale, -2.5 * scale, -18 * scale, 1 * scale);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Re-stroke jar body crisp outline
  drawRoundedBox(ctx, -16 * scale, -6 * scale, 32 * scale, 26 * scale, 9 * scale);
  ctx.stroke();

  // Left white vertical highlight + dot
  ctx.fillStyle = '#FFFDF9';
  drawRoundedBox(ctx, -12.6 * scale, 1 * scale, 2.6 * scale, 10 * scale, 1.3 * scale);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(-11.3 * scale, 13.8 * scale, 1.35 * scale, 0, Math.PI * 2);
  ctx.fill();

  // Wide toothy grin
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(-10 * scale, 5 * scale);
  ctx.quadraticCurveTo(0, 7.5 * scale, 10 * scale, 5 * scale);
  ctx.bezierCurveTo(9.5 * scale, 15.5 * scale, -9.5 * scale, 15.5 * scale, -10 * scale, 5 * scale);
  ctx.closePath();
  ctx.fillStyle = '#FFFDF9';
  ctx.fill();
  ctx.clip();

  // Tooth grid lines inside smile
  ctx.strokeStyle = '#6B5E58';
  ctx.lineWidth = 1.15 * scale;
  for (const tx of [-5.2, 0, 5.2]) {
    ctx.beginPath();
    ctx.moveTo(tx * scale, 4 * scale);
    ctx.lineTo(tx * scale, 16 * scale);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(-11 * scale, 9.6 * scale);
  ctx.quadraticCurveTo(0, 11.4 * scale, 11 * scale, 9.6 * scale);
  ctx.stroke();
  ctx.restore();

  // Grin outer outline
  ctx.strokeStyle = dark;
  ctx.lineWidth = 1.9 * scale;
  ctx.beginPath();
  ctx.moveTo(-10 * scale, 5 * scale);
  ctx.quadraticCurveTo(0, 7.5 * scale, 10 * scale, 5 * scale);
  ctx.bezierCurveTo(9.5 * scale, 15.5 * scale, -9.5 * scale, 15.5 * scale, -10 * scale, 5 * scale);
  ctx.closePath();
  ctx.stroke();

  // Cream jar rim / neck
  ctx.fillStyle = cream;
  ctx.lineWidth = 2.1 * scale;
  drawRoundedBox(ctx, -13.5 * scale, -10.5 * scale, 27 * scale, 5.6 * scale, 2.8 * scale);
  ctx.fill();
  ctx.stroke();

  // Jam drip on top-right of rim
  ctx.fillStyle = '#DF3547';
  ctx.beginPath();
  ctx.moveTo(6.5 * scale, -10.5 * scale);
  ctx.lineTo(10.5 * scale, -10.5 * scale);
  ctx.lineTo(10.5 * scale, -1.5 * scale);
  ctx.arc(8.5 * scale, -1.5 * scale, 2 * scale, 0, Math.PI, false);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#FFFDF9';
  ctx.beginPath();
  ctx.arc(8.5 * scale, -2.5 * scale, 0.8 * scale, 0, Math.PI * 2);
  ctx.fill();

  // --- Popped-open Jar Lid with Heart Eyes ---
  ctx.save();
  const lidHover = Math.sin(pulse * 5) * 1.1 * scale;
  ctx.translate(0, -19.5 * scale + lidHover);
  ctx.rotate(-0.08);

  // Lid base cylinder
  ctx.fillStyle = cream;
  ctx.strokeStyle = dark;
  ctx.lineWidth = 2.2 * scale;
  drawRoundedBox(ctx, -14.5 * scale, -6.5 * scale, 29 * scale, 12.5 * scale, 4.5 * scale);
  ctx.fill();

  // Vertical lid ridges
  ctx.strokeStyle = ridge;
  ctx.lineWidth = 1.6 * scale;
  for (const rx of [-11, -8, 8, 11]) {
    ctx.beginPath();
    ctx.moveTo(rx * scale, -5 * scale);
    ctx.lineTo(rx * scale, 5 * scale);
    ctx.stroke();
  }

  // Lid crisp outer border
  ctx.strokeStyle = dark;
  ctx.lineWidth = 2.2 * scale;
  drawRoundedBox(ctx, -14.5 * scale, -6.5 * scale, 29 * scale, 12.5 * scale, 4.5 * scale);
  ctx.stroke();

  // Two large round eyes on the lid with heart pupils!
  for (const ex of [-5.2, 5.2]) {
    ctx.fillStyle = '#FFFDF9';
    ctx.strokeStyle = dark;
    ctx.lineWidth = 2 * scale;
    ctx.beginPath();
    ctx.arc(ex * scale, 0.2 * scale, 5.1 * scale, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    drawHeart(ctx, ex * scale, 0.6 * scale, 3.1 * scale, dark);
  }

  ctx.restore();
  ctx.restore();

  if (label) {
    drawTagPill(ctx, x, y + 29 * scale, label, '#D91D32', '#FCF7EB', scale, alpha);
  }
}

/**
 * Draws any of the 5 Marketing Task Characters (CONTENT, ENGAGEMENT, FOLLOWERS, CAMPAIGNS, CUSTOMERS).
 */
export function drawTaskSprite(ctx, taskId, x, y, opts = {}) {
  const { scale = 1, showLabel = true, bob = 0, alpha = 1 } = opts;
  const dark = '#1B1310';

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(x, y + Math.sin(bob) * 2.5 * scale);

  // Shadow
  ctx.fillStyle = 'rgba(22, 16, 14, 0.16)';
  ctx.beginPath();
  ctx.ellipse(0, 20 * scale, 15 * scale, 4.5 * scale, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.lineWidth = 2.2 * scale;
  ctx.strokeStyle = dark;

  if (taskId === 'content') {
    // Amber rounded studio camera/content box
    ctx.fillStyle = '#F59E0B';
    drawRoundedBox(ctx, -15 * scale, -14 * scale, 30 * scale, 27 * scale, 8 * scale);
    ctx.fill();
    ctx.stroke();

    drawEyes(ctx, -4 * scale, 'happy', scale * 0.8);

    // Megaphone / lens prop on side
    ctx.fillStyle = '#FFFDF7';
    ctx.beginPath();
    ctx.moveTo(8 * scale, 2 * scale);
    ctx.lineTo(19 * scale, -4 * scale);
    ctx.lineTo(19 * scale, 9 * scale);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = dark;
    ctx.beginPath();
    ctx.arc(-2 * scale, 5 * scale, 3.5 * scale, 0.1 * Math.PI, 0.9 * Math.PI);
    ctx.stroke();
  } else if (taskId === 'engagement') {
    // Strawberry-pink circle with heart antenna
    ctx.strokeStyle = dark;
    ctx.beginPath();
    ctx.moveTo(0, -14 * scale);
    ctx.lineTo(0, -21 * scale);
    ctx.stroke();

    // Heart tip
    ctx.fillStyle = '#FB7185';
    ctx.beginPath();
    ctx.arc(-2.6 * scale, -23 * scale, 2.8 * scale, 0, Math.PI * 2);
    ctx.arc(2.6 * scale, -23 * scale, 2.8 * scale, 0, Math.PI * 2);
    ctx.lineTo(0, -19 * scale);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#EC4899';
    ctx.beginPath();
    ctx.arc(0, 0, 15.5 * scale, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    drawEyes(ctx, -3 * scale, 'happy', scale * 0.8);

    ctx.strokeStyle = dark;
    ctx.beginPath();
    ctx.arc(0, 4.5 * scale, 4 * scale, 0.1 * Math.PI, 0.9 * Math.PI);
    ctx.stroke();
  } else if (taskId === 'followers') {
    // Cobalt star-winged mascot
    ctx.fillStyle = '#93C5FD';
    // Side wings
    ctx.beginPath();
    ctx.moveTo(-13 * scale, -2 * scale);
    ctx.lineTo(-22 * scale, -11 * scale);
    ctx.lineTo(-15 * scale, 6 * scale);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(13 * scale, -2 * scale);
    ctx.lineTo(22 * scale, -11 * scale);
    ctx.lineTo(15 * scale, 6 * scale);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#3B82F6';
    ctx.beginPath();
    ctx.arc(0, 0, 14.5 * scale, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Gold star badge on forehead
    ctx.fillStyle = '#F5B700';
    ctx.beginPath();
    ctx.arc(0, -11.5 * scale, 3.5 * scale, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    drawEyes(ctx, -2 * scale, 'focused', scale * 0.78);
    ctx.strokeStyle = dark;
    ctx.beginPath();
    ctx.arc(0, 4.5 * scale, 3.8 * scale, 0.1 * Math.PI, 0.9 * Math.PI);
    ctx.stroke();
  } else if (taskId === 'campaigns') {
    // Amber-emerald megaphone character
    ctx.fillStyle = '#F97316';
    drawRoundedBox(ctx, -15 * scale, -14 * scale, 30 * scale, 27 * scale, 9 * scale);
    ctx.fill();
    ctx.stroke();

    // Emerald stripe
    ctx.fillStyle = '#16A34A';
    ctx.fillRect(-14 * scale, 3 * scale, 28 * scale, 7 * scale);
    ctx.strokeRect(-14 * scale, 3 * scale, 28 * scale, 7 * scale);

    drawEyes(ctx, -5 * scale, 'focused', scale * 0.78);

    // Emerald megaphone cone
    ctx.fillStyle = '#22C55E';
    ctx.beginPath();
    ctx.moveTo(4 * scale, 2 * scale);
    ctx.lineTo(20 * scale, -5 * scale);
    ctx.lineTo(20 * scale, 9 * scale);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else {
    // CUSTOMERS — emerald green smiling checkout bag/tag character
    ctx.fillStyle = '#16A34A';
    drawRoundedBox(ctx, -15 * scale, -14 * scale, 30 * scale, 28 * scale, 8 * scale);
    ctx.fill();
    ctx.stroke();

    drawEyes(ctx, -4 * scale, 'happy', scale * 0.8);

    // Cream checkout tag with $
    ctx.fillStyle = '#FEF3C7';
    drawRoundedBox(ctx, 7 * scale, -2 * scale, 12 * scale, 14 * scale, 3 * scale);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#15803D';
    ctx.font = `800 ${Math.round(9.5 * scale)}px "Space Grotesk", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('$', 13 * scale, 5.5 * scale);

    ctx.strokeStyle = dark;
    ctx.beginPath();
    ctx.arc(-2 * scale, 5 * scale, 4 * scale, 0.1 * Math.PI, 0.9 * Math.PI);
    ctx.stroke();
  }

  ctx.restore();

  if (showLabel) {
    const def = TASK_DEFS.find((d) => d.id === taskId);
    const labelText = def ? def.label : taskId.toUpperCase();
    drawTagPill(ctx, x, y + 27 * scale, labelText, '#FFFDF7', '#1B1310', scale * 0.92, alpha, true);
  }
}

/**
 * Draws a Doomscroll Trap ("Burnout", "Blank Page", "Copycat", "Cart Leak").
 */
export function drawTrapSprite(ctx, trap, scale = 1) {
  const { x, y, kind, label } = trap;
  ctx.save();
  ctx.translate(x, y);

  ctx.fillStyle = 'rgba(217, 29, 50, 0.14)';
  ctx.beginPath();
  ctx.arc(0, 0, 22 * scale, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#1E1411';
  ctx.strokeStyle = '#D91D32';
  ctx.lineWidth = 2.4 * scale;
  drawRoundedBox(ctx, -18 * scale, -14 * scale, 36 * scale, 28 * scale, 7 * scale);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#FCA5A5';
  ctx.font = `800 ${Math.round(13 * scale)}px "Space Grotesk", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const icon = kind === 'burnout' ? '!' : kind === 'copycat' ? '×' : '⚠';
  ctx.fillText(icon, 0, 0);
  ctx.restore();

  drawTagPill(ctx, x, y + 22 * scale, label, '#D91D32', '#FFFDF7', scale * 0.85, 1);
}

function drawTagPill(ctx, x, y, text, bg, fg, scale = 1, alpha = 1, bordered = false) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.font = `800 ${Math.max(9, Math.round(10 * scale))}px "Space Grotesk", "Plus Jakarta Sans", sans-serif`;
  const padX = 7 * scale;
  const w = ctx.measureText(text).width + padX * 2;
  const h = 16 * scale;
  ctx.fillStyle = bg;
  drawRoundedBox(ctx, x - w / 2, y - h / 2, w, h, 5 * scale);
  ctx.fill();
  if (bordered) {
    ctx.strokeStyle = '#1B1310';
    ctx.lineWidth = 1.6 * scale;
    ctx.stroke();
  }
  ctx.fillStyle = fg;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y + 0.5 * scale);
  ctx.restore();
}
