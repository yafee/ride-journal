import { describe, expect, it } from 'vitest';
import { buildRoute } from '../src/core/route';
import type { TrackPoint } from '../src/core/types';

function pt(lat: number, lon: number, seg = 0): TrackPoint {
  return { lat, lon, seg };
}

describe('buildRoute', () => {
  it('共线的点被抽掉，转角保留', () => {
    const points: TrackPoint[] = [];
    for (let i = 0; i <= 100; i++) points.push(pt(31 + i * 0.001, 119)); // 一条直线
    for (let i = 1; i <= 100; i++) points.push(pt(31.1, 119 + i * 0.001)); // 拐弯后的直线
    const route = buildRoute(points);
    expect(route.segments).toHaveLength(1);
    expect(route.segments[0]).toHaveLength(3);
    expect(route.segments[0][0][0]).toBeCloseTo(route.segments[0][1][0], 9); // 第一段是竖直线
    expect(route.segments[0][1][1]).toBeCloseTo(31.1, 9); // 转角在纬度 31.1
    expect(route.segments[0][2][1]).toBeCloseTo(31.1, 9); // 第二段是水平线
  });

  it('形状误差不超过容差', () => {
    const points: TrackPoint[] = [];
    for (let i = 0; i <= 400; i++) {
      points.push(pt(31 + i * 0.0005, 119 + 0.02 * Math.sin(i / 9)));
    }
    const route = buildRoute(points);
    const tol = Math.min(route.bbox.maxX - route.bbox.minX, route.bbox.maxY - route.bbox.minY) * 0.003;
    const simplified = route.segments[0];
    expect(simplified.length).toBeGreaterThanOrEqual(2);
    expect(simplified.length).toBeLessThan(points.length);
    // 每个原始点到简化折线的距离不超过容差
    const k = Math.cos((31.1 * Math.PI) / 180);
    for (const p of points) {
      const x = p.lon * k;
      const y = p.lat;
      let best = Infinity;
      for (let i = 1; i < simplified.length; i++) {
        const [ax, ay] = simplified[i - 1];
        const [bx, by] = simplified[i];
        const dx = bx - ax;
        const dy = by - ay;
        const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)));
        best = Math.min(best, Math.hypot(x - (ax + t * dx), y - (ay + t * dy)));
      }
      expect(best).toBeLessThanOrEqual(tol + 1e-12);
    }
  });

  it('按段分开', () => {
    const route = buildRoute([pt(31, 119, 0), pt(31.01, 119, 0), pt(31.5, 119.5, 1), pt(31.51, 119.5, 1)]);
    expect(route.segments).toHaveLength(2);
    expect(route.segments[0]).toHaveLength(2);
    expect(route.segments[1]).toHaveLength(2);
  });

  it('只有一个点的段被丢弃', () => {
    const route = buildRoute([pt(31, 119, 0), pt(31.01, 119, 0), pt(31.5, 119.5, 1)]);
    expect(route.segments).toHaveLength(1);
  });

  it('带出投影系数和首末原始点', () => {
    const points = [pt(31, 119), pt(31.01, 119.02), pt(31.5, 119.5, 1), pt(31.51, 119.5, 1)];
    const route = buildRoute(points);
    expect(route.k).toBeCloseTo(Math.cos((31.255 * Math.PI) / 180), 9);
    expect(route.first).toEqual({ lat: 31, lon: 119 });
    expect(route.last).toEqual({ lat: 31.51, lon: 119.5 });
  });

  it('空轨迹返回空折线', () => {
    const route = buildRoute([]);
    expect(route.segments).toHaveLength(0);
    expect(route.first).toEqual({ lat: 0, lon: 0 });
    expect(route.last).toEqual({ lat: 0, lon: 0 });
  });
});
