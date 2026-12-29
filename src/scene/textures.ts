import { makeMoonTexture } from './moonTextures';
import { addSurfaceDetail } from './coverage';
import type { Body, MoonBody } from '../types';
import * as THREE from 'three';
import { planetObjects, rt, state } from '../core/state';

/** public/textures 下的基础贴图（行星 2K → WebP / 冥王星 2K / 卫星实拍地图；相对 BASE_URL，dev 与 build 都可用） */
const TEXTURE_FILES = {
  mercury: 'textures/2k_mercury.webp',
  venus: 'textures/2k_venus_atmosphere.webp',
  earth: 'textures/2k_earth_daymap.webp',
  earthClouds: 'textures/earth_clouds_alpha.webp',
  mars: 'textures/2k_mars.webp',
  jupiter: 'textures/2k_jupiter.webp',
  saturn: 'textures/2k_saturn.webp',
  saturnRing: 'textures/2k_saturn_ring_alpha.webp',
  uranus: 'textures/2k_uranus.webp',
  neptune: 'textures/2k_neptune.webp',
  pluto: 'textures/pluto.webp',
} as const;

const MOON_FILES: Record<string, string> = {
  moon: 'textures/2k_moon.webp',
  charon: 'textures/charon.webp',
  // 小卫星实拍地图（NASA 3D Resources / USGS Astrogeology，等距圆柱投影，已转 1024×512 WebP）
  phobos: 'textures/moons/phobos.webp',
  deimos: 'textures/moons/deimos.webp',
  io: 'textures/moons/io.webp',
  europa: 'textures/moons/europa.webp',
  ganymede: 'textures/moons/ganymede.webp',
  callisto: 'textures/moons/callisto.webp',
  mimas: 'textures/moons/mimas.webp',
  enceladus: 'textures/moons/enceladus.webp',
  tethys: 'textures/moons/tethys.webp',
  dione: 'textures/moons/dione.webp',
  rhea: 'textures/moons/rhea.webp',
  titan: 'textures/moons/titan.webp',
  iapetus: 'textures/moons/iapetus.webp',
  miranda: 'textures/moons/miranda.webp',
  ariel: 'textures/moons/ariel.webp',
  umbriel: 'textures/moons/umbriel.webp',
  titania: 'textures/moons/titania.webp',
  oberon: 'textures/moons/oberon.webp',
  triton: 'textures/moons/triton.webp',
} as const;

/**
 * 高分辨率贴图（官方公开来源里的最高分辨率，已转 WebP）：
 *  - 水星 / 地球 / 火星：8192 × 4096（8K）
 *  - 金星大气 / 木星 / 土星：4096 × 2048（4K，来源本身即为此分辨率）
 *  - 土星环：8192 × 500，地球云层：4096 × 2048（带 alpha）
 *  - 冥王星：NASA 新视野号贴图 4096 × 2048（4K）
 *  - 天王星、海王星公开来源最高仅 2K，保持基础贴图
 */
export const HI_RES_FILES: Record<string, string> = {
  earth: 'textures/hi_earth.webp',
  earthClouds: 'textures/hi_earth_clouds.webp',
  jupiter: 'textures/hi_jupiter.webp',
  saturn: 'textures/hi_saturn.webp',
  saturnRing: 'textures/hi_saturn_ring.webp',
  mars: 'textures/hi_mars.webp',
  mercury: 'textures/hi_mercury.webp',
  venus: 'textures/hi_venus.webp',
  pluto: 'textures/hi_pluto.webp',
};

/** 行星 id → 对应的贴图键（聚焦时用来插队加载） */
const PLANET_TEXTURE_KEYS: Record<string, string[]> = {
  earth: ['earth', 'earthClouds'],
  saturn: ['saturn', 'saturnRing'],
};

let maxAnisotropy = 4;

function configure(tex: THREE.Texture, key: string): THREE.Texture {
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  if (key === 'saturnRing') {
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
  }
  // 球面经度在 0/1 处首尾相接，跨接缝插值。环的横轴是半径，保持钳位。
  else tex.wrapS = THREE.RepeatWrapping;
  return tex;
}

