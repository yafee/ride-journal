import { ascentHysteresis, haversineM } from './stats';
import type { TrackPoint } from './types';

// 样张上的四个数：86.4 km、2:41:07、32.2 km/h、1,024 m
const TARGET_DISTANCE_M = 86400;
const TARGET_MOVING_S = 9667;
const TARGET_ASCENT_M = 1024;
const START = new Date(2026, 11, 6, 10, 0, 0); // 本地时间 2026.12.06 10:00
const ORIGIN = { lat: 30, lon: 120 };
const METERS_PER_DEGREE = 111195;

function mulberry32(seed: number): () => number {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function catmullRom(p0: number, p1: number, p2: number, p3: number, t: number): number {
  const t2 = t * t;
  const t3 = t2 * t;
  return 0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
}

/** 样张 themes.html 里 buildRoute 的控制点和噪声，产出归一化的二维折线 */
function baseLoop(): number[][] {
  const wp = [
    [0.8, 0.07], [1.08, 0.05], [1.36, 0.1], [1.55, 0.24], [1.52, 0.42], [1.6, 0.58], [1.5, 0.74],
    [1.3, 0.8], [1.12, 0.92], [0.88, 0.95], [0.66, 0.88], [0.44, 0.93], [0.22, 0.84], [0.08, 0.68],
    [0.14, 0.5], [0.05, 0.33], [0.16, 0.17], [0.36, 0.12], [0.52, 0.2], [0.66, 0.1],
  ];
  const n = wp.length;
  const pts: number[][] = [];
  for (let i = 0; i < n; i++) {
    const p0 = wp[(i - 1 + n) % n];
    const p1 = wp[i];
    const p2 = wp[(i + 1) % n];
    const p3 = wp[(i + 2) % n];
    for (let k = 0; k < 14; k++) {
      const t = k / 14;
      pts.push([catmullRom(p0[0], p1[0], p2[0], p3[0], t), catmullRom(p0[1], p1[1], p2[1], p3[1], t)]);
    }
  }
  const rnd = mulberry32(11);
  let ox = 0;
  let oy = 0;
  for (const p of pts) {
    ox = ox * 0.86 + (rnd() - 0.5) * 0.012;
    oy = oy * 0.86 + (rnd() - 0.5) * 0.012;
    p[0] += ox;
    p[1] += oy;
  }
  return pts;
}

function toLatLon(loop: number[][], scale: number): { lat: number; lon: number }[] {
  const kx = scale / Math.cos((ORIGIN.lat * Math.PI) / 180);
  // 样张的 y 向下为正；卡片改成北在上，所以用 1 − y 换算，示例画出来的形状才和样张一致
  return loop.map(([x, y]) => ({ lat: ORIGIN.lat + (1 - y) * scale, lon: ORIGIN.lon + x * kx }));
}

function pathLengthM(coords: { lat: number; lon: number }[]): number {
  let sum = 0;
  for (let i = 1; i < coords.length; i++) {
    sum += haversineM({ ...coords[i - 1], seg: 0 }, { ...coords[i], seg: 0 });
  }
  return sum;
}

function profile(u: number): number {
  const tau = Math.PI * 2;
  return Math.sin(tau * 3 * u) + 0.6 * Math.sin(tau * 7 * u + 1) + 0.3 * Math.sin(tau * 13 * u + 2);
}

/**
 * 内置示例轨迹：把样张的控制点换算成经纬度，合成匀速时间戳和平滑起伏的海拔，
 * 让统计管线算出 86.4 km / 2:41:07 / 32.2 km/h / 1,024 m。
 */
export function buildSamplePoints(): TrackPoint[] {
  const loop = baseLoop();

  // 比例尺：让整条折线的长度落在目标距离上（haversine 长度对比例尺近似线性，迭代两次即可）
  let scale = TARGET_DISTANCE_M / (pathLengthM(toLatLon(loop, 1)) * METERS_PER_DEGREE);
  for (let i = 0; i < 2; i++) {
    scale *= TARGET_DISTANCE_M / pathLengthM(toLatLon(loop, scale));
  }
  const coords = toLatLon(loop, scale);

  // 匀速时间戳：总用时正好是目标移动时间
  const cumulative: number[] = [0];
  for (let i = 1; i < coords.length; i++) {
    cumulative.push(cumulative[i - 1] + haversineM({ ...coords[i - 1], seg: 0 }, { ...coords[i], seg: 0 }));
  }
  const total = cumulative[cumulative.length - 1];
  const fractions = cumulative.map((d) => d / total);
  const startMs = START.getTime();

  // 海拔：平滑起伏，振幅按死区爬升的结果反推
  const shape = fractions.map(profile);
  let amplitude = TARGET_ASCENT_M / 7.6;
  for (let i = 0; i < 12; i++) {
    const gain = ascentHysteresis(shape.map((s) => 14 + s * amplitude));
    if (Math.abs(gain - TARGET_ASCENT_M) < 0.01) break;
    amplitude *= TARGET_ASCENT_M / gain;
  }

  return coords.map((c, i) => ({
    lat: c.lat,
    lon: c.lon,
    ele: 14 + shape[i] * amplitude,
    time: new Date(startMs + Math.round(fractions[i] * TARGET_MOVING_S * 1000)),
    seg: 0,
  }));
}
