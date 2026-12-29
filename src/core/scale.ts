import { state } from './state';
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

/**
 * 观测压缩模式下，把明显小于地球的行星（水星、火星、冥王星）按幂律略微放大，
 * 让它们在全景里不至于只剩一个像素；真实距离模式保持真实半径比例（1）。
 * 例：水星 ×1.40、火星 ×1.25、冥王星 ×1.55（封顶），金星 / 地球及更大行星为 1。
 */
export const COMPACT_SIZE_BOOST_MAX = 1.55;
export function planetSizeBoost(planet: PlanetData, blend: number = state.scaleBlend): number {
  const base = visualRadiusForPlanet(planet);
  if (base >= EARTH_VISUAL_R) return 1;
  const want = Math.min(COMPACT_SIZE_BOOST_MAX, Math.max(1, Math.pow(EARTH_VISUAL_R / base, 0.35)));
  if (blend <= 0) return want;
  if (blend >= 1) return 1;
  return want * Math.pow(1 / want, blend);
}

export function visualRadiusForMoon(parent: PlanetData, moon: MoonData): number {
  return Math.max(0.038, (moon.radiusKm / parent.radiusKm) * visualRadiusForPlanet(parent));
}
