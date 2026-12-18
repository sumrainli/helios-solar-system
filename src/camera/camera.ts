import * as THREE from 'three';
import { AU_TO_UNITS_REAL, COMPACT_OUTER, DEG } from '../core/constants';
import { planetSizeBoost, sunRadiusFor, visualRadiusForPlanet } from '../core/scale';
import { easeInOutCubic, easeInOutSmoother, lerp } from '../core/utils';
import { dom, rt, state, tmpV1, tmpV2, tmpV3 } from '../core/state';
import type { Body, FlightLeg, MoonBody } from '../types';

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
  // 手机横屏：屏幕又宽又矮，若按宽度取景会让外圈轨道上下被裁掉；改为让外圈刚好落在「顶栏—底栏」的空白带里
  const dist = isCompactLayout() && aspect > 1
    ? outer / (tan * 0.72)
    : outer / (tan * Math.max(aspect, 0.28) * fill);
  const dir = new THREE.Vector3(0.1, 0.42, 1).normalize();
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
      ? visualRadiusForPlanet(body.data) * planetSizeBoost(body.data)
      : body.visualRadius;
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
    const r = body.visualRadius;
    controls.minDistance = r * 1.55;
    controls.maxDistance = r * 24;
  } else if (body.type === 'moon') {
    controls.minDistance = Math.max(body.visualRadius * 2.2, 0.085);
    controls.maxDistance = 80;
  } else {
    // 同取景半径：不含最小屏幕尺寸补偿，否则在远景里点行星会被 minDistance 弹开
    const r = visualRadiusForPlanet(body.data) * planetSizeBoost(body.data);
    controls.minDistance = Math.max(r * 1.3, 0.3);
    controls.maxDistance = 600;
  }
}

const IDENTITY_Q = new THREE.Quaternion();
const ORIGIN = new THREE.Vector3(0, 0, 0);
const tmpQ = new THREE.Quaternion();

/**
 * 弧线飞行：
 *  - 去近景：以目标天体为圆心，相机沿球面从当前方向转到受光侧机位，距离按指数收缩；
 *    视线目标在前 30% 内移到该天体，之后天体一直在画面中心变大。
 *  - 回全景：以离开的天体为圆心反向退开（先带着天体后撤，再把视线交给太阳）；
 *  - 无圆心时（切换尺度）：以太阳为圆心做同样的弧线缩放。
 *  - 卫星 → 全景：以母星为圆心的一条弧线（视线目标经由母星再交给太阳）。
 *    只绕卫星本身放大一百多倍会绕着它扫过整个太阳系；拆成两段又会在衔接处折一下方向。
 * 之所以不用直线插值：目标在太阳背面时，直线会从太阳内部穿过。
 */
export const MOON_EXIT_DURATION = 2.05;

type Vec3 = THREE.Vector3;

/** 段内参数 s 处的相机偏移（相对圆心天体，不含天体自身的位置） */
function legOffset(leg: FlightLeg, s: number, out: Vec3, q: THREE.Quaternion): Vec3 {
  const r = leg.fromRadius * Math.pow(leg.toRadius / leg.fromRadius, s);
  q.copy(IDENTITY_Q).slerp(leg.rot, s);
  return out.copy(leg.fromDir).applyQuaternion(q).multiplyScalar(r);
}

/**
 * 采样该段路径的总弧长与「弧长占比 → 参数 s」对照表。
 * 相机沿球面绕行 + 半径指数缩放时，s 的均匀推进并不对应均匀的速度；
 * 按弧长参数化后，同样的缓动在屏幕上才是匀速感。
 */
function measureLegArc(leg: FlightLeg): void {
  const N = 49;
  const cum = new Float32Array(N);
  const q = new THREE.Quaternion();
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  legOffset(leg, 0, a, q);
  let total = 0;
  for (let i = 1; i < N; i++) {
    const s = i / (N - 1);
    legOffset(leg, s, b, q);
    total += b.distanceTo(a);
    cum[i] = total;
    a.copy(b);
  }
  if (total > 1e-9) for (let i = 0; i < N; i++) cum[i] /= total;
  else for (let i = 0; i < N; i++) cum[i] = i / (N - 1);
  leg.arcFrac = cum;
  leg.arcLength = total;
}

