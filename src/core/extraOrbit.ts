import { Matrix4, Vector3 } from 'three';
import { DEG } from './constants';
import { type Extra, tracks } from '../data/extended';

const rotation = new Matrix4();
const axes = new Vector3();
export function sampleSmallBody(p: Extra, jd: number, position: Vector3, matrix: Matrix4) {
  const [e, a, i, node, peri, tp, period] = p.elements!;
  const m = ((jd - tp) * 2 * Math.PI) / period;
  const mean = Math.atan2(Math.sin(m), Math.cos(m));
  let E = e > 0.8 ? Math.sign(mean) * Math.PI : mean;
  for (let j = 0; j < 16; j++) {
    const step = (E - e * Math.sin(E) - mean) / (1 - e * Math.cos(E));
    E -= step;
    if (Math.abs(step) < 1e-11) break;
  }
  matrix
    .makeRotationY(node * DEG)
    .multiply(rotation.makeRotationX(i * DEG))
    .multiply(rotation.makeRotationY(peri * DEG))
    .scale(axes.set(a, a, a * Math.sqrt(1 - e * e)));
  matrix.setPosition(axes.setFromMatrixColumn(matrix, 0).multiplyScalar(-e));
  return position.set(Math.cos(E), 0, -Math.sin(E)).applyMatrix4(matrix);
}
export function probePosition(id: string, jd: number, out: Vector3) {
  const track = tracks[id];
  const t = Math.max(0, Math.min(track.xyz.length - 1, (jd - track.jd) / 30));
  const k = Math.min(track.xyz.length - 2, Math.floor(t));
  return out.fromArray(track.xyz[k]).lerp(axes.fromArray(track.xyz[k + 1]), t - k);
}
