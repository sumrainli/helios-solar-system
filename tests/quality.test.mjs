import './import-ts.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
const { qualityProfile, AutoQuality } = await import('../src/core/quality.ts');
const { lunarPhase, heliocentric } = await import('../src/core/ephemeris.ts');
test('自动画质忽略单次卡顿，持续低帧降级，稳定后缓慢恢复', () => {
  const a = new AutoQuality(false, false);
  a.sample(0.8);
  assert.equal(a.level, 'ultra');
  for (let i = 0; i < 95; i++) a.sample(0.05);
  assert.equal(a.level, 'high');
  for (let i = 0; i < 800; i++) a.sample(1 / 60);
  assert.equal(a.level, 'ultra');
  assert.equal(qualityProfile('ultra', 390, 844, 3, 8192).texture, 4);
  assert.equal(qualityProfile('ultra', 1920, 1080, 2, 4096).texture, 4);
  assert.equal(qualityProfile('low', 1920, 1080, 2, 8192).texture, 2);
});
test('校验日全食与月全食时的月相和地月距离', () => {
  const date = new Date('2024-04-08T18:17Z');
  const p = lunarPhase(+date);
  assert.ok(p.light < 0.001);
  assert.ok(lunarPhase(Date.parse('2025-03-14T06:59Z')).light > 0.999);
  const earth = heliocentric('earth', date);
  const moon = heliocentric('moon', date);
  const d = Math.hypot(...moon.map((v, i) => v - earth[i])) * 149597870.7;
  assert.ok(Math.abs(d - p.distance) < 1);
});
