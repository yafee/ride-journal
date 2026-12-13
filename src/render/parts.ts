import type { CardData } from './cardData';
import { drawText, drawTextFit, textWidth, wrapText, type TextStyle } from './draw';
import type { Layout } from './layout';

export interface NumberStyle {
  weight: number;
  family: string;
  size: number;
  color: string;
}

export interface StatStyle {
  label: TextStyle;
  primary: NumberStyle;
  primaryUnit: NumberStyle;
  secondary: NumberStyle;
  secondaryUnit: NumberStyle;
}

function scaled(style: NumberStyle, k: number): NumberStyle {
  return { ...style, size: Math.round(style.size * k) };
}

function drawNumberUnit(
  ctx: CanvasRenderingContext2D,
  num: string,
  unit: string,
  x: number,
  y: number,
  numStyle: NumberStyle,
  unitStyle: NumberStyle,
  maxWidth: number,
): void {
  const gap = 12;
  const full = textWidth(ctx, num, numStyle) + gap + textWidth(ctx, unit, unitStyle);
  const k = full > maxWidth ? maxWidth / full : 1;
  const n = scaled(numStyle, k);
  const u = scaled(unitStyle, k);
  const width = drawText(ctx, num, x, y, n);
  drawText(ctx, unit, x + width + gap * k, y, u);
}

export function drawStats(ctx: CanvasRenderingContext2D, layout: Layout, data: CardData, st: StatStyle): void {
  const { label } = st;
  const fs = layout.fontScale;
  const labelStyle: TextStyle = { ...label, size: Math.round(label.size * fs.label) };
  const secLabelStyle: TextStyle = { ...labelStyle, size: Math.round(label.size * 0.88 * fs.label) };

  drawText(ctx, '距离', layout.primary.x, layout.primary.labelY, labelStyle);
  drawNumberUnit(
    ctx,
    data.distance,
    'km',
    layout.primary.x,
    layout.primary.numY,
    scaled(st.primary, fs.primary),
    scaled(st.primaryUnit, fs.primary),
    layout.statWidth.primary,
  );

  const items: [string, string, string][] = [
    ['用时', data.time, ''],
    ['均速', data.speed, 'km/h'],
    ['爬升', data.ascent, 'm'],
  ];
  items.forEach(([labelText, value, unit], i) => {
    const slot = layout.secondary[i];
    drawText(ctx, labelText, slot.x, slot.labelY, secLabelStyle);
    drawNumberUnit(
      ctx,
      value,
      unit,
      slot.x,
      slot.numY,
      scaled(st.secondary, fs.secondary),
      scaled(st.secondaryUnit, fs.secondary),
      layout.statWidth.secondary,
    );
  });
}

export function drawNote(
  ctx: CanvasRenderingContext2D,
  layout: Layout,
  data: CardData,
  style: TextStyle,
): void {
  if (data.note.trim() === '') return;
  const s: TextStyle = { ...style, size: Math.round(style.size * layout.fontScale.note) };
  const lines = wrapText(ctx, data.note.trim(), layout.note.maxW, s).slice(0, layout.note.maxLines);
  lines.forEach((line, i) => drawText(ctx, line, layout.note.x, layout.note.y + i * layout.note.lh, s));
}

export function drawSign(
  ctx: CanvasRenderingContext2D,
  layout: Layout,
  data: CardData,
  style: TextStyle,
  right = layout.sign.right,
  y = layout.sign.y,
): void {
  if (data.sign.trim() === '') return;
  const s: TextStyle = { ...style, size: Math.round(style.size * layout.fontScale.note), align: 'right' };
  drawTextFit(ctx, `— ${data.sign.trim()}`, right, y, s, layout.note.maxW);
}
