import * as THREE from '../vendor/three.module.min.js';
import { SKY_PRESETS, WORLD } from './config.js';
import { createRng } from './random.js';

const SKY_VERT = `
varying vec3 vWorldPos;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldPos = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;

const SKY_FRAG = `
uniform vec3 uTopColor;
uniform vec3 uHorizonColor;
uniform vec3 uSunDir;
varying vec3 vWorldPos;
void main() {
  vec3 dir = normalize(vWorldPos);
  float h = clamp(dir.y, 0.0, 1.0);
  vec3 sky = mix(uHorizonColor, uTopColor, pow(h, 0.52));
  float sunAmt = max(dot(dir, normalize(uSunDir)), 0.0);
  sky += vec3(1.0, 0.68, 0.34) * pow(sunAmt, 10.0) * 0.45;
  sky += vec3(1.0, 0.94, 0.80) * smoothstep(0.9982, 0.9994, sunAmt) * 1.4;
  gl_FragColor = vec4(sky, 1.0);
}`;

const WATER_VERT = `
uniform float uTime;
varying vec3 vWorldPos;
varying vec2 vWaveSlope;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  float w1 = sin(wp.x * 0.032 + uTime * 1.5);
  float w2 = cos(wp.z * 0.044 - uTime * 1.15);
  float w3 = sin((wp.x + wp.z) * 0.075 + uTime * 2.1) * 0.35;
  wp.y += (w1 + w2) * 0.36 + w3;
  vWorldPos = wp.xyz;
  vWaveSlope = vec2(cos(wp.x * 0.032 + uTime * 1.5) * 0.08, -sin(wp.z * 0.044 - uTime * 1.15) * 0.08);
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;

const WATER_FRAG = `
uniform vec3 uDeepColor;
uniform vec3 uShallowColor;
uniform vec3 uSunDir;
uniform vec3 uFogColor;
uniform float uFogDensity;
varying vec3 vWorldPos;
varying vec2 vWaveSlope;
void main() {
  vec3 viewDir = normalize(cameraPosition - vWorldPos);
  vec3 normal = normalize(vec3(-vWaveSlope.x, 1.0, -vWaveSlope.y));
  float fresnel = pow(1.0 - max(dot(viewDir, normal), 0.0), 2.8);
  vec3 base = mix(uDeepColor, uShallowColor, 0.28 + fresnel * 0.72);
  vec3 halfVec = normalize(normalize(uSunDir) + viewDir);
  float spec = pow(max(dot(normal, halfVec), 0.0), 120.0);
  float broad = pow(max(dot(normal, halfVec), 0.0), 18.0);
  vec3 color = base + vec3(1.0, 0.85, 0.56) * (spec * 1.45 + broad * 0.22);
  float dist = length(cameraPosition - vWorldPos);
  float fog = 1.0 - exp(-uFogDensity * uFogDensity * dist * dist);
  color = mix(color, uFogColor, clamp(fog, 0.0, 1.0));
  gl_FragColor = vec4(color, 1.0);
}`;

