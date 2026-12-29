import * as THREE from 'three';
import { AU_TO_UNITS_REAL, COMPACT_OUTER, DEG } from '../core/constants';
import { planetSizeBoost, sunRadiusFor, visualRadiusForPlanet } from '../core/scale';
import { easeInOutSmoother, lerp } from '../core/utils';
import { dom, orbitSunUniforms, rt, state, tmpV1, tmpV2, tmpV3 } from '../core/state';
import { sampleTransition } from './transition';
import type { Body, Flight } from '../types';

export function getTanHalfFov(): number {
  return Math.tan((rt.camera.fov * DEG) / 2);
}

export function computeGlobalPose(): { pos: THREE.Vector3; dist: number } {
  const w = window.innerWidth;
  const h = window.innerHeight;
  const aspect = w / h;
  const tan = getTanHalfFov();
  // 真实距离下若把海王星也框进来，行星会小到看不见；默认取景到土星轨道，天王星 / 海王星缩小视图即可见
  const outer = state.mode === 'real' ? 9.5549 * AU_TO_UNITS_REAL + 40 : COMPACT_OUTER + 9;
  const fill = aspect < 0.85 ? 0.93 : 0.7;
  // 压缩全景略微俯视，让内圈的行星与太阳分开。宽屏也为外侧轨道留出纵向空间。
  const compact = state.mode === 'compact';
  const framingAspect = compact ? Math.min(aspect, 1.55) : aspect;
  // 手机横屏：屏幕又宽又矮，若按宽度取景会让外圈轨道上下被裁掉；改为让外圈刚好落在「顶栏—底栏」的空白带里
  const dist = isCompactLayout() && aspect > 1
    ? outer / (tan * 0.72)
    : outer / (tan * Math.max(framingAspect, 0.28) * fill);
  const dir = (compact ? new THREE.Vector3(-0.57, 0.8, 1) : new THREE.Vector3(0.1, 0.42, 1)).normalize();
  return { pos: dir.multiplyScalar(dist), dist };
}

export function computeFocusPose(body: Body): THREE.Vector3 {
  const w = window.innerWidth;
  const h = window.innerHeight;
  const aspect = w / h;
  const tan = getTanHalfFov();
  // 行星的取景半径用「基准 × 压缩放大」，不含最小屏幕尺寸补偿（那是为远景可见性加的临时放大）
  const r =
    body.type === 'planet'
      ? visualRadiusForPlanet(body.data) * planetSizeBoost(body.data, state.scaleTo)
      : body.type === 'star' ? sunRadiusFor(state.scaleTo) : body.visualRadius;
  let dist: number;

  if (body.type === 'star') {
    dist = Math.max(r * 5.2, (r * 1.12) / (tan * aspect * 0.82));
    const dir = new THREE.Vector3(0.2, 0.24, 1).normalize();
    return dir.multiplyScalar(dist * (isCompactLayout() ? 1.2 : 1));
  }

  if (body.type === 'moon') {
    dist = Math.max(r * 7.6, (r * 1.05) / (tan * aspect * 0.52));
    // 卫星可能悬在明亮行星前，窄屏上限制距离
    if (aspect < 0.85) dist = Math.min(dist, r * 14);
  } else {
    const base = r * (body.id === 'saturn' ? 9.2 : 8.4);
    const hasMoons = body.moons.length > 0;
    const nearestOrbit = hasMoons ? body.moons[0].orbitRadius : 0;
    dist = base;

    if (aspect < 0.85) {
      const byMoon = hasMoons ? nearestOrbit / (tan * aspect * 0.76) : r / (tan * aspect * 0.56);
      const byRing = body.id === 'saturn' ? (r * 2.32) / (tan * aspect * 0.78) : 0;
      dist = Math.max(base, byMoon, byRing);
    } else {
      if (hasMoons) dist = Math.max(dist, nearestOrbit / (tan * aspect * 0.7));
      if (body.id === 'saturn') dist = Math.max(dist, (r * 2.32) / (tan * aspect * 0.78));
    }
  }

  // 把相机放在受光一侧，并偏离正对太阳的方向，留出清晰的晨昏线
  tmpV1.copy(body.worldPos).negate();
  tmpV1.y = 0;
  if (tmpV1.lengthSq() < 1e-6) tmpV1.set(0, 0, -1);
  tmpV1.normalize();

  // 彗星活跃期，留出背日方向的空间，避免镜头正对彗尾。
  if (body.type === 'planet' && (body.cometActivity ?? 0) > 0.2) {
    const side = tmpV1.clone().applyAxisAngle(rt.camera.up, -66 * DEG);
    side.y = 0.55;
    return side.normalize().multiplyScalar(r * (isCompactLayout() ? 34 : 26));
  }

  const elevation = body.type === 'moon' ? 0.3 : 0.4;
  let bestDir = new THREE.Vector3(0, 0, 1);
  let bestScore = -Infinity;
  const candidates = body.id === 'saturn' ? [52, -52, 128, -128, 78, -78] : [52, -52];
  // 当前相机相对该天体的方向：非土星在 ±52° 两个受光机位里挑离当前视角更近的一个，少绕一大圈
  const camDir = tmpV2.copy(rt.camera.position).sub(body.worldPos).normalize().clone();
  for (const angle of candidates) {
    const hdir = tmpV1.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), angle * DEG);
    const dir = new THREE.Vector3(hdir.x, elevation, hdir.z).normalize();
    let score = 0;
    if (body.type === 'planet' && body.id === 'saturn') {
      // 土星环面法线（世界坐标）
      const ringNormal = new THREE.Vector3(
        -Math.sin(body.data.tiltDeg * DEG),
        Math.cos(body.data.tiltDeg * DEG),
        0
      );
      score = dir.dot(ringNormal);
    } else {
      score = dir.dot(camDir);
      if (body.type === 'moon') {
        // 避免选到母星挡在镜头与卫星之间的机位。
        const towardParent = body.parent.worldPos.clone().sub(body.worldPos);
        const along = towardParent.dot(dir);
        if (along > 0 &&
            towardParent.cross(dir).length() < body.parent.visualRadius * 1.3 + r) score -= 3;
      }
    }
    if (score > bestScore) {
      bestScore = score;
      bestDir = dir;
    }
  }

  // 手机（竖屏 / 横屏）可用画面比桌面更矮：把聚焦机位稍拉远一点，星体（含土星环）不贴边、不压到面板
  return bestDir.multiplyScalar(dist * (isCompactLayout() ? 1.14 : 1));
}

