import { dom, labelItems, markedBodies, orbitSunUniforms, rt, state, tmpV1, tmpV2, tmpV3 } from '../core/state';
import { HALLEY_ACCENT } from '../data/extended';
import { getTanHalfFov, isCompactLayout } from '../camera/camera';
import { placeLabel, type Box, type Leader } from './labelLayout';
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

  // 内圈的可选位置较少，先为靠近太阳的行星留出短引线。
  const planetPriority: Record<string, number> = {
    halley: 91, pluto: 90, neptune: 89, uranus: 88, saturn: 87, jupiter: 86,
    mars: 101, earth: 102, venus: 103, mercury: 104,
  };
  const basePriority =
    body.type === 'star' ? 100 : body.type === 'planet' ? planetPriority[body.id] || 80 : 40;
  const item = { el, body, basePriority, line, dot, w: 0, h: 0 };
  labelItems.push(item);

  // 实测标签尺寸，字体加载或切换屏幕宽度后重新测量。
  const measure = (): void => {
    item.w = el.offsetWidth;
    item.h = el.offsetHeight;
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

  const placed: Box[] = [];
  const leaders: Leader[] = [];
  const viewport = { l: 5, r: w - 5, t: 5, b: h - 5 };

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
    const gap = Math.min(rPx, h * 0.46) + (body.type === 'star' ? 16 : narrow ? 8 : 12);
    const chosen = item.w && item.h && placeLabel(x, y, rPx, gap, item.w, item.h, viewport, placed, leaders, item.slot);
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
    item.slot = chosen.slot;
    const { box, line } = chosen;
    const cx = (box.l + box.r) / 2, cy = (box.t + box.b) / 2;
    el.classList.toggle('label-below', cy > y);
    el.style.transform = `translate3d(${cx.toFixed(1)}px, ${cy.toFixed(1)}px, 0) translate(-50%, -50%)`;
    leaders.push(line);
    item.line.setAttribute('x1', line.x1.toFixed(1));
    item.line.setAttribute('y1', line.y1.toFixed(1));
    item.line.setAttribute('x2', line.x2.toFixed(1));
    item.line.setAttribute('y2', line.y2.toFixed(1));
    item.line.classList.add('is-on');
  }
}
