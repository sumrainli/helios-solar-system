import { lunarPhase } from '../core/ephemeris';
import { dom, state } from '../core/state';
import { localTime, NORMAL_SPEED, TIME_MAX, TIME_MIN, timelineWindow } from '../core/time';
import { pad2 } from '../core/utils';

// 倍速的单位为天 / 秒，符号单独由播放方向控制。
const speeds = [
  { id: 'minute', value: 1 / 1440, num: 1, unit: '分' },
  { id: 'hour', value: 1 / 24, num: 1, unit: '时' },
  { id: 'day', value: 1, num: 1, unit: '天' },
  { id: 'second', value: NORMAL_SPEED, num: 1, unit: '秒' },
  { id: 'week', value: 7, num: 7, unit: '天' },
  { id: 'month', value: 30, num: 30, unit: '天' },
  { id: 'year', value: 365, num: 365, unit: '天' },
];

let spanDays = 365;
let editing = false;
let initialInput = '';
let lastStatus = '';

function dateParts(ms: number): [string, string] {
  const d = new Date(ms);
  return [
    `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`,
    `${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}`,
  ];
}

function centerTimeline(): void {
  const [start, end] = timelineWindow(state.simTime, spanDays);
  const range: HTMLInputElement = dom.timeRange;
  range.min = String(start / 1000);
  range.max = String(end / 1000);
  const label = (ms: number) => {
    const [date, time] = dateParts(ms);
    return spanDays === 1 ? date.slice(5) + ' ' + time.slice(0, 5) : date;
  };
  dom.rangeStart.textContent = label(start);
  dom.rangeEnd.textContent = label(end);
  document.querySelectorAll<HTMLButtonElement>('[data-span]').forEach(btn => {
    btn.setAttribute('aria-pressed', String(Number(btn.dataset.span) === spanDays));
  });
}

function syncStatus(): void {
  const status = [state.realtime, state.paused, state.speed, state.simTime === TIME_MIN, state.simTime === TIME_MAX].join();
  if (lastStatus === status) return;
  lastStatus = status;
  const speed = speeds.find(s => s.value === Math.abs(state.speed))!;
  const direction = state.speed < 0 ? '倒放' : '正放';
  const rate = `${speed.num} ${speed.unit} / 秒`;
  dom.speedRead.textContent = state.paused
    ? state.simTime === TIME_MIN ? '已到起点' : state.simTime === TIME_MAX ? '已到终点' : '时间已暂停'
    : state.realtime ? '实时 · 1 秒 / 秒' : `${direction} · ${rate}`;
  document.body.classList.toggle('is-paused', state.paused);
  for (const button of [dom.playBtn, dom.observePause]) {
    button.setAttribute('aria-label', state.paused ? '继续时间' : '暂停时间');
  }
  document.querySelectorAll<HTMLButtonElement>('[data-speed-id]').forEach(btn => {
    const active = btn.dataset.speedId === (state.realtime ? 'live' : speed.id);
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-pressed', String(active));
  });
  document.querySelectorAll<HTMLButtonElement>('[data-direction]').forEach(btn => {
    btn.setAttribute('aria-pressed', String(Number(btn.dataset.direction) === Math.sign(state.speed)));
  });
}

export function updateTimeUI(): void {
  syncStatus();
  const [date, time] = dateParts(state.simTime);
  dom.simDate.textContent = date.replaceAll('-', '.');
  dom.simClock.textContent = time;
  if (!dom.timePanel.hidden || state.focus?.id === 'moon') {
    const p = lunarPhase(state.simTime);
    const text = `地球所见 · ${p.name} · 亮面 ${(100*p.light).toFixed(1)}%`;
    document.getElementById('moonRead')!.textContent = text;
    if (state.focus?.id === 'moon') dom.detailFoot.textContent = text + ' · 当前镜头可自由旋转';
  }
  if (dom.timePanel.hidden) return;
  if (!editing) {
    const value = date + 'T' + time.replace(/:00$/, '');
    if (dom.timeInput.value !== value) dom.timeInput.value = value;
  }
  const range: HTMLInputElement = dom.timeRange;
  const seconds = Math.floor(state.simTime / 1000);
  if (seconds < Number(range.min) || seconds > Number(range.max)) centerTimeline();
  range.valueAsNumber = seconds;
  const progress = (seconds - Number(range.min)) / (Number(range.max) - Number(range.min));
  range.style.setProperty('--progress', progress * 100 + '%');
  range.setAttribute('aria-valuetext', date + ' ' + time);
}

