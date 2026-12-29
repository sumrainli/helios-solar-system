export const qualityNames = { auto: '自动', low: '流畅', high: '高清', ultra: '极致' };
export type Quality = keyof typeof qualityNames;
export type Level = Exclude<Quality, 'auto'>;

export function qualityProfile(level: Level, w: number, h: number, dpr: number, maxTexture: number) {
  const compact = Math.min(w, h) < 700;
  const budget = level === 'low' ? 1600000 : level === 'high' ? 3600000 : 8400000;
  const ratio = Math.min(
    Math.sqrt(budget / (w * h)),
    level === 'low' ? 1 : level === 'high' ? Math.min(1.5, dpr) : Math.min(2, Math.max(dpr, 1.5))
  );
  const texture =
    level === 'low' || maxTexture < 4096 ? 2 : level === 'ultra' && !compact && maxTexture >= 8192 ? 8 : 4;
  return { ratio, texture };
}

// 快速下降、缓慢恢复。飞行和资源解码造成的偶发慢帧不触发档位切换。
export class AutoQuality {
  level: Level;
  ceiling: Level;
  elapsed = 0;
  frames = 0;
  fast = 0;
  slow = 0;
  constructor(weak: boolean, compact: boolean) {
    this.ceiling = weak || compact ? 'high' : 'ultra';
    this.level = weak ? 'low' : this.ceiling;
  }
  sample(seconds: number) {
    if (seconds <= 0 || seconds > 1) return false;
    this.frames++;
    this.elapsed += seconds;
    if (this.elapsed < 2) return false;
    const fps = this.frames / this.elapsed;
    this.frames = this.elapsed = 0;
    this.slow = fps < 30 ? this.slow + 1 : 0;
    this.fast = fps > 54 ? this.fast + 1 : 0;
    const before = this.level;
    if (this.slow >= 2) this.level = before === 'ultra' ? 'high' : 'low';
    if (this.fast >= 6) this.level = before === 'low' ? 'high' : this.ceiling;
    if (before === this.level) return false;
    this.fast = this.slow = 0;
    return true;
  }
}
