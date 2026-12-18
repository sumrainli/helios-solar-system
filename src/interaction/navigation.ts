import { dom, state } from '../core/state';
import { startScaleBlend } from '../core/orbit';
import { MOON_EXIT_DURATION, setControlLimits, startFlight, startMoonExitFlight } from '../camera/camera';
import { hideTooltip, updateFocusVisibility } from './picking';
import { resetDetailPeek, showDetail } from '../ui/detail';
import { updateLabelActive } from '../ui/labels';
import { syncScaleSwitchUI, updateBackButton, updateDockActive } from '../ui/hud';
import { prioritizeHiRes } from '../scene/textures';
import type { Body } from '../types';

export function selectBody(body: Body | null | undefined): void {
  if (!state.ready || !body) return;
  if (state.flying && state.focus && state.focus.id === body.id) return;

  state.focus = body;
  state.departing = null;
  state.hovered = null;
  dom.space.classList.remove('is-hovering');
  hideTooltip();
  updateFocusVisibility();

  document.body.classList.add('is-focus', 'has-detail');
  dom.detail.setAttribute('aria-hidden', 'false');
  dom.hero.setAttribute('aria-hidden', 'true');

  showDetail(body);
  updateLabelActive(body.id);
  updateBackButton(body);
  updateDockActive(body.type === 'moon' ? body.parentId : body.type === 'planet' ? body.id : null);
  setControlLimits(body);
  prioritizeHiRes(body.type === 'planet' ? body.id : body.type === 'moon' ? body.parentId : '');
  startFlight(body, 1.55);
}

export function exitFocus(): void {
  if (!state.focus && !state.flying) return;

  const leaving = state.focus;
  state.focus = null;
  // 退出途中保留离开天体的卫星系统（卫星本体、轨道线、标签），直到回全景的飞行结束
  state.departing = leaving;
  state.hovered = null;
  hideTooltip();
  dom.space.classList.remove('is-hovering');
  updateFocusVisibility();

  document.body.classList.remove('is-focus', 'has-detail');
  dom.detail.setAttribute('aria-hidden', 'true');
  dom.hero.setAttribute('aria-hidden', 'false');
  resetDetailPeek(); // 下次打开详情默认从小卡片（收起）开始

  updateLabelActive(null);
  updateBackButton(null);
  updateDockActive(null);
  setControlLimits(null);

  if (leaving && leaving.type === 'moon') {
    // 从卫星退回全景：以母星为圆心的一条弧线（视线经由母星再交给太阳）；
    // 直接以卫星为圆心放大 170 多倍会绕着它扫过整个太阳系
    startMoonExitFlight(leaving);
    return;
  }
  startFlight(null, 1.35, leaving);
}

/** 返回上一级：卫星 → 母星，行星 / 太阳 → 全景 */
export function goBack(): void {
  const focus = state.focus;
  if (focus && focus.type === 'moon' && focus.parent) {
    selectBody(focus.parent);
    return;
  }
  exitFocus();
}

export function setScaleMode(mode: 'compact' | 'real'): void {
  if (mode === state.mode) return;
  state.mode = mode;
  syncScaleSwitchUI(mode);

  // 轨道半径、轨道线与太阳半径按与相机飞行同一时长、同一缓动一起过渡，避免“星体瞬移、只剩相机在飞”
  // 卫星退出（母星→全景）的飞行比普通退出更长，尺度过渡跟着拉长
  const duration = state.reducedMotion
    ? 0.05
    : state.focus?.type === 'moon'
      ? MOON_EXIT_DURATION
      : state.focus
        ? 1.35
        : 1.15;
  startScaleBlend(mode === 'real' ? 1 : 0, duration);

  if (state.focus) {
    // 回到全景，让新的间距立刻可见
    exitFocus();
  } else {
    setControlLimits(null); // 两种尺度的最近 / 最远距离不同
    startFlight(null, duration);
  }
}
