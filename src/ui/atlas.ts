import { allBodies, dom, state } from '../core/state';
import { $ } from '../core/utils';
import { extras, HALLEY_PERIHELION, tracks } from '../data/extended';
import { markBodies } from './guide';
import { addPage, closeExplorer, exploring } from './explorer';
import { selectBody } from '../interaction/navigation';
import { seek } from './time';

function drawFrontier() {
  const canvas = $<HTMLCanvasElement>('frontier');
  const ctx = canvas.getContext('2d')!;
  const au = 10 ** $<HTMLInputElement>('au').valueAsNumber;
  const x = (n: number) => 60 + Math.log10(n) * 176;
  ctx.clearRect(0, 0, 1000, 200);
  const halo = ctx.createLinearGradient(0, 0, x(120), 0);
  halo.addColorStop(0, '#e6ad682b');
  halo.addColorStop(1, '#5db5f133');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, x(120), 200);
  for (let i = 0; i < 2400; i++) {
    const px = (i * 137.335) % 1000;
    ctx.fillStyle = px > x(5000) ? '#c9e1ff7a' : '#c9e1ff25';
    ctx.fillRect(px, 100 + Math.sin(i * 5.61) * 97, 2, 2);
  }
  ctx.fillStyle = '#95cdef';
  ctx.fillRect(x(120), 0, 2, 200);
  ctx.fillRect(60, 100, 880, 1);
  ctx.font = '24px sans-serif';
  ctx.fillStyle = '#ffdfa7';
  ctx.textAlign = 'center';
  for (const [n, label, top] of [
    [1, '地球', 1],
    [30, '海王星', 1],
    [120, '日球层顶', 0],
    [5000, '奥尔特云', 1],
    [1e5, '10⁵ AU', 0],
  ] as const) {
    ctx.fillText(label, x(n), top ? 54 : 163);
    ctx.beginPath();
    ctx.arc(x(n), 100, 6, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = '#efc27c';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(x(au), 100, 15, 0, Math.PI * 2);
  ctx.stroke();
  $('scaleRead').textContent =
    `${au.toLocaleString('zh-CN', { maximumSignificantDigits: 4 })} AU · 单程光行时间约 ${((au * 499) / 3600).toLocaleString('zh-CN', { maximumSignificantDigits: 4 })} 小时`;
}

export function initAtlas() {
  addPage(
    'atlas',
    '深空图鉴',
    `<p class="scene-hint">选择目标，镜头将跟随它在太阳系中的位置。</p>
    <button id="atlasDetail" class="gold" hidden>查看详情</button>
    ${['矮行星', '小行星', '彗星', '航天器']
      .map(
        (category) =>
          `<h2>${category}</h2><div class="atlas-grid">${extras
            .filter((p) => p.category === category)
            .map(
              (p) =>
                `<button data-extra="${p.id}" style="--c:${p.color}">${p.name}<small>${p.en}</small></button>`
            )
            .join(
              ''
            )}${category === '彗星' ? '<button data-extra="halley" data-peri="1">观看彗尾<small>1986 · 近日点</small></button>' : ''}</div>`
      )
      .join('')}
    <h2>太阳系的边界</h2><canvas id="frontier" width="1000" height="200"></canvas>
    <input id="au" type="range" min="0" max="5" step=".001" value="2.08" aria-label="日心距离对数刻度">
    <p id="scaleRead"></p><p>拖动对数标尺。太阳风吹出的日球层在不同方向上的边界并不相同，图中以约 120 AU 为例。更远处的奥尔特云是推测中的冰质天体群，范围仅为示意。</p>`,
    () => {
      drawFrontier();
      showTarget(state.focus?.id);
    }
  );
  function showTarget(id?: string) {
    const detail = $('atlasDetail');
    detail.hidden = !id;
    if (id) detail.textContent = '查看' + allBodies.get(id)!.labelText + '详情';
    $('atlas')
      .querySelectorAll<HTMLElement>('[data-extra]')
      .forEach((el) => el.setAttribute('aria-pressed', String(el.dataset.extra === id && !el.dataset.peri)));
    markBodies(id ? [id] : extras.filter((p) => !p.craft).map((p) => p.id), 'atlas');
  }
  dom.space.addEventListener('focuschange', () => {
    if (exploring('atlas')) showTarget(state.focus?.id);
  });
  $('atlasDetail').onclick = () => closeExplorer();
  $('au').oninput = drawFrontier;
  $('atlas').onclick = (e) => {
    const btn = (e.target as HTMLElement).closest('button');
    const id = btn?.dataset.extra;
    if (!id) return;
    if (btn.dataset.peri) seek(HALLEY_PERIHELION);
    if (tracks[id]) {
      const jd = state.simTime / 86400000 + 2440587.5;
      const t = tracks[id];
      if (jd < t.jd || jd > t.jd + 30 * (t.xyz.length - 1)) seek(Date.parse('2025-01-01T00:00Z'));
    }
    // 在下一帧按新时刻求完坐标后，再规划飞行落点。
    requestAnimationFrame(() => {
      if (exploring('atlas')) selectBody(allBodies.get(id));
    });
  };
}