/** 手机布局（竖屏 ≤820 宽，或横屏 ≤520 高）——与 CSS 的断点保持一致 */
export function isCompactLayout(): boolean {
  return window.matchMedia('(max-width: 820px), (orientation: landscape) and (max-height: 520px)').matches;
}

/**
 * 视图偏移（像素）：把 3D 画面的中心挪到「没有被文字面板占住的空白区域」中央。
 * setViewOffset 的偏移会让画面内容朝反方向移动（偏移 +x → 内容左移 x、偏移 +y → 内容上移 y），
 * 所以取「画面中心 − 空白区中心」。
 */
export function targetViewShift(focus: Body | null): { x: number; y: number } {
  const w = window.innerWidth;
  const h = window.innerHeight;

  if (state.immersive) return { x: 0, y: 0 };

  const explorer = dom.explorer;
  if (explorer && !explorer.hidden) {
    const rect = explorer.getBoundingClientRect();
    const below = rect.width > w * 0.8;
    const top = document.querySelector('.topbar')!.getBoundingClientRect().bottom;
    const bottom = below ? rect.top : dom.dock.getBoundingClientRect().top;
    return { x: below ? 0 : (w - rect.left) / 2, y: (h - top - bottom) / 2 };
  }

  // 收起原来的文字面板，沿用现有平滑偏移，不改动用户的旋转和缩放。
  if (dom.timePanel && !dom.timePanel.hidden) {
    if (!focus && !isCompactLayout()) return { x: -w * 0.065, y: 0 };
    const panel = dom.timePanel.getBoundingClientRect();
    const top = document.querySelector('.topbar')?.getBoundingClientRect().bottom ?? 0;
    if (isCompactLayout() && w <= h) {
      return { x: 0, y: Math.round((h - top - panel.top) / 2) };
    }
    return { x: -Math.round(panel.right / 2), y: Math.round((h - top - dom.dock.getBoundingClientRect().top) / 2) };
  }

  if (!isCompactLayout()) {
    // 桌面：沿用原来的水平偏移（左侧 hero / 右侧详情面板）
    if (focus) return { x: w >= 1260 ? w * 0.125 : w * 0.105, y: 0 };
    return { x: -w * 0.065, y: 0 };
  }

  // 手机（竖屏 / 横屏）：按实际布局量出未被遮挡的空白矩形
  const landscape = w > h;
  const bar = document.querySelector('.topbar')?.getBoundingClientRect();
  const dockTop = dom.dock ? dom.dock.getBoundingClientRect().top : h;
  let left = 0;
  let right = w;
  let top = bar ? bar.bottom : 0;
  let bottom = dockTop;

  if (!focus) {
    // 全景：hero 在竖屏占上方、横屏占左侧
    if (dom.hero) {
      const hr = dom.hero.getBoundingClientRect();
      if (hr.width > 0 && hr.height > 0) {
        if (landscape) left = Math.min(w * 0.5, hr.right + 10);
        else top = Math.min(h * 0.6, hr.bottom + 6);
      }
    }
  } else if (dom.detail) {
    // 聚焦：详情面板在竖屏是底部抽屉（占下方），横屏是右侧面板（占右侧）
    // 用 offsetTop / offsetLeft 而不是 getBoundingClientRect，避免面板入场位移的 transform 干扰测量
    const det = dom.detail as HTMLElement;
    const detTop = det.offsetTop;
    const detLeft = det.offsetLeft;
    const detW = det.offsetWidth;
    if (detW > 0) {
      if (landscape) right = Math.max(w * 0.5, detLeft);
      else bottom = Math.min(h * 0.85, detTop);
    }
  }

  const cx = (left + right) / 2;
  const cy = (top + bottom) / 2;
  return { x: Math.round(w / 2 - cx), y: Math.round(h / 2 - cy) };
}

