import { PLANETS } from '../data/bodies';
import { dom, state } from '../core/state';
import { hexToRgbString, pad2 } from '../core/utils';
import type { Body } from '../types';

/** 时间流速：实时（默认，跟随系统时钟）+ 三档固定速率（单位为「天 / 秒」） */
export const SPEEDS = [
  { id: 'minute', daysPerSec: 1 / 1440, num: '1', unit: '分', label: '1 分钟 / 秒' },
  { id: 'hour', daysPerSec: 1 / 24, num: '1', unit: '时', label: '1 小时 / 秒' },
  { id: 'day', daysPerSec: 1, num: '1', unit: '天', label: '1 天 / 秒' },
] as const;

function speedLabelFor(value: number): string {
  const hit = SPEEDS.find((s) => Math.abs(s.daysPerSec - value) < 1e-12);
  return hit ? hit.label : `${value} 天 / 秒`;
}

function buildSpeedControl(): void {
  const root = dom.speeds;
  root.innerHTML = '';

  const live = document.createElement('button');
  live.type = 'button';
  live.className = 'speed-live';
  live.dataset.speedId = 'live';
  live.textContent = '实时';
  live.title = '实时模式：跟随系统时钟，每秒推进 1 秒';
  live.setAttribute('aria-pressed', String(state.realtime));
  live.addEventListener('click', () => setRealtime(true));
  root.appendChild(live);

  SPEEDS.forEach((s) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.dataset.speed = String(s.daysPerSec);
    btn.dataset.speedId = s.id;
    btn.title = s.label;
    btn.setAttribute('aria-label', `每秒推进${s.label.replace(' / 秒', '')}`);
    btn.innerHTML = `${s.num}<span>${s.unit}</span>`;
    btn.addEventListener('click', () => setSpeed(s.daysPerSec));
    root.appendChild(btn);
  });
}

function syncSpeedUI(): void {
  const root = dom.speeds as HTMLElement;
  root.querySelectorAll<HTMLElement>('button').forEach((btn) => {
    let active = false;
    if (btn.dataset.speedId === 'live') {
      active = state.realtime;
      btn.setAttribute('aria-pressed', String(active));
    } else {
      active = !state.realtime && Math.abs(parseFloat(btn.dataset.speed || '') - state.speed) < 1e-12;
    }
    btn.classList.toggle('active', active);
  });
}

/** 选择固定档位：退出实时并按该速率推进 */
export function setSpeed(value: number): void {
  state.speed = value;
  state.realtime = false;
  if (state.paused) {
    state.paused = false;
    document.body.classList.remove('is-paused');
    dom.playBtn.setAttribute('aria-label', '暂停时间');
  }
  syncSpeedUI();
  updateTimeUI();
}

/** 实时模式：跟随系统时钟 */
export function setRealtime(on: boolean): void {
  state.realtime = on;
  if (on) {
    state.simTime = Date.now();
    if (state.paused) {
      state.paused = false;
      document.body.classList.remove('is-paused');
      dom.playBtn.setAttribute('aria-label', '暂停时间');
    }
  }
  syncSpeedUI();
  updateTimeUI();
}

export function buildDock(): void {
  buildSpeedControl();
  syncSpeedUI();

  PLANETS.forEach((planet) => {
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

export function updateTimeUI(): void {
  const date = new Date(state.simTime);
  dom.simDate.textContent = `${date.getFullYear()}.${pad2(date.getMonth() + 1)}.${pad2(date.getDate())}`;
  dom.simClock.textContent = `${pad2(date.getHours())}:${pad2(date.getMinutes())}:${pad2(date.getSeconds())}`;
  dom.speedRead.textContent = state.paused
    ? '时间已暂停'
    : state.realtime
      ? '实时 · 1 秒 / 秒'
      : speedLabelFor(state.speed);
}

export function togglePause(): void {
  state.paused = !state.paused;
  // 实时模式恢复时重新对齐系统时钟，避免暂停期间产生偏差
  if (!state.paused && state.realtime) state.simTime = Date.now();
  document.body.classList.toggle('is-paused', state.paused);
  dom.playBtn.setAttribute('aria-label', state.paused ? '继续时间' : '暂停时间');
  updateTimeUI();
}

export function resetTime(): void {
  state.simTime = Date.now();
  updateTimeUI();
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
