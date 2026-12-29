import { allBodies, rt, state } from '../core/state';
import { $, formatNumber } from '../core/utils';
import { distanceKm, LIGHT_SPEED } from '../core/physics';
import { PLANETS } from '../data/bodies';
import { selectBody } from '../interaction/navigation';
import { options } from './compare';
import { addPage, lab } from './explorer';
import { setImmersive } from './observe';
import { updateTimeUI } from './time';

let mode: 'cruise' | 'light' | '' = '';
let index = 0,
  elapsed = 0,
  distance = 0,
  rate = 100;
let moving = false,
  paused = false,
  oldPause = false,
  oldReal = false;
let speech: SpeechSynthesisUtterance | null = null;
const stops = ['sun', ...PLANETS.map((b) => b.id)];
const value = (id: string) => $<HTMLSelectElement>(id).value;
const checked = (id: string) => $<HTMLInputElement>(id).checked;
const duration = (s: number) =>
  s >= 3600
    ? (s / 3600).toFixed(2) + ' 小时'
    : s >= 60
      ? (s / 60).toFixed(2) + ' 分钟'
      : Number(s.toPrecision(4)) + ' 秒';
function describeDistance() {
  const a = allBodies.get(value('fromBody'))!,
    b = allBodies.get(value('toBody'))!;
  rate = Number(value('lightRate'));
  distance = distanceKm(a, b, new Date(state.simTime));
  $('distanceRead').textContent = distance ? `${formatNumber(distance)} km` : '请选择不同的天体';
  $('lightRead').textContent =
    `光行时间约 ${duration(distance / LIGHT_SPEED)} · 演示用时 ${duration(distance / LIGHT_SPEED / rate)}`;
  $<HTMLButtonElement>('launchLight').disabled = !distance;
}

function stopSpeech() {
  if (speech) window.speechSynthesis.cancel();
  speech = null;
}
function visit(n: number) {
  stopSpeech();
  index = (n + stops.length) % stops.length;
  const b = allBodies.get(stops[index])!;
  selectBody(b);
  const text = b.type === 'moon' ? b.data.desc : b.data.tagline;
  $('journeyText').textContent = `${b.labelText} · ${text}`;
  $('journeyInfo').textContent = `巡航   ${index + 1} / ${stops.length}`;
  elapsed = 0;
  $('journeyBar').style.width = '0%';
  if (checked('narration') && 'speechSynthesis' in window) {
    speech = new SpeechSynthesisUtterance(b.labelText + '。' + text);
    speech.lang = 'zh-CN';
    speech.rate = 0.97;
    speech.onerror = () => {
      if (mode === 'cruise' && speech) $('journeyInfo').textContent = '语音不可用 · 继续字幕巡航';
    };
    window.speechSynthesis.speak(speech);
  }
}
function start(type: 'cruise' | 'light') {
  lab().close();
  oldPause = state.paused;
  oldReal = state.realtime;
  mode = type;
  setImmersive(true);
  $('observeTools').hidden = true;
  $('journey').hidden = false;
  $('journeyPrev').hidden = type === 'light';
  $('journeyNext').textContent = type === 'light' ? '抵达' : '下一站';
  $('journeyPause').textContent = '暂停';
  $('journeyBar').style.width = '0%';
  paused = moving = false;
  if (type === 'cruise') visit(0);
  else {
    state.paused = true;
    updateTimeUI();
    const a = allBodies.get(value('fromBody'))!,
      b = allBodies.get(value('toBody'))!;
    $('journeyText').textContent = `${a.labelText} → ${b.labelText} · ${rate} × 光速`;
    $('journeyInfo').textContent = '正在前往出发点';
    selectBody(a);
  }
}

function launch() {
  moving = true;
  selectBody(allBodies.get(value('toBody')));
  if (state.flying) state.flying.duration = Math.max(0.05, distance / LIGHT_SPEED / rate);
}
function end() {
  stopSpeech();
  if (mode === 'light') {
    state.paused = oldPause;
    state.realtime = oldReal;
    updateTimeUI();
  }
  if (state.flying) state.flying.duration = Math.min(state.flying.duration, 1);
  mode = '';
  paused = false;
  $('journey').hidden = true;
  setImmersive(false);
}
export function journeyKey(event: KeyboardEvent) {
  if (!mode) return false;
  if (event.key === 'Escape') end();
  if (event.key === ' ' && !(event.target instanceof HTMLButtonElement)) {
    event.preventDefault();
    $('journeyPause').click();
  }
  return true;
}
export function journeyDelta(dt: number, raw: number) {
  if (!mode) return dt;
  return paused ? 0 : mode === 'light' && moving ? Math.min(raw, 1) : dt;
}

