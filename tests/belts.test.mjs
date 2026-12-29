import './import-ts.mjs';
import assert from 'node:assert/strict';
import test from 'node:test';
import { PLANETS } from '../src/data/bodies.ts';

globalThis.window = { matchMedia: () => ({ matches: false }) };
const { beltSamples } = await import('../src/scene/belts.ts');

test('相同种子生成稳定的小天体分布，避免重载后跳动', () => {
  assert.deepEqual(beltSamples(256, 300), beltSamples(256, 300));
});

test('两种尺度下，主带位于火星与木星之间，柯伊伯带在海王星以外', () => {
  const [mars, jupiter, neptune] = ['mars', 'jupiter', 'neptune'].map(id => PLANETS.find(p => p.id === id));
  const samples = beltSamples(5600, 6200);
  assert.equal(samples.length, 11800 * 4);
  for (let i = 0; i < samples.length; i += 4) {
    const au = samples[i], compact = samples[i + 1];
    if (i < 5600 * 4) {
      assert.ok(mars.au < au && au < jupiter.au);
      assert.ok(mars.orbitCompact < compact && compact < jupiter.orbitCompact);
    } else {
      assert.ok(au > neptune.au && compact > neptune.orbitCompact);
    }
  }
});
