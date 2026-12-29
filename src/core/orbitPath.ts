import { Matrix4, Vector3 } from 'three';
import { ORBITAL_ELEMENTS, type PlanetData } from '../data/bodies';
import { DEG } from './constants';

const rotation = new Matrix4();
const axes = new Vector3();

/**
 * 轨道线与行星共用同一变换。局部圆上的 (cos E, 0, -sin E) 先沿短轴
 * 缩放，再将焦点移到太阳，最后依次旋转近心点幅角、倾角和升交点黄经。
 */
export function sampleOrbit(
  planet: PlanetData, days: number, radius: number, eccentricity: number, inclination: number,
  matrix: Matrix4, position: Vector3
): void {
  const el = ORBITAL_ELEMENTS[planet.id];
  const T = days / 36525;
  const e = eccentricity * Math.max(0, el.ecc + el.eccRate * T);
  const inc = inclination * (el.incDeg + el.incRate * T) * DEG;
  const peri = (el.lonPeriDeg + el.lonPeriRate * T) * DEG;
  const node = (el.lonNodeDeg + el.lonNodeRate * T) * DEG;
  const M = (planet.meanLonDeg + el.meanLonRate * T) * DEG - peri;

  matrix.makeRotationY(node)
    .multiply(rotation.makeRotationX(inc))
    .multiply(rotation.makeRotationY(peri - node))
    .scale(axes.set(radius, radius, radius * Math.sqrt(1 - e * e)));
  matrix.setPosition(axes.setFromMatrixColumn(matrix, 0).multiplyScalar(-e));

  let E = M + e * Math.sin(M);
  for (let k = 0; k < 8; k++) {
    const correction = (M - E + e * Math.sin(E)) / (1 - e * Math.cos(E));
    E += correction;
    if (Math.abs(correction) < 1e-11) break;
  }
  position.set(Math.cos(E), 0, -Math.sin(E)).applyMatrix4(matrix);
}
