import { longRideGpx } from './gpxBuilder';
import { describe, expect, it } from 'vitest';
import { parseGpx } from '../src/core/parseGpx';
import { ascentHysteresis, computeStats, haversineM } from '../src/core/stats';
import type { TrackPoint } from '../src/core/types';

const T0 = new Date('2026-12-05T02:00:00Z').getTime();
function pt(lat: number, lon: number, sec: number, ele?: number, seg = 0): TrackPoint {
  return { lat, lon, ele, time: new Date(T0 + sec * 1000), seg };
}

describe('ascentHysteresis', () => {
  it('上升超过死区才计入', () => {
    // 0 → 10（+10）→ 5（参考降到 5）→ 20（+15）
    expect(ascentHysteresis([0, 10, 5, 20])).toBe(25);
  });
  it('死区内的抖动不计入', () => {
    expect(ascentHysteresis([10, 11, 10.5, 11.5, 10])).toBe(0);
  });
});

describe('停车空档', () => {
  const M_PER_DEG = 111194.9;
  /** 沿正北方向前进 meters 米，在第 sec 秒 */
  function along(meters: number, sec: number): TrackPoint {
    return pt(31 + meters / M_PER_DEG, 119, sec);
  }

  it('空档只按骑完这段路程的时间折算', () => {
    // 正常每 15 秒 80 米；中间停了 300 秒，期间挪了 150 米（按两端算是 1.8 km/h）
    const points = [along(0, 0), along(80, 15), along(160, 30), along(310, 330), along(390, 345), along(470, 360)];
    const stats = computeStats({ points });
    const pace = haversineM(points[0], points[1]) / 15;
    const gap = haversineM(points[2], points[3]);
    expect(stats.movingTimeS).toBe(Math.round(60 + gap / pace));
    expect(stats.movingTimeS).toBeLessThan(120); // 按两端算速度会得到 360 秒
  });

  it('空档两端没动时不计入', () => {
    const points = [along(0, 0), along(80, 15), along(160, 30), along(160, 330), along(240, 345), along(320, 360)];
    expect(computeStats({ points }).movingTimeS).toBe(60);
  });

  it('信号丢失的长间隔照旧全额计入', () => {
    // 120 秒里骑了 640 米，速度和正常配速一样
    const points = [along(0, 0), along(80, 15), along(160, 30), along(800, 150), along(880, 165), along(960, 180)];
    expect(computeStats({ points }).movingTimeS).toBe(180);
  });

  it('没有正常骑行段可参照时退回只看速度', () => {
    // 两个间隔：10 秒没动，1000 秒骑了 2 km
    const points = [along(0, 0), along(0, 10), along(2000, 1010)];
    expect(computeStats({ points }).movingTimeS).toBe(1000);
  });

  it('连续记录的停车照旧按速度剔除', () => {
    // 每秒记录：60 秒骑行（6 m/s），600 秒停车，60 秒骑行
    const points: TrackPoint[] = [];
    let meters = 0;
    for (let s = 0; s <= 720; s++) {
      if (s > 0 && (s <= 60 || s > 660)) meters += 6;
      points.push(along(meters, s));
    }
    expect(computeStats({ points }).movingTimeS).toBe(120);
  });
});

describe('computeStats', () => {
  it('合成轨迹：距离、移动时间、均速、爬升', () => {
    // 两段各约 1 km，每段 120 秒；海拔 0 → 50 → 60
    const stats = computeStats({
      points: [pt(31, 119, 0, 0), pt(31.009, 119, 120, 50), pt(31.018, 119, 240, 60)],
    });
    expect(stats.distanceKm).toBeCloseTo(2.0, 2);
    expect(stats.movingTimeS).toBe(240);
    expect(stats.avgSpeedKmh).toBeCloseTo(30, 0);
    expect(stats.ascentM).toBe(60);
    expect(stats.startTime?.getTime()).toBe(T0);
  });

  it('速度低于 1 km/h 的时间段不计入用时', () => {
    const stats = computeStats({
      points: [pt(31, 119, 0), pt(31.009, 119, 120), pt(31.009, 119, 720), pt(31.018, 119, 840)],
    });
    expect(stats.movingTimeS).toBe(240);
    expect(stats.distanceKm).toBeCloseTo(2.0, 2);
  });

  it('跨段的间隔不计入距离和用时', () => {
    const stats = computeStats({
      points: [pt(31, 119, 0, undefined, 0), pt(31.009, 119, 120, undefined, 0), pt(31.5, 119.5, 600, undefined, 1), pt(31.509, 119.5, 720, undefined, 1)],
    });
    expect(stats.distanceKm).toBeCloseTo(2.0, 2);
    expect(stats.movingTimeS).toBe(240);
  });

  it('没有时间戳时用时和均速为 null', () => {
    const stats = computeStats({
      points: [
        { lat: 31, lon: 119, ele: 10, seg: 0 },
        { lat: 31.009, lon: 119, ele: 20, seg: 0 },
      ],
    });
    expect(stats.movingTimeS).toBeNull();
    expect(stats.avgSpeedKmh).toBeNull();
    expect(stats.ascentM).toBe(10);
    expect(stats.startTime).toBeNull();
  });

  it('没有海拔时爬升为 null', () => {
    const stats = computeStats({ points: [pt(31, 119, 0), pt(31.009, 119, 120)] });
    expect(stats.ascentM).toBeNull();
  });

  it('FIT 摘要优先于逐点计算', () => {
    const stats = computeStats({
      points: [pt(31, 119, 0, 0), pt(31.009, 119, 120, 50)],
      summary: { distanceM: 5000, timerTimeS: 600, ascentM: 30, startTime: new Date(T0 - 1000) },
    });
    expect(stats.distanceKm).toBe(5);
    expect(stats.movingTimeS).toBe(600);
    expect(stats.ascentM).toBe(30);
    expect(stats.startTime?.getTime()).toBe(T0 - 1000);
  });

  it('匀速爬坡 GPX 的距离、时间、均速和海拔', () => {
    const stats = computeStats(parseGpx(longRideGpx()));
    expect(stats.distanceKm).toBeCloseTo(66.72, 2);
    expect(stats.movingTimeS).toBe(12000);
    expect(stats.avgSpeedKmh).toBeCloseTo(20.0, 1);
    expect(stats.ascentM).toBeCloseTo(600, 0);
    expect(stats.startTime?.toISOString()).toBe('2025-01-01T00:00:00.000Z');
  });
});
