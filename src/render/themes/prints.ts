import { drawCover, drawText, drawTextFit, grain, makeNoiseTile, textWidth, type TextStyle } from '../draw';
import { F } from '../fontFamilies';
import { JOURNAL } from '../journal';
import type { Layout, Rect } from '../layout';
import type { PrintTheme, Scene, ThemeDraw } from '../theme';
import { drawContours } from './contours';
import { printMap } from './printMap';
import { seal } from './paper';

type Ctx = CanvasRenderingContext2D;
const forest = '#123F32', sage = '#F1F2E4', orange = '#E95523';
const gold = '#E4C17C', black = '#101010', ink = '#111212';
const sizes = {
  magazine: { '1x1': [368, 207], '3x4': [495, 250], '9x16': [588, 318] },
  gold: { '1x1': [306, 304], '3x4': [409, 380], '9x16': [520, 455] },
  terrain: { '1x1': [324, 198], '3x4': [412, 242], '9x16': [488, 289] },
};

export function printLayout(theme: PrintTheme, base: Layout): Layout {
  const [top, footer] = sizes[theme][base.id];
  const y = base.h - footer;
  const x = theme === 'gold' ? 149 : 118;
  return {
    ...base, route: { x, y: top, w: base.w - x * 2, h: y - top - 90 },
    divider: { x0: 66, x1: base.w - 66, y },
  };
}

/** 从页眉内容下沿留出间距，地名可用至数据分隔线上方。 */
function mapBounds(l: Layout, headerBottom: number, inset = 56): Rect {
  const y = headerBottom + 12;
  return { x: inset, y, w: l.w - inset * 2, h: l.divider.y - y - 10 };
}

function page(ctx: Ctx, scene: Scene, paper: string) {
  const { layout: l, background } = scene;
  ctx.fillStyle = paper;
  ctx.fillRect(0, 0, l.w, l.h);
  if (background) {
    ctx.save();
    ctx.globalAlpha = 0.1;
    drawCover(ctx, background, 0, 0, l.w, l.h);
    ctx.restore();
  }
}

function art(ctx: Ctx, img: Scene['illustration'], x: number, y: number, w: number, h: number) {
  if (!img) return;
  const scale = Math.min(w / img.width, h / img.height);
  const iw = scale * img.width, ih = scale * img.height;
  ctx.drawImage(img, x + (w - iw) / 2, y + (h - ih) / 2, iw, ih);
}

function rule(ctx: Ctx, x: number, y: number, w: number, color: string | CanvasGradient, thickness = 1) {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, thickness);
}

function date(scene: Scene) {
  const { date, weekday } = scene.data;
  return weekday ? date + ' / ' + weekday : date;
}

function footnote(ctx: Ctx, scene: Scene, y: number, color: string, centered = false) {
  const { note, sign } = scene.data;
  const text = [note.trim(), sign.trim() && '— ' + sign.trim()].filter(Boolean).join('   ');
  const format: TextStyle = { family: F.ping, color, size: 21, align: centered ? 'center' : 'left' };
  const x = centered ? 540 : 66;
  drawTextFit(ctx, text, x, y, format, 914);
}

// 用同一套测宽逻辑排版数值、单位与缺失占位，长数字仅收缩本列。
function metric(ctx: Ctx, value: string, unit: string, x: number, y: number, max: number,
  style: TextStyle, unitSize: number, centered = false) {
  const suffix = value === '—' ? '' : unit;
  const small = { family: F.ping, color: style.color, size: unitSize, weight: 500 };
  const extra = suffix ? 10 + textWidth(ctx, suffix, small) : 0;
  const ratio = Math.min(1, (max - extra) / Math.max(1, textWidth(ctx, value, style)));
  const font = { ...style, size: Math.floor(style.size * ratio) };
  const left = centered ? x - (textWidth(ctx, value, font) + extra) / 2 : x;
  const w = drawText(ctx, value, left, y, font);
  drawText(ctx, suffix, left + w + 10, y, small);
}

const fields = [
  ['time', '用时', ''], ['speed', '均速', 'km/h'], ['ascent', '爬升', 'm'],
] as const;

