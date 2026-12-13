import { describe, expect, it } from 'vitest';
import { ParseError } from '../src/core/errors';
import { parseRide } from '../src/core/parse';
import { buildFit, toArrayBuffer } from './fitBuilder';
import { gpx, longRideGpx } from './gpxBuilder';

const START = new Date('2026-12-05T02:00:24Z');

async function codeOf(promise: Promise<unknown>): Promise<string> {
  try {
    await promise;
  } catch (error) {
    return error instanceof ParseError ? error.code : 'other';
  }
  return 'none';
}

function bytesOf(text: string): ArrayBuffer {
  return new TextEncoder().encode(text).buffer as ArrayBuffer;
}

describe('parseRide', () => {
  it('文件头是 .FIT 时走 FIT', async () => {
    const bytes = buildFit(
      [{ startTime: START, timerTimeS: 60, distanceM: 500, ascentM: 3 }],
      [
        { time: START, lat: 31, lon: 119, ele: 10 },
        { time: new Date(START.getTime() + 1000), lat: 31.001, lon: 119.001, ele: 11 },
      ],
    );
    const data = await parseRide(toArrayBuffer(bytes), 'ride.bin');
    expect(data.summary?.timerTimeS).toBe(60);
  });

  it('GPX 文本走 GPX', async () => {
    const text = gpx({
      trkName: '测试',
      segs: [
        [
          { lat: 31, lon: 119 },
          { lat: 31.1, lon: 119.1 },
        ],
      ],
    });
    const data = await parseRide(bytesOf(text), 'ride.gpx');
    expect(data.trackName).toBe('测试');
  });

  it('随机二进制报 unsupported', async () => {
    const bytes = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01]);
    expect(await codeOf(parseRide(toArrayBuffer(bytes), 'photo.jpg'))).toBe('unsupported');
  });

  it('扩展名是 .gpx 的坏 XML 报 gpx-corrupt', async () => {
    expect(await codeOf(parseRide(bytesOf('<gpx><trk>'), 'ride.gpx'))).toBe('gpx-corrupt');
  });

  it('扩展名是 .fit 但文件头不对时报 fit-corrupt', async () => {
    expect(await codeOf(parseRide(bytesOf('<gpx><trk>'), 'ride.fit'))).toBe('fit-corrupt');
  });

  it('导入含时间和海拔的长轨迹', async () => {
    const data = await parseRide(bytesOf(longRideGpx()), 'ride.gpx');
    expect(data.points).toHaveLength(1201);
    expect(data.trackName).toBe('户外骑行');
    expect(data.points.at(-1)?.ele).toBe(610);
  });
});
