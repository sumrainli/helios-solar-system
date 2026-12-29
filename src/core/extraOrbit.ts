import { Matrix4, Vector3 } from 'three';
import { AU_TO_UNITS_REAL, DEG } from './constants';
import { type Extra, halley, tracks } from '../data/extended';

const rotation = new Matrix4();
const axes = new Vector3();
export function sampleSmallBody(p: Extra, jd: number, position: Vector3, matrix: Matrix4, inclination = 1) {
  const [e, a, i, node, peri, tp, period] = p.elements!;
  const m = ((jd - tp) * 2 * Math.PI) / period;
  const mean = Math.atan2(Math.sin(m), Math.cos(m));
  let E = e > 0.8 ? Math.sign(mean) * Math.PI : mean;
  for (let j = 0; j < 16; j++) {
    const step = (E - e * Math.sin(E) - mean) / (1 - e * Math.cos(E));
    E -= step;
    if (Math.abs(step) < 1e-11) break;
  }
  // 逆行轨道共面时倾角为 180°，过渡到 0° 会翻转公转方向。
  const flat = i > 90 ? 180 : 0;
  const tilt = flat + (i - flat) * inclination;
  matrix
    .makeRotationY(node * DEG)
    .multiply(rotation.makeRotationX(tilt * DEG))
    .multiply(rotation.makeRotationY(peri * DEG))
    .scale(axes.set(a, a, a * Math.sqrt(1 - e * e)));
  matrix.setPosition(axes.setFromMatrixColumn(matrix, 0).multiplyScalar(-e));
  return position.set(Math.cos(E), 0, -Math.sin(E)).applyMatrix4(matrix);
}

// 在开普勒计算之后单独映射显示距离。压缩视图的近、远日点分别落在
// 水星与金星、海王星与冥王星之间。保持日心方向，让轨道线和彗核共用同一椭圆。
export function placeHalley(position: Vector3, orbit: Matrix4, blend: number) {
  const [e, a] = halley.elements!;
  const q = 28 * Math.pow((a * (1 - e) * AU_TO_UNITS_REAL) / 28, blend);
  const Q = 123 * Math.pow((a * (1 + e) * AU_TO_UNITS_REAL) / 123, blend);
  const major = (Q + q) / 2;
  const minor = Math.sqrt(Q * q);
  const offset = (Q - q) / 2;
  const periDir = axes.setFromMatrixColumn(orbit, 0).normalize();
  const cosNu = position.dot(periDir) / position.length();
  position.setLength((Q * q) / (major + offset * cosNu));
  orbit.setPosition(periDir.multiplyScalar(-offset));
  orbit.scale(axes.set(major / a, major / a, minor / (a * Math.sqrt(1 - e * e))));
}

export function probePosition(id: string, jd: number, out: Vector3) {
  const track = tracks[id];
  const t = Math.max(0, Math.min(track.xyz.length - 1, (jd - track.jd) / 30));
  const k = Math.min(track.xyz.length - 2, Math.floor(t));
  return out.fromArray(track.xyz[k]).lerp(axes.fromArray(track.xyz[k + 1]), t - k);
}
