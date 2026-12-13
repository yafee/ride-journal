import { describe, expect, it } from 'vitest';
import { COUNTIES, FEATURES } from '../src/core/placesData';
import { findCounty, haversineKm, matchPlaces, nearestCounty, paddedBBox, pickWaypoints, type FeatureRow } from '../src/core/places';
import { buildSamplePoints } from '../src/core/sample';
import type { TrackPoint } from '../src/core/types';

function pt(lat: number, lon: number, seg = 0): TrackPoint {
  return { lat, lon, seg };
}

/** 南北向的直轨迹：纬度 30 起，每 0.01° 一个点（约 1.11 km），经度都是 119 */
function track(count: number): TrackPoint[] {
  return Array.from({ length: count }, (_, i) => pt(30 + i * 0.01, 119));
}

/** 轨迹以东 km 处的经度（纬度 lat 处） */
function east(km: number, lat: number): number {
  return 119 + km / (111.19 * Math.cos((lat * Math.PI) / 180));
}

function feature(name: string, lat: number, km: number, cat: string): FeatureRow {
  return [name, lat, east(km, lat), cat];
}

describe('地名库', () => {
  it('县区 2,895 条，名字非空，坐标在中国范围内', () => {
    expect(COUNTIES).toHaveLength(2895);
    for (const [name, lat, lon] of COUNTIES) {
      expect(name.length).toBeGreaterThan(0);
      expect(lat).toBeGreaterThan(18);
      expect(lat).toBeLessThan(54);
      expect(lon).toBeGreaterThan(73);
      expect(lon).toBeLessThan(135);
    }
  });

  it('地物 9,866 条，类别只有五种', () => {
    expect(FEATURES).toHaveLength(9866);
    expect([...new Set(FEATURES.map((f) => f[3]))].sort()).toEqual(['i', 'm', 'r', 's', 'w']);
  });

  it('繁体名已转简体，没有残留的日文汉字', () => {
    const names = [...COUNTIES.map((c) => c[0]), ...FEATURES.map((f) => f[0])];
    expect(names.some((n) => n.includes('広'))).toBe(false);
    expect(names).toContain('京杭大运河');
    expect(names).toContain('天安门广场');
    expect(names).toContain('白马镇');
  });
});

describe('findCounty', () => {
  it('已知坐标', () => {
    expect(findCounty(31.59, 119.03)).toBe('溧水县');
    expect(findCounty(39.95, 116.5)).toBe('朝阳区');
    expect(findCounty(30.21, 120.21)).toBe('滨江区');
  });

  it('重名时取最近的那个', () => {
    const kaifeng = nearestCounty(34.75, 114.31);
    expect(kaifeng?.name).toBe('鼓楼区');
    expect(kaifeng?.lat).toBeCloseTo(34.75376, 5);
    expect(kaifeng?.lon).toBeCloseTo(114.30587, 5);
    const nanjing = nearestCounty(32.05, 118.72);
    expect(nanjing?.name).toBe('鼓楼区');
    expect(nanjing?.lat).toBeCloseTo(32.05018, 5);
    expect(nanjing?.lon).toBeCloseTo(118.7244, 5);
  });

  it('超过 100 km 视为没匹配到', () => {
    expect(findCounty(0, 0)).toBeNull();
    expect(findCounty(30, 130)).toBeNull();
    expect(findCounty(31, 119, [['测试县', 31.001, 119.001]])).toBe('测试县');
    expect(findCounty(33, 119, [['测试县', 31.001, 119.001]])).toBeNull();
  });
});

