import { addSurfaceDetail } from './coverage';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { dom, state } from '../core/state';
import type { Body, MoonBody } from '../types';

/**
 * 按需高精度模型：
 *  - 月球：NASA SVS「Moon 3D Models for Web」(LRO 数据)，23,232 面
 *  - 火卫一 / 火卫二：NASA 3D Resources (JPL)，不规则网格
 *  - 冥王星：NASA 3D Resources（新视野号数据），20,448 面
 *  - 冥卫一：NASA 3D Resources（新视野号数据），5,184 面
 * 火卫一、二默认使用同源采样网格，进入火星系统即加载完整模型。
 */

export type HiResStatus = 'none' | 'idle' | 'loading' | 'ready' | 'error';

interface HiResModel {
  file: string;
  credit: string;
  /** 反照率增益：NASA 原始贴图偏暗，提到与程序化贴图接近的观感 */
  brightness: number;
}

const MODELS: Record<string, HiResModel> = {
  moon: { file: 'models/moon.glb', credit: 'NASA SVS · LRO', brightness: 1.55 },
  phobos: { file: 'models/phobos.glb', credit: 'NASA 3D Resources', brightness: 1.18 },
  deimos: { file: 'models/deimos.glb', credit: 'NASA 3D Resources', brightness: 1.22 },
  pluto: { file: 'models/pluto.glb', credit: 'NASA 3D Resources', brightness: 1.0 },
  charon: { file: 'models/charon.glb', credit: 'NASA 3D Resources', brightness: 1.72 },
};

interface Entry {
  status: HiResStatus;
  wrap: THREE.Group | null;
  pending: THREE.Object3D | null;
  progress: number;
}

const entries = new Map<string, Entry>();
let loader: GLTFLoader | null = null;

export function hiResStatusFor(id: string): HiResStatus {
  if (!MODELS[id]) return 'none';
  return entries.get(id)?.status ?? 'idle';
}

export function hiResBadgeText(id: string): string | null {
  const conf = MODELS[id];
  if (!conf) return null;
  const entry = entries.get(id);
  const status = entry?.status ?? 'idle';
  if (status === 'idle') return `NASA 高精度模型 · 聚焦时按需加载 · ${conf.credit}`;
  if (status === 'loading') {
    const pct = Math.round((entry?.progress ?? 0) * 100);
    return pct > 0
      ? `NASA 高精度模型加载中 ${pct}% · ${conf.credit}`
      : `NASA 高精度模型加载中 · ${conf.credit}`;
  }
  if (status === 'ready') return `NASA 高精度模型已启用 · ${conf.credit}`;
  return id === 'phobos' || id === 'deimos'
    ? 'NASA 高精度模型加载失败 · 已保留轻量轮廓模型'
    : 'NASA 高精度模型加载失败 · 已回退为程序化球体';
}

function syncBadge(id: string): void {
  const el = dom.detailModel as HTMLElement | null;
  if (!el) return;
  const focus = state.focus;
  if (!focus || focus.id !== id) return;
  if (id === 'deimos' && hiResStatusFor(id) === 'ready') {
    dom.detailDesc.querySelector('.surface-toggle')?.remove();
  }
  const text = hiResBadgeText(id);
  if (!text) {
    el.hidden = true;
    return;
  }
  el.hidden = false;
  el.dataset.state = hiResStatusFor(id);
  el.textContent = text;
}

function attach(body: Body, root: THREE.Object3D, entry: Entry, brightness: number): void {
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root);
  const center = box.getCenter(new THREE.Vector3());
  const size = box.getSize(new THREE.Vector3());
  const meanRadius = (size.x + size.y + size.z) / 6;

  // 居中：inner 把模型中心挪到 wrap 原点
  const inner = new THREE.Group();
  inner.add(root);
  inner.position.copy(center).negate();

  // 统一为“太阳单光源”下的哑光材质，避免 glTF 自带的金属/高光与场景不符
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!(mesh as unknown as { isMesh?: boolean }).isMesh) return;
    const mat = mesh.material as THREE.MeshStandardMaterial | undefined;
    if (mat) {
      if (!mat.map) throw new Error('模型缺少表面贴图');
      addSurfaceDetail(mat, body.id, true);
      mat.metalness = 0;
      mat.roughness = 0.92;
      // NASA 的月球/火卫贴图整体偏暗，按增益提亮反照率（材质颜色与贴图相乘）
      if (brightness !== 1) mat.color.setScalar(brightness);
      mat.needsUpdate = true;
    }
    mesh.frustumCulled = false;
  });

  const wrap = new THREE.Group();
  wrap.name = `hires-${body.id}`;
  // 行星的模型按真实基准半径归一化，观测压缩的放大由 tiltGroup 的缩放统一承担
  const refRadius = body.type === 'planet' ? body.baseVisualRadius : body.visualRadius;
  wrap.scale.setScalar(refRadius / Math.max(meanRadius, 1e-6));
  wrap.add(inner);

  if (body.type === 'moon') {
    wrap.position.x = body.orbitRadius;
    body.marker.add(wrap);
  } else if (body.type === 'planet') {
    // 行星：挂在自转倾角组下，逐帧跟着自转（见 orbit.ts）
    body.tiltGroup.add(wrap);
    body.hires = wrap;
    wrap.rotation.y = body.mesh.rotation.y;
  }
  body.mesh.visible = false;
  entry.wrap = wrap;
  entry.pending = null;
}

function startLoad(body: MoonBody | Body, entry: Entry): void {
  const conf = MODELS[body.id];
  entry.status = 'loading';
  entry.progress = 0;
  syncBadge(body.id);

  if (!loader) loader = new GLTFLoader();
  const url = `${import.meta.env.BASE_URL}${conf.file}`;
  loader.load(
    url,
    (gltf) => {
      // 加载和上屏分开，避免飞行中突然更换轮廓、编译材质或上传大贴图。
      entry.pending = gltf.scene;
      entry.progress = 1;
    },
    (event) => {
      if (event.lengthComputable && event.total > 0) {
        entry.progress = event.loaded / event.total;
        syncBadge(body.id);
      }
    },
    (error) => {
      console.warn(`[HELIOS] 高精度模型加载失败：${body.id}`, error);
      entry.status = 'error';
      syncBadge(body.id);
    }
  );
}

/** 进入火星系统就为两颗卫星准备完整模型，切换近景时沿用原来的实例。 */
export function updateHighRes(): void {
  const focus = state.focus;
  if (!focus || focus.type === 'star') return;
  const system = focus.type === 'moon' ? focus.parent : focus;
  if (system.id === 'mars') {
    for (const moon of system.moons) updateModel(moon);
  } else {
    updateModel(focus);
  }
}

function updateModel(focus: Body): void {
  if (!MODELS[focus.id]) return;
  let entry = entries.get(focus.id);
  if (!entry) {
    entry = { status: 'idle', wrap: null, pending: null, progress: 0 };
    entries.set(focus.id, entry);
  }
  if (entry.status === 'idle') startLoad(focus, entry);
  if (entry.pending && !state.flying && !state.dragging) {
    try {
      attach(focus, entry.pending, entry, MODELS[focus.id].brightness);
      entry.status = 'ready';
    } catch (error) {
      entry.pending = null;
      entry.status = 'error';
      console.warn(`[HELIOS] 高精度模型装配失败：${focus.id}`, error);
    }
    syncBadge(focus.id);
  }
}