function cancelEdit(): void {
  editing = false;
  dom.timeInput.setCustomValidity('');
}

export function seek(ms: number, recenter = true): void {
  cancelEdit();
  state.realtime = false;
  state.paused = true;
  state.simTime = ms;
  if (recenter) centerTimeline();
  updateTimeUI();
}

function goLive(): void {
  cancelEdit();
  state.simTime = Date.now();
  state.realtime = true;
  state.speed = NORMAL_SPEED;
  state.paused = false;
  centerTimeline();
  updateTimeUI();
}

function play(speed: number): void {
  cancelEdit();
  state.realtime = false;
  state.speed = speed;
  state.paused = (speed > 0 && state.simTime >= TIME_MAX) || (speed < 0 && state.simTime <= TIME_MIN);
  updateTimeUI();
}

export function togglePause(): void {
  if (state.paused && state.realtime) return goLive();
  if (state.paused && ((state.simTime === TIME_MAX && state.speed > 0) ||
      (state.simTime === TIME_MIN && state.speed < 0))) state.speed *= -1;
  state.paused = !state.paused;
  updateTimeUI();
}

export function closeTimePanel(): void {
  dom.timePanel.hidden = true;
  dom.timeToggle.setAttribute('aria-expanded', 'false');
  document.body.classList.remove('is-time-open');
  cancelEdit();
}

export function initTimeControls(): void {
  dom.playBtn.addEventListener('click', togglePause);
  dom.resetTime.addEventListener('click', goLive);
  dom.timeNow.addEventListener('click', goLive);
  const live = document.createElement('button');
  live.type = 'button';
  live.className = 'speed-live';
  live.dataset.speedId = 'live';
  live.textContent = '实时';
  live.title = '回到现在，跟随系统时钟';
  live.addEventListener('click', goLive);
  dom.speeds.append(live);

  speeds.forEach(s => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.dataset.speedId = s.id;
    btn.dataset.speed = String(s.value);
    btn.title = `每秒模拟 ${s.num} ${s.unit}`;
    btn.setAttribute('aria-label', btn.title);
    btn.innerHTML = `${s.num}<span>${s.unit}</span>`;
    btn.addEventListener('click', () => play(Math.sign(state.speed) * s.value));
    (s.value >= 7 || s.value === NORMAL_SPEED ? dom.fastSpeeds : dom.speeds).append(btn);
  });
  document.querySelectorAll<HTMLButtonElement>('[data-direction]').forEach(btn => {
    btn.addEventListener('click', () => play(Number(btn.dataset.direction) * Math.abs(state.speed)));
  });
  document.querySelectorAll<HTMLButtonElement>('[data-span]').forEach(btn => {
    btn.addEventListener('click', () => {
      spanDays = Number(btn.dataset.span);
      centerTimeline();
      updateTimeUI();
    });
  });

  const input: HTMLInputElement = dom.timeInput;
  input.min = dateParts(TIME_MIN).join('T');
  input.max = dateParts(TIME_MAX).join('T');
  // 原生日期控件逐段编辑，播放中的时钟不能覆盖尚未提交的输入。
  input.addEventListener('focus', () => {
    initialInput = input.value;
    editing = true;
  });
  input.addEventListener('blur', () => {
    if (input.value === initialInput) editing = false;
  });
  input.addEventListener('input', () => {
    editing = true;
    input.setCustomValidity('');
  });
  dom.timeForm.addEventListener('submit', (event: SubmitEvent) => {
    event.preventDefault();
    const ms = localTime(input.value);
    if (ms === null) {
      input.setCustomValidity('请选择有效的本地日期和时间');
      input.reportValidity();
      return;
    }
    input.blur();
    seek(ms, true);
  });
  dom.timeRange.addEventListener('input', () => seek(dom.timeRange.valueAsNumber * 1000, false));

  dom.timeToggle.addEventListener('click', () => {
    if (!dom.timePanel.hidden) return closeTimePanel();
    dom.timePanel.hidden = false;
    dom.timeToggle.setAttribute('aria-expanded', 'true');
    document.body.classList.add('is-time-open');
    centerTimeline();
    updateTimeUI();
  });
  dom.timeClose.addEventListener('click', () => {
    closeTimePanel();
    dom.timeToggle.focus({ preventScroll: true });
  });
  document.addEventListener('pointerdown', event => {
    if (!dom.timePanel.hidden && !(event.target as Element).closest('.dock-time')) closeTimePanel();
  }, true);
}
