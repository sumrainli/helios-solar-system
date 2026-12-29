import { Vector3 } from 'three';
import { allBodies, markedBodies, rt, state } from '../core/state';

type Guide = 'markers' | 'light' | 'route' | 'rays' | 'atlas';
let mode: Guide = 'markers';
const projection = new Vector3();
const svg = <K extends keyof SVGElementTagNameMap>(tag: K) =>
  document.createElementNS('http://www.w3.org/2000/svg', tag);
const path = svg('path');
const pulse = svg('circle');
pulse.setAttribute('r', '3');
const points = new Map<string, SVGCircleElement>();

export function markBodies(ids: string[], style: Guide = 'markers') {
  mode = style;
  markedBodies.clear();
  points.clear();
  const layer = document.getElementById('sceneGuide')!;
  layer.replaceChildren();
  layer.dataset.mode = mode;
  path.removeAttribute('d');
  if (mode !== 'markers' && mode !== 'atlas') layer.append(path);
  if (mode === 'light') layer.append(pulse);
  for (const id of ids) {
    if (markedBodies.has(id)) continue;
    markedBodies.add(id);
    // 图鉴保留标签与点选，不给不规则天体绘制圆形轮廓。
    if (mode === 'atlas') continue;
    const ring = svg('circle');
    ring.dataset.id = id;
    points.set(id, ring);
    layer.append(ring);
  }
  document.querySelectorAll<HTMLElement>('.label[data-id], .rail-item[data-id]').forEach((el) => {
    const id = el.dataset.id!;
    const selected = markedBodies.has(id);
    el.classList.toggle('is-marked', selected);
    const caption = el.querySelector<HTMLElement>('.label-en');
    if (!caption) return;
    caption.dataset.original ??= caption.textContent ?? '';
    const body = allBodies.get(id)!;
    caption.textContent = !selected
      ? caption.dataset.original
      : mode === 'light'
        ? id === ids[0]
          ? '起点'
          : '终点'
        : mode === 'route'
          ? String(ids.indexOf(id) + 1).padStart(2, '0')
          : mode === 'markers'
            ? 'Ø ' + (body.data.radiusKm * 2).toLocaleString('zh-CN') + ' km'
            : caption.dataset.original;
  });
}

// 与标签共用当帧的相机矩阵。天体越过相机近平面时，断开相应线段。
export function renderGuide(now: number) {
  if (!points.size) return;
  const camera = rt.camera;
  let d = '',
    previous = '',
    origin = '';
  let x0 = 0,
    y0 = 0;
  const phase = state.reducedMotion ? 0.5 : (now % 2600) / 2600;
  let emitting = false;
  let i = 0;
  for (const [id, ring] of points) {
    const body = allBodies.get(id)!;
    const ndc = projection.copy(body.worldPos).project(camera);
    const valid = ndc.z >= -1 && ndc.z <= 1;
    ring.style.display = valid ? '' : 'none';
    const x = ((ndc.x + 1) * innerWidth) / 2;
    const y = ((1 - ndc.y) * innerHeight) / 2;
    const p = valid ? x.toFixed(1) + ' ' + y.toFixed(1) : '';
    if (valid) {
      const r =
        (body.visualRadius * camera.projectionMatrix.elements[5] * innerHeight) /
        (2 * Math.max(0.01, body.worldPos.distanceTo(camera.position)));
      ring.setAttribute('transform', 'translate(' + p + ')');
      ring.setAttribute('r', Math.max(8, r + 5).toFixed(1));
    }
    if (i === 0) {
      origin = p;
      x0 = x;
      y0 = y;
    } else if (mode !== 'markers' && mode !== 'atlas') {
      const a = mode === 'rays' ? origin : previous;
      if (a && p) {
        d += 'M' + a + 'L' + p;
        if (mode === 'light') {
          emitting = true;
          pulse.setAttribute('cx', String(x0 + (x - x0) * phase));
          pulse.setAttribute('cy', String(y0 + (y - y0) * phase));
        }
      }
    }
    previous = p;
    i++;
  }
  if (mode === 'light') pulse.style.display = emitting ? '' : 'none';
  if (path.isConnected) path.setAttribute('d', d);
}
