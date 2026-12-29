import { journeyKey } from '../ui/journeys';
import { initExplorer, exploring, closeExplorer, pickForExplorer } from '../ui/explorer';
import { resizeRenderer } from '../scene/quality';
import { allBodies, dom, moonObjects, planetObjects, rt, state } from '../core/state';
import { applyViewOffset, computeGlobalPose, isCompactLayout, startFlight, targetViewShift } from '../camera/camera';
import { handleObserveKey, initObserve, toggleTools } from '../ui/observe';
import { closeTimePanel, togglePause } from '../ui/time';
import { closeModal, openModal, syncOrbitSwitchUI } from '../ui/hud';
import { setOrbitFlags } from '../core/orbit';
import type { Body } from '../types';
import { exitFocus, goBack, selectBody as focusBody, setScaleMode } from './navigation';
import { hideTooltip, pickAt, showTooltip } from './picking';
import { isDetailPeek, setDetailPeek, syncDetailLayout, toggleDetailPeek } from '../ui/detail';

function selectBody(body: Body) {
  if (!pickForExplorer(body)) focusBody(body);
}

let pointerDown: { x: number; y: number; t: number; id: number; moved: boolean } | null = null;
let resizeTimer = 0;

export function bindCanvasEvents(): void {
  const canvas = rt.renderer.domElement;

  canvas.addEventListener('pointerdown', (event) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    if (!event.isPrimary) {
      pointerDown = null;
      return;
    }
    pointerDown = { x: event.clientX, y: event.clientY, t: performance.now(), id: event.pointerId, moved: false };
    canvas.classList.add('is-grabbing');
    hideTooltip();
  });

  canvas.addEventListener('pointermove', (event) => {
    if (pointerDown && pointerDown.id === event.pointerId) {
      if (Math.hypot(event.clientX - pointerDown.x, event.clientY - pointerDown.y) > 6) pointerDown.moved = true;
    }
    if (state.immersive || event.pointerType === 'touch') return;
    if (state.flying) return;

    const body = pickAt(event.clientX, event.clientY);
    state.hovered = body;
    canvas.classList.toggle('is-hovering', !!body);
    if (body) showTooltip(body, event.clientX, event.clientY);
    else hideTooltip();
  });

  canvas.addEventListener('pointerup', (event) => {
    canvas.classList.remove('is-grabbing');
    const d = pointerDown;
    pointerDown = null;
    if (!d || d.id !== event.pointerId) return;

    const isClick = !d.moved && performance.now() - d.t < 650;
    if (state.immersive) {
      if (isClick) toggleTools();
      return;
    }
    if (isClick && !state.flying) {
      const body = pickAt(event.clientX, event.clientY);
      if (body) {
        selectBody(body);
        return;
      }
    }

    if (event.pointerType === 'mouse' && !state.flying) {
      const body = pickAt(event.clientX, event.clientY);
      state.hovered = body;
      canvas.classList.toggle('is-hovering', !!body);
      if (body) showTooltip(body, event.clientX, event.clientY);
      else hideTooltip();
    }
  });

  canvas.addEventListener('pointercancel', () => {
    pointerDown = null;
    state.hovered = null;
    canvas.classList.remove('is-grabbing', 'is-hovering');
    hideTooltip();
  });

  canvas.addEventListener('pointerleave', () => {
    if (!pointerDown) {
      state.hovered = null;
      canvas.classList.remove('is-hovering');
      hideTooltip();
    }
  });

  canvas.addEventListener('webglcontextlost', (event) => {
    event.preventDefault();
    hideTooltip();
  });
}

