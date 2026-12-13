import type { LatLon, TrackPoint } from './types';

export interface BBox {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

/** 抽稀后的平面折线，按段分开。坐标是投影后的无量纲单位。 */
export interface RoutePath {
  segments: number[][][];
  bbox: BBox;
  /** 投影用的 cos(平均纬度)：把任意经纬度换算到同一平面坐标 */
  k: number;
  /** 第一个、最后一个原始轨迹点 */
  first: LatLon;
  last: LatLon;
}

/** 至少有两点在同一段内形成非零长度的连线。 */
export function hasTrack(points: TrackPoint[]): boolean {
  return points.some((p, i) => {
    const prev = points[i - 1];
    return prev && p.seg === prev.seg &&
      (p.lat !== prev.lat || (p.lon !== prev.lon && Math.abs(p.lon - prev.lon) !== 360));
  });
}

/** Douglas–Peucker，迭代实现，避免长轨迹递归过深 */
function simplify(pts: number[][], tolerance: number): number[][] {
  if (pts.length <= 2) return pts.slice();
  const keep = new Uint8Array(pts.length);
  keep[0] = 1;
  keep[pts.length - 1] = 1;
  const stack: [number, number][] = [[0, pts.length - 1]];
  while (stack.length > 0) {
    const [a, b] = stack.pop() as [number, number];
    const [ax, ay] = pts[a];
    const [bx, by] = pts[b];
    const dx = bx - ax;
    const dy = by - ay;
    const len2 = dx * dx + dy * dy;
    let maxDist = 0;
    let index = -1;
    for (let i = a + 1; i < b; i++) {
      const [px, py] = pts[i];
      let dist: number;
      if (len2 === 0) {
        dist = Math.hypot(px - ax, py - ay);
      } else {
        const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2));
        dist = Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
      }
      if (dist > maxDist) {
        maxDist = dist;
        index = i;
      }
    }
    if (index !== -1 && maxDist > tolerance) {
      keep[index] = 1;
      stack.push([a, index], [index, b]);
    }
  }
  return pts.filter((_, i) => keep[i] === 1);
}

/**
 * 轨迹点 → 抽稀后的平面折线。
 * 等距圆柱投影（按平均纬度修正经度），默认容差取包围盒短边的 0.3%，指定目标尺寸时按像素控制误差。
 */
export function buildRoute(points: TrackPoint[], fit?: { w: number; h: number }): RoutePath {
  if (points.length === 0) {
    return { segments: [], bbox: { minX: 0, minY: 0, maxX: 0, maxY: 0 }, k: 1, first: { lat: 0, lon: 0 }, last: { lat: 0, lon: 0 } };
  }
  const meanLat = (points.reduce((sum, p) => sum + p.lat, 0) / points.length) * (Math.PI / 180);
  const k = Math.cos(meanLat);
  const bySeg = new Map<number, number[][]>();
  const bbox: BBox = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };

  let previous = points[0].lon;
  for (const p of points) {
    // 跨越 ±180° 时选取距上一点最近的经度副本。
    previous = p.lon + 360 * Math.round((previous - p.lon) / 360);
    const x = previous * k;
    const y = p.lat;
    const seg = bySeg.get(p.seg);
    if (seg) seg.push([x, y]);
    else bySeg.set(p.seg, [[x, y]]);
    bbox.minX = Math.min(bbox.minX, x);
    bbox.maxX = Math.max(bbox.maxX, x);
    bbox.minY = Math.min(bbox.minY, y);
    bbox.maxY = Math.max(bbox.maxY, y);
  }

  const shortSide = Math.min(bbox.maxX - bbox.minX, bbox.maxY - bbox.minY);
  // 手账保留亚像素细节，原主题沿用旧容差。
  const tolerance = fit
    ? 0.65 * Math.max((bbox.maxX - bbox.minX) / fit.w, (bbox.maxY - bbox.minY) / fit.h)
    : shortSide * 0.003;
  const segments = [...bySeg.values()].map((seg) => simplify(seg, tolerance)).filter((seg) => seg.length >= 2);
  const first = points[0];
  const last = points[points.length - 1];
  return { segments, bbox, k, first: { lat: first.lat, lon: first.lon }, last: { lat: last.lat, lon: last.lon } };
}
