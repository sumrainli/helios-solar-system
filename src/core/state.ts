import { NORMAL_SPEED } from './time';
import * as THREE from 'three';
import type { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import type { Body, Flight, MoonBody, PlanetBody, StarBody } from '../types';

/** 当前探索工具在主场景标出的天体，按选取顺序排列。 */
export const markedBodies = new Set<string>();

export interface AppState {
  ready: boolean;
  immersive: boolean;
  photoOrbits: boolean;
  simTime: number;
  speed: number;
  paused: boolean;
  realtime: boolean;
  useEcc: boolean;
  useInc: boolean;
  mode: 'compact' | 'real';
  /** 尺度过渡系数：0 = 观测压缩，1 = 真实距离；切换模式时在这两者间平滑过渡 */
  scaleBlend: number;
  scaleFrom: number;
  scaleTo: number;
  scaleT: number;
  scaleDur: number;
  focus: Body | null;
  flying: Flight | null;
  /** 退出聚焦途中「离开的天体」：它的卫星系统保持可见，直到回全景的飞行结束 */
  departing: Body | null;
  hovered: Body | null;
  /** 视图偏移（像素）：x 向右为正（画面内容左移），y 向下为正（内容上移） */
  viewShift: number;
  viewShiftY: number;
  appliedShift: number;
  appliedShiftY: number;
  viewDirty: boolean;
  dragging: boolean;
  uiAcc: number;
  reducedMotion: boolean;
}

export const state: AppState = {
  ready: false,
  immersive: false,
  photoOrbits: false,
  simTime: Date.now(),
  speed: NORMAL_SPEED,
  paused: false,
  realtime: true,
  useEcc: false,
  useInc: false,
  mode: 'compact',
  scaleBlend: 0,
  scaleFrom: 0,
  scaleTo: 0,
  scaleT: 1,
  scaleDur: 1.15,
  focus: null,
  flying: null,
  departing: null,
  hovered: null,
  viewShift: 0,
  viewShiftY: 0,
  appliedShift: 0,
  appliedShiftY: 0,
  viewDirty: true,
  dragging: false,
  uiAcc: 0,
  reducedMotion: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
};

/** DOM 缓存（按 id 取元素） */
export const dom: Record<string, any> = {};

export function cacheDom(): void {
  const ids = [
    'loader', 'spaceWrap', 'space', 'labels', 'brandBtn', 'backBtn', 'hero', 'detail', 'detailGlow',
    'detailIndex', 'detailKind', 'detailClose', 'detailScroll', 'detailSymbol', 'detailName', 'detailEn',
    'detailToggle', 'detailToggleText',
    'detailTag', 'detailDesc', 'detailFoot', 'detailHighlight', 'statsGrid', 'moonSection', 'moonCountLabel', 'moonList',
    'moonEmpty', 'parentCard', 'parentOrb', 'parentName', 'tooltip', 'dock', 'playBtn', 'speedRead',
    'observeBtn', 'observeTools', 'observeHint', 'observePause', 'observeOrbits', 'saveShot', 'exitObserve',
    'explorer', 'timeToggle', 'timePanel', 'timeClose', 'timeForm', 'timeInput', 'timeRange', 'rangeStart', 'rangeEnd',
    'fastSpeeds', 'timeNow', 'simDate', 'simClock', 'speeds', 'resetTime', 'planetRail', 'aboutModal', 'aboutBtn', 'detailModel',
  ];
  ids.forEach((id) => {
    dom[id] = document.getElementById(id);
  });
}

export interface Runtime {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  controls: OrbitControls;
  raycaster: THREE.Raycaster;
  pointerNdc: THREE.Vector2;
  sunMesh: THREE.Mesh | null;
  sunMaterial: THREE.ShaderMaterial | null;
  starMaterial: THREE.ShaderMaterial | null;
  planetOrbitUnitGeometry: THREE.BufferGeometry;
  moonOrbitUnitGeometry: THREE.BufferGeometry;
  sphereHigh: THREE.SphereGeometry;
  sphereMid: THREE.SphereGeometry;
  pickSphereGeometry: THREE.SphereGeometry;
  textures: Record<string, THREE.Texture | null>;
  sunBody: StarBody | null;
  skyGroup: THREE.Group;
}

/** 渲染运行时引用（在 setupRenderer / buildSun 时填充） */
export const rt = {} as Runtime;

export const planetObjects = new Map<string, PlanetBody>();
export const moonObjects = new Map<string, MoonBody>();
export const allBodies = new Map<string, Body>();
export const pickables: THREE.Object3D[] = [];
export const moonTextureCache = new Map<string, THREE.Texture>();

export interface LabelItem {
  el: HTMLButtonElement & { _shown?: boolean };
  body: Body;
  basePriority: number;
  /** 标签被避让推离天体时，从天体指向标签的引线 */
  line: SVGLineElement;
  /** 真实距离下行星投影小于 ~1px：在准确位置点一个同色星点（不放大行星本体） */
  dot?: SVGGElement;
  /** 上一帧选用的标签方位 */
  slot?: number;
  /** 实测的标签尺寸 */
  w: number;
  h: number;
}
export const labelItems: LabelItem[] = [];

/** 轨道线着色器共享的太阳参数：太阳在视图空间的位置与当前视觉半径（用于在太阳圆面内提亮前侧轨道线） */
export const orbitSunUniforms = {
  uOverview: { value: 1 },
  uSunView: { value: new THREE.Vector3() },
  uSunR: { value: 0 },
};

export const tempObj = new THREE.Object3D();
export const tmpV1 = new THREE.Vector3();
export const tmpV2 = new THREE.Vector3();
export const tmpV3 = new THREE.Vector3();
