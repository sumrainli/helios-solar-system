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
  /** 由实际日心距离估算的彗星活动强度，供彗尾和取景共用。 */
  cometActivity?: number;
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

export interface Flight {
  t: number;
  duration: number;
  source: Body | null;
  destination: Body | null;
  startTarget: THREE.Vector3;
  start: THREE.Spherical;
  end: THREE.Spherical;
  fromShift: number;
  fromShiftY: number;
  toShift: number;
  toShiftY: number;
  sunRatio: number;
  fromOverview: number;
  pitchArc: number;
  yawArc: number;
}

export type ScaleMode = 'compact' | 'real';
