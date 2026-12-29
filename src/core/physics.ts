import { Vector3, Matrix4 } from 'three';
import { sampleSmallBody } from './extraOrbit';
import { extraById } from '../data/extended';
import { KM_PER_AU } from 'astronomy-engine';
import { heliocentric } from './ephemeris';
import type { Body } from '../types';

// km³/s²，JPL Planetary / Satellite Physical Parameters 与 SBDB。未知质量不作估算。
const gm: Record<string, number> = {
  sun: 132712440041,
  mercury: 22031.87,
  venus: 324858.59,
  earth: 398600.44,
  mars: 42828.38,
  jupiter: 126686534,
  saturn: 37931207,
  uranus: 5793951,
  neptune: 6835100,
  pluto: 869.6,
  moon: 4902.8,
  phobos: 0.0007087,
  deimos: 0.0000962,
  io: 5959.91547,
  europa: 3202.7121,
  ganymede: 9887.83275,
  callisto: 7179.2834,
  mimas: 2.50349,
  enceladus: 7.21037,
  tethys: 41.21353,
  dione: 73.11607,
  rhea: 153.94175,
  titan: 8978.1371,
  iapetus: 120.51511,
  ariel: 83.5,
  umbriel: 85.1,
  titania: 226.9,
  oberon: 205.3,
  miranda: 4.3,
  triton: 1428.49546,
  charon: 106.1,
  ceres: 62.6284,
  vesta: 17.28828,
  pallas: 13.63,
  eros: 0.0004463,
  eris: 1108,
  haumea: 267,
};
export function metrics(body: Body) {
  const r = body.data.radiusKm;
  const rotation = Math.abs(body.type === 'moon' ? body.data.periodDays : body.data.rotationDays);
  const speed =
    body.type === 'moon'
      ? (2 * Math.PI * body.data.distKm) / Math.abs(body.data.periodDays) / 86400
      : body.type === 'planet'
        ? body.data.orbitalSpeed
        : NaN;
  return [
    r * 2,
    gm[body.id] / 6.6743e-20,
    (4 * Math.PI * r ** 3) / 3,
    (gm[body.id] * 1000) / (r * r),
    (2 * Math.PI * r) / (rotation * 86400),
    speed,
    rotation,
    body.type === 'star' ? NaN : Math.abs(body.data.periodDays),
  ];
}

export function positionKm(body: Body, date: Date): number[] {
  if (body.type === 'moon' && body.id !== 'moon') {
    const parent = positionKm(body.parent, date);
    const offset = body.worldPos.clone().sub(body.parent.worldPos).setLength(body.data.distKm).toArray();
    return parent.map((v, i) => v + offset[i]);
  }
  const extra = extraById.get(body.id);
  if (extra?.elements)
    return sampleSmallBody(extra, date.getTime() / 86400000 + 2440587.5, new Vector3(), new Matrix4())
      .multiplyScalar(KM_PER_AU)
      .toArray();
  return heliocentric(body.id, date).map((n) => n * KM_PER_AU);
}
export function distanceKm(a: Body, b: Body, date: Date) {
  const end = positionKm(b, date);
  return Math.hypot(...positionKm(a, date).map((v, i) => v - end[i]));
}
export const LIGHT_SPEED = 299792.458;
