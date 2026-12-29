import { updateExtended } from '../scene/extended';
import { moonPose } from './ephemeris';
import { sampleOrbit } from './orbitPath';
import { PLANETS, SUN, TAU } from '../data/bodies';
import { DEG } from './constants';
import { orbitSunUniforms, planetObjects, rt, state } from './state';
import { innerPlanetRadius, orbitRadiusFor, planetSizeBoost } from './scale';
import { easeInOutSmoother } from './utils';

/** 行星在屏幕上的最小半径（CSS px）：仅用于「观测压缩」的美化补偿 */
const MIN_PLANET_PX = 1.8;

export function applyPlanetScale(): void {
  const tanHalf = Math.tan((rt.camera.fov * DEG) / 2) / rt.camera.zoom;
  const halfH = window.innerHeight / 2;
  const pixelsPerUnit = halfH / (Math.max(rt.camera.position.length(), 1e-3) * tanHalf);
  // 最小屏幕半径只衬「观测压缩」；切到真实距离时随 scaleBlend 平滑归零，
  // 此时行星严格按真实半径比例绘制（亚像素行星由 labels.ts 的同色星点标位，不放大本体）。
  const floorPx = MIN_PLANET_PX * Math.max(0, 1 - state.scaleBlend);
  PLANETS.forEach((planet) => {
    const obj = planetObjects.get(planet.id);
    if (!obj) return;
    const base = obj.baseVisualRadius * planetSizeBoost(planet);
    const radius = innerPlanetRadius(planet, base, pixelsPerUnit, orbitSunUniforms.uOverview.value, state.scaleBlend);
    const dist = rt.camera.position.distanceTo(obj.worldPos);
    const rPx = (radius / (Math.max(dist, 1e-3) * tanHalf)) * halfH;
    const k = floorPx > 0 && rPx < floorPx ? Math.min(floorPx / Math.max(rPx, 1e-6), 80) : 1;
    obj.visualRadius = radius * k;
    obj.tiltGroup.scale.setScalar(obj.visualRadius / obj.baseVisualRadius);
    obj.pick.scale.setScalar(Math.max(obj.visualRadius * 1.25, 0.34));
  });
}

/** 把当前 scaleBlend 应用到所有行星的轨道半径与轨道线 */
export function applyScaleBlend(): void {
  PLANETS.forEach((planet) => {
    const obj = planetObjects.get(planet.id);
    if (!obj) return;
    obj.orbitRadius = orbitRadiusFor(planet);
  });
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

// 从当前形状继续过渡，连续点按开关也不会瞬移。只在动画帧更新坐标，
// 避免提前覆盖 prevWorldPos，导致聚焦中的相机漏掉本帧位移。
const shape = { ecc: 0, inc: 0, fromEcc: 0, fromInc: 0, t: 1 };

export function setOrbitFlags(flags: { ecc?: boolean; inc?: boolean }): void {
  if (flags.ecc !== undefined) state.useEcc = flags.ecc;
  if (flags.inc !== undefined) state.useInc = flags.inc;
  shape.fromEcc = shape.ecc;
  shape.fromInc = shape.inc;
  shape.t = 0;
}

export function updateBodies(days: number, dt = 0): void {
  shape.t = state.reducedMotion ? 1 : Math.min(1, shape.t + dt / 0.65);
  const blend = easeInOutSmoother(shape.t);
  shape.ecc = shape.fromEcc + (Number(state.useEcc) - shape.fromEcc) * blend;
  shape.inc = shape.fromInc + (Number(state.useInc) - shape.fromInc) * blend;
  for (const planet of PLANETS) {
    const obj = planetObjects.get(planet.id);
    if (!obj) continue;
    obj.prevWorldPos.copy(obj.worldPos);
    obj.moons.forEach((m) => m.prevWorldPos.copy(m.worldPos));

    sampleOrbit(planet, days, obj.orbitRadius, shape.ecc, shape.inc, obj.orbitLine.matrix, obj.system.position);
    obj.orbitLine.matrixWorldNeedsUpdate = true;

    const spin = (TAU * days) / planet.rotationDays;
    obj.mesh.rotation.y = spin;
    if (obj.hires) obj.hires.rotation.y = spin; // 冥王星的高精度模型跟着本体自转
    if (obj.clouds) obj.clouds.rotation.y = spin * 1.08 + 0.35;

    obj.moons.forEach((m) => {
      if (m.id === 'moon') {
        const sun = Math.atan2(obj.system.position.z, -obj.system.position.x);
        const p = moonPose(state.simTime,sun);
        obj.moonPlane.rotation.set(p.inc,p.node,0,'YXZ');
        m.marker.rotation.set(0,p.anomaly,p.correction,'YXZ');
        m.orbitLine.rotation.set(0,p.anomaly,p.correction,'YXZ');
      } else m.marker.rotation.y = m.phaseDeg * DEG + (TAU * days) / m.data.periodDays;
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

  updateExtended(days, shape.inc);
  if (rt.sunMesh) rt.sunMesh.rotation.y = (TAU * days) / SUN.rotationDays;
}
