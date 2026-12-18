import { allBodies, dom, planetObjects, pickables, rt, state } from '../core/state';
import { PLANETS } from '../data/bodies';
import type { Body } from '../types';

export function hideTooltip(): void {
  dom.tooltip.classList.remove('is-on');
}

export function metaFor(body: Body): string {
  if (body.type === 'star') return '恒星 · G2V · 太阳系中心';
  if (body.type === 'planet') {
    if (body.data.dwarf) return `矮行星 · ${body.data.en}`;
    const count = PLANETS.filter((p) => !p.dwarf).length;
    return `行星 ${body.data.index} / ${String(count).padStart(2, '0')} · ${body.data.en}`;
  }
  return `卫星 · 环绕${body.parent.data.name} · ${body.data.en}`;
}

export function showTooltip(body: Body, x: number, y: number): void {
  dom.tooltip.innerHTML = `<b>${body.data.name}</b><span>${metaFor(body)}</span>`;
  dom.tooltip.style.left = `${x}px`;
  dom.tooltip.style.top = `${y - 6}px`;
  dom.tooltip.classList.add('is-on');
}

export function pickAt(clientX: number, clientY: number): Body | null {
  const w = window.innerWidth;
  const h = window.innerHeight;
  rt.pointerNdc.x = (clientX / w) * 2 - 1;
  rt.pointerNdc.y = -(clientY / h) * 2 + 1;
  rt.raycaster.setFromCamera(rt.pointerNdc, rt.camera);

  const focus = state.focus;
  const parentId = !focus ? null : focus.type === 'planet' ? focus.id : focus.type === 'moon' ? focus.parentId : null;

  // 只拾取当前上下文里可见的星体：全景里只点行星/太阳，聚焦行星后可以点它的卫星
  const candidates = pickables.filter((obj) => {
    const body = allBodies.get(obj.userData.bodyId);
    if (!body) return false;
    if (body.type === 'moon') {
      return parentId !== null && body.parentId === parentId;
    }
    if (body.type === 'planet') {
      return !focus || parentId === body.id;
    }
    if (body.type === 'star') {
      return !focus || focus.type === 'star';
    }
    return false;
  });

  const hits = rt.raycaster.intersectObjects(candidates, false);
  if (!hits.length) return null;
  return allBodies.get(hits[0].object.userData.bodyId) || null;
}

export function updateFocusVisibility(): void {
  const focus = state.focus;
  // 退出聚焦的飞行途中（focus 已清空、机还未到达）：离开的天体所属的卫星系统继续可见
  const departingPid = !focus && state.departing
    ? state.departing.type === 'moon'
      ? state.departing.parentId
      : state.departing.type === 'planet'
        ? state.departing.id
        : null
    : null;
  const activePid = focus
    ? focus.type === 'planet'
      ? focus.id
      : focus.type === 'moon'
        ? focus.parentId
        : null
    : departingPid;

  PLANETS.forEach((planet) => {
    const obj = planetObjects.get(planet.id);
    if (!obj) return;
    const active = activePid === planet.id;
    obj.system.visible = !focus || active;
    obj.orbitLine.visible = !focus;
    obj.moons.forEach((m) => {
      // 全景下卫星只是贴在行星旁边的小点，先不显示；聚焦该行星（或其卫星）时才出现
      const moonVisible = focus ? focus.type !== 'star' && active : departingPid !== null && active;
      m.marker.visible = moonVisible;
      m.orbitLine.visible = moonVisible;
    });
  });
}