export function createAtmosphere(scene, presetName = 'golden', seed = 1) {
  const preset = SKY_PRESETS[presetName] ?? SKY_PRESETS.golden;
  const sunDir = new THREE.Vector3(...preset.sunDir).normalize();

  scene.fog = new THREE.FogExp2(preset.fogColor, preset.fogDensity);

  const hemi = new THREE.HemisphereLight(0xffdfba, 0x26384d, 0.9);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight(preset.sunColor, 2.3);
  sun.position.copy(sunDir).multiplyScalar(1800);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.camera.near = 200;
  sun.shadow.camera.far = 3600;
  const d = 1400;
  sun.shadow.camera.left = -d;
  sun.shadow.camera.right = d;
  sun.shadow.camera.top = d;
  sun.shadow.camera.bottom = -d;
  scene.add(sun);

  const skyMat = new THREE.ShaderMaterial({
    vertexShader: SKY_VERT,
    fragmentShader: SKY_FRAG,
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTopColor: { value: new THREE.Color(...preset.skyTop) },
      uHorizonColor: { value: new THREE.Color(...preset.skyHorizon) },
      uSunDir: { value: sunDir },
    },
  });
  const skyDome = new THREE.Mesh(new THREE.SphereGeometry(5200, 28, 18), skyMat);
  scene.add(skyDome);

  const waterMat = new THREE.ShaderMaterial({
    vertexShader: WATER_VERT,
    fragmentShader: WATER_FRAG,
    uniforms: {
      uTime: { value: 0 },
      uDeepColor: { value: new THREE.Color(...preset.waterDeep) },
      uShallowColor: { value: new THREE.Color(...preset.waterShallow) },
      uSunDir: { value: sunDir },
      uFogColor: { value: new THREE.Color(preset.fogColor) },
      uFogDensity: { value: preset.fogDensity },
    },
  });
  const water = new THREE.Mesh(new THREE.PlaneGeometry(WORLD.size * 1.6, WORLD.size * 1.6, 64, 64), waterMat);
  water.rotation.x = -Math.PI / 2;
  water.position.y = WORLD.seaLevel;
  scene.add(water);

  // Warm backlit sunlit cumulus cloud clusters
  const clouds = new THREE.Group();
  const cloudMat = new THREE.MeshStandardMaterial({
    color: 0xfff5e8,
    emissive: 0xa66e54,
    emissiveIntensity: 0.45,
    roughness: 0.96,
    transparent: true,
    opacity: 0.86,
  });
  const puffGeo = new THREE.IcosahedronGeometry(1, 2);
  const rng = createRng(seed * 31 + 3);
  for (let i = 0; i < 42; i += 1) {
    const cluster = new THREE.Group();
    cluster.position.set(
      (rng() - 0.5) * 4800,
      360 + rng() * 440,
      (rng() - 0.5) * 4800
    );
    const puffs = 3 + Math.floor(rng() * 4);
    for (let p = 0; p < puffs; p += 1) {
      const puff = new THREE.Mesh(puffGeo, cloudMat);
      const sx = 46 + rng() * 64;
      const sy = 18 + rng() * 22;
      puff.scale.set(sx, sy, sx * 0.8);
      puff.position.set((rng() - 0.5) * 90, (rng() - 0.5) * 18, (rng() - 0.5) * 60);
      cluster.add(puff);
    }
    clouds.add(cluster);
  }
  scene.add(clouds);

  function setPreset(name) {
    const next = SKY_PRESETS[name] ?? SKY_PRESETS.golden;
    const nextSun = new THREE.Vector3(...next.sunDir).normalize();
    scene.fog.color.setHex(next.fogColor);
    scene.fog.density = next.fogDensity;
    sun.color.setHex(next.sunColor);
    sun.position.copy(nextSun).multiplyScalar(1800);
    skyMat.uniforms.uTopColor.value.setRGB(...next.skyTop);
    skyMat.uniforms.uHorizonColor.value.setRGB(...next.skyHorizon);
    skyMat.uniforms.uSunDir.value.copy(nextSun);
    waterMat.uniforms.uDeepColor.value.setRGB(...next.waterDeep);
    waterMat.uniforms.uShallowColor.value.setRGB(...next.waterShallow);
    waterMat.uniforms.uSunDir.value.copy(nextSun);
    waterMat.uniforms.uFogColor.value.setHex(next.fogColor);
    waterMat.uniforms.uFogDensity.value = next.fogDensity;
    return next;
  }

  function update(time, playerPos) {
    waterMat.uniforms.uTime.value = time;
    skyDome.position.set(playerPos.x, 0, playerPos.z);
    for (const c of clouds.children) {
      c.position.x += 0.04;
      if (c.position.x > 2600) c.position.x = -2600;
    }
  }

  return { setPreset, update };
}
