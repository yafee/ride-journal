import { placeCatalog } from './placeCatalog';
import type { COUNTIES, FEATURES } from './placesData';
import { nearestShoreline, type LakeShoreline } from './shorelines';
import type { LatLon, RideData, TrackPoint } from './types';

const EARTH_RADIUS_KM = 6371;
/** 县区超过这个距离视为没匹配到 */
const COUNTY_MAX_KM = 100;
const WAYPOINT_MAX = 3;
/** 沿途地物之间的最小里程间隔 */
const WAYPOINT_SPACING_KM = 5;
/** 包围盒外扩量：最大的地物阈值 5 km ≈ 0.045° */
const BBOX_PAD_DEG = 0.045;

/** 类别优先级：景区人文 > 山 > 水 > 岛 > 河流与运河 */
const CATEGORY_ORDER = ['s', 'm', 'w', 'i', 'r'];
/** 各类别的距离阈值（km） */
const CATEGORY_MAX_KM: Record<string, number> = { s: 3, m: 5, w: 5, i: 5, r: 3 };

export type CountyRow = (typeof COUNTIES)[number];
export type FeatureRow = [...(typeof FEATURES)[number], priority?: boolean];

export interface Waypoint {
  name: string;
  /** 地物坐标；湖库取最接近路线的岸线位置。 */
  at: LatLon;
}

export interface PlaceMatch {
  start: string;
  end: string;
  waypoints: Waypoint[];
}

export interface CountyHit {
  name: string;
  lat: number;
  lon: number;
  km: number;
}

export interface LatLonBox {
  minLat: number;
  maxLat: number;
  minLon: number;
  maxLon: number;
}

function toRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

export function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(a)));
}

/** 最近的县区；超过 COUNTY_MAX_KM 返回 null */
export function nearestCounty(lat: number, lon: number, counties: CountyRow[] = placeCatalog().counties): CountyHit | null {
  let best: CountyHit | null = null;
  for (const [name, cLat, cLon] of counties) {
    const km = haversineKm(lat, lon, cLat, cLon);
    if (best === null || km < best.km) best = { name, lat: cLat, lon: cLon, km };
  }
  return best !== null && best.km <= COUNTY_MAX_KM ? best : null;
}

export function findCounty(lat: number, lon: number, counties: CountyRow[] = placeCatalog().counties): string | null {
  return nearestCounty(lat, lon, counties)?.name ?? null;
}

/**
 * 轨迹包围盒按最大阈值外扩，用于预筛地物。
 * 经度窗口按外扩后盒内纬度绝对值最大者换算：cos 取最小值，窗口最宽，不会漏掉合格地物。
 */
export function paddedBBox(points: TrackPoint[]): LatLonBox {
  if (points.length === 0) return { minLat: 0, maxLat: 0, minLon: 0, maxLon: 0 };
  let minLat = Infinity;
  let maxLat = -Infinity;
  let minLon = Infinity;
  let maxLon = -Infinity;
  for (const p of points) {
    if (p.lat < minLat) minLat = p.lat;
    if (p.lat > maxLat) maxLat = p.lat;
    if (p.lon < minLon) minLon = p.lon;
    if (p.lon > maxLon) maxLon = p.lon;
  }
  const maxAbsLat = Math.min(90, Math.max(Math.abs(minLat - BBOX_PAD_DEG), Math.abs(maxLat + BBOX_PAD_DEG)));
  const lonPad = BBOX_PAD_DEG / Math.cos(toRad(maxAbsLat));
  return { minLat: minLat - BBOX_PAD_DEG, maxLat: maxLat + BBOX_PAD_DEG, minLon: minLon - lonPad, maxLon: maxLon + lonPad };
}

/**
 * 沿途地物：离轨迹够近，按类别优先级挑，彼此隔开，最多 WAYPOINT_MAX 个。
 * 跳过和起点、终点县区名相同的地物。
 */
export function pickWaypoints(
  points: TrackPoint[],
  startName: string,
  endName: string,
  features: FeatureRow[] = placeCatalog().features,
  shorelines: readonly LakeShoreline[] = [],
): Waypoint[] {
  if (points.length === 0) return [];

  // 里程：段内累加，不跨段
  const cumKm = new Array<number>(points.length);
  let acc = 0;
  for (let i = 0; i < points.length; i++) {
    if (i > 0 && points[i].seg === points[i - 1].seg) {
      acc += haversineKm(points[i - 1].lat, points[i - 1].lon, points[i].lat, points[i].lon);
    }
    cumKm[i] = acc;
  }

  const box = paddedBBox(points);
  const candidates: (Waypoint & { cat: string; km: number; index: number; priority: boolean })[] = [];
  function addCandidate(
    name: string,
    cat: string,
    priority: boolean,
    measure: (point: TrackPoint) => { km: number; at: LatLon } | null,
  ): void {
    const limit = CATEGORY_MAX_KM[cat] ?? 0;
    let closest: { km: number; at: LatLon; index: number } | null = null;
    for (let i = 0; i < points.length; i++) {
      const hit = measure(points[i]);
      if (hit !== null && hit.km <= limit && (closest === null || hit.km < closest.km)) closest = { ...hit, index: i };
    }
    if (closest !== null) candidates.push({ name, cat, priority, ...closest });
  }

  for (const [name, fLat, fLon, cat, priority = false] of features) {
    if (fLat < box.minLat || fLat > box.maxLat || fLon < box.minLon || fLon > box.maxLon) continue;
    const at = { lat: fLat, lon: fLon };
    addCandidate(name, cat, priority, (point) => ({ km: haversineKm(fLat, fLon, point.lat, point.lon), at }));
  }
  for (const [name, [minLat, minLon, maxLat, maxLon], rings] of shorelines) {
    if (maxLat < box.minLat || minLat > box.maxLat || maxLon < box.minLon || minLon > box.maxLon) continue;
    addCandidate(name, 'w', true, (point) => nearestShoreline(point, rings));
  }

  candidates.sort((a, b) =>
    Number(b.priority) - Number(a.priority) || CATEGORY_ORDER.indexOf(a.cat) - CATEGORY_ORDER.indexOf(b.cat) || a.km - b.km,
  );

  const chosen: typeof candidates = [];
  for (const c of candidates) {
    if (chosen.length >= WAYPOINT_MAX) break;
    if (c.name === startName || c.name === endName) continue;
    if (chosen.some((x) => x.name === c.name)) continue;
    if (chosen.some((x) => Math.abs(cumKm[x.index] - cumKm[c.index]) < WAYPOINT_SPACING_KM)) continue;
    chosen.push(c);
  }
  return chosen.map(({ name, at }) => ({ name, at }));
}

/** 起点、终点所在的县区名，以及沿途地物 */
export function matchPlaces(ride: RideData): PlaceMatch {
  const points = ride.points;
  if (points.length === 0) return { start: '', end: '', waypoints: [] };
  const first = points[0];
  const last = points[points.length - 1];
  const start = findCounty(first.lat, first.lon) ?? '';
  const end = findCounty(last.lat, last.lon) ?? '';
  const { features, shorelines } = placeCatalog();
  return { start, end, waypoints: pickWaypoints(points, start, end, features, shorelines) };
}
