import { PLANETS, mulberry32, TAU } from '../data/bodies';
import { $, pad2, clamp } from '../core/utils';
import { heliocentric, lunarPhase } from '../core/ephemeris';
import { localTime, TIME_MIN, TIME_MAX } from '../core/time';
import { state } from '../core/state';
import { markBodies } from './guide';
import { addPage, exploring, previewTime } from './explorer';

function local(ms: number) {
  const d = new Date(ms);
  return (
    [d.getFullYear(), pad2(d.getMonth() + 1), pad2(d.getDate())].join('-') +
    'T' +
    [d.getHours(), d.getMinutes(), d.getSeconds()].map(pad2).join(':')
  );
}

function plate(width: number, height: number) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const c = canvas.getContext('2d')!;
  const random = mulberry32(413);
  const h = (height / width) * 1080;
  c.scale(width / 1080, width / 1080);
  const sky = c.createLinearGradient(0, 0, 1080, h);
  sky.addColorStop(0, '#090f21');
  sky.addColorStop(0.53, '#050912');
  sky.addColorStop(1, '#131727');
  c.fillStyle = sky;
  c.fillRect(0, 0, 1080, h);
  c.translate(540, h * 0.509);
  function glow(x: number, y: number, r: number, color: string) {
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, color);
    g.addColorStop(1, 'transparent');
    c.fillStyle = g;
    c.fillRect(x - r, y - r, r * 2, r * 2);
  }
  glow(-310, -275, 665, '#40517655');
  glow(410, 300, 570, '#3a5b792e');
  for (let i = 0; i < 5600; i++) {
    const x = (random() - 0.5) * 1080;
    const y = i % 2 === 0 ? (random() - 0.5) * h : -x * 0.85 + (random() + random() + random() - 1.5) * 320;
    const r = random() ** 7;
    c.fillStyle = i % 4 === 0 ? '#fbdbad' : '#d4e7ff';
    c.globalAlpha = 0.08 + 0.55 * random();
    c.beginPath();
    c.arc(x, y, 0.3 + r * 1.2, 0, TAU);
    c.fill();
    if (r > 0.97) glow(x, y, 7, '#bfdaff95');
  }
  c.globalAlpha = 1;
  for (let i = 0; i < 180; i++) {
    const a = (i * TAU) / 180;
    const outer = i % 15 === 0 ? 482 : i % 5 === 0 ? 475 : 469;
    c.strokeStyle = i % 15 === 0 ? '#e5c79dba' : '#c5d2e755';
    c.beginPath();
    c.moveTo(Math.cos(a) * 464, Math.sin(a) * 464);
    c.lineTo(Math.cos(a) * outer, Math.sin(a) * outer);
    c.stroke();
  }
  PLANETS.forEach((p, i) => {
    c.strokeStyle = i === 2 ? '#86bfe481' : '#e9e2d53e';
    c.lineWidth = 1.4;
    c.beginPath();
    c.arc(0, 0, 90 + i * 43, 0, TAU);
    c.stroke();
  });
  glow(0, 0, 240, '#e785334f');
  glow(0, 0, 100, '#ffa33eaa');
  const solar = c.createRadialGradient(-7, -8, 3, 0, 0, 36);
  solar.addColorStop(0, '#fffce2');
  solar.addColorStop(0.72, '#ffd885');
  solar.addColorStop(1, '#ee8648');
  c.fillStyle = solar;
  c.beginPath();
  c.arc(0, 0, 36, 0, TAU);
  c.fill();
  return canvas;
}

