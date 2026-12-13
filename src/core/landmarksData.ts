/** 南京周边景区。位置来自注明的 OpenStreetMap 要素，等级景区按南京市文旅局名录优先。 */
// https://wlj.nanjing.gov.cn/zwfw/bszlxz/202601/t20260121_5773976.html
export const LANDMARKS: [name: string, lat: number, lon: number, category: string, priority?: boolean][] = [
  ['无想山景区', 31.58258, 119.03979, 's', true], // https://www.openstreetmap.org/way/909515703
  ['天生桥景区', 31.64660, 118.98165, 's', true], // https://www.openstreetmap.org/way/1408293964
  ['固城湖水慢城', 31.29353, 118.88821, 's', true], // https://www.openstreetmap.org/way/884941870
  ['高淳老街', 31.32190, 118.86437, 's', true], // https://www.openstreetmap.org/way/1289261657
  ['牛首山景区', 31.91800, 118.74430, 's', true], // https://www.openstreetmap.org/way/91998007
  ['栖霞山', 32.15710, 118.96320, 's', true], // https://www.openstreetmap.org/way/89925772
  ['阡陌花开景区', 31.62814, 119.15860, 's'], // https://www.openstreetmap.org/node/13703611375
];
