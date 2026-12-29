import './import-ts.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Body, KM_PER_AU } from 'astronomy-engine';
const { skyEvents, direction, skyOffset } = await import('../src/core/events.ts');
const events = skyEvents(2026);
test('11 组事件的时间可用，日食和凌日落在历史日期', () => {
  assert.equal(events.length, 11);
  for (const e of events) assert.ok(Number.isFinite(e.center) && e.span > 0);
  for (const [id, day] of Object.entries({
    total: '2024-04-08',
    annular: '2023-10-14',
    Mercury: '2019-11-11',
    Venus: '2012-06-06',
    lunar: '2025-03-14',
    pair: '2020-12-21',
    mars: '2025-01-16',
    comet: '1986-02-09',
  })) {
    const e = events.find((e) => e.id === id);
    assert.equal(new Date(e.center).toISOString().slice(0, 10), day);
  }
});
test('食甚观测点处日月视半径与角距能区分全食和环食', () => {
  for (const e of events.filter((e) => e.observer)) {
    const d = new Date(e.center);
    const sun = direction(Body.Sun, d, e.observer);
    const moon = direction(Body.Moon, d, e.observer);
    const diff =
      Math.asin(1737.4 / (moon.length() * KM_PER_AU)) - Math.asin(696340 / (sun.length() * KM_PER_AU));
    assert.ok((Math.hypot(...skyOffset(sun, moon)) * Math.PI) / 180 < Math.abs(diff));
    assert.equal(diff > 0, e.id === 'total');
  }
});
