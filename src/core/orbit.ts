import * as THREE from 'three';
import { J2000_MS, ORBITAL_ELEMENTS, PLANETS, SUN, TAU, type PlanetData } from '../data/bodies';
import { DEG, STARDATE_MS } from './constants';
import { planetObjects, rt, state } from './state';
import { orbitRadiusFor, planetSizeBoost } from './scale';
import { easeInOutSmoother } from './utils';

/** 行星在屏幕上的最小半径（CSS px）：仅用于「观测压缩」的美化补偿 */
const MIN_PLANET_PX = 1.8;

export function applyPlanetScale(): void {
  const tanHalf = Math.tan((rt.camera.fov * DEG) / 2);
  const halfH = window.innerHeight / 2;
  // 最小屏幕半径只衬「观测压缩」；切到真实距离时随 scaleBlend 平滑归零，
  // 此时行星严格按真实半径比例绘制（亚像素行星由 labels.ts 的同色星点标位，不放大本体）。
  const floorPx = MIN_PLANET_PX * Math.max(0, 1 - state.scaleBlend);
  PLANETS.forEach((planet) => {
    const obj = planetObjects.get(planet.id);
    if (!obj) return;
    const boost = planetSizeBoost(planet);
    const dist = rt.camera.position.distanceTo(obj.worldPos);
    const rPx = (obj.baseVisualRadius * boost / (Math.max(dist, 1e-3) * tanHalf)) * halfH;
    const k = floorPx > 0 && rPx < floorPx ? Math.min(floorPx / Math.max(rPx, 1e-6), 80) : 1;
    const scale = boost * k;
    obj.tiltGroup.scale.setScalar(scale);
    obj.visualRadius = obj.baseVisualRadius * scale;
    obj.pick.scale.setScalar(Math.max(obj.visualRadius * 1.25, 0.34));
  });
}

/** 把当前 scaleBlend 应用到所有行星的轨道半径与轨道线 */
export function applyScaleBlend(): void {
  PLANETS.forEach((planet) => {
    const obj = planetObjects.get(planet.id);
    if (!obj) return;
    obj.orbitRadius = orbitRadiusFor(planet);
    obj.orbitLine.scale.setScalar(obj.orbitRadius);
  });
  applyPlanetScale();
}

/** 开始一次尺度过渡：轨道半径、轨道线与太阳半径一起平滑变化 */
export function startScaleBlend(target: number, duration: number): void {
  state.scaleFrom = state.scaleBlend;
  state.scaleTo = target;
  state.scaleT = 0;
  state.scaleDur = Math.max(0.05, duration);
}

/** 每帧推进尺度过渡；返回是否正在过渡 */
export function updateScaleBlend(dt: number): boolean {
  if (state.scaleT >= 1) return false;
  state.scaleT = Math.min(1, state.scaleT + dt / state.scaleDur);
  const e = easeInOutSmoother(state.scaleT);
  state.scaleBlend = state.scaleFrom + (state.scaleTo - state.scaleFrom) * e;
  applyScaleBlend();
  return true;
}

interface Vec3Like {
  x: number;
  y: number;
  z: number;
}

/**
 * 由 JPL 近似轨道要素求行星的日心黄道坐标（AU，Z 轴指向黄北极）。
 * useEcc / useInc 关闭时分别退化为正圆、共面轨道。
 */
export function heliocentricAU(
  planet: PlanetData,
  days: number,
  useEcc: boolean,
  useInc: boolean,
  out: Vec3Like = { x: 0, y: 0, z: 0 }
): Vec3Like {
  const el = ORBITAL_ELEMENTS[planet.id];
  const T = days / 36525;
  const a = planet.au;
  const e = useEcc ? Math.max(0, el.ecc + el.eccRate * T) : 0;
  const inc = useInc ? (el.incDeg + el.incRate * T) * DEG : 0;
  const L = (planet.meanLonDeg + el.meanLonRate * T) * DEG;
  const peri = (el.lonPeriDeg + el.lonPeriRate * T) * DEG;
  const node = (el.lonNodeDeg + el.lonNodeRate * T) * DEG;
  const w = peri - node;
  const M = L - peri;

  // 解开普勒方程 M = E - e·sinE
  let E = M + e * Math.sin(M);
  for (let k = 0; k < 8; k++) {
    const dE = (M - (E - e * Math.sin(E))) / (1 - e * Math.cos(E));
    E += dE;
    if (Math.abs(dE) < 1e-11) break;
  }

  const xo = a * (Math.cos(E) - e);
  const yo = a * Math.sqrt(1 - e * e) * Math.sin(E);

  // 近地点幅角 → 轨道倾角 → 升交点黄经
  const cw = Math.cos(w);
  const sw = Math.sin(w);
  const x1 = xo * cw - yo * sw;
  const y1 = xo * sw + yo * cw;
  const ci = Math.cos(inc);
  const si = Math.sin(inc);
  const y2 = y1 * ci;
  const z2 = y1 * si;
  const cn = Math.cos(node);
  const sn = Math.sin(node);

  out.x = x1 * cn - y2 * sn;
  out.y = x1 * sn + y2 * cn;
  out.z = z2;
  return out;
}

