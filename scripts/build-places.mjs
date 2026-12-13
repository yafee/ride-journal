#!/usr/bin/env node
// 从 GeoNames 中国数据生成 src/core/placesData.ts
// 用法：node scripts/build-places.mjs <CN.zip 或 CN.txt 的路径>
// 数据来源：https://download.geonames.org/export/dump/CN.zip （CC BY 4.0）
import { spawn } from 'node:child_process';
import { createReadStream, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as OpenCC from 'opencc-js';

const input = process.argv[2];
if (!input) {
  console.error('用法：node scripts/build-places.mjs <CN.zip 或 CN.txt 的路径>');
  process.exit(1);
}

const HAN = /^[\u4e00-\u9fff·]+$/;
const FULL = /(省|市|区|县|旗|州|盟|特别行政区)$/;
const toSimplified = OpenCC.Converter({ from: 't', to: 'cn' });

/** 要素代码 → 类别字符（s 景区人文、m 山、w 水、i 岛、r 河流与运河） */
const FEATURE_CODES = new Map([
  ...['PRK', 'RESN', 'RES', 'RESW', 'RSRT', 'ANS', 'TMB', 'PAL', 'MUS', 'ZOO', 'STDM', 'WALLA', 'WALL', 'TMPL', 'PGDA', 'CAVE', 'SQR', 'GATE', 'MNMT', 'TOWR', 'OBPT', 'DAM'].map((c) => [c, 's']),
  ...['MT', 'MTS', 'PK', 'HLL', 'HLLS', 'RDGE', 'GRGE', 'CLF', 'DSRT', 'PEN', 'PLN', 'PASS'].map((c) => [c, 'm']),
  ...['LK', 'LKS', 'LKX', 'LKN', 'RVN', 'STMX', 'STMM', 'BAY', 'ESTY', 'FLLS', 'GLCR', 'PND', 'STRT', 'CHNM'].map((c) => [c, 'w']),
  ...['ISL', 'ISLS', 'ISLET', 'ISLF', 'ATOL'].map((c) => [c, 'i']),
  ...['STM', 'CNL', 'CNLX'].map((c) => [c, 'r']),
]);

function hanName(alternates) {
  const names = alternates.split(',').filter((s) => HAN.test(s));
  return names.find((s) => FULL.test(s)) ?? names[0] ?? null;
}

/** 繁体转简体；「広」是日文汉字，常规繁简表不转换，单独兜底 */
function simplify(name) {
  return toSimplified(name).replaceAll('広', '广');
}

function quote(name) {
  return `'${name.replaceAll('\\', '\\\\').replaceAll("'", "\\'")}'`;
}

const stream = input.endsWith('.zip')
  ? spawn('unzip', ['-p', input, 'CN.txt'], { stdio: ['ignore', 'pipe', 'inherit'] }).stdout
  : createReadStream(input);

const counties = [];
const features = [];
const rl = createInterface({ input: stream, crlfDelay: Infinity });
for await (const line of rl) {
  const c = line.split('\t');
  const cls = c[6];
  const code = c[7];
  if (cls === 'A') {
    if (code !== 'ADM3') continue;
  } else if (!FEATURE_CODES.has(code)) {
    continue;
  }
  const name = hanName(c[3] ?? '');
  if (!name) continue;
  const lat = Number(c[4]);
  const lon = Number(c[5]);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
  const simplified = simplify(name);
  if (cls === 'A') counties.push([simplified, lat, lon]);
  else features.push([simplified, lat, lon, FEATURE_CODES.get(code)]);
}

const out = resolve(dirname(fileURLToPath(import.meta.url)), '../src/core/placesData.ts');
const lines = [
  '/**',
  ' * GeoNames 中国数据（CC BY 4.0，https://www.geonames.org/）。',
  ' * 由 scripts/build-places.mjs 生成，不要手改。',
  ' * COUNTIES：县级行政区；FEATURES：山、水、岛、河流与运河、景区人文。',
  ' */',
  'export const COUNTIES: [string, number, number][] = [',
  ...counties.map(([n, lat, lon]) => `  [${quote(n)}, ${lat}, ${lon}],`),
  '];',
  '',
  'export const FEATURES: [string, number, number, string][] = [',
  ...features.map(([n, lat, lon, cat]) => `  [${quote(n)}, ${lat}, ${lon}, '${cat}'],`),
  '];',
  '',
];
writeFileSync(out, lines.join('\n'));
console.log(`counties ${counties.length}  features ${features.length}  -> ${out}`);
