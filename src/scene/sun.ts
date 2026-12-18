import * as THREE from 'three';
import { SUN } from '../data/bodies';
import { SUN_VISUAL_R } from '../core/constants';
import { sunRadiusFor } from '../core/scale';
import { allBodies, orbitSunUniforms, pickables, rt, state } from '../core/state';
import type { StarBody } from '../types';

const SUN_VERTEX = /* glsl */ `
  varying vec3 vNormal;
  varying vec3 vDir;
  varying vec3 vViewPos;
  void main() {
    vDir = normalize(position);
    vNormal = normalize(normalMatrix * normal);
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vViewPos = mv.xyz;
    gl_Position = projectionMatrix * mv;
  }
`;

const SUN_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform float uFootprint;
  uniform vec3 uColorA;
  uniform vec3 uColorB;
  uniform vec3 uColorC;
  varying vec3 vNormal;
  varying vec3 vDir;
  varying vec3 vViewPos;

  float hash(vec3 p) {
    p = fract(p * 0.3183099 + vec3(0.11, 0.17, 0.23));
    p *= 17.0;
    return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
  }
  float noise(vec3 x) {
    vec3 i = floor(x);
    vec3 f = fract(x);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(mix(hash(i + vec3(0,0,0)), hash(i + vec3(1,0,0)), f.x),
          mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
      mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x),
          mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y),
      f.z);
  }
  float fbm(vec3 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 5; i++) {
      v += a * noise(p);
      p = p * 2.07 + vec3(1.7, 9.2, 3.1);
      a *= 0.5;
    }
    return v;
  }

  // 某个频率的细节在当前像素尺寸下还能保留多少（避免远景闪烁）
  float detail(float freq) {
    return clamp(1.0 - uFootprint * freq * 1.15, 0.0, 1.0);
  }

  void main() {
    vec3 p = normalize(vDir);
    float t = uTime * 0.03;

    // 1) 大尺度对流：用两层 fbm 做域扭曲，让等离子呈丝状缓慢流动
    float w1 = fbm(p * 2.3 + vec3(0.0, t * 0.8, 0.0));
    float w2 = fbm(p * 2.3 - vec3(t * 0.6, 0.0, t * 0.4) + vec3(5.2, 1.3, 7.7));
    vec3 q = normalize(p + (vec3(w1, w2, w1 - w2) - 0.25) * 0.62);
    float cells = fbm(q * 4.2 + vec3(0.0, t * 1.4, 0.0));

    // 2) 中尺度米粒组织
    float g1 = fbm(q * 15.0 - vec3(t * 2.2, 0.0, t * 1.0));
    // 3) 细尺度米粒（超米粒边界与亮斑）
    float g2 = fbm(q * 46.0 + vec3(0.0, t * 3.0, 0.0));
    float g3 = noise(q * 110.0 - vec3(t * 4.0, 0.0, 0.0));
    float g4 = noise(q * 210.0 + vec3(0.0, t * 5.0, 0.0));
    float g5 = noise(q * 440.0 - vec3(t * 6.0, 0.0, t * 2.0));

    float v = cells;
    v += (g1 - 0.5) * 0.42 * detail(15.0);
    v += (g2 - 0.5) * 0.36 * detail(46.0);
    v += (g3 - 0.5) * 0.24 * detail(110.0);
    v += (g4 - 0.5) * 0.18 * detail(210.0);
    v += (g5 - 0.5) * 0.14 * detail(440.0);

    // 太阳黑子：低频阈值出来的暗区 + 更暗的本影
    float sf = fbm(p * 6.4 + vec3(11.0, 3.0, 5.0));
    float penumbra = smoothstep(0.70, 0.80, sf) * detail(6.4);
    float umbra = smoothstep(0.80, 0.87, sf) * detail(6.4);

    // 色带：暗红 → 橙 → 亮黄白
    vec3 col = mix(uColorC, uColorA, smoothstep(0.22, 0.52, v));
    col = mix(col, uColorB, smoothstep(0.52, 0.92, v));
    col = mix(col, vec3(1.0, 0.98, 0.9), smoothstep(0.80, 1.02, v) * 0.5);

    // 黑子压暗
    col *= 1.0 - penumbra * 0.26;
    col = mix(col, vec3(0.30, 0.09, 0.03), umbra * 0.62);

    // 临边昏暗 + 暖色边缘辉光
    vec3 V = normalize(-vViewPos);
    float ndv = clamp(dot(normalize(vNormal), V), 0.0, 1.0);
    float limb = pow(1.0 - ndv, 2.4);
    col *= 1.0 - limb * 0.42;
    col += vec3(1.0, 0.46, 0.14) * limb * 0.26;

    gl_FragColor = vec4(col, 1.0);
  }
