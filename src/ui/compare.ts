import * as THREE from 'three';
import { allBodies, rt, state } from '../core/state';
import { $ } from '../core/utils';
import { metrics } from '../core/physics';
import { prepareSystemTextures } from '../scene/textures';
import { markBodies } from './guide';
import { addPage, onScenePick } from './explorer';
import type { Body } from '../types';

export function catalogue() {
  return [...allBodies.values()].filter((b) => ['planet', 'moon', 'sun', 'natural'].includes(b.kind));
}
export function options(selected: string) {
  return catalogue()
    .map((b) => `<option value="${b.id}" ${selected === b.id ? 'selected' : ''}>${b.data.name}</option>`)
    .join('');
}

let ids = ['earth', 'mars', 'moon'];
let relative = false;
let renderer: THREE.WebGLRenderer | undefined;
const scene = new THREE.Scene();
const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.01, 20);
camera.position.z = 6;
const sun = new THREE.DirectionalLight(0xfff3dd, 2.8);
sun.position.set(-3, 3, 4);
scene.add(sun, new THREE.AmbientLight(0xd3deff, 0.55));
const figures = new Map<string, THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>>();
const labels = ['直径', '质量', '体积', '表面重力', '自转线速', '公转速度', '自转周期', '公转周期'];
const units = ['km', 'kg', 'km³', 'm/s²', 'km/s', 'km/s', '天', '天'];

function fmt(n: number) {
  if (!Number.isFinite(n)) return '—';
  return n !== 0 && (n >= 1e7 || n < 0.001)
    ? n.toExponential(2)
    : n.toLocaleString('zh-CN', { maximumSignificantDigits: 6 });
}

function update() {
  $('compareHint').textContent = '点选星体或底部索引，加入或移出对比。';
  markBodies(ids);
  const bodies = ids.map((id) => allBodies.get(id)!);
  $('compareLegend').replaceChildren(
    ...bodies.map((b) => {
      const item = document.createElement('span');
      item.textContent = b.labelText;
      item.style.color = b.data.color;
      return item;
    })
  );
  const earth = metrics(allBodies.get('earth')!);
  const values = bodies.map(metrics);
  $('compareTable').innerHTML =
    `<thead><tr><th>参数</th>${bodies.map((b) => `<th>${b.labelText}</th>`).join('')}</tr></thead>
    <tbody>${labels.map((name, i) => `<tr><th>${name} <small>${relative ? '× 地球' : units[i]}</small></th>${values.map((v) => `<td>${fmt(v[i] / (relative ? earth[i] : 1))}</td>`).join('')}</tr>`).join('')}</tbody>`;
  $('chosen').innerHTML = bodies
    .map(
      (b) =>
        `<button data-remove="${b.id}" ${ids.length === 2 ? 'disabled' : ''}>${b.labelText}${ids.length > 2 ? ' ×' : ''}</button>`
    )
    .join('');
  $('comparePick').innerHTML = catalogue()
    .filter((b) => !ids.includes(b.id))
    .map((b) => `<option value="${b.id}">${b.data.name}</option>`)
    .join('');
  $<HTMLButtonElement>('compareAdd').disabled = ids.length >= 6;
  $('relative').setAttribute('aria-pressed', String(relative));
  for (const [id, fig] of figures)
    if (!ids.includes(id)) {
      scene.remove(fig);
      fig.material.dispose();
      figures.delete(id);
    }
  for (const b of bodies) {
    if (figures.has(b.id)) continue;
    if (b.type === 'moon') prepareSystemTextures(b, true);
    const mat = new THREE.MeshStandardMaterial({
      color: b.kind === 'natural' ? 0xffffff : b.data.color,
      roughness: 0.95,
      vertexColors: b.kind === 'natural',
    });
    if (b.type === 'star') mat.emissive.set(b.data.color).multiplyScalar(0.9);
    const obj = new THREE.Mesh(b.mesh.geometry, mat);
    obj.scale.setScalar(0.00001);
    scene.add(obj);
    figures.set(b.id, obj);
  }
}

let width = 0,
  height = 0;
