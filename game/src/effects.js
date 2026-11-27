import * as THREE from '../vendor/three.module.min.js';

function createRibbon(scene, maxSegments = 52) {
  const positions = new Float32Array(maxSegments * 2 * 3);
  const colors = new Float32Array(maxSegments * 2 * 3);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const indices = [];
  for (let i = 0; i < maxSegments - 1; i += 1) {
    const a = i * 2;
    const b = a + 1;
    const c = a + 2;
    const d = a + 3;
    indices.push(a, b, c, b, d, c);
  }
  geo.setIndex(indices);

  const mat = new THREE.MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    opacity: 0.56,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  scene.add(mesh);

  const points = [];
  function push(point, axisVec, halfWidth, intensity = 1) {
    points.unshift({ pos: point.clone(), axis: axisVec.clone(), halfWidth, intensity });
    if (points.length > maxSegments) points.pop();
    if (points.length < 2) {
      mesh.visible = false;
      return;
    }
    mesh.visible = true;
    for (let i = 0; i < maxSegments; i += 1) {
      const sample = points[Math.min(i, points.length - 1)];
      const fade = Math.max(0, 1 - i / Math.max(2, points.length - 1));
      const w = sample.halfWidth * (0.35 + fade * 0.85);
      const idx = i * 6;
      positions[idx] = sample.pos.x - sample.axis.x * w;
      positions[idx + 1] = sample.pos.y - sample.axis.y * w;
      positions[idx + 2] = sample.pos.z - sample.axis.z * w;
      positions[idx + 3] = sample.pos.x + sample.axis.x * w;
      positions[idx + 4] = sample.pos.y + sample.axis.y * w;
      positions[idx + 5] = sample.pos.z + sample.axis.z * w;

      const c = fade * fade * sample.intensity;
      colors[idx] = 0.88 * c;
      colors[idx + 1] = 0.96 * c;
      colors[idx + 2] = 1.0 * c;
      colors[idx + 3] = 0.88 * c;
      colors[idx + 4] = 0.96 * c;
      colors[idx + 5] = 1.0 * c;
    }
    geo.attributes.position.needsUpdate = true;
    geo.attributes.color.needsUpdate = true;
  }

  function clear() {
    points.length = 0;
    mesh.visible = false;
  }

  return { mesh, push, clear };
}

