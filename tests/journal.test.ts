import { describe, expect, it } from 'vitest';
import { formatDuration, weekdayAbbr } from '../src/core/format';
import { parseGpx } from '../src/core/parseGpx';
import { matchPlaces } from '../src/core/places';
import { buildRoute } from '../src/core/route';
import { computeStats } from '../src/core/stats';
import type { TrackPoint } from '../src/core/types';
import { JOURNAL, journalProfile } from '../src/render/journal';
import { fitLabel } from '../src/render/labelFit';
import { fitRoute } from '../src/render/routeFit';
import { journalTitle, journalValue } from '../src/render/themes/journal';
import { gpx } from './gpxBuilder';

const pt = (lat: number, lon: number, seg = 0) => ({ lat, lon, seg });
function project(points: TrackPoint[]) {
  const route = buildRoute(points, JOURNAL.route);
  return fitRoute(route, JOURNAL.route, [route.first, route.last, pt(-60, 40)], false);
}

describe('手账轨迹', () => {
  it('纯横、纯竖都居中，远处地名不改变比例', () => {
    const horizontal = project([pt(31, 119), pt(31, 120)]);
    expect(horizontal.start).toEqual([106, 748]);
    expect(horizontal.end[0]).toBeCloseTo(974);
    expect(horizontal.anchors[0][0]).toBeLessThan(0);
    const vertical = project([pt(31, 119), pt(32, 119)]);
    expect(vertical.start).toEqual([540, 1036]);
    expect(vertical.end).toEqual([540, 460]);
  });

  it('跨日期变更线时折点和标注共用展开后的经度', () => {
    const route = project([pt(0, 179), pt(0.5, 180), pt(0, -179)]);
    expect(route.project!(pt(0, -180))[0]).toBeCloseTo(540);
    expect(route.segments[0][1][0]).toBeCloseTo(540);
    expect(route.end[0]).toBeCloseTo(974);
  });

  it('坐标异常时分段，统计不跨段', () => {
    const ride = parseGpx(gpx({ segs: [[pt(0, 0), pt(0, 0.01), pt(91, 0), pt(1, 0), pt(NaN, 0), pt(2, 0), pt(2, 0.01)]] }));
    expect(project(ride.points).segments).toHaveLength(2);
    expect(computeStats(ride).distanceKm).toBeCloseTo(2.224, 2);
  });

  it('孤立点、重合点和没有有效线段的记录都不导出', () => {
    const a = pt(31, 119);
    for (const segs of [[[a]], [[a, a]], [[a], [pt(32, 120)]]]) {
      expect(() => parseGpx(gpx({ segs }))).toThrow('缺少有效骑行轨迹');
    }
  });

  it('地名无处避让时隐藏，原版仍允许描边覆盖', () => {
    const input = {
      anchor: [50, 50] as [number, number], width: 30, height: 12,
      rect: { x: 0, y: 0, w: 100, h: 100 }, gap: 5, placed: [],
      segments: [[[0, 50], [100, 50]]], lineWidth: 100,
    };
    expect(fitLabel(input)?.overTrack).toBe(true);
    expect(fitLabel({ ...input, strict: true })).toBeNull();
  });
});

describe('旅行手账排版', () => {
  const measure = (s: string, size: number) => Array.from(s).length * size;
  it('短题、双行、超长标题都给印章留位，省略号不拆代理对', () => {
    expect(journalTitle('环巢湖', measure)).toEqual({ lines: ['环巢湖'], size: 136 });
    expect(journalTitle('骑行去看一场日落', measure).lines).toEqual(['骑行去看', '一场日落']);
    const { lines, size } = journalTitle('🚲'.repeat(20), measure);
    expect(lines).toEqual(['🚲'.repeat(7), '🚲'.repeat(5) + '…']);
    expect(measure(lines[1], size) + 56).toBeLessThanOrEqual(JOURNAL.title.width);
  });

  it('长值先缩小，仍不够再移单位，零值与缺失值分别处理', () => {
    const number = (s: string, size: number) => measure(s, size) * 0.55;
    expect(journalValue('154.5', 'km', 92, 266, number).below).toBe(false);
    expect(journalValue('1000.0', 'km', 92, 250, number)).toEqual({ size: 69, below: true, suffix: 'km' });
    expect(journalValue('0', 'm', 54, 156, number).suffix).toBe('m');
    expect(journalValue('—', 'km/h', 54, 242, number).suffix).toBe('');
    expect(formatDuration(97509)).toBe('27:05:09');
  });

  it('保留记录中的时区日历日，优先摘要均速，不混用距离与用时', () => {
    const ride = parseGpx(gpx({ segs: [[{ ...pt(31, 119), time: '2026-10-06T01:00:00+08:00' }, pt(31, 120)]] }));
    expect(ride.localDate).toBe('2026.10.06');
    expect(weekdayAbbr(ride.localDate!)).toBe('TUE');
    expect(computeStats({ ...ride, summary: { avgSpeedKmh: 24.4 } }).avgSpeedKmh).toBe(24.4);
    expect(computeStats({ ...ride, summary: { timerTimeS: 99 } }).avgSpeedKmh).toBeNull();
    expect(computeStats({ ...ride, summary: { timerTimeS: 0, distanceM: 50 } }).avgSpeedKmh).toBeNull();
  });

  it('另一城市的开放路线保留原名，不显示巢湖副标题', () => {
    const ride = parseGpx(gpx({ trkName: '户外骑行', segs: [[pt(30.2, 120.2), pt(30.3, 120.3)]] }));
    const profile = journalProfile(ride.trackName!, matchPlaces(ride), buildRoute(ride.points));
    expect(profile).toEqual({ title: '户外骑行', subtitle: '' });
    const { start, end } = project(ride.points);
    expect(Math.hypot(start[0] - end[0], start[1] - end[1])).toBeGreaterThan(24);
  });
});
