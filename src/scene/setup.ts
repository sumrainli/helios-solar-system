import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { dom, rt } from '../core/state';
import { TAU } from '../data/bodies';
import { setControlLimits } from '../camera/camera';

function createUnitCircleGeometry(segments: number): THREE.BufferGeometry {
  const positions = new Float32Array(segments * 3);
  for (let i = 0; i < segments; i++) {
    const a = (i / segments) * TAU;
    positions[i * 3] = Math.cos(a);
    positions[i * 3 + 1] = 0;
    positions[i * 3 + 2] = -Math.sin(a);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  return geo;
}

export function setupRenderer(): void {
  const canvas = dom.space as HTMLCanvasElement;
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: false,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setClearColor(0x03050a, 1);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.06;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(36, window.innerWidth / window.innerHeight, 0.08, 16000);

  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.dampingFactor = 0.065;
  controls.enablePan = false;
  controls.rotateSpeed = 0.55;
  controls.zoomSpeed = 0.85;
  controls.target.set(0, 0, 0);
  controls.enabled = true;

  // 太阳是唯一主光源；微弱环境光模拟星光/行星反照，让夜半球轮廓与地貌隐约可辨
  const ambient = new THREE.AmbientLight(0x8b97b8, 0.5);
  scene.add(ambient);

  const sunLight = new THREE.PointLight(0xfff0d4, 3.25, 0, 0);
  sunLight.position.set(0, 0, 0);
  scene.add(sunLight);

  rt.renderer = renderer;
  rt.scene = scene;
  rt.camera = camera;
  rt.controls = controls;
  setControlLimits(null); // 初始为全景：按当前尺度设置相机距离限制
  rt.raycaster = new THREE.Raycaster();
  rt.pointerNdc = new THREE.Vector2();
  rt.planetOrbitUnitGeometry = createUnitCircleGeometry(320);
  rt.moonOrbitUnitGeometry = createUnitCircleGeometry(96);
  rt.sphereHigh = new THREE.SphereGeometry(1, 72, 48);
  rt.sphereMid = new THREE.SphereGeometry(1, 40, 28);
  rt.pickSphereGeometry = new THREE.SphereGeometry(1, 12, 8);
}
