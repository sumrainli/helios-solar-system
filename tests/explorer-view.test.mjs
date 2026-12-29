import './import-ts.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { PerspectiveCamera, Vector3 } from 'three';

globalThis.window = { innerWidth: 1200, innerHeight: 800, matchMedia: () => ({ matches: false }) };
globalThis.document = { querySelector: () => ({ getBoundingClientRect: () => ({ bottom: 80 }) }) };
const { dom, rt, state } = await import('../src/core/state.ts');
const { updateCamera } = await import('../src/camera/camera.ts');

test('探索工具让出主画面中心，切换横竖布局和收起后保留用户机位', () => {
  const position = new Vector3(10, 120, 340);
  rt.camera = new PerspectiveCamera(36, 1.5);
  rt.camera.position.copy(position);
  rt.camera.lookAt(0, 0, 0);
  rt.controls = { target: new Vector3(), update() {} };
  dom.dock = { getBoundingClientRect: () => ({ top: 700 }) };
  let rect = { left: 800, top: 90, width: 376 };
  dom.explorer = { hidden: false, getBoundingClientRect: () => rect };
  const check = (x, y) => {
    state.viewDirty = true;
    for (let i = 0; i < 200; i++) updateCamera(1 / 60);
    rt.camera.updateMatrixWorld();
    const p = new Vector3().project(rt.camera);
    assert.ok(Math.abs(((p.x + 1) * window.innerWidth) / 2 - x) < 0.1);
    assert.ok(Math.abs(((1 - p.y) * window.innerHeight) / 2 - y) < 0.1);
    assert.deepEqual(rt.camera.position, position);
  };
  check(400, 390);
  assert.ok(rt.camera.zoom < 1);
  window.innerWidth = 390;
  rect = { left: 0, top: 400, width: 390 };
  check(195, 240);
  window.innerWidth = 1200;
  dom.explorer.hidden = true;
  check(678, 400);
  assert.equal(rt.camera.zoom, 1);
});
