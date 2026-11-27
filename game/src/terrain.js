import * as THREE from '../vendor/three.module.min.js';
import { BRIDGE, RUNWAYS, THERMALS, WORLD } from './config.js';
import { createRng, fbm2D, valueNoise2D } from './random.js';

function smoothstep(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function ridgedNoise(x, z, octaves = 4) {
  let sum = 0;
  let amp = 0.5;
  let freq = 1.0;
  let norm = 0;
  for (let i = 0; i < octaves; i += 1) {
    const v = 1 - Math.abs(valueNoise2D(x * freq, z * freq) * 2 - 1);
    sum += v * v * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2.07;
  }
  return sum / norm;
}

function runwayBlend(x, z, rwy) {
  if (rwy.isCarrier) return 0;
  const dx = x - rwy.x;
  const dz = z - rwy.z;
  const c = Math.cos(-rwy.headingRad);
  const s = Math.sin(-rwy.headingRad);
  const lx = dx * c - dz * s;
  const lz = dx * s + dz * c;
  const halfW = rwy.width * 0.5 + 84;
  const halfL = rwy.length * 0.5 + 135;
  const wx = 1 - smoothstep(halfW - 30, halfW + 125, Math.abs(lx));
  const wz = 1 - smoothstep(halfL - 40, halfL + 145, Math.abs(lz));
  return wx * wz;
}

export function getTerrainHeight(x, z) {
  const rMain = Math.hypot((x - 40) * 0.82, (z - 180) * 0.72);
  const islandA = 1.0 - smoothstep(460, 2050, rMain);

  const rWest = Math.hypot((x + 620) * 1.05, (z - 1320) * 0.95);
  const headlandWest = (1.0 - smoothstep(140, 640, rWest)) * 0.78;

  const rNorth = Math.hypot((x + 980) * 0.88, (z + 1180) * 0.88);
  const islandB = 1.0 - smoothstep(300, 1340, rNorth);

  const rEast = Math.hypot((x - 1350) * 0.85, (z + 620) * 0.85);
  const islandC = 1.0 - smoothstep(240, 1080, rEast);

  const mask = Math.max(islandA, headlandWest, islandB * 0.96, islandC * 0.92);
  const macro = fbm2D((x + 3200) * 0.00082, (z + 3200) * 0.00082, 5);
  const ridge = ridgedNoise((x - 1400) * 0.00145, (z + 900) * 0.00145, 4);
  const crag = ridgedNoise((x + 710) * 0.0054, (z - 430) * 0.0054, 3);

  let h = -24 + mask * (38 + macro * 158 + Math.pow(ridge, 1.45) * 265 + crag * 28 * mask);

  // Carve Solaris Strait channel under the suspension bridge so pilots can thread beneath the deck
  const bdx = x - BRIDGE.x;
  const bdz = z - BRIDGE.z;
  const bc = Math.cos(-BRIDGE.headingRad);
  const bs = Math.sin(-BRIDGE.headingRad);
  const blx = bdx * bc - bdz * bs;
  const blz = bdx * bs + bdz * bc;
  const straitChannel = (1 - smoothstep(75, 195, Math.abs(blx))) * (1 - smoothstep(140, 420, Math.abs(blz)));
  if (straitChannel > 0.001) {
    h = h * (1 - straitChannel) + (-11) * straitChannel;
  }

  const canyonCenter = -135 + Math.sin(z * 0.0032) * 185;
  const canyonDist = Math.abs(x - canyonCenter);
  const canyonMaskZ = smoothstep(-1680, -920, z) * (1 - smoothstep(-220, 220, z));
  const canyonCut = (1 - smoothstep(54, 215, canyonDist)) * canyonMaskZ;
  h -= canyonCut * 195;

  for (const rwy of RUNWAYS) {
    const b = runwayBlend(x, z, rwy);
    if (b > 0.001) {
      h = h * (1 - b) + rwy.elevation * b;
    }
  }

  // Keep southern approach corridor to Solaris Island Strip clear over coastal lagoon
  const rwy0 = RUNWAYS[0];
  const dx0 = x - rwy0.x;
  const dz0 = z - rwy0.z;
  const c0 = Math.cos(-rwy0.headingRad);
  const s0 = Math.sin(-rwy0.headingRad);
  const lx0 = dx0 * c0 - dz0 * s0;
  const lz0 = dx0 * s0 + dz0 * c0;
  if (lz0 > 185) {
    const corrW = 1 - smoothstep(95, 350, Math.abs(lx0));
    const corrL = smoothstep(185, 330, lz0) * (1 - smoothstep(1150, 1520, lz0));
    const corr = corrW * corrL;
    if (corr > 0.001) {
      h = h * (1 - corr) + (-7.5) * corr;
    }
  }
  return h;
}

function makeAsphaltTexture(numA = '04', numB = '22') {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 1024;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#212630';
  ctx.fillRect(0, 0, 512, 1024);

  for (let i = 0; i < 6500; i += 1) {
    const v = 26 + ((i * 37) % 28);
    ctx.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
    ctx.fillRect((i * 73) % 512, (i * 139) % 1024, 2, 3);
  }

  ctx.fillStyle = 'rgba(10, 12, 16, 0.42)';
  for (let s = 0; s < 26; s += 1) {
    const sx = 148 + ((s * 41) % 216);
    ctx.fillRect(sx, 165 + (s % 5) * 12, 5, 115);
    ctx.fillRect(sx, 735 - (s % 5) * 12, 5, 115);
  }

  ctx.fillStyle = '#edf1f7';
  ctx.fillRect(20, 0, 8, 1024);
  ctx.fillRect(484, 0, 8, 1024);

  for (let y = 36; y < 988; y += 68) {
    ctx.fillRect(250, y, 12, 36);
  }
  for (let k = 0; k < 6; k += 1) {
    const x = 58 + k * 70;
    ctx.fillRect(x, 22, 32, 62);
    ctx.fillRect(x, 940, 32, 62);
  }
  ctx.fillRect(92, 210, 44, 78);
  ctx.fillRect(376, 210, 44, 78);
  ctx.fillRect(92, 736, 44, 78);
  ctx.fillRect(376, 736, 44, 78);

  ctx.fillStyle = '#ffd166';
  ctx.font = 'bold 54px monospace';
  ctx.textAlign = 'center';
  ctx.fillText(numA, 256, 154);
  ctx.save();
  ctx.translate(256, 870);
  ctx.rotate(Math.PI);
  ctx.fillText(numB, 0, 0);
  ctx.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function makeTerrainDetailMaps() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#d8d8d8';
  ctx.fillRect(0, 0, 512, 512);

  for (let y = 0; y < 512; y += 4) {
    const band = Math.sin(y * 0.11) * 14 + Math.cos(y * 0.037) * 9;
    const v = Math.round(212 + band);
    ctx.fillStyle = `rgba(${v},${v},${v},0.45)`;
    ctx.fillRect(0, y, 512, 3);
  }
  for (let i = 0; i < 9000; i += 1) {
    const shade = 168 + ((i * 31) % 82);
    ctx.fillStyle = `rgb(${shade},${shade},${shade})`;
    ctx.fillRect((i * 83) % 512, (i * 149) % 512, (i % 4) + 1, (i % 3) + 1);
  }
  ctx.strokeStyle = 'rgba(120, 120, 120, 0.28)';
  ctx.lineWidth = 1.5;
  for (let k = 0; k < 48; k += 1) {
    ctx.beginPath();
    const sy = (k * 43) % 512;
    ctx.moveTo(0, sy);
    for (let x = 32; x <= 512; x += 32) {
      ctx.lineTo(x, sy + Math.sin(x * 0.04 + k) * 6);
    }
    ctx.stroke();
  }

  const colorMap = new THREE.CanvasTexture(c);
  colorMap.wrapS = THREE.RepeatWrapping;
  colorMap.wrapT = THREE.RepeatWrapping;
  colorMap.repeat.set(46, 46);
  colorMap.anisotropy = 8;

  return colorMap;
}

function createRunwayProps(rwy) {
  const group = new THREE.Group();
  group.position.set(rwy.x, rwy.elevation, rwy.z);
  group.rotation.y = -rwy.headingRad;

  const apron = new THREE.Mesh(
    new THREE.BoxGeometry(rwy.width + 62, 0.32, rwy.length * 0.44),
    new THREE.MeshStandardMaterial({ color: 0x2d333f, roughness: 0.92 })
  );
  apron.position.set(24, -0.05, 0);
  apron.receiveShadow = true;
  group.add(apron);

  const asphalt = new THREE.Mesh(
    new THREE.BoxGeometry(rwy.width, 0.52, rwy.length),
    new THREE.MeshStandardMaterial({
      map: makeAsphaltTexture(rwy.numText, rwy.recipCode),
      roughness: 0.84,
      metalness: 0.06,
    })
  );
  asphalt.receiveShadow = true;
  group.add(asphalt);

  const edgeMat = new THREE.MeshBasicMaterial({ color: 0x8effd4 });
  const endMat = new THREE.MeshBasicMaterial({ color: 0xff5e5e });
  const bulbGeo = new THREE.SphereGeometry(0.62, 6, 6);
  for (let z = -rwy.length * 0.47; z <= rwy.length * 0.47; z += 36) {
    for (const side of [-1, 1]) {
      const bulb = new THREE.Mesh(bulbGeo, edgeMat);
      bulb.position.set(side * (rwy.width * 0.53), 0.72, z);
      group.add(bulb);
    }
  }
  for (let x = -rwy.width * 0.44; x <= rwy.width * 0.44; x += 5.5) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.75, 1.4), endMat);
    bar.position.set(x, 0.65, rwy.length * 0.5 + 1.5);
    group.add(bar);
  }

  const papiLights = [];
  const papiHousing = new THREE.Mesh(
    new THREE.BoxGeometry(16, 1.3, 2.4),
    new THREE.MeshStandardMaterial({ color: 0x1b222c, roughness: 0.7 })
  );
  papiHousing.position.set(-rwy.width * 0.5 - 13, 0.8, rwy.length * 0.34);
  group.add(papiHousing);
  for (let i = 0; i < 4; i += 1) {
    const mat = new THREE.MeshBasicMaterial({ color: i < 2 ? 0xffffff : 0xff3b3b });
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(1.25, 8, 8), mat);
    lamp.position.set(-rwy.width * 0.5 - 18.2 + i * 3.5, 1.65, rwy.length * 0.34);
    group.add(lamp);
    papiLights.push(mat);
  }

  const approachLights = [];
  const strutMat = new THREE.MeshStandardMaterial({ color: 0x455264, roughness: 0.7 });
  for (let d = 1; d <= 6; d += 1) {
    const lz = rwy.length * 0.5 + d * 26;
    const mat = new THREE.MeshBasicMaterial({ color: 0xffd166 });
    const bar = new THREE.Mesh(new THREE.BoxGeometry(9.5, 0.72, 1.3), mat);
    bar.position.set(0, 0.55, lz);
    group.add(bar);
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.45, 12, 6), strutMat);
    post.position.set(0, -5.5, lz);
    group.add(post);
    approachLights.push(mat);
  }

  const wallMat = new THREE.MeshStandardMaterial({ color: 0xe3ded4, roughness: 0.68 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x2d4256, roughness: 0.5, metalness: 0.28 });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x7be4ff,
    emissive: 0x2f88ab,
    emissiveIntensity: 0.95,
    roughness: 0.14,
  });
  const accentMat = new THREE.MeshStandardMaterial({ color: 0xe86a33, roughness: 0.45 });

  const tx = rwy.width * 0.5 + 26;
  const towerBase = new THREE.Mesh(new THREE.CylinderGeometry(4.4, 5.8, 24, 10), wallMat);
  towerBase.position.set(tx, 12, -32);
  towerBase.castShadow = true;
  group.add(towerBase);

  const towerStripe = new THREE.Mesh(new THREE.CylinderGeometry(4.65, 4.85, 3.2, 10), accentMat);
  towerStripe.position.set(tx, 19.5, -32);
  group.add(towerStripe);

  const towerCab = new THREE.Mesh(new THREE.CylinderGeometry(7.2, 5.2, 5.6, 10), glassMat);
  towerCab.position.set(tx, 25.8, -32);
  group.add(towerCab);

  const towerRoof = new THREE.Mesh(new THREE.CylinderGeometry(7.6, 7.6, 1.3, 10), roofMat);
  towerRoof.position.set(tx, 29.1, -32);
  group.add(towerRoof);

  const radarDish = new THREE.Mesh(
    new THREE.BoxGeometry(6.2, 1.2, 0.8),
    new THREE.MeshStandardMaterial({ color: 0xffe08a, roughness: 0.35 })
  );
  radarDish.position.set(tx, 31.0, -32);
  group.add(radarDish);

  const hangarMat = new THREE.MeshStandardMaterial({ color: 0xd0d8e2, roughness: 0.62, metalness: 0.18 });
  for (const hz of [26, 72]) {
    const hangar = new THREE.Mesh(new THREE.BoxGeometry(28, 10.5, 34), hangarMat);
    hangar.position.set(tx + 6, 5.25, hz);
    hangar.castShadow = true;
    hangar.receiveShadow = true;
    group.add(hangar);

    const archRoof = new THREE.Mesh(new THREE.CylinderGeometry(14, 14, 34, 12, 1, false, 0, Math.PI), roofMat);
    archRoof.rotation.z = Math.PI / 2;
    archRoof.rotation.y = Math.PI / 2;
    archRoof.scale.set(1, 0.32, 1);
    archRoof.position.set(tx + 6, 10.5, hz);
    group.add(archRoof);

    const bay = new THREE.Mesh(
      new THREE.BoxGeometry(1.2, 7.6, 22),
      new THREE.MeshStandardMaterial({ color: 0x16202e, roughness: 0.9, emissive: 0x293b4f, emissiveIntensity: 0.35 })
    );
    bay.position.set(tx - 7.8, 3.8, hz);
    group.add(bay);
  }

  for (const fz of [-72, -88]) {
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(5.2, 5.2, 7.5, 14), wallMat);
    tank.position.set(tx + 10, 3.75, fz);
    tank.castShadow = true;
    group.add(tank);
  }

  const sockPole = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 9, 6), strutMat);
  sockPole.position.set(-rwy.width * 0.5 - 14, 4.5, -20);
  const windsock = new THREE.Mesh(new THREE.ConeGeometry(0.95, 4.2, 8, 1, true), accentMat);
  windsock.rotation.z = -Math.PI / 2;
  windsock.position.set(-rwy.width * 0.5 - 11.8, 8.6, -20);
  group.add(sockPole, windsock);

  return { group, papiLights, approachLights, radarDish, windsock, runway: rwy };
}

