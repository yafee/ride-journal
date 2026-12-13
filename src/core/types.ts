/** 只有经纬度的点：轨迹的首末点、地名标签的锚点 */
export interface LatLon {
  lat: number;
  lon: number;
}

export interface TrackPoint {
  lat: number;
  lon: number;
  ele?: number;
  time?: Date;
  /** 段号，从 0 开始。GPX 的每个 trkseg 一段；无效坐标会断段 */
  seg: number;
}

/** FIT 的 session 摘要，GPX 没有 */
export interface RideSummary {
  distanceM?: number; // ← session.total_distance
  timerTimeS?: number; // ← session.total_timer_time
  ascentM?: number; // ← session.total_ascent
  avgSpeedKmh?: number;
  startTime?: Date; // ← session.start_time
}

export interface RideData {
  points: TrackPoint[];
  summary?: RideSummary;
  trackName?: string;
  /** 记录提供时区时保留当地日期。 */
  localDate?: string;
}

export interface RideStats {
  distanceKm: number;
  /** 没有时间戳时为 null */
  movingTimeS: number | null;
  avgSpeedKmh: number | null;
  /** 没有海拔时为 null */
  ascentM: number | null;
  startTime: Date | null;
}
