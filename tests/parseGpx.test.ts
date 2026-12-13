import { describe, expect, it } from 'vitest';
import { ParseError } from '../src/core/errors';
import { parseGpx } from '../src/core/parseGpx';
import { gpx } from './gpxBuilder';

function codeOf(fn: () => unknown): string {
  try {
    fn();
  } catch (error) {
    return error instanceof ParseError ? error.code : 'other';
  }
  return 'none';
}

describe('parseGpx', () => {
  it('解析带命名空间和 BOM 的 GPX', () => {
    const text =
      '\uFEFF' +
      gpx({
        trkName: '户外骑行',
        segs: [
          [
            { lat: 31.5, lon: 119.0, ele: 14.6, time: '2026-12-05T02:00:24Z' },
            { lat: 31.6, lon: 119.1, ele: 15.2, time: '2026-12-05T02:00:26Z' },
          ],
        ],
      });
    const data = parseGpx(text);
    expect(data.trackName).toBe('户外骑行');
    expect(data.points).toHaveLength(2);
    expect(data.points[0]).toMatchObject({ lat: 31.5, lon: 119, ele: 14.6, seg: 0 });
    expect(data.points[0].time?.toISOString()).toBe('2026-12-05T02:00:24.000Z');
  });

  it('每个 trkseg 一段', () => {
    const text = gpx({
      segs: [
        [
          { lat: 31, lon: 119 },
          { lat: 31.1, lon: 119.1 },
        ],
        [
          { lat: 31.2, lon: 119.2 },
          { lat: 31.3, lon: 119.3 },
        ],
      ],
    });
    expect(parseGpx(text).points.map((p) => p.seg)).toEqual([0, 0, 1, 1]);
  });

  it('没有时间戳时 time 为 undefined', () => {
    const text = gpx({
      segs: [
        [
          { lat: 31, lon: 119, ele: 10 },
          { lat: 31.1, lon: 119.1 },
        ],
      ],
    });
    const data = parseGpx(text);
    expect(data.points[0].time).toBeUndefined();
    expect(data.points[1].ele).toBeUndefined();
    expect(data.trackName).toBeUndefined();
  });

  it('没有 trkpt 时回退到 rtept', () => {
    const text = `<?xml version="1.0"?>
<gpx version="1.1" xmlns="http://www.topografix.com/GPX/1/1">
 <rte><rtept lat="31" lon="119"/><rtept lat="31.1" lon="119.1"/></rte>
</gpx>`;
    const data = parseGpx(text);
    expect(data.points).toHaveLength(2);
    expect(data.points.every((p) => p.seg === 0)).toBe(true);
  });

  it('带前缀的命名空间也能取到点', () => {
    const text = `<?xml version="1.0"?>
<g:gpx version="1.1" xmlns:g="http://www.topografix.com/GPX/1/1">
 <g:trk><g:trkseg><g:trkpt lat="31" lon="119"/><g:trkpt lat="31.1" lon="119.1"/></g:trkseg></g:trk>
</g:gpx>`;
    expect(parseGpx(text).points).toHaveLength(2);
  });

  it('XML 损坏报 gpx-corrupt', () => {
    expect(codeOf(() => parseGpx('<gpx><trk>'))).toBe('gpx-corrupt');
  });

  it('轨迹点不足 2 个报 no-track', () => {
    const text = gpx({ segs: [[{ lat: 31, lon: 119 }]] });
    expect(codeOf(() => parseGpx(text))).toBe('no-track');
  });
});
