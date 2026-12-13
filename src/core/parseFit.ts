import FitParser from 'fit-file-parser';
import type { ParsedFit } from 'fit-file-parser';
import { hasTrack } from './route';
import { ParseError } from './errors';
import type { RideData, RideSummary, TrackPoint } from './types';

/** 根入口只导出 ParsedFit，记录和会话的类型从它派生（包里没有 ParsedRecord）。 */
type ParsedRecord = NonNullable<ParsedFit['records']>[number];
type ParsedSession = NonNullable<ParsedFit['sessions']>[number];

function toNumber(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}

/** 库把 timestamp 标成 string，运行时其实是 Date。 */
function toDate(value: unknown): Date | undefined {
  return value instanceof Date ? value : undefined;
}

function toPoint(record: ParsedRecord): TrackPoint | null {
  const lat = toNumber(record.position_lat);
  const lon = toNumber(record.position_long);
  if (lat === undefined || lon === undefined || Math.abs(lat) > 90 || Math.abs(lon) > 180) return null;
  return {
    lat,
    lon,
    ele: toNumber(record.enhanced_altitude ?? record.altitude),
    time: toDate(record.timestamp),
    seg: 0,
  };
}

function pickSession(sessions: ParsedSession[]): ParsedSession | undefined {
  return sessions.reduce<ParsedSession | undefined>((best, s) => {
    if (!best) return s;
    return (toNumber(s.total_timer_time) ?? 0) > (toNumber(best.total_timer_time) ?? 0) ? s : best;
  }, undefined);
}

function toSummary(session: ParsedSession | undefined): RideSummary | undefined {
  if (!session) return undefined;
  const mps = toNumber(session.enhanced_avg_speed ?? session.avg_speed);
  return {
    avgSpeedKmh: mps === undefined ? undefined : mps * 3.6,
    distanceM: toNumber(session.total_distance),
    // 只取 total_timer_time（字段 8）。total_elapsed_time（字段 7）含暂停，不能用。
    timerTimeS: toNumber(session.total_timer_time),
    ascentM: toNumber(session.total_ascent),
    startTime: toDate(session.start_time),
  };
}

/**
 * FIT 二进制 → 轨迹点、会话摘要。
 * fit-file-parser 6.2.12 已经按 profile 换算：经纬度是度，距离和海拔是米，时间是秒。
 */
export async function parseFit(buffer: ArrayBuffer): Promise<RideData> {
  let data: ParsedFit;
  try {
    data = await new FitParser().parseAsync(buffer);
  } catch {
    throw new ParseError('fit-corrupt');
  }
  const points: TrackPoint[] = [];
  let seg = 0;
  for (const record of data.records ?? []) {
    const p = toPoint(record);
    if (p) points.push({ ...p, seg });
    else seg++;
  }
  if (!hasTrack(points)) throw new ParseError('no-track');
  const summary = toSummary(pickSession(data.sessions ?? []));
  const local = toDate(data.activity?.local_timestamp);
  const utc = toDate(data.activity?.timestamp);
  const start = summary?.startTime ?? points[0].time;
  let localDate: string | undefined;
  if (local && utc && start) {
    const offset = local.getTime() - utc.getTime();
    if (Math.abs(offset) <= 14 * 3600000) {
      localDate = new Date(start.getTime() + offset).toISOString().slice(0, 10).replace(/-/g, '.');
    }
  }
  return { points, summary, localDate };
}
