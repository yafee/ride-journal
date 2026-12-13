import type { RoutePath } from '../core/route';
import type { LatLon } from '../core/types';
import type { Rect } from './layout';

/** 路线范围外的地物圆点要在画面边缘留出外圈空间。 */
const WAYPOINT_INSET = 12;

/** 放进版式区域后的轨迹：画布坐标，按段分开 */
export interface FittedRoute {
  segments: number[][][];
  /** 起点：第一个原始轨迹点 */
  start: [number, number];
  /** 终点：最后一个原始轨迹点 */
  end: [number, number];
  /** 沿途地物的锚点，和 points[2..] 一一对应 */
  anchors: [number, number][];
  bbox: { minX: number; minY: number; maxX: number; maxY: number };
  /** 周边地名沿用路线的经纬度投影，可落在路线包围盒之外。 */
  project: ((point: LatLon) => [number, number]) | null;
}

/**
 * 等比缩放并居中放进 rect。
 * points 恒为 [起点, 终点, 沿途锚点 1..n]，由 renderCard 用 route.first、route.last 和沿途地物的 at 组装。
 * 起点、终点取原始轨迹点，不取抽稀后折线的首末顶点：buildRoute 会丢掉不足 2 点的段。
 */
export function fitRoute(route: RoutePath, rect: Rect, points: LatLon[], includeWaypoints = true): FittedRoute {
  const { k } = route;
  const waypoints = points.slice(2);
  const bbox = { ...route.bbox };
  const centerLon = (bbox.minX + bbox.maxX) / (2 * k);
  const projectLon = (lon: number) => (lon + 360 * Math.round((centerLon - lon) / 360)) * k;
  for (const { lat, lon } of includeWaypoints ? waypoints : []) {
    const x = projectLon(lon);
    bbox.minX = Math.min(bbox.minX, x);
    bbox.maxX = Math.max(bbox.maxX, x);
    bbox.minY = Math.min(bbox.minY, lat);
    bbox.maxY = Math.max(bbox.maxY, lat);
  }
  const bw = bbox.maxX - bbox.minX;
  const bh = bbox.maxY - bbox.minY;
  if (route.segments.length === 0 || (bw === 0 && bh === 0)) {
    const center: [number, number] = [rect.x + rect.w / 2, rect.y + rect.h / 2];
    return {
      segments: [],
      start: center,
      end: center,
      anchors: waypoints.map(() => center),
      bbox: { minX: center[0], minY: center[1], maxX: center[0], maxY: center[1] },
      project: null,
    };
  }
  const routeWidth = route.bbox.maxX - route.bbox.minX;
  const routeHeight = route.bbox.maxY - route.bbox.minY;
  const inset = bw > routeWidth || bh > routeHeight ? Math.min(WAYPOINT_INSET, rect.w / 4, rect.h / 4) : 0;
  const scale = Math.min((rect.w - 2 * inset) / bw, (rect.h - 2 * inset) / bh);
  const ox = rect.x + (rect.w - bw * scale) / 2;
  const oy = rect.y + (rect.h - bh * scale) / 2;
  // 画布 y 向下为正，所以用 maxY 减：纬度越大画得越靠上（北在上）
  const project = (p: LatLon): [number, number] => [ox + (projectLon(p.lon) - bbox.minX) * scale, oy + (bbox.maxY - p.lat) * scale];
  const segments = route.segments.map((seg) => seg.map(([x, y]) => [ox + (x - bbox.minX) * scale, oy + (bbox.maxY - y) * scale]));
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const seg of segments) {
    for (const [x, y] of seg) {
      minX = Math.min(minX, x);
      maxX = Math.max(maxX, x);
      minY = Math.min(minY, y);
      maxY = Math.max(maxY, y);
    }
  }
  return {
    segments,
    start: project(points[0] ?? route.first),
    end: project(points[1] ?? route.last),
    anchors: waypoints.map(project),
    bbox: { minX, minY, maxX, maxY },
    project,
  };
}
