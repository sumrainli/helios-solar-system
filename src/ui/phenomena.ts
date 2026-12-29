import * as A from 'astronomy-engine';
import { Matrix4, Vector3 } from 'three';
import { allBodies, state } from '../core/state';
import { $, clamp } from '../core/utils';
import { DEG } from '../core/constants';
import { lunarPhase, heliocentric } from '../core/ephemeris';
import { skyEvents, direction, skyOffset, type SkyEvent } from '../core/events';
import { sampleSmallBody } from '../core/extraOrbit';
import { extraById } from '../data/extended';
import { PLANETS } from '../data/bodies';
import { markBodies } from './guide';
import { addPage, closeExplorer, previewTime } from './explorer';
import { seek } from './time';
import { selectBody } from '../interaction/navigation';

function plot(c: CanvasRenderingContext2D, event: SkyEvent, ms: number) {
  const { id, observer } = event;
  const date = new Date(ms);
  c.clearRect(0, 0, 1000, 410);
  c.save();
  c.translate(500, 205);
  const circle = (x: number, y: number, r: number, color: string | CanvasGradient, outline = false) => {
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    if (outline) {
      c.strokeStyle = color;
      c.lineWidth = 1.6;
      c.stroke();
    } else {
      c.fillStyle = color;
      c.fill();
    }
  };
  function text(s: string, x: number, y: number) {
    c.font = '24px sans-serif';
    c.textAlign = 'center';
    c.fillStyle = '#eee7d7';
    c.fillText(s, x, y);
  }
  function disc(x: number, y: number, r: number, light: string, dark: string) {
    const g = c.createRadialGradient(x - r * 0.26, y - r * 0.26, 0, x, y, r);
    g.addColorStop(0, light);
    g.addColorStop(1, dark);
    circle(x, y, r, g);
  }
  const sun = direction(A.Body.Sun, date, observer);
  if (['total', 'annular', 'Mercury', 'Venus'].includes(id)) {
    const trans = !observer;
    const target = direction(trans ? (id as A.Body) : A.Body.Moon, date, observer);
    const scale = (149 * DEG) / Math.asin(696340 / (sun.length() * A.KM_PER_AU));
    const [u, v] = skyOffset(sun, target);
    const x = u * scale,
      y = v * scale;
    const r =
      (Math.asin((trans ? (id === 'Venus' ? 6052 : 2440) : 1737.4) / (target.length() * A.KM_PER_AU)) * scale) /
      DEG;
    c.shadowColor = '#ffa24b';
    c.shadowBlur = 36;
    disc(0, 0, 149, '#fff2b4', '#ff9a36');
    c.shadowBlur = 0;
    circle(x, y, r, '#05070c');
    if (trans) circle(x, y, 12, '#522a1eb0', true);
  } else if (id === 'lunar') {
    const moon = direction(A.Body.Moon, date),
      [u, v] = skyOffset(sun.negate(), moon);
    const km = moon.length() * A.KM_PER_AU;
    const rad = 6371 - ((696340 - 6371) * km) / (sun.length() * A.KM_PER_AU);
    const scale = 0.03,
      x = u * DEG * km * scale,
      y = v * DEG * km * scale;
    circle(0, 0, rad * scale, '#a55c5344', true);
    disc(x, y, 1737 * scale, '#f5f0dc', '#82838a');
    c.save();
    c.clip();
    circle(0, 0, rad * scale, '#782510ce');
    c.restore();
    text('地球本影', 0, -167);
  } else if (id === 'pair') {
    const j = direction(A.Body.Jupiter, date),
      s = direction(A.Body.Saturn, date);
    const [u, v] = skyOffset(j, s);
    const x = u * 171,
      y = v * 171;
    disc(-x, -y, 13, '#ffd197', '#ab704c');
    disc(x, y, 9, '#ecdbac', '#c1a063');
    text('木星', -x, -y - 25);
    text('土星', x, y + 43);
    text('角距 ' + (j.angleTo(s) / DEG).toFixed(3) + '°', 0, 178);
  } else if (id === 'line') {
    const origin = A.Ecliptic(A.GeoVector(A.Body.Sun, date, true)).elon;
    c.fillStyle = '#939aa555';
    c.fillRect(-455, 0, 910, 1);
    circle(0, 0, 11, '#efbd72');
    text('太阳', 0, -145);
    const points = PLANETS.filter((p) => p.id !== 'earth' && !p.dwarf)
      .map((p) => {
        const body = (p.id[0].toUpperCase() + p.id.slice(1)) as A.Body;
        const e = A.Ecliptic(A.GeoVector(body, date, true));
        return { x: (((e.elon - origin + 540) % 360) - 180) * 2.45, y: -e.elat * 10, p };
      })
      .sort((a, b) => a.x - b.x);
    points.forEach(({ x, y, p }, i) => {
      const tx = (i - 3) * 120,
        ty = 102 + (i % 2) * 44;
      c.strokeStyle = '#b9c7df66';
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(tx, ty - 25);
      c.stroke();
      circle(x, y, 6, p.color);
      text(p.name, tx, ty);
    });
  } else if (id === 'mars') {
    const positions = ['earth', 'mars'].map((id) => heliocentric(id, date));
    const a = positions[0],
      b = positions[1];
    for (const p of positions) circle(0, 0, Math.hypot(p[0], p[2]) * 108, '#ffffff30', true);
    c.strokeStyle = '#f1bf86aa';
    c.beginPath();
    c.moveTo(0, 0);
    c.lineTo(b[0] * 108, b[2] * 108);
    c.stroke();
    circle(0, 0, 17, '#f9b267');
    circle(a[0] * 108, a[2] * 108, 9, '#76adf1');
    circle(b[0] * 108, b[2] * 108, 8, '#ff8853');
    circle(-375, -8, 9, '#76adf1');
    text('地球', -325, 0);
    circle(275, -8, 8, '#ff8853');
    text('火星', 325, 0);
  } else if (id === 'seasons') {
    const year = date.getUTCFullYear();
    const start = Date.UTC(year, 0, 1);
    const decl = (ms: number) => {
      const d = new Date(ms);
      return A.Equator(A.Body.Sun, d, new A.Observer(0, 0, 0), true, true).dec;
    };
    const x = (ms: number) => ((ms - start) / (Date.UTC(year + 1, 0, 1) - start)) * 830 - 415;
    c.fillStyle = '#ffffff30';
    c.fillRect(-430, 0, 860, 1);
    c.beginPath();
    c.strokeStyle = '#efc27c';
    c.lineWidth = 3;
    for (let i = 0; i <= 72; i++) {
      const d = start + (i * 365.25 * 86400000) / 72;
      c.lineTo(x(d), -decl(d) * 5);
    }
    c.stroke();
    circle(x(ms), -decl(ms) * 5, 10, '#fff3bb');
    text('太阳赤纬 ' + decl(ms).toFixed(2) + '°', 0, -158);
    const seasons = A.Seasons(year);
    const dates = [seasons.mar_equinox, seasons.jun_solstice, seasons.sep_equinox, seasons.dec_solstice];
    ['春分', '夏至', '秋分', '冬至'].forEach((name, i) => text(name, x(+dates[i].date), 172));
  } else if (id === 'phase') {
    const p = lunarPhase(ms),
      k = Math.cos(p.angle * DEG);
    circle(0, 0, 137, '#181b26');
    c.fillStyle = '#ece7d8';
    for (let y = -137; y < 137; y++) {
      const x = Math.sqrt(137 * 137 - y * y);
      c.fillRect(p.angle < 180 ? k * x : -x, y, x * (1 - k), 1.2);
    }
    text(p.name + ' · ' + (p.light * 100).toFixed(1) + '%', 0, 180);
  } else {
    const p = extraById.get('halley')!,
      mat = new Matrix4(),
      v = new Vector3();
    const xy = (t: number) => {
      sampleSmallBody(p, p.elements![5] + (t - event.center) / 86400000, v, mat);
      const x = (p.au * (1 - p.elements![0] ** 2) - v.length()) / p.elements![0];
      return [x * 105 + 106, Math.sign(t - event.center) * Math.sqrt(Math.max(0, v.lengthSq() - x * x)) * 69];
    };
    c.strokeStyle = '#b2d4ff66';
    c.beginPath();
    for (let i = -80; i <= 80; i++) c.lineTo(...(xy(event.center + (event.span * i) / 80) as [number, number]));
    c.stroke();
    circle(106, 0, 19, '#ffd477');
    const [x, y] = xy(ms);
    const angle = Math.atan2(y, x - 106);
    c.save();
    c.translate(x, y);
    c.rotate(angle);
    const len = 130 / Math.max(0.65, v.length());
    const g = c.createLinearGradient(0, 0, len, 0);
    g.addColorStop(0, '#b8edff');
    g.addColorStop(1, '#55cfff00');
    c.fillStyle = g;
    c.beginPath();
    c.moveTo(0, 0);
    c.lineTo(len, -25);
    c.lineTo(len, 25);
    c.fill();
    c.restore();
    circle(x, y, 6, '#fff');
  }
  c.restore();
}

