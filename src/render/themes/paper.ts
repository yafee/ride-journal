import { drawCover, drawText, drawTextFit, grain, makeNoiseTile, marker, rgba, roundRectPath, strokePolyline } from '../draw';
import { F } from '../fontFamilies';
import type { Layout } from '../layout';
import { drawNote, drawSign, drawStats } from '../parts';
import { drawPlaceLabels } from '../placeLabels';
import type { ThemeDraw } from '../theme';

const C = { paper: '#F4EFE4', ink: '#2B2723', muted: '#8C8377', accent: '#D8452B', tape: '#E3A93C' };

let noise: HTMLCanvasElement | null = null;
function noiseTile(): HTMLCanvasElement {
  noise ??= makeNoiseTile(256, 3, 46);
  return noise;
}

function dotGrid(ctx: CanvasRenderingContext2D, L: Layout): void {
  ctx.fillStyle = rgba(C.ink, 0.13);
  for (let y = 40; y < L.h; y += 40) {
    for (let x = 40; x < L.w; x += 40) {
      ctx.beginPath();
      ctx.arc(x, y, 1.7, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

/** 和纸胶带：两端锯齿，斜白条纹 */
function tape(ctx: CanvasRenderingContext2D, cx: number, cy: number): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate((-3.5 * Math.PI) / 180);
  ctx.shadowColor = 'rgba(60,40,10,0.18)';
  ctx.shadowBlur = 10;
  ctx.shadowOffsetY = 3;
  ctx.fillStyle = rgba(C.tape, 0.86);
  ctx.beginPath();
  ctx.moveTo(-160, -38);
  for (let i = 0; i < 8; i++) {
    const y = -38 + i * 9.5;
    ctx.lineTo(-160 + (i % 2 ? 7 : 0), y + 4.75);
    ctx.lineTo(-160, y + 9.5);
  }
  ctx.lineTo(160, 38);
  for (let i = 0; i < 8; i++) {
    const y = 38 - i * 9.5;
    ctx.lineTo(160 - (i % 2 ? 7 : 0), y - 4.75);
    ctx.lineTo(160, y - 9.5);
  }
  ctx.closePath();
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.globalAlpha = 0.22;
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 5;
  for (let x = -150; x < 160; x += 26) {
    ctx.beginPath();
    ctx.moveTo(x, 38);
    ctx.lineTo(x + 30, -38);
    ctx.stroke();
  }
  ctx.restore();
}

/** 带自行车图标的朱红方印。 */
export function seal(ctx: CanvasRenderingContext2D, x: number, y: number, size = 68, angle = -4, color = C.accent, icon = C.paper): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate((angle * Math.PI) / 180);
  ctx.scale(size / 68, size / 68);
  ctx.fillStyle = color;
  roundRectPath(ctx, -34, -34, 68, 68, 9);
  ctx.fill();
  ctx.strokeStyle = icon;
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  for (const wheelX of [-18, 18]) {
    ctx.moveTo(wheelX + 9, 9);
    ctx.arc(wheelX, 9, 9, 0, Math.PI * 2);
  }
  ctx.moveTo(-18, 9);
  ctx.lineTo(-7, -8);
  ctx.lineTo(12, -8);
  ctx.lineTo(0, 9);
  ctx.closePath();
  ctx.moveTo(0, 9);
  ctx.lineTo(-9, -14);
  ctx.moveTo(-14, -14);
  ctx.lineTo(-4, -14);
  ctx.moveTo(18, 9);
  ctx.lineTo(9, -16);
  ctx.lineTo(15, -16);
  ctx.stroke();
  ctx.restore();
}

export const drawPaper: ThemeDraw = (ctx, { layout: L, data: d, route, places, background }) => {
  if (background) {
    drawCover(ctx, background, 0, 0, L.w, L.h);
    ctx.fillStyle = rgba(C.paper, 0.78);
    ctx.fillRect(0, 0, L.w, L.h);
  } else {
    ctx.fillStyle = C.paper;
    ctx.fillRect(0, 0, L.w, L.h);
    dotGrid(ctx, L);
  }
  grain(ctx, noiseTile(), 0.5, 'multiply', L.w, L.h);
  tape(ctx, L.tape.x, L.tape.y);

  const fs = L.fontScale.title;
  const header = [{ x: L.tape.x - 170, y: 0, w: 340, h: 82 }];
  if (d.date !== '') {
    const line = d.weekday ? `${d.date} · ${d.weekday}` : d.date;
    const dateWidth = drawText(ctx, line, L.date.x, L.date.y, { weight: 500, size: Math.round(24 * fs), family: F.mono, color: C.muted, ls: 6 });
    header.push({ x: L.date.x - 10, y: L.date.y - 34, w: dateWidth + 20, h: 46 });
  }
  const titleSize = Math.round(104 * fs);
  const titleWidth = drawTextFit(
    ctx,
    d.title,
    L.title.x,
    L.title.y,
    { weight: 700, size: titleSize, family: F.song, color: C.ink, ls: 10 },
    L.w - L.title.x - 84,
  );
  if (titleWidth > 0) header.push({ x: L.title.x - 10, y: L.title.y - titleSize, w: titleWidth + 20, h: titleSize + 16 });

  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = C.accent;
  ctx.lineWidth = 6;
  for (const seg of route.segments) strokePolyline(ctx, seg);
  ctx.restore();
  if (route.segments.length > 0) marker(ctx, route.start[0], route.start[1], C.ink, C.paper, 10);
  drawPlaceLabels(ctx, L, route, places, {
    label: { size: 30, family: F.kai, color: C.ink },
    labelOutline: C.paper,
    adminColor: '#665D51',
    dot: { fill: C.ink, ring: C.paper, radius: 4 },
    endMarker: { fill: C.paper, ring: C.accent, radius: 10 },
    markerRadius: 15,
    lineWidth: 6,
  }, header);

  ctx.save();
  ctx.strokeStyle = rgba(C.ink, 0.28);
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  ctx.setLineDash([0.5, 13]);
  ctx.beginPath();
  ctx.moveTo(L.divider.x0, L.divider.y);
  ctx.lineTo(L.divider.x1, L.divider.y);
  ctx.stroke();
  ctx.restore();

  drawStats(ctx, L, d, {
    label: { size: 27, family: F.ping, color: C.muted, ls: 6 },
    primary: { weight: 600, size: 164, family: F.playfair, color: C.accent },
    primaryUnit: { weight: 400, size: 42, family: F.playfair, color: C.muted },
    secondary: { weight: 400, size: 60, family: F.playfair, color: C.ink },
    secondaryUnit: { weight: 400, size: 28, family: F.playfair, color: C.muted },
  });
  drawNote(ctx, L, d, { size: 42, family: F.kai, color: C.ink });
  drawSign(ctx, L, d, { size: 32, family: F.kai, color: C.muted }, L.seal.x - 56, L.seal.y + 18);
  seal(ctx, L.seal.x, L.seal.y);
};
