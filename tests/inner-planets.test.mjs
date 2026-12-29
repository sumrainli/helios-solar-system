import './import-ts.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { PLANETS } from '../src/data/bodies.ts';

globalThis.window = { matchMedia: () => ({ matches: false }) };
const { innerPlanetRadius, planetSizeBoost, visualRadiusForPlanet } = await import('../src/core/scale.ts');

const inner = ['mercury', 'mars', 'venus', 'earth'].map(id => PLANETS.find(p => p.id === id));
const base = (planet, blend = 0) => visualRadiusForPlanet(planet) * planetSizeBoost(planet, blend);

test('压缩全景放大内行星，保持大小顺序且窄屏补偿有上限', () => {
  for (const pixelsPerUnit of [0.5, 1.28, 3, 6]) {
    const radii = inner.map(p => innerPlanetRadius(p, base(p), pixelsPerUnit, 1, 0));
    radii.forEach((r, i) => {
      assert.ok(r > 2 * base(inner[i]));
      if (i) assert.ok(r > radii[i - 1]);
    });
    assert.ok(radii.at(-1) < visualRadiusForPlanet(PLANETS.find(p => p.id === 'neptune')));
  }
});

test('近景、真实间距及外行星保持原比例，靠近时逐步收回全景补偿', () => {
  for (const planet of PLANETS) {
    const near = base(planet);
    const real = visualRadiusForPlanet(planet);
    assert.equal(innerPlanetRadius(planet, near, 1.28, 0, 0), near);
    assert.equal(innerPlanetRadius(planet, real, 1.28, 1, 1), real);
    let last = near;
    for (const overview of [0.1, 0.4, 0.7, 1]) {
      const r = innerPlanetRadius(planet, near, 1.28, overview, 0);
      assert.ok(r >= last);
      if (!inner.includes(planet)) assert.equal(r, near);
      last = r;
    }
  }
});