`;

function makeGlowTexture(stops: [number, string][]): THREE.Texture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  stops.forEach(([pos, color]) => g.addColorStop(pos, color));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** 太阳光晕材质引用（用于随相机距离淡出） */
const glowMats: { core: THREE.SpriteMaterial | null; wide: THREE.SpriteMaterial | null } = {
  core: null,
  wide: null,
};
const GLOW_CORE_OPACITY = 0.95;
const GLOW_WIDE_OPACITY = 0.72;

let sunGroup: THREE.Group | null = null;
let sunScale = 1;
/** 平滑后的太阳视半径（弧度）。按“视角”而不是“世界尺寸”平滑，飞行时太阳在屏幕上才不会忽大忽小 */
let sunApparent = 0;
let sunCapped = false;
/** 近景 / 返回途中太阳视半径的上限：约 2.3°，与观测压缩全景里的太阳相当 */
const SUN_APPARENT_CAP = 0.04;

/**
 * 太阳几何按基准半径 89.6 构建（观测压缩模式下整体缩到 13，真实距离保持 89.6），光晕精灵按半径的固定倍数设置。
 * 相机靠近太阳时（聚焦内行星、太阳恰好位于行星背后），它们会变成铺满视野的巨大光盘与红色光晕，
 * 所以这里做三件事：
 *   1) 按当前模式取基准半径 R（观测压缩 13 / 真实距离 89.6），整体缩放 sunGroup；
 *   2) 仅在聚焦其他天体（以及从行星返回全景途中）按相机距离等比缩小（保持约 2.3° 的视角，避免挡住近景）；
 *      全景下太阳与其他行星一样随缩放自然变大；
 *   3) 光晕精灵随距离（以 R 为单位）淡出。
 */
export function updateSun(dt: number): void {
  if (!glowMats.core || !glowMats.wide || !sunGroup) return;
  const d = rt.camera.position.length();
  const R = sunRadiusFor();
  const focusSun = state.focus?.type === 'star';
  const focusingOther = state.focus !== null && !focusSun;
  // 从行星退回全景的途中，相机还离太阳很近，同样保持缩小，避免太阳在飞行中突然放大占屏
  const returning = state.focus === null && state.flying !== null && state.flying.legs[0].pivot !== null;

  // 太阳自然的视半径 = R / d。全景下直接用基准半径 R（随缩放自然变大，也不做平滑，
  // 否则尺度切换时 R 与 d 同时快变会出现“过冲”）；
  // 聚焦其他天体 / 返回途中封顶到 2.3°，并按“视角”平滑，飞行过程中太阳在屏幕上大小不变
  const capped = focusingOther || returning;
  const natural = R / Math.max(d, 1e-3);
  let rVis: number;
  if (capped) {
    const targetAng = Math.min(natural, SUN_APPARENT_CAP);
    const k = 1 - Math.exp(-Math.max(dt, 0.001) * 6);
    if (!sunCapped) sunApparent = targetAng; // 刚进入近景 / 返回：直接对齐，避免跳变
    sunApparent += (targetAng - sunApparent) * k;
    rVis = sunApparent * d;
  } else {
    sunApparent = natural;
    rVis = R;
  }
  sunCapped = capped;
  sunScale = rVis / SUN_VISUAL_R;
  sunGroup.scale.setScalar(sunScale);

  // 太阳表面每个像素对应的球面角（弧度），用于高频细节的抗锯齿衰减
  const fov = (rt.camera.fov * Math.PI) / 180;
  const alpha = (2 * Math.tan(fov / 2)) / Math.max(window.innerHeight, 1);
  const footprint = (alpha * Math.max(d - rVis, 0.01)) / rVis;
  if (rt.sunMaterial) rt.sunMaterial.uniforms.uFootprint.value = footprint;
  // 标签、聚焦机位都读 visualRadius，跟着实际显示尺寸走
  if (rt.sunBody) rt.sunBody.visualRadius = rVis;

  // 给轨道线着色器：太阳在视图空间的位置与视觉半径（判断哪段轨道线落在太阳圆面上）
  rt.camera.updateMatrixWorld();
  orbitSunUniforms.uSunView.value.set(0, 0, 0).applyMatrix4(rt.camera.matrixWorldInverse);
  orbitSunUniforms.uSunR.value = rVis;

  const coreFade = THREE.MathUtils.smoothstep(d, R * 2.86, R * 8.2);
  const wideFade = THREE.MathUtils.smoothstep(d, R * 7.1, R * 21.4);
  glowMats.core.opacity = GLOW_CORE_OPACITY * coreFade;
  glowMats.wide.opacity = GLOW_WIDE_OPACITY * wideFade;
}

export function buildSun(): void {
  const group = new THREE.Group();
  rt.scene.add(group);
  sunGroup = group;
  sunScale = sunRadiusFor() / SUN_VISUAL_R;
  sunApparent = 0;
  group.scale.setScalar(sunScale);

  const sunMaterial = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uFootprint: { value: 0.01 },
      uColorA: { value: new THREE.Color('#ff9a2e') },
      uColorB: { value: new THREE.Color('#fff2c2') },
      uColorC: { value: new THREE.Color('#d9531a') },
    },
    vertexShader: SUN_VERTEX,
    fragmentShader: SUN_FRAGMENT,
  });

  const sunMesh = new THREE.Mesh(new THREE.SphereGeometry(SUN_VISUAL_R, 128, 96), sunMaterial);
  sunMesh.renderOrder = 2;
  group.add(sunMesh);

  const coreGlowTex = makeGlowTexture([
    [0, 'rgba(255, 244, 215, 0.95)'],
    [0.15, 'rgba(255, 211, 136, 0.62)'],
    [0.34, 'rgba(255, 160, 66, 0.25)'],
    [0.62, 'rgba(255, 112, 32, 0.07)'],
    [1, 'rgba(255, 90, 20, 0)'],
  ]);
  const wideGlowTex = makeGlowTexture([
    [0, 'rgba(255, 205, 140, 0.55)'],
    [0.28, 'rgba(255, 151, 72, 0.2)'],
    [0.6, 'rgba(196, 99, 48, 0.055)'],
    [1, 'rgba(120, 60, 30, 0)'],
  ]);

  const glow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: coreGlowTex,
    color: 0xffd18a,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    depthTest: true,
    opacity: 0.95,
  }));
  glow.scale.setScalar(SUN_VISUAL_R * 6.6);
  // 光晕画在轨道线之前（轨道线 renderOrder = -5），否则叠加光晕会把近日的轨道线冲淡
  glow.renderOrder = -6;
  group.add(glow);
  glowMats.core = glow.material as THREE.SpriteMaterial;

  const wideGlow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: wideGlowTex,
    color: 0xff9e5c,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    depthTest: true,
    opacity: 0.72,
  }));
  wideGlow.scale.setScalar(SUN_VISUAL_R * 16);
  wideGlow.renderOrder = -6;
  group.add(wideGlow);
  glowMats.wide = wideGlow.material as THREE.SpriteMaterial;

  const pick = new THREE.Mesh(
    new THREE.SphereGeometry(SUN_VISUAL_R * 1.03, 16, 12),
    new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false })
  );
  pick.userData.bodyId = 'sun';
  group.add(pick);

  const sunBody: StarBody = {
    type: 'star',
    id: 'sun',
    kind: 'sun',
    data: SUN,
    labelText: SUN.name,
    mesh: sunMesh,
    visualRadius: sunRadiusFor(),
    worldPos: new THREE.Vector3(0, 0, 0),
    prevWorldPos: new THREE.Vector3(0, 0, 0),
  };

  rt.sunMesh = sunMesh;
  rt.sunMaterial = sunMaterial;
  rt.sunBody = sunBody;
  allBodies.set('sun', sunBody);
  pickables.push(pick);
}
