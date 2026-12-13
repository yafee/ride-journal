import type { AdministrativeLevel } from '../core/adminPlacesData';
import { placeCatalog } from '../core/placeCatalog';
import type { Waypoint } from '../core/places';
import { drawText, marker, textWidth, type TextStyle } from './draw';
import { fitLabel, overlaps, type LabelBox } from './labelFit';
import type { Layout } from './layout';
import type { FittedRoute } from './routeFit';

export interface PlaceLabels {
  /** 起点县区名，空串表示不画 */
  start: string;
  /** 终点县区名 */
  end: string;
  waypoints: Waypoint[];
  showNearby: boolean;
}

export interface PlaceLabelStyle {
  /** 标签文字样式；字号是 3:4 的基准值，这里会乘 fontScale.label */
  label: TextStyle;
  /** 字贴到轨迹时使用的描边颜色。 */
  labelOutline: string;
  adminColor: string;
  /** 沿途地物圆点 */
  dot: { fill: string; ring: string; radius: number };
  /** 终点标记 */
  endMarker: { fill: string; ring: string; radius: number };
  /** 起点、终点标记的外圈半径：标签要和它错开 */
  markerRadius: number;
  /** 轨迹线宽：判交时按一半外扩 */
  lineWidth: number;
  /** 手账使用独立的标签范围和合并后的端点标记。 */
  journal?: { bounds: LabelBox; merged: boolean };
}

/** 标签和锚点的最小间距 */
const GAP = 14;
const ADMIN_LEVELS: AdministrativeLevel[] = ['city', 'county', 'town'];
const ADMIN_STYLE = {
  city: { size: 30, weight: 700, radius: 4, limit: 3 },
  county: { size: 26, weight: 600, radius: 3, limit: 6 },
  town: { size: 22, weight: 400, radius: 2.5, limit: 14 },
};

function nameKey(name: string): string {
  return name.replace(/(?:街道|苏木|[市县区镇乡旗])$/u, '');
}

function containsPoint(box: LabelBox, x: number, y: number): boolean {
  return x >= box.x && x <= box.x + box.w && y >= box.y && y <= box.y + box.h;
}

/**
 * 终点标记、沿途地物圆点和地名标签。
 * 标签按 起点 → 终点 → 沿途 的顺序放；起终点同名只画起点旁的那一个。
 * 放不下的标签不画，圆点也不画（只剩一个点的地名没有意义）。
 */
