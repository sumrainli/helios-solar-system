// 数据来源：NASA Solar System / NASA Planetary Fact Sheet / NASA Moon Pages（卫星计数截至 2026 年 8 月）
// 轨道位置采用 J2000 平黄经 + 真实公转周期做近似演化；圆轨道、共面近似，不用于历表计算。

export const TAU = Math.PI * 2;
export const J2000_MS = Date.UTC(2000, 0, 1, 12, 0, 0);

export interface MoonData {
  id: string;
  name: string;
  en: string;
  radiusKm: number;
  periodDays: number;
  distKm: number;
  color: string;
  style: string;
  phaseDeg: number;
  orbitFactor: number;
  desc: string;
}

export interface PlanetData {
  id: string;
  index: string;
  name: string;
  en: string;
  symbol: string;
  color: string;
  glow: string;
  radiusKm: number;
  au: number;
  periodDays: number;
  rotationDays: number;
  tiltDeg: number;
  tempC: number;
  moonCount: number;
  meanLonDeg: number;
  orbitCompact: number;
  orbitalSpeed: number;
  tagline: string;
  desc: string;
  highlight: string;
  moons: MoonData[];
  /** 矮行星（目前只有冥王星）：不计入「八大行星」，详情与标签用「矮行星」称谓 */
  dwarf?: boolean;
}

export interface StarData {
  id: string;
  type: string;
  name: string;
  en: string;
  symbol: string;
  color: string;
  radiusKm: number;
  rotationDays: number;
  tagline: string;
  desc: string;
}

export const SUN: StarData = {
  id: 'sun',
  type: 'star',
  name: '太阳',
  en: 'SOL',
  symbol: '☉',
  color: '#ffcf7a',
  radiusKm: 696340,
  rotationDays: 25.38,
  tagline: '整个太阳系 99.86% 的质量，都在这团光里。',
  desc: '太阳是一颗 G2V 型主序星，核心每秒把约 6 亿吨氢聚变为氦。它的引力牵引着八大行星，也定义了这里所有昼夜与季节的起点。',
};

const moon = (
  id: string,
  name: string,
  en: string,
  radiusKm: number,
  periodDays: number,
  distKm: number,
  color: string,
  style: string,
  phaseDeg: number,
  extra: { orbitFactor: number; desc: string }
): MoonData => ({
  id,
  name,
  en,
  radiusKm,
  periodDays,
  distKm,
  color,
  style,
  phaseDeg,
  ...extra,
});

