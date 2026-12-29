import * as THREE from 'three';

// 从现有等距圆柱贴图估计的低覆盖区边界，每 22.5° 经度一个采样点。
// 数值是从缺失一极起算的图高百分比，负号表示从图底开始。
const profiles: Record<string, number[]> = {
  ariel:   [78, 64, 52, 54, 52, 52, 52, 52, 53, 55, 57, 61, 65, 67, 71, 77],
  miranda: [62, 58, 56, 56, 56, 56, 55, 54, 54, 55, 54, 51, 55, 58, 60, 62],
  oberon:  [77, 76, 74, 71, 63, 56, 51, 51, 51, 51, 51, 51, 52, 59, 68, 75],
  titania: [72, 68, 63, 57, 55, 56, 55, 54, 54, 53, 55, 60, 67, 72, 76, 74],
  umbriel: [65, 61, 57, 54, 50, 48, 48, 51, 53, 55, 57, 62, 69, 71, 69, 66],
  triton:  [26, 31, 40, 45, 43, 45, 48, 48, 46, 44, 44, 41, 37, 30, 26, 26],
  mimas:   Array(16).fill(18),
  deimos:  Array(16).fill(-34),
  charon:  Array(16).fill(-33),
  pluto:   Array(16).fill(-32),
};

export const surfaceDetail = { value: 1 };
export const hasPartialMap = (id: string) => !!profiles[id];

// 在物体空间计算多尺度纹理，经度接缝和极点处保持连续。只影响反照率，
// 不修改源图、模型或法线，不把推测区域当成测绘数据。
const relief = /* glsl */ `
  uniform float uCoverage[16];
  uniform float uDetail;
  uniform float uPole;
  varying vec3 vSurface;
  float grain(vec3 p) {
    p = fract(p * vec3(0.1031, 0.1030, 0.0973));
    p += dot(p, p.yzx + 33.33);
    return fract((p.x + p.y) * p.z);
  }
  float rock(vec3 p) {
    vec3 i = floor(p);
    vec3 f = smoothstep(vec3(0.), vec3(1.), fract(p));
    vec3 d = vec3(1., 0., 0.);
    return mix(
      mix(mix(grain(i), grain(i+d.xyy), f.x), mix(grain(i+d.yxy), grain(i+d.xxy), f.x), f.y),
      mix(mix(grain(i+d.yyx), grain(i+d.xyx), f.x), mix(grain(i+d.yxx), grain(i+1.), f.x), f.y),
      f.z) - 0.5;
  }
`;

export function addSurfaceDetail(mat: THREE.MeshStandardMaterial, id: string, model = false): void {
  const profile = profiles[id];
  // 火卫二 GLB 使用独立的 UV 图集，不能套用球面地图的边界。
  if (!profile || !mat.map || (model && id === 'deimos')) return;
  const pole = Math.sign(profile[0]) * (mat.map.flipY ? 1 : -1);
  mat.customProgramCacheKey = () => 'partial-surface-v1';
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uCoverage = { value: profile.map(n => Math.abs(n) / 100) };
    shader.uniforms.uDetail = surfaceDetail;
    shader.uniforms.uPole = { value: pole };
    shader.vertexShader = 'varying vec3 vSurface;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\nvSurface = position;'
    );
    shader.fragmentShader = relief + shader.fragmentShader.replace('#include <map_fragment>', `
      #include <map_fragment>
      float lon = fract(vMapUv.x - 0.03125) * 16.;
      int ix = int(floor(lon)) % 16;
      float edge = mix(uCoverage[ix], uCoverage[(ix+1)%16], fract(lon));
      float lat = uPole > 0. ? 1. - vMapUv.y : vMapUv.y;
      float weight = uDetail * (1. - smoothstep(edge - .015, edge + .095, lat));
      if (weight > 0.) {
        vec3 p = normalize(vSurface);
        float detail = .62*rock(p*8.) + .48*rock(p*23.) + .36*rock(p*58.) + .22*rock(p*137.);
        // 拼接带内用低频底色衔接，降低原始硬边和压缩噪点的对比度。
        vec3 base = textureLod(map, vMapUv, 5.).rgb * diffuse;
        diffuseColor.rgb = mix(diffuseColor.rgb, base * (1. + detail), weight);
      }
    `);
  };
}
