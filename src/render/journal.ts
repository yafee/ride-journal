import chaohuUrl from '../assets/chaohu.jpg?inline';
import touringUrl from '../assets/touring.svg?inline';
import miniVeloUrl from '../assets/mini-velo.svg?inline';
import { placeCatalog } from '../core/placeCatalog';
import type { RoutePath } from '../core/route';
import type { PlaceMatch } from '../core/places';
import { F } from './fontFamilies';

export const JOURNAL = {
  paper: '#F8EFDF', ink: '#201D19', red: '#D94326',
  song: '"Noto Serif SC", "Source Han Serif SC", "Noto Serif CJK SC", ' + F.song,
  serif: F.playfair, figures: '"Journal Figures", ' + F.playfair, mono: F.mono,
  title: { x: 60, y: 244, width: 465, size: 136, seal: 44, gap: 12 },
  art: { x: 536, y: 88, w: 524, h: 302 },
  route: { x: 106, y: 460, w: 868, h: 576 },
  labels: { x: 48, y: 328, w: 984, h: 780 },
  divider: 1146,
  columns: [
    { label: '距离', field: 'distance', unit: 'km', x: 62, width: 266, size: 92 },
    { label: '用时', field: 'time', unit: '', x: 346, width: 236, size: 54 },
    { label: '均速', field: 'speed', unit: 'km/h', x: 602, width: 242, size: 54 },
    { label: '爬升', field: 'ascent', unit: 'm', x: 862, width: 156, size: 54 },
  ],
} as const;

export const SERIES = [
  { id: 'classic', name: '经典' },
  { id: 'etch', name: '复古版画' },
  { id: 'mini-etch', name: '小轮版画' },
  { id: 'screen', name: '彩色丝印' },
] as const;

export interface JournalStyle {
  id: string;
  name: string;
  url: string;
  series: typeof SERIES[number]['id'];
  scene?: string;
  fade: boolean;
}

const files = import.meta.glob<string>('../assets/rides/*.jpg', { eager: true, query: '?inline', import: 'default' });
const scenes = [
  ['lake', '环湖骑行'], ['climb', '山地爬坡'], ['city', '城市穿行'],
  ['coast', '滨海公路'], ['fields', '乡野田园'], ['forest', '森林穿越'],
];

export const JOURNAL_STYLES: JournalStyle[] = [
  { series: 'classic', id: 'sunset', name: '湖畔落日', url: chaohuUrl, fade: true },
  { series: 'classic', id: 'touring', name: '复古自行车', url: touringUrl, fade: false },
  { series: 'classic', id: 'mini-velo', name: '小轮公路车', url: miniVeloUrl, fade: false },
];
for (const { id: series } of SERIES) {
  if (series === 'classic') continue;
  for (const [scene, name] of scenes) {
    const id = series + '-' + scene;
    JOURNAL_STYLES.push({ id, name, series, scene, url: files['../assets/rides/' + id + '.jpg'], fade: true });
  }
}

/** 只用导入时的真实匹配结果识别线路，不从闭环形状或可编辑的地名猜测。 */
export function journalProfile(name: string, match: PlaceMatch, route: RoutePath) {
  const features = new Set(match.waypoints.map(w => w.name));
  const { bbox, k, first, last } = route;
  const lake = placeCatalog().shorelines.find(([name]) => name === '巢湖');
  const coversLake = lake && lake[1].every((bound, i) => {
    const value = [bbox.minY, bbox.minX / k, bbox.maxY, bbox.maxX / k][i];
    // 简化岸线与道路不会完全重合，允许约 1 公里的差异。
    return i < 2 ? value <= bound + 0.01 : value >= bound - 0.01;
  });
  // 必须实际经过湖畔、丰乐河和兆河，且在离线巢湖岸线的东西南北四侧都有记录。
  const aroundLake = ['巢湖', '丰乐河', '兆河'].every(n => features.has(n))
    && coversLake && Math.hypot(first.lat - last.lat, (first.lon - last.lon) * k) < 0.01;
  const generic = ['', '户外骑行', '骑行', '骑行记录'].includes(name.trim());
  const title = generic && aroundLake ? '环巢湖' : name.trim() || '骑行';
  return { title, subtitle: features.has('巢湖') ? 'LAKE CHAOHU' : '' };
}

type Art = HTMLCanvasElement | HTMLImageElement | null;
export type EtchTone = 'warm' | 'original';

export function isEtching(series: JournalStyle['series'] | undefined): boolean {
  return series === 'etch' || series === 'mini-etch';
}

// 用两种油墨的覆盖率代替原图底纸。红绿差分离朱红，剩余的明暗由棕黑墨线承担。
export function warmEtching(p: Uint8ClampedArray, i: number, edge: number) {
  const green = p[i + 1];
  const red = Math.min(1, Math.max(0, (p[i] - green - 8) / 148));
  const ink = Math.min(1 - red, Math.max(0, (248 - green - 181 * red) / 224));
  const coverage = ink + red;
  const mix = coverage ? red / coverage : 0;
  // 深棕黑 #302820 与手账朱红 #D94326，未着墨的区域透出纸纹。
  p[i] = 48 + (217 - 48) * mix;
  p[i + 1] = 40 + (67 - 40) * mix;
  p[i + 2] = 32 + (38 - 32) * mix;
  p[i + 3] = 255 * coverage * edge;
}

// 从本地插画中去除浅色底纸，四边逐渐淡出，保留墨线和红日。
function fadePaper(image: HTMLImageElement, classic: boolean, warm: boolean): Art {
  const tile = document.createElement('canvas');
  const w = tile.width = image.width;
  const h = tile.height = image.height;
  const ctx = tile.getContext('2d');
  if (!ctx) return null;
  ctx.drawImage(image, 0, 0);
  const pixels = ctx.getImageData(0, 0, w, h);
  const p = pixels.data;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = 4 * (y * w + x);
      const edge = Math.min(1, x / 13, (w - x - 1) / 13, y / 10, (h - y - 1) / 10);
      if (warm) {
        warmEtching(p, i, edge);
        continue;
      }
      const pigment = classic ? (238 - p[i + 1]) / 40 : (249 - Math.min(p[i], p[i + 1], p[i + 2])) / 34;
      p[i + 3] = 255 * edge * Math.min(1, Math.max(0, pigment));
    }
  }
  ctx.putImageData(pixels, 0, 0);
  return tile;
}

const cache = new Map<string, Promise<Art>>();
export function loadJournalArt(style: JournalStyle, tone: EtchTone = 'original'): Promise<Art> {
  const warm = isEtching(style.series) && tone === 'warm';
  const key = warm ? style.id + '-warm' : style.id;
  const cached = cache.get(key);
  if (cached) return cached;
  const pending = new Promise<Art>((resolve) => {
    const img = new Image();
    const timer = setTimeout(() => finish(null), 3000);
    function finish(value: Art) {
      clearTimeout(timer);
      img.onload = img.onerror = null;
      resolve(value);
    }
    img.onload = () => {
      try { finish(style.fade ? fadePaper(img, style.series === 'classic', warm) : img); }
      catch { finish(null); }
    };
    img.onerror = () => finish(null);
    img.src = style.url;
  });
  // 避免在低内存 WebView 中常驻全部插画画布。
  if (cache.size >= 4) cache.delete(cache.keys().next().value!);
  cache.set(key, pending);
  return pending;
}