/** 弧长占比 u（0–1）反查段内参数 s（单调递增表上的二分 + 线性插值） */
function sFromArc(leg: FlightLeg, u: number): number {
  const cum = leg.arcFrac;
  const N = cum.length;
  if (u <= 0) return 0;
  if (u >= 1) return 1;
  let lo = 0;
  let hi = N - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (cum[mid] <= u) lo = mid;
    else hi = mid;
  }
  const span = cum[hi] - cum[lo];
  const f = span > 1e-9 ? (u - cum[lo]) / span : 0;
  return (lo + f) / (N - 1);
}

/** 构造一段飞行路径（从给定的相机位置与视线目标出发） */
function buildLeg(
  body: Body | null,
  leaving: Body | null,
  fromCam: Vec3,
  fromTarget: Vec3,
  fromShift: number,
  fromShiftY: number,
  share: number
): FlightLeg {
  const pivot = body ?? leaving;
  const base0 = pivot ? pivot.worldPos.clone() : ORIGIN.clone();
  const camOffset = fromCam.clone().sub(base0);
  const fromRadius = Math.max(camOffset.length(), 1e-4);
  const fromDir = camOffset.clone().divideScalar(fromRadius);
  const fromTargetOffset = fromTarget.clone().sub(base0);

  let toCamOffset: Vec3;
  let toTargetOffset: Vec3;
  if (body) {
    toCamOffset = computeFocusPose(body);
    toTargetOffset = new THREE.Vector3(0, 0, 0);
  } else if (pivot) {
    toCamOffset = computeGlobalPose().pos.clone().sub(base0);
    toTargetOffset = base0.clone().negate();
  } else {
    toCamOffset = computeGlobalPose().pos.clone();
    toTargetOffset = new THREE.Vector3(0, 0, 0);
  }
  const toRadius = Math.max(toCamOffset.length(), 1e-4);
  const toDir = toCamOffset.clone().divideScalar(toRadius);

  const leg: FlightLeg = {
    pivot,
    fromDir,
    toDir,
    fromRadius,
    toRadius,
    fromTargetOffset,
    toTargetOffset,
    rot: new THREE.Quaternion().setFromUnitVectors(fromDir, toDir),
    // 去近景：前 30% 内把视线交给目标天体；返回全景：先带着天体后撤 34%，再把视线交给太阳
    targetKeys: body
      ? [
          { at: 0, offset: fromTargetOffset.clone() },
          { at: 0.3, offset: toTargetOffset.clone() },
        ]
      : [
          { at: 0.34, offset: fromTargetOffset.clone() },
          { at: 1, offset: toTargetOffset.clone() },
        ],
    fromShift,
    toShift: targetViewShift(body).x,
    fromShiftY,
    toShiftY: targetViewShift(body).y,
    toGlobal: !body,
    share,
    arcFrac: new Float32Array(0),
    arcLength: 0,
  };
  measureLegArc(leg);
  return leg;
}

export function startFlight(body: Body | null, duration?: number, leaving: Body | null = null): void {
  const camera = rt.camera;
  const leg = buildLeg(body, leaving, camera.position.clone(), rt.controls.target.clone(), state.viewShift, state.viewShiftY, 1);
  state.flying = {
    t: 0,
    duration: state.reducedMotion ? 0.05 : duration || (body ? 1.55 : 1.35),
    legs: [leg],
  };
  rt.controls.enabled = false;
}

/**
 * 卫星 → 全景：以母星为圆心的一条弧线（相机绕母星转动 + 半径指数放大），
 * 视线目标按「卫星 → 母星 → 太阳」三关键帧过渡。
 * 之前拆成两段（先到母星机位、再走母星→全景），两段各自 slerp 的转轴不同，
 * 衔接处速度方向会折一下；合成一段后方向、速度都连续。
 */
