import { afterEach, expect, it, vi } from 'vitest';
import * as catalog from '../src/core/placeCatalog';
import { LAYOUTS } from '../src/render/layout';
import { drawPlaceLabels, type PlaceLabelStyle } from '../src/render/placeLabels';
import type { FittedRoute } from '../src/render/routeFit';

afterEach(() => { vi.restoreAllMocks(); });

const route: FittedRoute = {
  start: [100, 110], end: [900, 110], segments: [[[100, 110], [900, 110]]],
  anchors: [], bbox: { minX: 100, minY: 110, maxX: 900, maxY: 110 },
  project: ({ lat, lon }) => [lon, lat],
};

function render(illustrated: boolean, showNearby = true) {
  const fillText = vi.fn();
  const noop = () => {};
  const ctx = {
    fillText, measureText: () => ({ width: 65 }),
    save: noop, restore: noop, beginPath: noop, arc: noop, fill: noop, strokeText: noop,
  } as unknown as CanvasRenderingContext2D;
  const dot = { fill: 'black', ring: 'white', radius: 4 };
  const style: PlaceLabelStyle = {
    label: { family: 'sans-serif', size: 26, color: 'black' },
    labelOutline: 'white', adminColor: 'gray', dot, endMarker: dot, markerRadius: 12, lineWidth: 4,
    journal: illustrated ? { bounds: { x: 50, y: 30, w: 980, h: 1050 }, merged: false } : undefined,
  };
  drawPlaceLabels(ctx, LAYOUTS['3x4'], route, {
    start: '起点', end: '终点', waypoints: [], showNearby,
  }, style, []);
  return fillText.mock.calls.map(([name]) => name);
}

it('纸感和图文主题在空间充足时都显示最多 3 个市、6 个区县和 14 个乡镇', () => {
  const administrative: catalog.PlaceCatalog['administrative'] = [];
  for (let i = 0; i < 26; i++) {
    const y = 270 + Math.floor(i / 6) * 140, x = 110 + (i % 6) * 155;
    if (i < 4) administrative.push([i + '市', y, x, 'city']);
    else if (i < 11) administrative.push([i + '县', y, x, 'county']);
    else administrative.push([i + '镇', y, x, 'town']);
  }
  vi.spyOn(catalog, 'placeCatalog').mockReturnValue({ counties: [], features: [], shorelines: [], administrative });
  const names = render(false);
  expect(names.filter(name => name.endsWith('市'))).toHaveLength(3);
  expect(names.filter(name => name.endsWith('县'))).toHaveLength(6);
  expect(names.filter(name => name.endsWith('镇'))).toHaveLength(14);
  expect(render(true)).toEqual(names);
});

it('关闭周边地名时保留起终点，跳过地名库查询', () => {
  const lookup = vi.spyOn(catalog, 'placeCatalog');
  expect(render(false, false)).toEqual(['起点', '终点']);
  expect(render(true, false)).toEqual(['起点', '终点']);
  expect(lookup).not.toHaveBeenCalled();
});
