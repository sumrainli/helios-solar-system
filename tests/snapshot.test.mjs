import './import-ts.mjs';
import assert from 'node:assert/strict';
import test from 'node:test';
import { PerspectiveCamera } from 'three';

globalThis.window = { matchMedia: () => ({ matches: false }) };
const { rt } = await import('../src/core/state.ts');
const { capturePhoto, photoSize } = await import('../src/scene/snapshot.ts');

test('高清截图保留横竖画幅，按长边输出', () => {
  for (const [w,h] of [[1920,1080],[390,844],[1024,1024],[2560,1080]]) {
    for (const edge of [3840,1920]) {
      const { width, height, ratio } = photoSize(w,h,edge);
      assert.equal(Math.max(width,height),edge);
      assert.ok(Math.abs(width - w * ratio) <= .5);
      assert.ok(Math.abs(height - h * ratio) <= .5);
    }
  }
});

test('分块截图覆盖完整画面，编码失败回退，渲染抛错后恢复原画布、镜头和着色器', async () => {
  const canvas = { width: 780, height: 1688 };
  const gl = { isContextLost: () => false };
  const draws = [];
  let ratio = 2;
  let fail = false;
  let restored = 0;
  let attempt = 0;
  let view;
  rt.camera = new PerspectiveCamera(36,390/844,.1,10000);
  rt.camera.setViewOffset(390,844,0,12,390,844);
  rt.starMaterial = { uniforms: { uPixelRatio: { value: ratio } } };
  rt.sunMaterial = { uniforms: { uFootprint: { value: 4 } } };
  rt.renderer = {
    domElement: canvas,
    getContext: () => gl,
    getSize: v => v.set(390,844),
    getPixelRatio: () => ratio,
    setDrawingBufferSize(w,h,r) {
      ratio = r;
      canvas.width = gl.drawingBufferWidth = Math.floor(w*r);
      canvas.height = gl.drawingBufferHeight = Math.floor(h*r);
    },
    render(scene,camera) {
      if (camera === rt.camera) { restored++; return; }
      if (fail) throw new Error('模拟渲染失败');
      view = { ...camera.view };
    }
  };
  globalThis.document = { querySelector: () => null, createElement: () => ({
    getContext: () => ({
      drawImage(src,sx,sy,sw,sh,x,y,w,h) {
        assert.equal(view.offsetX + sx,x);
        assert.ok(Math.abs(view.offsetY + sy - y - 12 * ratio) < 1e-6);
        assert.equal(sw,w);
        assert.equal(sh,h);
        draws.push({ x,y,w,h,total:view.fullHeight });
      }
    }),
    toBlob: cb => cb(attempt++ ? new Blob(['png']) : null)
  }) };
  const result = await capturePhoto();
  assert.equal(result.height,1920);
  for (const edge of [3840,1920]) {
    const { width, height } = photoSize(390,844,edge);
    const tiles = draws.filter(d => d.total === height);
    assert.equal(tiles.reduce((sum,d) => sum + d.w*d.h,0),width*height);
    for (const d of tiles) {
      assert.ok(d.x >= 0 && d.y >= 0 && d.x+d.w <= width && d.y+d.h <= height);
      for (const other of tiles) {
        if (d === other) continue;
        assert.ok(d.x+d.w <= other.x || other.x+other.w <= d.x || d.y+d.h <= other.y || other.y+other.h <= d.y);
      }
    }
  }
  fail = true;
  await assert.rejects(capturePhoto(), /模拟渲染失败/);
  assert.equal(restored,4);
  assert.deepEqual(canvas,{width:780,height:1688});
  assert.equal(rt.camera.view.offsetY,12);
  assert.equal(ratio,2);
  assert.equal(rt.starMaterial.uniforms.uPixelRatio.value,2);
  assert.equal(rt.sunMaterial.uniforms.uFootprint.value,4);
});
