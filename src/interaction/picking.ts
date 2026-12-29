import { allBodies, dom, labelItems, markedBodies, planetObjects, pickables, rt, state } from '../core/state';
import { PLANETS } from '../data/bodies';
import type { Body } from '../types';

export function hideTooltip(): void {
  dom.tooltip.classList.remove('is-on');
}

export function metaFor(body: Body): string {
  if (body.type === 'star') return '恒星 · G2V · 太阳系中心';
  if (body.type === 'planet') {
    if ('category' in body.data) return `${body.data.category} · ${body.data.en}`;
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

  // 全景中的彗星可能只有几个像素，给星点留出点选范围。
  if (!state.focus) {
    let nearest: Body | null = null;
    let best = 10;
    for (const { body, el } of labelItems) {
      if (!markedBodies.size && body.id !== 'halley') continue;
      if (!el._shown && !markedBodies.has(body.id)) continue;
      const ndc = body.worldPos.clone().project(rt.camera);
      if (ndc.z < -1 || ndc.z > 1) continue;
      const dist = Math.hypot((ndc.x - rt.pointerNdc.x) * w / 2, (ndc.y - rt.pointerNdc.y) * h / 2);
      if (dist < best) {
        nearest = body;
        best = dist;
      }
    }
    if (nearest) return nearest;
  }

  const focus = state.focus;
  const parentId = !focus ? null : focus.type === 'planet' ? focus.id : focus.type === 'moon' ? focus.parentId : null;

  // 背景行星始终可见且可选，卫星仅在当前系统内参与拾取。
  const candidates = pickables.filter((obj) => {
    const body = allBodies.get(obj.userData.bodyId);
    if (!body || (body.type==='planet' && !body.system.visible)) return false;
    if (body.type === 'moon') {
      return parentId !== null && body.parentId === parentId;
    }
    if (body.type === 'planet') {
      return true;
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
  // 离开原目标的飞行途中：离开的天体所属的卫星系统继续可见
  const departingPid = state.departing
    ? state.departing.type === 'moon'
      ? state.departing.parentId
      : state.departing.type === 'planet'
        ? state.departing.id
        : null
    : null;
  const showOrbits = !state.immersive || state.photoOrbits;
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
    obj.orbitLine.visible = showOrbits;
    // 行星本体始终留在场景里，由相机视锥和深度测试决定是否看得见。
    obj.moons.forEach((m) => {
      // 全景下卫星只是贴在行星旁边的小点，先不显示；聚焦该行星（或其卫星）时才出现
      const moonVisible = active || departingPid === planet.id;
      m.marker.visible = moonVisible;
      m.orbitLine.visible = moonVisible && showOrbits;
    });
  });
}