export function setControlLimits(body: Body | null): void {
  const controls = rt.controls;
  if (!body) {
    // 用目标模式的太阳半径（切换途中 blend 还没走完，用 blend 会把相机夹在旧尺度上）
    controls.minDistance = sunRadiusFor(state.mode === 'real' ? 1 : 0) * 4.3;
    controls.maxDistance = 60000;
    return;
  }
  if (body.type === 'star') {
    const r = sunRadiusFor(state.scaleTo);
    controls.minDistance = r * 1.55;
    controls.maxDistance = r * 24;
  } else if (body.type === 'moon') {
    controls.minDistance = Math.max(body.visualRadius * 2.2, 0.085);
    controls.maxDistance = 80;
  } else {
    // 同取景半径：不含最小屏幕尺寸补偿，否则在远景里点行星会被 minDistance 弹开
    const r = visualRadiusForPlanet(body.data) * planetSizeBoost(body.data, state.scaleTo);
    controls.minDistance = Math.max(r * 1.3, 0.3);
    controls.maxDistance = 600;
  }
}

const ORIGIN = new THREE.Vector3();
const spherical = new THREE.Spherical();
export const MOON_EXIT_DURATION = 2.05;

function samplePose(f: Flight, e: number, position: THREE.Vector3, target: THREE.Vector3): void {
  const from = f.source?.worldPos ?? f.startTarget;
  const to = f.destination?.worldPos ?? ORIGIN;
  const { distance, progress } = sampleTransition(f.start.radius, f.end.radius, from.distanceTo(to), e);
  target.lerpVectors(from, to, progress);
  const arc = Math.sin(Math.PI * e);
  const phi = lerp(f.start.phi, f.end.phi, e);
  const pole = f.pitchArc > 0 ? 0.18 : Math.PI - 0.18;
  spherical.set(distance, lerp(phi, pole, Math.abs(f.pitchArc) * arc),
    lerp(f.start.theta, f.end.theta, e) + f.yawArc * arc);
  position.setFromSpherical(spherical).add(target);
}

