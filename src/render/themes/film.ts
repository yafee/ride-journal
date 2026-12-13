import { drawCover, drawTextFit, grain, makeNoiseTile, marker, rgba, roundRectPath, strokePolyline } from '../draw';
import { F } from '../fontFamilies';
import { drawNote, drawSign, drawStats } from '../parts';
import { drawPlaceLabels } from '../placeLabels';
import type { ThemeDraw } from '../theme';

const C = { cream: '#F1E4C8', orange: '#E5532D', brown: '#33261D', mustard: '#F0A63A' };

let noise: HTMLCanvasElement | null = null;
function noiseTile(): HTMLCanvasElement {
  noise ??= makeNoiseTile(256, 9, 90);
  return noise;
}

/** 邮戳：双线圆角框 + 日期 */
function postmark(ctx: CanvasRenderingContext2D, x: number, y: number, date: string): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate((-7 * Math.PI) / 180);
  ctx.strokeStyle = C.orange;
  ctx.lineWidth = 5;
  roundRectPath(ctx, -122, -46, 244, 92, 14);
  ctx.stroke();
  ctx.lineWidth = 2;
  roundRectPath(ctx, -111, -35, 222, 70, 8);
  ctx.stroke();
  drawTextFit(ctx, date, 0, 18, { size: 50, family: F.bebas, color: C.orange, align: 'center', ls: 4 }, 200);
  ctx.restore();
}

export const drawFilm: ThemeDraw = (ctx, { layout: L, data: d, route, places, background }) => {
  if (background) {
    drawCover(ctx, background, 0, 0, L.w, L.h);
    ctx.fillStyle = rgba(C.cream, 0.72);
    ctx.fillRect(0, 0, L.w, L.h);
  } else {
    ctx.fillStyle = C.cream;
    ctx.fillRect(0, 0, L.w, L.h);
    const cx = L.route.x + L.route.w / 2;
    const cy = L.route.y + L.route.h / 2;
    const r = Math.min(L.route.w, L.route.h) * 0.44;
    ctx.fillStyle = C.orange;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = C.mustard;
    ctx.beginPath();
    ctx.arc(cx + r * 0.63, cy - r * 0.65, r * 0.193, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = C.brown;
  ctx.lineWidth = 9;
  for (const seg of route.segments) strokePolyline(ctx, seg);
  ctx.restore();
  if (route.segments.length > 0) marker(ctx, route.start[0], route.start[1], C.cream, C.brown, 11);

  // 两侧齿孔
  ctx.fillStyle = C.brown;
  ctx.fillRect(0, 0, 48, L.h);
  ctx.fillRect(L.w - 48, 0, 48, L.h);
  ctx.fillStyle = C.cream;
  for (let y = 26; y < L.h; y += 62) {
    roundRectPath(ctx, 14, y, 20, 30, 5);
    ctx.fill();
    roundRectPath(ctx, L.w - 34, y, 20, 30, 5);
    ctx.fill();
  }
  grain(ctx, noiseTile(), 0.55, 'overlay', L.w, L.h);
  const titleSize = Math.round(112 * L.fontScale.title);
  const titleMaxWidth = L.stamp.x - 122 - L.title.x - 24;
  const titleWidth = drawTextFit(
    ctx,
    d.title,
    L.title.x + 6,
    L.title.y,
    { size: titleSize, family: F.zcool, color: C.brown, ls: 6 },
    titleMaxWidth,
  );
  const header = [];
  if (titleWidth > 0) header.push({ x: L.title.x - 4, y: L.title.y - titleSize, w: titleWidth + 20, h: titleSize + 16 });
  if (d.date !== '') {
    postmark(ctx, L.stamp.x, L.stamp.y, d.date);
    header.push({ x: L.stamp.x - 145, y: L.stamp.y - 70, w: 290, h: 140 });
  }

  // 放在颗粒之后：标签和标题、数据一样保持清晰
  drawPlaceLabels(ctx, L, route, places, {
    label: { size: 30, family: F.zcool, color: C.brown },
    labelOutline: C.cream,
    adminColor: '#594438',
    dot: { fill: C.cream, ring: C.brown, radius: 4 },
    endMarker: { fill: C.brown, ring: C.cream, radius: 11 },
    markerRadius: 16,
    lineWidth: 9,
  }, header);

  ctx.fillStyle = C.brown;
  ctx.fillRect(L.divider.x0, L.divider.y - 2, L.divider.x1 - L.divider.x0, 5);

  drawStats(ctx, L, d, {
    label: { size: 32, family: F.zcool, color: C.brown, ls: 6 },
    primary: { weight: 400, size: 178, family: F.bebas, color: C.orange },
    primaryUnit: { weight: 400, size: 46, family: F.bebas, color: C.brown },
    secondary: { weight: 400, size: 68, family: F.bebas, color: C.orange },
    secondaryUnit: { weight: 400, size: 30, family: F.bebas, color: C.brown },
  });
  drawNote(ctx, L, d, { size: 42, family: F.zcool, color: C.brown });
  drawSign(ctx, L, d, { size: 32, family: F.zcool, color: C.orange });
};
