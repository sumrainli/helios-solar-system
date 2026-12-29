// Node 22.18+，运行 node --test tests/transition.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { sampleTransition } from '../src/camera/transition.ts';

test('原地拉近时取景距离按指数变化', () => {
  assert.equal(sampleTransition(400, 4, 0, 0.5).distance, 40);
});

test('远处两个近景之间先拉远再靠近', () => {
  const mid = sampleTransition(2, 2, 150, 0.5);
  assert.ok(mid.distance > 150);
  assert.ok(Math.abs(mid.progress - 0.5) < 1e-10);
});

test('近景、全景与极端尺度下的往返路径连续且对称', () => {
  for (const [start, end, travel] of [
    [300, 6, 50], [0.085, 60000, 14000], [80, 0.3, 0.001], [15, 15, 0],
  ]) {
    assert.deepEqual(sampleTransition(start, end, travel, 0), { distance: start, progress: 0 });
    assert.deepEqual(sampleTransition(start, end, travel, 1), { distance: end, progress: 1 });
    let last = { distance: start, progress: 0 };
    for (let i = 1; i <= 240; i++) {
      const t = i / 240;
      const current = sampleTransition(start, end, travel, t);
      const reverse = sampleTransition(end, start, travel, 1 - t);
      assert.ok(current.progress >= last.progress - 1e-10);
      assert.ok(Math.abs(current.progress + reverse.progress - 1) < 1e-9);
      assert.ok(Math.abs(current.distance / reverse.distance - 1) < 1e-9);
      assert.ok(Math.abs(Math.log(current.distance / last.distance)) < 0.1);
      last = current;
    }
  }
});