export const PLANETS: PlanetData[] = [
  {
    id: 'mercury',
    index: '01',
    name: '水星',
    en: 'MERCURY',
    symbol: '☿',
    color: '#c8b8a6',
    glow: '#d8c5ac',
    radiusKm: 2439.7,
    au: 0.3871,
    periodDays: 87.969,
    rotationDays: 58.646,
    tiltDeg: 0.034,
    tempC: 167,
    moonCount: 0,
    meanLonDeg: 252.251,
    orbitCompact: 24,
    orbitalSpeed: 47.4,
    tagline: '离光最近，也最孤独。',
    desc: '太阳系最小、也最靠近太阳的行星。几乎没有大气为它保温，向阳面可灼热到 430°C，背阳面却骤降至 -180°C。它跑得比任何行星都快，轨道速度高达 47.4 km/s。',
    highlight: '水星上的一次日出到下一次日出，相当于地球上的 176 天。',
    moons: [],
  },
  {
    id: 'venus',
    index: '02',
    name: '金星',
    en: 'VENUS',
    symbol: '♀',
    color: '#e2bd82',
    glow: '#f0d39b',
    radiusKm: 6051.8,
    au: 0.7233,
    periodDays: 224.701,
    rotationDays: -243.025,
    tiltDeg: 177.36,
    tempC: 464,
    moonCount: 0,
    meanLonDeg: 181.98,
    orbitCompact: 31,
    orbitalSpeed: 35.0,
    tagline: '被金色云层包裹的灼热炼狱。',
    desc: '大小与地球相近的金星，被一层浓密的二氧化碳大气紧紧包裹。失控的温室效应让地表常年维持在 464°C 左右，铅在那里都会熔化；它还缓慢地逆向自转，一天比一年更长。',
    highlight: '金星自转一圈约 243 个地球日，却只用 225 天绕太阳一周。',
    moons: [],
  },
  {
    id: 'earth',
    index: '03',
    name: '地球',
    en: 'EARTH',
    symbol: '⊕',
    color: '#73a9d4',
    glow: '#6fa8ff',
    radiusKm: 6371.0,
    au: 1.0,
    periodDays: 365.256,
    rotationDays: 0.99727,
    tiltDeg: 23.44,
    tempC: 15,
    moonCount: 1,
    meanLonDeg: 100.464,
    orbitCompact: 39,
    orbitalSpeed: 29.8,
    tagline: '蔚蓝、湿润，目前唯一的家园。',
    desc: '目前已知唯一孕育生命的行星。约 71% 的表面被液态海洋覆盖，富氧大气与全球磁场共同为生命撑起保护伞。一颗天然卫星——月球，稳定着地球的自转轴。',
    highlight: '地球是太阳系中唯一一颗表面同时存在固态、液态与气态水的行星。',
    moons: [
      moon('moon', '月球', 'MOON', 1737.4, 27.322, 384400, '#cfcbc0', 'real', 35, {
        orbitFactor: 3.0,
        desc: '地球唯一的天然卫星，也是人类唯一踏足过的地外天体。它被潮汐锁定，永远以同一面朝向地球，并以每年约 3.8 厘米的速度悄悄远离我们。',
      }),
    ],
  },
  {
    id: 'mars',
    index: '04',
    name: '火星',
    en: 'MARS',
    symbol: '♂',
    color: '#cc704d',
    glow: '#e3845d',
    radiusKm: 3389.5,
    au: 1.5237,
    periodDays: 686.98,
    rotationDays: 1.02596,
    tiltDeg: 25.19,
    tempC: -65,
    moonCount: 2,
    meanLonDeg: 355.453,
    orbitCompact: 48,
    orbitalSpeed: 24.1,
    tagline: '铁锈色的荒原，藏着水的痕迹。',
    desc: '一颗寒冷的红色沙漠世界。氧化铁尘埃让它呈现锈红色；奥林帕斯山高达约 22 公里，是太阳系已知最高的火山。干涸的河床与极冠，暗示它曾经拥有更温暖湿润的过去。',
    highlight: '奥林帕斯山的底座面积约相当于整个法国。',
    moons: [
      moon('phobos', '火卫一', 'PHOBOS', 11.27, 0.31891, 9376, '#9f9288', 'crater', 25, {
        orbitFactor: 2.35,
        desc: '太阳系中距主星最近的卫星之一，轨道比火星自转还快。它正缓慢螺旋坠向火星，预计数千万年后解体成环或撞向地表。',
      }),
      moon('deimos', '火卫二', 'DEIMOS', 6.2, 1.26244, 23463, '#b7a998', 'crater', 210, {
        orbitFactor: 3.25,
        desc: '火星较小的一颗卫星，外形不规则，表面覆盖着厚厚的细尘，在远处看去只是一粒缓缓移动的暗点。',
      }),
    ],
  },
  {
    id: 'jupiter',
    index: '05',
    name: '木星',
    en: 'JUPITER',
    symbol: '♃',
    color: '#d5ad82',
    glow: '#edc79f',
    radiusKm: 69911,
    au: 5.2026,
    periodDays: 4332.59,
    rotationDays: 0.41354,
    tiltDeg: 3.13,
    tempC: -110,
    moonCount: 115,
    meanLonDeg: 34.396,
    orbitCompact: 66,
    orbitalSpeed: 13.1,
    tagline: '比其余七颗行星加起来还重的气体巨人。',
    desc: '太阳系最大的行星，质量是其余七颗行星总和的两倍半。条纹状的云带和持续翻滚的大红斑，是它最醒目的标志；它也是拥有最多已知卫星的行星之一，已确认 115 颗。',
    highlight: '大红斑是一场比地球还大的反气旋风暴，至少已持续了数百年。',
    moons: [
      moon('io', '木卫一 · 伊奥', 'IO', 1821.6, 1.769, 421700, '#e7ce58', 'io', 10, {
        orbitFactor: 1.85,
        desc: '太阳系火山活动最剧烈的天体。木星与邻居卫星的潮汐拉扯不断加热它的内部，400 多座活火山把硫化物喷向数百公里高的太空。',
      }),
      moon('europa', '木卫二 · 欧罗巴', 'EUROPA', 1560.8, 3.551, 671034, '#dcd8cc', 'europa', 135, {
        orbitFactor: 2.32,
        desc: '冰壳下藏着一片全球性液态海洋，水量可能超过地球所有海洋的总和，被认为是寻找地外生命最有希望的地方之一。',
      }),
      moon('ganymede', '木卫三 · 盖尼米德', 'GANYMEDE', 2634.1, 7.155, 1070412, '#b8b2a7', 'terra', 250, {
        orbitFactor: 2.92,
        desc: '太阳系最大的卫星，直径比水星还大；它也是唯一已知拥有自身磁场的卫星。',
      }),
      moon('callisto', '木卫四 · 卡利斯托', 'CALLISTO', 2410.3, 16.689, 1882709, '#7e786f', 'callisto', 70, {
        orbitFactor: 3.75,
        desc: '太阳系表面撞击坑最密集的天体之一。它古老的冰岩表面几乎没有被改造过，像一枚保存着早期太阳系记忆的化石。',
      }),
    ],
  },
  {
    id: 'saturn',
    index: '06',
    name: '土星',
    en: 'SATURN',
    symbol: '♄',
    color: '#dfc38d',
    glow: '#ecd4a2',
    radiusKm: 58232,
    au: 9.5549,
    periodDays: 10759.22,
    rotationDays: 0.44401,
    tiltDeg: 26.73,
    tempC: -140,
    moonCount: 293,
    meanLonDeg: 49.954,
    orbitCompact: 84,
    orbitalSpeed: 9.7,
    tagline: '把光环戴在赤道上的指环王。',
    desc: '以壮丽光环闻名的气态巨行星。光环主要由水冰颗粒组成，横向铺展近 28 万公里，厚度却往往只有几十米。土星已确认 293 颗卫星，是太阳系已知卫星最多的行星。',
    highlight: '土星的密度比水还低——如果有一片足够大的海洋，它能浮在水面上。',
    moons: [
      moon('mimas', '土卫一 · 弥玛斯', 'MIMAS', 198.2, 0.942, 185539, '#c9c9c6', 'ice', 15, {
        orbitFactor: 3.05,
        desc: '巨大的赫歇尔陨石坑占据了它直径的三分之一，让它看起来像《星球大战》里的“死星”。',
      }),
      moon('enceladus', '土卫二 · 恩克拉多斯', 'ENCELADUS', 252.1, 1.37, 237948, '#f0f4f2', 'ice', 95, {
        orbitFactor: 3.45,
        desc: '南极的裂缝持续喷出富含水汽的冰羽，直接为冰壳下的地下海洋做了“取样”。它是寻找地外生命的关键目标。',
      }),
      moon('tethys', '土卫三 · 忒堤斯', 'TETHYS', 531.1, 1.888, 294619, '#dbddda', 'ice', 190, {
        orbitFactor: 3.86,
        desc: '一颗几乎完全由水冰构成的明亮卫星，表面横贯着长达 2,000 公里的伊萨卡峡谷。',
      }),
      moon('dione', '土卫四 · 狄俄涅', 'DIONE', 561.4, 2.737, 377396, '#cccdc9', 'ice', 285, {
        orbitFactor: 4.28,
        desc: '明亮的冰崖网络在它的表面纵横交错，身后还拖着一层极稀薄的氧分子外逸层。',
      }),
      moon('rhea', '土卫五 · 瑞亚', 'RHEA', 763.8, 4.518, 527108, '#d1d0cc', 'crater', 55, {
        orbitFactor: 4.78,
        desc: '土星第二大卫星，几乎完全由水冰构成，表面布满撞击坑，像一颗被冻结的雪球。',
      }),
      moon('titan', '土卫六 · 泰坦', 'TITAN', 2574.7, 15.945, 1221870, '#dba25c', 'titan', 170, {
        orbitFactor: 6.1,
        desc: '拥有浓密氮气大气的卫星，地表气压比地球还高。那里下着甲烷雨，流淌着液态甲烷与乙烷的湖泊和河流。',
      }),
      moon('iapetus', '土卫八 · 伊阿珀托斯', 'IAPETUS', 734.5, 79.322, 3560820, '#a79d90', 'iapetus', 310, {
        orbitFactor: 8.05,
        desc: '一颗“阴阳脸”卫星：前导半球明亮如雪，后随半球却覆盖着深色尘埃；赤道上还隆起了一道高达 13 公里的山脊。',
      }),
    ],
  },
  {
    id: 'uranus',
    index: '07',
    name: '天王星',
    en: 'URANUS',
    symbol: '♅',
    color: '#9bd6db',
    glow: '#9be1e5',
    radiusKm: 25362,
    au: 19.2184,
    periodDays: 30688.5,
    rotationDays: -0.71833,
    tiltDeg: 97.77,
    tempC: -195,
    moonCount: 29,
    meanLonDeg: 313.232,
    orbitCompact: 100,
    orbitalSpeed: 6.8,
    tagline: '侧卧着自转的淡青色冰巨人。',
    desc: '一颗“躺着”自转的冰巨行星，转轴倾角接近 98°。大气中的甲烷吸收红光，使它呈现安静的淡青色。29 颗已知卫星沿着几乎垂直于公转轨道的平面环绕它运行。',
    highlight: '天王星绕太阳一圈要 84 年，而两极会各自迎来长达 42 年的极昼与极夜。',
    moons: [
      moon('miranda', '天卫五 · 米兰达', 'MIRANDA', 235.8, 1.413, 129390, '#bab8b4', 'terra', 40, {
        orbitFactor: 2.45,
        desc: '表面布满高达十几公里的悬崖与错杂峡谷，像是被反复击碎又拼合起来的世界。',
      }),
      moon('ariel', '天卫一 · 艾瑞尔', 'ARIEL', 578.9, 2.52, 190900, '#d3d1cc', 'ice', 140, {
        orbitFactor: 2.94,
        desc: '天王星卫星中表面最明亮、地质最年轻的一颗，纵横的裂谷说明它可能曾有过冰火山活动。',
      }),
      moon('umbriel', '天卫二 · 乌姆柏里厄尔', 'UMBRIEL', 584.7, 4.144, 266000, '#898681', 'darkice', 235, {
        orbitFactor: 3.45,
        desc: '古老而昏暗的卫星，表面有一个醒目的明亮环形构造——“天卫二亮环”。',
      }),
      moon('titania', '天卫三 · 泰坦妮亚', 'TITANIA', 788.4, 8.706, 435910, '#b8b1a8', 'terra', 320, {
        orbitFactor: 4.05,
        desc: '天王星最大的卫星，拥有长达 1,500 公里的巨大峡谷系统，表面还留有冰火山活动的痕迹。',
      }),
      moon('oberon', '天卫四 · 奥伯龙', 'OBERON', 761.4, 13.463, 583520, '#9f988f', 'crater', 80, {
        orbitFactor: 4.7,
        desc: '天王星最外侧的大卫星，古老的表面布满撞击坑，坑底常覆着神秘的暗色物质。',
      }),
    ],
  },
  {
    id: 'neptune',
    index: '08',
    name: '海王星',
    en: 'NEPTUNE',
    symbol: '♆',
    color: '#5678df',
    glow: '#5c87ff',
    radiusKm: 24622,
    au: 30.1104,
    periodDays: 60182,
    rotationDays: 0.67125,
    tiltDeg: 28.32,
    tempC: -200,
    moonCount: 16,
    meanLonDeg: 304.88,
    orbitCompact: 114,
    orbitalSpeed: 5.4,
    tagline: '在黑暗尽头疾风呼啸的蓝色世界。',
    desc: '太阳系最外侧的行星，也是风暴最猛烈的世界，风速可超过每小时 2,000 公里。大气中的甲烷与微量未知物质共同染出深邃的蓝色；1989 年，旅行者 2 号成为唯一飞掠它的探测器。',
    highlight: '海王星绕太阳一周需要约 165 个地球年——它刚在 2011 年完成被发现后的第一圈公转。',
    moons: [
      moon('triton', '海卫一 · 特里同', 'TRITON', 1353.4, -5.877, 354759, '#ced9d7', 'triton', 30, {
        orbitFactor: 3.75,
        desc: '太阳系唯一沿逆行轨道运行的大卫星，很可能是被海王星俘获的柯伊伯带天体。它的表面有氮气冰火山，还稀薄地包裹着一层氮气大气。',
      }),
    ],
  },
  {
    id: 'pluto',
    index: '09',
    dwarf: true,
    name: '冥王星',
    en: 'PLUTO',
    symbol: '♇',
    color: '#c8a98f',
    glow: '#d9c0a6',
    radiusKm: 1188.3,
    au: 39.4821,
    periodDays: 90560,
    rotationDays: -6.3872,
    tiltDeg: 122.53,
    tempC: -229,
    moonCount: 5,
    meanLonDeg: 238.929,
    orbitCompact: 132,
    orbitalSpeed: 4.7,
    tagline: '曾经的第九颗行星，如今是柯伊伯带里的矮行星。',
    desc: '1930 年由克莱德·汤博发现，曾被列为第九大行星；2006 年国际天文学联合会把它重新归类为矮行星。2015 年新视野号飞掠时，拍到了著名的「心形」氮冰平原、水冰山脉与稀薄的氮气大气。它的轨道偏心率 0.249、倾角 17.1°，部分路段比海王星更靠近太阳。',
    highlight: '冥王星绕太阳一圈要 248 年；1979–1999 年间，它曾比海王星更靠近太阳。',
    moons: [
      moon('charon', '冥卫一 · 卡戎', 'CHARON', 606, 6.3872, 19591, '#a7a29b', 'charon', 20, {
        orbitFactor: 3.9,
        desc: '冥王星最大的卫星，直径约为冥王星的一半。两者互相潮汐锁定，永远以同一面朝向对方，常被看作一对「双矮行星」。它的表面是灰色的水冰，赤道附近横着一条巨大的断裂峡谷。',
      }),
    ],
  },
];

