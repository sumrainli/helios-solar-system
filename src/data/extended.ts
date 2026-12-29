import type { PlanetData } from './bodies';
import probes from './probes.json' with { type: 'json' };

export type Track = { jd: number; xyz: number[][] };
export const tracks: Record<string, Track> = probes;
export type Extra = PlanetData & { category: string; elements?: number[]; craft: boolean };
// NASA/JPL SBDB，两体近似。e、a、i、Ω、ω、近日点 JD、周期（天）。
const rocks: [string, string, string, string, number, number, string, number[], string][] = [
  [
    'ceres',
    '谷神星',
    'Ceres',
    '矮行星',
    939.4,
    9.074,
    '#b3aca0',
    [0.0796923, 2.7655526, 10.58803, 80.24863, 73.29421, 2461599.84147, 1679.85312],
    '小行星带中最大的天体。黎明号探测器曾在这里观测到明亮的盐类沉积。',
  ],
  [
    'eris',
    '阋神星',
    'Eris',
    '矮行星',
    2326,
    25.9,
    '#d9e3ee',
    [0.4382385, 67.93395, 43.9258, 36.0048, 150.795, 2545407.7168, 204516.663],
    '它沿一条倾斜而狭长的轨道运行，一次公转跨越五百多个地球年。',
  ],
  [
    'haumea',
    '妊神星',
    'Haumea',
    '矮行星',
    1595,
    3.9154,
    '#d9d4cf',
    [0.194443, 43.06029, 28.2085, 121.786, 240.6905, 2500416.6, 103208.117],
    '不到四小时就自转一周，外形明显拉长。直径取近似等效值。',
  ],
  [
    'makemake',
    '鸟神星',
    'Makemake',
    '矮行星',
    1430,
    22.8266,
    '#bf7858',
    [0.158889, 45.57093, 29.0279, 79.2948, 297.0923, 2408158.6941, 112364.807],
    '一颗位于柯伊伯带的红褐色冰质世界。',
  ],
  // 1P 采用 Horizons 1986-02-09 的近日点附近要素。
  [
    'halley',
    '哈雷彗星',
    '1P/Halley',
    '彗星',
    11,
    NaN,
    '#756957',
    [0.967279227, 17.94283564, 162.242224, 58.859936, 111.865548, 2446470.95896102, 27760.99611],
    '哈雷彗星约每 76 年逆向绕太阳一周。靠近太阳时，彗核受热释放气体和尘埃，彗尾向背日方向伸展。',
  ],
  [
    'vesta',
    '灶神星',
    'Vesta',
    '小行星',
    522.77,
    5.342,
    '#a69783',
    [0.0902037, 2.361366, 7.14393, 103.7013, 151.46865, 2460901.58738, 1325.38904],
    '黎明号先环绕灶神星，再前往谷神星。南半球保留着巨大的撞击盆地。',
  ],
  [
    'pallas',
    '智神星',
    'Pallas',
    '小行星',
    513,
    7.813,
    '#918d86',
    [0.2307001, 2.769559, 34.9328, 172.8866, 310.9699, 2461695.0312, 1683.50481],
    '它的轨道平面明显偏离黄道面。试着从侧面观察这条倾斜的轨道。',
  ],
  [
    'eros',
    '爱神星',
    'Eros',
    '小行星',
    16.84,
    5.27,
    '#a78467',
    [0.222878, 1.458244, 10.82854, 304.268, 178.9181, 2461088.81349, 643.19639],
    '这颗近地小行星呈狭长的不规则形态，曾迎来近地小行星交会号探测器。',
  ],
];
const ships = [
  ['voyager1', '旅行者一号', 'Voyager 1', '1977 年发射，飞越木星与土星后向黄道面北方远行。'],
  ['voyager2', '旅行者二号', 'Voyager 2', '先后飞越木星、土星、天王星和海王星，驶向星际空间。'],
  ['horizons', '新视野号', 'New Horizons', '2015 年飞越冥王星，随后继续深入柯伊伯带。'],
  ['iss', '国际空间站', 'ISS', '沿近地轨道快速绕行。这里以约 92 分钟一周的圆轨道演示，轨道高度与模型均放大。'],
  [
    'webb',
    '韦布空间望远镜',
    'JWST',
    '遮阳板朝向太阳一侧，金色分段主镜用于红外观测。这里演示日地 L2 附近的环绕运动。',
  ],
];
export const extras: Extra[] = [...rocks, ...ships].map((_, i) => {
  const craft = i >= rocks.length;
  const ship = ships[i - rocks.length];
  const [id, name, en, category, d, h, color, elements, desc] = craft
    ? ([ship[0], ship[1], ship[2], '航天器', 0, 0, '#c5b699', undefined, ship[3]] as const)
    : rocks[i];
  const au = elements?.[1] ?? 0,
    periodDays = elements?.[6] ?? 0;
  return {
    moons: [],
    id,
    name,
    en,
    category,
    elements,
    craft,
    desc,
    color,
    index: 'X' + (i + 1),
    glow: color,
    symbol: craft ? '✧' : '◌',
    radiusKm: d / 2,
    au,
    periodDays,
    rotationDays: h / 24,
    tiltDeg: 0,
    tempC: NaN,
    moonCount: 0,
    meanLonDeg: 0,
    orbitCompact: 0,
    orbitalSpeed: (2 * Math.PI * au * 149597870.7) / (periodDays * 86400),
    tagline: category,
    highlight: '',
    dwarf: category === '矮行星',
  };
});
export const extraById = new Map(extras.map((e) => [e.id, e]));
export const halley = extraById.get('halley')!;
export const HALLEY_ACCENT = '#9cdbff';
export const HALLEY_PERIHELION = Date.parse('1986-02-09T11:00:00Z');
