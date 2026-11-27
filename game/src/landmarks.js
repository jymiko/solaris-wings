import * as THREE from '../vendor/three.module.min.js';
import { BRIDGE, RUNWAYS } from './config.js';
import { createRng } from './random.js';
import { getTerrainHeight } from './terrain.js';

function makeCarrierDeckTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 1024;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#252b35';
  ctx.fillRect(0, 0, 512, 1024);

  for (let i = 0; i < 4800; i += 1) {
    const v = 32 + ((i * 29) % 22);
    ctx.fillStyle = `rgb(${v},${v + 3},${v + 7})`;
    ctx.fillRect((i * 67) % 512, (i * 131) % 1024, 2, 3);
  }

  ctx.strokeStyle = '#f4f7fb';
  ctx.lineWidth = 8;
  ctx.strokeRect(24, 18, 464, 988);

  ctx.strokeStyle = '#ffd166';
  ctx.lineWidth = 6;
  ctx.setLineDash([28, 22]);
  ctx.beginPath();
  ctx.moveTo(256, 40);
  ctx.lineTo(256, 980);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.strokeStyle = 'rgba(255, 107, 107, 0.85)';
  ctx.lineWidth = 4;
  for (let w = 0; w < 4; w += 1) {
    const wy = 740 + w * 46;
    ctx.beginPath();
    ctx.moveTo(46, wy);
    ctx.lineTo(466, wy);
    ctx.stroke();
  }

  ctx.fillStyle = '#475366';
  ctx.fillRect(156, 56, 10, 360);
  ctx.fillRect(346, 56, 10, 360);

  ctx.fillStyle = '#ffd166';
  ctx.font = 'bold 64px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('07', 256, 148);
  ctx.fillText('07', 256, 946);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function buildSuspensionBridge() {
  const group = new THREE.Group();
  group.position.set(BRIDGE.x, 0, BRIDGE.z);
  group.rotation.y = -BRIDGE.headingRad;

  const concreteMat = new THREE.MeshStandardMaterial({ color: 0xe6e1d6, roughness: 0.68 });
  const steelMat = new THREE.MeshStandardMaterial({
    color: 0xe86434,
    emissive: 0x421808,
    emissiveIntensity: 0.32,
    roughness: 0.40,
    metalness: 0.42,
  });
  const roadMat = new THREE.MeshStandardMaterial({ color: 0x262c38, roughness: 0.85 });
  const beaconMat = new THREE.MeshBasicMaterial({ color: 0xff4747 });

  const totalLen = BRIDGE.span + 190;
  const deck = new THREE.Mesh(new THREE.BoxGeometry(totalLen, 3.2, 18), roadMat);
  deck.position.y = BRIDGE.deckY;
  deck.castShadow = true;
  deck.receiveShadow = true;
  group.add(deck);

  for (const sz of [-9.2, 9.2]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(totalLen, 4.4, 1.1), steelMat);
    rail.position.set(0, BRIDGE.deckY + 1.2, sz);
    group.add(rail);
  }

  const halfSpan = BRIDGE.span * 0.5;
  for (const tx of [-halfSpan, halfSpan]) {
    for (const tz of [-9.5, 9.5]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(6.8, BRIDGE.towerY + 18, 6.4), concreteMat);
      leg.position.set(tx, (BRIDGE.towerY - 18) * 0.5, tz);
      leg.castShadow = true;
      group.add(leg);

      const beacon = new THREE.Mesh(new THREE.SphereGeometry(1.5, 8, 8), beaconMat);
      beacon.position.set(tx, BRIDGE.towerY + 2, tz);
      group.add(beacon);
    }
    for (const cy of [BRIDGE.deckY - 6, BRIDGE.deckY + 34, BRIDGE.towerY - 8]) {
      const strut = new THREE.Mesh(new THREE.BoxGeometry(5.2, 4.5, 24), steelMat);
      strut.position.set(tx, cy, 0);
      group.add(strut);
    }
  }

  const cableSegs = 26;
  const cableMat = new THREE.MeshStandardMaterial({ color: 0xe86a33, roughness: 0.35, metalness: 0.55 });
  for (const cz of [-8.8, 8.8]) {
    const pts = [];
    for (let i = 0; i <= cableSegs; i += 1) {
      const u = (i / cableSegs) * 2 - 1;
      const x = u * halfSpan;
      const y = BRIDGE.deckY + 6 + (BRIDGE.towerY - BRIDGE.deckY - 6) * u * u;
      pts.push(new THREE.Vector3(x, y, cz));

      if (i > 0 && i < cableSegs && i % 2 === 0) {
        const rodLen = y - BRIDGE.deckY;
        const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, rodLen, 5), cableMat);
        rod.position.set(x, BRIDGE.deckY + rodLen * 0.5, cz);
        group.add(rod);
      }
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    const mainCable = new THREE.Mesh(new THREE.TubeGeometry(curve, 28, 0.55, 6, false), cableMat);
    group.add(mainCable);

    for (const side of [-1, 1]) {
      const backCurve = new THREE.LineCurve3(
        new THREE.Vector3(side * halfSpan, BRIDGE.towerY, cz),
        new THREE.Vector3(side * (totalLen * 0.5), BRIDGE.deckY + 1, cz)
      );
      group.add(new THREE.Mesh(new THREE.TubeGeometry(backCurve, 4, 0.5, 6, false), cableMat));
    }
  }

  const lampMat = new THREE.MeshBasicMaterial({ color: 0xffe29a });
  for (let lx = -totalLen * 0.45; lx <= totalLen * 0.45; lx += 34) {
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.75, 6, 6), lampMat);
    bulb.position.set(lx, BRIDGE.deckY + 5.2, 8.8);
    group.add(bulb);
  }

  return group;
}

