import { $ } from '../core/utils';
import { dom, state } from '../core/state';
import { viewLink } from './views';
import { markBodies } from './guide';
import { exitFocus } from '../interaction/navigation';
import type { Body } from '../types';
import { closeTimePanel, seek, updateTimeUI } from './time';
import './explorer.css';

const lab = () => $('explorer');
const onOpen: Record<string, () => void> = {};

export function addPage(id: string, label: string, content: string, refresh: () => void = () => {}) {
  $('labTabs')
    .querySelector('[data-page=settings]')!
    .insertAdjacentHTML('beforebegin', `<button data-page="${id}" aria-controls="${id}">${label}</button>`);
  lab()
    .querySelector('.lab-body')!
    .insertAdjacentHTML('beforeend', `<section hidden id="${id}">${content}</section>`);
  onOpen[id] = refresh;
}

const overviewPages = ['events', 'birth', 'light', 'cruise'];
let page = 'compare';
let pick: ((body: Body) => void) | undefined;
let clock: Pick<typeof state, 'simTime' | 'paused' | 'realtime'> | undefined;
export const exploring = (id?: string) => !lab().hidden && (!id || id === page);

export function onScenePick(handler: (body: Body) => void) {
  pick = handler;
}

export function pickForExplorer(body: Body) {
  if (!pick) {
    if (clock) closeExplorer(true);
    return false;
  }
  pick(body);
  return true;
}

// 预览不覆盖用户原本的观测时间，明确定位或操作时钟时才保留新时刻。
export function previewTime(ms: number) {
  clock ??= { simTime: state.simTime, paused: state.paused, realtime: state.realtime };
  seek(ms, false);
}

function leavePage() {
  pick = undefined;
  markBodies([]);
  if (clock) {
    Object.assign(state, clock);
    clock = undefined;
    updateTimeUI();
  }
  $(page).dispatchEvent(new Event('leave'));
}

export function closeExplorer(keepTime = false) {
  if (!exploring()) return;
  if (keepTime) clock = undefined;
  leavePage();
  if (lab().contains(document.activeElement)) $('exploreBtn').focus({ preventScroll: true });
  lab().hidden = true;
  document.body.classList.remove('is-exploring');
  $('exploreBtn').setAttribute('aria-expanded', 'false');
}

export function openPage(id: string) {
  if (exploring(id)) return;
  closeTimePanel();
  if (exploring()) leavePage();
  page = id;
  lab().hidden = false;
  document.body.classList.add('is-exploring');
  $('exploreBtn').setAttribute('aria-expanded', 'true');
  if (state.focus && overviewPages.includes(id)) exitFocus();
  lab()
    .querySelectorAll<HTMLElement>('.lab-body > section')
    .forEach((el) => (el.hidden = el.id !== page));
  lab()
    .querySelectorAll<HTMLElement>('[data-page]')
    .forEach((b) => {
      b.setAttribute('aria-pressed', String(page === b.dataset.page));
    });
  lab().querySelector('.lab-body')!.scrollTop = 0;
  onOpen[page]?.();
}

export function initExplorer() {
  $('exploreBtn').onclick = () => {
    if (exploring()) return closeExplorer();
    // 从近景打开工具时，不因上次停留在全景功能而自动飞离。
    openPage(state.focus && overviewPages.includes(page) ? 'compare' : page);
    if ($('exploreBtn').matches(':focus-visible')) {
      $('labTabs').querySelector<HTMLButtonElement>('[aria-pressed=true]')?.focus({ preventScroll: true });
    }
  };
  $('labClose').onclick = () => closeExplorer();
  dom.observeBtn.addEventListener('click', () => closeExplorer(true), true);
  dom.timeToggle.addEventListener('click', () => closeExplorer(true), true);
  dom.dock.addEventListener(
    'click',
    (event) => {
      if (clock && (event.target as Element).closest('#playBtn, #resetTime, [data-speed-id], [data-direction]'))
        closeExplorer(true);
    },
    true
  );
  const layout = () => {
    const gap = Math.max(0, innerHeight - dom.dock.offsetTop);
    lab().style.setProperty('--dock-space', Math.round(gap + 10) + 'px');
  };
  new ResizeObserver(layout).observe(dom.dock);
  window.addEventListener('resize', layout);
  $('exploreBtn').addEventListener('click', layout, true);
  $('labTabs').onclick = (event) => {
    const id = (event.target as HTMLElement).dataset.page;
    if (id) openPage(id);
  };
  let viewTimer = 0;
  $('settings').addEventListener('leave', () => clearInterval(viewTimer));
  onOpen.settings = () => {
    const copy = $<HTMLButtonElement>('copyView');
    const input = $<HTMLInputElement>('viewUrl');
    const sync = () => {
      if (!exploring('settings')) return;
      copy.disabled = !!state.flying;
      if (document.activeElement !== input && copy.textContent !== '已复制')
        input.value = state.flying ? '镜头移动中，停稳后可复制' : viewLink();
    };
    copy.textContent = '复制链接';
    viewTimer = window.setInterval(sync, 300);
    sync();
  };
  $('copyView').onclick = async () => {
    if (state.flying) return;
    const input = $<HTMLInputElement>('viewUrl');
    input.value = viewLink();
    try {
      await navigator.clipboard.writeText(input.value);
      $('copyView').textContent = '已复制';
    } catch {
      input.select();
      $('copyView').textContent = '请手动复制';
    }
  };
  const mark = $<HTMLInputElement>('watermark');
  try {
    mark.checked = localStorage.getItem('helios-mark') === 'yes';
  } catch {}
  mark.onchange = () => {
    try {
      localStorage.setItem('helios-mark', mark.checked ? 'yes' : 'no');
    } catch {}
  };
}
