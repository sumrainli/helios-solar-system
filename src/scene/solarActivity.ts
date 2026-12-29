import * as THREE from 'three';
import { mulberry32, TAU } from '../data/bodies';
import { SUN_VISUAL_R } from '../core/constants';
import { activityTime } from './weather';

// 弧线根部固定在太阳表面。用同一批点绘制多条相邻磁环，随日面自转，
// 由太阳自身的深度遮住背面的低处。高度、活动周期仅用于视觉演示。
function prominences(): THREE.Points {
  const rand = mulberry32(421);
  const positions: number[] = [];
  const params: number[] = [];
  const axis = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < 32; i++) {
    const lon = TAU * (i + rand()) / 32;
    const lat = (rand() - .5) * 1.65;
    const normal = new THREE.Vector3().setFromSphericalCoords(1, Math.PI / 2 - lat, lon);
    const tangent = new THREE.Vector3().crossVectors(normal, axis).normalize().applyAxisAngle(normal, rand() * Math.PI);
    const across = new THREE.Vector3().crossVectors(normal, tangent);
    const span = .032 + .118 * rand();
    const height = span * (.6 + rand() * .85);
    const phase = rand() * TAU;
    for (let j = 0; j < 7; j++) {
      const strand = rand();
      for (let k = 0; k <= 72; k++) {
        const u = k / 72, a = u * Math.PI;
        const lift = Math.sin(a);
        const p = normal.clone().addScaledVector(tangent, span * Math.cos(a) * (.65 + .45 * strand))
          .addScaledVector(across, span * lift * (.38 * strand + .035 * Math.sin(13 * a + j)))
          .normalize().multiplyScalar(.996 + lift * height * (.67 + strand * .4));
        positions.push(p.x, p.y, p.z);
        params.push(u, phase, strand, rand());
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('aLoop', new THREE.Float32BufferAttribute(params, 4));
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uTime: activityTime, uHeight: { value: 800 } },
    vertexShader: /* glsl */ `
      uniform float uTime, uHeight;
      attribute vec4 aLoop;
      varying float vIntensity;
      void main() {
        float t = uTime * .53 + aLoop.y;
        float u = aLoop.x;
        float h = length(position) - 1.;
        float pulse = .62 + .38 * sin(t + aLoop.z);
        float lift = h * (.48 + pulse * .64 + .04 * sin(27.*u + t * 3.));
        vec3 point = normalize(position) * (1. + lift);
        vec4 mv = modelViewMatrix * vec4(point,1.);
        gl_Position = projectionMatrix * mv;
        float pixels = .5 * uHeight * projectionMatrix[1][1] * length(modelViewMatrix[0].xyz) / max(.001, -mv.z);
        gl_PointSize = clamp(pixels * (.012 + .027 * aLoop.w), 1., 38.);
        float flow = .62 + .38 * sin(31.*u - 4.*t + aLoop.z*4.);
        float limb = 1. - smoothstep(.24, .76, abs(dot(normalize(mv.xyz), normalize(normalMatrix * position))));
        vIntensity = smoothstep(36.,120.,pixels) * (.08 + .18*pulse) * (.4 + flow) * (.18 + .82*limb);
      }
    `,
    fragmentShader: /* glsl */ `
      varying float vIntensity;
      void main() {
        float r = length(gl_PointCoord-.5)*2.;
        float core = exp(-18.*r*r);
        vec3 fire = vec3(1., .21, .035) * core + vec3(.72,.072,.01) * exp(-5.*r*r);
        gl_FragColor = vec4(fire * vIntensity, 1.);
      }
    `,
  });
  const loops = new THREE.Points(geometry, mat);
  loops.name = 'solar-prominences';
  loops.onBeforeRender = renderer => { mat.uniforms.uHeight.value = renderer.domElement.height; };
  return loops;
}

export function addSolarActivity(sun: THREE.Mesh): void {
  const group = new THREE.Group();
  group.name = 'solar-activity';
  group.scale.setScalar(SUN_VISUAL_R);
  sun.add(group);
  group.add(prominences());
  const corona = new THREE.Mesh(new THREE.SphereGeometry(1.38, 96, 64), new THREE.ShaderMaterial({
    side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uTime: activityTime },
    vertexShader: /* glsl */ `
      varying vec3 vEye;
      varying vec3 vRay;
      void main() {
        vEye = (cameraPosition - modelMatrix[3].xyz) * mat3(modelMatrix) / dot(modelMatrix[0].xyz, modelMatrix[0].xyz);
        vRay = position - vEye;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      varying vec3 vEye;
      varying vec3 vRay;
      void main() {
        vec3 ray = normalize(vRay);
        vec3 tangent = vEye - dot(vEye,ray)*ray;
        vec3 d = normalize(tangent);
        float h = max(0.,length(tangent)-1.);
        float lat = asin(clamp(d.y,-1.,1.));
        float t = uTime*.24;
        float f = dot(d,vec3(13.,32.,22.)) + sin(lat*14. + t) + h*4.;
        float streak = .5 + .5*sin(4.*f + 2.*sin(f*1.6-t) + sin(f*8.+t));
        streak *= .66 + .34 * sin(dot(d,vec3(135.,217.,118.)) - t);
        float stream = .55 + .45*sin(f*.72 + .35*sin(t));
        float outer = exp(-h*10.) * (.37 + streak*.63) * (.3 + stream*.7);
        vec3 col = vec3(1.,.27,.035)*exp(-h*52.)*.68 + vec3(1.,.42,.14)*outer*.55;
        gl_FragColor = vec4(col*(1.-smoothstep(.25,.37,h)), 1.);
      }
    `,
  }));
  corona.name = 'solar-corona';
  group.add(corona);
}