const loader = new THREE.TextureLoader();

async function loadBase(key: string, file: string): Promise<THREE.Texture | null> {
  const fallback = MOBILE_HI_FILES[key];
  const attempts = fallback ? [file, file, fallback] : [file, file];
  for (const [i, path] of attempts.entries()) {
    if (i === 1) await delay(200);
    try {
      const tex = await loader.loadAsync(import.meta.env.BASE_URL + path);
      if (path === fallback && (tier < 8 || path === HI_RES_FILES[key])) upgraded.add(key);
      return configure(tex, key);
    } catch (error) {
      if (i === attempts.length - 1) console.warn(`[HELIOS] texture failed: ${key}`, error);
    }
  }
  return null;
}

export async function loadTextures(
  onProgress?: (loaded: number, total: number) => void
): Promise<Record<string, THREE.Texture | null>> {
  maxAnisotropy = Math.min(rt.renderer.capabilities.getMaxAnisotropy(), 8);
  const entries = Object.entries(TEXTURE_FILES);
  let done = 0;
  onProgress?.(0, entries.length);
  const loaded: Record<string, THREE.Texture | null> = {};
  await Promise.all(entries.map(async ([key, file]) => {
    const tex = await loadBase(key, file);
    loaded[key] = tex;
    if (tex) {
      try {
        rt.renderer.initTexture(tex);
      } catch {
        // 未完成的上传由 Three.js 在首次使用时重试。
      }
    }
    onProgress?.(++done, entries.length);
  }));
  return loaded;
}

// 全景无需创建 21 张卫星纹理。先请求选中的卫星，再加载同系统的其他卫星。
// 请求期间复用任务，失败后保留程序化纹理，下次进入系统可重试。
const loadingMoons = new Set<string>();

async function loadMoon(moon: MoonBody): Promise<void> {
  const { id } = moon;
  if (rt.textures[id] || loadingMoons.has(id)) return;
  loadingMoons.add(id);
  try {
    const tex = await loadBase(id, MOON_FILES[id]);
    const mat = moon.mesh.material as THREE.MeshStandardMaterial;
    if (!tex && mat.map) return;
    rt.textures[id] = tex;
    mat.map = tex ?? makeMoonTexture(moon.data);
    mat.color.set(0xffffff);
    if (tex) addSurfaceDetail(mat, id);
    mat.needsUpdate = true;
  } finally {
    loadingMoons.delete(id);
  }
}

let loadingNight = false;
async function prepareEarthNight(): Promise<void> {
  if (loadingNight || rt.textures.earthNight) return;
  loadingNight = true;
  try {
    const tex = await loadBase('earthNight', 'textures/BlackMarble_2016_01deg.jpg');
    const earth = planetObjects.get('earth');
    if (!earth || !tex) return;
    rt.textures.earthNight = tex;
    const mat = earth.mesh.material as THREE.MeshStandardMaterial;
    mat.emissiveMap = tex;
    mat.needsUpdate = true;
  } finally {
    loadingNight = false;
  }
}

export function prepareSystemTextures(body: Body, single = false): void {
  if (body.type === 'star') return;
  if (body.type === 'moon') void loadMoon(body);
  if (single) return;
  const system = body.type === 'moon' ? body.parent : body;
  if (system.id === 'earth') void prepareEarthNight();
  for (const moon of system.moons) void loadMoon(moon);
}

function swapTexture(key: string, tex: THREE.Texture): void {
  // 先上传再替换，上传失败时保留可用的基础材质。
  if (tex !== baseMaps.get(key)) rt.renderer.initTexture(tex);
  const swapMaterialMap = (mat: any) => {
    if (!mat) return;
    const old = mat.map as THREE.Texture | null;
    mat.map = tex;
    mat.visible = true;
    mat.color.set(0xffffff);
    mat.needsUpdate = true;
    if (old && old !== tex && old !== baseMaps.get(key)) old.dispose();
  };

  if (key === 'earthClouds') {
    swapMaterialMap(planetObjects.get('earth')?.clouds?.material);
  } else if (key === 'saturnRing') {
    swapMaterialMap(planetObjects.get('saturn')?.ring?.material);
  } else {
    swapMaterialMap(planetObjects.get(key)?.mesh?.material);
  }
  rt.textures[key] = tex;
}

