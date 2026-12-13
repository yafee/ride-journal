// node scripts/build-lake-shorelines.mjs <HydroLAKES GeoJSON in WGS84>
// 数据来自 HydroLAKES_Polygons（ArcGIS item 859e495f61de4b708cf39409afeddd66）。
// 查询范围 73°E–135°E、18°N–54°N，Lake_area >= 25，maxAllowableOffset = 0.001°。
import { readFileSync, writeFileSync } from 'node:fs';

const input = process.argv[2];
if (!input) {
  console.error('用法：node scripts/build-lake-shorelines.mjs <HydroLAKES GeoJSON 路径>');
  process.exit(1);
}

// HydroLAKES ID 对应的地名。大湖可能包含多个有名的子湖，因此按 ID 认定名称。
const names = new Map([
  [123, '呼伦湖'], [143, '青海湖'], [145, '洪泽湖'], [147, '色林错'],
  [148, '太湖'], [149, '纳木错'], [151, '鄱阳湖'], [1245, '乌伦古湖'],
  [1285, '小兴凯湖'], [1286, '查干湖'], [1290, '艾比湖'], [1295, '赛里木湖'],
  [1297, '松花湖'], [1300, '达里诺尔湖'], [1304, '博斯腾湖'], [1314, '乌梁素海'],
  [1317, '密云水库'], [1336, '哈拉湖'], [1339, '尕斯库乐湖'], [1344, '阿牙克库木湖'],
  [1350, '托素湖'], [1352, '阿其克库勒湖'], [1354, '茶卡盐湖'], [1367, '库赛湖'],
  [1369, '可可西里湖'], [1370, '卓乃湖'], [1371, '冬给措纳湖'], [1374, '西金乌兰湖'],
  [1377, '鄂陵湖'], [1385, '扎陵湖'], [1386, '乌兰乌拉湖'], [1396, '骆马湖'],
  [1403, '班公湖'], [1416, '高邮湖'], [1422, '兹格塘错'], [1425, '达则错'],
  [1430, '巢湖'], [1434, '滆湖'], [1436, '石臼湖'], [1438, '阳澄湖'],
  [1446, '南漪湖'], [1449, '扎日南木错'], [1450, '当惹雍错'], [1452, '拉昂错'],
  [1453, '三峡水库'], [1454, '玛旁雍错'], [1458, '梁子湖'], [1460, '泊湖'],
  [1461, '大官湖'], [1463, '龙感湖'], [1464, '洪湖'], [1467, '千岛湖'],
  [1473, '羊卓雍错'], [1474, '佩枯错'], [1476, '军山湖'], [1478, '东江湖'],
  [1479, '洱海'], [1483, '滇池'], [1485, '抚仙湖'], [13911, '喀纳斯湖'],
  [14313, '镜泊湖'], [14346, '柴窝堡湖'], [14394, '卧龙湖'], [14765, '克鲁克湖'],
  [15184, '长荡湖'], [15206, '固城湖'], [15217, '澄湖'], [15239, '淀山湖'],
  [15268, '白荡湖'], [15269, '嬉子湖'], [15270, '菜子湖'], [15274, '破岗湖'],
  [15302, '升金湖'], [15320, '大冶湖'], [15325, '西凉湖'], [15330, '长寿湖'],
  [15335, '网湖'], [15341, '赤湖'], [15381, '大通湖'], [15431, '泸沽湖'],
  [15514, '星云湖'], [15519, '杞麓湖'],
]);

const { features } = JSON.parse(readFileSync(input, 'utf8'));
const records = [];
for (const { properties, geometry } of features) {
  const id = properties.Hylak_id;
  const name = names.get(id);
  if (name === undefined) continue;
  if (geometry.type !== 'Polygon' && geometry.type !== 'MultiPolygon') throw new Error(`无效岸线：${name}`);

  // 仅保留水体外岸，去掉岛屿轮廓和重复的闭合点。岸线在数据服务中按约 0.001° 简化。
  const polygons = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates;
  const rings = polygons.map(([outer]) => outer.slice(0, -1).map(([lon, lat]) => [lat, lon]));
  const bounds = [Infinity, Infinity, -Infinity, -Infinity];
  for (const ring of rings) {
    if (ring.length < 3) throw new Error(`岸线顶点不足：${name}`);
    for (const [lat, lon] of ring) {
      bounds[0] = Math.min(bounds[0], lat);
      bounds[1] = Math.min(bounds[1], lon);
      bounds[2] = Math.max(bounds[2], lat);
      bounds[3] = Math.max(bounds[3], lon);
    }
  }
  records.push({ id, row: [name, bounds, rings] });
}

const included = new Set(records.map(({ id }) => id));
const missing = [...names.keys()].filter((id) => !included.has(id));
if (missing.length > 0) throw new Error(`输入缺少 HydroLAKES ID：${missing.join(', ')}`);
records.sort((a, b) => a.id - b.id);

const lines = [
  'import type { LakeShoreline } from \'./shorelines\';',
  '',
  '// HydroLAKES v1, CC BY 4.0. https://www.hydrosheds.org/products/hydrolakes',
  '// Messager et al. (2016), https://doi.org/10.1038/ncomms13603',
  '// 经简化和选编，由 scripts/build-lake-shorelines.mjs 生成。',
  'export const LAKE_SHORELINES: LakeShoreline[] = [',
  ...records.map(({ row }) => `  ${JSON.stringify(row)},`),
  '];',
  '',
];
writeFileSync(new URL('../src/core/lakeShorelinesData.ts', import.meta.url), lines.join('\n'));
console.log(`已生成 ${records.length} 个湖库的外岸线`);
