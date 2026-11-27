import * as THREE from '../vendor/three.module.min.js';
import { SKY_PRESETS, WORLD } from './config.js';
import { createRng } from './random.js';
import { getTerrainHeight } from './terrain.js';

const SKY_VERT = `
varying vec3 vWorldPos;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldPos = wp.xyz - cameraPosition;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;

const SKY_FRAG = `
uniform vec3 uZenithColor;
uniform vec3 uMidColor;
uniform vec3 uHorizonColor;
uniform vec3 uSunDir;
varying vec3 vWorldPos;
void main() {
  vec3 dir = normalize(vWorldPos);
  float h = clamp(dir.y, -0.08, 1.0);
  float lower = smoothstep(-0.08, 0.22, h);
  float upper = smoothstep(0.14, 0.88, max(h, 0.0));
  vec3 sky = mix(uHorizonColor, uMidColor, lower);
  sky = mix(sky, uZenithColor, pow(upper, 0.85));

  vec3 sunDir = normalize(uSunDir);
  float sunAmt = max(dot(dir, sunDir), 0.0);
  sky += vec3(1.0, 0.72, 0.40) * pow(sunAmt, 6.0) * 0.34;
  sky += vec3(1.0, 0.86, 0.62) * pow(sunAmt, 42.0) * 0.55;
  sky += vec3(1.0, 0.97, 0.88) * smoothstep(0.9986, 0.9996, sunAmt) * 1.8;

  float horizonBand = exp(-abs(dir.y) * 9.5) * pow(max(dot(normalize(vec3(dir.x, 0.0, dir.z)), normalize(vec3(sunDir.x, 0.0, sunDir.z))), 0.0), 2.2);
  sky += vec3(1.0, 0.64, 0.34) * horizonBand * 0.28;

  gl_FragColor = vec4(sky, 1.0);
}`;

const WATER_VERT = `
uniform float uTime;
attribute float aBathymetry;
varying vec3 vWorldPos;
varying vec2 vWaveSlope;
varying float vDepth;
varying float vCrest;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  float shallowAtten = clamp(-aBathymetry / 10.0, 0.18, 1.0);
  float p1 = wp.x * 0.036 + wp.z * 0.014 + uTime * 1.55;
  float p2 = wp.z * 0.048 - wp.x * 0.019 - uTime * 1.25;
  float p3 = (wp.x - wp.z) * 0.095 + uTime * 2.35;
  float h = (sin(p1) * 0.38 + cos(p2) * 0.32 + sin(p3) * 0.16) * shallowAtten;
  wp.y += h;
  vWorldPos = wp.xyz;
  vDepth = aBathymetry;
  vCrest = h;
  float dx = (cos(p1) * 0.036 * 0.38 + sin(p2) * 0.019 * 0.32 + cos(p3) * 0.095 * 0.16) * shallowAtten;
  float dz = (cos(p1) * 0.014 * 0.38 - sin(p2) * 0.048 * 0.32 - cos(p3) * 0.095 * 0.16) * shallowAtten;
  vWaveSlope = vec2(dx, dz);
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;

