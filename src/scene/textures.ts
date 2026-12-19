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
      loader.loadAsync(`${base}${file}`).then((tex) => {
        configure(tex, key);
        // 解码完成就立即上传到 GPU：进度条能把这一步也算进去，首帧也不会被 32 次上传拖慢
        try {
          rt.renderer.initTexture(tex);
        } catch {
          /* 上传失败时 Three 会在首次渲染时自行重试 */
        }
        done += 1;
        onProgress?.(done, total);
        return tex;
      })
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

let queue: string[] | null = null;
let upgrading = false;

/** 聚焦某颗行星时，把它（和它的环/云层）的高分辨率贴图提到队列最前 */
export function prioritizeHiRes(planetId: string): void {
  if (!queue || !queue.length) return;
  const keys = PLANET_TEXTURE_KEYS[planetId] || [planetId];
  keys.forEach((key) => {
    const i = queue!.indexOf(key);
    if (i > 0) {
      queue!.splice(i, 1);
      queue!.unshift(key);
    }
  });
}

/**
 * 首屏用 2K 贴图快速出图，随后在后台逐张换成高分辨率贴图；
 * 小屏或低配设备直接跳过，保持 2K 以节省显存与流量。
 */
export async function upgradeTextures(): Promise<void> {
  if (upgrading) return;
  const smallScreen = Math.min(window.innerWidth, window.innerHeight) < 700;
  const lowPower = (navigator.hardwareConcurrency || 8) <= 4;
  if (smallScreen || lowPower) return;

  upgrading = true;
  queue = Object.keys(HI_RES_FILES);
  const base = import.meta.env.BASE_URL;
  const loader = new THREE.TextureLoader();

  const settle = () => new Promise((resolve) => window.setTimeout(resolve, 60));
  // 相机飞行 / 拖拽期间不换贴图：8K 贴图解码与上传会占用主线程上百毫秒，正好撞上飞行动画就会“一抽一抽”
  const waitUntilQuiet = async () => {
    while (state.flying || state.dragging) await new Promise((resolve) => window.setTimeout(resolve, 120));
  };

  while (queue.length) {
    await waitUntilQuiet();
    const key = queue.shift()!;
    try {
      const tex = await loader.loadAsync(`${base}${HI_RES_FILES[key]}`);
      // 解码完成时如果正好在飞行，等飞行结束再换上去（上传 8K 贴图会让一帧卡住）
      await waitUntilQuiet();
      configure(tex, key);
      swapTexture(key, tex);
    } catch (error) {
      console.warn(`[HELIOS] hi-res texture failed: ${key}`, error);
    }
    // 每换一张让出一帧，避免和交互、动画抢时间
    await settle();
  }
  upgrading = false;
}