export const drawMagazine: ThemeDraw = (ctx, scene) => {
  const { data: d, layout: l, illustration } = scene;
  const top = l.route.y, line = l.divider.y;
  page(ctx, scene, '#FFFFFF');
  const caption = { family: F.mono, size: 23, weight: 500, color: ink, ls: 3 };
  const sans = { family: F.ping, weight: 700, color: ink };
  ctx.save();
  ctx.transform(1, 0, -0.34, 1, 0, 0);
  for (let i = 0; i < 3; i++) rule(ctx, 88 + i * 15, 49, 10, '#F13918', 29);
  ctx.restore();
  drawText(ctx, 'RIDE LOG', 132, 73, caption);
  drawText(ctx, date(scene), 1014, 73, { ...caption, align: 'right' });
  rule(ctx, 66, 98, 948, ink, 2);
  const baseline = top - 105;
  metric(ctx, d.distance, 'km', 56, baseline, 598,
    { family: F.bebas, color: ink, size: Math.round((baseline - 126) / 0.7) }, 46);
  if (illustration) art(ctx, illustration, 672, 109, 352, baseline - 180);
  drawTextFit(ctx, d.title, 1014, illustration ? baseline - 3 : baseline - 48,
    { ...sans, size: illustration ? 51 : 78, align: 'right' }, 342);
  if (!illustration) drawTextFit(ctx, d.subtitle || 'CYCLING', 1014, baseline,
    { ...caption, align: 'right', ls: 5 }, 342);
  printMap(ctx, scene, {
    bounds: mapBounds(l, baseline), color: '#161717', paper: '#FFFFFF', lineWidth: 3,
    label: { ...sans, size: 25, weight: 500 },
  });
  rule(ctx, 66, line, 948, ink, 2);
  const space = l.h - line - 75;
  fields.forEach(([key, label, unit], i) => {
    const x = [66, 428, 773][i];
    drawText(ctx, label, x, line + space * 0.29, { ...sans, size: 24, weight: 500, ls: 3 });
    metric(ctx, d[key], unit, x, line + space * 0.86, i === 2 ? 240 : 305,
      { ...sans, size: Math.min(80, Math.floor(space * 0.54)) }, 24);
  });
  footnote(ctx, scene, l.h - 55, '#5A5B5C');
};

function foil(ctx: Ctx, w: number, h: number) {
  const g = ctx.createLinearGradient(0, 0, w, h * 0.24);
  ['#A47337', '#E8C181', '#FFF0BE', '#B28541', '#F8DC96', '#C9964A', '#FFECB5', '#B68442']
    .forEach((c, i) => g.addColorStop(i / 7, c));
  return g;
}

function diamond(ctx: Ctx, x: number, y: number, r: number, color: string) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(Math.PI / 4);
  rule(ctx, -r / 2, -r / 2, r, color, r);
  ctx.restore();
}

function goldFrame(ctx: Ctx, h: number, metal: CanvasGradient) {
  ctx.save();
  ctx.strokeStyle = metal;
  ctx.lineWidth = 2;
  ctx.strokeRect(31, 31, 1018, h - 62);
  ctx.lineWidth = 0.8;
  ctx.strokeRect(42, 42, 996, h - 84);
  for (const x of [42, 1038]) for (const y of [42, h - 42]) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(x < 540 ? 1 : -1, y < h / 2 ? 1 : -1);
    ctx.beginPath();
    ctx.moveTo(0, 70);
    ctx.lineTo(70, 0);
    ctx.moveTo(0, 50);
    ctx.lineTo(50, 0);
    ctx.stroke();
    diamond(ctx, 12, 12, 9, gold);
    ctx.restore();
  }
  ctx.restore();
}

// 黑底只保留插画的墨色强度，用金箔渐变着色。
function gildedArt(ctx: Ctx, image: NonNullable<Scene['illustration']>, box: Rect) {
  const tile = document.createElement('canvas');
  tile.width = box.w;
  tile.height = box.h;
  const g = tile.getContext('2d');
  if (!g) return;
  art(g, image, 0, 0, box.w, box.h);
  const pixels = g.getImageData(0, 0, tile.width, tile.height);
  const p = pixels.data;
  for (let i = 0; i < p.length; i += 4) {
    const strength = 1 - (p[i] + 2 * p[i + 1] + p[i + 2]) / 1020;
    p[i + 3] *= Math.pow(strength, 0.76);
  }
  g.putImageData(pixels, 0, 0);
  g.globalCompositeOperation = 'source-in';
  rule(g, 0, 0, box.w, foil(g, box.w, box.h), box.h);
  ctx.drawImage(tile, box.x, box.y);
}

