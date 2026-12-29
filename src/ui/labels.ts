import { dom, labelItems, markedBodies, orbitSunUniforms, rt, state, tmpV1, tmpV2, tmpV3 } from '../core/state';
import { HALLEY_ACCENT } from '../data/extended';
import { getTanHalfFov, isCompactLayout } from '../camera/camera';
import type { Body } from '../types';

let leaderSvg: SVGSVGElement | null = null;

/** 引线层：放在标签按钮之下，坐标与标签同一套视口像素 */
function leaderLayer(): SVGSVGElement {
  if (leaderSvg) return leaderSvg;
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('class', 'label-leaders');
  svg.setAttribute('aria-hidden', 'true');
  dom.labels.insertBefore(svg, dom.labels.firstChild);
  leaderSvg = svg;
  return svg;
}

export function createLabel(body: Body): void {
  const el = document.createElement('button') as HTMLButtonElement & { _shown?: boolean };
  el.type = 'button';
  el.className =
    'label ' + (body.type === 'moon' ? 'label-moon' : body.type === 'star' ? 'label-sun' : 'label-planet');
  el.dataset.id = body.id;
  const accent = body.id === 'halley' ? HALLEY_ACCENT : body.type === 'star' ? '#efc27c' : body.data.color;
  el.style.setProperty('--accent', accent);
  const en = body.type === 'moon' ? '' : `<span class="label-en">${(body.data as { en: string }).en}</span>`;
  el.innerHTML = `${en}<span class="label-cn"><i></i>${body.labelText}</span>`;
  el.setAttribute(
    'aria-label',
    body.type === 'moon' ? `查看卫星 ${body.data.name}` : `查看 ${body.labelText}`
  );
  // 点击由 events.ts 在 #labels 上做事件委托，避免模块互相依赖
  dom.labels.appendChild(el);

  const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
  line.setAttribute(
    'class',
    'label-leader' + (body.type === 'moon' ? ' is-moon' : body.type === 'star' ? ' is-sun' : '')
  );
  leaderLayer().appendChild(line);

  // 真实距离下行星的真实投影可能不到 1px：在它的准确位置点一个同色星点（不放大行星本体）
  let dot: SVGGElement | undefined;
  if (body.type === 'planet') {
    const SVG_NS = 'http://www.w3.org/2000/svg';
    const g = document.createElementNS(SVG_NS, 'g');
    g.setAttribute('class', 'label-dot');
    g.style.color = accent;
    if (body.id === 'halley') line.style.stroke = accent;
    const halo = document.createElementNS(SVG_NS, 'circle');
    halo.setAttribute('class', 'label-dot-halo');
    halo.setAttribute('r', '3.2');
    const core = document.createElementNS(SVG_NS, 'circle');
    core.setAttribute('class', 'label-dot-core');
    core.setAttribute('r', body.id === 'halley' ? '1.8' : '1.25');
    g.append(halo, core);
    leaderLayer().appendChild(g);
    dot = g;
  }

  const planetPriority: Record<string, number> = {
    halley: 91, pluto: 90, neptune: 89, uranus: 88, saturn: 87, jupiter: 86,
    mars: 84, earth: 83, venus: 82, mercury: 81,
  };
  const basePriority =
    body.type === 'star' ? 100 : body.type === 'planet' ? planetPriority[body.id] || 80 : 40;
  const item = { el, body, basePriority, line, dot, w: 0, h: 0 };
  labelItems.push(item);

  // 实测标签尺寸（字体加载后可能变化，再量一次）。label-side 时小尾巴隐藏，补回 10px 得到完整高度
  const measure = (): void => {
    const sideNow = el.classList.contains('label-side');
    item.w = el.offsetWidth;
    item.h = el.offsetHeight + (sideNow ? 10 : 0);
  };
  window.requestAnimationFrame(measure);
  new ResizeObserver(measure).observe(el);
  if (document.fonts?.ready) document.fonts.ready.then(measure).catch(() => {});
}

export function initHiddenLabels(): void {
  labelItems.forEach(({ el, line, dot }) => {
    el.style.opacity = '0';
    el.style.pointerEvents = 'none';
    el.tabIndex = -1;
    el._shown = false;
    line.classList.remove('is-on');
    dot?.classList.remove('is-on');
  });
}