function paint(canvas: HTMLCanvasElement, bg: HTMLCanvasElement, ms: number, name: string) {
  const c = canvas.getContext('2d')!;
  const h = (canvas.height / canvas.width) * 1080;
  c.drawImage(bg, 0, 0);
  c.save();
  c.scale(canvas.width / 1080, canvas.width / 1080);
  const text = (t: string, y: number, px: number, color: string, x = 540, font = '"Songti SC",serif') => {
    c.textAlign = 'center';
    c.font = px + 'px ' + font;
    c.fillStyle = color;
    c.fillText(t, x, y, 910);
  };
  const date = new Date(ms),
    stamp = local(ms);
  const ink = '#f6eadd',
    gold = '#edc891';
  text('H  E  L  I  O  S', h * 0.067, 25, gold, 540, 'Georgia');
  text(name ? name + ' · 你来到世界的那一天' : '你来到世界的那一天', h * 0.128, 48, ink);
  const zone = -date.getTimezoneOffset();
  const offset =
    (zone < 0 ? '−' : '+') + pad2(Math.floor(Math.abs(zone) / 60)) + ':' + pad2(Math.abs(zone) % 60);
  text(
    stamp.replaceAll('-', ' . ').replace('T', '    ') + '    UTC' + offset,
    h * 0.166,
    24,
    '#c1c8d5',
    540,
    'monospace'
  );
  PLANETS.forEach((p, i) => {
    const xyz = heliocentric(p.id, date);
    const a = Math.atan2(xyz[2], xyz[0]),
      r = 90 + 43 * i;
    const x = 540 + r * Math.cos(a),
      y = h * 0.509 + r * Math.sin(a);
    const radius = [6, 10, 11, 8, 21, 18, 14, 13, 5][i];
    c.save();
    c.translate(x, y);
    if (i === 5) {
      c.beginPath();
      c.ellipse(0, 0, 30, 9, -0.38, 0, TAU);
      c.lineWidth = 4;
      c.strokeStyle = '#dfc18d9c';
      c.stroke();
    }
    c.rotate(a);
    const disc = c.createRadialGradient(-radius * 0.5, 0, 1, 0, 0, radius * 1.18);
    disc.addColorStop(0, '#fff5d8');
    disc.addColorStop(0.35, p.color);
    disc.addColorStop(1, '#131f32');
    c.fillStyle = disc;
    c.shadowColor = p.color;
    c.shadowBlur = radius * 0.6;
    c.beginPath();
    c.arc(0, 0, radius, 0, TAU);
    c.fill();
    c.restore();
    const lx = 120 + i * 105;
    text('●', h * 0.883, 18, p.color, lx);
    text(p.name, h * 0.906, 21, '#c5c9d1', lx);
  });
  const phase = lunarPhase(ms);
  text('那一刻，宇宙如此排列。', h * 0.854, 31, ink);
  text(
    phase.name + '  ·  亮面 ' + (phase.light * 100).toFixed(1) + '%     /     helios.movtrue.com',
    h * 0.958,
    22,
    gold
  );
  c.restore();
}

function download(blob: Blob, name: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}