export const ALL_MOONS = PLANETS.flatMap((planet) =>
  planet.moons.map((item) => ({ ...item, parentId: planet.id, parentName: planet.name }))
);

// 简单而稳定的种子随机数
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return function rand() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export interface OrbitalElements {
  ecc: number;
  eccRate: number;
  incDeg: number;
  incRate: number;
  lonPeriDeg: number;
  lonPeriRate: number;
  lonNodeDeg: number;
  lonNodeRate: number;
  meanLonRate: number;
}

/**
 * JPL《Approximate Positions of the Planets》Table 1（Standish），
 * 相对 J2000 平黄道与春分点，适用 1800–2050 年；速率为每儒略世纪的变化量。
 */
export const ORBITAL_ELEMENTS: Record<string, OrbitalElements> = {
  mercury: {
    ecc: 0.20563593, eccRate: 0.00001906,
    incDeg: 7.00497902, incRate: -0.00594749,
    lonPeriDeg: 77.45779628, lonPeriRate: 0.16047689,
    lonNodeDeg: 48.33076593, lonNodeRate: -0.12534081,
    meanLonRate: 149472.67411175,
  },
  venus: {
    ecc: 0.00677672, eccRate: -0.00004107,
    incDeg: 3.39467605, incRate: -0.0007889,
    lonPeriDeg: 131.60246718, lonPeriRate: 0.00268329,
    lonNodeDeg: 76.67984255, lonNodeRate: -0.27769418,
    meanLonRate: 58517.81538729,
  },
  earth: {
    ecc: 0.01671123, eccRate: -0.00004392,
    incDeg: -0.00001531, incRate: -0.01294668,
    lonPeriDeg: 102.93768193, lonPeriRate: 0.32327364,
    lonNodeDeg: 0.0, lonNodeRate: 0.0,
    meanLonRate: 35999.37244981,
  },
  mars: {
    ecc: 0.0933941, eccRate: 0.00007882,
    incDeg: 1.84969142, incRate: -0.00813131,
    lonPeriDeg: -23.94362959, lonPeriRate: 0.44441088,
    lonNodeDeg: 49.55953891, lonNodeRate: -0.29257343,
    meanLonRate: 19140.30268499,
  },
  jupiter: {
    ecc: 0.04838624, eccRate: -0.00013253,
    incDeg: 1.30439695, incRate: -0.00183714,
    lonPeriDeg: 14.72847983, lonPeriRate: 0.21252668,
    lonNodeDeg: 100.47390909, lonNodeRate: 0.20469106,
    meanLonRate: 3034.74612775,
  },
  saturn: {
    ecc: 0.05386179, eccRate: -0.00050991,
    incDeg: 2.48599187, incRate: 0.00193609,
    lonPeriDeg: 92.59887831, lonPeriRate: -0.41897216,
    lonNodeDeg: 113.66242448, lonNodeRate: -0.28867794,
    meanLonRate: 1222.49362201,
  },
  uranus: {
    ecc: 0.04725744, eccRate: -0.00004397,
    incDeg: 0.77263783, incRate: -0.00242939,
    lonPeriDeg: 170.9542763, lonPeriRate: 0.40805281,
    lonNodeDeg: 74.01692503, lonNodeRate: 0.04240589,
    meanLonRate: 428.48202785,
  },
  neptune: {
    ecc: 0.00859048, eccRate: 0.00005105,
    incDeg: 1.77004347, incRate: 0.00035372,
    lonPeriDeg: 44.96476227, lonPeriRate: -0.32241464,
    lonNodeDeg: 131.78422574, lonNodeRate: -0.00508664,
    meanLonRate: 218.45945325,
  },
  // Pluto 来自同一张表的 Table 2（1800–2050 年有效），它是唯一偏心率、倾角都很大的「行星级」轨道
  pluto: {
    ecc: 0.2488273, eccRate: 0.0000517,
    incDeg: 17.14001206, incRate: 0.00004818,
    lonPeriDeg: 224.06891629, lonPeriRate: -0.04062942,
    lonNodeDeg: 110.30393684, lonNodeRate: -0.01183482,
    meanLonRate: 145.20780515,
  },
};
