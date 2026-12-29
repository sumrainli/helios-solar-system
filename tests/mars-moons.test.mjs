import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { Vector3 } from 'three';
import { marsMoonGeometry } from '../src/scene/marsMoons.ts';

for (const id of ['phobos', 'deimos']) {
  test(`${id} 轻量轮廓与 NASA 模型各轴尺寸一致`, () => {
    const file = readFileSync(new URL(`../public/models/${id}.glb`, import.meta.url));
    const gltf = JSON.parse(file.subarray(20, 20 + file.readUInt32LE(12)).toString());
    const { min, max } = gltf.accessors[gltf.meshes[0].primitives[0].attributes.POSITION];
    const size = new Vector3(...max).sub(new Vector3(...min));
    size.divideScalar((size.x + size.y + size.z) / 6);
    const geometry = marsMoonGeometry(id);
    geometry.computeBoundingBox();
    const actual = geometry.boundingBox.getSize(new Vector3());
    for (const axis of ['x', 'y', 'z']) assert.ok(Math.abs(actual[axis] / size[axis] - 1) < 0.02);
    const normals = geometry.getAttribute('normal');
    for (let i = 0; i < normals.count; i++) {
      assert.ok(Math.abs(new Vector3().fromBufferAttribute(normals, i).length() - 1) < 1e-5);
    }
  });
}

test('其余卫星继续使用原有网格', () => assert.equal(marsMoonGeometry('moon'), null));
