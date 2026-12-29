import * as THREE from 'three';
import { planetObjects, rt, state } from '../core/state';

/** public/textures 下的基础贴图（行星 2K → WebP / 冥王星 2K / 卫星实拍地图；相对 BASE_URL，dev 与 build 都可用） */
const TEXTURE_FILES = {
  mercury: 'textures/2k_mercury.webp',
  venus: 'textures/2k_venus_atmosphere.webp',
  earth: 'textures/2k_earth_daymap.webp',
  earthClouds: 'textures/earth_clouds_alpha.webp',
  moon: 'textures/2k_moon.webp',
  mars: 'textures/2k_mars.webp',
  jupiter: 'textures/2k_jupiter.webp',
  saturn: 'textures/2k_saturn.webp',
  saturnRing: 'textures/2k_saturn_ring_alpha.webp',
  uranus: 'textures/2k_uranus.webp',
  neptune: 'textures/2k_neptune.webp',
  pluto: 'textures/pluto.webp',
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

export async function loadTextures(
  onProgress?: (loaded: number, total: number) => void
): Promise<Record<string, THREE.Texture | null>> {
  const base = import.meta.env.BASE_URL;
  const loader = new THREE.TextureLoader();
  maxAnisotropy = Math.min(rt.renderer.capabilities.getMaxAnisotropy(), 8);
  const entries = Object.entries(TEXTURE_FILES) as [string, string][];
  const total = entries.length;
  let done = 0;
  onProgress?.(0, total);
  const results = await Promise.allSettled(
    entries.map(([key, file]) =>
      loader.loadAsync(`${base}${file}`).catch(async () => {
        // 首次请求中断时重试一次，仍失败则优先用同天体的另一档资源。
        await new Promise(resolve => window.setTimeout(resolve, 200));
        try {
          return await loader.loadAsync(`${base}${file}`);
        } catch (error) {
          if (!MOBILE_HI_FILES[key]) throw error;
          const fallback = await loader.loadAsync(`${base}${MOBILE_HI_FILES[key]}`);
          if (onDemand || MOBILE_HI_FILES[key] === HI_RES_FILES[key]) upgraded.add(key);
          return fallback;
        }
      }).then((tex) => {
        configure(tex, key);
        // 解码完成就立即上传到 GPU：进度条能把这一步也算进去，首帧也不会被 32 次上传拖慢
        try {
          rt.renderer.initTexture(tex);
        } catch {
          /* 上传失败时 Three 会在首次渲染时自行重试 */
        }
        return tex;
      }).finally(() => onProgress?.(++done, total))
    )
  );
  const loaded: Record<string, THREE.Texture | null> = {};
  results.forEach((result, i) => {
    const key = entries[i][0];
    if (result.status === 'fulfilled') {
      loaded[key] = result.value;
    } else {
      console.warn(`[HELIOS] texture failed: ${key}`, result.reason);
      loaded[key] = null;
    }
  });
  return loaded;
}

function swapTexture(key: string, tex: THREE.Texture): void {
  const swapMaterialMap = (mat: any) => {
    if (!mat) return;
    const old = mat.map as THREE.Texture | null;
    mat.map = tex;
    mat.visible = true;
    mat.color.set(0xffffff);
    mat.needsUpdate = true;
    if (old && old !== tex) old.dispose();
  };

  if (key === 'earthClouds') {
    swapMaterialMap(planetObjects.get('earth')?.clouds?.material);
  } else if (key === 'saturnRing') {
    swapMaterialMap(planetObjects.get('saturn')?.ring?.material);
  } else {
    swapMaterialMap(planetObjects.get(key)?.mesh?.material);
  }
  rt.textures[key] = tex;
  // 立即上传到 GPU：如果承载它的天体此刻是隐藏的（正在聚焦别的天体），
  // Three.js 会把上传推迟到它重新可见的那一帧——通常正好是退出飞行的展开瞬间，
  // 8K 贴图上传要 ~100ms，会让动画卡一下。这里趁“安静”把上传提前做掉。
  try {
    rt.renderer.initTexture(tex);
  } catch {
    /* 上传失败时 Three 会在首次渲染时自行重试 */
  }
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

function isSmallOrLowPower(): boolean {
  const smallScreen = Math.min(window.innerWidth, window.innerHeight) < 700;
  const lowPower = (navigator.hardwareConcurrency || 8) <= 4;
  return smallScreen || lowPower;
}

let queue: string[] | null = null;
let upgrading = false;
/** 手机 / 低配：不后台全量升级，改成「聚焦哪颗就加载哪颗的 4K 版」 */
const onDemand = isSmallOrLowPower();
const upgraded = new Set<string>();
const pending = new Set<string>();
let onDemandChain: Promise<void> = Promise.resolve();

const settle = () => new Promise<void>((resolve) => window.setTimeout(resolve, 60));
// 相机飞行 / 拖拽期间不换贴图：解码与上传会占用主线程几十到上百毫秒，撞上飞行动画就会“一抽一抽”
const waitUntilQuiet = async (): Promise<void> => {
  while (state.flying || state.dragging) await new Promise<void>((resolve) => window.setTimeout(resolve, 120));
};

async function loadAndSwap(key: string, mobile: boolean): Promise<void> {
  if (upgraded.has(key)) return;
  const file = mobile || rt.renderer.capabilities.maxTextureSize < 8192 ? MOBILE_HI_FILES[key] || HI_RES_FILES[key] : HI_RES_FILES[key];
  if (!file) return;
  const base = import.meta.env.BASE_URL;
  const loader = new THREE.TextureLoader();
  try {
    const tex = await loader.loadAsync(`${base}${file}`);
    // 解码完成时如果正好在飞行，等飞行结束再换上去（上传会让一帧卡住）
    await waitUntilQuiet();
    configure(tex, key);
    swapTexture(key, tex);
    upgraded.add(key);
  } catch (error) {
    console.warn(`[HELIOS] hi-res texture failed: ${key}`, error);
  }
  // 每换一张让出一帧，避免和交互、动画抢时间
  await settle();
}

/**
 * 聚焦某颗行星时调用：
 *  - 桌面：把它（和它的环/云层）的高分辨率贴图提到后台升级队列最前；
 *  - 手机 / 低配：排队加载它的 4K 版（只加载这一颗，不加载其他行星，也不加载 8K）。
 */
export function prioritizeHiRes(planetId: string): void {
  if (!planetId) return;
  const keys = PLANET_TEXTURE_KEYS[planetId] || [planetId];

  if (queue && queue.length) {
    keys.forEach((key) => {
      const i = queue!.indexOf(key);
      if (i > 0) {
        queue!.splice(i, 1);
        queue!.unshift(key);
      }
    });
    return;
  }

  if (!onDemand) return;
  keys.forEach((key) => {
    if (!HI_RES_FILES[key] || upgraded.has(key) || pending.has(key)) return;
    pending.add(key);
    onDemandChain = onDemandChain
      .then(() => loadAndSwap(key, true))
      .then(() => {
        pending.delete(key);
      })
      .catch(() => {
        pending.delete(key);
      });
  });
}

/**
 * 首屏用 2K 贴图快速出图，随后在后台逐张换成高分辨率贴图；
 * 小屏或低配设备不后台全量升级：改为聚焦时按需加载 4K 贴图（见 prioritizeHiRes），节省显存与流量。
 */
export async function upgradeTextures(): Promise<void> {
  if (upgrading || onDemand) return;
  upgrading = true;
  queue = Object.keys(HI_RES_FILES);

  while (queue.length) {
    await waitUntilQuiet();
    const key = queue.shift()!;
    await loadAndSwap(key, false);
  }
  queue = null;
  upgrading = false;
}
