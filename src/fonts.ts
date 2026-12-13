import bebas from './assets/fonts/bebas-neue-latin-400-normal.woff2?inline';
import mono from './assets/fonts/jetbrains-mono-latin-500-normal.woff2?inline';
import playfair400 from './assets/fonts/playfair-display-latin-400-normal.woff2?inline';
import playfair600 from './assets/fonts/playfair-display-latin-600-normal.woff2?inline';
import zcool from './assets/fonts/zcool-qingke-huangyou-chinese-simplified-400-normal.woff2?inline';

interface Face {
  family: string;
  url: string;
  weight: string;
}

// 小工具使用包内的轻量数字字体，中文回退到系统字体。独立网页仍可通过 file:// 打开。
const FACES: Face[] = import.meta.env.MODE === 'minitool' ? [
  { family: 'Playfair Display', url: './assets/fonts/playfair-display-latin-400-normal.woff2', weight: '400' },
  { family: 'Playfair Display', url: './assets/fonts/playfair-display-latin-600-normal.woff2', weight: '600' },
  { family: 'Bebas Neue', url: './assets/fonts/bebas-neue-latin-400-normal.woff2', weight: '400' },
  { family: 'JetBrains Mono', url: './assets/fonts/jetbrains-mono-latin-500-normal.woff2', weight: '500' },
] : [
  { family: 'ZCOOL QingKe HuangYou', url: zcool, weight: '400' },
  { family: 'Playfair Display', url: playfair400, weight: '400' },
  { family: 'Playfair Display', url: playfair600, weight: '600' },
  { family: 'Bebas Neue', url: bebas, weight: '400' },
  { family: 'JetBrains Mono', url: mono, weight: '500' },
];

// 同一份字体为手账启用等高数字，不改变已有主题的数字字形。
const statsFont = FACES.find(face => face.family === 'Playfair Display' && face.weight === '600');
if (statsFont) FACES.push({ ...statsFont, family: 'Journal Figures' });

const TIMEOUT_MS = 3000;

let registered: Promise<void> | null = null;

function register(): Promise<void> {
  if (typeof FontFace !== 'function' || !document.fonts || typeof document.fonts.add !== 'function') return Promise.resolve();
  registered ??= (async () => {
    await Promise.all(
      FACES.map(async ({ family, url, weight }) => {
        try {
          const face = new FontFace(family, `url(${url}) format('woff2')`, {
            weight, featureSettings: family === 'Journal Figures' ? '"lnum" 1' : 'normal',
          });
          await face.load();
          document.fonts.add(face);
        } catch {
          // 单个字体加载失败时由 Canvas 使用该字体栈的后备字体。
        }
      }),
    );
  })();
  return registered;
}

/** 绘制或导出前调用：确保字体已就绪，最多等 3 秒，超时则用系统字体先画 */
export async function ensureFonts(): Promise<void> {
  let timer: number | undefined;
  const timeout = new Promise<void>((resolve) => { timer = window.setTimeout(resolve, TIMEOUT_MS); });
  await Promise.race([register(), timeout]);
  clearTimeout(timer);
}
