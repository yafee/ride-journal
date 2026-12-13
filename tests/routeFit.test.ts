import { describe, expect, it } from 'vitest';
import { buildRoute, type RoutePath } from '../src/core/route';
import type { LatLon, TrackPoint } from '../src/core/types';
import { LAYOUTS, type Rect } from '../src/render/layout';
import { fitRoute } from '../src/render/routeFit';

const RECT: Rect = { x: 100, y: 50, w: 800, h: 500 };

function pt(lat: number, lon: number, seg = 0): TrackPoint {
  return { lat, lon, seg };
}

/** 和 fitRoute 同一套换算：经度大 → x 大，纬度大 → y 小（北在上） */
function project(route: RoutePath, p: LatLon): [number, number] {
  const { bbox, k } = route;
  const bw = bbox.maxX - bbox.minX;
  const bh = bbox.maxY - bbox.minY;
  const scale = Math.min(RECT.w / bw, RECT.h / bh);
  const ox = RECT.x + (RECT.w - bw * scale) / 2;
  const oy = RECT.y + (RECT.h - bh * scale) / 2;
  return [ox + (p.lon * k - bbox.minX) * scale, oy + (bbox.maxY - p.lat) * scale];
}

function expectPoint(actual: [number, number], expected: [number, number]): void {
  expect(actual[0]).toBeCloseTo(expected[0], 6);
  expect(actual[1]).toBeCloseTo(expected[1], 6);
}

describe('fitRoute', () => {
  // 起点在西南、终点在东北，中间拐一个弯
  const points = [pt(31, 119), pt(31.05, 119.1), pt(31.2, 119.1), pt(31.25, 119.4)];
  const route = buildRoute(points);

  it('起点、终点是第一个、最后一个原始轨迹点', () => {
    const fitted = fitRoute(route, RECT, [route.first, route.last]);
    expectPoint(fitted.start, project(route, route.first));
    expectPoint(fitted.end, project(route, route.last));
  });

  it('北在上、东在右', () => {
    const fitted = fitRoute(route, RECT, [route.first, route.last]);
    expect(fitted.start[1]).toBeGreaterThan(fitted.end[1]); // 起点纬度低，画在下面
    expect(fitted.start[0]).toBeLessThan(fitted.end[0]);
    // 最北的点是终点：它落在包围盒顶边
    expect(fitted.bbox.minY).toBeCloseTo(project(route, { lat: 31.25, lon: 119 })[1], 6);
    // 起点和终点都在路线区域内
    for (const [x, y] of [fitted.start, fitted.end]) {
      expect(x).toBeGreaterThanOrEqual(RECT.x);
      expect(x).toBeLessThanOrEqual(RECT.x + RECT.w);
      expect(y).toBeGreaterThanOrEqual(RECT.y);
      expect(y).toBeLessThanOrEqual(RECT.y + RECT.h);
    }
  });

  it('沿途锚点按同一个映射换算', () => {
    const a: LatLon = { lat: 31.2, lon: 119.1 };
    const b: LatLon = { lat: 31.1, lon: 119.3 };
    const fitted = fitRoute(route, RECT, [route.first, route.last, a, b]);
    expect(fitted.anchors).toHaveLength(2);
    expectPoint(fitted.anchors[0], project(route, a));
    expectPoint(fitted.anchors[1], project(route, b));
  });

  it('周边地名可以投影到居中路线区外的画布空间', () => {
    const outside = { lat: 31.27, lon: 119.2 };
    for (const layout of Object.values(LAYOUTS)) {
      const fitted = fitRoute(route, layout.route, [route.first, route.last]);
      const point = fitted.project?.(outside);
      expect(point).toBeDefined();
      expect(point?.[1]).toBeLessThan(fitted.bbox.minY);
      expect(point?.[1]).toBeGreaterThan(0);
      expect((fitted.bbox.minX + fitted.bbox.maxX) / 2).toBeCloseTo(layout.w / 2);
      expect((fitted.bbox.minY + fitted.bbox.maxY) / 2).toBeCloseTo(layout.h / 2);
    }
  });

  it('路线范围外的地物保留其方位和比例，并放在路线区域内', () => {
    const outside = { lat: 31.3, lon: 118.95 };
    const fitted = fitRoute(route, RECT, [route.first, route.last, outside]);
    const [x, y] = fitted.anchors[0];
    expect(x).toBeGreaterThan(RECT.x);
    expect(x).toBeLessThan(fitted.bbox.minX);
    expect(y).toBeGreaterThan(RECT.y);
    expect(y).toBeLessThan(fitted.bbox.minY);
    const scale = (fitted.start[1] - fitted.end[1]) / (route.last.lat - route.first.lat);
    expectPoint([x, y], [
      fitted.start[0] + (outside.lon - route.first.lon) * route.k * scale,
      fitted.start[1] - (outside.lat - route.first.lat) * scale,
    ]);
  });

  it('首段被丢掉时，起点仍落在原始点上', () => {
    const p = [pt(31, 119, 0), pt(31.5, 119.5, 1), pt(31.51, 119.5, 1)];
    const r = buildRoute(p);
    expect(r.segments).toHaveLength(1);
    const fitted = fitRoute(r, RECT, [r.first, r.last]);
    // 折线的第一个顶点在第二个原始点上，不是起点
    expectPoint(fitted.segments[0][0] as [number, number], project(r, p[1]));
    expectPoint(fitted.start, project(r, r.first));
    expect(fitted.start[1]).not.toBeCloseTo(fitted.segments[0][0][1], 3);
  });

  it('空轨迹：标记落在路线区域中心', () => {
    const fitted = fitRoute(buildRoute([]), RECT, []);
    expect(fitted.segments).toEqual([]);
    expect(fitted.start).toEqual([500, 300]);
    expect(fitted.end).toEqual([500, 300]);
    expect(fitted.anchors).toEqual([]);
  });
});
