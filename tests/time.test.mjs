import './import-ts.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';

const { localTime, tickClock, timelineWindow, TIME_MIN, TIME_MAX, NORMAL_SPEED } = await import('../src/core/time.ts');
const day = 86400000;
const start = new Date(2000, 1, 29, 12, 34, 56).getTime();

test('本地时刻可精确到秒，接受闰日，拒绝无效日期和超出轨道模型范围的年份', () => {
  assert.equal(localTime('2000-02-29T12:34:56'), start);
  assert.equal(localTime('2000-02-29T12:34'), start - 56000);
  assert.equal(localTime('1800-01-01T00:00'), TIME_MIN);
  assert.equal(localTime('2050-12-31T23:59:59'), TIME_MAX);
  for (const value of ['1900-02-29T12:34', '2001-03-01T24:30', '2001-03-01T01:60', '1799-12-31T23:59', '2051-01-01T00:00', '']) {
    assert.equal(localTime(value), null);
  }
});

test('一天和一年跨度在边界保持长度，全部跨度可达首尾', () => {
  for (const days of [1, 365]) {
    const span = days * day;
    assert.deepEqual(timelineWindow(start, days), [start - span / 2, start + span / 2]);
    assert.deepEqual(timelineWindow(TIME_MIN, days), [TIME_MIN, TIME_MIN + span]);
    assert.deepEqual(timelineWindow(TIME_MAX, days), [TIME_MAX - span, TIME_MAX]);
  }
  assert.deepEqual(timelineWindow(start, 0), [TIME_MIN, TIME_MAX]);
});

test('各档正放、暂停、倒放均可回到原时刻，后台恢复限制单次推进量', () => {
  for (const speed of [NORMAL_SPEED, 1 / 1440, 1 / 24, 1, 7, 30, 365]) {
    const clock = { simTime: start, speed, paused: false, realtime: false };
    tickClock(clock, .5);
    assert.equal(clock.simTime, start + speed * day / 2);
    clock.paused = true;
    tickClock(clock, .2);
    assert.equal(clock.simTime, start + speed * day / 2);
    clock.paused = false;
    clock.speed *= -1;
    tickClock(clock, .5);
    assert.equal(clock.simTime, start);
    tickClock(clock, 30);
    assert.equal(clock.simTime, start - speed * day);
  }
});

test('到达模型边界自动暂停，反向后可继续播放', () => {
  for (const [end, direction] of [[TIME_MIN, -1], [TIME_MAX, 1]]) {
    const clock = { simTime: end - direction * day, speed: direction * 365, paused: false, realtime: false };
    tickClock(clock, .1);
    assert.equal(clock.simTime, end);
    assert.ok(clock.paused);
    clock.speed *= -1;
    clock.paused = false;
    tickClock(clock, .1);
    assert.equal(clock.simTime, end - direction * 36.5 * day);
    assert.equal(clock.paused, false);
  }
});
