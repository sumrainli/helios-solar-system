import * as T from 'three';
import { extras, HALLEY_ACCENT, tracks, type Extra } from '../data/extended';
import { mulberry32 } from '../data/bodies';
import { placeHalley, sampleSmallBody, probePosition } from '../core/extraOrbit';
import { markedBodies, state, planetObjects, dom } from '../core/state';
import { AU_TO_UNITS_REAL } from '../core/constants';
import { planetSizeBoost } from '../core/scale';
import { buildPlanet } from './planets';
import type { PlanetBody } from '../types';

function craft(id: string, root: T.Mesh) {
  root.material = new T.MeshBasicMaterial({ visible: false });
  const silver = 0xbfc7d3,
    gold = 0xeab459,
    panel = 0x183b74;
  function part(geo: T.BufferGeometry, c: number, x = 0, y = 0, z = 0) {
    const mesh = new T.Mesh(
      geo,
      new T.MeshStandardMaterial({
        color: c,
        emissive: c,
        emissiveIntensity: 0.1,
        roughness: 0.48,
        metalness: 0.28,
        side: T.DoubleSide,
      })
    );
    mesh.position.set(x, y, z);
    root.add(mesh);
    return mesh;
  }
  function box(x: number, y: number, z: number, w: number, h: number, d: number, c: number) {
    return part(new T.BoxGeometry(w, h, d), c, x, y, z);
  }
  if (id === 'iss') {
    box(0, 0, 0, 2.5, 0.06, 0.08, silver);
    for (const side of [-1, 1]) {
      for (const x of [0.69, 0.9, 1.11, 1.32]) {
        for (const sign of [-1, 1]) {
          box(x * side, sign * 0.39, 0, 0.175, 0.64, 0.025, gold);
          for (let k = 0; k < 8; k++)
            box(x * side, sign * (0.115 + k * 0.078), 0.015, 0.165, 0.072, 0.01, panel);
        }
      }
      box(0.37 * side, 0, 0, 0.36, 0.5, 0.04, silver);
    }
    for (let i = -2; i <= 2; i++)
      part(new T.CylinderGeometry(0.105, 0.105, 0.22, 16), silver, 0, 0, i * 0.25).rotation.x = Math.PI / 2;
    for (const side of [-1, 1])
      part(new T.CylinderGeometry(0.08, 0.08, 0.4, 16), silver, side * 0.23, 0, 0.25).rotation.z = Math.PI / 2;
    root.rotation.set(0.45, 0.28, 0.22);
  } else if (id === 'webb') {
    for (let i = 0; i < 5; i++) {
      const sheet = part(new T.OctahedronGeometry(1), i % 2 ? 0x988daa : silver, 0, -0.55 + i * 0.035, 0);
      sheet.scale.set(1.24, 0.01, 0.86);
    }
    for (let i = -2; i <= 2; i++)
      for (let j = -2; j <= 2; j++) {
        if (Math.abs(i + j) > 2 || (!i && !j)) continue;
        const hex = part(
          new T.CylinderGeometry(0.142, 0.142, 0.045, 6),
          gold,
          i * 0.219,
          0.24 + (j + i / 2) * 0.253,
          -0.17
        );
        hex.rotation.set(Math.PI / 2, Math.PI / 6, 0);
      }
    box(0, -0.24, -0.23, 0.2, 0.55, 0.13, 0x434858);
    part(new T.CylinderGeometry(0.055, 0.055, 0.05, 12), silver, 0, 0.24, 0.49).rotation.x = Math.PI / 2;
    for (const x of [-1, 1])
      box(x * 0.14, 0.02, 0.15, 0.014, 0.86, 0.014, silver).rotation.set(0.95, 0, x * 0.34);
    root.rotation.x = 0.31;
  } else {
    const nh = id === 'horizons';
    box(0, 0, -0.12, 0.63, 0.43, 0.43, nh ? gold : 0x53565d);
    const dish = part(new T.SphereGeometry(1, 40, 16, 0, Math.PI * 2, 0, 0.92), silver, 0, 0, 0.6);
    dish.scale.set(0.83, 0.49, 0.83);
    dish.rotation.x = -Math.PI / 2;
    part(new T.CylinderGeometry(0.022, 0.022, 0.42), silver, 0, 0, 0.3).rotation.x = Math.PI / 2;
    part(new T.SphereGeometry(0.063), gold, 0, 0, 0.52);
    box(-0.69, 0, -0.16, 0.83, 0.07, 0.07, silver);
    for (let i = 0; i < 10; i++)
      part(new T.CylinderGeometry(0.12, 0.12, 0.024, 12), 0x55545a, -0.69 - i * 0.045, 0, -0.16).rotation.z =
        Math.PI / 2;
    box(0.72, 0.04, -0.2, 1.05, 0.045, 0.045, gold);
    if (!nh)
      for (const side of [-1, 1])
        box(0.33 * side, -0.51, -0.24, 0.012, 1.23, 0.012, silver).rotation.z = side * 0.6;
    box(1.18, 0.04, -0.2, 0.21, 0.24, 0.22, 0x828990);
    root.rotation.set(0.35, -0.6, 0.24);
  }
}

