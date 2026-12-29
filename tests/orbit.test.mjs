import './import-ts.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { Matrix4, Vector3 } from 'three';
import { PLANETS, ORBITAL_ELEMENTS } from '../src/data/bodies.ts';
const { sampleOrbit } = await import('../src/core/orbitPath.ts');

const radians = Math.PI / 180;
const transform = new Matrix4();
const position = new Vector3();
test('共面圆轨道的日心距离与平均黄经一致', () => {
  for (const planet of PLANETS) {
    sampleOrbit(planet, 0, planet.au, 0, 0, transform, position);
    const lon = planet.meanLonDeg * radians;
    const expected = new Vector3(Math.cos(lon), 0, -Math.sin(lon)).multiplyScalar(planet.au);
    assert.ok(expected.distanceTo(position) < 1e-10);
  }
});

test('行星始终在对应日期的轨道线上，满足开普勒方程和轨道平面约束', () => {
  for (const planet of PLANETS) {
    const el = ORBITAL_ELEMENTS[planet.id];
    for (const days of [-73048, 0, 9800.3, 18262]) {
      const t = days / 36525;
      for (const [ecc, inc] of [[0, 1], [1, 0], [1, 1], [.25, .65]]) {
        const radius = planet.au * 360;
        sampleOrbit(planet, days, radius, ecc, inc, transform, position);
        const local = position.clone().applyMatrix4(transform.clone().invert());
        assert.ok(Math.abs(local.length() - 1) < 1e-10 && Math.abs(local.y) < 1e-10);
        const E = Math.atan2(-local.z, local.x);
        const e = ecc * (el.ecc + el.eccRate * t);
        const M = (planet.meanLonDeg + el.meanLonRate * t - el.lonPeriDeg - el.lonPeriRate * t) * radians;
        assert.ok(Math.cos(E - e * Math.sin(E) - M) > 1 - 1e-12);
        assert.ok(Math.abs(position.length() / radius - (1 - e * Math.cos(E))) < 1e-10);
        const angle = inc * (el.incDeg + el.incRate * t) * radians;
        const node = (el.lonNodeDeg + el.lonNodeRate * t) * radians;
        const normal = new Vector3(Math.sin(node) * Math.sin(angle), Math.cos(angle), Math.cos(node) * Math.sin(angle));
        assert.ok(Math.abs(position.dot(normal)) < 1e-8);
        const peri = (el.lonPeriDeg + el.lonPeriRate * t) * radians;
        const plane = position.clone().applyAxisAngle(new Vector3(0,1,0), -node).applyAxisAngle(new Vector3(1,0,0), -angle);
        const trueAnomaly = Math.atan2(Math.sqrt(1-e*e) * Math.sin(E), Math.cos(E) - e);
        assert.ok(Math.cos(Math.atan2(-plane.z, plane.x) - (peri - node + trueAnomaly)) > 1 - 1e-12);
      }
    }
  }
});
