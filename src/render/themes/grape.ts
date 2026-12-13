import type { CardData } from '../cardData';
import { drawCover, drawText, drawTextFit, marker, rgba, roundRectPath, strokePolyline, textWidth } from '../draw';
import { F } from '../fontFamilies';
import type { LabelBox } from '../labelFit';
import type { Layout } from '../layout';
import { drawNote, drawSign, drawStats } from '../parts';
import { drawPlaceLabels } from '../placeLabels';
import type { Scene, ThemeDraw } from '../theme';

const C = {
  mint: '#64c0ab',
  grape: '#4d4398',
  pink: '#e85298',
  ink: '#27204f',
  white: '#f9f5ff',
  muted: '#dbd4f3',
};

function glow(ctx: CanvasRenderingContext2D, L: Layout, x: number, y: number, radius: number, color: string, opacity: number): void {
  const light = ctx.createRadialGradient(x, y, 0, x, y, radius);
  light.addColorStop(0, rgba(color, opacity));
  light.addColorStop(1, rgba(color, 0));
  ctx.fillStyle = light;
  ctx.fillRect(0, 0, L.w, L.h);
}

function drawBackdrop(ctx: CanvasRenderingContext2D, { layout: L, background }: Scene): void {
  if (background) {
    drawCover(ctx, background, 0, 0, L.w, L.h);
    ctx.fillStyle = rgba(C.grape, 0.83);
  } else {
    const base = ctx.createLinearGradient(0, 0, L.w * 0.8, L.h);
    base.addColorStop(0, '#3a307d');
    base.addColorStop(0.38, C.grape);
    base.addColorStop(0.72, C.grape);
    base.addColorStop(1, C.ink);
    ctx.fillStyle = base;
  }
  ctx.fillRect(0, 0, L.w, L.h);
  glow(ctx, L, L.w * 0.92, L.h * 0.27, L.w * 0.63, C.pink, 0.16);
  glow(ctx, L, L.w * 0.08, L.h * 0.62, L.w * 0.55, C.mint, 0.12);

  ctx.fillStyle = rgba(C.white, 0.14);
  for (let y = 52; y < L.divider.y - 36; y += 52) {
    for (let x = 52; x < L.w - 35; x += 52) ctx.fillRect(x, y, 2, 2);
  }

  const footer = ctx.createLinearGradient(0, L.divider.y - 130, 0, L.divider.y + 100);
  footer.addColorStop(0, rgba(C.ink, 0));
  footer.addColorStop(1, C.ink);
  ctx.fillStyle = footer;
  ctx.fillRect(0, L.divider.y - 130, L.w, L.h - L.divider.y + 130);
}

function drawHeader(ctx: CanvasRenderingContext2D, L: Layout, data: CardData): LabelBox[] {
  const occupied: LabelBox[] = [];
  if (data.date !== '') {
    const date = data.weekday ? `${data.date} · ${data.weekday}` : data.date;
    const style = { size: 25, weight: 700, family: F.mono, color: C.ink, ls: 2 };
    const x = L.date.x;
    const y = L.date.y - 38;
    const w = textWidth(ctx, date, style) + 36;
    roundRectPath(ctx, x, y, w, 51, 25.5);
    ctx.fillStyle = C.mint;
    ctx.fill();
    drawText(ctx, date, x + 18, y + 34, style);
    occupied.push({ x: x - 9, y: y - 9, w: w + 18, h: 69 });
  }

  const size = Math.round(108 * L.fontScale.title);
  const w = drawTextFit(ctx, data.title, L.title.x, L.title.y, {
    size, weight: 800, family: F.ping, color: C.white,
  }, L.w - L.title.x - 84);
  if (w > 0) occupied.push({ x: L.title.x - 12, y: L.title.y - size, w: w + 24, h: size + 19 });
  return occupied;
}

export const drawGrape: ThemeDraw = (ctx, scene) => {
  const { layout: L, data: d, route, places } = scene;
  drawBackdrop(ctx, scene);
  const occupied = drawHeader(ctx, L, d);

  if (route.segments.length > 0) {
    ctx.save();
    ctx.lineWidth = 8;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = C.mint;
    ctx.shadowColor = rgba(C.mint, 0.45);
    ctx.shadowBlur = 16;
    for (const segment of route.segments) strokePolyline(ctx, segment);
    ctx.restore();
    marker(ctx, route.start[0], route.start[1], C.pink, C.ink, 10);
  }

  drawPlaceLabels(ctx, L, route, places, {
    label: { size: 28, weight: 600, family: F.ping, color: C.white },
    labelOutline: C.ink,
    adminColor: C.muted,
    dot: { fill: C.pink, ring: C.grape, radius: 4 },
    endMarker: { fill: C.ink, ring: C.pink, radius: 10 },
    markerRadius: 15,
    lineWidth: 8,
  }, occupied);

  const { x0, x1, y } = L.divider;
  ctx.fillStyle = rgba(C.white, 0.31);
  ctx.fillRect(x0, y, x1 - x0, 2);
  ctx.fillStyle = C.pink;
  ctx.fillRect(x0, y - 1, 72, 4);

  drawStats(ctx, L, d, {
    label: { size: 24, weight: 600, family: F.ping, color: C.muted, ls: 4 },
    primary: { size: 150, weight: 700, family: F.mono, color: C.pink },
    primaryUnit: { size: 37, weight: 500, family: F.mono, color: C.muted },
    secondary: { size: 65, weight: 600, family: F.mono, color: C.white },
    secondaryUnit: { size: 28, weight: 500, family: F.mono, color: C.mint },
  });
  drawNote(ctx, L, d, { size: 29, family: F.ping, color: C.muted });
  drawSign(ctx, L, d, { size: 28, family: F.ping, color: C.mint });
};
