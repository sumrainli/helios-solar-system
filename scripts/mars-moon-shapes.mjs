// 运行 node scripts/mars-moon-shapes.mjs 从项目内 NASA GLB 重建首屏轮廓。
// 仅采样几何体，不解码内嵌贴图。采样方向与 Three.js SphereGeometry 的 UV 网格一致。
import { readFileSync, writeFileSync } from 'node:fs';
import { Box3, BufferAttribute, BufferGeometry, DoubleSide, Mesh, MeshBasicMaterial, Raycaster, SphereGeometry, Vector3 } from 'three';

const width = 40, height = 28;
const grid = new SphereGeometry(1, width, height).getAttribute('position');
function sample(id) {
  const file = readFileSync(new URL(`../public/models/${id}.glb`, import.meta.url));
  const end = 20 + file.readUInt32LE(12);
  const gltf = JSON.parse(file.subarray(20, end).toString());
  const primitive = gltf.meshes[0].primitives[0];
  function attribute(index, Type, size, code) {
    const a = gltf.accessors[index];
    const view = gltf.bufferViews[a.bufferView];
    if (a.componentType !== code || view.byteStride) throw Error('Unexpected GLB layout');
    const offset = file.byteOffset + end + 8 + (view.byteOffset || 0) + (a.byteOffset || 0);
    return new BufferAttribute(new Type(file.buffer, offset, a.count * size), size);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', attribute(primitive.attributes.POSITION, Float32Array, 3, 5126));
  geometry.setIndex(attribute(primitive.indices, Uint16Array, 1, 5123));
  const mesh = new Mesh(geometry, new MeshBasicMaterial({side: DoubleSide}));
  const bounds = new Box3().setFromObject(mesh);
  const size = bounds.getSize(new Vector3());
  const radius = (size.x + size.y + size.z) / 6;
  const ray = new Raycaster();
  bounds.getCenter(ray.ray.origin);
  const rows = [];
  for (let y = 0; y <= height; y++) {
    const row = [];
    for (let x = 0; x < width; x++) {
      ray.ray.direction.fromBufferAttribute(grid, y * (width + 1) + x).normalize();
      const hit = ray.intersectObject(mesh, false)[0];
      if (!hit) throw Error(`Missing surface: ${id} at ${x},${y}`);
      row.push(Math.round(hit.distance / radius * 1000));
    }
    rows.push(row);
  }
  return rows;
}
const shapes = { phobos: sample('phobos'), deimos: sample('deimos') };
writeFileSync(new URL('../src/data/marsMoonShapes.json', import.meta.url), JSON.stringify(shapes) + '\n');
