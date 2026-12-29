import * as THREE from 'three';
import { TAU, mulberry32 } from '../data/bodies';
import { randRange } from '../core/utils';
import { rt } from '../core/state';

const STAR_VERTEX = /* glsl */ `
  uniform float uTime;
  uniform float uPixelRatio;
  attribute float aSize;
  attribute float aPhase;
  attribute vec3 aColor;
  varying vec3 vColor;
  varying float vTwinkle;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    float tw = 0.76 + 0.24 * sin(uTime * (0.42 + aPhase * 0.08) + aPhase * 13.0);
    gl_PointSize = aSize * uPixelRatio * (0.86 + 0.2 * tw);
    vColor = aColor;
    vTwinkle = 0.55 + 0.45 * tw;
  }
`;

const STAR_FRAGMENT = /* glsl */ `
  varying vec3 vColor;
  varying float vTwinkle;
  void main() {
    vec2 c = gl_PointCoord - vec2(0.5);
    float d = length(c);
    float core = 1.0 - smoothstep(0.0, 0.5, d);
    float a = pow(core, 2.4) * vTwinkle;
    gl_FragColor = vec4(vColor * a, 1.0);
  }
`;

/** 星空与星云挂在同一个「天穹组」里，每帧跟随相机，永远位于无限远 */
export function initSkyGroup(): void {
  const group = new THREE.Group();
  group.name = 'sky';
  rt.scene.add(group);
  rt.skyGroup = group;
}

export function updateSky(): void {
  rt.skyGroup.position.copy(rt.camera.position);
}

export function createStars(): void {
  const isSmall = Math.min(window.innerWidth, window.innerHeight) < 700;
  const count = isSmall ? 3600 : 7600;
  const random = mulberry32(6031);
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const sizes = new Float32Array(count);
  const phases = new Float32Array(count);

  const bandNormal = new THREE.Vector3(0.42, 0.86, -0.32).normalize();
  const bandU = new THREE.Vector3(0.82, 0, 0.57).normalize();
  bandU.addScaledVector(bandNormal, -bandU.dot(bandNormal)).normalize();
  const bandV = new THREE.Vector3().crossVectors(bandNormal, bandU).normalize();

  const color = new THREE.Color();
  const dir = new THREE.Vector3();

  for (let i = 0; i < count; i++) {
    if (random() < 0.4) {
      const phi = random() * TAU;
      const off = (random() + random() + random() + random() - 2) * 0.085;
      dir.set(0, 0, 0)
        .addScaledVector(bandU, Math.cos(phi))
        .addScaledVector(bandV, Math.sin(phi))
        .addScaledVector(bandNormal, off)
        .normalize();
    } else {
      const z = random() * 2 - 1;
      const a = random() * TAU;
      const r = Math.sqrt(Math.max(0, 1 - z * z));
      dir.set(r * Math.cos(a), z, r * Math.sin(a));
    }

    const radius = randRange(random, 3200, 4400);
    positions[i * 3] = dir.x * radius;
    positions[i * 3 + 1] = dir.y * radius;
    positions[i * 3 + 2] = dir.z * radius;

    const roll = random();
    const hue = roll < 0.62 ? 0.58 + random() * 0.07 : roll < 0.86 ? 0.09 + random() * 0.05 : 0.52 + random() * 0.1;
    const sat = roll < 0.62 ? 0.16 + random() * 0.32 : 0.28 + random() * 0.34;
    const light = 0.72 + random() * 0.24;
    color.setHSL(hue, sat, light);
    colors[i * 3] = color.r;
    colors[i * 3 + 1] = color.g;
    colors[i * 3 + 2] = color.b;

    sizes[i] = 0.72 + Math.pow(random(), 3.4) * 2.9;
    phases[i] = random() * TAU;
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
  geometry.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
  geometry.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));

  const starMaterial = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uPixelRatio: { value: rt.renderer.getPixelRatio() },
    },
    vertexShader: STAR_VERTEX,
    fragmentShader: STAR_FRAGMENT,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending: THREE.AdditiveBlending,
  });

  const stars = new THREE.Points(geometry, starMaterial);
  stars.frustumCulled = false;
  stars.renderOrder = -100;
  rt.skyGroup.add(stars);
  rt.starMaterial = starMaterial;
}

