import * as THREE from 'three';
import shapes from '../data/marsMoonShapes.json' with { type: 'json' };

// 与完整 GLB 共用中心、朝向和平均半径。半径样本以千分之一为单位。
export function marsMoonGeometry(id: string): THREE.SphereGeometry | null {
  if (id !== 'phobos' && id !== 'deimos') return null;
  const rows = shapes[id];
  const width = rows[0].length;
  const height = rows.length - 1;
  const geometry = new THREE.SphereGeometry(1, width, height);
  const position = geometry.getAttribute('position');
  const v = new THREE.Vector3();
  for (let y = 0; y <= height; y++) {
    for (let x = 0; x <= width; x++) {
      const i = y * (width + 1) + x;
      v.fromBufferAttribute(position, i).multiplyScalar(rows[y][x % width] / 1000);
      position.setXYZ(i, v.x, v.y, v.z);
    }
  }
  geometry.computeVertexNormals();
  // UV 在经度接缝和两极分开，光照法线仍应连续。
  const normal = geometry.getAttribute('normal');
  const sum = new THREE.Vector3();
  for (let y = 0; y <= height; y++) {
    const start = y * (width + 1);
    const step = y === 0 || y === height ? 1 : width;
    sum.setScalar(0);
    for (let i = start; i <= start + width; i += step) sum.add(v.fromBufferAttribute(normal, i));
    sum.normalize();
    for (let i = start; i <= start + width; i += step) normal.setXYZ(i, sum.x, sum.y, sum.z);
  }
  return geometry;
}
