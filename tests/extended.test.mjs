import './import-ts.mjs';
import { Matrix4, Vector3 } from 'three';
import { test } from 'node:test';
import assert from 'node:assert/strict';
const { extras, tracks } = await import('../src/data/extended.ts');
const { placeHalley, probePosition, sampleSmallBody } = await import('../src/core/extraOrbit.ts');
const { distanceKm, metrics } = await import('../src/core/physics.ts');
const { PLANETS } = await import('../src/data/bodies.ts');
test('八个小天体的近日与远日点分别满足 a(1-e)、a(1+e)', () => {
  for (const p of extras.filter((p) => p.elements)) {
    const [e, a, , , , tp, t] = p.elements;
    for (const dir of [-1, 1]) {
      const v = sampleSmallBody(p, tp + ((dir + 1) * t) / 4, new Vector3(), new Matrix4());
      assert.ok(Math.abs(v.length() - a * (1 + dir * e)) < 1e-6);
    }
  }
});
test('探测器在采样点间插值，超范围停在端点', () => {
  for (const [id, t] of Object.entries(tracks)) {
    assert.ok(t.xyz.length > 500);
    assert.deepEqual(probePosition(id, 0, new Vector3()).toArray(), t.xyz[0]);
    const midpoint = new Vector3().fromArray(t.xyz[0]).lerp(new Vector3().fromArray(t.xyz[1]), 0.5);
    assert.ok(probePosition(id, t.jd + 15, new Vector3()).equals(midpoint));
    assert.ok(probePosition(id, 2461042, new Vector3()).length() > 60);
  }
});
test('比较数据和光行距离独立于场景半径和缩放', () => {
  const earth = { type: 'planet', id: 'earth', data: PLANETS[2] };
  const g = metrics(earth)[3];
  assert.ok(g > 9.7 && g < 9.9);
  const km = distanceKm(earth, { id: 'sun', type: 'star' }, new Date('2026-01-01'));
  assert.ok(km > 147e6 && km < 152e6);
});

test('哈雷彗星按周期逆行，两种尺度和过渡中都贴合轨道并避开太阳', async () => {
  const { AU_TO_UNITS_REAL, SUN_VISUAL_R, SUN_VISUAL_R_COMPACT } = await import('../src/core/constants.ts');
  const halley = extras.find(p => p.id === 'halley');
  const [, , , , , tp, period] = halley.elements;
  const sample = jd => sampleSmallBody(halley, jd, new Vector3(), new Matrix4());
  assert.ok(Math.abs(period / 365.25 - 76) < 0.1);
  assert.ok(sample(tp).distanceTo(sample(tp + period)) < 1e-8);
  assert.ok(sample(tp).cross(sample(tp + 1)).y < 0);
  for (const phase of [0, 0.0005, 0.01, 0.1, 0.25, 0.5, 0.91, 0.999]) {
    for (const blend of [0, 0.25, 0.5, 0.75, 1]) {
      const orbit = new Matrix4();
      const position = sampleSmallBody(halley, tp + period * phase, new Vector3(), orbit);
      const actual = position.clone();
      placeHalley(position, orbit, blend);
      const local = position.clone().applyMatrix4(orbit.invert());
      assert.ok(Math.abs(local.length() - 1) < 1e-9 && Math.abs(local.y) < 1e-9);
      assert.ok(position.length() > SUN_VISUAL_R_COMPACT ** (1 - blend) * SUN_VISUAL_R ** blend);
      assert.ok(position.angleTo(actual) < 1e-7);
      if (blend === 1) assert.ok(position.distanceTo(actual.multiplyScalar(AU_TO_UNITS_REAL)) < 1e-8);
      if (!blend && phase === 0) assert.ok(position.length() > 24 && position.length() < 31);
      if (!blend && phase === 0.5) assert.ok(position.length() > 114 && position.length() < 132);
    }
  }
});
