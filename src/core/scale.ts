import { state } from './state';
import { clamp, lerp } from './utils';
import { AU_TO_UNITS_REAL, EARTH_RADIUS_KM, EARTH_VISUAL_R, SUN_VISUAL_R, SUN_VISUAL_R_COMPACT } from './constants';
import type { MoonData, PlanetData } from '../data/bodies';

/**
 * 尺度换算按 scaleBlend（0 = 观测压缩，1 = 真实距离）做指数插值：
 * 切换模式时与相机距离用同一条指数曲线，画面里系统的大小变化才是均匀的。
 */

/** 太阳的基准视觉半径：观测压缩适当缩小（13），真实距离按比例 89.6（与行星同一比例尺） */
export function sunRadiusFor(blend: number = state.scaleBlend): number {
  if (blend <= 0) return SUN_VISUAL_R_COMPACT;
  if (blend >= 1) return SUN_VISUAL_R;
  return SUN_VISUAL_R_COMPACT * Math.pow(SUN_VISUAL_R / SUN_VISUAL_R_COMPACT, blend);
}

export function orbitRadiusFor(planet: PlanetData, blend: number = state.scaleBlend): number {
  const compact = planet.orbitCompact;
  const real = planet.au * AU_TO_UNITS_REAL;
  if (blend <= 0) return compact;
  if (blend >= 1) return real;
  return compact * Math.pow(real / compact, blend);
}

export function visualRadiusForPlanet(planet: PlanetData): number {
  if ("category" in planet) return Math.max(.28,planet.radiusKm / EARTH_RADIUS_KM);
  return (planet.radiusKm / EARTH_RADIUS_KM) * EARTH_VISUAL_R;
}

/** 压缩模式的基础比例，近景取景、卫星避让和缩放限制均以此为准。 */
export const COMPACT_SIZE_BOOST_MAX = 1.55;
export function planetSizeBoost(planet: PlanetData, blend: number = state.scaleBlend): number {
  const base = visualRadiusForPlanet(planet);
  if (base >= EARTH_VISUAL_R) return 1;
  const want = Math.min(COMPACT_SIZE_BOOST_MAX, Math.max(1, Math.pow(EARTH_VISUAL_R / base, 0.35)));
  if (blend <= 0) return want;
  if (blend >= 1) return 1;
  return want * Math.pow(1 / want, blend);
}

const innerPlanets = new Set(['mercury', 'venus', 'earth', 'mars']);

/** 压缩全景按半径的平方根缩小尺寸差异。窄屏补偿封顶，避免相邻轨道上的星体过大。 */
export function innerPlanetRadius(
  planet: PlanetData, base: number, pixelsPerUnit: number, overview: number, blend: number
): number {
  if (!innerPlanets.has(planet.id) || overview <= 0 || blend >= 1) return base;
  // 以地球为基准，默认视图尽量达到 4.2 CSS 像素半径。
  const earth = clamp(4.2 / pixelsPerUnit, 2.7, 3.15);
  const radius = earth * Math.sqrt(planet.radiusKm / EARTH_RADIUS_KM);
  const weight = (1 - (1 - overview) ** 2) * (1 - blend);
  return lerp(base, radius, weight);
}

export function visualRadiusForMoon(parent: PlanetData, moon: MoonData): number {
  return Math.max(0.038, (moon.radiusKm / parent.radiusKm) * visualRadiusForPlanet(parent));
}
