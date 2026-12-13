export interface GpxPoint {
  lat: number;
  lon: number;
  ele?: number;
  time?: string;
}

export function gpx(opts: { trkName?: string; segs: GpxPoint[][] }): string {
  const segs = opts.segs
    .map(
      (seg) =>
        '  <trkseg>\n' +
        seg
          .map(
            (p) =>
              `    <trkpt lat="${p.lat}" lon="${p.lon}">` +
              (p.ele !== undefined ? `<ele>${p.ele}</ele>` : '') +
              (p.time !== undefined ? `<time>${p.time}</time>` : '') +
              '</trkpt>',
          )
          .join('\n') +
        '\n  </trkseg>',
    )
    .join('\n');
  const name = opts.trkName !== undefined ? `<name>${opts.trkName}</name>` : '';
  return `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" xmlns="http://www.topografix.com/GPX/1/1">
 <trk>${name}
${segs}
 </trk>
</gpx>`;
}

/** 沿经线匀速向北，每 10 秒爬升 0.5 米。 */
export function longRideGpx() {
  const start = Date.UTC(2025, 0, 1);
  const points = Array.from({ length: 1201 }, (_, i) => ({
    lat: 30 + i * 0.0005,
    lon: 120,
    ele: 10 + i * 0.5,
    time: new Date(start + i * 10000).toISOString(),
  }));
  return gpx({ trkName: '户外骑行', segs: [points] });
}