function buildAircraftCarrier(carrierRwy) {
  const group = new THREE.Group();
  group.position.set(carrierRwy.x, 0, carrierRwy.z);
  group.rotation.y = -carrierRwy.headingRad;

  const hullMat = new THREE.MeshStandardMaterial({
    color: 0x526073,
    emissive: 0x16202e,
    emissiveIntensity: 0.35,
    roughness: 0.55,
    metalness: 0.35,
  });
  const darkSteel = new THREE.MeshStandardMaterial({ color: 0x1d2430, roughness: 0.72, metalness: 0.4 });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x7ef9c6,
    emissive: 0x2c8a78,
    emissiveIntensity: 0.9,
    roughness: 0.15,
  });

  const lowerHull = new THREE.Mesh(new THREE.BoxGeometry(26, carrierRwy.elevation - 1.2, carrierRwy.length * 0.92), hullMat);
  lowerHull.position.y = (carrierRwy.elevation - 1.2) * 0.5;
  lowerHull.castShadow = true;
  lowerHull.receiveShadow = true;
  group.add(lowerHull);

  const sponson = new THREE.Mesh(new THREE.BoxGeometry(carrierRwy.width + 6, 4.6, carrierRwy.length * 0.96), hullMat);
  sponson.position.y = carrierRwy.elevation - 2.6;
  sponson.castShadow = true;
  group.add(sponson);

  const deck = new THREE.Mesh(
    new THREE.BoxGeometry(carrierRwy.width, 0.9, carrierRwy.length),
    new THREE.MeshStandardMaterial({ map: makeCarrierDeckTexture(), roughness: 0.82, metalness: 0.12 })
  );
  deck.position.y = carrierRwy.elevation - 0.45;
  deck.receiveShadow = true;
  group.add(deck);

  const wireMat = new THREE.MeshBasicMaterial({ color: 0xdbe4f0 });
  for (let w = 0; w < 4; w += 1) {
    const wz = carrierRwy.length * 0.22 + w * 12;
    const wire = new THREE.Mesh(new THREE.BoxGeometry(carrierRwy.width * 0.82, 0.18, 0.22), wireMat);
    wire.position.set(0, carrierRwy.elevation + 0.12, wz);
    group.add(wire);
  }

  const edgeBlue = new THREE.MeshBasicMaterial({ color: 0x5ce1e6 });
  const edgeAmber = new THREE.MeshBasicMaterial({ color: 0xffd166 });
  for (let z = -carrierRwy.length * 0.47; z <= carrierRwy.length * 0.47; z += 22) {
    for (const side of [-1, 1]) {
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.52, 6, 6), side < 0 ? edgeAmber : edgeBlue);
      lamp.position.set(side * (carrierRwy.width * 0.5 - 0.6), carrierRwy.elevation + 0.45, z);
      group.add(lamp);
    }
  }

  const flolsDatum = new THREE.Mesh(new THREE.BoxGeometry(6.5, 0.5, 0.5), new THREE.MeshBasicMaterial({ color: 0x7ef9c6 }));
  flolsDatum.position.set(-carrierRwy.width * 0.5 - 2.4, carrierRwy.elevation + 2.2, carrierRwy.length * 0.18);
  const meatballMat = new THREE.MeshBasicMaterial({ color: 0xffb703 });
  const meatball = new THREE.Mesh(new THREE.SphereGeometry(0.85, 8, 8), meatballMat);
  meatball.position.set(-carrierRwy.width * 0.5 - 2.4, carrierRwy.elevation + 2.2, carrierRwy.length * 0.18);
  group.add(flolsDatum, meatball);

  const ix = carrierRwy.width * 0.5 + 2.8;
  const islandSponson = new THREE.Mesh(new THREE.BoxGeometry(9.2, 5.2, 40), hullMat);
  islandSponson.position.set(ix, carrierRwy.elevation - 2.4, -14);
  const island = new THREE.Mesh(new THREE.BoxGeometry(7.4, 15.5, 32), hullMat);
  island.position.set(ix, carrierRwy.elevation + 7.75, -14);
  island.castShadow = true;
  group.add(islandSponson, island);

  const bridgeGlassPort = new THREE.Mesh(new THREE.BoxGeometry(7.7, 2.4, 16), glassMat);
  bridgeGlassPort.position.set(ix - 0.15, carrierRwy.elevation + 12.6, -15);
  const priFlyAft = new THREE.Mesh(new THREE.BoxGeometry(5.6, 2.2, 32.3), glassMat);
  priFlyAft.position.set(ix - 0.5, carrierRwy.elevation + 9.4, -14);
  const islandStripe = new THREE.Mesh(
    new THREE.BoxGeometry(7.6, 1.4, 32.2),
    new THREE.MeshBasicMaterial({ color: 0xffd166 })
  );
  islandStripe.position.set(ix, carrierRwy.elevation + 4.2, -14);
  const deckFlood = new THREE.PointLight(0xffdfad, 2.4, 95);
  deckFlood.position.set(ix - 4, carrierRwy.elevation + 14, 12);
  group.add(bridgeGlassPort, priFlyAft, islandStripe, deckFlood);

  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 1.4, 14, 8), darkSteel);
  mast.position.set(ix, carrierRwy.elevation + 22.5, -12);
  group.add(mast);

  const carrierRadar = new THREE.Mesh(
    new THREE.BoxGeometry(8.4, 1.6, 0.9),
    new THREE.MeshStandardMaterial({ color: 0xffe08a, roughness: 0.35 })
  );
  carrierRadar.position.set(ix, carrierRwy.elevation + 29.0, -12);
  group.add(carrierRadar);

  const wake = new THREE.Mesh(
    new THREE.PlaneGeometry(34, 160),
    new THREE.MeshBasicMaterial({
      color: 0xeaf6ff,
      transparent: true,
      opacity: 0.36,
      depthWrite: false,
    })
  );
  wake.rotation.x = -Math.PI / 2;
  wake.position.set(0, 0.35, carrierRwy.length * 0.5 + 82);
  group.add(wake);

  return { group, carrierRadar, meatball, meatballMat, runway: carrierRwy };
}

