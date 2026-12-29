import { AutoQuality, qualityProfile, qualityNames, type Quality } from '../core/quality';
import { rt, state } from '../core/state';
import { setTextureTier } from './textures';

let selection: Quality = 'auto';
let auto: AutoQuality;
const small = () => Math.min(innerWidth, innerHeight) < 700;
function resetAuto() {
  auto = new AutoQuality((navigator.hardwareConcurrency || 8) <= 4, small());
}

export function resizeRenderer(): void {
  const level = selection === 'auto' ? auto.level : selection;
  const { ratio, texture } = qualityProfile(
    level,
    innerWidth,
    innerHeight,
    devicePixelRatio || 1,
    rt.renderer.capabilities.maxTextureSize
  );
  rt.renderer.setDrawingBufferSize(innerWidth, innerHeight, ratio);
  if (rt.starMaterial) rt.starMaterial.uniforms.uPixelRatio.value = ratio;
  setTextureTier(texture);
  const read = document.querySelector('#qualityRead');
  if (read)
    read.textContent = `${qualityNames[level]} · ${rt.renderer.domElement.width} × ${rt.renderer.domElement.height} · 贴图最高 ${texture}K`;
}

export function initQuality() {
  try {
    const last = localStorage.getItem('helios-quality');
    if (last && Object.hasOwn(qualityNames, last)) selection = last as Quality;
  } catch {}
  resetAuto();
  const buttons = document.querySelectorAll<HTMLButtonElement>('[data-quality]');
  const sync = () =>
    buttons.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.quality === selection)));
  sync();
  buttons.forEach(
    (btn) =>
      (btn.onclick = () => {
        selection = btn.dataset.quality as Quality;
        try {
          localStorage.setItem('helios-quality', selection);
        } catch {}
        resetAuto();
        sync();
        resizeRenderer();
      })
  );
  rt.controls.addEventListener('start', () => {
    state.dragging = true;
  });
  rt.controls.addEventListener('end', () => {
    state.dragging = false;
  });
  resizeRenderer();
}

export function monitorQuality(dt: number) {
  if (selection === 'auto' && !state.flying && !document.hidden && auto.sample(dt)) resizeRenderer();
}