export function renderComparison(dt: number) {
  const host = $('compareStage');
  if (!host?.offsetWidth) return;
  if (!renderer) {
    renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
    renderer.setPixelRatio(Math.min(2, devicePixelRatio));
    host.append(renderer.domElement);
    width = 0;
  }
  if (width !== host.clientWidth || height !== host.clientHeight) {
    height = host.clientHeight;
    width = host.clientWidth;
    renderer.setSize(width, host.clientHeight);
    camera.left = -width / host.clientHeight;
    camera.right = -camera.left;
    camera.updateProjectionMatrix();
  }
  const max = Math.max(...ids.map((id) => allBodies.get(id)!.data.radiusKm));
  const k = state.reducedMotion ? 1 : 1 - Math.exp(-dt * 7);
  const zoom = $<HTMLInputElement>('compareZoom').valueAsNumber;
  camera.zoom += (zoom - camera.zoom) * k;
  camera.updateProjectionMatrix();
  ids.forEach((id, i) => {
    const body = allBodies.get(id)!;
    const fig = figures.get(id)!;
    const map = rt.textures[id] ?? null;
    if (map && fig.material.map !== map) {
      fig.material.map = map;
      fig.material.color.set(0xffffff);
      fig.material.needsUpdate = true;
    }
    const radius = (body.data.radiusKm / max) * Math.min(0.84, (camera.right / ids.length) * 0.92);
    const factor = id === 'sun' ? 89.6 : 1;
    fig.scale.setScalar(THREE.MathUtils.lerp(fig.scale.x, radius / factor, k));
    fig.position.x += (camera.right * ((2 * i + 1) / ids.length - 1) - fig.position.x) * k;
    if (!state.reducedMotion) fig.rotation.y += dt * 0.12;
  });
  renderer.render(scene, camera);
}

export function initCompare() {
  addPage(
    'compare',
    '天体对比',
    `
    <p id="compareHint" class="scene-hint" role="status">点选星体或底部索引，加入或移出对比。</p>
    <div class="lab-row"><select id="comparePick" aria-label="添加对比天体"></select><button id="compareAdd" class="gold">添加</button><button id="relative">地球基准</button></div>
    <div id="chosen"></div>
    <div id="compareStage"></div><div id="compareLegend"></div>
    <div class="lab-row"><span class="dim">按实际直径等比排列</span><input id="compareZoom" type="range" min="0.65" max="1.5" step=".01" value="1" aria-label="对比画面缩放"><button id="orderSize">按大小排序</button></div>
    <div class="table-wrap"><table id="compareTable"></table></div>
    <p>可同时对比 2–6 个天体。体积、表面重力及赤道线速按球体近似，不计离心力。卫星按同步自转估算，公转相对母星。尺寸相差悬殊时，小天体可能小于一个像素。</p>`,
    () => {
      const focus = state.focus;
      if (focus && focus.kind !== 'craft' && !ids.includes(focus.id) && ids.length < 6) ids.push(focus.id);
      onScenePick((body) => {
        if (body.kind === 'craft') return;
        if (ids.includes(body.id)) {
          if (ids.length === 2) {
            $('compareHint').textContent = '至少保留两个天体，请先加入其他天体。';
            return;
          }
          ids = ids.filter((id) => body.id !== id);
        } else {
          if (ids.length === 6) {
            $('compareHint').textContent = '已选满六个天体，请先移出一个。';
            return;
          }
          ids.push(body.id);
        }
        update();
      });
      update();
    }
  );
  $('compareAdd').onclick = () => {
    if (ids.length < 6) ids.push($<HTMLSelectElement>('comparePick').value);
    update();
  };
  $('chosen').onclick = (e) => {
    const id = (e.target as HTMLElement).dataset.remove;
    if (ids.length > 2 && id) {
      ids = ids.filter((x) => x !== id);
      update();
    }
  };
  $('orderSize').onclick = () => {
    ids.sort((a, b) => allBodies.get(b)!.data.radiusKm - allBodies.get(a)!.data.radiusKm);
    update();
  };
  $('relative').onclick = () => {
    relative = !relative;
    update();
  };
  $('compare').addEventListener('leave', () => {
    if (!renderer) return;
    renderer.domElement.remove();
    renderer.dispose();
    renderer.forceContextLoss();
    renderer = undefined;
  });
}