let texture: HTMLCanvasElement | undefined;
export const drawGold: ThemeDraw = (ctx, scene) => {
  const { layout: l, data: d, illustration } = scene;
  const metal = foil(ctx, l.w, l.h);
  const top = l.route.y, line = l.divider.y;
  const center = { align: 'center', color: gold, family: JOURNAL.song } as const;
  page(ctx, scene, black);
  texture ??= makeNoiseTile(256, 42, 34);
  grain(ctx, texture, 0.24, 'screen', l.w, l.h);
  goldFrame(ctx, l.h, metal);
  const square = l.id === '1x1';
  const y = square ? 86 : Math.round(top * 0.29);
  if (illustration) {
    const h = square ? 66 : Math.round((top - 140) * 0.47);
    gildedArt(ctx, illustration, { x: 340, y: 54, w: 400, h });
  } else {
    ctx.save();
    ctx.translate(540, y);
    if (square) ctx.scale(0.73, 0.73);
    seal(ctx, 0, 0, 68, 0, black, gold);
    for (let i = 0; i < 36; i++) {
      ctx.save();
      ctx.rotate(i * Math.PI / 18);
      rule(ctx, 37, -0.7, i % 3 ? 5 : 12, gold, 1.4);
      ctx.restore();
    }
    ctx.restore();
  }
  for (const x of [142, 752]) rule(ctx, x, y, 186, metal);
  for (const x of [339, 741]) diamond(ctx, x, y, 8, gold);
  const titleY = top - (square ? 113 : 126);
  drawTextFit(ctx, d.title, 540, titleY, {
    ...center, weight: 700, size: square ? 63 : Math.round((top - 92) * 0.32), ls: d.title.length <= 6 ? 11 : 0,
  }, 850);
  const dateY = top - (square ? 66 : 75);
  drawText(ctx, date(scene), 540, dateY, { ...center, family: F.mono, size: 21, ls: 5 });
  printMap(ctx, scene, {
    bounds: mapBounds(l, dateY, 68), stroke: metal, color: gold,
    paper: black, lineWidth: 5, label: { ...center, align: 'left', size: 27, weight: 600, color: '#F2DCB0' },
  });
  rule(ctx, 119, line, 386, metal);
  rule(ctx, 575, line, 386, metal);
  diamond(ctx, 540, line, 13, gold);
  for (const x of [519, 561]) diamond(ctx, x, line, 5, gold);
  const space = l.h - line - 112;
  const num = { family: JOURNAL.figures, color: '#F4D696', weight: 600 };
  metric(ctx, d.distance, 'km', 540, line + space * 0.44, 790, { ...num, size: Math.round(space * 0.42) }, 30, true);
  fields.forEach(([key, label, unit], i) => {
    const x = 253 + 287 * i;
    drawText(ctx, label, x, line + space * 0.68, { ...center, size: 23, ls: 6 });
    metric(ctx, d[key], unit, x, line + space * 0.96, 255, { ...num, size: Math.min(60, space * 0.23) }, 21, true);
  });
  footnote(ctx, scene, l.h - 96, '#C2A77B', true);
};

function compass(ctx: Ctx, x: number, y: number, scale: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.strokeStyle = forest;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, 43, 0, 2 * Math.PI);
  ctx.stroke();
  for (let i = 0; i < 32; i++) {
    rule(ctx, 43, -1, i % 8 ? 4 : 13, forest, 2);
    ctx.rotate(Math.PI / 16);
  }
  for (const color of [orange, forest]) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(-10, 0);
    ctx.lineTo(0, -42);
    ctx.lineTo(10, 0);
    ctx.fill();
    ctx.rotate(Math.PI);
  }
  drawText(ctx, 'N', 0, -64, { family: F.mono, size: 21, color: forest, align: 'center' });
  ctx.restore();
}

export const drawTerrain: ThemeDraw = (ctx, scene) => {
  const { layout: l, data: d, illustration } = scene;
  const top = l.route.y, line = l.divider.y;
  const label = { family: F.ping, weight: 700, color: forest };
  const mono = { family: F.mono, size: 23, color: forest, ls: 3 };
  page(ctx, scene, sage);
  drawContours(ctx, l.h);
  ctx.strokeStyle = forest;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(67, 84);
  ctx.lineTo(87, 53);
  ctx.lineTo(108, 84);
  ctx.lineTo(133, 84);
  ctx.lineTo(106, 42);
  ctx.lineTo(95, 63);
  ctx.stroke();
  drawText(ctx, 'FIELD NOTES', 154, 78, mono);
  drawText(ctx, date(scene), 1014, 78, { ...mono, align: 'right' });
  rule(ctx, 66, 105, 948, forest, 2);
  const titleY = (top + 95) / 2;
  const max = illustration ? 460 : 748;
  drawTextFit(ctx, d.title, 62, titleY, { ...label, size: Math.min(125, (top - 182) * 0.52), weight: 900 }, max);
  drawTextFit(ctx, d.subtitle || 'OUTDOOR CYCLING', 68, titleY + 53, { ...mono, size: 22, ls: 5 }, max);
  if (illustration) {
    ctx.save();
    ctx.globalCompositeOperation = 'multiply';
    art(ctx, illustration, 540, 120, 484, top - 170);
    ctx.restore();
  } else compass(ctx, 914, titleY - 12, 1.3);
  printMap(ctx, scene, {
    bounds: mapBounds(l, top - 50), color: forest, paper: sage, lineWidth: 8, halo: 8,
    label: { ...label, size: 28 },
  });
  rule(ctx, 0, line, l.w, forest, l.h - line);
  for (let i = 0; i <= 80; i++) rule(ctx, 60 + i * 12, line, 2, '#A4BD9E', i % 5 ? 6 : 15);
  const space = l.h - line - 68;
  const items = [['distance', '距离', 'km'], ...fields] as const;
  items.forEach(([key, name, unit], i) => {
    const x = [66, 363, 625, 851][i];
    drawText(ctx, name, x, line + space * 0.37, { ...label, size: 23, color: '#D2E2CE', ls: 4 });
    metric(ctx, d[key], unit, x, line + space * 0.88, [271, 235, 207, 168][i],
      { family: F.bebas, size: Math.min(space * 0.62, i ? 78 : 106), color: i ? sage : '#FFB76A' }, 22);
  });
  footnote(ctx, scene, l.h - 53, '#B5CBB6');
};
