import './import-ts.mjs';
import { Matrix4, Vector3 } from 'three';
import { test } from 'node:test';
import assert from 'node:assert/strict';
const { extras, tracks } = await import('../src/data/extended.ts');
const { probePosition, sampleSmallBody } = await import('../src/core/extraOrbit.ts');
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
