import * as THREE from '../vendor/three.module.min.js';
import { RUNWAYS, WORLD } from './config.js';
import { createRng, fbm2D } from './random.js';

function smoothstep(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function runwayBlend(x, z, rwy) {
  const dx = x - rwy.x;
  const dz = z - rwy.z;
  const c = Math.cos(-rwy.headingRad);
  const s = Math.sin(-rwy.headingRad);
  const lx = dx * c - dz * s;
  const lz = dx * s + dz * c;
  const halfW = rwy.width * 0.5 + 88;
  const halfL = rwy.length * 0.5 + 135;
  const wx = 1 - smoothstep(halfW - 30, halfW + 120, Math.abs(lx));
  const wz = 1 - smoothstep(halfL - 40, halfL + 140, Math.abs(lz));
  return wx * wz;
}

export function getTerrainHeight(x, z) {
  const rMain = Math.hypot(x * 0.85, (z - 200) * 0.72);
  const islandA = 1.0 - smoothstep(420, 1950, rMain);

  const rNorth = Math.hypot((x + 980) * 0.9, (z + 1180) * 0.9);
  const islandB = 1.0 - smoothstep(280, 1280, rNorth);

  const rEast = Math.hypot((x - 1350) * 0.85, (z + 650) * 0.85);
  const islandC = 1.0 - smoothstep(220, 1050, rEast);

  const mask = Math.max(islandA, islandB * 0.95, islandC * 0.9);
  const n = fbm2D((x + 3200) * 0.00085, (z + 3200) * 0.00085, 5);
  const ridge = 1.0 - Math.abs(fbm2D((x - 1400) * 0.0014, (z + 900) * 0.0014, 4) * 2 - 1);

  let h = -26 + mask * (42 + n * 165 + Math.pow(ridge, 1.7) * 255);

  // Carve a dramatic volcanic caldera canyon on the northern massif (x ~ -200..400, z ~ -1100..-200)
  const canyonCenter = -120 + Math.sin(z * 0.0032) * 190;
  const canyonDist = Math.abs(x - canyonCenter);
  const canyonMaskZ = smoothstep(-1650, -900, z) * (1 - smoothstep(-250, 200, z));
  const canyonCut = (1 - smoothstep(58, 220, canyonDist)) * canyonMaskZ;
  h -= canyonCut * 185;

  for (const rwy of RUNWAYS) {
    const b = runwayBlend(x, z, rwy);
    if (b > 0.001) {
      h = h * (1 - b) + rwy.elevation * b;
    }
  }

  // Keep the southern approach corridor to Solaris Island Strip open over coastal beach & water
  const rwy0 = RUNWAYS[0];
  const dx0 = x - rwy0.x;
  const dz0 = z - rwy0.z;
  const c0 = Math.cos(-rwy0.headingRad);
  const s0 = Math.sin(-rwy0.headingRad);
  const lx0 = dx0 * c0 - dz0 * s0;
  const lz0 = dx0 * s0 + dz0 * c0;
  if (lz0 > 180) {
    const corrW = 1 - smoothstep(95, 360, Math.abs(lx0));
    const corrL = smoothstep(180, 320, lz0) * (1 - smoothstep(1150, 1500, lz0));
    const corr = corrW * corrL;
    if (corr > 0.001) {
      h = h * (1 - corr) + (-6) * corr;
    }
  }
  return h;
}

function makeAsphaltTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 1024;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#242933';
  ctx.fillRect(0, 0, c.width, c.height);

  for (let i = 0; i < 4500; i += 1) {
    const v = 30 + ((i * 37) % 24);
    ctx.fillStyle = `rgb(${v},${v + 2},${v + 6})`;
    ctx.fillRect((i * 73) % 512, (i * 139) % 1024, 2, 3);
  }

  ctx.fillStyle = '#e8ecf2';
  ctx.fillRect(18, 0, 8, 1024);
  ctx.fillRect(486, 0, 8, 1024);

  for (let y = 30; y < 990; y += 72) {
    ctx.fillRect(250, y, 12, 38);
  }
  for (let k = 0; k < 6; k += 1) {
    const x = 62 + k * 68;
    ctx.fillRect(x, 24, 34, 64);
    ctx.fillRect(x, 936, 34, 64);
  }

  ctx.fillStyle = 'rgba(255, 209, 102, 0.9)';
  ctx.font = 'bold 52px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('04', 256, 152);
  ctx.save();
  ctx.translate(256, 872);
  ctx.rotate(Math.PI);
  ctx.fillText('22', 0, 0);
  ctx.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createRunwayProps(rwy) {
  const group = new THREE.Group();
  group.position.set(rwy.x, rwy.elevation, rwy.z);
  group.rotation.y = -rwy.headingRad;

  const asphalt = new THREE.Mesh(
    new THREE.BoxGeometry(rwy.width, 0.5, rwy.length),
    new THREE.MeshStandardMaterial({ map: makeAsphaltTexture(), roughness: 0.88, metalness: 0.05 })
  );
  asphalt.receiveShadow = true;
  group.add(asphalt);

  const edgeMat = new THREE.MeshBasicMaterial({ color: 0x7ef9c6 });
  const endMat = new THREE.MeshBasicMaterial({ color: 0xff6b6b });
  for (let z = -rwy.length * 0.46; z <= rwy.length * 0.46; z += 44) {
    for (const side of [-1, 1]) {
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.55, 6, 6), edgeMat);
      bulb.position.set(side * (rwy.width * 0.52), 0.65, z);
      group.add(bulb);
    }
  }
  for (let x = -rwy.width * 0.42; x <= rwy.width * 0.42; x += 6) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.7, 1.4), endMat);
    bar.position.set(x, 0.6, rwy.length * 0.5 + 1.5);
    group.add(bar);
  }

  // Dynamic PAPI 4-light glideslope bar on left of approach threshold
  const papiLights = [];
  const papiHousing = new THREE.Mesh(
    new THREE.BoxGeometry(15, 1.2, 2.2),
    new THREE.MeshStandardMaterial({ color: 0x1e2530, roughness: 0.7 })
  );
  papiHousing.position.set(-rwy.width * 0.5 - 12, 0.8, rwy.length * 0.34);
  group.add(papiHousing);
  for (let i = 0; i < 4; i += 1) {
    const mat = new THREE.MeshBasicMaterial({ color: i < 2 ? 0xffffff : 0xff4040 });
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(1.15, 8, 8), mat);
    lamp.position.set(-rwy.width * 0.5 - 17 + i * 3.4, 1.6, rwy.length * 0.34);
    group.add(lamp);
    papiLights.push(mat);
  }

  // Sequenced ALSF approach lead-in lights extending ahead of threshold
  const approachLights = [];
  for (let d = 1; d <= 5; d += 1) {
    const lz = rwy.length * 0.5 + d * 28;
    const mat = new THREE.MeshBasicMaterial({ color: 0xffd166 });
    const bar = new THREE.Mesh(new THREE.BoxGeometry(8, 0.65, 1.2), mat);
    bar.position.set(0, 0.45, lz);
    group.add(bar);
    approachLights.push(mat);
  }

  // Control tower & hangar beside main runway
  const wallMat = new THREE.MeshStandardMaterial({ color: 0xdad5cc, roughness: 0.72 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x35495e, roughness: 0.55, metalness: 0.25 });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x7be0ff,
    emissive: 0x2a7b9b,
    emissiveIntensity: 0.9,
    roughness: 0.16,
  });

  const towerBase = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 5.5, 22, 10), wallMat);
  towerBase.position.set(rwy.width * 0.5 + 24, 11, -30);
  towerBase.castShadow = true;
  towerBase.receiveShadow = true;
  group.add(towerBase);

  const towerCab = new THREE.Mesh(new THREE.CylinderGeometry(6.8, 5.0, 5.2, 10), glassMat);
  towerCab.position.set(rwy.width * 0.5 + 24, 23.5, -30);
  group.add(towerCab);

  const towerRoof = new THREE.Mesh(new THREE.CylinderGeometry(7.2, 7.2, 1.2, 10), roofMat);
  towerRoof.position.set(rwy.width * 0.5 + 24, 26.6, -30);
  group.add(towerRoof);

  const radarDish = new THREE.Mesh(
    new THREE.BoxGeometry(5.6, 1.1, 0.7),
    new THREE.MeshStandardMaterial({ color: 0xffe08a, roughness: 0.4 })
  );
  radarDish.position.set(rwy.width * 0.5 + 24, 28.4, -30);
  group.add(radarDish);

  const hangarMat = new THREE.MeshStandardMaterial({ color: 0xc9d2de, roughness: 0.68, metalness: 0.15 });
  const hangar = new THREE.Mesh(new THREE.BoxGeometry(28, 11, 36), hangarMat);
  hangar.position.set(rwy.width * 0.5 + 30, 5.5, 28);
  hangar.castShadow = true;
  hangar.receiveShadow = true;
  group.add(hangar);

  const hangarBay = new THREE.Mesh(
    new THREE.BoxGeometry(1.2, 7.5, 22),
    new THREE.MeshStandardMaterial({ color: 0x1a2433, roughness: 0.9 })
  );
  hangarBay.position.set(rwy.width * 0.5 + 16.2, 3.75, 28);
  group.add(hangarBay);

  const stripe = new THREE.Mesh(
    new THREE.BoxGeometry(28.4, 1.8, 36.4),
    new THREE.MeshStandardMaterial({ color: 0xe86f38, roughness: 0.5 })
  );
  stripe.position.set(rwy.width * 0.5 + 30, 8.6, 28);
  group.add(stripe);

  return { group, papiLights, approachLights, radarDish, runway: rwy };
}

function makeTerrainDetailTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#e8e8e8';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2400; i += 1) {
    const shade = 205 + ((i * 29) % 45);
    ctx.fillStyle = `rgb(${shade},${shade},${shade})`;
    ctx.fillRect((i * 53) % 256, (i * 97) % 256, 3, 2);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(28, 28);
  return tex;
}

function colorForElevation(y, slope) {
  if (y < 3.5) return [0.84, 0.76, 0.54];
  if (y < 54 && slope < 0.45) return [0.19, 0.48, 0.25];
  if (y < 148 && slope < 0.62) return [0.27, 0.44, 0.23];
  if (y < 245) return [0.38, 0.33, 0.29];
  return [0.66, 0.50, 0.38];
}

export function createTerrain(seed = 1) {
  const group = new THREE.Group();
  const geo = new THREE.PlaneGeometry(WORLD.size, WORLD.size, WORLD.segments, WORLD.segments);
  geo.rotateX(-Math.PI / 2);

  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    pos.setY(i, getTerrainHeight(x, z));
  }
  geo.computeVertexNormals();

  const norms = geo.attributes.normal;
  const colors = new Float32Array(pos.count * 3);
  const rng = createRng(seed * 71 + 9);
  for (let i = 0; i < pos.count; i += 1) {
    const y = pos.getY(i);
    const slope = 1 - norms.getY(i);
    const [r, g, b] = colorForElevation(y, slope);
    const jitter = (rng() - 0.5) * 0.04;
    colors[i * 3] = Math.min(1, Math.max(0, r + jitter));
    colors[i * 3 + 1] = Math.min(1, Math.max(0, g + jitter));
    colors[i * 3 + 2] = Math.min(1, Math.max(0, b + jitter));
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const terrainMesh = new THREE.Mesh(
    geo,
    new THREE.MeshStandardMaterial({
      map: makeTerrainDetailTexture(),
      vertexColors: true,
      roughness: 0.9,
      metalness: 0.02,
      flatShading: false,
    })
  );
  terrainMesh.receiveShadow = true;
  group.add(terrainMesh);

  const runwayBundles = RUNWAYS.map((rwy) => {
    const bundle = createRunwayProps(rwy);
    group.add(bundle.group);
    return bundle;
  });

  // Instanced coastal pine groves on gentle slopes
  const treeCount = 650;
  const trunkGeo = new THREE.CylinderGeometry(0.6, 0.9, 5, 5);
  const crownGeo = new THREE.ConeGeometry(4.4, 14, 6);
  const trunks = new THREE.InstancedMesh(
    trunkGeo,
    new THREE.MeshStandardMaterial({ color: 0x4b382a, roughness: 0.95 }),
    treeCount
  );
  const crowns = new THREE.InstancedMesh(
    crownGeo,
    new THREE.MeshStandardMaterial({ color: 0x1e4d2b, roughness: 0.88, flatShading: true }),
    treeCount
  );
  crowns.castShadow = true;

  const dummy = new THREE.Object3D();
  let placed = 0;
  for (let attempt = 0; attempt < 4000 && placed < treeCount; attempt += 1) {
    const x = (rng() - 0.5) * 4400;
    const z = (rng() - 0.5) * 4400;
    const y = getTerrainHeight(x, z);
    if (y < 6 || y > 130) continue;
    let nearRwy = false;
    for (const rwy of RUNWAYS) {
      if (Math.hypot(x - rwy.x, z - rwy.z) < rwy.length * 0.65) {
        nearRwy = true;
        break;
      }
    }
    if (nearRwy) continue;
    const scale = 0.75 + rng() * 0.95;
    dummy.position.set(x, y + 0.8 * scale, z);
    dummy.scale.setScalar(scale);
    dummy.rotation.y = rng() * Math.PI * 2;
    dummy.updateMatrix();
    trunks.setMatrixAt(placed, dummy.matrix);

    dummy.position.set(x, y + 7.2 * scale, z);
    dummy.updateMatrix();
    crowns.setMatrixAt(placed, dummy.matrix);
    placed += 1;
  }
  trunks.count = placed;
  crowns.count = placed;
  group.add(trunks, crowns);

  // Coastal headland lighthouse with rotating beam near main island south cape
  const lhX = 410;
  const lhZ = 1280;
  const lhY = Math.max(8, getTerrainHeight(lhX, lhZ));
  const lighthouse = new THREE.Group();
  lighthouse.position.set(lhX, lhY, lhZ);
  const lhShaft = new THREE.Mesh(
    new THREE.CylinderGeometry(2.2, 3.6, 26, 10),
    new THREE.MeshStandardMaterial({ color: 0xf4f1ea, roughness: 0.7 })
  );
  lhShaft.position.y = 13;
  const lhLamp = new THREE.Mesh(
    new THREE.SphereGeometry(2.4, 10, 10),
    new THREE.MeshBasicMaterial({ color: 0xffe484 })
  );
  lhLamp.position.y = 27.5;
  const beam = new THREE.Mesh(
    new THREE.ConeGeometry(16, 130, 14, 1, true),
    new THREE.MeshBasicMaterial({
      color: 0xffe89e,
      transparent: true,
      opacity: 0.16,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  beam.rotation.z = Math.PI / 2;
  beam.position.set(65, 27.5, 0);
  lighthouse.add(lhShaft, lhLamp, beam);
  group.add(lighthouse);

  function update(time, playerPos) {
    beam.parent.rotation.y = time * 0.9;
    const seq = Math.floor(time * 8) % 5;
    for (const bundle of runwayBundles) {
      bundle.radarDish.rotation.y = time * 1.4;
      for (let i = 0; i < bundle.approachLights.length; i += 1) {
        const bright = (bundle.approachLights.length - 1 - i) === seq;
        bundle.approachLights[i].color.setHex(bright ? 0xffffff : 0xffb648);
      }
      const rwy = bundle.runway;
      const dx = playerPos.x - rwy.x;
      const dz = playerPos.z - rwy.z;
      const dist = Math.max(30, Math.hypot(dx, dz));
      const angleDeg = (Math.atan2(playerPos.y - rwy.elevation, dist) * 180) / Math.PI;
      const whiteCount = angleDeg > 5.5 ? 4 : angleDeg > 4.2 ? 3 : angleDeg > 3.1 ? 2 : angleDeg > 2.2 ? 1 : 0;
      for (let i = 0; i < 4; i += 1) {
        bundle.papiLights[i].color.setHex(i < whiteCount ? 0xffffff : 0xff3b3b);
      }
    }
  }

  return { group, update };
}
