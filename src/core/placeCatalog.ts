import { ADMIN_PLACES } from './adminPlacesData';
import { LAKE_SHORELINES } from './lakeShorelinesData';
import { LANDMARKS } from './landmarksData';
import { COUNTIES, FEATURES } from './placesData';

export interface PlaceCatalog {
  counties: typeof COUNTIES;
  features: typeof LANDMARKS;
  shorelines: typeof LAKE_SHORELINES;
  administrative: typeof ADMIN_PLACES;
}

declare global {
  interface Window {
    rideLabelPlaceCatalog?: PlaceCatalog;
  }
}

const EMPTY: PlaceCatalog = { counties: [], features: [], shorelines: [], administrative: [] };
const LOCAL: PlaceCatalog = import.meta.env.MODE === 'minitool' ? EMPTY : {
  counties: COUNTIES, features: [...FEATURES, ...LANDMARKS], shorelines: LAKE_SHORELINES, administrative: ADMIN_PLACES,
};

export function placeCatalog(): PlaceCatalog {
  return import.meta.env.MODE === 'minitool' ? window.rideLabelPlaceCatalog ?? EMPTY : LOCAL;
}

let loading: Promise<void> | undefined;

/** 小工具首屏仅绑定交互，第一次载入骑行记录时再读取同包的经典脚本。 */
export function loadPlaceCatalog(): Promise<void> {
  if (import.meta.env.MODE !== 'minitool' || window.rideLabelPlaceCatalog) return Promise.resolve();
  if (loading) return loading;
  loading = new Promise<void>((resolve, reject) => {
    const script = document.createElement('script');
    const timer = setTimeout(() => finish(), 8000);
    function finish(): void {
      clearTimeout(timer);
      script.onload = null;
      script.onerror = null;
      script.remove();
      loading = undefined;
      if (window.rideLabelPlaceCatalog) resolve();
      else reject(new Error('本地地名数据无法载入'));
    }
    script.onload = finish;
    script.onerror = finish;
    script.src = './map-data.js';
    document.head.appendChild(script);
  });
  return loading;
}