export function createEffects(scene) {
  const ribbonL = createRibbon(scene);
  const ribbonR = createRibbon(scene);

  // Single-draw-call InstancedMesh particle pool (replaces 96 separate Meshes -> huge FPS boost)
  const maxParticles = 160;
  const partGeo = new THREE.IcosahedronGeometry(1, 1);
  const partMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.78,
    depthWrite: false,
  });
  const inst = new THREE.InstancedMesh(partGeo, partMat, maxParticles);
  inst.frustumCulled = false;
  scene.add(inst);

  const dummy = new THREE.Object3D();
  const tmpColor = new THREE.Color();
  const zeroMatrix = new THREE.Matrix4().makeScale(0, 0, 0);

  const pool = [];
  for (let i = 0; i < maxParticles; i += 1) {
    inst.setMatrixAt(i, zeroMatrix);
    inst.setColorAt(i, tmpColor.setHex(0xffffff));
    pool.push({
      pos: new THREE.Vector3(),
      vel: new THREE.Vector3(),
      life: 0,
      maxLife: 1,
      baseScale: 1,
      grow: 0.5,
      color: 0xffffff,
    });
  }

  const chuteGroup = new THREE.Group();
  chuteGroup.visible = false;
  const canopy = new THREE.Mesh(
    new THREE.SphereGeometry(5.5, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.52),
    new THREE.MeshStandardMaterial({ color: 0xff7b47, roughness: 0.65, side: THREE.DoubleSide })
  );
  canopy.position.y = 7.5;
  const crate = new THREE.Mesh(
    new THREE.BoxGeometry(2.4, 2.0, 2.4),
    new THREE.MeshStandardMaterial({ color: 0xffd166, roughness: 0.5 })
  );
  chuteGroup.add(canopy, crate);
  scene.add(chuteGroup);
  let chuteTimer = 0;

  let cursor = 0;
  function spawn(pos, vel, color, scale, maxLife, grow = 0.6) {
    const idx = cursor;
    cursor = (cursor + 1) % maxParticles;
    const p = pool[idx];
    p.pos.copy(pos);
    p.vel.copy(vel);
    p.color = color;
    p.baseScale = scale;
    p.life = maxLife;
    p.maxLife = maxLife;
    p.grow = grow;
    inst.setColorAt(idx, tmpColor.setHex(color));
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
  }

  function spawnRingBurst(pos) {
    for (let i = 0; i < 22; i += 1) {
      const a = (i / 22) * Math.PI * 2;
      spawn(
        pos,
        new THREE.Vector3(Math.cos(a) * 28, (Math.random() - 0.5) * 22, Math.sin(a) * 28),
        i % 2 === 0 ? 0xffd166 : 0x7ef9c6,
        1.7,
        0.95,
        0.4
      );
    }
  }

  function spawnSupplyDrop(pos) {
    chuteGroup.position.copy(pos);
    chuteGroup.visible = true;
    chuteTimer = 8.0;
    spawnRingBurst(pos);
  }

  function spawnTireSmoke(pos, sparks = false) {
    for (let i = 0; i < 4; i += 1) {
      spawn(
        pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 2.4, -1.05, 1.4)),
        new THREE.Vector3((Math.random() - 0.5) * 2.8, 1.2 + Math.random() * 1.4, 2.5 + Math.random() * 2.5),
        sparks && i < 2 ? 0xffbe3b : 0xdde7f2,
        sparks && i < 2 ? 0.32 : 0.62,
        0.85,
        0.75
      );
    }
  }

  function spawnCrashBurst(pos) {
    for (let i = 0; i < 38; i += 1) {
      const a = Math.random() * Math.PI * 2;
      const spd = 8 + Math.random() * 32;
      spawn(
        pos,
        new THREE.Vector3(Math.cos(a) * spd, 6 + Math.random() * 26, Math.sin(a) * spd),
        i % 3 === 0 ? 0xff5a36 : i % 3 === 1 ? 0xffbe3b : 0x3b3f4a,
        2.4 + Math.random() * 2.2,
        1.6,
        1.5
      );
    }
  }

  const wingAxis = new THREE.Vector3();
  let trailTimer = 0;

  function update(dt, state, aircraft, cockpitMode) {
    trailTimer += dt;
    if (!cockpitMode && state.status === 'flying' && state.speed > 42) {
      if (trailTimer >= 0.016) {
        trailTimer = 0;
        const [tipL, tipR] = aircraft.getWingtips();
        wingAxis.set(0.35, 0.94, 0).normalize().applyQuaternion(state.quaternion);
        const gBoost = Math.min(1.8, Math.max(0.7, (state.gLoad ?? 1.0) * 0.48));
        const width = (state.afterburner ? 0.16 : 0.095) * gBoost;
        ribbonL.push(tipL, wingAxis, width, Math.min(1.0, 0.55 + gBoost * 0.35));
        ribbonR.push(tipR, wingAxis, width, Math.min(1.0, 0.55 + gBoost * 0.35));
      }
    } else if (cockpitMode || state.status !== 'flying') {
      ribbonL.clear();
      ribbonR.clear();
    }

    if (state.onGround && state.speed > 8 && Math.random() < 0.48) {
      spawnTireSmoke(state.position, Boolean(state.arrestedWire));
    }

    if (chuteTimer > 0) {
      chuteTimer -= dt;
      chuteGroup.position.y = Math.max(3, chuteGroup.position.y - 9.5 * dt);
      chuteGroup.rotation.y += dt * 0.8;
      if (chuteTimer <= 0) chuteGroup.visible = false;
    }

    let dirty = false;
    for (let i = 0; i < maxParticles; i += 1) {
      const p = pool[i];
      if (p.life <= 0) continue;
      dirty = true;
      p.life -= dt;
      if (p.life <= 0) {
        inst.setMatrixAt(i, zeroMatrix);
        continue;
      }
      p.pos.addScaledVector(p.vel, dt);
      p.vel.multiplyScalar(Math.max(0, 1 - dt * 1.4));
      const t = p.life / p.maxLife;
      const s = p.baseScale * (1 + (1 - t) * p.grow) * Math.min(1, t * 2.2);
      dummy.position.copy(p.pos);
      dummy.scale.setScalar(Math.max(0.01, s));
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
    }
    if (dirty) inst.instanceMatrix.needsUpdate = true;
  }

  return { spawnRingBurst, spawnSupplyDrop, spawnTireSmoke, spawnCrashBurst, update };
}
