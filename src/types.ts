import type * as THREE from 'three';
import type { MoonData, PlanetData, StarData } from './data/bodies';

export interface BaseBody {
  id: string;
  kind: string;
  labelText: string;
  /** 当前显示半径（行星在观测压缩模式下会比真实比例略大，见 planetSizeBoost） */
  visualRadius: number;
  worldPos: THREE.Vector3;
  prevWorldPos: THREE.Vector3;
  mesh: THREE.Mesh;
}

export interface StarBody extends BaseBody {
  type: 'star';
  data: StarData;
}

export interface PlanetBody extends BaseBody {
  type: 'planet';
  parentId: null;
  data: PlanetData;
  /** 真实比例下的基准半径（不随尺度模式变化） */
  baseVisualRadius: number;
  system: THREE.Group;
  tiltGroup: THREE.Group;
  clouds: THREE.Mesh | null;
  ring: THREE.Mesh | null;
  atmo: THREE.Mesh | null;
  /** 按需加载的 NASA 高精度模型（目前只有冥王星），逐帧跟着自转 */
  hires: THREE.Group | null;
  orbitLine: THREE.LineLoop;
  orbitMat: THREE.ShaderMaterial;
  orbitRadius: number;
  /** 拾取球（半径跟随显示半径更新） */
  pick: THREE.Mesh;
  moons: MoonBody[];
  moonPlane: THREE.Group;
}

export interface MoonBody extends BaseBody {
  type: 'moon';
  parentId: string;
  parent: PlanetBody;
  data: MoonData;
  orbitRadius: number;
  phaseDeg: number;
  marker: THREE.Group;
  orbitLine: THREE.LineLoop;
  orbitMat: THREE.LineBasicMaterial;
}

export type Body = StarBody | PlanetBody | MoonBody;

/** 一段飞行路径：围绕一个圆心（天体）旋转 + 指数缩放 */
export interface FlightLeg {
  /** 弧线飞行的圆心天体（聚焦目标 / 离开的天体）；null 表示以太阳（原点）为圆心 */
  pivot: Body | null;
  /** 相机相对圆心的方向：起始 / 结束（单位向量） */
  fromDir: THREE.Vector3;
  toDir: THREE.Vector3;
  /** 相机到圆心的距离：起始 / 结束，按指数插值（缩放感均匀） */
  fromRadius: number;
  toRadius: number;
  /** 视线目标相对圆心的偏移：起始 / 结束 */
  fromTargetOffset: THREE.Vector3;
  toTargetOffset: THREE.Vector3;
  /** fromDir → toDir 的旋转（球面插值用） */
  rot: THREE.Quaternion;
  /** 视线目标的关键帧（at 为段内进度 s 的 0–1，offset 为目标相对圆心的偏移）；帧间用平滑缓动插值 */
  targetKeys: { at: number; offset: THREE.Vector3 }[];
  fromShift: number;
  toShift: number;
  fromShiftY: number;
  toShiftY: number;
  /** 终点是全景机位：结束时对齐到精确的全局机位（圆心天体在飞行中会移动，避免落点偏移） */
  toGlobal: boolean;
  /** 该段在全局缓动进度（0–1）中的占比 = 该段弧长占总弧长之比，各段之和为 1 */
  share: number;
  /** 段内弧长占比（0–1，按路径长度均匀）→ 段内参数 s（0–1）的对照表，索引 i 对应 s = i / (N-1) */
  arcFrac: Float32Array;
  /** 该段路径的总弧长（相对圆心的偏移空间内，单位） */
  arcLength: number;
}

export interface Flight {
  t: number;
  duration: number;
  /** 路径段（当前所有飞行都是一段；结构保留以支持多段弧线） */
  legs: FlightLeg[];
}

export type ScaleMode = 'compact' | 'real';