function colorForTerrain(y, slope, microNoise) {
  // Steep rock cliff face splatting at any altitude eliminates smooth Play-Doh hillsides
  const cliffBlend = smoothstep(0.27, 0.52, slope);
  let r;
  let g;
  let b;

  if (y < 0.6) {
    r = 0.56; g = 0.54; b = 0.44;
  } else if (y < 5.5) {
    const t = smoothstep(0.6, 5.5, y);
    r = 0.88 - t * 0.48;
    g = 0.80 - t * 0.28;
    b = 0.58 - t * 0.32;
  } else if (y < 68) {
    const t = smoothstep(5.5, 68, y);
    r = 0.20 + t * 0.08 + microNoise * 0.05;
    g = 0.50 - t * 0.06 + microNoise * 0.06;
    b = 0.22 - t * 0.03;
  } else if (y < 165) {
    const t = smoothstep(68, 165, y);
    r = 0.26 + t * 0.16 + microNoise * 0.05;
    g = 0.44 - t * 0.10 + microNoise * 0.04;
    b = 0.20 + t * 0.06;
  } else if (y < 245) {
    const t = smoothstep(165, 245, y);
    r = 0.44 + t * 0.14;
    g = 0.35 + t * 0.05;
    b = 0.29 + t * 0.04;
  } else {
    const t = smoothstep(245, 315, y);
    r = 0.62 + t * 0.24;
    g = 0.48 + t * 0.34;
    b = 0.40 + t * 0.40;
  }

  const strata = Math.sin(y * 0.24 + microNoise * 4.0) * 0.05;
  const rockR = 0.34 + strata + (y > 140 ? 0.09 : 0);
  const rockG = 0.31 + strata * 0.8;
  const rockB = 0.29 + strata * 0.6;

  return [
    r * (1 - cliffBlend) + rockR * cliffBlend,
    g * (1 - cliffBlend) + rockG * cliffBlend,
    b * (1 - cliffBlend) + rockB * cliffBlend,
  ];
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
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const slope = 1 - norms.getY(i);
    const micro = valueNoise2D(x * 0.018, z * 0.018) - 0.5;
    const [r, g, b] = colorForTerrain(y, slope, micro);
    const jitter = (rng() - 0.5) * 0.025;
    colors[i * 3] = Math.min(1, Math.max(0, r + jitter));
    colors[i * 3 + 1] = Math.min(1, Math.max(0, g + jitter));
    colors[i * 3 + 2] = Math.min(1, Math.max(0, b + jitter));
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const detailTex = makeTerrainDetailMaps();
  const terrainMesh = new THREE.Mesh(
    geo,
    new THREE.MeshStandardMaterial({
      map: detailTex,
      bumpMap: detailTex,
      bumpScale: 3.2,
      vertexColors: true,
      roughness: 0.88,
      metalness: 0.03,
    })
  );
  terrainMesh.receiveShadow = true;
  group.add(terrainMesh);

  const landRunways = RUNWAYS.filter((r) => !r.isCarrier);
  const runwayBundles = landRunways.map((rwy) => {
    const bundle = createRunwayProps(rwy);
    group.add(bundle.group);
    return bundle;
  });

  // Dense, GPU-instanced two-tier pine forests + coastal boulders (only 3 draw calls total)
  const treeCount = 1850;
  const trunkGeo = new THREE.CylinderGeometry(0.55, 0.85, 5.2, 5);
  const crownGeo = new THREE.ConeGeometry(4.8, 15.5, 6);
  const trunks = new THREE.InstancedMesh(
    trunkGeo,
    new THREE.MeshStandardMaterial({ color: 0x4b3626, roughness: 0.95 }),
    treeCount
  );
  const crowns = new THREE.InstancedMesh(
    crownGeo,
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.84, flatShading: true }),
    treeCount
  );
  crowns.castShadow = true;

  const dummy = new THREE.Object3D();
  const tint = new THREE.Color();
  let placed = 0;
  for (let attempt = 0; attempt < 9500 && placed < treeCount; attempt += 1) {
    const x = (rng() - 0.5) * 4800;
    const z = (rng() - 0.5) * 4800;
    const y = getTerrainHeight(x, z);
    if (y < 6.5 || y > 155) continue;
    const hDx = Math.abs(getTerrainHeight(x + 8, z) - y);
    if (hDx > 4.6) continue;

    let blocked = false;
    for (const rwy of landRunways) {
      if (Math.hypot(x - rwy.x, z - rwy.z) < rwy.length * 0.62) {
        blocked = true;
        break;
      }
    }
    if (blocked) continue;

    const scale = 0.78 + rng() * 1.18;
    dummy.position.set(x, y + 1.2 * scale, z);
    dummy.scale.setScalar(scale);
    dummy.rotation.set(0, rng() * Math.PI * 2, 0);
    dummy.updateMatrix();
    trunks.setMatrixAt(placed, dummy.matrix);

    dummy.position.set(x, y + 7.8 * scale, z);
    dummy.updateMatrix();
    crowns.setMatrixAt(placed, dummy.matrix);
    tint.setHSL(0.31 + (rng() - 0.5) * 0.06, 0.46 + rng() * 0.16, 0.20 + rng() * 0.12);
    crowns.setColorAt(placed, tint);
    placed += 1;
  }
  trunks.count = placed;
  crowns.count = placed;
  if (crowns.instanceColor) crowns.instanceColor.needsUpdate = true;
  group.add(trunks, crowns);

  const rockCount = 180;
  const rocks = new THREE.InstancedMesh(
    new THREE.DodecahedronGeometry(1, 0),
    new THREE.MeshStandardMaterial({ color: 0x787066, roughness: 0.9, flatShading: true }),
    rockCount
  );
  let rPlaced = 0;
  for (let a = 0; a < 3600 && rPlaced < rockCount; a += 1) {
    const rx = (rng() - 0.5) * 4600;
    const rz = (rng() - 0.5) * 4600;
    const ry = getTerrainHeight(rx, rz);
    if (ry < -2.2 || ry > 2.4) continue;
    let nearRwy = false;
    for (const rwy of landRunways) {
      if (Math.hypot(rx - rwy.x, rz - rwy.z) < rwy.length * 0.8) nearRwy = true;
    }
    if (nearRwy) continue;
    const sx = 3.2 + rng() * 6.5;
    dummy.position.set(rx, ry - sx * 0.12, rz);
    dummy.scale.set(sx, sx * (0.45 + rng() * 0.45), sx * (0.7 + rng() * 0.4));
    dummy.rotation.set(rng() * 0.3, rng() * Math.PI * 2, rng() * 0.3);
    dummy.updateMatrix();
    rocks.setMatrixAt(rPlaced, dummy.matrix);
    rPlaced += 1;
  }
  rocks.count = rPlaced;
  group.add(rocks);

  const thermalRings = [];
  const ringGeo = new THREE.TorusGeometry(1, 0.025, 8, 28);
  ringGeo.rotateX(Math.PI / 2);
  for (const th of THERMALS) {
    const baseH = Math.max(2, getTerrainHeight(th.x, th.z));
    const colGroup = new THREE.Group();
    colGroup.position.set(th.x, baseH, th.z);

    const core = new THREE.Mesh(
      new THREE.CylinderGeometry(th.radius * 0.28, th.radius * 0.46, th.topY - baseH, 14, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0xffb35c,
        transparent: true,
        opacity: 0.11,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    core.position.y = (th.topY - baseH) * 0.5;
    colGroup.add(core);

    const rings = [];
    for (let k = 0; k < 4; k += 1) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0x7ef9c6,
        transparent: true,
        opacity: 0.35,
        depthWrite: false,
      });
      const rm = new THREE.Mesh(ringGeo, mat);
      rm.scale.setScalar(th.radius * 0.52);
      colGroup.add(rm);
      rings.push({ mesh: rm, mat, phase: k / 4, span: th.topY - baseH });
    }
    group.add(colGroup);
    thermalRings.push(...rings);
  }

  function update(time, playerPos) {
    const seq = Math.floor(time * 9) % 6;
    for (const bundle of runwayBundles) {
      bundle.radarDish.rotation.y = time * 1.5;
      bundle.windsock.rotation.y = Math.sin(time * 3.1) * 0.18;
      for (let i = 0; i < bundle.approachLights.length; i += 1) {
        const bright = bundle.approachLights.length - 1 - i === seq;
        bundle.approachLights[i].color.setHex(bright ? 0xffffff : 0xffb347);
      }
      const rwy = bundle.runway;
      const dist = Math.max(30, Math.hypot(playerPos.x - rwy.x, playerPos.z - rwy.z));
      const angleDeg = (Math.atan2(playerPos.y - rwy.elevation, dist) * 180) / Math.PI;
      const whiteCount = angleDeg > 5.4 ? 4 : angleDeg > 4.1 ? 3 : angleDeg > 3.0 ? 2 : angleDeg > 2.1 ? 1 : 0;
      for (let i = 0; i < 4; i += 1) {
        bundle.papiLights[i].color.setHex(i < whiteCount ? 0xffffff : 0xff3b3b);
      }
    }

    for (const r of thermalRings) {
      const p = (r.phase + time * 0.22) % 1;
      r.mesh.position.y = 8 + p * r.span;
      r.mat.opacity = Math.sin(p * Math.PI) * 0.42;
    }
  }

  return { group, update };
}