describe('pickWaypoints', () => {
  const points = track(60);

  it('空轨迹没有地物', () => {
    expect(pickWaypoints([], '', '')).toEqual([]);
  });

  it('类别优先级高于距离：山排在河前面', () => {
    const picked = pickWaypoints(points, '', '', [feature('测试河', 30.1, 0.1, 'r'), feature('测试山', 30.2, 4, 'm')]);
    expect(picked.map((p) => p.name)).toEqual(['测试山', '测试河']);
  });

  it('距离阈值：山、水、岛 5 km，景区人文和河流 3 km', () => {
    expect(pickWaypoints(points, '', '', [feature('山', 30.1, 4.5, 'm')])).toHaveLength(1);
    expect(pickWaypoints(points, '', '', [feature('山', 30.1, 5.5, 'm')])).toHaveLength(0);
    expect(pickWaypoints(points, '', '', [feature('湖', 30.1, 4.5, 'w')])).toHaveLength(1);
    expect(pickWaypoints(points, '', '', [feature('岛', 30.1, 4.5, 'i')])).toHaveLength(1);
    expect(pickWaypoints(points, '', '', [feature('岛', 30.1, 5.5, 'i')])).toHaveLength(0);
    expect(pickWaypoints(points, '', '', [feature('景区', 30.1, 2.5, 's')])).toHaveLength(1);
    expect(pickWaypoints(points, '', '', [feature('景区', 30.1, 3.5, 's')])).toHaveLength(0);
    expect(pickWaypoints(points, '', '', [feature('河', 30.1, 2.5, 'r')])).toHaveLength(1);
    expect(pickWaypoints(points, '', '', [feature('河', 30.1, 3.5, 'r')])).toHaveLength(0);
  });

  it('沿轨迹里程相隔不到 5 km 的只留一个', () => {
    // 距离故意拉开：两个地物离轨迹一样远时，先后取决于浮点误差
    const near = pickWaypoints(points, '', '', [feature('甲山', 30, 0.3, 'm'), feature('乙山', 30.04, 0.8, 'm')]);
    expect(near.map((p) => p.name)).toEqual(['甲山']);
    const far = pickWaypoints(points, '', '', [feature('甲山', 30, 0.3, 'm'), feature('乙山', 30.06, 0.8, 'm')]);
    expect(far.map((p) => p.name)).toEqual(['甲山', '乙山']);
  });

  it('同名只取一个', () => {
    const picked = pickWaypoints(points, '', '', [feature('同名山', 30, 0.5, 'm'), feature('同名山', 30.2, 0.5, 'm')]);
    expect(picked).toHaveLength(1);
  });

  it('和起点、终点县区名相同的不画', () => {
    const features = [feature('溧水县', 30, 0.3, 'm'), feature('测试山', 30.2, 0.8, 'm')];
    expect(pickWaypoints(points, '溧水县', '', features).map((p) => p.name)).toEqual(['测试山']);
    expect(pickWaypoints(points, '', '溧水县', features).map((p) => p.name)).toEqual(['测试山']);
    expect(pickWaypoints(points, '', '', features).map((p) => p.name)).toEqual(['溧水县', '测试山']);
  });

  it('最多 3 个', () => {
    const features = [30, 30.1, 30.2, 30.3, 30.4].map((lat, i) => feature(`山${i}`, lat, 0.5, 'm'));
    expect(pickWaypoints(points, '', '', features)).toHaveLength(3);
  });

  it('沿途点保留库内地物坐标', () => {
    const [picked] = pickWaypoints(points, '', '', [feature('测试山', 30.1, 0.5, 'm')]);
    expect(picked.at).toEqual({ lat: 30.1, lon: east(0.5, 30.1) });
  });

  it('路线靠近岸线中段时，沿岸标湖名并优先于普通山名', () => {
    const localTrack = [pt(30, 119), pt(30.01, 119), pt(30.02, 119)];
    const shoreLat = 30.03;
    const picked = pickWaypoints(localTrack, '', '', [feature('测试山', 30, 0.5, 'm')], [
      ['测试湖', [shoreLat, 118.8, 30.2, 119.2], [[[shoreLat, 118.8], [shoreLat, 119.2], [30.2, 119.2], [30.2, 118.8]]]],
    ]);
    expect(picked).toEqual([{ name: '测试湖', at: { lat: shoreLat, lon: 119 } }]);
  });
});

describe('paddedBBox', () => {
  it('经度窗口按最大纬度换算：轨迹 lat 25–30 时北端 5 km 内不被漏掉', () => {
    const points = Array.from({ length: 501 }, (_, i) => pt(25 + i * 0.01, 119));
    const box = paddedBBox(points);
    expect(box.maxLat).toBeCloseTo(30.045, 9);
    // 北端 30° 处 4.99 km 的点必须在盒内；按平均纬度（27.5°）换算会把它漏掉
    expect(east(4.99, 30)).toBeLessThanOrEqual(box.maxLon);
    expect(east(4.99, 30)).toBeGreaterThan(119 + 0.045 / Math.cos((27.5 * Math.PI) / 180));
  });

  it('合成环线：离轨迹 5 km 内的地物都在盒内', () => {
    const points = buildSamplePoints();
    const box = paddedBBox(points);
    let checked = 0;
    for (const [name, lat, lon] of FEATURES) {
      let best = Infinity;
      for (const p of points) {
        const km = haversineKm(lat, lon, p.lat, p.lon);
        if (km < best) best = km;
      }
      if (best > 5) continue;
      checked++;
      const inside = lat >= box.minLat && lat <= box.maxLat && lon >= box.minLon && lon <= box.maxLon;
      expect(inside, `${name} 离轨迹 ${best.toFixed(2)} km，却被预筛漏掉`).toBe(true);
    }
    expect(checked).toBeGreaterThan(0);
  });
});

describe('matchPlaces', () => {
  it('空轨迹三项都空', () => {
    expect(matchPlaces({ points: [] })).toEqual({ start: '', end: '', waypoints: [] });
  });

  it('开放路线的起终点分别匹配最近区县', () => {
    const match = matchPlaces({ points: [pt(30.21, 120.21), pt(31.59, 119.03)] });
    expect(match.start).toBe('滨江区');
    expect(match.end).toBe('溧水县');
  });

  it('示例数据回归：滨江区一个标签，沿途是石牛山、白马湖、芝塘湖', () => {
    const match = matchPlaces({ points: buildSamplePoints() });
    expect(match.start).toBe('滨江区');
    expect(match.end).toBe('滨江区');
    expect(match.waypoints.map((p) => p.name)).toEqual(['石牛山', '白马湖', '芝塘湖']);
  });
});
