import { marker, strokePolyline, type TextStyle } from '../draw';
import type { Rect } from '../layout';
import { drawPlaceLabels } from '../placeLabels';
import type { Scene } from '../theme';

/** 图文主题共用的分段路线、端点及地名避让。 */
export function printMap(ctx: CanvasRenderingContext2D, scene: Scene, style: {
  bounds: Rect;
  header?: Rect[];
  color: string;
  stroke?: CanvasGradient;
  paper: string;
  lineWidth: number;
  label: TextStyle;
  halo?: number;
}) {
  const { route, layout, places } = scene;
  const { color, paper, label, lineWidth, bounds } = style;
  ctx.save();
  ctx.lineJoin = ctx.lineCap = 'round';
  if (style.halo) {
    ctx.strokeStyle = paper;
    ctx.lineWidth = lineWidth + style.halo;
    for (const segment of route.segments) strokePolyline(ctx, segment);
  }
  ctx.strokeStyle = style.stroke ?? color;
  ctx.lineWidth = lineWidth;
  for (const segment of route.segments) strokePolyline(ctx, segment);
  const [sx, sy] = route.start;
  const merged = Math.hypot(sx - route.end[0], sy - route.end[1]) < 24;
  const r = lineWidth < 4 ? 6 : 10;
  if (!merged) marker(ctx, sx, sy, color, color, r);
  marker(ctx, ...(merged ? route.start : route.end), paper, color, r);
  drawPlaceLabels(ctx, layout, route, places, {
    label, labelOutline: paper, adminColor: label.color,
    dot: { fill: label.color, ring: paper, radius: 4 },
    endMarker: { fill: paper, ring: color, radius: r },
    markerRadius: r + 5, lineWidth, journal: { bounds, merged },
  }, style.header ?? []);
  ctx.restore();
}