export function initBirth() {
  let bg: HTMLCanvasElement | undefined;
  let recording = false;
  let frame = 0;
  let stopMovie: (() => void) | undefined;
  addPage(
    'birth',
    '出生星图',
    `<div class="birth-layout">
    <div><h2>选择时刻，查看当日行星位置</h2>
    <form id="birthForm">
      <label>出生时刻 · 设备本地时间<input id="birthDate" required type="datetime-local" step="1" min="${local(TIME_MIN)}" max="${local(TIME_MAX)}"></label>
      <label>署名（选填）<input id="birthName" maxlength="14" placeholder="你的名字"></label>
      <div class="choices"><button type="button" id="poster" aria-pressed="true">纪念海报</button><button type="button" id="wall" aria-pressed="false">手机壁纸</button></div>
      <div class="choices"><button class="gold" type="submit">保存 PNG</button><button id="movie" type="button">导出动画</button></div>
    </form>
    <p id="birthStatus" role="status"></p>
    <p>星图使用此刻的日心黄经方向，轨道等距排列，天体大小为示意。动画从此前 90 天逐渐推至出生时刻。信息仅在本机绘制。</p></div>
    <canvas id="birthCanvas" aria-label="出生星图预览"></canvas></div>`,
    () => {
      if (!input.value) input.value = local(state.simTime);
      markBodies(['sun', ...PLANETS.map((p) => p.id)], 'rays');
      preview();
    }
  );
  const input = $<HTMLInputElement>('birthDate'),
    name = $<HTMLInputElement>('birthName');
  const form = $<HTMLFormElement>('birthForm');
  const display = $<HTMLCanvasElement>('birthCanvas');
  const movie = $<HTMLButtonElement>('movie');
  const status = $('birthStatus');
  let wall = false;
  const dimensions = () => (wall ? [1440, 2560] : [1800, 2400]);
  const mime =
    typeof MediaRecorder === 'undefined'
      ? ''
      : ['video/webm;codecs=vp9', 'video/webm', 'video/mp4'].find((t) => MediaRecorder.isTypeSupported(t));
  movie.hidden = !mime || !display.captureStream;
  function preview() {
    const ms = localTime(input.value);
    input.setCustomValidity(ms === null ? '请输入 1800–2050 年间有效的本地时刻' : '');
    if (ms === null) {
      display.hidden = true;
      return;
    }
    if (exploring('birth')) previewTime(ms);
    display.hidden = false;
    const [w, h] = dimensions();
    status.textContent = `${w} × ${h} PNG`;
    display.width = w / 2;
    display.height = h / 2;
    if (!bg || bg.width !== display.width) bg = plate(display.width, display.height);
    paint(display, bg, ms, name.value.trim());
  }
  for (const id of ['wall', 'poster'])
    $(id).onclick = () => {
      wall = id === 'wall';
      $('wall').setAttribute('aria-pressed', String(wall));
      $('poster').setAttribute('aria-pressed', String(!wall));
      preview();
    };
  form.oninput = preview;
  form.onsubmit = (e) => {
    e.preventDefault();
    const ms = localTime(input.value);
    if (ms === null || recording) return;
    const [w, h] = dimensions();
    const image = document.createElement('canvas');
    image.width = w;
    image.height = h;
    paint(image, plate(w, h), ms, name.value.trim());
    image.toBlob((blob) => {
      if (blob) download(blob, 'HELIOS-' + local(ms).slice(0, 10) + (wall ? '-wall' : '-poster') + '.png');
      else status.textContent = '图片生成失败，请重试';
      image.width = image.height = 0;
    });
  };
  movie.onclick = () => {
    const ms = localTime(input.value);
    if (ms === null || recording || !mime || !form.reportValidity()) return;
    const parts: BlobPart[] = [];
    const stream = display.captureStream(24);
    let canceled = false;
    const finish = () => {
      stream.getTracks().forEach((t) => t.stop());
      recording = false;
      stopMovie = undefined;
      cancelAnimationFrame(frame);
      form.querySelectorAll('button,input').forEach((el: any) => (el.disabled = false));
      preview();
    };
    try {
      const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 5000000 });
      rec.ondataavailable = (e) => {
        if (e.data.size) parts.push(e.data);
      };
      rec.onstop = () => {
        finish();
        if (canceled) return;
        if (!parts.length) {
          status.textContent = '设备不支持录制，请保存 PNG';
          return;
        }
        download(
          new Blob(parts, { type: mime }),
          'HELIOS-' + local(ms).slice(0, 10) + (mime.includes('mp4') ? '.mp4' : '.webm')
        );
        status.textContent = '动画已生成';
      };
      rec.onerror = () => {
        canceled = true;
        finish();
        status.textContent = '录制失败，请保存 PNG';
      };
      stopMovie = () => {
        canceled = true;
        if (rec.state !== 'inactive') rec.stop();
      };
      recording = true;
      form.querySelectorAll('button,input').forEach((el: any) => (el.disabled = true));
      const start = performance.now();
      const draw = (now: number) => {
        if (!$('birth').offsetWidth) {
          stopMovie?.();
          return;
        }
        const t = clamp((now - start) / 6800, 0, 1);
        const at = Math.max(TIME_MIN, ms - 90 * 86400000 * (1 - t) ** 2);
        previewTime(at);
        paint(display, bg!, at, name.value.trim());
        status.textContent = '生成动画中 · ' + Math.min(100, Math.round((now - start) / 80)) + '%';
        if (now - start >= 8000) rec.stop();
        else frame = requestAnimationFrame(draw);
      };
      paint(display, bg!, Math.max(TIME_MIN, ms - 90 * 86400000), name.value.trim());
      rec.start();
      frame = requestAnimationFrame(draw);
    } catch {
      finish();
      status.textContent = '当前浏览器无法导出动画，请保存 PNG';
    }
  };
  $('birth').addEventListener('leave', () => stopMovie?.());
}