const NEBULA_VERTEX = /* glsl */ `
  varying vec3 vDir;
  void main() {
    vDir = normalize(mat3(modelMatrix) * position);
    gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0);
  }
`;

const NEBULA_FRAGMENT = /* glsl */ `
  uniform vec3 uBandNormal;
  varying vec3 vDir;

  float hash31(vec3 p) {
    p = fract(p * 0.3183099 + vec3(0.1, 0.2, 0.3));
    p *= 17.0;
    return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
  }
  float vnoise(vec3 p) {
    vec3 i = floor(p);
    vec3 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float n000 = hash31(i);
    float n100 = hash31(i + vec3(1.0, 0.0, 0.0));
    float n010 = hash31(i + vec3(0.0, 1.0, 0.0));
    float n110 = hash31(i + vec3(1.0, 1.0, 0.0));
    float n001 = hash31(i + vec3(0.0, 0.0, 1.0));
    float n101 = hash31(i + vec3(1.0, 0.0, 1.0));
    float n011 = hash31(i + vec3(0.0, 1.0, 1.0));
    float n111 = hash31(i + vec3(1.0, 1.0, 1.0));
    return mix(
      mix(mix(n000, n100, f.x), mix(n010, n110, f.x), f.y),
      mix(mix(n001, n101, f.x), mix(n011, n111, f.x), f.y),
      f.z
    );
  }
  float fbm(vec3 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 5; i++) {
      v += a * vnoise(p);
      p = p * 2.03 + vec3(13.1, 7.7, 5.3);
      a *= 0.5;
    }
    return v;
  }

  void main() {
    vec3 d = normalize(vDir);
    float lat = dot(d, uBandNormal);
    float band = exp(-lat * lat * 22.0);
    float halo = exp(-lat * lat * 5.5);

    vec3 q = d * 2.4;
    float n1 = fbm(q * 1.6 + 3.0);
    float n2 = fbm(q * 3.1 + 17.0);
    float clouds = smoothstep(0.34, 0.86, n1) * 0.72 + smoothstep(0.44, 0.9, n2) * 0.28;
    float dust = smoothstep(0.52, 0.92, fbm(q * 5.2 + 41.0));

    vec3 cool = vec3(0.26, 0.42, 0.86);
    vec3 violet = vec3(0.58, 0.40, 0.84);
    vec3 warm = vec3(0.92, 0.62, 0.34);
    vec3 col = mix(cool, violet, clamp(n2 * 1.25, 0.0, 1.0));
    col = mix(col, warm, dust * 0.55);

    // 用与星点同向的大圆构造银河，尘带在星云内部留下不规则的暗隙。
    float ridge = lat + .038 * (n1 - .5) + .009 * sin(18. * d.x);
    float spine = exp(-ridge * ridge * 145.);
    float lane = exp(-pow(abs(ridge + .032 * (n2 - .5)) * 52., 2.));
    float knots = smoothstep(.32,.76,vnoise(q * 15. + 8.));
    float intensity = (band * .6 + halo * .13) * clouds;
    vec3 outc = col * intensity * .12;
    vec3 starlight = mix(vec3(.47,.61,.89), vec3(1.,.79,.60), smoothstep(.34,.72,n1));
    outc += starlight * spine * (.026 + .095 * knots) * (.42 + clouds);
    outc *= 1. - .78 * lane * smoothstep(.22,.62,n2);

    // 轻微抖动，避免 8 位输出出现色带
    float dither = (hash31(vec3(gl_FragCoord.xy, 1.0)) - 0.5) * (1.6 / 255.0);
    gl_FragColor = vec4(max(outc + dither, 0.0), 1.0);
  }
`;

export function createNebula(): void {
  const geo = new THREE.SphereGeometry(5600, 48, 32);
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uBandNormal: { value: new THREE.Vector3(0.42, 0.86, -0.32).normalize() },
    },
    vertexShader: NEBULA_VERTEX,
    fragmentShader: NEBULA_FRAGMENT,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    side: THREE.BackSide,
    blending: THREE.AdditiveBlending,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.rotation.set(0.15, 0.6, 0.2);
  mesh.renderOrder = -200;
  mesh.frustumCulled = false;
  rt.skyGroup.add(mesh);
}
