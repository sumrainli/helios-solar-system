// Node 22.18+ 直接加载项目中的 TypeScript，补齐 Vite 允许省略的扩展名。
import { registerHooks } from 'node:module';
import test from 'node:test';
import assert from 'node:assert/strict';
import { PerspectiveCamera, Vector3 } from 'three';

registerHooks({
  resolve(specifier, context, next) {
    if (specifier.startsWith('.') && context.parentURL?.endsWith('.ts') && !specifier.endsWith('.ts')) {
      return next(specifier + '.ts', context);
    }
    return next(specifier, context);
  },
});
globalThis.window = { innerWidth: 1280, innerHeight: 720, matchMedia: () => ({ matches: false }) };
const { rt, state } = await import('../src/core/state.ts');
const { startFlight, updateCamera } = await import('../src/camera/camera.ts');

test('火星 → 火卫二 → 火星，保留手动旋转、缩放和公转后的相对机位', () => {
  const mars = { id: 'mars', type: 'planet', worldPos: new Vector3(40, 0, 0), visualRadius: 0.5 };
  const moon = { id: 'deimos', type: 'moon', parent: mars, worldPos: new Vector3(42, 0, 0), visualRadius: 0.038 };
  rt.camera = new PerspectiveCamera(36, 16 / 9);
  rt.controls = { target: mars.worldPos.clone(), update() {} };
  const travel = (from, to) => {
    state.focus = to;
    startFlight(to, 1.55, from);
    while (state.flying) updateCamera(1 / 60);
  };
  for (const offset of [new Vector3(-3, 2, -5), new Vector3(0, 0, 0.65)]) {
    rt.camera.position.copy(mars.worldPos).add(offset);
    travel(mars, moon);
    mars.worldPos.z += 1;
    moon.worldPos.z += 1;
    rt.camera.position.set(42, 0.1, moon.worldPos.z + 0.3);
    rt.controls.target.copy(moon.worldPos);
    travel(moon, mars);
    assert.ok(rt.controls.target.distanceTo(mars.worldPos) < 1e-9);
    assert.ok(rt.camera.position.clone().sub(mars.worldPos).distanceTo(offset) < 1e-9);
  }
});
