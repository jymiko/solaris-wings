import * as THREE from '../vendor/three.module.min.js';

function makeLiveryTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#edeef2';
  ctx.fillRect(0, 0, 512, 512);

  ctx.fillStyle = '#e86f38';
  ctx.fillRect(0, 175, 512, 72);
  ctx.fillStyle = '#182436';
  ctx.fillRect(0, 247, 512, 28);

  ctx.strokeStyle = 'rgba(24, 36, 54, 0.25)';
  ctx.lineWidth = 2;
  for (let y = 32; y < 512; y += 64) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(512, y);
    ctx.stroke();
  }

  ctx.fillStyle = '#182436';
  ctx.font = 'bold 34px monospace';
  ctx.fillText('SV-7 SOLARIS', 110, 145);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function drawMfdCanvas(ctx, w, h, state, telemetry) {
  ctx.fillStyle = '#06131c';
  ctx.fillRect(0, 0, w, h);

  // Left MFD: Artificial Horizon
  const cx = w * 0.3;
  const cy = h * 0.52;
  ctx.save();
  ctx.beginPath();
  ctx.rect(18, 22, w * 0.5, h - 44);
  ctx.clip();

  ctx.translate(cx, cy);
  ctx.rotate(-state.roll);
  const pitchShift = state.pitch * 120;
  ctx.fillStyle = '#184b73';
  ctx.fillRect(-200, -240 + pitchShift, 400, 240);
  ctx.fillStyle = '#5c3c22';
  ctx.fillRect(-200, pitchShift, 400, 240);
  ctx.strokeStyle = '#7ef9c6';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-180, pitchShift);
  ctx.lineTo(180, pitchShift);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(126, 249, 198, 0.6)';
  ctx.lineWidth = 1.5;
  for (const deg of [-20, -10, 10, 20]) {
    const py = pitchShift - deg * 2.2;
    ctx.beginPath();
    ctx.moveTo(-36, py);
    ctx.lineTo(36, py);
    ctx.stroke();
  }
  ctx.restore();

  // Center aircraft symbol on MFD
  ctx.strokeStyle = '#ffd166';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(cx - 24, cy);
  ctx.lineTo(cx - 7, cy);
  ctx.lineTo(cx, cy + 7);
  ctx.lineTo(cx + 7, cy);
  ctx.lineTo(cx + 24, cy);
  ctx.stroke();

  // Right MFD: Engine, Fuel, Gear & Systems Bars
  const rx = w * 0.58;
  ctx.strokeStyle = '#336b75';
  ctx.lineWidth = 2;
  ctx.strokeRect(18, 22, w * 0.5, h - 44);
  ctx.strokeRect(rx, 22, w * 0.37, h - 44);

  ctx.fillStyle = '#7ef9c6';
  ctx.font = 'bold 18px monospace';
  ctx.fillText(`SPD ${String(Math.round(telemetry.knots)).padStart(3, '0')} KT`, rx + 12, 54);
  ctx.fillText(`ALT ${String(Math.round(telemetry.altFeet)).padStart(4, '0')} FT`, rx + 12, 82);
  ctx.fillStyle = '#ffd166';
  ctx.fillText(`HDG ${String(Math.round(telemetry.headingDeg)).padStart(3, '0')}°`, rx + 12, 110);

  const drawBar = (label, val, y, color) => {
    ctx.fillStyle = '#9db1c9';
    ctx.font = 'bold 14px monospace';
    ctx.fillText(label, rx + 12, y);
    ctx.fillStyle = '#142636';
    ctx.fillRect(rx + 62, y - 12, 104, 14);
    ctx.fillStyle = color;
    ctx.fillRect(rx + 62, y - 12, Math.max(0, Math.min(1, val)) * 104, 14);
  };

  drawBar('THR', state.throttle, 146, state.afterburner ? '#ff7b3b' : '#ffd166');
  drawBar('FUEL', state.fuel / 100, 174, state.fuel < 25 ? '#ff5c5c' : '#7ef9c6');
  drawBar('HULL', state.hull / 100, 202, '#5ce1e6');

  ctx.fillStyle = state.gearDown ? '#7ef9c6' : '#3d5166';
  ctx.fillRect(rx + 12, 218, 76, 22);
  ctx.fillStyle = state.flaps > 0.2 ? '#ffd166' : '#3d5166';
  ctx.fillRect(rx + 96, 218, 76, 22);
  ctx.fillStyle = '#08131d';
  ctx.font = 'bold 13px monospace';
  ctx.fillText('GEAR', rx + 30, 234);
  ctx.fillText('FLAP', rx + 114, 234);
}

