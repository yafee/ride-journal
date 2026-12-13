// node scripts/build-admin-places.mjs <CN.zip 或 CN.txt>
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createReadStream, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import * as OpenCC from 'opencc-js';

const input = process.argv[2];
if (!input) throw new Error('用法：node scripts/build-admin-places.mjs <CN.zip 或 CN.txt>');

const levels = new Map([
  ['PPLC', ['city', 0]], ['PPLA', ['city', 0]], ['PPLA2', ['city', 0]], ['ADM2', ['city', 1]],
  ['ADM3', ['county', 0]],
  ['PPLA4', ['town', 0]], ['ADM4', ['town', 1]], ['PPL', ['town', 2]],
]);
const han = /^[\p{Script=Han}·]+$/u;
const suffixes = {
  city: /(?:市|自治州|地区|盟)$/u,
  county: /(?:区|县|市|旗)$/u,
  town: /(?:镇|乡|街道|苏木)$/u,
};
const simplify = OpenCC.Converter({ from: 't', to: 'cn' });
// GeoNames 中这几条旧地名仍可用于搜索，本地图按区县政府公开的现行镇街名称绘制。
const townRevisions = new Map([
  // https://www.njls.gov.cn/zjls/xzqh/
  ['1548310', '东屏街道'], ['1784568', '柘塘街道'], ['1795027', '石湫街道'],
  ['1808087', '洪蓝街道'], ['1804724', null], ['6957986', null],
  // https://www.liyang.gov.cn/html/czly/2020/MKFJQEJK_0707/2225.html
  ['6957977', null], ['6957979', null], ['11577857', null],
]);

const archive = input.endsWith('.zip') ? spawn('unzip', ['-p', input, 'CN.txt']) : null;
const extracted = archive ? once(archive, 'close') : null;
const rows = [];
for await (const line of createInterface({ input: archive?.stdout ?? createReadStream(input), crlfDelay: Infinity })) {
  const [id, name, , alternates, lat, lon, , code, , , province, prefecture] = line.split('\t');
  const kind = levels.get(code);
  if (!kind) continue;
  const [level, priority] = kind;
  const choices = [name, ...(alternates ?? '').split(',')].filter((value) => han.test(value)).map(simplify);
  const revisedName = townRevisions.get(id);
  if (revisedName === null) continue;
  const fullName = revisedName ?? choices.find((value) => suffixes[level].test(value));
  const pointName = fullName ?? (code !== 'PPL' ? choices[0] : undefined);
  const y = Number(lat);
  const x = Number(lon);
  if (!pointName || !Number.isFinite(y) || !Number.isFinite(x)) continue;
  if (level !== 'town' && suffixes.town.test(pointName)) continue;
  const prefectureKey = level === 'city' && prefecture && !/^0+$/u.test(prefecture) ? `${province}:${prefecture}` : '';
  rows.push({ pointName, y, x, level, priority, fullName: Boolean(fullName), prefectureKey });
}
if (extracted && (await extracted)[0] !== 0) throw new Error('无法读取完整的 GeoNames CN.txt');

// 同一行政地名常同时有区划中心和驻地记录。附近的同名点取优先来源，远处的同名点各自保留。
rows.sort((a, b) => a.priority - b.priority || Number(b.fullName) - Number(a.fullName));
const groups = new Map();
const prefectures = new Set();
for (const row of rows) {
  if (row.prefectureKey && prefectures.has(row.prefectureKey)) continue;
  const key = `${row.level}:${row.pointName.replace(suffixes[row.level], '')}`;
  const group = groups.get(key) ?? [];
  if (group.some((other) => Math.abs(row.y - other.y) < 0.035 && Math.abs(row.x - other.x) < 0.035)) continue;
  group.push(row);
  groups.set(key, group);
  if (row.prefectureKey) prefectures.add(row.prefectureKey);
}
const selected = Array.from(groups.values()).flat().sort((a, b) => a.y - b.y || a.x - b.x);
if (selected.length === 0) throw new Error('GeoNames 数据中没有可用的行政地名');

const source = [
  '// GeoNames 中国数据，CC BY 4.0。https://www.geonames.org/',
  '// 由 scripts/build-admin-places.mjs 生成，坐标为 WGS84。',
  "export type AdministrativeLevel = 'city' | 'county' | 'town';",
  'export const ADMIN_PLACES: [name: string, lat: number, lon: number, level: AdministrativeLevel][] = [',
  ...selected.map(({ pointName, y, x, level }) => `  ${JSON.stringify([pointName, +y.toFixed(5), +x.toFixed(5), level])},`),
  '];',
  '',
].join('\n');
writeFileSync(new URL('../src/core/adminPlacesData.ts', import.meta.url), source);
console.log(Object.fromEntries(Object.keys(suffixes).map((level) => [level, selected.filter((row) => row.level === level).length])));