// 只在直达路径会掠过母星表面时绕行。天王星的卫星轨道近乎竖直，
// 因而同时试算俯仰和水平绕行，优先选择转动幅度较小的安全路径。
function planMoonPass(f: Flight): void {
  const parents = [f.source, f.destination]
    .flatMap(body => body?.type === 'moon' ? [body.parent] : []);
  if (!parents.length) return;
  let best = -Infinity;
  let pitch = 0;
  let yaw = 0;
  for (const [p, y] of [[0, 0], [.32, 0], [0, .55], [0, -.55], [.65, 0], [0, 1.1], [0, -1.1], [-.55, 0]]) {
    f.pitchArc = p;
    f.yawArc = y;
    let clearance = Infinity;
    for (let i = 1; i < 48; i++) {
      samplePose(f, i / 48, tmpV1, tmpV2);
      for (const parent of parents) {
        clearance = Math.min(clearance, tmpV1.distanceTo(parent.worldPos) / parent.visualRadius);
      }
    }
    if (clearance >= 1.35) return;
    if (clearance > best) {
      best = clearance;
      pitch = p;
      yaw = y;
    }
  }
  f.pitchArc = pitch;
  f.yawArc = yaw;
}

// 只记住本次卫星观测的母星机位。保存相对角度和距离，返回时仍跟随公转中的母星。
let parentView: { planet: Body; pose: THREE.Spherical } | null = null;

function flightEnd(body: Body | null, leaving: Body | null, start: THREE.Spherical): THREE.Spherical {
  if (body?.type === 'moon') {
    if (leaving === body.parent) {
      // 尚在飞向母星时就点击卫星，使用原定落点，避免记住半途的全景机位。
      const flight = state.flying;
      const pose = flight?.destination === leaving ? flight.end : start;
      parentView = { planet: leaving, pose: pose.clone() };
    } else if (body.parent !== parentView?.planet) {
      parentView = null;
    }
  } else {
    const saved = parentView;
    parentView = null;
    if (saved && body === saved.planet && leaving?.type === 'moon' && leaving.parent === body) {
      return saved.pose;
    }
  }
  return new THREE.Spherical().setFromVector3(body ? computeFocusPose(body) : computeGlobalPose().pos);
}

export function startFlight(body: Body | null, duration = 1.55, leaving: Body | null = null): void {
  const { camera, controls } = rt;
  const startTarget = controls.target.clone();
  const start = new THREE.Spherical().setFromVector3(tmpV3.copy(camera.position).sub(startTarget));
  const end = flightEnd(body, leaving, start);
  // 用最短方位角差，避免跨 ±π 时反转一圈或从极点翻滚。
  const delta = end.theta - start.theta;
  end.theta = start.theta + Math.atan2(Math.sin(delta), Math.cos(delta));
  const shift = targetViewShift(body);
  const travel = startTarget.distanceTo(body?.worldPos ?? ORIGIN);
  const span = Math.log(Math.max(start.radius, end.radius, travel * 2.5) / Math.min(start.radius, end.radius));
  // 中断时直接从屏幕上当前的机位接续，避免追随上一次尚未抵达的天体。
  const source = leaving && startTarget.distanceToSquared(leaving.worldPos) < 1e-10 ? leaving : null;
  state.flying = {
    t: 0,
    duration: state.reducedMotion ? 0.05 : Math.max(duration, Math.min(2.65, 0.28 * span)),
    source, destination: body, startTarget, start, end, pitchArc: 0, yawArc: 0,
    fromShift: state.viewShift, fromShiftY: state.viewShiftY,
    toShift: shift.x, toShiftY: shift.y,
    fromOverview: orbitSunUniforms.uOverview.value,
    sunRatio: (rt.sunBody?.visualRadius ?? sunRadiusFor()) / sunRadiusFor(),
  };
  planMoonPass(state.flying);
  // OrbitControls 在禁用时仍会保存上一次拖拽的阻尼，清掉它后恢复当前机位。
  const saved = camera.position.clone();
  const damping = controls.enableDamping;
  controls.enableDamping = false;
  controls.update();
  controls.enableDamping = damping;
  camera.position.copy(saved);
  controls.target.copy(startTarget);
  camera.lookAt(startTarget);
  controls.enabled = false;
}

export function applyViewOffset(): void {
  const w = window.innerWidth;
  const h = window.innerHeight;
  if (
    state.viewDirty ||
    Math.abs(state.viewShift - state.appliedShift) > 0.02 ||
    Math.abs(state.viewShiftY - state.appliedShiftY) > 0.02
  ) {
    rt.camera.setViewOffset(w, h, state.viewShift, state.viewShiftY, w, h);
    state.appliedShift = state.viewShift;
    state.appliedShiftY = state.viewShiftY;
    state.viewDirty = false;
  }
}