/**
 * 小屏 / 低配设备（手机）的按需贴图：聚焦某颗行星时才加载它的 4K 版。
 *  - 地球 / 火星 / 水星：从 8K 源图重采样到 4096×2048（WebP）
 *  - 云层：2048×1024 带 alpha
 *  - 木星 / 土星 / 金星 / 冥王星本身上限就是 4K，直接复用
 * 8K 贴图在手机上显存与解码都太重，所以手机端不加载 8K。
 */
export const MOBILE_HI_FILES: Record<string, string> = {
  earth: 'textures/hi4_earth.webp',
  earthClouds: 'textures/hi4_earth_clouds.webp',
  mars: 'textures/hi4_mars.webp',
  mercury: 'textures/hi4_mercury.webp',
  jupiter: 'textures/hi_jupiter.webp',
  saturn: 'textures/hi_saturn.webp',
  saturnRing: 'textures/hi_saturn_ring.webp',
  venus: 'textures/hi_venus.webp',
  pluto: 'textures/hi_pluto.webp',
};

let tier = 4;
let generation = 0;

function release(id: string): void {
  recentSystems.delete(id);
  for (const key of textureKeys(id)) {
    const base = baseMaps.get(key);
    if (!base) continue;
    swapTexture(key, base);
    upgraded.delete(key);
    baseMaps.delete(key);
  }
}

export function setTextureTier(next: number) {
  if (next === tier) return;
  tier = next;
  generation++;
  requested = '';
  for (const id of recentSystems) release(id);
  const focus = state.focus;
  if (focus) prioritizeHiRes(focus.type === 'moon' ? focus.parentId : focus.id);
}

const upgraded = new Set<string>();
const baseMaps = new Map<string, THREE.Texture>();
const recentSystems = new Set<string>();
let requested = '';
let worker: Promise<void> | null = null;

function textureKeys(id: string): string[] {
  return PLANET_TEXTURE_KEYS[id] ?? [id];
}

function reserveSystem(id: string, limit: number): void {
  recentSystems.delete(id);
  recentSystems.add(id);
  while (recentSystems.size > limit) {
    const oldest = recentSystems.values().next().value!;
    release(oldest);
  }
}

const delay = (ms: number) => new Promise<void>(resolve => window.setTimeout(resolve, ms));

async function upgradeSelected(): Promise<void> {
  while (requested) {
    const id = requested;
    requested = '';
    const version = generation;
    const small = tier < 8;
    const files = small ? MOBILE_HI_FILES : HI_RES_FILES;
    const stillSelected = () => {
      const focus = state.focus;
      return version === generation && (focus?.type === 'moon' ? focus.parentId : focus?.id) === id;
    };
    for (const key of textureKeys(id)) {
      if (!stillSelected() || !files[key]) break;
      if (key === 'saturnRing' && small) continue;
      if (upgraded.has(key)) {
        if (recentSystems.delete(id)) recentSystems.add(id);
        continue;
      }
      try {
        const tex = await loader.loadAsync(import.meta.env.BASE_URL + files[key]);
        while (stillSelected() && (state.flying || state.dragging)) await delay(80);
        if (!stillSelected()) {
          tex.dispose();
          break;
        }
        reserveSystem(id, small ? 1 : 2);
        const base = rt.textures[key];
        if (base) baseMaps.set(key, base);
        swapTexture(key, configure(tex, key));
        upgraded.add(key);
        await delay(60);
      } catch (error) {
        console.warn(`[HELIOS] hi-res texture failed: ${key}`, error);
      }
    }
  }
}

/** 快速切换时只保留最新的请求，避免后台把所有行星都升级到 8K。 */
export function prioritizeHiRes(planetId: string): void {
  if (tier === 2 || !HI_RES_FILES[planetId]) return;
  requested = planetId;
  if (!worker) worker = upgradeSelected().finally(() => { worker = null; });
}
