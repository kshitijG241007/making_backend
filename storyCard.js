/**
 * 9:16 (1080x1920) Instagram Story Card Generator & Share Helper
 * ----------------------------------------------------------------
 * Renders a studio-grade IG Story card featuring the player's Brand, MRR yield,
 * multiplayer duel verdict, all 7 vector characters, and the Jammie tagline,
 * leaving clean room at the bottom for an Instagram Story Link Sticker.
 */

import {
  TASK_DEFS,
  drawCreatorSprite,
  drawJammieSprite,
  drawTaskSprite,
  ensureJammieMascotLoaded
} from './characters.js';
import { formatMrr, classifyFounderResult } from './viralCodec.js';
import { JAMMIE_CONFIG, getShareableGameUrl } from './config.js';

function roundRect(ctx, x, y, width, height, radius, fill, stroke) {
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + width - radius, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + radius);
  ctx.lineTo(x + width, y + height - radius);
  ctx.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
  ctx.lineTo(x + radius, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
  if (fill) ctx.fill();
  if (stroke) ctx.stroke();
}

function drawWrappedText(ctx, text, x, y, maxWidth, lineHeight, maxLines = 4) {
  const words = String(text).split(/\s+/);
  let line = '';
  let drawn = 0;
  let curY = y;
  for (let i = 0; i < words.length; i += 1) {
    const test = line ? `${line} ${words[i]}` : words[i];
    if (ctx.measureText(test).width > maxWidth && line) {
      ctx.fillText(line, x, curY);
      drawn += 1;
      if (drawn >= maxLines) return curY + lineHeight;
      line = words[i];
      curY += lineHeight;
    } else {
      line = test;
    }
  }
  if (line) {
    ctx.fillText(line, x, curY);
    curY += lineHeight;
  }
  return curY;
}

/**
 * Renders a 1080x1920 PNG data URL optimized for Instagram Stories.
 */
