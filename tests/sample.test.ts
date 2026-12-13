import { describe, expect, it } from 'vitest';
import { formatAscent, formatDate, formatDistance, formatDuration, formatSpeed } from '../src/core/format';
import { buildSamplePoints } from '../src/core/sample';
import { computeStats } from '../src/core/stats';

describe('buildSamplePoints', () => {
  const stats = computeStats({ points: buildSamplePoints() });

  it('复现样张上的四个数', () => {
    expect(formatDistance(stats.distanceKm)).toBe('86.4');
    expect(formatDuration(stats.movingTimeS)).toBe('2:41:07');
    expect(formatSpeed(stats.avgSpeedKmh)).toBe('32.2');
    expect(formatAscent(stats.ascentM)).toBe('1,024');
  });

  it('开始时间是本地的 2026.12.06', () => {
    expect(stats.startTime).not.toBeNull();
    expect(formatDate(stats.startTime as Date)).toBe('2026.12.06');
  });

  it('每个点都有时间、海拔和段号', () => {
    const points = buildSamplePoints();
    expect(points.length).toBeGreaterThan(200);
    expect(points.every((p) => p.time instanceof Date && p.ele !== undefined && p.seg === 0)).toBe(true);
  });
});
