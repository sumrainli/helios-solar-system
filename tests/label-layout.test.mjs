import test from 'node:test';
import assert from 'node:assert/strict';
import { placeLabel } from '../src/ui/labelLayout.ts';

const viewport = { l: 5, r: 1195, t: 5, b: 795 };

test('内圈拥挤时地球向上、金星向下就近标注，桌面与窄屏均保留间隔', () => {
  // 首页同一时刻的投影坐标和半径，按水、金、地、火、日的顺序布局。
  for (const [mobile, bodies] of [
    [false, [[725,433,5], [589,389,8], [612,350,7], [558,363,5], [678,400,40]]],
    [true, [[215,483,2], [156,464,4], [165,447,4], [143,452,2], [195,469,17]]],
  ]) {
    const obstacles = bodies.map(([x, y, r]) => ({ l: x-r-2, r: x+r+2, t: y-r-2, b: y+r+2 }));
    const leaders = [];
    const labels = bodies.map(([x, y, r], i) => {
      const gap = r + (i === 4 ? 16 : mobile ? 8 : 12);
      const result = placeLabel(x, y, r, gap, mobile ? 49 : 56, mobile ? 20 : 34, viewport, obstacles, leaders);
      assert.ok(result);
      const { line, box } = result;
      assert.ok(Math.abs(Math.hypot(line.x1 - x, line.y1 - y) - r) < 1e-6);
      assert.ok(obstacles.every(q => q.l >= box.r || q.r <= box.l || q.t >= box.b || q.b <= box.t));
      obstacles.push(box);
      leaders.push(line);
      return result;
    });
    const [, venus, earth] = labels;
    assert.ok(earth.box.b < bodies[2][1] && venus.box.t > bodies[1][1]);
    for (const { line } of [venus, earth]) {
      assert.ok(Math.hypot(line.x1 - line.x2, line.y1 - line.y2) < 22);
    }
  }
});

test('避开已有引线和视口边缘，空间不足时不重叠放置', () => {
  const leader = { x1: 150, y1: 90, x2: 250, y2: 90 };
  const label = placeLabel(200, 100, 5, 17, 56, 34, viewport, [], [leader]);
  assert.ok(label.box.t > 100);
  const top = placeLabel(200, 35, 5, 17, 56, 34, viewport, [], []);
  assert.ok(top.box.t >= viewport.t);
  assert.equal(placeLabel(200, 100, 5, 17, 56, 34, viewport, [viewport], []), null);
});

test('同等距离保留上一帧方向，遇到新障碍时让位', () => {
  const above = { l: 180, r: 220, t: 50, b: 80 };
  const below = { ...above, t: 120, b: 150 };
  const place = (boxes, slot) => placeLabel(200, 100, 5, 17, 56, 34, viewport, boxes, [], slot);
  const first = place([above]);
  assert.ok(first.box.t > 100);
  assert.equal(place([], first.slot).slot, first.slot);
  assert.ok(place([below], first.slot).box.b < 100);
});