export function startMoonExitFlight(moon: MoonBody): void {
  const parent = moon.parent;
  const camera = rt.camera;
  const leg = buildLeg(null, parent, camera.position.clone(), rt.controls.target.clone(), state.viewShift, state.viewShiftY, 1);
  leg.targetKeys = [
    { at: 0, offset: leg.fromTargetOffset.clone() },
    { at: 0.3, offset: new THREE.Vector3(0, 0, 0) }, // 先落到母星
    { at: 1, offset: leg.toTargetOffset.clone() }, // 再随镜头拉远把视线交给太阳
  ];

  state.flying = {
    t: 0,
    duration: state.reducedMotion ? 0.05 : MOON_EXIT_DURATION,
    legs: [leg],
  };
  rt.controls.enabled = false;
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

/** 段内进度 s 处的视线目标偏移（相对圆心）：关键帧之间用平滑缓动 */
function targetOffsetAt(leg: FlightLeg, s: number, out: Vec3): Vec3 {
  const keys = leg.targetKeys;
  if (s <= keys[0].at) return out.copy(keys[0].offset);
  const last = keys[keys.length - 1];
  if (s >= last.at) return out.copy(last.offset);
  let i = 0;
  while (i < keys.length - 2 && s > keys[i + 1].at) i++;
  const a = keys[i];
  const b = keys[i + 1];
  const k = (s - a.at) / Math.max(b.at - a.at, 1e-6);
  const e = state.reducedMotion ? k : easeInOutSmoother(Math.min(1, Math.max(0, k)));
  return out.copy(a.offset).lerp(b.offset, e);
}

export function updateCamera(dt: number): void {
  const camera = rt.camera;
  const controls = rt.controls;

  if (state.flying) {
    const f = state.flying;
    f.t = Math.min(1, f.t + dt / f.duration);
    const e = state.reducedMotion ? f.t : easeInOutSmoother(f.t);

    // 各段按弧长占比共享同一个缓动进度 e，再反查段内参数 s（整条路径速度连续）
    let leg = f.legs[f.legs.length - 1];
    let s = 1;
    let acc = 0;
    for (let i = 0; i < f.legs.length; i++) {
      const g = f.legs[i];
      const last = i === f.legs.length - 1;
      if (e <= acc + g.share || last) {
        leg = g;
        // 全局缓动进度 → 本段弧长占比 → 反查段内参数 s：整条路径上速度连续
        const u = Math.min(1, Math.max(0, (e - acc) / Math.max(g.share, 1e-6)));
        s = sFromArc(g, u);
        break;
      }
      acc += g.share;
    }

    const base = leg.pivot ? leg.pivot.worldPos : ORIGIN;

    // 方向沿球面转动、半径指数插值：相机绕着圆心走弧线，而不是穿直线
    const r = leg.fromRadius * Math.pow(leg.toRadius / leg.fromRadius, s);
    tmpQ.copy(IDENTITY_Q).slerp(leg.rot, s);
    tmpV3.copy(leg.fromDir).applyQuaternion(tmpQ).multiplyScalar(r).add(base);
    camera.position.copy(tmpV3);

    // 视线目标：按关键帧过渡（去近景先锁定天体；回全景先带着天体后撤、再交给太阳；卫星退出经由母星）
    tmpV2.copy(targetOffsetAt(leg, s, tmpV1)).add(base);
    controls.target.copy(tmpV2);
    camera.lookAt(tmpV2);

    state.viewShift = lerp(leg.fromShift, leg.toShift, s);
    state.viewShiftY = lerp(leg.fromShiftY, leg.toShiftY, s);
    applyViewOffset();
    updateClipPlanes();

    if (f.t >= 1) {
      state.flying = null;
      controls.enabled = true;
      if (leg.toGlobal) {
        // 回全景：落点对齐到精确机位（过渡期间轨道在缩放，绕行的圆心天体位置会变）
        camera.position.copy(computeGlobalPose().pos);
        controls.target.set(0, 0, 0);
        tmpV2.set(0, 0, 0);
      }
      camera.lookAt(tmpV2);
      controls.update();
    }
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