export function createAircraft() {
  const root = new THREE.Group();
  const exterior = new THREE.Group();
  root.add(exterior);

  const liveryTex = makeLiveryTexture();
  const bodyMat = new THREE.MeshStandardMaterial({
    map: liveryTex,
    roughness: 0.36,
    metalness: 0.35,
  });
  const darkMat = new THREE.MeshStandardMaterial({
    color: 0x1a2330,
    roughness: 0.5,
    metalness: 0.55,
  });
  const orangeMat = new THREE.MeshStandardMaterial({
    color: 0xe86f38,
    roughness: 0.38,
    metalness: 0.25,
  });
  const canopyMat = new THREE.MeshStandardMaterial({
    color: 0x45c4e8,
    emissive: 0x174b61,
    emissiveIntensity: 0.45,
    roughness: 0.12,
    metalness: 0.65,
    transparent: true,
    opacity: 0.78,
  });

  // Main fuselage + tapered nose cone
  const fuselage = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.85, 7.6, 12), bodyMat);
  fuselage.rotation.x = Math.PI / 2;
  fuselage.castShadow = true;
  exterior.add(fuselage);

  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.68, 2.7, 12), darkMat);
  nose.rotation.x = -Math.PI / 2;
  nose.position.z = -5.1;
  nose.castShadow = true;
  exterior.add(nose);

  const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.62, 14, 10), canopyMat);
  canopy.scale.set(0.86, 0.72, 2.35);
  canopy.position.set(0, 0.56, -1.9);
  exterior.add(canopy);

  // Visible lit cockpit glow inside canopy for chase camera
  const interiorGlow = new THREE.Mesh(
    new THREE.BoxGeometry(0.7, 0.26, 0.9),
    new THREE.MeshBasicMaterial({ color: 0x5ef7bd })
  );
  interiorGlow.position.set(0, 0.34, -2.25);
  exterior.add(interiorGlow);

  // Swept main wings + animated ailerons & flaps
  const ailerons = [];
  const flaps = [];
  for (const side of [-1, 1]) {
    const wing = new THREE.Mesh(new THREE.BoxGeometry(5.3, 0.14, 1.9), bodyMat);
    wing.position.set(side * 2.85, -0.04, 0.15);
    wing.rotation.y = side * -0.26;
    wing.castShadow = true;
    exterior.add(wing);

    const wingtip = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.16, 1.25), orangeMat);
    wingtip.position.set(side * 5.45, 0.04, 0.85);
    wingtip.rotation.y = side * -0.26;
    exterior.add(wingtip);

    const aileron = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.09, 0.42), orangeMat);
    aileron.position.set(side * 4.0, -0.04, 1.28);
    aileron.rotation.y = side * -0.26;
    exterior.add(aileron);
    ailerons.push({ mesh: aileron, side });

    const flap = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.09, 0.46), darkMat);
    flap.position.set(side * 2.0, -0.06, 1.05);
    flap.rotation.y = side * -0.26;
    exterior.add(flap);
    flaps.push(flap);
  }

  // Twin canted vertical stabilizers + horizontal tailplanes
  const elevators = [];
  for (const side of [-1, 1]) {
    const vFin = new THREE.Mesh(new THREE.BoxGeometry(0.11, 1.65, 1.35), orangeMat);
    vFin.position.set(side * 0.95, 0.78, 3.25);
    vFin.rotation.z = side * -0.28;
    vFin.castShadow = true;
    exterior.add(vFin);

    const hStab = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.1, 0.95), bodyMat);
    hStab.position.set(side * 1.18, 0.1, 3.35);
    hStab.rotation.y = side * -0.22;
    exterior.add(hStab);
    elevators.push(hStab);
  }

  // Jet nozzle & glowing afterburner cone
  const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.72, 0.9, 12), darkMat);
  nozzle.rotation.x = Math.PI / 2;
  nozzle.position.z = 4.15;
  exterior.add(nozzle);

  const abCoreMat = new THREE.MeshBasicMaterial({
    color: 0x62f5ff,
    transparent: true,
    opacity: 0.9,
  });
  const abCore = new THREE.Mesh(new THREE.ConeGeometry(0.36, 1.9, 12), abCoreMat);
  abCore.rotation.x = Math.PI / 2;
  abCore.position.z = 5.25;
  exterior.add(abCore);

  const abOuterMat = new THREE.MeshBasicMaterial({
    color: 0xff9340,
    transparent: true,
    opacity: 0.55,
  });
  const abOuter = new THREE.Mesh(new THREE.ConeGeometry(0.48, 2.5, 12), abOuterMat);
  abOuter.rotation.x = Math.PI / 2;
  abOuter.position.z = 5.55;
  exterior.add(abOuter);

  // Wingtip navigation strobes
  const strobeL = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), new THREE.MeshBasicMaterial({ color: 0xff3b3b }));
  strobeL.position.set(-5.65, 0.12, 0.96);
  const strobeR = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), new THREE.MeshBasicMaterial({ color: 0x4dff9b }));
  strobeR.position.set(5.65, 0.12, 0.96);
  exterior.add(strobeL, strobeR);

  // Retractable tricycle landing gear
  const gearGroup = new THREE.Group();
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x11151c, roughness: 0.9 });
  for (const [gx, gz] of [[0, -3.2], [-1.35, 0.45], [1.35, 0.45]]) {
    const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.95, 6), darkMat);
    strut.position.set(gx, -0.78, gz);
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.18, 10), tireMat);
    wheel.rotation.z = Math.PI / 2;
    wheel.position.set(gx, -1.25, gz);
    gearGroup.add(strut, wheel);
  }
  exterior.add(gearGroup);

  // First-person 3D Lit Cockpit Rig (shown in cockpit camera mode)
  const cockpit = new THREE.Group();
  cockpit.visible = false;
  root.add(cockpit);

  const dashMat = new THREE.MeshStandardMaterial({ color: 0x16202e, roughness: 0.7, metalness: 0.4 });
  const dash = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.54, 0.72), dashMat);
  dash.position.set(0, 0.34, -2.52);
  cockpit.add(dash);

  const glareshield = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.06, 0.52), darkMat);
  glareshield.position.set(0, 0.62, -2.54);
  cockpit.add(glareshield);

  const mfdCanvas = document.createElement('canvas');
  mfdCanvas.width = 512;
  mfdCanvas.height = 256;
  const mfdCtx = mfdCanvas.getContext('2d');
  const mfdTex = new THREE.CanvasTexture(mfdCanvas);
  mfdTex.colorSpace = THREE.SRGBColorSpace;

  const mfdScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(1.36, 0.44),
    new THREE.MeshBasicMaterial({ map: mfdTex })
  );
  mfdScreen.position.set(0, 0.42, -2.14);
  mfdScreen.rotation.x = -0.14;
  cockpit.add(mfdScreen);

  // Canopy struts & collimated HUD glass combiner
  for (const side of [-1, 1]) {
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.85, 0.045), darkMat);
    pillar.position.set(side * 0.68, 0.92, -2.42);
    pillar.rotation.z = side * 0.34;
    pillar.rotation.x = -0.45;
    cockpit.add(pillar);
  }
  const canopyArch = new THREE.Mesh(
    new THREE.TorusGeometry(0.68, 0.028, 6, 18, Math.PI),
    darkMat
  );
  canopyArch.position.set(0, 0.74, -2.16);
  canopyArch.rotation.x = 0.32;
  cockpit.add(canopyArch);

  const hudGlass = new THREE.Mesh(
    new THREE.PlaneGeometry(0.58, 0.36),
    new THREE.MeshBasicMaterial({
      color: 0x7ef9c6,
      transparent: true,
      opacity: 0.12,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  hudGlass.position.set(0, 0.82, -2.38);
  hudGlass.rotation.x = -0.18;
  cockpit.add(hudGlass);

  // Control stick
  const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.032, 0.32, 8), orangeMat);
  stick.position.set(0, 0.2, -1.96);
  cockpit.add(stick);

  const worldTipL = new THREE.Vector3();
  const worldTipR = new THREE.Vector3();

  function updateVisuals(state, telemetry, cockpitMode, time) {
    exterior.visible = !cockpitMode;
    cockpit.visible = cockpitMode;

    root.position.copy(state.position);
    root.quaternion.copy(state.quaternion);

    for (const a of ailerons) {
      a.mesh.rotation.x = state.rollInput * 0.36 * a.side;
    }
    for (const f of flaps) {
      f.rotation.x = state.flaps * 0.48;
    }
    for (const e of elevators) {
      e.rotation.x = -state.pitchInput * 0.28;
    }

    gearGroup.visible = state.gearAnim > 0.05;
    gearGroup.scale.y = state.gearAnim;

    const thr = Math.max(0.05, state.throttle);
    const abScale = state.afterburner ? 1.08 + Math.sin(time * 42) * 0.1 : 0.16 + thr * 0.32;
    abCore.visible = state.status === 'flying' && (state.afterburner || thr > 0.25);
    abOuter.visible = state.status === 'flying' && state.afterburner;
    abCore.scale.set(0.75 + thr * 0.25, abScale, 0.75 + thr * 0.25);
    abOuter.scale.set(0.85 + thr * 0.35, abScale * 1.15, 0.85 + thr * 0.35);
    abCoreMat.opacity = state.afterburner ? 0.92 : 0.22 + thr * 0.28;
    abOuterMat.opacity = state.afterburner ? 0.68 : 0.0;

    if (cockpitMode) {
      stick.rotation.x = state.pitchInput * 0.26;
      stick.rotation.z = -state.rollInput * 0.32;
      drawMfdCanvas(mfdCtx, mfdCanvas.width, mfdCanvas.height, state, telemetry);
      mfdTex.needsUpdate = true;
    }
  }

  function getWingtips() {
    root.updateMatrixWorld();
    worldTipL.set(-5.65, 0.08, 0.96).applyMatrix4(root.matrixWorld);
    worldTipR.set(5.65, 0.08, 0.96).applyMatrix4(root.matrixWorld);
    return [worldTipL, worldTipR];
  }

  return { root, updateVisuals, getWingtips };
}
