import { dom, state } from '../core/state';
import { startScaleBlend } from '../core/orbit';
import { MOON_EXIT_DURATION, setControlLimits, startFlight } from '../camera/camera';
import { hideTooltip, updateFocusVisibility } from './picking';
import { resetDetailPeek, showDetail } from '../ui/detail';
import { updateLabelActive } from '../ui/labels';
import { syncScaleSwitchUI, updateBackButton, updateDockActive } from '../ui/hud';
import { prepareSystemTextures, prioritizeHiRes } from '../scene/textures';
import type { Body } from '../types';

export function selectBody(body: Body | null | undefined): void {
  if (!state.ready || !body) return;
  if (state.flying && state.focus && state.focus.id === body.id) return;

  const previous = state.focus;
  state.focus = body;
  dom.space.dispatchEvent(new Event('focuschange'));
  state.departing = previous ?? state.departing;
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
  prepareSystemTextures(body);
  prioritizeHiRes(body.type === 'planet' ? body.id : body.type === 'moon' ? body.parentId : '');
  startFlight(body, 1.55, previous);
}

export function exitFocus(): void {
  if (!state.focus && !state.flying) return;

  const leaving = state.focus;
  state.focus = null;
  dom.space.dispatchEvent(new Event('focuschange'));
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

  startFlight(null, leaving?.type === 'moon' ? MOON_EXIT_DURATION : 1.35, leaving);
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

  // 轨道和太阳按实际飞行时长与镜头同步变化。
  if (state.focus) {
    exitFocus();
  } else {
    setControlLimits(null);
    startFlight(null, 1.15);
  }
  startScaleBlend(mode === 'real' ? 1 : 0, state.flying?.duration ?? 1.15);
}
