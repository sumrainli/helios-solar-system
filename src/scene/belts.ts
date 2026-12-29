import * as THREE from 'three';
import { mulberry32, TAU } from '../data/bodies';
import { AU_TO_UNITS_REAL } from '../core/constants';
import { orbitSunUniforms, rt, state } from '../core/state';

// 示意粒子，不对应具体天体星历。粒子的公转周期按 1 AU 为一年计算。
// 日心距离在压缩与线性模式间采用和行星相同的指数插值。
export function beltSamples(mainCount: number, outerCount: number): Float32Array {
  const rand = mulberry32(99014);
  const data = new Float32Array((mainCount + outerCount) * 4);
  for (let i = 0; i < mainCount + outerCount; i++) {
    const outer = i >= mainCount;
    const u = .6 * rand() + .4 * rand();
    const au = outer ? 32 + u * 17 : 2.1 + 1.18 * u;
    const compact = outer ? 116 + u * 29 : 51 + u * 7.5;
    const tilt = (rand() + rand() + rand() - 1.5) * (outer ? .13 : .077);
    data.set([au, compact, tilt, rand() * TAU], i * 4);
  }
  return data;
}

let field: THREE.Points | undefined;
const epochDays = { value: 0 };
export function updateBelts(days: number): void {
  epochDays.value = days;
  if (field) field.visible = orbitSunUniforms.uOverview.value > 0;
}

export function createBelts(): void {
  const small = Math.min(window.innerWidth, window.innerHeight) < 700 || navigator.hardwareConcurrency <= 4;
  const samples = small ? beltSamples(2200, 2300) : beltSamples(5600, 6200);
  const geometry = new THREE.BufferGeometry();
  const tracks = new THREE.InterleavedBuffer(samples, 4);
  geometry.setAttribute('position', new THREE.InterleavedBufferAttribute(tracks, 3, 0));
  geometry.setAttribute('aPhase', new THREE.InterleavedBufferAttribute(tracks, 1, 3));
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: {
      uDays: epochDays, uOverview: orbitSunUniforms.uOverview,
      uBlend: { value: 0 }, uPixelRatio: { value: 1 },
    },
    vertexShader: /* glsl */ `
      attribute float aPhase;
      uniform float uDays, uBlend, uPixelRatio, uOverview;
      varying vec3 vColor;
      void main() {
        float a = position.x;
        float r = position.y * pow(a * ${AU_TO_UNITS_REAL.toFixed(1)} / position.y, uBlend);
        float node = fract(aPhase * 12.371) * 6.2831853;
        float angle = aPhase + uDays * .017202124 / (a * sqrt(a));
        float tilt = position.z;
        float y = sin(angle - node) * sin(tilt);
        float planar = sqrt(1. - y*y);
        vec3 p = vec3(planar*cos(angle), y, -planar*sin(angle)) * r;
        vec4 mv = modelViewMatrix * vec4(p, 1.);
        gl_Position = projectionMatrix * mv;
        // 全景中的示意粒子不应在被放大的行星表面留下亮点。
        if (gl_Position.z < gl_Position.w && gl_Position.z > -gl_Position.w) {
          gl_Position.z = gl_Position.w;
        }
        float size = fract(aPhase * 173.21);
        float outer = step(10., a);
        float dist = length(mv.xyz);
        float nearFade = smoothstep(.025, .23, dist/r);
        float gain = clamp(sqrt(3. * r / max(dist, .01)), .68, 1.6);
        gl_PointSize = clamp((1.1 + size*size*1.25) * gain * uPixelRatio, 1., 6.);
        vec3 tint = mix(vec3(1.,.8,.62), vec3(.6,.78,1.), outer);
        vColor = tint * (.14 + .37 * size) * nearFade * uOverview * mix(1.,.79,outer);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vColor;
      void main() {
        float r = length(gl_PointCoord - .5);
        gl_FragColor = vec4(vColor * (1. - smoothstep(.04,.5,r)),1.);
      }
    `,
  });
  const belts = new THREE.Points(geometry, mat);
  field = belts;
  belts.name = 'asteroid-and-kuiper-belts';
  belts.renderOrder = -8;
  belts.frustumCulled = false;
  belts.onBeforeRender = renderer => {
    mat.uniforms.uBlend.value = state.scaleBlend;
    mat.uniforms.uPixelRatio.value = renderer.getPixelRatio();
  };
  rt.scene.add(belts);
}
