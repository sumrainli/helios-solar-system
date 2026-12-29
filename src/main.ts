import { lab } from './ui/explorer';
import { initBirth } from './ui/birth';
import { initPhenomena } from './ui/phenomena';
import { buildExtended } from './scene/extended';
import { initAtlas } from './ui/atlas';
import { initCompare, renderComparison } from './ui/compare';
import { initJourneys, journeyDelta, updateJourneys } from './ui/journeys';
import { restoreLink } from './ui/views';
import { initQuality, monitorQuality } from './scene/quality';
import { updateBelts } from './scene/belts';
import { activityTime } from './scene/weather';
import './styles/style.css';
import { J2000_MS } from './data/bodies';
import { STARDATE_MS } from './core/constants';
import { allBodies, cacheDom, planetObjects, rt, state } from './core/state';
import { applyPlanetScale, applyScaleBlend, updateBodies, updateScaleBlend } from './core/orbit';
import { updateCamera } from './camera/camera';
import { setupRenderer } from './scene/setup';
import { loadTextures, prepareSystemTextures } from './scene/textures';
import { buildSolarSystem } from './scene/planets';
import { updateSun } from './scene/sun';
import { updateSky } from './scene/sky';
import { updateHighRes } from './scene/highres';
import { initHiddenLabels, updateLabels } from './ui/labels';
import { tickClock } from './core/time';
import { updateTimeUI } from './ui/time';
import { buildDock, syncOrbitSwitchUI } from './ui/hud';
import { updateFocusVisibility } from './interaction/picking';
import { selectBody } from './interaction/navigation';
import { bindCanvasEvents, bindUIEvents, onResize } from './interaction/events';
import { getLoaderPercent, setLoaderProgress } from './ui/loader';
import { registerServiceWorker } from './pwa/register';

declare global {
  interface Window {
    __HELIOS_DEBUG__?: unknown;
  }
}

let lastFrame = 0;
let lastScene = 0;

function loop(now: number): void {
  window.requestAnimationFrame(loop);
  const rawDt = lastFrame ? (now - lastFrame) / 1000 : 0.016;
  const dt = Math.min(rawDt, 0.08);
  lastFrame = now;

  const exploring=lab().open;
  if (!exploring) monitorQuality(rawDt);
  tickClock(state, rawDt);
  const days = (state.simTime - J2000_MS) / STARDATE_MS;

  updateScaleBlend(dt); // 尺度切换时平滑过渡轨道与太阳半径（需在 updateBodies 之前）
  updateBodies(days, dt);
  updateJourneys(dt);
  updateCamera(journeyDelta(dt,rawDt));
  // 跨日期跳转时先让镜头跟上目标，避免用上一帧的距离放大行星。
  applyPlanetScale();
  updateBelts(days);
  // 退出飞行全部结束后，再收掉途中保留的卫星系统（回到全景的隐藏状态）
  if (state.departing && !state.flying) {
    state.departing = null;
    updateFocusVisibility();
  }
  updateSky();
  updateSun();

  if (rt.starMaterial) rt.starMaterial.uniforms.uTime.value = now / 1000;
  if (!state.paused && !state.reducedMotion) activityTime.value += dt;

  state.uiAcc += dt;
  if (state.uiAcc > 0.075) {
    updateTimeUI();
    state.uiAcc = 0;
  }

  updateHighRes();
  // 探索页盖住主画面时降低背景绘制频率，保留模拟时钟和飞行进度。
  if (!exploring || now-lastScene >= 100) {
    if (!state.immersive) updateLabels();
    rt.renderer.render(rt.scene, rt.camera);
    lastScene = now;
  }
  if (exploring) renderComparison(dt);
}

async function init(): Promise<void> {
  // 进度：0–6 初始化，6–90 贴图（仅全景可见资源），90–99 组装场景，首帧渲染后 100
  setLoaderProgress(2, '正在点亮恒星', 'IGNITING THE SUN');
  cacheDom();
  setupRenderer();
  initQuality();
  buildDock();
  syncOrbitSwitchUI();
  bindCanvasEvents();
  bindUIEvents();

  rt.textures = await loadTextures((done, total) => {
    setLoaderProgress(6 + 84 * (done / total), `正在载入行星贴图 ${done} / ${total}`, 'LOADING TEXTURES');
  });
  setLoaderProgress(92, '正在组装太阳系', 'ASSEMBLING THE SOLAR SYSTEM');
  buildSolarSystem();
  buildExtended();
  initCompare();
  initJourneys();
  initAtlas();
  initPhenomena();
  initBirth();
  applyScaleBlend(); // 初始尺度：观测压缩（含小行星的略微放大）
  initHiddenLabels();
  updateFocusVisibility(); // 全景初始状态：隐藏卫星对象与卫星轨道线

  const days = (state.simTime - J2000_MS) / STARDATE_MS;
  updateBodies(days);
  applyPlanetScale();
  updateTimeUI();
  setLoaderProgress(98, '正在校准轨道', 'CALIBRATING ORBITS');

  state.ready = true;
  onResize();
  window.__HELIOS_DEBUG__ = { state, allBodies, planetObjects, camera: rt.camera, getLoaderPercent };

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) lastFrame = 0;
  });

  window.requestAnimationFrame(loop);
  window.requestAnimationFrame(() => {
    window.requestAnimationFrame(() => {
      setLoaderProgress(100, '已就绪', 'READY');
      document.body.classList.add('loaded');
      registerServiceWorker(); // 首帧之后再预缓存离线资源，避免与行星贴图争抢带宽
      // 静态档案页的深链：/?focus=earth / ?focus=moon 打开后直接聚焦该天体
      if (restoreLink(new URLSearchParams(location.search))) return;
      const deepLink = new URLSearchParams(window.location.search).get('focus');
      const body = deepLink ? allBodies.get(deepLink) : undefined;
      if (body) {
        prepareSystemTextures(body);
        window.setTimeout(() => {
          if (!state.focus && !state.flying) selectBody(body);
        }, 900);
      }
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
