/**
 * 加载页进度条：
 *  - 首屏 HTML 里就带有不确定态的流光条（脚本还没下载完时也能看到动的东西）；
 *  - 脚本开始初始化后，由 init() 依次上报进度（贴图逐张计数）；
 *  - 首帧渲染完成后填到 100%，随后加载页淡出。
 */

let lastPercent = -1;

export function setLoaderProgress(percent: number, text?: string, sub?: string): void {
  const pct = Math.max(0, Math.min(100, percent));
  const rounded = Math.round(pct);
  const bar = document.getElementById('loaderBar');
  const track = document.getElementById('loaderProgress');
  const pctEl = document.getElementById('loaderPercent');
  const textEl = document.getElementById('loaderText');
  const subEl = document.getElementById('loaderSub');

  if (bar) bar.style.width = `${pct.toFixed(1)}%`;
  if (track) {
    track.classList.add('is-determined');
    if (rounded !== lastPercent) track.setAttribute('aria-valuenow', String(rounded));
  }
  if (pctEl && rounded !== lastPercent) pctEl.textContent = String(rounded);
  if (text && textEl) textEl.textContent = text;
  if (sub && subEl) subEl.textContent = sub;

  lastPercent = rounded;
}

export function getLoaderPercent(): number {
  return Math.max(0, lastPercent);
}