export function drawPlaceLabels(
  ctx: CanvasRenderingContext2D,
  L: Layout,
  route: FittedRoute,
  places: PlaceLabels,
  style: PlaceLabelStyle,
  header: LabelBox[],
): void {
  const journal = style.journal;
  if (!journal && route.segments.length > 0) {
    const m = style.endMarker;
    marker(ctx, route.end[0], route.end[1], m.fill, m.ring, m.radius);
  }

  const size = Math.round(style.label.size * L.fontScale.label);
  const base: TextStyle = { ...style.label, size };
  const map = journal?.bounds ?? { x: 50, y: 12, w: L.w - 100, h: L.h - 24 };
  const reserved = [...header, { x: 0, y: L.divider.y - 18, w: L.w, h: L.h - L.divider.y + 18 }];
  const placed = [...reserved];
  function dotBox([x, y]: [number, number], r: number): LabelBox {
    return { x: x - r, y: y - r, w: r * 2, h: r * 2 };
  }
  if (journal) {
    placed.push(dotBox(route.start, 16));
    if (!journal.merged) placed.push(dotBox(route.end, 16));
  }
  const usedNames = new Set([places.start, places.end, ...places.waypoints.map((place) => place.name)].map(nameKey));
  const markers = [route.start, route.end, ...route.anchors];
  const endGap = journal ? 18 : Math.max(GAP, style.markerRadius + 4);
  const dotGap = journal ? 10 : Math.max(GAP, style.dot.radius + 5 + 4);

  const items: { text: string; anchor: [number, number]; gap: number; dot: boolean }[] = [];
  if (places.start !== '') items.push({ text: places.start, anchor: route.start, gap: endGap, dot: false });
  // 起终点同名只画起点旁那一个
  if (places.end !== '' && places.end !== places.start) items.push({ text: places.end, anchor: route.end, gap: endGap, dot: false });
  places.waypoints.forEach((wp, i) => {
    const anchor = route.anchors[i];
    if (wp.name !== '' && anchor) items.push({ text: wp.name, anchor, gap: dotGap, dot: true });
  });

  function drawLabel(
    text: string,
    anchor: [number, number],
    labelStyle: TextStyle,
    gap: number,
    { allowExtraGap = false, strict = false } = {},
  ): boolean {
    const pad = strict ? 6 : 0;
    const fit = fitLabel({
      anchor,
      width: textWidth(ctx, text, labelStyle) + 2 * pad,
      height: labelStyle.size * 1.2 + 2 * pad,
      rect: map,
      segments: route.segments,
      lineWidth: style.lineWidth,
      placed,
      gap,
      allowExtraGap,
      strict,
    });
    if (fit === null) return false;
    placed.push(strict ? fit : { x: fit.x - 4, y: fit.y - 3, w: fit.w + 8, h: fit.h + 6 });
    const scaled: TextStyle = {
      ...labelStyle,
      size: Math.round(labelStyle.size * fit.scale),
      outline: fit.overTrack ? { color: style.labelOutline, width: 4 } : undefined,
    };
    drawText(ctx, text, fit.x + pad, fit.y + pad + scaled.size * 0.95, scaled);
    return true;
  }

  for (const { text, anchor, gap, dot } of items) {
    const box = dotBox(anchor, 9);
    if (journal && dot && (!containsPoint(map, ...anchor) || placed.some(b => overlaps(b, box)))) continue;
    if (drawLabel(text, anchor, base, gap, { allowExtraGap: dot || !!journal, strict: !!journal }) && dot) {
      if (journal) placed.push(box);
      marker(ctx, anchor[0], anchor[1], style.dot.fill, style.dot.ring, style.dot.radius);
    }
  }

  if (places.showNearby && route.project !== null) {
    const centerX = L.route.x + L.route.w / 2;
    const centerY = L.route.y + L.route.h / 2;
    const candidates: Record<AdministrativeLevel, { name: string; anchor: [number, number]; distance: number }[]> = {
      city: [], county: [], town: [],
    };
    for (const [name, lat, lon, level] of placeCatalog().administrative) {
      const [x, y] = route.project({ lat, lon });
      if (!containsPoint(map, x, y) || reserved.some((box) => containsPoint(box, x, y))) continue;
      candidates[level].push({ name, anchor: [x, y], distance: Math.hypot(x - centerX, y - centerY) });
    }
    for (const level of ADMIN_LEVELS) {
      const { size, weight, radius, limit } = ADMIN_STYLE[level];
      const labelStyle = { ...base, size: Math.round(size * L.fontScale.label), weight, color: style.adminColor };
      let count = 0;
      for (const { name, anchor } of candidates[level].sort((a, b) => a.distance - b.distance)) {
        if (count === limit) break;
        const key = nameKey(name);
        const [x, y] = anchor;
        if (usedNames.has(key) || markers.some(([mx, my]) => Math.hypot(mx - x, my - y) < 76)) continue;
        const point = dotBox(anchor, radius + 5);
        if (placed.some((box) => overlaps(box, point))) continue;
        if (!drawLabel(name, anchor, labelStyle, 9)) continue;
        placed.push(point);
        if (journal) {
          marker(ctx, x, y, style.dot.fill, style.dot.ring, radius);
        } else {
          ctx.beginPath();
          ctx.arc(x, y, radius, 0, Math.PI * 2);
          ctx.fillStyle = style.adminColor;
          ctx.fill();
        }
        markers.push(anchor);
        usedNames.add(key);
        count++;
      }
    }
  }
}
