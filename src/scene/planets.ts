import { createBelts } from './belts';
import { CLOUD_RADIUS, cloudShadows, jupiterWinds } from './weather';
import { earthAtmosphere, lightEarth, lightSaturn, RING_INNER, RING_OUTER } from './lighting';
import { marsMoonGeometry } from './marsMoons';
import { addSurfaceDetail } from './coverage';
import * as THREE from 'three';
import { PLANETS, type PlanetData } from '../data/bodies';
import { DEG } from '../core/constants';
import { allBodies, moonObjects, orbitSunUniforms, planetObjects, pickables, rt, state } from '../core/state';
import { orbitRadiusFor, visualRadiusForMoon, visualRadiusForPlanet } from '../core/scale';
import { createLabel } from '../ui/labels';
import { createNebula, createStars, initSkyGroup } from './sky';
import { buildSun } from './sun';
import type { MoonBody, PlanetBody } from '../types';

// 轨道线：参与深度测试（被行星、太阳本体正常遮挡），
// 只有落在太阳圆面内、且通过深度测试的那一段（即挡在太阳前面的近半圈）才提亮，
// 这样近处的轨道线在太阳亮面上看得清，太阳背后那半圈仍然被太阳遮住。
const ORBIT_VERTEX = /* glsl */ `
  varying vec3 vViewPos;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vViewPos = mv.xyz;
    gl_Position = projectionMatrix * mv;
  }
`;

