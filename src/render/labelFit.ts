import type { Rect } from './layout';

export interface LabelBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface LabelPlacement extends LabelBox {
  /** 字号缩放系数：1 或 0.75 */
  scale: number;
  /** 标签需要叠在轨迹上。 */
  overTrack?: true;
}

export interface LabelFitInput {
  anchor: [number, number];
  /** 标签在原始字号下的宽高 */
  width: number;
  height: number;
  /** 路线区域 */
  rect: Rect;
  /** 轨迹折线（画布坐标），按段分开 */
  segments: number[][][];
  /** 轨迹线宽：判交时按它的一半把标签矩形外扩 */
  lineWidth: number;
  /** 已经放好的标签 */
  placed: LabelBox[];
  /** 标签和锚点的间距 */
  gap: number;
  /** 近处放不下时，允许沿途标签在稍远的位置避让。 */
  allowExtraGap?: boolean;
  /** 图文主题的起终点等固定标签保持原字号，无法避开轨迹时隐藏。 */
  strict?: boolean;
}

/** 路线区域内边距 */
const PADDING = 8;
/** 四个方向都放不下时把字号缩到这个比例再试一次 */
const SHRINK = 0.75;
const WAYPOINT_GAP_OFFSETS = [0, 8, 16, 24];

function cross(ox: number, oy: number, ax: number, ay: number, bx: number, by: number): number {
  return (ax - ox) * (by - oy) - (ay - oy) * (bx - ox);
}

function segmentsIntersect(ax: number, ay: number, bx: number, by: number, cx: number, cy: number, dx: number, dy: number): boolean {
  const d1 = cross(cx, cy, dx, dy, ax, ay);
  const d2 = cross(cx, cy, dx, dy, bx, by);
  const d3 = cross(ax, ay, bx, by, cx, cy);
  const d4 = cross(ax, ay, bx, by, dx, dy);
  return ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0));
}

/** 线段和矩形是否相交；half 是把矩形向外扩的量（线宽的一半） */
function segmentHitsBox(x1: number, y1: number, x2: number, y2: number, box: LabelBox, half: number): boolean {
  const minX = box.x - half;
  const maxX = box.x + box.w + half;
  const minY = box.y - half;
  const maxY = box.y + box.h + half;
  if (Math.max(x1, x2) < minX || Math.min(x1, x2) > maxX || Math.max(y1, y2) < minY || Math.min(y1, y2) > maxY) return false;
  const inside = (x: number, y: number): boolean => x >= minX && x <= maxX && y >= minY && y <= maxY;
  if (inside(x1, y1) || inside(x2, y2)) return true;
  return (
    segmentsIntersect(x1, y1, x2, y2, minX, minY, maxX, minY) ||
    segmentsIntersect(x1, y1, x2, y2, maxX, minY, maxX, maxY) ||
    segmentsIntersect(x1, y1, x2, y2, maxX, maxY, minX, maxY) ||
    segmentsIntersect(x1, y1, x2, y2, minX, maxY, minX, minY)
  );
}

export function overlaps(a: LabelBox, b: LabelBox): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

function hitsTrack(box: LabelBox, segments: number[][][], half: number): boolean {
  for (const seg of segments) {
    for (let i = 1; i < seg.length; i++) {
      const [x1, y1] = seg[i - 1];
      const [x2, y2] = seg[i];
      if (segmentHitsBox(x1, y1, x2, y2, box, half)) return true;
    }
  }
  return false;
}

function insideRect(box: LabelBox, rect: Rect): boolean {
  return (
    box.x >= rect.x + PADDING &&
    box.y >= rect.y + PADDING &&
    box.x + box.w <= rect.x + rect.w - PADDING &&
    box.y + box.h <= rect.y + rect.h - PADDING
  );
}

function candidates(anchor: [number, number], w: number, h: number, gap: number): LabelBox[] {
  const [ax, ay] = anchor;
  return [
    { x: ax + gap, y: ay - h / 2, w, h }, // 右
    { x: ax - gap - w, y: ay - h / 2, w, h }, // 左
    { x: ax - w / 2, y: ay - gap - h, w, h }, // 上
    { x: ax - w / 2, y: ay + gap, w, h }, // 下
  ];
}

/** 斜向：矩形的角对着锚点，水平和垂直都留 gap。锚点在区域边缘时正方向全被挡住，靠它多一个机会 */
function diagonalCandidates(anchor: [number, number], w: number, h: number, gap: number): LabelBox[] {
  const [ax, ay] = anchor;
  return [
    { x: ax + gap, y: ay - gap - h, w, h }, // 右上
    { x: ax - gap - w, y: ay - gap - h, w, h }, // 左上
    { x: ax + gap, y: ay + gap, w, h }, // 右下
    { x: ax - gap - w, y: ay + gap, w, h }, // 左下
  ];
}

/**
 * 给标签找位置：先试右、左、上、下，再试右上、左上、右下、左下，取第一个落在路线区域内、
 * 不压轨迹、不压已有标签的。八个方向都不行时把字号缩到 0.75 倍按同样顺序再试一次；
 * 沿途标签还可以增加间距重试。找不到避开轨迹的位置时，使用第一个不重叠其他文字的合法位置。
 */
export function fitLabel(input: LabelFitInput): LabelPlacement | null {
  const half = input.lineWidth / 2;
  let fallback: LabelPlacement | null = null;
  for (const offset of input.allowExtraGap ? WAYPOINT_GAP_OFFSETS : [0]) {
    const gap = input.gap + offset;
    for (const scale of input.strict ? [1] : [1, SHRINK]) {
      const w = input.width * scale;
      const h = input.height * scale;
      const boxes = [
        ...candidates(input.anchor, w, h, gap),
        ...diagonalCandidates(input.anchor, w, h, gap),
      ];
      for (const box of boxes) {
        if (!insideRect(box, input.rect)) continue;
        if (input.placed.some((p) => overlaps(box, p))) continue;
        if (!hitsTrack(box, input.segments, half)) return { ...box, scale };
        fallback ??= { ...box, scale, overTrack: true };
      }
    }
  }
  return input.strict ? null : fallback;
}
