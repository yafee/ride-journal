import type { RideData, RideStats, TrackPoint } from './types';

const EARTH_RADIUS_M = 6371000;
const STOP_SPEED_MPS = 1 / 3.6;
/** 间隔超过 max(GAP_FLOOR_S, GAP_FACTOR × 正常间隔) 算停车空档 */
const GAP_FLOOR_S = 5;
const GAP_FACTOR = 3;
/** 空档的速度不到正常配速的这个比例才折算；达到的照旧全额计入 */
const FOLD_BELOW_RATIO = 0.5;

export function haversineM(a: TrackPoint, b: TrackPoint): number {
  const toRad = Math.PI / 180;
  const lat1 = a.lat * toRad;
  const lat2 = b.lat * toRad;
  const dLat = lat2 - lat1;
  const dLon = (b.lon - a.lon) * toRad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.sqrt(Math.min(1, h)));
}

/**
 * 死区爬升：比参考海拔高超过 deadband 才计入并更新参考；低超过 deadband 只更新参考。
 */
export function ascentHysteresis(elevations: number[], deadband = 2): number {
  if (elevations.length < 2) return 0;
  let ref = elevations[0];
  let gain = 0;
  for (let i = 1; i < elevations.length; i++) {
    const e = elevations[i];
    if (e - ref > deadband) {
      gain += e - ref;
      ref = e;
    } else if (ref - e > deadband) {
      ref = e;
    }
  }
  return gain;
}

interface Interval {
  /** 段内相邻两点的时间差，秒 */
  dt: number;
  /** 两点间的距离，米 */
  d: number;
}

/**
 * 移动时间（秒，未取整）。
 *
 * - 正常间隔：速度 ≥ 1 km/h 计入，低于的（停车）剔除。
 * - 停车空档：码表自动暂停时不记录轨迹点，GPX 里留下一段很长的间隔，两端只隔几十到两百米。
 *   按间隔两端算出的速度常常刚好超过 1 km/h，整段空档连同停车都会被算成运动时间，均速偏低。
 *   所以空档只按"骑完这段路程要多久"折算：路程 ÷ 正常配速，且不超过空档本身的时长。
 * - 正常配速 = 正常间隔里速度 ≥ 1 km/h 的总路程 ÷ 总时间。
 * - 空档速度达到正常配速一半以上（信号丢失、慢速骑行）的不折算，照旧全额计入。
 * - 没有正常骑行段可参照时，退回只看速度。
 */
export function movingSeconds(intervals: Interval[]): number {
  if (intervals.length === 0) return 0;
  const sorted = intervals.map((x) => x.dt).sort((a, b) => a - b);
  const typical = sorted[Math.floor((sorted.length - 1) / 2)];
  const gapAbove = Math.max(GAP_FLOOR_S, GAP_FACTOR * typical);

  let refDistance = 0;
  let refTime = 0;
  for (const x of intervals) {
    if (x.dt <= gapAbove && x.d / x.dt >= STOP_SPEED_MPS) {
      refDistance += x.d;
      refTime += x.dt;
    }
  }
  const pace = refTime > 0 ? refDistance / refTime : null;

  let moving = 0;
  for (const x of intervals) {
    const speed = x.d / x.dt;
    const isGap = x.dt > gapAbove;
    if (!isGap || pace === null) {
      if (speed >= STOP_SPEED_MPS) moving += x.dt;
    } else if (speed >= FOLD_BELOW_RATIO * pace) {
      moving += x.dt;
    } else {
      moving += Math.min(x.dt, x.d / pace);
    }
  }
  return moving;
}

export function computeStats(ride: RideData): RideStats {
  const { points, summary } = ride;
  let distance = 0;
  const intervals: Interval[] = [];

  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    if (a.seg !== b.seg) continue; // 跨段的间隔不算骑行
    const d = haversineM(a, b);
    distance += d;
    if (a.time && b.time) {
      const dt = (b.time.getTime() - a.time.getTime()) / 1000;
      if (dt > 0) intervals.push({ dt, d });
    }
  }

  const distanceM = summary?.distanceM ?? distance;
  const movingTimeS = summary?.timerTimeS ?? (intervals.length > 0 ? Math.round(movingSeconds(intervals)) : null);
  const sameSource = (summary?.distanceM === undefined) === (summary?.timerTimeS === undefined);
  const avgSpeedKmh = summary?.avgSpeedKmh ??
    (sameSource && movingTimeS !== null && movingTimeS > 0 ? (distanceM / movingTimeS) * 3.6 : null);

  const elevations = points.filter((p) => p.ele !== undefined).map((p) => p.ele as number);
  const ascentM = summary?.ascentM ?? (elevations.length >= 2 ? ascentHysteresis(elevations) : null);
  const startTime = summary?.startTime ?? points.find((p) => p.time)?.time ?? null;

  return { distanceKm: distanceM / 1000, movingTimeS, avgSpeedKmh, ascentM, startTime };
}
