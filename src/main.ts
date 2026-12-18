import './styles/style.css';
import { J2000_MS } from './data/bodies';
import { STARDATE_MS } from './core/constants';
import { allBodies, cacheDom, planetObjects, rt, state } from './core/state';
import { applyScaleBlend, updateBodies, updateScaleBlend } from './core/orbit';
import { updateCamera } from './camera/camera';
import { setupRenderer } from './scene/setup';
import { loadTextures, upgradeTextures } from './scene/textures';
import { buildSolarSystem } from './scene/planets';
import { updateSun } from './scene/sun';
import { updateSky } from './scene/sky';
import { updateHighRes } from './scene/highres';
import { initHiddenLabels, updateLabels } from './ui/labels';
import { buildDock, syncOrbitSwitchUI, updateTimeUI } from './ui/hud';
import { updateFocusVisibility } from './interaction/picking';
import { bindCanvasEvents, bindUIEvents, onResize } from './interaction/events';

declare global {
  interface Window {
    __HELIOS_DEBUG__?: unknown;
  }
}

let lastFrame = 0;

function loop(now: number): void {
  window.requestAnimationFrame(loop);
  const rawDt = lastFrame ? (now - lastFrame) / 1000 : 0.016;
  const dt = Math.min(rawDt, 0.08);
  lastFrame = now;

  if (!state.paused) {
    if (state.realtime) state.simTime = Date.now();
    // 自定义速率按真实经过的时间推进（低帧率下不被动画的 dt 截断拖慢），上限 1 秒防止切后台回来跳太多
    else state.simTime += Math.min(rawDt, 1) * STARDATE_MS * state.speed;
  }
  const days = (state.simTime - J2000_MS) / STARDATE_MS;

  updateScaleBlend(dt); // 尺度切换时平滑过渡轨道与太阳半径（需在 updateBodies 之前）
  updateBodies(days);
  updateCamera(dt);
  // 退出飞行全部结束后，再收掉途中保留的卫星系统（回到全景的隐藏状态）
  if (state.departing && !state.flying) {
    state.departing = null;
    updateFocusVisibility();
  }
  updateSky();
  updateSun(dt);

  if (rt.starMaterial) rt.starMaterial.uniforms.uTime.value = now / 1000;
  if (rt.sunMaterial) rt.sunMaterial.uniforms.uTime.value = now / 1000;

  state.uiAcc += dt;
  if (state.uiAcc > 0.075) {
    updateTimeUI();
    state.uiAcc = 0;
  }

  updateHighRes();
  updateLabels();
  rt.renderer.render(rt.scene, rt.camera);
}

async function init(): Promise<void> {
  cacheDom();
  setupRenderer();
  buildDock();
  syncOrbitSwitchUI();
  bindCanvasEvents();
  bindUIEvents();

  rt.textures = await loadTextures();
  buildSolarSystem();
  applyScaleBlend(); // 初始尺度：观测压缩（含小行星的略微放大）
  initHiddenLabels();
  updateFocusVisibility(); // 全景初始状态：隐藏卫星对象与卫星轨道线

  const days = (state.simTime - J2000_MS) / STARDATE_MS;
  updateBodies(days);
  updateTimeUI();

  state.ready = true;
  onResize();
  window.__HELIOS_DEBUG__ = { state, allBodies, planetObjects, camera: rt.camera };

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) lastFrame = 0;
  });

  // 首屏出图后，在后台把贴图逐张升级到 8K / 4K
  window.setTimeout(() => {
    upgradeTextures();
  }, 1400);

  window.requestAnimationFrame(loop);
  window.requestAnimationFrame(() => {
    window.requestAnimationFrame(() => {
      document.body.classList.add('loaded');
    });
  });
}

init().catch((error) => {
  console.error('[HELIOS] failed to initialise', error);
  const loader = document.getElementById('loader');
  if (loader) {
    loader.innerHTML = `
      <div class="loader-inner">
        <p>观测仪未能启动</p>
        <span>请使用支持 WebGL 的现代浏览器，并刷新页面重试</span>
      </div>
    `;
  }
});