function terrain(root: T.Mesh, p: Extra, seed: number) {
  const random = mulberry32(seed + 38);
  const geo = new T.SphereGeometry(1, 96, 64);
  const attr = geo.attributes.position;
  const colors: number[] = [];
  const c = new T.Color(p.color);
  const axis =
    p.id === 'haumea'
      ? [1.38, 0.71, 1.02]
      : p.id === 'eros'
        ? [1.7, 0.67, 0.88]
        : p.id === 'halley'
          ? [1.45, 0.8, 0.88]
          : [1, 1, 1];
  const irregular = p.category === '小行星' || p.id === 'halley';
  const craters = Array.from({ length: 75 }, () => ({
    center: new T.Vector3().setFromSphericalCoords(1, Math.acos(random() * 2 - 1), random() * 6.28),
    r: 0.04 + 0.21 * random() ** 3,
  }));
  const v = new T.Vector3();
  for (let i = 0; i < attr.count; i++) {
    v.fromBufferAttribute(attr, i);
    const { x, y, z } = v;
    const n =
      Math.sin(5 * x + seed + 2 * z) * Math.sin(5 * y + 2 * z + x) +
      0.26 * Math.cos(9 * z + 5 * x) * Math.sin(8 * y + z) +
      0.045 * Math.cos(37 * z + 31 * x + 23 * y);
    let h = 0;
    for (const { center, r } of craters) {
      const d = v.distanceTo(center) / r;
      if (d < 1.2) h += r * (d < 0.85 ? d * d - 0.72 : 0.2 * Math.sin((d - 0.85) * 9));
    }
    const l = (irregular ? 0.115 : 0.008) * n + (irregular ? 0.35 : 0.09) * h;
    attr.setXYZ(i, x * axis[0] * (1 + l), y * axis[1] * (1 + l), z * axis[2] * (1 + l));
    const f = Math.max(0.25, 0.85 + n * 0.16 + h + random() * 0.12);
    colors.push(c.r * f, c.g * f, c.b * f);
  }
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  root.geometry = geo;
  root.material = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 });
}
let tail: T.Points<T.BufferGeometry, T.PointsMaterial>;
const bodies: PlanetBody[] = [];
export function buildExtended() {
  extras.forEach((p, i) => {
    const body = buildPlanet(p, true);
    body.kind = p.craft ? 'craft' : 'natural';
    body.system.visible = body.orbitLine.visible = false;
    if (p.craft) craft(p.id, body.mesh);
    else terrain(body.mesh, p, i);
    bodies.push(body);
    if (p.id === 'halley') {
      body.orbitMat.uniforms.uColor.value.set(HALLEY_ACCENT);
      body.orbitMat.uniforms.uOpacity.value = 0.38;
      const rand = mulberry32(1986),
        positions: number[] = [];
      for (let k = 0; k < 20000; k++) {
        const t = rand() ** 2,
          a = rand() * 6.283,
          r = (0.011 + 0.083 * Math.sqrt(t)) * rand() ** 1.2;
        const dust = k % 3 !== 0;
        const width = dust ? r : r * 0.32;
        positions.push(Math.cos(a) * width + (dust ? 0.10 * t * t : 0), Math.sin(a) * width, t);
      }
      const geometry = new T.BufferGeometry();
      geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
      const mist = document.createElement('canvas');
      mist.width = mist.height = 64;
      const ctx = mist.getContext('2d')!;
      const halo = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
      halo.addColorStop(0, '#fff');
      halo.addColorStop(0.28, '#ffffff65');
      halo.addColorStop(1, '#ffffff00');
      ctx.fillStyle = halo;
      ctx.fillRect(0, 0, 64, 64);
      tail = new T.Points(
        geometry,
        new T.PointsMaterial({
          map: new T.CanvasTexture(mist),
          color: HALLEY_ACCENT,
          size: 0.29,
          transparent: true,
          depthWrite: false,
          blending: T.AdditiveBlending,
        })
      );
      body.system.add(tail);
    }
  });
}