export function bindUIEvents(): void {
  initObserve();
  initExplorer();
  document.querySelectorAll<HTMLElement>('.scale-switch button').forEach((btn) => {
    btn.addEventListener('click', () => setScaleMode(btn.dataset.mode === 'real' ? 'real' : 'compact'));
  });

  document.querySelectorAll<HTMLElement>('.orbit-switch button').forEach((btn) => {
    btn.addEventListener('click', () => {
      const key = btn.dataset.toggle;
      if (key === 'ecc') setOrbitFlags({ ecc: !state.useEcc });
      else if (key === 'inc') setOrbitFlags({ inc: !state.useInc });
      syncOrbitSwitchUI();
    });
  });

  dom.backBtn.addEventListener('click', goBack);
  // 关闭按钮：手机端展开时先「收起」到小卡片（仍聚焦该天体），已经收起时再点才返回全景；桌面端仍然直接返回
  dom.detailClose.addEventListener('click', () => {
    if (isCompactLayout() && !isDetailPeek()) {
      setDetailPeek(true);
      return;
    }
    exitFocus();
  });

  // 手机端详情抽屉：点「详情 / 收起」按钮切换；收起状态下点卡片任意非按钮区域也展开
  dom.detailToggle.addEventListener('click', (event: MouseEvent) => {
    event.stopPropagation();
    toggleDetailPeek();
  });
  dom.detail.addEventListener('click', (event: MouseEvent) => {
    if (!isDetailPeek()) return;
    const target = event.target as HTMLElement;
    if (target.closest('button')) return;
    setDetailPeek(false);
  });

  // 手机端详情抽屉：上滑展开、下滑收起；不阻止默认滚动
  // 收起条件：从顶部「小横条 / 标题区」开始下滑（文字滚到哪里都能收起），
  // 或内容本来就在顶部时在滚动区里下滑；在滚到一半的正文里下滑只滚动、不收起
  let swipeStart: { x: number; y: number; scrollTop: number; inScroll: boolean } | null = null;
  dom.detail.addEventListener(
    'touchstart',
    (event: TouchEvent) => {
      const target = event.target as Element | null;
      const inScroll = !!(target && typeof target.closest === 'function' && target.closest('.detail-scroll'));
      swipeStart =
        event.touches.length === 1
          ? { x: event.touches[0].clientX, y: event.touches[0].clientY, scrollTop: dom.detailScroll.scrollTop, inScroll }
          : null;
    },
    { passive: true }
  );
  dom.detail.addEventListener(
    'touchend',
    (event: TouchEvent) => {
      if (!swipeStart || event.changedTouches.length !== 1) {
        swipeStart = null;
        return;
      }
      const t = event.changedTouches[0];
      const dx = t.clientX - swipeStart.x;
      const dy = t.clientY - swipeStart.y;
      const canCollapse = !swipeStart.inScroll || swipeStart.scrollTop <= 0;
      swipeStart = null;
      if (Math.abs(dy) < 44 || Math.abs(dy) < Math.abs(dx) * 1.4) return;
      if (dy < 0 && isDetailPeek()) setDetailPeek(false);
      else if (dy > 0 && !isDetailPeek() && canCollapse) setDetailPeek(true);
    },
    { passive: true }
  );

  dom.brandBtn.addEventListener('click', () => {
    if (state.focus) exitFocus();
    else startFlight(null, state.reducedMotion ? 0.05 : 1.1);
  });

  dom.parentCard.addEventListener('click', () => {
    const id = dom.parentCard.dataset.parentId;
    const parent = planetObjects.get(id);
    if (parent) selectBody(parent);
  });

  // 事件委托：标签点击
  dom.labels.addEventListener('click', (event: MouseEvent) => {
    const target = (event.target as HTMLElement).closest('.label') as HTMLElement | null;
    if (!target?.dataset.id) return;
    event.stopPropagation();
    const body = allBodies.get(target.dataset.id);
    if (body) selectBody(body);
  });

  // 鼠标停在标签上时，滚轮仍应缩放视图：转发给画布上的 OrbitControls
  dom.labels.addEventListener(
    'wheel',
    (event: WheelEvent) => {
      event.preventDefault();
      rt.renderer.domElement.dispatchEvent(
        new WheelEvent('wheel', {
          deltaY: event.deltaY,
          deltaX: event.deltaX,
          deltaMode: event.deltaMode,
          clientX: event.clientX,
          clientY: event.clientY,
          cancelable: true,
          bubbles: false,
        })
      );
    },
    { passive: false }
  );

  // 事件委托：底部行星索引
  dom.planetRail.addEventListener('click', (event: MouseEvent) => {
    const target = (event.target as HTMLElement).closest('.rail-item') as HTMLElement | null;
    if (!target?.dataset.id) return;
    const obj = planetObjects.get(target.dataset.id);
    if (obj) selectBody(obj);
  });

  // 事件委托：详情面板里的卫星胶囊
  dom.moonList.addEventListener('click', (event: MouseEvent) => {
    const target = (event.target as HTMLElement).closest('.moon-chip') as HTMLElement | null;
    if (!target?.dataset.id) return;
    const moon = moonObjects.get(target.dataset.id);
    if (moon) selectBody(moon);
  });

  dom.aboutBtn.addEventListener('click', () => { closeExplorer(); openModal(); });
  dom.aboutModal.querySelectorAll('[data-close="modal"]').forEach((el: Element) => {
    el.addEventListener('click', closeModal);
  });

  document.addEventListener('keydown', (event: KeyboardEvent) => {
    if (journeyKey(event)) return;
    if (exploring()) {
      if (event.key === 'Escape') {
        closeExplorer();
        return;
      }
      if (event.target instanceof HTMLInputElement || event.target instanceof HTMLSelectElement) return;
      if (event.key.toLowerCase() === 'h' && !event.ctrlKey && !event.metaKey && !event.altKey && !event.repeat) closeExplorer(true);
      else if (event.key === ' ' && !(event.target instanceof HTMLButtonElement)) {
        event.preventDefault();
        dom.playBtn.click();
        return;
      }
    }
    if (handleObserveKey(event)) return;
    if (event.key === 'Escape') {
      if (dom.aboutModal.classList.contains('is-open')) {
        closeModal();
        document.getElementById('exploreBtn')?.focus({ preventScroll: true });
      } else if (!dom.timePanel.hidden) {
        closeTimePanel();
        dom.timeToggle.focus({ preventScroll: true });
      } else if (state.focus) {
        goBack();
      }
    } else if (
      event.key === ' ' &&
      !(event.target instanceof HTMLButtonElement || event.target instanceof HTMLInputElement) &&
      !dom.aboutModal.classList.contains('is-open')
    ) {
      // 空格：暂停 / 继续（按钮聚焦时保留原生行为）
      event.preventDefault();
      togglePause();
    }
  });

  window.addEventListener('resize', () => {
    window.clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(onResize, 70);
  });
}

export function onResize(): void {
  const w = window.innerWidth;
  const h = window.innerHeight;

  syncDetailLayout();

  resizeRenderer();

  state.viewDirty = true;
  if ((state.immersive || exploring()) && !state.flying) {
    // 沉浸观测和探索时保留已调整的方向与距离，仅更新画幅。
    applyViewOffset();
    return;
  }

  if (state.flying) {
    startFlight(state.focus, state.reducedMotion ? 0.05 : 0.6);
    return;
  }

  if (state.focus) {
    // 旋转屏幕 / 改变窗口后，新宽高比下的聚焦机位不同：重新飞过去取景；视图偏移也会跟着滑向新位置
    startFlight(state.focus, state.reducedMotion ? 0.05 : 0.6);
    return;
  }

  const pose = computeGlobalPose();
  rt.camera.position.copy(pose.pos);
  rt.controls.target.set(0, 0, 0);
  rt.camera.lookAt(0, 0, 0);
  const shift = targetViewShift(null);
  state.viewShift = shift.x;
  state.viewShiftY = shift.y;
  state.appliedShift = state.viewShift;
  state.appliedShiftY = state.viewShiftY;
  state.viewDirty = true;
  applyViewOffset();
  rt.controls.update();
}
