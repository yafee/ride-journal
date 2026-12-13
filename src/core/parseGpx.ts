import { hasTrack } from './route';
import { ParseError } from './errors';
import type { RideData, TrackPoint } from './types';

function childText(el: Element, localName: string): string | null {
  for (const child of Array.from(el.children)) {
    if (child.localName === localName) return child.textContent?.trim() ?? null;
  }
  return null;
}

function toNumber(value: string | null): number | undefined {
  if (value === null || value.trim() === '') return undefined;
  const n = Number(value);
  return Number.isFinite(n) ? n : undefined;
}

function toPoint(el: Element, seg: number): TrackPoint | null {
  const lat = toNumber(el.getAttribute('lat'));
  const lon = toNumber(el.getAttribute('lon'));
  if (lat === undefined || lon === undefined || Math.abs(lat) > 90 || Math.abs(lon) > 180) return null;
  const timeText = childText(el, 'time');
  const parsed = timeText ? new Date(timeText) : undefined;
  return {
    lat,
    lon,
    ele: toNumber(childText(el, 'ele')),
    time: parsed && !Number.isNaN(parsed.getTime()) ? parsed : undefined,
    seg,
  };
}

function byLocalName(doc: Document, localName: string): Element[] {
  return Array.from(doc.getElementsByTagNameNS('*', localName));
}

/** GPX 文本 → 轨迹点、轨迹名。每个 trkseg 一段，跨 trk 继续编号。 */
export function parseGpx(text: string): RideData {
  const doc = new DOMParser().parseFromString(text, 'application/xml');
  if (doc.getElementsByTagName('parsererror').length > 0) throw new ParseError('gpx-corrupt');

  const points: TrackPoint[] = [];
  let seg = 0;
  let localDate: string | undefined;
  let hasTime = false;
  function append(parent: Document | Element, tag: string): void {
    for (const el of Array.from(parent.getElementsByTagNameNS('*', tag))) {
      const p = toPoint(el, seg);
      if (!p) {
        seg++;
        continue;
      }
      if (!hasTime && p.time) {
        hasTime = true;
        const text = childText(el, 'time') ?? '';
        if (/^\d{4}-\d{2}-\d{2}T/.test(text) && !/Z$/i.test(text)) localDate = text.slice(0, 10).replace(/-/g, '.');
      }
      points.push(p);
    }
    seg++;
  }
  for (const track of byLocalName(doc, 'trkseg')) append(track, 'trkpt');
  if (!points.length) {
    const routes = byLocalName(doc, 'rte');
    for (const route of routes.length ? routes : [doc]) append(route, 'rtept');
  }
  if (!hasTrack(points)) throw new ParseError('no-track');

  const trk = byLocalName(doc, 'trk')[0] ?? byLocalName(doc, 'rte')[0];
  const trackName = trk ? (childText(trk, 'name') ?? undefined) : undefined;
  return { points, trackName, localDate };
}