export function initPhenomena() {
  let events: SkyEvent[] = [];
  let playing = false;
  let frame = 0;
  let ms = 0,
    last = 0,
    progress = 0;
  addPage(
    'events',
    '天象回放',
    `<div class="lab-row"><select id="skyList" aria-label="选择天象"></select><button id="skyPeak">中心时刻</button></div>
    <canvas id="skyView" width="1000" height="410"></canvas>
    <div class="lab-row"><button id="skyPlay">回放</button><input type="range" id="skyRange" aria-label="天象进度" min="-1000" max="1000" value="0"></div>
    <p class="lab-num" id="skyTime"></p><p id="skyNote"></p>
    <button class="gold" id="skyGo">保留此刻并靠近天体</button>
    <p>观测图使用星历和几何投影演示，亮度与色彩为示意。主画面同步显示天体位置，尺寸经过缩放，遮挡以观测图为准。四季与月相使用模拟年份。</p>`,
    () => {
      const y = new Date(state.simTime).getFullYear();
      if (events.length && events.at(-1)!.name.startsWith(String(y))) {
        show(progress);
        return;
      }
      events = skyEvents(y);
      $('skyList').innerHTML = events
        .map(
          (e, i) => `<option value="${i}">${e.name} · ${new Date(e.center).toISOString().slice(0, 10)}</option>`
        )
        .join('');
      show(0);
    }
  );
  const current = () => events[Number($<HTMLSelectElement>('skyList').value)];
  const range = $<HTMLInputElement>('skyRange');
  let shown: SkyEvent | undefined;
  function show(t: number) {
    progress = t;
    range.value = String(t);
    const e = current();
    ms = Math.round(e.center + (e.span * t) / 1000);
    previewTime(ms);
    if (shown !== e) {
      shown = e;
      const ids =
        e.id === 'pair'
          ? ['earth', 'jupiter', 'saturn']
          : e.id === 'line'
            ? ['earth', 'mercury', 'venus', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune']
            : e.id === 'comet'
              ? ['sun', 'halley']
              : ['earth', 'sun', e.focus];
      markBodies(ids, 'rays');
    }
    plot($<HTMLCanvasElement>('skyView').getContext('2d')!, e, ms);
    $('skyTime').textContent = new Date(ms).toISOString().slice(0, 19).replace('T', ' ') + ' UTC';
    $('skyNote').textContent = e.note;
  }
  function stop() {
    playing = false;
    cancelAnimationFrame(frame);
    $('skyPlay').textContent = '回放';
  }
  function tick(now: number) {
    if (!playing || !$('events').offsetWidth) {
      stop();
      return;
    }
    show(Math.min(1000, progress + (now - last) / 7));
    last = now;
    if (progress >= 1000) stop();
    else frame = requestAnimationFrame(tick);
  }
  $('skyList').onchange = $('skyPeak').onclick = () => {
    stop();
    show(0);
  };
  range.oninput = () => {
    stop();
    show(range.valueAsNumber);
  };
  $('skyPlay').onclick = () => {
    if (playing) {
      stop();
      return;
    }
    if (progress === 0 || progress >= 1000) show(-1000);
    playing = true;
    last = performance.now();
    $('skyPlay').textContent = '暂停';
    frame = requestAnimationFrame(tick);
  };
  $('events').addEventListener('leave', () => {
    stop();
    shown = undefined;
  });
  $('skyGo').onclick = () => {
    stop();
    closeExplorer(true);
    seek(ms);
    requestAnimationFrame(() => selectBody(allBodies.get(current().focus)));
  };
}
