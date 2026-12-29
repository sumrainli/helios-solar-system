import { halley, HALLEY_ACCENT } from '../data/extended';
import { PLANETS } from '../data/bodies';
import { dom, state } from '../core/state';
import { hexToRgbString } from '../core/utils';
import type { Body } from '../types';
import { initTimeControls } from './time';

export function buildDock(): void {
  initTimeControls();

  const comet = { ...halley, color: HALLEY_ACCENT, index: '1P', en: 'Halley' };
  [...PLANETS, comet].forEach((planet) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'rail-item';
    btn.dataset.id = planet.id;
    btn.style.setProperty('--c', planet.color);
    btn.style.setProperty('--cr', hexToRgbString(planet.color));
    btn.setAttribute('aria-label', `聚焦${planet.name}`);
    btn.innerHTML = `
      <span class="rail-top">
        <i class="rail-dot"></i>
        <span class="rail-num">${planet.index}</span>
        <span class="rail-en">${planet.en}</span>
      </span>
      <span class="rail-cn">${planet.name}</span>
    `;
    // 点击由 events.ts 委托处理
    dom.planetRail.appendChild(btn);
  });
}

export function updateDockActive(id: string | null): void {
  dom.planetRail.querySelectorAll('.rail-item').forEach((btn: HTMLElement) => {
    const active = btn.dataset.id === id;
    btn.classList.toggle('active', active);
    if (active) btn.setAttribute('aria-current', 'true');
    else btn.removeAttribute('aria-current');
  });
}

/** 左上角返回按钮随层级变化：卫星显示「返回母星」，其余显示「返回全景」 */
export function updateBackButton(focus: Body | null): void {
  const label = focus && focus.type === 'moon' ? `返回${focus.parent.data.name}` : '返回全景';
  const span = dom.backBtn?.querySelector('span');
  if (span) span.textContent = label;
  dom.backBtn?.setAttribute('aria-label', label);
}

export function syncOrbitSwitchUI(): void {
  document.querySelectorAll<HTMLElement>('.orbit-switch button').forEach((btn) => {
    const on = btn.dataset.toggle === 'ecc' ? state.useEcc : state.useInc;
    btn.classList.toggle('active', on);
    btn.setAttribute('aria-pressed', String(on));
  });
}

export function syncScaleSwitchUI(mode: 'compact' | 'real'): void {
  document.querySelectorAll<HTMLElement>('.scale-switch button').forEach((btn) => {
    const active = btn.dataset.mode === mode;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-pressed', String(active));
  });
}

export function openModal(): void {
  dom.aboutModal.classList.add('is-open');
  dom.aboutModal.setAttribute('aria-hidden', 'false');
  dom.tooltip.classList.remove('is-on');
}

export function closeModal(): void {
  dom.aboutModal.classList.remove('is-open');
  dom.aboutModal.setAttribute('aria-hidden', 'true');
}