/** 真实距离下投影小于 1.25px 的行星：在准确位置画同色星点。星点只是定位标记，行星本体仍按真实半径绘制 */
const SUBPIXEL_PX = 1.25;
function updateSubPixelDots(w: number, h: number, tan: number): void {
  const camera = rt.camera;
  const sun = rt.sunBody;
  const camPos = camera.position;
  // 太阳的方向与角半径（用于遮挡判断：行星转到太阳背后时星点也不显示）
  let sunDist = 0;
  let sunCos = -2;
  if (sun) {
    tmpV1.copy(sun.worldPos).sub(camPos);
    sunDist = tmpV1.length();
    if (sunDist > 1e-3) {
      const sunAng = Math.asin(Math.min(1, sun.visualRadius / sunDist));
      sunCos = Math.cos(sunAng * 1.03);
    }
  }

  for (const item of labelItems) {
    const dot = item.dot;
    if (!dot) continue;
    const body = item.body;
    let show = orbitSunUniforms.uOverview.value > 0.45 && (body.kind === 'planet' || body.id === 'halley');
    if (show) {
      tmpV3.copy(body.worldPos).sub(camPos);
      const dist = tmpV3.length();
      if (dist < 0.01) {
        show = false;
      } else {
        const rPx = (body.visualRadius / (dist * tan)) * (h / 2);
        if (rPx >= SUBPIXEL_PX) show = false;
      }
      if (show && sunDist > 0 && dist > sunDist) {
        // 视线与太阳方向的夹角小于太阳角半径 → 被太阳挡住
        const cosA = tmpV3.dot(tmpV1) / (dist * sunDist);
        if (cosA > sunCos) show = false;
      }
      if (show) {
        tmpV2.copy(body.worldPos).project(camera);
        if (tmpV2.z < -1 || tmpV2.z > 1 || Math.abs(tmpV2.x) > 1.05 || Math.abs(tmpV2.y) > 1.05) {
          show = false;
        } else {
          const x = (tmpV2.x * 0.5 + 0.5) * w;
          const y = (-tmpV2.y * 0.5 + 0.5) * h;
          dot.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)})`);
        }
      }
    }
    dot.classList.toggle('is-on', show);
  }
}

function setLabelShown(el: HTMLButtonElement & { _shown?: boolean }, show: boolean): void {
  if (el._shown === show) return;
  el.tabIndex = show ? 0 : -1;
  el._shown = show;
  el.style.opacity = show ? '1' : '0';
  el.style.pointerEvents = show ? 'auto' : 'none';
}

export function updateLabelActive(id: string | null): void {
  labelItems.forEach(({ el, body }) => {
    el.classList.toggle('is-active', body.id === id);
  });
}

export function updateLabels(): void {
  if (!state.ready) return;
  const w = window.innerWidth;
  const h = window.innerHeight;
  const camera = rt.camera;
  const focus = state.focus;
  const focusId = focus ? focus.id : null;
  const hoveredId = state.hovered ? state.hovered.id : null;
  const tan = getTanHalfFov() / camera.zoom;
  const narrow = w < 821;

  updateSubPixelDots(w, h, tan);

  const ordered = labelItems
    .map((item) => ({
      item,
      priority:
        markedBodies.has(item.body.id) ? 230 : item.body.id === focusId
          ? 220
          : item.body.id === hoveredId
            ? item.basePriority + 40
            : item.basePriority,
    }))
    .sort((a, b) => b.priority - a.priority);

  const placed: { l: number; r: number; t: number; b: number }[] = [];

  // 预留界面文字区域，避免轨道放平时标签压到首页介绍。
  const explorer = dom.explorer;
  if (isCompactLayout() || !dom.timePanel.hidden || (explorer && !explorer.hidden)) {
    const addUiRect = (el: Element | null, pad = 3): void => {
      if (!el) return;
      const r = el.getBoundingClientRect();
      if (r.width < 1 || r.height < 1) return;
      placed.push({ l: r.left - pad, r: r.right + pad, t: r.top - pad, b: r.bottom + pad });
    };
    addUiRect(document.querySelector('.topbar'));
    addUiRect(dom.dock);
    if (explorer && !explorer.hidden) {
      addUiRect(explorer);
      if (focus) addUiRect(dom.backBtn);
    } else if (!dom.timePanel.hidden) {
      addUiRect(dom.timePanel);
      if (focus) addUiRect(dom.backBtn);
    } else if (focus) {
      addUiRect(dom.detail);
      addUiRect(dom.backBtn);
    } else {
      addUiRect(dom.hero);
    }
  } else if (!focus) {
    const hero = dom.hero.getBoundingClientRect();
    const text = dom.hero.querySelector('.hero-desc').getBoundingClientRect();
    placed.push({ l: hero.left, r: text.right + 8, t: hero.top, b: hero.bottom });
  }

  // 给大天体（太阳、聚焦的行星）预留屏幕区域，标签不会压在星体上
  const addExclusion = (body: Body | null | undefined, factor = 0.9, margin = 6): void => {
    if (!body) return;
    const dist = camera.position.distanceTo(body.worldPos);
    if (dist < 0.01) return;
    const ndc = body.worldPos.clone().project(camera);
    if (ndc.z < -1 || ndc.z > 1 || Math.abs(ndc.x) > 1.35 || Math.abs(ndc.y) > 1.35) return;
    const cx = (ndc.x * 0.5 + 0.5) * w;
    const cy = (-ndc.y * 0.5 + 0.5) * h;
    const rr = Math.min((body.visualRadius / (dist * tan)) * (h / 2) * factor, h * 0.46);
    placed.push({ l: cx - rr - margin, r: cx + rr + margin, t: cy - rr - margin, b: cy + rr + margin });
  };

  addExclusion(rt.sunBody, 0.93, 6);
  if (!focus) {
    for (const { body } of labelItems) {
      if (body.kind === 'planet' || body.id === 'halley' || markedBodies.has(body.id)) {
        addExclusion(body, 1, markedBodies.has(body.id) ? 6 : 2);
      }
    }
  }
  if (focus && focus.type === 'planet') addExclusion(focus, 0.93, 8);
  if (focus && focus.type === 'moon') {
    addExclusion(focus.parent, 0.93, 8);
    addExclusion(focus, 1.5, 8);
  }
  // 退出飞行途中：给离开的天体（及其母星）同样预留区域，卫星标签不会压在它们上面
  if (!focus && state.departing) {
    if (state.departing.type === 'moon') {
      addExclusion(state.departing.parent, 0.93, 8);
      addExclusion(state.departing, 1.5, 8);
    } else if (state.departing.type === 'planet') {
      addExclusion(state.departing, 0.93, 8);
    }
  }

  for (const { item } of ordered) {
    const body = item.body;
    const el = item.el;
    let show = true;

    if (markedBodies.has(body.id) && !focus) {
      show = true;
    } else if ((body.kind === 'natural' && body.id !== 'halley') || body.kind === 'craft') {
      show = false;
    } else if (body.type !== 'moon' && orbitSunUniforms.uOverview.value > 0.65) {
      // 进出全景时名称跟着天体移动，接近后再由 CSS 淡出。
      show = true;
    } else if (!focus && body.type !== 'moon') {
      show = false;
    } else if (!focus && body.type === 'moon') {
      // 全景模式不显示卫星（与 3D 中的卫星对象一致）；退出飞行途中离开天体的卫星暂时保留
      const departingPid = state.departing
        ? state.departing.type === 'moon'
          ? state.departing.parentId
          : state.departing.type === 'planet'
            ? state.departing.id
            : null
        : null;
      show = departingPid !== null && body.parentId === departingPid && state.departing?.id !== body.id;
    } else if (focus) {
      const activePid = focus.type === 'planet' ? focus.id : focus.type === 'moon' ? focus.parentId : null;
      if (body.type === 'star') {
        show = false;
      } else if (body.type === 'planet') {
        show = activePid === body.id && focus.id !== body.id;
      } else {
        show = activePid !== null && body.parentId === activePid && focus.id !== body.id;
      }
    }
    if (!show) {
      setLabelShown(el, false);
      item.line.classList.remove('is-on');
      continue;
    }

    const dist = camera.position.distanceTo(body.worldPos);
    if (dist < 0.01) {
      setLabelShown(el, false);
      item.line.classList.remove('is-on');
      continue;
    }
    const ndc = body.worldPos.clone().project(camera);
    if (
      ndc.z < -1 || ndc.z > 1 ||
      ndc.x < -1.18 || ndc.x > 1.18 ||
      ndc.y < -1.18 || ndc.y > 1.18
    ) {
      setLabelShown(el, false);
      item.line.classList.remove('is-on');
      continue;
    }

    const x = (ndc.x * 0.5 + 0.5) * w;
    const y = (-ndc.y * 0.5 + 0.5) * h;
    const rPx = (body.visualRadius / (dist * tan)) * (h / 2);
    const halo = body.type === 'star'
      ? Math.min(rPx + 16, h * 0.46)
      : Math.max(Math.min(rPx * 0.82, h * 0.34), 4);

    let lw: number;
    let lh: number;
    if (body.type === 'moon') {
      lw = 14 + body.labelText.length * 10.5;
      lh = 22;
    } else if (body.type === 'star') {
      lw = narrow ? 58 : 66;
      lh = narrow ? 24 : 40;
    } else {
      const en = (body.data as { en: string }).en;
      lw = narrow ? 26 + body.labelText.length * 13 : Math.max(64, en.length * 7.2 + 12);
      lh = narrow ? 24 : 42;
    }

    if (markedBodies.has(body.id) || body.id === 'halley') {
      lw = Math.max(lw, item.w);
      lh = Math.max(lh, item.h - 8);
    }
    const pad = 3;
    const boxFor = (ax: number, ay: number, below: boolean) =>
      below
        ? { l: ax - lw / 2 - pad, r: ax + lw / 2 + pad, t: ay, b: ay + lh + 5 }
        : { l: ax - lw / 2 - pad, r: ax + lw / 2 + pad, t: ay - lh - 6, b: ay + 3 };
    const testBox = (box: { l: number; r: number; t: number; b: number }): boolean => {
      if (box.l < 5 || box.r > w - 5 || box.b < 5 || box.b > h - 5) return false;
      for (const q of placed) {
        if (box.l < q.r && box.r > q.l && box.t < q.b && box.b > q.t) return false;
      }
      return true;
    };

    // 依次尝试：上方 → 下方 → 左右两侧 → 更高处
    const side = lw / 2 + halo + 9;
    const candidates = [
      { ax: x, ay: y - halo, below: false },
      { ax: x, ay: y + halo + 8, below: true },
      { ax: x - side, ay: y - halo * 0.35, below: false },
      { ax: x + side, ay: y - halo * 0.35, below: false },
      { ax: x - side, ay: y + halo + 10, below: true },
      { ax: x + side, ay: y + halo + 10, below: true },
      { ax: x - side * 1.18, ay: y - halo - 4, below: false },
      { ax: x + side * 1.18, ay: y - halo - 4, below: false },
      { ax: x, ay: y - halo - 34, below: false },
      { ax: x, ay: y - halo - 66, below: false },
    ];

    if (!focus || (explorer && !explorer.hidden)) {
      // 内行星密集时，向轨道带上下两侧腾出标注位置。
      for (const dy of [30, 62, 94]) {
        for (const dx of [0, -side, side]) {
          candidates.push({ ax: x + dx, ay: y + halo + dy, below: true });
          candidates.push({ ax: x + dx, ay: y - halo - dy, below: false });
        }
      }
    }

    let chosen: { ax: number; ay: number; below: boolean; box: { l: number; r: number; t: number; b: number } } | null = null;
    for (const cand of candidates) {
      const box = boxFor(cand.ax, cand.ay, cand.below);
      if (testBox(box)) {
        chosen = { ...cand, box };
        break;
      }
    }

    if (!chosen) {
      setLabelShown(el, false);
      item.line.classList.remove('is-on');
      continue;
    }

    placed.push(chosen.box);
    if (focus && body.type === 'planet' && rPx > 18) {
      // 后续标签不要压在这颗巨行星的圆面上
      const rr = Math.min(rPx * 0.85, h * 0.4);
      placed.push({ l: x - rr - 3, r: x + rr + 3, t: y - rr - 3, b: y + rr + 3 });
    }
    setLabelShown(el, true);
    el.classList.toggle('label-below', chosen.below);
    const sidePlaced = Math.abs(chosen.ax - x) > 1;
    el.classList.toggle('label-side', sidePlaced);

    // 用实测尺寸得到标签的真实矩形：之前按估算宽高算，引线终点会离文字差 6–12px，看着像和名字脱节
    const lwReal = item.w || lw;
    const lhReal = Math.max(10, (item.h || lh) - (sidePlaced ? 10 : 0));
    const rect = chosen.below
      ? { l: chosen.ax - lwReal / 2, r: chosen.ax + lwReal / 2, t: chosen.ay, b: chosen.ay + lhReal }
      : { l: chosen.ax - lwReal / 2, r: chosen.ax + lwReal / 2, t: chosen.ay - 4 - lhReal, b: chosen.ay - 4 };

    // 标签被推离天体时，从天体边缘画一条细引线，终点正好落在标签边缘，明确对应关系
    const nx = Math.max(rect.l, Math.min(x, rect.r));
    const ny = Math.max(rect.t, Math.min(y, rect.b));
    const ddx = nx - x;
    const ddy = ny - y;
    const dlen = Math.hypot(ddx, ddy) || 1;
    const gap = dlen - rPx;
    if (sidePlaced || gap > 16) {
      const start = Math.min(Math.max(rPx, 0), dlen);
      item.line.setAttribute('x1', (x + (ddx / dlen) * start).toFixed(1));
      item.line.setAttribute('y1', (y + (ddy / dlen) * start).toFixed(1));
      item.line.setAttribute('x2', nx.toFixed(1));
      item.line.setAttribute('y2', ny.toFixed(1));
      item.line.classList.add('is-on');
    } else {
      item.line.classList.remove('is-on');
    }
    if (chosen.below) {
      el.style.transform = `translate3d(${chosen.ax.toFixed(1)}px, ${chosen.box.t.toFixed(1)}px, 0) translate(-50%, 0)`;
    } else {
      el.style.transform = `translate3d(${chosen.ax.toFixed(1)}px, ${chosen.ay.toFixed(1)}px, 0) translate(-50%, calc(-100% - 4px))`;
    }
  }
}
