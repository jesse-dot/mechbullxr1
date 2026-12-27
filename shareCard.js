import { ACHIEVEMENTS } from './progression.js';

const THEME_PALETTES = {
  dusk: {
    bgTop: '#241328',
    bgMid: '#4c1d24',
    bgBot: '#130b16',
    accent: '#f59e0b',
    accentSoft: '#fde047',
    badgeBg: 'rgba(245, 158, 11, 0.16)',
  },
  cyber: {
    bgTop: '#090d24',
    bgMid: '#1e1042',
    bgBot: '#050814',
    accent: '#00f5ff',
    accentSoft: '#f472b6',
    badgeBg: 'rgba(0, 245, 255, 0.14)',
  },
  storm: {
    bgTop: '#0f172a',
    bgMid: '#1e293b',
    bgBot: '#090d16',
    accent: '#38bdf8',
    accentSoft: '#93c5fd',
    badgeBg: 'rgba(56, 189, 248, 0.14)',
  },
};

function drawRoundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function renderShareCardCanvas(summary) {
  const canvas = document.createElement('canvas');
  canvas.width = 1080;
  canvas.height = 1350;
  const ctx = canvas.getContext('2d');

  const palette = THEME_PALETTES[summary.themeId] ?? THEME_PALETTES.dusk;

  // Poster background gradient
  const grad = ctx.createLinearGradient(0, 0, 0, 1350);
  grad.addColorStop(0, palette.bgTop);
  grad.addColorStop(0.55, palette.bgMid);
  grad.addColorStop(1, palette.bgBot);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1080, 1350);

  // Subtle decorative arcade grid glow
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.045)';
  ctx.lineWidth = 2;
  for (let x = 60; x < 1080; x += 60) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 1350);
    ctx.stroke();
  }
  for (let y = 60; y < 1350; y += 60) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(1080, y);
    ctx.stroke();
  }

  // Outer glowing border
  ctx.strokeStyle = palette.accent;
  ctx.lineWidth = 14;
  drawRoundRect(ctx, 36, 36, 1008, 1278, 36);
  ctx.stroke();

  // Header Badge & Title
  ctx.fillStyle = palette.badgeBg;
  drawRoundRect(ctx, 310, 82, 460, 56, 28);
  ctx.fill();
  ctx.fillStyle = palette.accentSoft;
  ctx.font = '800 26px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('OFFICIAL WEBXR RODEO CARD', 540, 111);

  ctx.fillStyle = '#ffffff';
  ctx.font = '900 94px system-ui, sans-serif';
  ctx.fillText('MECH BULL XR', 540, 214);

  ctx.fillStyle = palette.accent;
  ctx.font = '800 34px system-ui, sans-serif';
  const modeThemeText = `${(summary.modeLabel || 'PRO').toUpperCase()}  •  ${(summary.themeName || 'County Fair Dusk').toUpperCase()}`;
  ctx.fillText(modeThemeText, 540, 286, 940);

  // Hero Score Card
  ctx.fillStyle = 'rgba(11, 17, 32, 0.82)';
  drawRoundRect(ctx, 84, 344, 912, 262, 28);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
  ctx.lineWidth = 3;
  ctx.stroke();

  ctx.fillStyle = '#94a3b8';
  ctx.font = '800 28px system-ui, sans-serif';
  ctx.fillText('FINAL SCORE', 540, 404);

  ctx.fillStyle = '#fde047';
  ctx.font = '900 124px system-ui, sans-serif';
  ctx.fillText(`${Math.round(summary.score || 0).toLocaleString()}`, 540, 502, 860);

  if (summary.isNewBestScore) {
    ctx.fillStyle = '#4ade80';
    ctx.font = '900 28px system-ui, sans-serif';
    ctx.fillText('★ NEW PERSONAL BEST! ★', 540, 574);
  } else {
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '700 26px system-ui, sans-serif';
    ctx.fillText(`STAGE ROUND ${summary.round || 1} REACHED`, 540, 574);
  }

  // 3 Metric Stat Cards (Ride Time, Peak Intensity, Tokens)
  const stats = [
    { label: 'RIDE TIME', value: `${(summary.time || 0).toFixed(1)}s`, color: '#38bdf8' },
    {
      label: 'PEAK INTENSITY',
      value: `${Math.round((summary.peakIntensity || 0) * 100)}%`,
      color: '#fb923c',
    },
    { label: 'TOKENS SMACKED', value: `${summary.tokensCollected || 0}`, color: '#c084fc' },
  ];

  stats.forEach((stat, idx) => {
    const x = 84 + idx * 314;
    ctx.fillStyle = 'rgba(11, 17, 32, 0.78)';
    drawRoundRect(ctx, x, 640, 284, 176, 24);
    ctx.fill();
    ctx.strokeStyle = stat.color;
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.fillStyle = '#94a3b8';
    ctx.font = '800 22px system-ui, sans-serif';
    ctx.fillText(stat.label, x + 142, 694);

    ctx.fillStyle = stat.color;
    ctx.font = '900 62px system-ui, sans-serif';
    ctx.fillText(stat.value, x + 142, 760);
  });

  // Unlocked Achievement Badges Grid
  ctx.fillStyle = 'rgba(11, 17, 32, 0.78)';
  drawRoundRect(ctx, 84, 854, 912, 318, 28);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.lineWidth = 3;
  ctx.stroke();

  const unlockedIds = new Set(summary.unlockedAchievementIds || []);
  ctx.fillStyle = '#f8fafc';
  ctx.font = '900 30px system-ui, sans-serif';
  ctx.fillText(`ACHIEVEMENT BADGES (${unlockedIds.size}/${ACHIEVEMENTS.length})`, 540, 908);

  ACHIEVEMENTS.forEach((ach, idx) => {
    const isUnlocked = unlockedIds.has(ach.id);
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const pillW = 414;
    const pillH = 62;
    const px = idx === 4 ? 333 : 114 + col * 438;
    const py = 950 + row * 74;

    ctx.fillStyle = isUnlocked ? 'rgba(250, 204, 21, 0.18)' : 'rgba(30, 41, 59, 0.65)';
    drawRoundRect(ctx, px, py, pillW, pillH, 16);
    ctx.fill();
    ctx.strokeStyle = isUnlocked ? '#facc15' : 'rgba(148, 163, 184, 0.25)';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    ctx.fillStyle = isUnlocked ? '#fef08a' : '#64748b';
    ctx.font = '800 24px system-ui, sans-serif';
    ctx.fillText(isUnlocked ? `🏆 ${ach.name}` : `🔒 ${ach.name}`, px + pillW / 2, py + 33, pillW - 24);
  });

  // Footer: Date & Play URL
  ctx.fillStyle = '#cbd5e1';
  ctx.font = '700 26px system-ui, sans-serif';
  ctx.fillText(
    `${summary.date || new Date().toISOString().slice(0, 10)}   •   jesse-dot.github.io/mechbullxr1`,
    540,
    1244,
  );

  if (summary.presetHash) {
    ctx.fillStyle = palette.accentSoft;
    ctx.font = '700 20px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText(summary.presetHash, 540, 1284, 940);
  }

  return canvas;
}

export function downloadShareCard(summary) {
  const canvas = renderShareCardCanvas(summary);
  const safeDate = summary.date || new Date().toISOString().slice(0, 10);
  const scorePart = Math.round(summary.score || 0);
  const filename = `mech-bull-xr-${safeDate}-${scorePart}pts.png`;

  try {
    const dataUrl = canvas.toDataURL('image/png');
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    return { ok: true, filename };
  } catch (err) {
    return { ok: false, error: err };
  }
}
