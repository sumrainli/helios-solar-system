import * as THREE from 'three';

// 日照高度决定晨昏色，掠射视角加长穿过空气的路径。用近似曲线代替逐像素多次散射。
const airColor = /* glsl */ `
  vec3 airColor(float sunHeight) {
    float daylight = smoothstep(-0.10, 0.24, sunHeight);
    float twilight = 1.0 - smoothstep(0.0, 0.13, abs(sunHeight + 0.02));
    return vec3(0.045, 0.26, 0.78) * daylight + vec3(0.56, 0.14, 0.025) * twilight;
  }
`;

export function lightEarth(material: THREE.MeshStandardMaterial): void {
  material.customProgramCacheKey = () => 'earth-light-v1';
  material.onBeforeCompile = shader => {
    shader.fragmentShader = airColor + shader.fragmentShader.replace('#include <emissivemap_fragment>', `
      // 太阳在世界原点。法线、片元到相机和片元到太阳的向量均在视图空间。
      float sunHeight = dot(normal, normalize(viewMatrix[3].xyz + vViewPosition));
      float grazing = 1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0);
      totalEmissiveRadiance = airColor(sunHeight) * (0.025 + 0.57 * pow(grazing, 3.0));
      #ifdef USE_EMISSIVEMAP
        vec3 night = texture2D(emissiveMap, vEmissiveMapUv).rgb;
        // 从夜光合成图提取高亮信号，避免把底图上的海陆颜色也发光。
        float lamp = max(0.0, night.r - 0.025);
        totalEmissiveRadiance += vec3(1.0, 0.61, 0.25) * lamp * 1.85
          * (1.0 - smoothstep(-0.20, 0.015, sunHeight));
      #endif
    `);
  };
}

