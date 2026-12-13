import type { LatLon } from './types';

type Coordinate = readonly [lat: number, lon: number];

export type LakeShoreline = readonly [
  name: string,
  bounds: readonly [minLat: number, minLon: number, maxLat: number, maxLon: number],
  rings: readonly (readonly Coordinate[])[],
];

/** 局部等距近似。轨迹与岸线只在几公里的匹配范围内比较距离。 */
export function nearestShoreline(point: LatLon, rings: LakeShoreline[2]): { km: number; at: LatLon } | null {
  const lonScale = Math.cos(point.lat * Math.PI / 180);
  let bestSquared = Infinity;
  let bestLat = point.lat;
  let bestLon = point.lon;
  for (const ring of rings) {
    if (ring.length === 0) continue;
    let [previousLat, previousLon] = ring[ring.length - 1];
    for (const [lat, lon] of ring) {
      const x = (previousLon - point.lon) * lonScale;
      const y = previousLat - point.lat;
      const dx = (lon - previousLon) * lonScale;
      const dy = lat - previousLat;
      const lengthSquared = dx * dx + dy * dy;
      const fraction = lengthSquared > 0 ? Math.max(0, Math.min(1, -(x * dx + y * dy) / lengthSquared)) : 0;
      const closestX = x + fraction * dx;
      const closestY = y + fraction * dy;
      const squared = closestX * closestX + closestY * closestY;
      if (squared < bestSquared) {
        bestSquared = squared;
        bestLat = previousLat + fraction * (lat - previousLat);
        bestLon = previousLon + fraction * (lon - previousLon);
      }
      previousLat = lat;
      previousLon = lon;
    }
  }
  if (!Number.isFinite(bestSquared)) return null;
  return { km: Math.sqrt(bestSquared) * Math.PI * 6371 / 180, at: { lat: bestLat, lon: bestLon } };
}
