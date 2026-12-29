/**
 * 在「横移距离、取景距离」半平面上沿圆弧推进。
 * 按画面中的相对速度分配时间，远距离切换会先拉远、再横移、最后靠近。
 * 同一目标上只缩放时退化为指数插值。
 */
export function sampleTransition(start: number, end: number, travel: number, t: number) {
  if (t <= 0) return { distance: start, progress: 0 };
  if (t >= 1) return { distance: end, progress: 1 };
  // 横移一个屏宽时给镜头留出后退空间，避免贴着表面横扫。
  const width = travel * 2.5;
  if (width < 1e-6 * Math.max(start, end)) {
    return { distance: start * Math.pow(end / start, t), progress: t };
  }
  const center = (width * width + (end - start) * (end + start)) / (2 * width);
  const a = Math.asinh(-center / start);
  const b = Math.asinh((width - center) / end);
  const step = (b - a) * t;
  const cosh = Math.cosh(a + step);
  return {
    distance: Math.hypot(center, start) / cosh,
    progress: start * Math.sinh(step) / (width * cosh),
  };
}