/** 轨道线：单位半长轴（a = 1），场景坐标（Y 向上），便于按 orbitRadius 统一缩放 */
export function buildOrbitGeometry(
  planet: PlanetData,
  useEcc: boolean,
  useInc: boolean,
  segments = 288
): THREE.BufferGeometry {
  const el = ORBITAL_ELEMENTS[planet.id];
  const e = useEcc ? el.ecc : 0;
  const inc = useInc ? el.incDeg * DEG : 0;
  const node = el.lonNodeDeg * DEG;
  const w = (el.lonPeriDeg - el.lonNodeDeg) * DEG;
  const cw = Math.cos(w);
  const sw = Math.sin(w);
  const ci = Math.cos(inc);
  const si = Math.sin(inc);
  const cn = Math.cos(node);
  const sn = Math.sin(node);

  const positions = new Float32Array(segments * 3);
  for (let i = 0; i < segments; i++) {
    const E = (i / segments) * TAU;
    const xo = Math.cos(E) - e;
    const yo = Math.sqrt(1 - e * e) * Math.sin(E);
    const x1 = xo * cw - yo * sw;
    const y1 = xo * sw + yo * cw;
    const y2 = y1 * ci;
    const z2 = y1 * si;
    const x = x1 * cn - y2 * sn;
    const y = x1 * sn + y2 * cn;
    positions[i * 3] = x;
    positions[i * 3 + 1] = z2;
    positions[i * 3 + 2] = -y;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  return geo;
}

/** 偏心率 / 倾角开关变化后重建全部轨道线，并立即刷新行星位置 */
export function setOrbitFlags(flags: { ecc?: boolean; inc?: boolean }): void {
  if (flags.ecc !== undefined) state.useEcc = flags.ecc;
  if (flags.inc !== undefined) state.useInc = flags.inc;

  PLANETS.forEach((planet) => {
    const obj = planetObjects.get(planet.id);
    if (!obj) return;
    const old = obj.orbitLine.geometry;
    const geo = buildOrbitGeometry(planet, state.useEcc, state.useInc);
    obj.orbitLine.geometry = geo;
    if (old && old !== rt.planetOrbitUnitGeometry) old.dispose();
  });

  updateBodies((state.simTime - J2000_MS) / STARDATE_MS);
}

const posAU: Vec3Like = { x: 0, y: 0, z: 0 };

export function updateBodies(days: number): void {
  for (const planet of PLANETS) {
    const obj = planetObjects.get(planet.id);
    if (!obj) continue;
    obj.prevWorldPos.copy(obj.worldPos);
    obj.moons.forEach((m) => m.prevWorldPos.copy(m.worldPos));

    // 真实距离模式下按 AU 线性映射；观测压缩模式下按各自 orbitCompact 等比缩放
    const scale = obj.orbitRadius / planet.au;
    const p = heliocentricAU(planet, days, state.useEcc, state.useInc, posAU);
    obj.system.position.set(p.x * scale, p.z * scale, -p.y * scale);

    const spin = (TAU * days) / planet.rotationDays;
    obj.mesh.rotation.y = spin;
    if (obj.hires) obj.hires.rotation.y = spin; // 冥王星的高精度模型跟着本体自转
    if (obj.clouds) obj.clouds.rotation.y = spin * 1.08 + 0.35;

    obj.moons.forEach((m) => {
      m.marker.rotation.y = m.phaseDeg * DEG + (TAU * days) / m.data.periodDays;
    });
  }

  for (const planet of PLANETS) {
    const obj = planetObjects.get(planet.id);
    if (!obj) continue;
    obj.worldPos.copy(obj.system.position);
    obj.moons.forEach((m) => {
      m.mesh.getWorldPosition(m.worldPos);
    });
  }

  if (rt.sunMesh) rt.sunMesh.rotation.y = (TAU * days) / SUN.rotationDays;

  // 位置更新完后再按当前相机距离补一次“最小屏幕尺寸”
  applyPlanetScale();
}
