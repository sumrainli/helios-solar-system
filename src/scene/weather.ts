import * as THREE from 'three';

// 仅驱动示意性活动，不改变天体公转、自转或观测日期。
export const activityTime = { value: 0 };
export const CLOUD_RADIUS = 1.009;

// 地表射线与云层球面求交，按云层相对地表的自转差采样透明度。
export function cloudShadows(
  material: THREE.MeshStandardMaterial, ground: THREE.Mesh, shell: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>
): void {
  const cloudMap = { value: shell.material.map };
  const shift = { value: 0 };
  material.onBeforeRender = () => {
    cloudMap.value = shell.material.map;
    shift.value = ((ground.rotation.y - shell.rotation.y) / (2 * Math.PI)) % 1;
  };
  const earthLight = material.onBeforeCompile;
  material.customProgramCacheKey = () => 'earth-with-cloud-shadows';
  material.onBeforeCompile = (shader, renderer) => {
    earthLight.call(material, shader, renderer);
    shader.uniforms.uCloudMap = cloudMap;
    shader.uniforms.uCloudShift = shift;
    const local = 'varying vec3 vEarthPoint; varying vec3 vEarthLight;\n';
    shader.vertexShader = local + shader.vertexShader.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      vEarthPoint = position;
      vEarthLight = -(modelMatrix * vec4(position, 1.)).xyz * mat3(modelMatrix);
    `);
    shader.fragmentShader = local + 'uniform sampler2D uCloudMap; uniform float uCloudShift;\n' +
      shader.fragmentShader.replace('#include <roughnessmap_fragment>', `
        #include <roughnessmap_fragment>
        // 日间贴图蓝色占优的区域近似水面，陆地保留漫反射。
        float ocean = smoothstep(0.015, 0.10, diffuseColor.b - max(diffuseColor.g, diffuseColor.r));
        roughnessFactor = mix(roughnessFactor, 0.295, ocean);
      `).replace('#include <lights_fragment_end>', `
        #include <lights_fragment_end>
        vec3 N = normalize(vEarthPoint), L = normalize(vEarthLight);
        float nl = max(dot(N,L), 0.);
        float travel = sqrt(nl*nl + ${CLOUD_RADIUS ** 2 - 1.0}) - nl;
        vec3 hit = normalize(N + L * travel);
        vec2 cloudUV = vec2(atan(hit.z, -hit.x) / (2.*PI) + uCloudShift, asin(clamp(hit.y,-1.,1.)) / PI + .5);
        float shadow = texture2D(uCloudMap, cloudUV, 0.7).a * smoothstep(0., .18, nl);
        reflectedLight.directDiffuse *= 1. - .42 * shadow;
        reflectedLight.directSpecular *= (1. - .88 * shadow) * (1. - .25 * ocean);
      `);
  };
  shell.material.customProgramCacheKey = () => 'cloud-relief';
  shell.material.onBeforeCompile = shader => {
    // 用云图的透明度梯度扰动光照法线，让受光边和背光边随太阳方向变化。
    shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_maps>', `
      #include <normal_fragment_maps>
      vec3 dx = dFdx(-vViewPosition), dy = dFdy(-vViewPosition);
      vec3 a = cross(dy, normal), b = cross(normal, dx);
      float det = dot(dx, a);
      vec3 slope = dFdx(diffuseColor.a) * a + dFdy(diffuseColor.a) * b;
      normal = normalize(normal - 0.003 * slope * sign(det) / max(abs(det), 1e-9));
    `);
  };
}

export function jupiterWinds(material: THREE.MeshStandardMaterial): void {
  material.customProgramCacheKey = () => 'jupiter-winds';
  material.onBeforeCompile = shader => {
    shader.uniforms.uActivity = activityTime;
    shader.fragmentShader = 'uniform float uActivity;\n' + shader.fragmentShader.replace('#include <map_fragment>', `
      #ifdef USE_MAP
        // 两档木星地图上大红斑的中心和半轴（UV 坐标）。
        vec2 center = vec2(.368, .388), axes = vec2(.026, .023);
        vec2 d = (vMapUv - center) / axes;
        float r = length(d);
        float storm = 1. - smoothstep(.72, 1.38, r);
        float lat = (vMapUv.y - .5) * PI;
        float jet = sin(lat * 27.) * .65 + sin(lat * 50. + .65) * .35;
        float speed = jet * .0022 * cos(lat);
        // 两个错开半个周期的平流采样交叉淡化，避免纬向剪切无限累积。
        float t = fract(uActivity / 12.);
        float t2 = fract(t + .5);
        vec2 drift = vec2(speed * 12. * (1. - storm), 0.);
        vec4 bands = mix(texture2D(map, vMapUv - drift * (t - .5)),
                         texture2D(map, vMapUv - drift * (t2 - .5)), abs(2.*t - 1.));
        float angle = -.34 * uActivity + .42 * sin(4.*r + uActivity * .65);
        float c = cos(angle), s = sin(angle);
        vec2 whirl = center + axes * (mat2(c, s, -s, c) * d);
        vec4 spot = texture2D(map, whirl);
        spot.rgb *= vec3(1.08,.93,.84);
        diffuseColor *= mix(bands, spot, storm);
      #endif
    `);
  };
}
