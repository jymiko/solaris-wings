import * as THREE from '../vendor/three.module.min.js';

export function createEffects(scene) {
  const maxParticles = 140;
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
        2.1,
        0.95
      );
    }
  }

  function spawnTireSmoke(pos) {
    for (let i = 0; i < 4; i += 1) {
      spawn(
        pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 2.4, -0.8, 0.5)),
        new THREE.Vector3((Math.random() - 0.5) * 3, 2.2 + Math.random() * 2, (Math.random() - 0.5) * 3),
        0xd9e1ea,
        1.4,
        1.3
      );
    }
  }

  let trailTimer = 0;
  function update(dt, state, aircraft, cockpitMode) {
    trailTimer += dt;
    if (!cockpitMode && state.status === 'flying' && state.speed > 44 && trailTimer >= 0.014) {
      trailTimer = 0;
      const [tipL, tipR] = aircraft.getWingtips();
      const intensity = state.afterburner ? 0.11 : 0.07;
      spawn(tipL, new THREE.Vector3(0, 0.02, 0), 0xf4f8ff, intensity, 0.32);
      spawn(tipR, new THREE.Vector3(0, 0.02, 0), 0xf4f8ff, intensity, 0.32);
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
