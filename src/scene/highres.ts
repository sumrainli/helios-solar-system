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
 * 默认仍用程序化球体 + 贴图；当用户聚焦到这些天体时才懒加载并替换。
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
  active: boolean;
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
  return 'NASA 高精度模型加载失败 · 已回退为程序化球体';
}

function syncBadge(id: string): void {
  const el = dom.detailModel as HTMLElement | null;
  if (!el) return;
  const focus = state.focus;
  if (!focus || focus.id !== id) return;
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
  }
  body.mesh.visible = false;
  entry.wrap = wrap;
  entry.active = true;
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
      try {
        attach(body, gltf.scene, entry, conf.brightness);
        entry.status = 'ready';
        syncBadge(body.id);
      } catch (error) {
        console.warn(`[HELIOS] 高精度模型装配失败：${body.id}`, error);
        entry.status = 'error';
        syncBadge(body.id);
      }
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

/** 每帧调用：仅当聚焦到带高精度模型的天体（卫星或行星）时，才开始懒加载 */
export function updateHighRes(): void {
  const focus = state.focus;
  if (!focus) return;
  if (focus.type !== 'moon' && focus.type !== 'planet') return;
  if (!MODELS[focus.id]) return;
  let entry = entries.get(focus.id);
  if (!entry) {
    entry = { status: 'idle', wrap: null, active: false, progress: 0 };
    entries.set(focus.id, entry);
  }
  if (entry.status === 'idle') startLoad(focus, entry);
}
