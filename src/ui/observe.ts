import { dom, state } from '../core/state';
import { pad2 } from '../core/utils';
import { hideTooltip, updateFocusVisibility } from '../interaction/picking';
import { capturePhoto } from '../scene/snapshot';
import { closeTimePanel, togglePause } from './time';

let idleTimer = 0;
let saving = false;
let session = 0;
const hint = '轻点画面显示或隐藏工具栏';

function hideTools(): void {
  window.clearTimeout(idleTimer);
  dom.observeTools.classList.add('is-idle');
  if (document.activeElement instanceof HTMLElement && dom.observeTools.contains(document.activeElement)) {
    document.activeElement.blur();
  }
  document.body.classList.add('observe-idle');
}

function refreshIdleTimer(): void {
  document.body.classList.remove('observe-idle');
  window.clearTimeout(idleTimer);
  idleTimer = window.setTimeout(() => {
    if (!saving && !dom.observeTools.querySelector(':focus-visible')) {
      hideTools();
      dom.observeHint.textContent = hint;
    }
  }, 3500);
}

function showTools(): void {
  if (!state.immersive) return;
  dom.observeTools.classList.remove('is-idle');
  refreshIdleTimer();
}

export function toggleTools(): void {
  if (dom.observeTools.classList.contains('is-idle')) showTools();
  else if (!saving) hideTools();
}

export function setImmersive(on: boolean): void {
  if (on === state.immersive || !state.ready) return;
  if (!on && document.fullscreenElement) void document.exitFullscreen().catch(() => {});
  session++;
  closeTimePanel();
  state.immersive = on;
  state.hovered = null;
  hideTooltip();
  dom.space.classList.remove('is-hovering');
  document.body.classList.toggle('is-immersive', on);
  for (const el of [document.querySelector('.topbar'), dom.hero, dom.labels, dom.detail, dom.backBtn, dom.dock]) {
    el.inert = on;
  }
  updateFocusVisibility();
  dom.observeTools.hidden = !on;
  if (on) {
    dom.observeHint.textContent = hint;
    showTools();
  } else {
    window.clearTimeout(idleTimer);
    document.body.classList.remove('observe-idle');
    dom.observeBtn.focus({ preventScroll: true });
  }
}

function photoName(): string {
  const d = new Date(state.simTime);
  const day = [d.getFullYear(), pad2(d.getMonth() + 1), pad2(d.getDate())].join('-');
  const time = [d.getHours(), d.getMinutes(), d.getSeconds()].map(pad2).join('');
  return `HELIOS-${state.focus?.id ?? 'solar-system'}-${day}-${time}.png`;
}

async function savePhoto(): Promise<void> {
  if (!state.immersive || saving) return;
  const current = session;
  const name = photoName();
  saving = true;
  dom.saveShot.disabled = true;
  dom.observeHint.textContent = '正在生成高清截图…';
  showTools();
  try {
    const { blob, width, height } = await capturePhoto();
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = name;
    document.body.append(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(link.href), 60000);
    if (current === session) dom.observeHint.textContent = `PNG · ${width} × ${height} · 已请求下载`;
  } catch (error) {
    console.warn('[HELIOS] 截图失败', error);
    if (current === session) dom.observeHint.textContent = '截图失败，请稍后再试';
  } finally {
    saving = false;
    dom.saveShot.disabled = false;
    if (current === session) showTools();
  }
}

export function handleObserveKey(event: KeyboardEvent): boolean {
  if (event.ctrlKey || event.altKey || event.metaKey || event.isComposing ||
      event.target instanceof HTMLInputElement || dom.aboutModal.classList.contains('is-open')) return false;
  const key = event.key.toLowerCase();
  if (key === 'h' || (state.immersive && key === 'escape')) {
    if (!event.repeat) setImmersive(!state.immersive);
  } else if (state.immersive && key === 'p') {
    if (!event.repeat) void savePhoto();
  } else {
    if (state.immersive && (key === 'tab' || key === ' ')) showTools();
    return false;
  }
  event.preventDefault();
  return true;
}

export function initObserve(): void {
  const full = document.getElementById('fullScreen')!;
  full.hidden = !document.fullscreenEnabled;
  full.onclick = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch { dom.observeHint.textContent = '浏览器未允许全屏，可继续沉浸观测'; }
  };
  document.addEventListener('fullscreenchange', () => {
    full.setAttribute('aria-pressed', String(!!document.fullscreenElement));
    full.title = document.fullscreenElement ? '退出全屏' : '全屏观测';
    full.setAttribute('aria-label', full.title);
  });
  dom.observeBtn.addEventListener('click', () => setImmersive(true));
  dom.exitObserve.addEventListener('click', () => setImmersive(false));
  dom.saveShot.addEventListener('click', savePhoto);
  dom.observePause.addEventListener('click', togglePause);
  dom.observeOrbits.addEventListener('click', () => {
    state.photoOrbits = !state.photoOrbits;
    dom.observeOrbits.setAttribute('aria-pressed', String(state.photoOrbits));
    updateFocusVisibility();
  });
  dom.observeTools.addEventListener('click', showTools);
  dom.observeTools.addEventListener('focusin', showTools);
  dom.observeTools.addEventListener('focusout', () => {
    if (state.immersive && !dom.observeTools.classList.contains('is-idle')) refreshIdleTimer();
  });
  document.addEventListener('pointermove', event => {
    if (!state.immersive || event.pointerType !== 'mouse' || event.buttons) return;
    // 中央移动只唤醒光标，避免点击前的指针移动先展开工具栏，随即又被点击收起。
    if (event.clientY >= window.innerHeight - 100) showTools();
    else refreshIdleTimer();
  });
}