export async function generateIgStoryPng(result, logoImg = null) {
  await ensureJammieMascotLoaded();
  const w = 1080;
  const h = 1920;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  // Cream editorial backdrop
  ctx.fillStyle = '#FCF7EB';
  ctx.fillRect(0, 0, w, h);

  // Subtle architectural grid
  ctx.strokeStyle = 'rgba(27, 19, 16, 0.05)';
  ctx.lineWidth = 2;
  for (let gx = 0; gx < w; gx += 72) {
    ctx.beginPath();
    ctx.moveTo(gx, 0);
    ctx.lineTo(gx, h);
    ctx.stroke();
  }
  for (let gy = 0; gy < h; gy += 72) {
    ctx.beginPath();
    ctx.moveTo(0, gy);
    ctx.lineTo(w, gy);
    ctx.stroke();
  }

  // Top espresso ticker bar
  ctx.fillStyle = '#1B1310';
  ctx.fillRect(0, 0, w, 108);
  ctx.fillStyle = '#FCF7EB';
  ctx.font = '700 28px "Space Grotesk", system-ui, sans-serif';
  ctx.fillText('DOOMSCROLL → PROFIT', 60, 66);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#F5B700';
  ctx.fillText(`30S BRAND SPRINT • HOP #${result.hop || 1}`, w - 60, 66);
  ctx.textAlign = 'left';

  // Jammie Logo + Archetype Pill
  if (logoImg && logoImg.complete && logoImg.naturalWidth > 0) {
    const lh = 94;
    const lw = (logoImg.naturalWidth / logoImg.naturalHeight) * lh;
    ctx.drawImage(logoImg, 60, 152, lw, lh);
  } else {
    ctx.fillStyle = '#D91D32';
    ctx.font = '800 58px "Fraunces", Georgia, serif';
    ctx.fillText('jammie.ai', 60, 218);
  }

  const archetype = classifyFounderResult(result.mrr);
  ctx.fillStyle = '#F5B700';
  ctx.strokeStyle = '#1B1310';
  ctx.lineWidth = 4;
  roundRect(ctx, w - 420, 166, 360, 68, 34, true, true);
  ctx.fillStyle = '#1B1310';
  ctx.font = '800 27px "Space Grotesk", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`${archetype.badge} ${archetype.rarity.toUpperCase()}`, w - 240, 209);
  ctx.textAlign = 'left';

  // Brand + Founder heading
  ctx.fillStyle = '#5E4E46';
  ctx.font = '700 28px "Space Grotesk", system-ui, sans-serif';
  ctx.fillText(`FOUNDER REPORT • ${(result.founder || 'FOUNDER').toUpperCase()}`, 60, 316);

  ctx.fillStyle = '#1B1310';
  ctx.font = '800 72px "Fraunces", Georgia, serif';
  drawWrappedText(ctx, result.brand || 'Your Brand', 60, 396, w - 120, 82, 2);

  // Main Strawberry Crimson Profit Card
  ctx.fillStyle = '#D91D32';
  ctx.strokeStyle = '#1B1310';
  ctx.lineWidth = 5;
  roundRect(ctx, 60, 480, w - 120, 340, 34, true, true);

  ctx.fillStyle = '#FFE4E6';
  ctx.font = '700 28px "Space Grotesk", system-ui, sans-serif';
  ctx.fillText('30-SEC DOOMSCROLL YIELD', 108, 542);

  ctx.fillStyle = '#FCF7EB';
  ctx.font = '800 116px "Space Grotesk", system-ui, sans-serif';
  ctx.fillText(formatMrr(result.mrr), 108, 668);

  ctx.fillStyle = '#F5B700';
  ctx.font = '800 34px "Space Grotesk", system-ui, sans-serif';
  ctx.fillText(`${archetype.title}  •  ${result.tasksCaught} Tasks Shipped`, 108, 728);

  ctx.fillStyle = '#FFFDF7';
  ctx.font = '600 26px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(
    `Solo Hustle: ${formatMrr(result.soloMrr)}   →   With Jammie AI: +${formatMrr(result.jammieMrr)}`,
    108,
    782
  );

  // Multiplayer Duel Banner (or Solo High-Score Callout)
  ctx.fillStyle = '#FFFFFF';
  ctx.strokeStyle = '#1B1310';
  ctx.lineWidth = 4;
  roundRect(ctx, 60, 856, w - 120, 176, 28, true, true);

  const hasRival = result.rival && result.rival.mrr > 0;
  const hasP2 = result.mode === 'local2p' || result.mode === 'room';
  if (hasRival || hasP2) {
    const rivalName = hasRival ? result.rival.brand : result.p2.brand;
    const rivalMrr = hasRival ? result.rival.mrr : result.p2.mrr;
    const won = result.mrr >= rivalMrr;
    ctx.fillStyle = won ? '#16A34A' : '#D91D32';
    ctx.font = '800 26px "Space Grotesk", system-ui, sans-serif';
    ctx.fillText(won ? 'MULTIPLAYER DUEL VICTORY' : 'MULTIPLAYER DUEL CHALLENGER', 108, 914);
    ctx.fillStyle = '#1B1310';
    ctx.font = '800 42px "Space Grotesk", system-ui, sans-serif';
    const diff = Math.abs(result.mrr - rivalMrr);
    ctx.fillText(
      won
        ? `Beat ${rivalName} by +${formatMrr(diff)}`
        : `${rivalName} leads by +${formatMrr(diff)}`,
      108,
      972
    );
    ctx.fillStyle = '#5E4E46';
    ctx.font = '600 24px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(`${result.brand} (${formatMrr(result.mrr)}) vs ${rivalName} (${formatMrr(rivalMrr)})`, 108, 1008);
  } else {
    ctx.fillStyle = '#D91D32';
    ctx.font = '800 26px "Space Grotesk", system-ui, sans-serif';
    ctx.fillText('OPEN FOUNDER CHALLENGE', 108, 914);
    ctx.fillStyle = '#1B1310';
    ctx.font = '800 40px "Space Grotesk", system-ui, sans-serif';
    ctx.fillText(`Can your brand beat ${formatMrr(result.mrr)} in 30s?`, 108, 972);
    ctx.fillStyle = '#5E4E46';
    ctx.font = '600 24px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText('Tap the link sticker below to race my live Ghost run', 108, 1008);
  }

  // Character Squad Showcase Box (All 7 Characters!)
  ctx.fillStyle = '#F6ECD6';
  ctx.strokeStyle = '#1B1310';
  ctx.lineWidth = 4;
  roundRect(ctx, 60, 1068, w - 120, 336, 30, true, true);

  ctx.fillStyle = '#1B1310';
  ctx.font = '800 25px "Space Grotesk", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('THE MARKETING SQUAD • POWERED BY JAMMIE AI', w / 2, 1118);
  ctx.textAlign = 'left';

  // Top row: Creator + Jammie side by side
  drawCreatorSprite(ctx, w * 0.36, 1206, {
    scale: 1.75,
    variant: 'p1',
    label: (result.founder || 'CREATOR').toUpperCase(),
    shielded: true
  });
  drawJammieSprite(ctx, w * 0.64, 1206, {
    scale: 1.75,
    label: 'JAMMIE AI',
    pulse: 0.4
  });

  // Bottom row: All 5 Marketing Task Characters
  const startX = 166;
  const stepX = (w - 332) / 4;
  TASK_DEFS.forEach((def, idx) => {
    drawTaskSprite(ctx, def.id, startX + idx * stepX, 1338, {
      scale: 1.32,
      showLabel: true,
      bob: idx * 0.8
    });
  });

  // Espresso Tagline Card
  ctx.fillStyle = '#1B1310';
  roundRect(ctx, 60, 1440, w - 120, 224, 30, true, false);

  ctx.fillStyle = '#F5B700';
  ctx.font = '800 24px "Space Grotesk", system-ui, sans-serif';
  ctx.fillText('JAMMIE AI • WAITLIST OPEN', 108, 1496);

  ctx.fillStyle = '#FCF7EB';
  ctx.font = '700 36px "Fraunces", Georgia, serif';
  drawWrappedText(
    ctx,
    `"${JAMMIE_CONFIG.tagline}"`,
    108,
    1550,
    w - 216,
    46,
    3
  );

  // Bottom Instagram Story Link Banner (Game link bold in bottom-left corner!)
  ctx.fillStyle = '#FFFFFF';
  ctx.strokeStyle = '#1B1310';
  ctx.lineWidth = 4;
  roundRect(ctx, 60, 1694, w - 120, 166, 26, true, true);

  ctx.fillStyle = '#5E4E46';
  ctx.font = '700 22px "Space Grotesk", system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('PLAY THE MULTIPLAYER GAME:', 92, 1744);

  const gameUrl = (result.gameUrl || getShareableGameUrl()).replace(/^https?:\/\//, '').replace(/\/$/, '');
  ctx.fillStyle = '#1B1310';
  ctx.font = '800 32px "Space Grotesk", system-ui, sans-serif';
  ctx.fillText(gameUrl, 92, 1794);

  ctx.fillStyle = '#D91D32';
  ctx.font = '800 22px "Space Grotesk", system-ui, sans-serif';
  ctx.fillText(`jammie.ai  •  REF: ${JAMMIE_CONFIG.referralCode}`, 92, 1834);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#F5B700';
  ctx.strokeStyle = '#1B1310';
  ctx.lineWidth = 3;
  roundRect(ctx, w - 332, 1732, 240, 90, 20, true, true);
  ctx.fillStyle = '#1B1310';
  ctx.textAlign = 'center';
  ctx.font = '800 22px "Space Grotesk", system-ui, sans-serif';
  ctx.fillText('IG LINK', w - 212, 1770);
  ctx.fillText('STICKER ↓', w - 212, 1800);
  ctx.textAlign = 'left';

  return canvas.toDataURL('image/png');
}

/**
 * Converts a Data URL into a PNG File object for navigator.share() on mobile IG Stories.
 */
export async function dataUrlToPngFile(dataUrl, filename = 'jammie-doomscroll-story.png') {
  const res = await fetch(dataUrl);
  const blob = await res.blob();
  return new File([blob], filename, { type: 'image/png' });
}
