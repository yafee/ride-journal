import type { CardData } from '../cardData';
import { drawCover, drawText, drawTextFit, grain, makeNoiseTile, rgba, textWidth } from '../draw';
import { JOURNAL as J } from '../journal';
import { printMap } from './printMap';
import type { ThemeDraw } from '../theme';
import { seal } from './paper';

let noise: HTMLCanvasElement | undefined;
const song = { family: J.song, color: J.ink, weight: 700 };

type Measure = (str: string, size: number) => number;

/** 末行给印章留出固定空间。原始标题只在绘制时折行或省略。 */
export function journalTitle(title: string, measure: Measure) {
  const { width, gap, seal } = J.title;
  const lastWidth = width - gap - seal;
  const chars = Array.from(title.trim() || '骑行');
  const text = chars.join('');
  for (let size: number = J.title.size; size >= 84; size -= 2) {
    if (measure(text, size) <= lastWidth) return { lines: [text], size };
  }
  for (let size = 84; size >= 64; size -= 2) {
    let n = 0;
    while (n < chars.length - 1 && measure(chars.slice(0, n + 1).join(''), size) <= width) n++;
    const first = chars.slice(0, n).join('').trimEnd();
    const rest = chars.slice(n).join('').trimStart();
    if (measure(rest, size) <= lastWidth) {
      // 尽量平衡两行长度。
      while (n > 1) {
        const left = chars.slice(0, n - 1).join('').trimEnd();
        const right = chars.slice(n - 1).join('').trimStart();
        if (measure(right, size) > lastWidth || measure(left, size) < measure(right, size)) break;
        n--;
      }
      return { lines: [chars.slice(0, n).join('').trimEnd(), chars.slice(n).join('').trimStart()], size };
    }
    if (size === 64) {
      let tail = '';
      for (const ch of rest) {
        if (measure(tail + ch + '…', size) > lastWidth) break;
        tail += ch;
      }
      return { lines: [first, tail + '…'], size };
    }
  }
  return { lines: ['…'], size: 64 };
}

function header(ctx: CanvasRenderingContext2D, data: CardData): void {
  const { x, y, seal: side, gap } = J.title;
  const date = data.weekday ? data.date + ' / ' + data.weekday : data.date;
  drawText(ctx, date, 72, 92, { family: J.mono, size: 26, weight: 500, color: J.ink, ls: 6 });
  const { lines, size } = journalTitle(data.title, (text, size) => textWidth(ctx, text, { ...song, size, weight: 900 }));
  const two = lines.length === 2;
  const style = { ...song, size, weight: 900, outline: { color: J.ink, width: size * 0.014 } };
  const baseline = two ? 233 + size * 0.92 : y;
  if (two) drawText(ctx, lines[0], x, baseline - size * 1.17, style);
  const width = drawText(ctx, lines[lines.length - 1], x, baseline, style);
  seal(ctx, x + width + gap + side / 2, baseline - side / 2, side, 0, J.red, '#fff');
  if (!two && data.subtitle) {
    const subtitle = data.subtitle.toUpperCase();
    const font = { family: J.serif, size: 28, color: J.ink };
    const space = (400 - textWidth(ctx, subtitle, font)) / Math.max(1, Array.from(subtitle).length - 1);
    drawTextFit(ctx, subtitle, 68, 302, { ...font, ls: Math.max(0, Math.min(20, space)) }, 450);
  }
}

export function journalValue(value: string, unit: string, size: number, width: number, measure: Measure) {
  const suffix = value === '—' ? '' : unit;
  const room = width - (suffix ? measure(suffix, 24) + 8 : 0);
  const minimum = Math.ceil(size * 0.75);
  while (size > minimum && measure(value, size) > room) size--;
  const below = !!suffix && measure(value, size) > room;
  return { size, below, suffix };
}

function footer(ctx: CanvasRenderingContext2D, data: CardData): void {
  ctx.fillStyle = J.ink;
  ctx.fillRect(56, J.divider - 1, 968, 2);
  const font = { family: J.figures, color: J.ink, weight: 600 };
  const measure: Measure = (str, size) => textWidth(ctx, str, { ...font, size });
  for (const column of J.columns) {
    const { label, field, x, width } = column;
    drawText(ctx, label, x, 1202, { ...song, size: 28, ls: 6 });
    const value = data[field] || '—';
    const { size, below, suffix } = journalValue(value, column.unit, column.size, width, measure);
    const style = { ...font, size, color: field === 'distance' ? J.red : J.ink };
    const w = drawTextFit(ctx, value, x, 1290, style, width);
    drawText(ctx, suffix, below ? x : x + w + 8, below ? 1330 : 1290, { ...font, size: 24 });
  }
  const sign = data.sign.trim();
  const note = [data.note.trim(), sign ? '— ' + sign : ''].filter(Boolean).join('   ');
  drawTextFit(ctx, note, 56, 1358, { ...song, size: 24 }, 968);
}

export const drawJournal: ThemeDraw = (ctx, scene) => {
  const { data, layout, background, illustration } = scene;
  const { w, h } = layout;
  ctx.fillStyle = J.paper;
  ctx.fillRect(0, 0, w, h);
  if (background) {
    drawCover(ctx, background, 0, 0, w, h);
    ctx.fillStyle = rgba(J.paper, 0.88);
    ctx.fillRect(0, 0, w, h);
  }
  noise ??= makeNoiseTile(320, 73, 42);
  grain(ctx, noise, 0.42, 'overlay', w, h);
  grain(ctx, noise, 0.28, 'multiply', w, h);
  const box = J.art;
  if (illustration) {
    const scale = Math.min(box.w / illustration.width, box.h / illustration.height);
    const iw = illustration.width * scale;
    const ih = illustration.height * scale;
    ctx.drawImage(illustration, box.x + (box.w - iw) / 2, box.y + (box.h - ih) / 2, iw, ih);
  }
  header(ctx, data);
  printMap(ctx, scene, {
    color: J.red, paper: J.paper, lineWidth: 6, label: { ...song, size: 29 }, bounds: J.labels,
    header: [box, { x: 56, y: 100, w: 472, h: 240 }],
  });
  footer(ctx, data);
};
