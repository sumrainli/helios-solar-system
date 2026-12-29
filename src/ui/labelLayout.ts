export interface Box { l: number; r: number; t: number; b: number }
export interface Leader { x1: number; y1: number; x2: number; y2: number }
interface Placement { box: Box; line: Leader; slot: number }

// 线段和矩形在水平、垂直、线段法向三个轴上都重叠才相交。
function hits(line: Leader, box: Box) {
  const { x1, y1, x2, y2 } = line;
  if (Math.max(x1, x2) < box.l || Math.min(x1, x2) > box.r ||
      Math.max(y1, y2) < box.t || Math.min(y1, y2) > box.b) return false;
  const dx = x2 - x1, dy = y2 - y1;
  return Math.abs(dx * (box.t + box.b - 2 * y1) - dy * (box.l + box.r - 2 * x1)) <=
    Math.abs(dx) * (box.b - box.t) + Math.abs(dy) * (box.r - box.l);
}

function crosses(a: Leader, b: Leader) {
  const side = (s: Leader, x: number, y: number) =>
    (s.x2 - s.x1) * (y - s.y1) - (s.y2 - s.y1) * (x - s.x1);
  return side(a, b.x1, b.y1) * side(a, b.x2, b.y2) < 0 &&
    side(b, a.x1, a.y1) * side(b, a.x2, a.y2) < 0;
}

export function placeLabel(
  x: number, y: number, radius: number, gap: number, width: number, height: number,
  viewport: Box, obstacles: Box[], leaders: Leader[], previous?: number,
): Placement | null {
  const hw = width / 2, hh = height / 2;
  let best: Placement | null = null;
  let bestScore = Infinity, slot = 0;
  function consider(dx: number, dy: number) {
    const index = slot++;
    // 屏幕边缘仍可能放得下横向标注，向内收至可用边界。
    if (dx) {
      const limit = dx < 0 ? x - viewport.l - hw - 1 : viewport.r - x - hw - 1;
      if (limit < Math.min(hw + gap, Math.abs(dx))) return;
      dx = Math.sign(dx) * Math.min(Math.abs(dx), limit);
    }
    // 距离相近时保留上一帧的方位，防止慢速移动时反复跳边。
    let score = Math.hypot(dx, dy) + Math.abs(dx) * 0.15 - (index === previous ? 5 : 0);
    if (score >= bestScore) return;
    const cx = x + dx, cy = y + dy;
    const box = { l: cx - hw - 1, r: cx + hw + 1, t: cy - hh - 2, b: cy + hh + 2 };
    if (box.l < viewport.l || box.r > viewport.r || box.t < viewport.t || box.b > viewport.b) return;
    for (const q of obstacles) {
      if (box.l < q.r && box.r > q.l && box.t < q.b && box.b > q.t) return;
    }

    // 沿星体与字标的中心连线，分别截在星体轮廓和字标边缘。
    const end = 1 - 1 / Math.max(Math.abs(dx) / hw, Math.abs(dy) / hh);
    const start = Math.min(end, radius / Math.hypot(dx, dy));
    const line = { x1: x + dx * start, y1: y + dy * start, x2: x + dx * end, y2: y + dy * end };
    // 拥挤时允许退而求其次，但优先避免引线穿字、穿星或互相交叉。
    for (const q of obstacles) {
      if (x >= q.l && x <= q.r && y >= q.t && y <= q.b) continue;
      if (hits(line, q)) score += 100;
    }
    for (const other of leaders) {
      if (hits(other, box)) score += 100;
      if (crosses(other, line)) score += 70;
    }
    if (score < bestScore) {
      bestScore = score;
      best = { box, line, slot: index };
    }
  }

  const side = hw + gap;
  for (const sign of [-1, 1]) {
    consider(0, sign * (hh + gap));
    consider(sign * side, 0);
    consider(sign * (side + 24), 0);
    consider(sign * (side + 24), -12);
    consider(sign * (side + 24), 12);
  }
  for (const extra of [0, 22, 46, 72, 100]) {
    const dy = hh + gap + extra;
    if (dy > bestScore + 5) break;
    for (const dx of [0, 6, -6, 18, -18, side, -side, side + 24, -side - 24]) {
      if (!extra && !dx) continue;
      consider(dx, -dy);
      consider(dx, dy);
    }
  }
  return best;
}
