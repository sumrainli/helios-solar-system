export const EARTH_RADIUS_KM = 6371.0;
export const EARTH_VISUAL_R = 0.82;
// 「真实距离」模式下太阳按同一行星比例尺显示：696,340 km ÷ 6,371 km × 0.82 ≈ 89.6
// （地球的 109 倍、木星的 9.7 倍），与行星半径的比例严格一致。
export const SUN_VISUAL_R = 89.6;
// 「观测压缩」模式为了全景观感适当缩小太阳：仍明显大于木星（9.0）与土星（7.5）
export const SUN_VISUAL_R_COMPACT = 13;
// 1 AU 的线性长度单位。取 360 是为了让「真实距离 + 偏心率」下水星近日点
// （0.3871 × (1 − 0.2056) × 360 ≈ 110.7）仍大于太阳半径 89.6，整条轨道留在太阳之外；
// 各行星的日心距离仍严格按 AU 线性映射，相对位置不失真。
export const AU_TO_UNITS_REAL = 360;
export const COMPACT_OUTER = 132; // 冥王星轨道（压缩后的半长轴）
export const STARDATE_MS = 86_400_000;
export const DEG = Math.PI / 180;