let last = -1;
export function updateJourneys(dt: number) {
  if (!mode) {
    if (lab().open && $('light')?.offsetWidth && Math.abs(last - state.simTime) > 500) {
      last = state.simTime;
      describeDistance();
    }
    return;
  }
  if (paused) return;
  if (mode === 'light') {
    if (!moving && !state.flying) launch();
    if (!moving) return;
    const fraction = state.flying?.t ?? 1;
    $('journeyInfo').textContent =
      `${formatNumber(distance * fraction)} / ${formatNumber(distance)} km · ${Math.round(fraction * 100)}%`;
    $('journeyBar').style.width = fraction * 100 + '%';
    if (!state.flying) end();
  } else if (!state.flying) {
    elapsed += dt;
    const period = Number(value('stopTime'));
    if (!state.reducedMotion && !state.dragging) {
      const target = rt.controls.target;
      rt.camera.position
        .sub(target)
        .applyAxisAngle(rt.camera.up, 0.045 * dt)
        .add(target);
    }
    $('journeyBar').style.width = Math.min(elapsed / period, 1) * 100 + '%';
    if (elapsed >= period) {
      if (index === stops.length - 1 && !checked('repeatCruise')) end();
      else visit(index + 1);
    }
  }
}
export function initJourneys() {
  addPage(
    'light',
    '光速旅行',
    `<h2>一束光要走多久？</h2>
    <div class="lab-row"><select id="fromBody" aria-label="起点"></select>→<select id="toBody" aria-label="终点"></select></div>
    <div class="readout"><strong id="distanceRead"></strong><p id="lightRead"></p></div>
    <div class="lab-row"><select id="lightRate" aria-label="飞行速度">${[1, 10, 100, 1000, 10000].map((v) => `<option value="${v}" ${v === 100 ? 'selected' : ''}>${v} × 光速</option>`).join('')}</select><button class="gold" id="launchLight">开始旅行</button></div>
    <p>距离按模拟时刻的天体中心计算，出发时冻结位置，镜头沿示意路径飞行。月球之外的卫星采用平均轨道半径和模拟相位。极短行程有 0.05 秒的显示下限。</p>`,
    () => {
      if (!value('fromBody')) {
        $('fromBody').innerHTML = options('earth');
        $('toBody').innerHTML = options('saturn');
      }
      describeDistance();
    }
  );
  $('light').onchange = describeDistance;
  $('launchLight').onclick = () => {
    describeDistance();
    if (distance) start('light');
  };
  addPage(
    'cruise',
    '自动巡航',
    `<h2>从太阳到冥王星</h2><div id="route">${stops.map((id, i) => `<span style="--c:${i ? PLANETS[i - 1].color : '#ffbb66'}">${i ? PLANETS[i - 1].name : '太阳'}</span>`).join('')}</div>
    <p>沿途停靠十站。近景会缓慢环绕天体，随时可以拖动视角、暂停或切换站点。</p>
    <label class="check"><input type="checkbox" id="repeatCruise" checked>循环播放</label>
    <label class="check"><input type="checkbox" id="narration">使用系统中文语音解说</label>
    <div class="lab-row"><select id="stopTime" aria-label="停留时长"><option value="6">每站 6 秒</option><option value="12" selected>每站 12 秒</option><option value="25">每站 25 秒</option></select><button class="gold" id="launchCruise">开始巡航</button></div>`
  );
  if (!('speechSynthesis' in window)) $('narration').parentElement!.hidden = true;
  $('launchCruise').onclick = () => start('cruise');
  $('journeyPause').onclick = () => {
    paused = !paused;
    $('journeyPause').textContent = paused ? '继续' : '暂停';
    if (speech) paused ? speechSynthesis.pause() : speechSynthesis.resume();
  };
  $('journeyPrev').onclick = () => visit(index - 1);
  $('journeyNext').onclick = () => {
    if (mode === 'cruise') visit(index + 1);
    else {
      if (!moving) launch();
      if (state.flying) state.flying.duration = 0.3;
      paused = false;
    }
  };
  $('journeyExit').onclick = end;
}
