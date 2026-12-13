import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { basename, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';

const root = fileURLToPath(new URL('../', import.meta.url));
const outDir = resolve(root, 'dist-minitool');
const adminSource = resolve(root, 'src/core/adminPlacesData.ts');

function compactTowns() {
  return {
    name: 'minitool-compact-towns',
    enforce: 'pre',
    transform(code, id) {
      if (id !== adminSource) return;
      // 乡镇每个约 25 公里的地理网格保留一个代表点；城市、县区和沿途地物继续用原坐标。
      const cellSize = 0.26;
      const towns = new Map();
      const lines = code.split('\n');
      for (const [index, line] of lines.entries()) {
        if (!line.endsWith(',"town"],')) continue;
        const [name, lat, lon] = JSON.parse(line.trim().slice(0, -1));
        const y = Math.floor(lat / cellSize);
        const x = Math.floor(lon / cellSize);
        const key = `${y}:${x}`;
        const hasSuffix = /(?:镇|乡|街道|苏木)$/.test(name);
        const distance = Math.hypot(lat / cellSize - y - 0.5, lon / cellSize - x - 0.5);
        const score = distance + (hasSuffix ? 0 : 1);
        const previous = towns.get(key);
        if (!previous || score < previous.score) towns.set(key, { index, score });
      }
      if (towns.size === 0) throw new Error('未找到乡镇数据，无法生成小工具地名库');
      const selected = new Set(Array.from(towns.values(), ({ index }) => index));
      const output = lines.filter((line, index) => !line.endsWith(',"town"],') || selected.has(index));
      console.log(`小工具地名库保留 ${towns.size} 条乡镇记录`);
      return { code: output.join('\n'), map: null };
    },
  };
}

async function buildClassic(entry, filename, { emptyOutDir = false, plugins = [], minify = true } = {}) {
  await build({
    root,
    configFile: false,
    publicDir: false,
    base: './',
    mode: 'minitool',
    plugins,
    build: {
      outDir,
      emptyOutDir,
      minify,
      target: ['es2017', 'chrome61'],
      cssTarget: 'chrome61',
      lib: {
        entry: resolve(root, entry), name: 'RideRecordLabel', formats: ['iife'],
        fileName: () => filename, cssFileName: 'style',
      },
    },
  });
}

await buildClassic('src/main.ts', 'app.js', { emptyOutDir: true });
await buildClassic('src/minitool/mapData.ts', 'map-data.js', { plugins: [compactTowns()] });
await buildClassic('src/minitool/saveToAlbum.ts', 'album-save.js', { minify: false });

let html = await readFile(resolve(root, 'index.html'), 'utf8');
function replace(pattern, value) {
  if (!pattern.test(html)) throw new Error(`小工具 HTML 未找到模板项 ${pattern}`);
  html = html.replace(pattern, value);
}
replace(/content="width=device-width, initial-scale=1"/, 'content="width=device-width, initial-scale=1, viewport-fit=cover"');
replace(/<\/head>/, '  <link rel="stylesheet" href="./style.css" />\n  </head>');
replace(/<body>/, '<body class="minitool">');
replace(/\.\/src\/assets\/ride-journal-icon-route-180\.png(?:\?inline)?/g, './assets/icon.png');
replace(/<p class="tagline">[^<]+<\/p>/, '<p class="tagline">粘贴骑行记录，离线生成可以保存到相册的骑行卡片。</p>');
replace(/<label class="dropzone" id="dropzone">[\s\S]*?<\/label>/, `<div class="track-import">
          <label class="field"><span>GPX 文本或 FIT Base64</span>
            <textarea id="track-text" rows="3" placeholder="粘贴轨迹内容" autocapitalize="off" spellcheck="false" disabled></textarea>
          </label>
          <p class="track-import-help">用文本编辑器打开 GPX 后复制内容。FIT 文件需先在本地转为 Base64。</p>
          <button id="import-track-text" class="ghost" type="button" disabled>导入轨迹文本</button>
        </div>`);
replace(/id="sample-btn" class="ghost" type="button"/, 'id="sample-btn" class="ghost" type="button" disabled');
replace(/<div id="message" class="message" role="status"><\/div>/, '<div id="message" class="message" role="status">正在准备导入，可先查看页面说明。</div>');
replace(/<p class="credit">[\s\S]*?<\/p>/, '<p class="credit">地名数据 · GeoNames · OpenStreetMap contributors · HydroLAKES</p>');
replace(/导入文件或载入示例后，在这里预览卡片/, '导入轨迹文本或载入示例后，在这里预览卡片');
replace(/id="bg-input" accept="image\/\*" hidden/, 'id="bg-input" accept="image/*" hidden disabled');
replace(/>导出 PNG<\/button>/, '>导出</button>');
replace(/<script type="module" src="\/src\/main.ts"><\/script>/,
  '<script defer src="./album-save.js"></script>\n    <script defer src="./app.js"></script>');
await writeFile(resolve(outDir, 'index.html'), html);

const fonts = ['playfair-display-latin-400-normal.woff2', 'playfair-display-latin-600-normal.woff2',
  'bebas-neue-latin-400-normal.woff2', 'jetbrains-mono-latin-500-normal.woff2'];
const fontsDir = resolve(outDir, 'assets/fonts');
await mkdir(fontsDir, { recursive: true });
await copyFile(resolve(root, 'src/assets/ride-journal-icon-route-180.png'), resolve(outDir, 'assets/icon.png'));
for (const name of fonts) await copyFile(resolve(root, 'src/assets/fonts', name), resolve(fontsDir, name));

const noticeFiles = ['src/assets/fonts/OFL-PlayfairDisplay.txt', 'src/assets/fonts/OFL-BebasNeue.txt',
  'src/assets/fonts/OFL-JetBrainsMono.txt', 'node_modules/fit-file-parser/LICENSE', 'node_modules/buffer/LICENSE'];
const licenses = {
  '离线地名数据': [
    { name: 'GeoNames', source: 'https://www.geonames.org/', license: 'CC BY 4.0', changes: '提取市、县及乡镇坐标，小工具版乡镇按网格取样' },
    { name: 'OpenStreetMap contributors', source: 'https://www.openstreetmap.org/copyright', license: 'ODbL 1.0' },
    { name: 'HydroLAKES', source: 'https://www.hydrosheds.org/products/hydrolakes', license: 'CC BY 4.0' },
  ],
};
for (const notice of noticeFiles) licenses[notice.endsWith('/LICENSE') ? notice.split('/')[1] : basename(notice)] = await readFile(resolve(root, notice), 'utf8');
await writeFile(resolve(outDir, 'license-notices.json'), JSON.stringify(licenses, null, 2) + '\n');