const WATER_FRAG = `
uniform float uTime;
uniform vec3 uDeepColor;
uniform vec3 uMidColor;
uniform vec3 uShallowColor;
uniform vec3 uSunDir;
uniform vec3 uFogColor;
uniform float uFogDensity;
varying vec3 vWorldPos;
varying vec2 vWaveSlope;
varying float vDepth;
varying float vCrest;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

void main() {
  vec3 viewVec = cameraPosition - vWorldPos;
  float dist = length(viewVec);
  vec3 viewDir = viewVec / max(dist, 0.001);

  float r1 = sin(vWorldPos.x * 0.42 + vWorldPos.z * 0.31 + uTime * 2.8);
  float r2 = cos(vWorldPos.x * 0.27 - vWorldPos.z * 0.51 - uTime * 2.2);
  vec2 micro = vec2(r1 - r2, r1 + r2) * 0.028 * clamp(1.0 - dist / 2600.0, 0.15, 1.0);
  vec3 normal = normalize(vec3(-(vWaveSlope.x + micro.x), 1.0, -(vWaveSlope.y + micro.y)));

  float waterColDepth = clamp(-vDepth / 22.0, 0.0, 1.0);
  float lagoon = 1.0 - smoothstep(0.0, 9.5, -vDepth);
  vec3 base = mix(uMidColor, uDeepColor, waterColDepth);
  base = mix(base, uShallowColor, lagoon * 0.88);

  float fresnel = pow(1.0 - max(dot(viewDir, normal), 0.0), 3.2);
  vec3 skyReflect = mix(uMidColor * 1.35, uFogColor, 0.58);
  vec3 color = mix(base, skyReflect, fresnel * 0.62);

  float shoreZone = 1.0 - smoothstep(0.1, 4.8, abs(vDepth + 1.1));
  float surfWave = sin(vDepth * 3.4 - uTime * 3.2 + sin(vWorldPos.x * 0.05 + vWorldPos.z * 0.05) * 2.0);
  float foam = shoreZone * smoothstep(0.15, 0.78, surfWave * 0.5 + 0.55);
  float whitecap = smoothstep(0.42, 0.72, vCrest + (r1 * r2) * 0.25) * 0.28;
  color = mix(color, vec3(0.93, 0.97, 1.0), clamp(foam * 0.85 + whitecap, 0.0, 0.92));

  vec3 sunDir = normalize(uSunDir);
  vec3 halfVec = normalize(sunDir + viewDir);
  float nh = max(dot(normal, halfVec), 0.0);
  float glitter = pow(nh, 180.0) * 2.1 + pow(nh, 24.0) * 0.26;
  color += vec3(1.0, 0.88, 0.64) * glitter;

  float fog = 1.0 - exp(-uFogDensity * uFogDensity * dist * dist);
  color = mix(color, uFogColor, clamp(fog, 0.0, 1.0));
  gl_FragColor = vec4(color, 1.0);
}`;

const CLOUD_VERT = `
varying vec3 vNormalDir;
varying float vLocalY;
void main() {
  vLocalY = position.y;
  vec4 mvPos = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
  // Preserve unit-sphere puff normal (avoid non-uniform scale flattening Y normal)
  vec3 col0 = normalize(instanceMatrix[0].xyz);
  vec3 col1 = normalize(instanceMatrix[1].xyz);
  vec3 col2 = normalize(instanceMatrix[2].xyz);
  mat3 rotMat = mat3(col0, col1, col2);
  vNormalDir = normalize(mat3(modelMatrix) * rotMat * normal);
  gl_Position = projectionMatrix * mvPos;
}`;

const CLOUD_FRAG = `
uniform vec3 uSunDir;
uniform vec3 uLitColor;
uniform vec3 uShadeColor;
uniform vec3 uFogColor;
varying vec3 vNormalDir;
varying float vLocalY;
void main() {
  vec3 sunDir = normalize(uSunDir);
  float ndl = dot(normalize(vNormalDir), sunDir) * 0.5 + 0.5;
  float topBias = clamp(vLocalY * 0.55 + 0.58, 0.0, 1.0);
  float lightMix = clamp(ndl * 0.55 + topBias * 0.58, 0.0, 1.0);
  vec3 col = mix(uShadeColor, uLitColor, smoothstep(0.12, 0.78, lightMix));
  col += vec3(1.0, 0.88, 0.68) * pow(max(ndl, 0.0), 3.5) * 0.24;
  col = mix(col, uFogColor, 0.14);
  gl_FragColor = vec4(col, 0.92);
}`;

