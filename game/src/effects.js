import * as THREE from '../vendor/three.module.min.js';

function createRibbon(scene, maxSegments = 44) {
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
    opacity: 0.48,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  scene.add(mesh);

  const points = [];
  function push(point, upVec, halfWidth) {
    points.unshift({ pos: point.clone(), up: upVec.clone(), halfWidth });
    if (points.length > maxSegments) points.pop();
    if (points.length < 2) {
      mesh.visible = false;
      return;
    }
    mesh.visible = true;
    for (let i = 0; i < maxSegments; i += 1) {
      const sample = points[Math.min(i, points.length - 1)];
      const fade = Math.max(0, 1 - i / Math.max(2, points.length - 1));
      const w = sample.halfWidth * fade;
      const idx = i * 6;
      positions[idx] = sample.pos.x;
      positions[idx + 1] = sample.pos.y - w;
      positions[idx + 2] = sample.pos.z;
      positions[idx + 3] = sample.pos.x;
      positions[idx + 4] = sample.pos.y + w;
      positions[idx + 5] = sample.pos.z;

      const c = fade * fade;
      colors[idx] = 0.88 * c;
      colors[idx + 1] = 0.95 * c;
      colors[idx + 2] = 1.0 * c;
      colors[idx + 3] = 0.88 * c;
      colors[idx + 4] = 0.95 * c;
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

  const maxParticles = 96;
  const particles = [];
  const geo = new THREE.SphereGeometry(1, 6, 6);

  for (let i = 0; i < maxParticles; i += 1) {
    const mat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.visible = false;
    scene.add(mesh);
    particles.push({ mesh, mat, vel: new THREE.Vector3(), life: 0, maxLife: 1, baseScale: 1 });
  }

  let cursor = 0;
  function spawn(pos, vel, color, scale, maxLife) {
    const p = particles[cursor];
    cursor = (cursor + 1) % maxParticles;
    p.mesh.position.copy(pos);
    p.vel.copy(vel);
    p.mat.color.setHex(color);
    p.mat.opacity = 0.85;
    p.baseScale = scale;
    p.life = maxLife;
    p.maxLife = maxLife;
    p.mesh.scale.setScalar(scale);
    p.mesh.visible = true;
  }

  function spawnRingBurst(pos) {
    for (let i = 0; i < 18; i += 1) {
      const a = (i / 18) * Math.PI * 2;
      spawn(
        pos,
        new THREE.Vector3(Math.cos(a) * 24, (Math.random() - 0.5) * 18, Math.sin(a) * 24),
        i % 2 === 0 ? 0xffd166 : 0x7ef9c6,
        1.8,
        0.9
      );
    }
  }

  function spawnTireSmoke(pos) {
    for (let i = 0; i < 4; i += 1) {
      spawn(
        pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 2.2, -0.8, 0.5)),
        new THREE.Vector3((Math.random() - 0.5) * 3, 2.0 + Math.random() * 1.8, (Math.random() - 0.5) * 3),
        0xd9e1ea,
        1.2,
        1.1
      );
    }
  }

  const upVec = new THREE.Vector3();
  let trailTimer = 0;
  function update(dt, state, aircraft, cockpitMode) {
    trailTimer += dt;
    if (!cockpitMode && state.status === 'flying' && state.speed > 44) {
      if (trailTimer >= 0.016) {
        trailTimer = 0;
        const [tipL, tipR] = aircraft.getWingtips();
        upVec.set(0, 1, 0).applyQuaternion(state.quaternion);
        const w = state.afterburner ? 0.14 : 0.09;
        ribbonL.push(tipL, upVec, w);
        ribbonR.push(tipR, upVec, w);
      }
    } else if (cockpitMode || state.status !== 'flying') {
      ribbonL.clear();
      ribbonR.clear();
    }

    if (state.onGround && state.speed > 10 && Math.random() < 0.35) {
      spawnTireSmoke(state.position);
    }

    for (const p of particles) {
      if (p.life <= 0) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.mesh.visible = false;
        continue;
      }
      p.mesh.position.addScaledVector(p.vel, dt);
      const t = p.life / p.maxLife;
      p.mat.opacity = t * 0.72;
      p.mesh.scale.setScalar(p.baseScale * (1.4 - t * 0.5));
    }
  }

  return { spawnRingBurst, spawnTireSmoke, update };
}
