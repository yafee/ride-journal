import { describe, expect, it } from 'vitest';
import { ParseError } from '../src/core/errors';
import { parseFit } from '../src/core/parseFit';
import { buildFit, toArrayBuffer, type FitRecord, type FitSession } from './fitBuilder';

const START = new Date('2026-12-05T02:00:24Z');
const SESSION: FitSession = { startTime: START, timerTimeS: 9667, distanceM: 86400, ascentM: 1024 };
const RECORDS: FitRecord[] = [
  { time: START, lat: 31.5, lon: 119.0, ele: 14.6 },
  { time: new Date(START.getTime() + 60_000), lat: 31.51, lon: 119.01, ele: 15.2 },
  { time: new Date(START.getTime() + 120_000), lat: 31.52, lon: 119.02, ele: 16.8 },
];

async function codeOf(promise: Promise<unknown>): Promise<string> {
  try {
    await promise;
  } catch (error) {
    return error instanceof ParseError ? error.code : 'other';
  }
  return 'none';
}

describe('parseFit', () => {
  it('编码器往返：轨迹点和会话摘要', async () => {
    const data = await parseFit(toArrayBuffer(buildFit([SESSION], RECORDS)));
    expect(data.points).toHaveLength(3);
    expect(data.points[0].lat).toBeCloseTo(31.5, 6);
    expect(data.points[0].lon).toBeCloseTo(119.0, 6);
    expect(data.points[2].ele).toBeCloseTo(16.8, 1);
    expect(data.points[1].time?.getTime()).toBe(START.getTime() + 60_000);
    expect(data.points.every((p) => p.seg === 0)).toBe(true);
    expect(data.summary?.distanceM).toBeCloseTo(86400, 1);
    expect(data.summary?.timerTimeS).toBe(9667);
    expect(data.summary?.ascentM).toBe(1024);
    expect(data.summary?.startTime?.getTime()).toBe(START.getTime());
    expect(data.trackName).toBeUndefined();
  });

  it('多个 session 时取 total_timer_time 最大的', async () => {
    const short: FitSession = { startTime: START, timerTimeS: 120, distanceM: 1000, ascentM: 5 };
    const long: FitSession = { startTime: START, timerTimeS: 3600, distanceM: 20000, ascentM: 50 };
    const data = await parseFit(toArrayBuffer(buildFit([short, long], RECORDS)));
    expect(data.summary?.timerTimeS).toBe(3600);
    expect(data.summary?.distanceM).toBeCloseTo(20000, 1);
  });

  it('损坏的 FIT 报 fit-corrupt', async () => {
    const bytes = new Uint8Array(64);
    bytes.set([0x2e, 0x46, 0x49, 0x54], 8);
    for (let i = 12; i < bytes.length; i++) bytes[i] = (i * 37) % 251;
    expect(await codeOf(parseFit(toArrayBuffer(bytes)))).toBe('fit-corrupt');
  });

  it('没有轨迹点报 no-track', async () => {
    expect(await codeOf(parseFit(toArrayBuffer(buildFit([SESSION], []))))).toBe('no-track');
  });
});