export function updateCamera(dt: number): void {
  const camera = rt.camera;
  const controls = rt.controls;

  // 探索时仅收窄投影占用的画幅，保留用户的轨道方向和缩放距离。
  const explorer = dom.explorer;
  let zoom = 1;
  if (explorer && !explorer.hidden) {
    const rect = explorer.getBoundingClientRect();
    if (rect.width > window.innerWidth * 0.8) zoom = state.focus ? 0.82 : 0.94;
    else if (!state.focus && !isCompactLayout()) zoom = Math.min(1, rect.left / (window.innerWidth * 0.83));
  }
  if (camera.zoom !== zoom) {
    const k = state.reducedMotion || Math.abs(zoom - camera.zoom) < 0.001 ? 1 : 1 - Math.exp(-dt * 5);
    camera.zoom = lerp(camera.zoom, zoom, k);
    state.viewDirty = true;
  }
  if (state.flying) {
    const f = state.flying;
    f.t = Math.min(1, f.t + dt / f.duration);
    const e = state.reducedMotion ? f.t : easeInOutSmoother(f.t);

    // 接近时逐渐隐去辅助线，拉远后再恢复。中途改选沿用当下的透明度。
    const fade = f.destination
      ? THREE.MathUtils.smootherstep(f.t, 0.04, 0.55)
      : THREE.MathUtils.smootherstep(f.t, 0.45, 0.96);
    orbitSunUniforms.uOverview.value = lerp(f.fromOverview, f.destination ? 0 : 1, fade);
    samplePose(f, e, camera.position, controls.target);
    // 高倍速下卫星仍在转动，预估路径可能失效。平移整个机位以保持视角连续。
    for (const body of [f.source, f.destination]) {
      if (body?.type !== 'moon') continue;
      const parent = body.parent;
      const offset = tmpV1.copy(camera.position).sub(parent.worldPos);
      const d = offset.length();
      const r = parent.visualRadius;
      // 允许母星近景到达控件的最近距离，避免避让逻辑改变用户保存的缩放。
      const margin = (f.source === parent || f.destination === parent ? 0.30 : 0.35) * r;
      if (d < r + margin && d > 0) {
        const push = d < r ? r + margin / 2 - d : (r + margin - d) ** 2 / (2 * margin);
        offset.multiplyScalar(push / d);
        camera.position.add(offset);
        // 降落时视线必须精确对准卫星，不能把避让位移带到后续跟踪中。
        controls.target.addScaledVector(offset, 1 - THREE.MathUtils.smoothstep(e, 0.85, 1));
      }
    }
    camera.lookAt(controls.target);
    state.viewShift = lerp(f.fromShift, f.toShift, e);
    state.viewShiftY = lerp(f.fromShiftY, f.toShiftY, e);
    applyViewOffset();
    if (f.t >= 1) {
      state.flying = null;
      controls.enabled = true;
      controls.update();
    }
    updateClipPlanes();
    return;
  }

  const desiredShift = targetViewShift(state.focus);
  if (
    Math.abs(desiredShift.x - state.viewShift) > 0.05 ||
    Math.abs(desiredShift.y - state.viewShiftY) > 0.05
  ) {
    const k = 1 - Math.exp(-dt * 4.2);
    state.viewShift += (desiredShift.x - state.viewShift) * k;
    state.viewShiftY += (desiredShift.y - state.viewShiftY) * k;
  } else {
    state.viewShift = desiredShift.x;
    state.viewShiftY = desiredShift.y;
  }

  if (state.focus && state.focus.type !== 'star') {
    tmpV1.copy(state.focus.worldPos).sub(state.focus.prevWorldPos);
    if (tmpV1.lengthSq() > 0) {
      camera.position.add(tmpV1);
      controls.target.add(tmpV1);
    }
  }

  applyViewOffset();
  controls.update();
  updateClipPlanes();
}

/** 近 / 远裁剪面随相机到目标的距离调整：远景（真实距离模式约 2 万单位）时抬高 near，保持深度精度 */
function updateClipPlanes(): void {
  const camera = rt.camera;
  const dist = camera.position.distanceTo(rt.controls.target);
  const near = Math.min(Math.max(dist * 0.02, 0.05), 2000);
  const far = Math.max(dist * 3, 20000);
  if (Math.abs(camera.near - near) > near * 0.01 || Math.abs(camera.far - far) > far * 0.01) {
    camera.near = near;
    camera.far = far;
    camera.updateProjectionMatrix();
  }
}