const orbit = new T.Matrix4(),
  dir = new T.Vector3(0, 0, 1);
export function updateExtended(days: number, shape: { inc: number; ecc: number }) {
  const jd = days + 2451545;
  for (const obj of bodies) {
    const p = obj.data as Extra;
    const visiting = obj === state.focus || obj === state.departing || obj === state.flying?.source;
    const inScene = p.id === 'halley' || visiting;
    obj.system.visible = inScene || markedBodies.has(obj.id);
    obj.orbitLine.visible = !!p.elements && inScene && (!state.immersive || state.photoOrbits);
    obj.prevWorldPos.copy(obj.worldPos);
    const pos = obj.system.position;
    const track = tracks[p.id];
    let note = '';
    if (p.elements || track) {
      if (track) probePosition(p.id, jd, pos);
      else sampleSmallBody(p, jd, pos, orbit, p.id === 'halley' ? shape.inc : 1);
      // 距离读数和彗尾活动使用简化显示前的日心距离。
      const au = pos.length();
      if (p.id === 'halley') {
        placeHalley(pos, orbit, state.scaleBlend, shape.ecc);
        obj.orbitLine.matrix.copy(orbit);
      } else {
        const compactScale = track ? (37 + 28 * Math.log(1 + au)) / au : Math.min(165, 36 * Math.sqrt(p.au)) / p.au;
        const scale = compactScale ** (1 - state.scaleBlend) * AU_TO_UNITS_REAL ** state.scaleBlend;
        pos.multiplyScalar(scale);
        if (obj.orbitLine.visible) obj.orbitLine.matrix.makeScale(scale, scale, scale).multiply(orbit);
      }
      if (obj.orbitLine.visible) obj.orbitLine.matrixWorldNeedsUpdate = true;
      if (track && (jd < track.jd || jd > track.jd + 30 * (track.xyz.length - 1)))
        note = '超出采样期，显示最近端点 · ';
      note += `距太阳 ${au.toFixed(3)} AU`;
      if (p.id === 'halley') {
        if (!state.useEcc) note = `圆轨道示意 · ${note}（按椭圆轨道估算）`;
        const activity = Math.min(1, 1.5 / au) ** 2 * (1 - T.MathUtils.smoothstep(au, 4, 6));
        tail.visible = activity > 0;
        obj.cometActivity = activity;
        tail.material.opacity = 0.036 * activity;
        tail.scale.setScalar(1 + 22 * activity);
        tail.quaternion.setFromUnitVectors(dir, obj.worldPos.copy(pos).normalize());
      }
    } else {
      const earth = planetObjects.get('earth')!.worldPos;
      if (p.id === 'iss') {
        const a = ((days * 1440) / 92) * Math.PI * 2;
        pos.set(1.9 * Math.cos(a), 1.49 * Math.sin(a), -1.18 * Math.sin(a)).add(earth);
      } else {
        const a = (days / 182) * Math.PI * 2;
        pos
          .copy(earth)
          .normalize()
          .multiplyScalar(earth.length() + 8);
        pos.y += 0.95 * Math.sin(a);
        pos.z += 0.8 * Math.cos(a);
      }
      note = '示意轨道 · 非实时位置';
    }
    if (!p.craft) obj.mesh.rotation.y = (days * 6.283185307) / (p.rotationDays || 2.2);
    const boost = planetSizeBoost(p);
    obj.tiltGroup.scale.setScalar(boost);
    obj.visualRadius = obj.baseVisualRadius * boost;
    obj.worldPos.copy(pos);
    if (state.focus === obj && dom.detailFoot.textContent !== note) dom.detailFoot.textContent = note;
  }
}
