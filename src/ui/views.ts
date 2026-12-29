import { Vector3 } from 'three';
import { allBodies, rt, state } from '../core/state';
import { TIME_MIN, TIME_MAX } from '../core/time';
import { selectBody } from '../interaction/navigation';
import { applyScaleBlend, setOrbitFlags, updateBodies } from '../core/orbit';
import { syncOrbitSwitchUI, syncScaleSwitchUI } from './hud';
import { STARDATE_MS } from '../core/constants';
import { J2000_MS } from '../data/bodies';
import { setControlLimits, startFlight } from '../camera/camera';
import { updateTimeUI } from './time';

export function viewLink() {
  const offset = rt.camera.position.clone().sub(rt.controls.target);
  const u = new URL(location.pathname, location.origin);
  u.searchParams.set('focus', state.focus?.id ?? 'overview');
  u.searchParams.set('time', String(Math.round(state.simTime)));
  u.searchParams.set(
    'pose',
    offset
      .toArray()
      .map((n) => n.toFixed(8))
      .join(',')
  );
  u.searchParams.set('mode', state.mode);
  u.searchParams.set('orbit', Number(state.useEcc) + '' + Number(state.useInc));
  return u.href;
}

export function restoreLink(params: URLSearchParams): boolean {
  const id = params.get('focus') || '';
  const body = allBodies.get(id);
  const ms = Number(params.get('time'));
  const a = params.get('pose')?.split(',').map(Number);
  if (
    (!body && id !== 'overview') ||
    !params.has('time') ||
    !Number.isFinite(ms) ||
    ms < TIME_MIN ||
    ms > TIME_MAX ||
    !a ||
    a.length !== 3 ||
    !a.every(Number.isFinite)
  )
    return false;
  const offset = new Vector3(...a);
  if (offset.length() < 0.001 || offset.length() > 60001) return false;
  state.simTime = ms;
  state.paused = true;
  state.realtime = false;
  state.mode = params.get('mode') === 'real' ? 'real' : 'compact';
  state.scaleBlend = state.scaleFrom = state.scaleTo = Number(state.mode === 'real');
  const flags = params.get('orbit');
  setOrbitFlags({ ecc: flags?.[0] === '1', inc: flags?.[1] === '1' });
  applyScaleBlend();
  updateBodies((ms - J2000_MS) / STARDATE_MS, 1);
  syncOrbitSwitchUI();
  syncScaleSwitchUI(state.mode);
  updateTimeUI();
  if (body) selectBody(body);
  else {
    setControlLimits(null);
    startFlight(null);
  }
  offset.clampLength(rt.controls.minDistance, rt.controls.maxDistance);
  if (state.flying) {
    const f = state.flying;
    f.end.setFromVector3(offset);
    const d = f.end.theta - f.start.theta;
    f.end.theta = f.start.theta + Math.atan2(Math.sin(d), Math.cos(d));
  }
  return true;
}