export function createAtmosphere(scene, presetName = 'golden', seed = 1) {
  const preset = SKY_PRESETS[presetName] ?? SKY_PRESETS.golden;
  const sunDir = new THREE.Vector3(...preset.sunDir).normalize();

  scene.fog = new THREE.FogExp2(preset.fogColor, preset.fogDensity);

  const hemi = new THREE.HemisphereLight(preset.hemiSky, preset.hemiGround, 1.08);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight(preset.sunColor, 2.45);
  sun.position.copy(sunDir).multiplyScalar(1800);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.camera.near = 180;
  sun.shadow.camera.far = 3800;
  const d = 1450;
  sun.shadow.camera.left = -d;
  sun.shadow.camera.right = d;
  sun.shadow.camera.top = d;
  sun.shadow.camera.bottom = -d;
  sun.shadow.bias = -0.0004;
  scene.add(sun);

  const skyMat = new THREE.ShaderMaterial({
    vertexShader: SKY_VERT,
    fragmentShader: SKY_FRAG,
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uZenithColor: { value: new THREE.Color(...preset.skyZenith) },
      uMidColor: { value: new THREE.Color(...preset.skyMid) },
      uHorizonColor: { value: new THREE.Color(...preset.skyHorizon) },
      uSunDir: { value: sunDir.clone() },
    },
  });
  const skyDome = new THREE.Mesh(new THREE.SphereGeometry(6200, 32, 20), skyMat);
  skyDome.frustumCulled = false;
  scene.add(skyDome);

  const waterGeo = new THREE.PlaneGeometry(WORLD.size * 1.55, WORLD.size * 1.55, 180, 180);
  const wPos = waterGeo.attributes.position;
  const bathy = new Float32Array(wPos.count);
  for (let i = 0; i < wPos.count; i += 1) {
    const wx = wPos.getX(i);
    const wz = -wPos.getY(i);
    bathy[i] = getTerrainHeight(wx, wz);
  }
  waterGeo.setAttribute('aBathymetry', new THREE.BufferAttribute(bathy, 1));

  const waterMat = new THREE.ShaderMaterial({
    vertexShader: WATER_VERT,
    fragmentShader: WATER_FRAG,
    uniforms: {
      uTime: { value: 0 },
      uDeepColor: { value: new THREE.Color(...preset.waterDeep) },
      uMidColor: { value: new THREE.Color(...preset.waterMid) },
      uShallowColor: { value: new THREE.Color(...preset.waterShallow) },
      uSunDir: { value: sunDir.clone() },
      uFogColor: { value: new THREE.Color(preset.fogColor) },
      uFogDensity: { value: preset.fogDensity },
    },
  });
  const water = new THREE.Mesh(waterGeo, waterMat);
  water.rotation.x = -Math.PI / 2;
  water.position.y = WORLD.seaLevel;
  scene.add(water);

  const rng = createRng(seed * 31 + 7);
  const puffCount = 260;
  const puffGeo = new THREE.IcosahedronGeometry(1, 2);
  const cloudMat = new THREE.ShaderMaterial({
    vertexShader: CLOUD_VERT,
    fragmentShader: CLOUD_FRAG,
    transparent: true,
    depthWrite: true,
    uniforms: {
      uSunDir: { value: sunDir.clone() },
      uLitColor: { value: new THREE.Color(preset.cloudLit) },
      uShadeColor: { value: new THREE.Color(preset.cloudShade) },
      uFogColor: { value: new THREE.Color(preset.fogColor) },
    },
  });
  const cloudInst = new THREE.InstancedMesh(puffGeo, cloudMat, puffCount);
  cloudInst.frustumCulled = false;

  const dummy = new THREE.Object3D();
  let idx = 0;
  for (let c = 0; c < 46 && idx < puffCount; c += 1) {
    const cx = (rng() - 0.5) * 5800;
    const cy = 410 + rng() * 440;
    const cz = (rng() - 0.5) * 5800;
    const puffsInCluster = 4 + Math.floor(rng() * 3);
    for (let p = 0; p < puffsInCluster && idx < puffCount; p += 1) {
      const isCore = p === 0;
      const sx = isCore ? 85 + rng() * 65 : 48 + rng() * 56;
      const sy = isCore ? 38 + rng() * 26 : 22 + rng() * 22;
      const ox = isCore ? 0 : (rng() - 0.5) * 135;
      const oy = isCore ? 10 : (rng() - 0.65) * 24;
      const oz = isCore ? 0 : (rng() - 0.5) * 110;
      dummy.position.set(cx + ox, cy + oy, cz + oz);
      dummy.scale.set(sx, sy, sx * 0.86);
      dummy.rotation.set(0, rng() * Math.PI * 2, 0);
      dummy.updateMatrix();
      cloudInst.setMatrixAt(idx, dummy.matrix);
      idx += 1;
    }
  }
  cloudInst.count = idx;
  scene.add(cloudInst);

  // Storm rain streaks for squall preset (1 Points draw call)
  const rainCount = 900;
  const rainPositions = new Float32Array(rainCount * 3);
  for (let i = 0; i < rainCount; i += 1) {
    rainPositions[i * 3] = (rng() - 0.5) * 160;
    rainPositions[i * 3 + 1] = (rng() - 0.5) * 90;
    rainPositions[i * 3 + 2] = (rng() - 0.5) * 160;
  }
  const rainGeo = new THREE.BufferGeometry();
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPositions, 3));
  const rainMat = new THREE.PointsMaterial({
    color: 0xcfe6ff,
    size: 0.42,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
  });
  const rainPoints = new THREE.Points(rainGeo, rainMat);
  rainPoints.visible = Boolean(preset.rain);
  scene.add(rainPoints);

  function setPreset(name) {
    const next = SKY_PRESETS[name] ?? SKY_PRESETS.golden;
    const nextSun = new THREE.Vector3(...next.sunDir).normalize();
    scene.fog.color.setHex(next.fogColor);
    scene.fog.density = next.fogDensity;
    hemi.color.setHex(next.hemiSky);
    hemi.groundColor.setHex(next.hemiGround);
    sun.color.setHex(next.sunColor);
    sun.position.copy(nextSun).multiplyScalar(1800);

    skyMat.uniforms.uZenithColor.value.setRGB(...next.skyZenith);
    skyMat.uniforms.uMidColor.value.setRGB(...next.skyMid);
    skyMat.uniforms.uHorizonColor.value.setRGB(...next.skyHorizon);
    skyMat.uniforms.uSunDir.value.copy(nextSun);

    waterMat.uniforms.uDeepColor.value.setRGB(...next.waterDeep);
    waterMat.uniforms.uMidColor.value.setRGB(...next.waterMid);
    waterMat.uniforms.uShallowColor.value.setRGB(...next.waterShallow);
    waterMat.uniforms.uSunDir.value.copy(nextSun);
    waterMat.uniforms.uFogColor.value.setHex(next.fogColor);
    waterMat.uniforms.uFogDensity.value = next.fogDensity;

    cloudMat.uniforms.uSunDir.value.copy(nextSun);
    cloudMat.uniforms.uLitColor.value.setHex(next.cloudLit);
    cloudMat.uniforms.uShadeColor.value.setHex(next.cloudShade);
    cloudMat.uniforms.uFogColor.value.setHex(next.fogColor);

    rainPoints.visible = Boolean(next.rain);
    return next;
  }

  function update(time, playerPos) {
    waterMat.uniforms.uTime.value = time;
    skyDome.position.set(playerPos.x, 0, playerPos.z);
    sun.position.set(
      playerPos.x + skyMat.uniforms.uSunDir.value.x * 1800,
      skyMat.uniforms.uSunDir.value.y * 1800,
      playerPos.z + skyMat.uniforms.uSunDir.value.z * 1800
    );
    sun.target.position.set(playerPos.x, 0, playerPos.z);
    sun.target.updateMatrixWorld();
    cloudInst.position.x = ((time * 3.2) % 600) - 300;
    if (rainPoints.visible) {
      rainPoints.position.set(playerPos.x, playerPos.y - ((time * 48) % 35) + 18, playerPos.z);
    }
  }

  return { setPreset, update };
}