export function createLandmarks(seed = 1) {
  const group = new THREE.Group();
  const rng = createRng(seed * 97 + 13);

  group.add(buildSuspensionBridge());

  const carrierRwy = RUNWAYS.find((r) => r.isCarrier);
  const carrier = carrierRwy ? buildAircraftCarrier(carrierRwy) : null;
  if (carrier) group.add(carrier.group);

  const houseCount = 78;
  const walls = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshStandardMaterial({ color: 0xf0e7d8, roughness: 0.78 }),
    houseCount
  );
  const roofs = new THREE.InstancedMesh(
    new THREE.ConeGeometry(0.78, 0.55, 4),
    new THREE.MeshStandardMaterial({ color: 0xd15b36, roughness: 0.68 }),
    houseCount
  );
  walls.castShadow = true;

  const dummy = new THREE.Object3D();
  let hPlaced = 0;
  const clusters = [
    { cx: 285, cz: 830, spread: 210 },
    { cx: -320, cz: 760, spread: 150 },
    { cx: 1120, cz: -430, spread: 165 },
  ];
  for (let a = 0; a < 900 && hPlaced < houseCount; a += 1) {
    const cl = clusters[a % clusters.length];
    const hx = cl.cx + (rng() - 0.5) * cl.spread * 2;
    const hz = cl.cz + (rng() - 0.5) * cl.spread * 2;
    const hy = getTerrainHeight(hx, hz);
    if (hy < 5.5 || hy > 44) continue;
    if (Math.hypot(hx - RUNWAYS[0].x, hz - RUNWAYS[0].z) < 210) continue;

    const w = 9 + rng() * 11;
    const h = 6 + rng() * 9;
    const d = 9 + rng() * 11;
    const rot = rng() * Math.PI;

    dummy.position.set(hx, hy + h * 0.45, hz);
    dummy.scale.set(w, h, d);
    dummy.rotation.set(0, rot, 0);
    dummy.updateMatrix();
    walls.setMatrixAt(hPlaced, dummy.matrix);

    dummy.position.set(hx, hy + h * 0.92 + 2.2, hz);
    dummy.scale.set(w * 1.05, 5.2, d * 1.05);
    dummy.rotation.set(0, rot + Math.PI / 4, 0);
    dummy.updateMatrix();
    roofs.setMatrixAt(hPlaced, dummy.matrix);
    hPlaced += 1;
  }
  walls.count = hPlaced;
  roofs.count = hPlaced;
  group.add(walls, roofs);

  const lhX = 415;
  const lhZ = 1285;
  const lhY = Math.max(8, getTerrainHeight(lhX, lhZ));
  const lighthouse = new THREE.Group();
  lighthouse.position.set(lhX, lhY, lhZ);

  const lhTower = new THREE.Mesh(
    new THREE.CylinderGeometry(2.4, 4.0, 28, 12),
    new THREE.MeshStandardMaterial({ color: 0xf6f3ec, roughness: 0.65 })
  );
  lhTower.position.y = 14;
  lhTower.castShadow = true;
  const lhBand = new THREE.Mesh(
    new THREE.CylinderGeometry(2.9, 3.3, 6, 12),
    new THREE.MeshStandardMaterial({ color: 0xd94e34, roughness: 0.55 })
  );
  lhBand.position.y = 16;
  const lhLantern = new THREE.Mesh(
    new THREE.SphereGeometry(2.6, 10, 10),
    new THREE.MeshBasicMaterial({ color: 0xffe896 })
  );
  lhLantern.position.y = 29.5;

  const beamPivot = new THREE.Group();
  beamPivot.position.y = 29.5;
  const beam = new THREE.Mesh(
    new THREE.ConeGeometry(18, 155, 14, 1, true),
    new THREE.MeshBasicMaterial({
      color: 0xffeaa0,
      transparent: true,
      opacity: 0.17,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  beam.rotation.z = Math.PI / 2;
  beam.position.x = 77;
  beamPivot.add(beam);
  lighthouse.add(lhTower, lhBand, lhLantern, beamPivot);
  group.add(lighthouse);

  const radomeSites = [
    [-395, -510],
    [-45, -830],
  ];
  const domeMat = new THREE.MeshStandardMaterial({ color: 0xf2f5f9, roughness: 0.35, metalness: 0.15 });
  const baseMat = new THREE.MeshStandardMaterial({ color: 0x455366, roughness: 0.7 });
  for (const [rx, rz] of radomeSites) {
    const ry = getTerrainHeight(rx, rz);
    const ped = new THREE.Mesh(new THREE.CylinderGeometry(6.5, 7.8, 9, 10), baseMat);
    ped.position.set(rx, ry + 4.5, rz);
    const dome = new THREE.Mesh(new THREE.IcosahedronGeometry(8.5, 1), domeMat);
    dome.position.set(rx, ry + 13.5, rz);
    dome.castShadow = true;
    group.add(ped, dome);
  }

  const turbineRotors = [];
  const towerMat = new THREE.MeshStandardMaterial({ color: 0xedf2f8, roughness: 0.4, metalness: 0.2 });
  const turbineCoords = [
    [255, 420],
    [315, 340],
    [375, 255],
    [-510, -240],
    [-570, -320],
  ];
  for (const [wx, wz] of turbineCoords) {
    const wy = getTerrainHeight(wx, wz);
    if (wy < 22) continue;
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.9, 42, 8), towerMat);
    mast.position.set(wx, wy + 21, wz);
    mast.castShadow = true;
    group.add(mast);

    const rotor = new THREE.Group();
    rotor.position.set(wx, wy + 42, wz + 1.4);
    for (let b = 0; b < 3; b += 1) {
      const bladeWrap = new THREE.Group();
      bladeWrap.rotation.z = (b / 3) * Math.PI * 2;
      const blade = new THREE.Mesh(new THREE.BoxGeometry(1.1, 19, 0.25), towerMat);
      blade.position.y = 9.5;
      bladeWrap.add(blade);
      rotor.add(bladeWrap);
    }
    group.add(rotor);
    turbineRotors.push(rotor);
  }

  const boatHullMat = new THREE.MeshStandardMaterial({ color: 0xe65f35, roughness: 0.5 });
  const sailMat = new THREE.MeshStandardMaterial({ color: 0xfbf9f2, roughness: 0.6, side: THREE.DoubleSide });
  const vesselCoords = [
    [120, 1460, 0.4, 2.2],
    [-80, 1520, -0.3, 1.1],
    [540, 1080, 1.2, 1.8],
    [1220, -560, -0.8, 2.5],
  ];
  for (const [bx, bz, head, scale] of vesselCoords) {
    if (getTerrainHeight(bx, bz) > -2.5) continue;
    const ship = new THREE.Group();
    ship.position.set(bx, 0.6, bz);
    ship.rotation.y = head;
    const hull = new THREE.Mesh(new THREE.BoxGeometry(5.5 * scale, 2.6 * scale, 16 * scale), boatHullMat);
    ship.add(hull);
    if (scale < 1.6) {
      const sail = new THREE.Mesh(new THREE.ConeGeometry(4.5 * scale, 14 * scale, 3), sailMat);
      sail.position.y = 7.5 * scale;
      ship.add(sail);
    } else {
      const cabin = new THREE.Mesh(new THREE.BoxGeometry(4.6 * scale, 3.8 * scale, 5.2 * scale), towerMat);
      cabin.position.set(0, 2.8 * scale, -3.2 * scale);
      ship.add(cabin);
    }
    group.add(ship);
  }

  function update(time, playerPos) {
    beamPivot.rotation.y = time * 0.95;
    for (let i = 0; i < turbineRotors.length; i += 1) {
      turbineRotors[i].rotation.z = time * 1.65 + i * 0.9;
    }
    if (carrier) {
      carrier.carrierRadar.rotation.y = time * 1.8;
      const dist = Math.max(25, Math.hypot(playerPos.x - carrier.runway.x, playerPos.z - carrier.runway.z));
      const gsDeg = (Math.atan2(playerPos.y - carrier.runway.elevation, dist) * 180) / Math.PI;
      const err = Math.max(-1.6, Math.min(1.6, (gsDeg - 3.5) * 0.8));
      carrier.meatball.position.y = carrier.runway.elevation + 2.2 + err;
      carrier.meatballMat.color.setHex(Math.abs(gsDeg - 3.5) < 0.7 ? 0x7ef9c6 : gsDeg < 2.8 ? 0xff4747 : 0xffb703);
    }
  }

  return { group, update };
}