const ORBIT_FRAGMENT = /* glsl */ `
  uniform vec3 uColor;
  uniform float uOpacity;
  uniform float uOverview;
  uniform vec3 uHiColor;
  uniform float uHiOpacity;
  uniform vec3 uSunView;
  uniform float uSunR;
  varying vec3 vViewPos;
  void main() {
    vec3 dir = normalize(vViewPos);
    float proj = dot(uSunView, dir);
    float onSun = 0.0;
    if (proj > 0.0) {
      float d = length(uSunView - dir * proj);
      // 圆面内保持提亮，出太阳边缘后再柔和衰减一段，避免亮暗切换生硬
      onSun = 1.0 - smoothstep(uSunR * 0.82, uSunR * 1.35, d);
    }
    vec3 col = mix(uColor, uHiColor, onSun);
    gl_FragColor = vec4(col, mix(uOpacity, uHiOpacity, onSun) * uOverview);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

function planetMaterial(planet: PlanetData): THREE.MeshStandardMaterial {
  const rough: Record<string, number> = {
    mercury: 0.96,
    venus: 1.0,
    earth: 0.72,
    mars: 0.96,
    jupiter: 1.0,
    saturn: 1.0,
    uranus: 1.0,
    neptune: 1.0,
  };
  const map = rt.textures[planet.id] || null;
  return new THREE.MeshStandardMaterial({
    map,
    color: map ? 0xffffff : planet.color,
    roughness: rough[planet.id] ?? 0.9,
    metalness: 0.0,
  });
}

function createAtmosphere(planet: PlanetData, visualRadius: number, tint: string): THREE.Mesh | null {
  if (planet.id === 'earth') return earthAtmosphere(visualRadius);
  const strength: Record<string, number> = {
    mercury: 0,
    venus: 0.85,
    mars: 0.24,
    jupiter: 0.48,
    saturn: 0.42,
    uranus: 0.8,
    neptune: 0.9,
  };
  const s = strength[planet.id] ?? 0;
  if (s <= 0) return null;

  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(tint) },
      uStrength: { value: s },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldNormal;
      varying vec3 vWorldPos;
      void main() {
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uStrength;
      varying vec3 vWorldNormal;
      varying vec3 vWorldPos;
      void main() {
        vec3 N = normalize(vWorldNormal);
        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 L = normalize(-vWorldPos);
        float rim = pow(1.0 - abs(dot(N, V)), 2.7);
        float lit = smoothstep(-0.38, 0.52, dot(N, L));
        vec3 col = uColor * rim * lit * uStrength;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    side: THREE.BackSide,
    depthWrite: false,
  });

  const scale = 1.03;
  const mesh = new THREE.Mesh(rt.sphereHigh, mat);
  mesh.scale.setScalar(visualRadius * scale);
  mesh.renderOrder = 1;
  return mesh;
}

function buildSaturnRing(visualRadius: number) {
  const ringTex = rt.textures.saturnRing;
  const inner = visualRadius * RING_INNER;
  const outer = visualRadius * RING_OUTER;
  const geo = new THREE.RingGeometry(inner, outer, 180, 4);
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const r = v.length();
    const t = Math.max(0, Math.min(1, (r - inner) / (outer - inner)));
    uv.setXY(i, t, 0.5);
  }
  uv.needsUpdate = true;
  const mat = new THREE.MeshBasicMaterial({
    map: ringTex,
    visible: !!ringTex,
    transparent: true,
    opacity: 0.97,
    side: THREE.DoubleSide,
    depthWrite: false,
    toneMapped: true,
  });
  const ring = new THREE.Mesh(geo, mat);
  ring.rotation.x = -Math.PI / 2;
  ring.renderOrder = 1;
  return ring;
}

export function buildPlanet(planet: PlanetData, extra = false): PlanetBody {
  const visualR = visualRadiusForPlanet(planet);
  const system = new THREE.Group();
  rt.scene.add(system);

  const tiltGroup = new THREE.Group();
  tiltGroup.rotation.z = planet.tiltDeg * DEG;
  system.add(tiltGroup);

  const mesh = new THREE.Mesh(rt.sphereHigh, planetMaterial(planet));
  addSurfaceDetail(mesh.material, planet.id);
  if (planet.id === 'jupiter') jupiterWinds(mesh.material);
  mesh.scale.setScalar(visualR);
  tiltGroup.add(mesh);

  let clouds: THREE.Mesh | null = null;
  if (planet.id === 'earth') {
    lightEarth(mesh.material);
    const cloudMat = new THREE.MeshStandardMaterial({
      map: rt.textures.earthClouds,
      visible: !!rt.textures.earthClouds,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
      roughness: 1,
      metalness: 0,
    });
    const shell = new THREE.Mesh(rt.sphereHigh, cloudMat);
    cloudShadows(mesh.material, mesh, shell);
    clouds = shell;
    clouds.scale.setScalar(visualR * CLOUD_RADIUS);
    clouds.renderOrder = 0;
    tiltGroup.add(clouds);
  }

  const atmo = createAtmosphere(planet, visualR, planet.glow);
  if (atmo) tiltGroup.add(atmo);

  let ring: THREE.Mesh | null = null;
  if (planet.id === 'saturn') {
    const bands = buildSaturnRing(visualR);
    lightSaturn(mesh.material, bands.material, visualR);
    ring = bands;
    tiltGroup.add(ring);
  }

  const pick = new THREE.Mesh(
    rt.pickSphereGeometry,
    new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false })
  );
  pick.scale.setScalar(Math.max(visualR * 1.25, 0.34));
  pick.userData.bodyId = planet.id;
  system.add(pick);
  pickables.push(pick);

  const orbitRadius = orbitRadiusFor(planet);
  const baseColor = new THREE.Color(planet.color);

  // 轨道线：正常参与深度测试（行星、太阳本体都会挡住它）；
  // 挡在太阳前面的那段落在圆面上会自动提亮，背后那半圈仍被太阳遮住
  const orbitMat = new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: baseColor },
      uOpacity: { value: 0.26 },
      uHiColor: { value: baseColor.clone().lerp(new THREE.Color('#fff4dc'), 0.55) },
      uHiOpacity: { value: 0.7 },
      uOverview: orbitSunUniforms.uOverview,
      uSunView: orbitSunUniforms.uSunView,
      uSunR: orbitSunUniforms.uSunR,
    },
    vertexShader: ORBIT_VERTEX,
    fragmentShader: ORBIT_FRAGMENT,
    transparent: true,
    depthWrite: false,
    depthTest: true,
  });
  const orbitLine = new THREE.LineLoop(rt.planetOrbitUnitGeometry, orbitMat);
  orbitLine.matrixAutoUpdate = false; // 由 sampleOrbit 写入完整的轨道变换
  orbitLine.renderOrder = -5;
  rt.scene.add(orbitLine);


  const body: PlanetBody = {
    type: 'planet',
    id: planet.id,
    kind: 'planet',
    parentId: null,
    data: planet,
    labelText: planet.name,
    visualRadius: visualR,
    baseVisualRadius: visualR,
    system,
    tiltGroup,
    mesh,
    clouds,
    ring,
    atmo,
    hires: null,
    orbitLine,
    orbitMat,
    orbitRadius,
    pick,
    worldPos: new THREE.Vector3(),
    prevWorldPos: new THREE.Vector3(),
    moons: [],
    moonPlane: new THREE.Group(),
  };

  allBodies.set(planet.id, body);
  planetObjects.set(planet.id, body);

  // 卫星大致沿行星赤道面公转（月球的轨道更接近黄道面）
  const moonPlane = new THREE.Group();
  const planeTilt = planet.id === 'earth' ? 5.1 : planet.tiltDeg;
  moonPlane.rotation.z = planeTilt * DEG;
  if (planet.id === 'earth') moonPlane.rotation.x = 0.08;
  system.add(moonPlane);
  body.moonPlane = moonPlane;

  planet.moons.forEach((moonData) => {
    const moonR = visualRadiusForMoon(planet, moonData);
    const moonOrbitR = moonData.orbitFactor * visualR;

    const marker = new THREE.Group();
    marker.rotation.y = moonData.phaseDeg * DEG;
    moonPlane.add(marker);

    const mat = new THREE.MeshStandardMaterial({
      color: moonData.color,
      roughness: 0.95,
      metalness: 0,
    });
    const moonMesh = new THREE.Mesh(marsMoonGeometry(moonData.id) ?? rt.sphereMid, mat);
    moonMesh.scale.setScalar(moonR);
    moonMesh.position.x = moonOrbitR;
    marker.add(moonMesh);

    const moonOrbitMat = new THREE.LineBasicMaterial({
      color: new THREE.Color(moonData.color),
      transparent: true,
      opacity: 0.27,
      depthWrite: false,
    });
    const moonOrbitLine = new THREE.LineLoop(rt.moonOrbitUnitGeometry, moonOrbitMat);
    moonOrbitLine.scale.setScalar(moonOrbitR);
    moonOrbitLine.visible = false;
    moonOrbitLine.renderOrder = -4;
    moonPlane.add(moonOrbitLine);

    const moonPick = new THREE.Mesh(
      rt.pickSphereGeometry,
      new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false })
    );
    moonPick.scale.setScalar(Math.max(moonR * 1.9, 0.11));
    moonPick.position.x = moonOrbitR;
    moonPick.userData.bodyId = moonData.id;
    marker.add(moonPick);
    pickables.push(moonPick);

    const moonBody: MoonBody = {
      type: 'moon',
      id: moonData.id,
      kind: 'moon',
      parentId: planet.id,
      parent: body,
      data: moonData,
      labelText: moonData.name.split(' · ')[0],
      visualRadius: moonR,
      orbitRadius: moonOrbitR,
      phaseDeg: moonData.phaseDeg,
      marker,
      mesh: moonMesh,
      orbitLine: moonOrbitLine,
      orbitMat: moonOrbitMat,
      worldPos: new THREE.Vector3(),
      prevWorldPos: new THREE.Vector3(),
    };

    allBodies.set(moonData.id, moonBody);
    moonObjects.set(moonData.id, moonBody);
    body.moons.push(moonBody);
  });

  if (!extra) createLabel(body);
  body.moons.forEach((moonBody) => createLabel(moonBody));
  return body;
}

export function buildSolarSystem(): void {
  buildSun();
  PLANETS.forEach(p=>buildPlanet(p));
  if (rt.sunBody) createLabel(rt.sunBody);
  initSkyGroup();
  createStars();
  createNebula();
  createBelts();
}