export function earthAtmosphere(radius: number): THREE.Mesh {
  const thickness = 0.045;
  const material = new THREE.ShaderMaterial({
    uniforms: { thickness: { value: thickness } },
    vertexShader: /* glsl */ `
      varying vec3 vRay;
      varying vec3 vCenter;
      varying vec3 vSun;
      void main() {
        vec4 p = modelViewMatrix * vec4(position, 1.);
        vRay = p.xyz;
        vCenter = modelViewMatrix[3].xyz;
        vSun = viewMatrix[3].xyz / length(modelViewMatrix[0].xyz);
        vCenter /= length(modelViewMatrix[0].xyz);
        gl_Position = projectionMatrix * p;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vRay;
      varying vec3 vCenter;
      varying vec3 vSun;
      uniform float thickness;
      ${airColor}
      void main() {
        vec3 ray = normalize(vRay);
        vec3 tangent = ray * dot(vCenter, ray) - vCenter;
        float h = clamp((length(tangent) - 1.) / thickness, 0., 1.);
        float density = exp(-3.6*h) * (1. - smoothstep(.7, 1., h));
        vec3 sun = normalize(vSun - vCenter - tangent);
        vec3 glow = airColor(dot(normalize(tangent), sun));
        gl_FragColor = vec4(glow * density * 0.92, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
    transparent: true, blending: THREE.AdditiveBlending, side: THREE.BackSide, depthWrite: false,
  });
  const shell = new THREE.Mesh(new THREE.SphereGeometry(1 + thickness, 128, 80), material);
  shell.scale.setScalar(radius);
  shell.renderOrder = 1;
  return shell;
}

export const RING_INNER = 1.24;
export const RING_OUTER = 2.32;

// 从现有环图的光学厚度近似值增强疏密对比，沿用原图中的缝隙位置。
// 远景平滑回退，避免亚像素环缝在缩放时闪烁。
const bandContrast = /* glsl */ `
  float bandOpacity(float a, float u) {
    float resolved = 1. - smoothstep(.008, .04, fwidth(u));
    return mix(a, smoothstep(.12, .93, a), .68 * resolved);
  }
`;

// 以土星半径为单位，变换到当前网格的局部坐标，自动跟随倾角、轨道与尺度切换。
// 网格采用统一缩放，可以用转置并除以缩放平方求逆。
const localFrame = /* glsl */ `
  varying vec3 vLocalPoint;
  varying vec3 vLocalSun;
  uniform float uRadius;
`;
const localPosition = /* glsl */ `
  #include <begin_vertex>
  vLocalPoint = position / uRadius;
  float scaleSq = dot(modelMatrix[0].xyz, modelMatrix[0].xyz);
  vLocalSun = -modelMatrix[3].xyz * mat3(modelMatrix) / (scaleSq * uRadius);
`;

export function lightSaturn(
  globe: THREE.MeshStandardMaterial, ring: THREE.MeshBasicMaterial, radius: number
): void {
  const bands = { value: ring.map };
  // 高清图和基础图切换时，阴影和可见环使用同一张透明度图。
  globe.onBeforeRender = () => { bands.value = ring.map; };
  globe.customProgramCacheKey = () => 'saturn-bands-v1';
  globe.onBeforeCompile = shader => {
    shader.uniforms.uRadius = { value: 1 };
    shader.uniforms.uBands = bands;
    shader.vertexShader = localFrame + shader.vertexShader.replace('#include <begin_vertex>', localPosition);
    shader.fragmentShader = localFrame + bandContrast + 'uniform sampler2D uBands;\n' + shader.fragmentShader.replace(
      '#include <lights_fragment_end>', `
      #include <lights_fragment_end>
      // 从表面向太阳发射射线，求与赤道环平面 y = 0 的交点。
      vec3 towardSun = vLocalSun - vLocalPoint;
      float t = abs(towardSun.y) > 0.00001 ? -vLocalPoint.y / towardSun.y : -1.0;
      float r = length(vLocalPoint.xz + t * towardSun.xz);
      float u = (r - ${RING_INNER}) / (${RING_OUTER} - ${RING_INNER});
      float coverage = texture2D(uBands, vec2(clamp(u, 0., 1.), 0.5)).a;
      coverage = bandOpacity(coverage, u);
      float shade = (t > 0. && t < 1. && u > 0. && u < 1.) ? coverage : 0.;
      reflectedLight.directDiffuse *= 1. - 0.88 * shade;
      reflectedLight.directSpecular *= 1. - 0.88 * shade;
    `);
  };
  ring.customProgramCacheKey = () => 'saturn-shadow-v1';
  ring.onBeforeCompile = shader => {
    shader.uniforms.uRadius = { value: radius };
    shader.vertexShader = localFrame + shader.vertexShader.replace('#include <begin_vertex>', localPosition);
    shader.fragmentShader = localFrame + bandContrast + shader.fragmentShader.replace('#include <map_fragment>', `
      #include <map_fragment>
      #ifdef USE_MAP
        diffuseColor.a = opacity * bandOpacity(sampledDiffuseColor.a, vMapUv.x);
      #endif
    `).replace('#include <opaque_fragment>', `
      // 从环上各点看太阳，若光线掠过球心的最近距离小于一个半径，土星就挡住了光。
      vec3 ray = normalize(vLocalSun - vLocalPoint);
      float along = -dot(vLocalPoint, ray);
      float miss = length(vLocalPoint + max(0., along) * ray);
      float penumbra = max(0.018, fwidth(miss));
      float lit = smoothstep(1. - penumbra, 1. + penumbra, miss);
      float elevation = abs(ray.z);
      float backlit = (gl_FrontFacing ? ray.z : -ray.z) < 0. ? 1. : 0.;
      float transmission = 1. - backlit * .48 * diffuseColor.a;
      vec3 ice = mix(vec3(.84,.9,1.04), vec3(1.10,1.03,.94), lit);
      outgoingLight *= ice * mix(.085, (.74 + .64 * sqrt(elevation)) * transmission, lit);
      #include <opaque_fragment>
    `);
  };
}
