import * as THREE from '../vendor/three.module.min.js';

function makeLiveryTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#eceef2';
  ctx.fillRect(0, 0, 512, 512);

  // Terracotta & obsidian squadron stripes + panel lines
  ctx.fillStyle = '#e86a33';
  ctx.fillRect(0, 168, 512, 76);
  ctx.fillStyle = '#182436';
  ctx.fillRect(0, 244, 512, 26);
  ctx.fillStyle = '#ffd166';
  ctx.fillRect(0, 270, 512, 8);

  ctx.strokeStyle = 'rgba(24, 36, 54, 0.24)';
  ctx.lineWidth = 2;
  for (let y = 32; y < 512; y += 64) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(512, y);
    ctx.stroke();
  }
  for (let x = 64; x < 512; x += 128) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 512);
    ctx.stroke();
  }

  ctx.fillStyle = '#182436';
  ctx.font = 'bold 34px monospace';
  ctx.fillText('SV-7 SOLARIS', 110, 140);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 42px monospace';
  ctx.fillText('07', 228, 222);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeWingGeometry(side) {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0.85);
  shape.lineTo(side * 5.2, -0.72);
  shape.lineTo(side * 5.35, -1.65);
  shape.lineTo(0, -1.45);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.14,
    bevelEnabled: true,
    bevelSize: 0.03,
    bevelThickness: 0.03,
    bevelSegments: 2,
  });
  geo.rotateX(-Math.PI / 2);
  return geo;
}

function makeFinGeometry() {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.lineTo(1.55, 0);
  shape.lineTo(0.85, 1.75);
  shape.lineTo(-0.15, 1.75);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.09,
    bevelEnabled: true,
    bevelSize: 0.02,
    bevelThickness: 0.02,
    bevelSegments: 1,
  });
  geo.rotateY(Math.PI / 2);
  return geo;
}

function drawCenterPfd(ctx, w, h, state, telemetry) {
  ctx.fillStyle = '#07141f';
  ctx.fillRect(0, 0, w, h);

  ctx.save();
  ctx.beginPath();
  ctx.rect(12, 12, w - 24, h - 24);
  ctx.clip();

  ctx.translate(w / 2, h / 2);
  ctx.rotate(-state.roll);
  const pitchShift = state.pitch * 130;
  ctx.fillStyle = '#154e7a';
  ctx.fillRect(-260, -260 + pitchShift, 520, 260);
  ctx.fillStyle = '#5e3c1f';
  ctx.fillRect(-260, pitchShift, 520, 260);

  ctx.strokeStyle = '#7ef9c6';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-220, pitchShift);
  ctx.lineTo(220, pitchShift);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(126, 249, 198, 0.75)';
  ctx.lineWidth = 2;
  for (const deg of [-20, -10, 10, 20]) {
    const py = pitchShift - deg * 2.5;
    ctx.beginPath();
    ctx.moveTo(-42, py);
    ctx.lineTo(42, py);
    ctx.stroke();
  }
  ctx.restore();

  // Fixed boresight reticle & compact readouts
  ctx.strokeStyle = '#ffd166';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.moveTo(w / 2 - 26, h / 2);
  ctx.lineTo(w / 2 - 8, h / 2);
  ctx.lineTo(w / 2, h / 2 + 8);
  ctx.lineTo(w / 2 + 8, h / 2);
  ctx.lineTo(w / 2 + 26, h / 2);
  ctx.stroke();

  ctx.fillStyle = 'rgba(7, 20, 31, 0.85)';
  ctx.fillRect(14, 14, 86, 30);
  ctx.fillRect(w - 100, 14, 86, 30);
  ctx.fillRect(w / 2 - 44, 14, 88, 28);

  ctx.fillStyle = '#7ef9c6';
  ctx.font = 'bold 18px monospace';
  ctx.fillText(`${String(Math.round(telemetry.knots)).padStart(3, '0')}KT`, 20, 35);
  ctx.fillText(`${String(Math.round(telemetry.altFeet)).padStart(4, '0')}`, w - 92, 35);
  ctx.fillStyle = '#ffd166';
  ctx.fillText(`${String(Math.round(telemetry.headingDeg)).padStart(3, '0')}°`, w / 2 - 22, 34);

  ctx.strokeStyle = '#336b75';
  ctx.lineWidth = 3;
  ctx.strokeRect(4, 4, w - 8, h - 8);
}

function drawLeftRadarMfd(ctx, w, h, state, telemetry, waypoint, radarTargets) {
  ctx.fillStyle = '#06121c';
  ctx.fillRect(0, 0, w, h);

  const cx = w / 2;
  const cy = h / 2 + 8;
  ctx.strokeStyle = 'rgba(126, 249, 198, 0.24)';
  ctx.lineWidth = 2;
  for (const r of [34, 68, 102]) {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  const cos = Math.cos(state.heading);
  const sin = Math.sin(state.heading);
  const scale = 0.042;
  const mapPt = (wx, wz) => {
    const dx = wx - state.position.x;
    const dz = wz - state.position.z;
    return [cx + (dx * cos - dz * sin) * scale, cy + (dx * sin + dz * cos) * scale];
  };

  if (radarTargets?.runway) {
    const [rx, ry] = mapPt(radarTargets.runway.x, radarTargets.runway.z);
    ctx.fillStyle = '#5ce1e6';
    ctx.fillRect(rx - 5, ry - 5, 10, 10);
  }
  if (radarTargets?.gates) {
    for (const g of radarTargets.gates) {
      if (g.cleared) continue;
      const [gx, gy] = mapPt(g.x, g.z);
      ctx.fillStyle = g.active ? '#ffd166' : 'rgba(126, 249, 198, 0.6)';
      ctx.beginPath();
      ctx.arc(gx, gy, g.active ? 6 : 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(cx, cy - 8);
  ctx.lineTo(cx - 6, cy + 6);
  ctx.lineTo(cx + 6, cy + 6);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#ffd166';
  ctx.font = 'bold 16px monospace';
  const distM = waypoint ? Math.round(Math.hypot(waypoint.x - state.position.x, waypoint.z - state.position.z)) : 0;
  ctx.fillText(`NAV ${waypoint?.label ?? 'TRACK'}`, 14, 24);
  ctx.fillStyle = '#7ef9c6';
  ctx.fillText(`RNG ${distM}m · HDG ${String(Math.round(telemetry.headingDeg)).padStart(3, '0')}°`, 14, h - 14);

  ctx.strokeStyle = '#336b75';
  ctx.lineWidth = 3;
  ctx.strokeRect(4, 4, w - 8, h - 8);
}

function drawRightEicasMfd(ctx, w, h, state) {
  ctx.fillStyle = '#06121c';
  ctx.fillRect(0, 0, w, h);

  // Circular N1 RPM dial
  const cx = 76;
  const cy = 96;
  const r = 52;
  ctx.strokeStyle = '#1b354a';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.arc(cx, cy, r, Math.PI * 0.75, Math.PI * 2.25);
  ctx.stroke();

  const n1 = Math.min(1.08, 0.25 + state.throttle * 0.72 + (state.afterburner ? 0.11 : 0));
  ctx.strokeStyle = state.afterburner ? '#ff8b3d' : '#7ef9c6';
  ctx.beginPath();
  ctx.arc(cx, cy, r, Math.PI * 0.75, Math.PI * (0.75 + 1.5 * n1));
  ctx.stroke();

  ctx.fillStyle = '#f4f7fb';
  ctx.font = 'bold 20px monospace';
  ctx.textAlign = 'center';
  ctx.fillText(`${Math.round(n1 * 100)}%`, cx, cy + 7);
  ctx.font = 'bold 13px monospace';
  ctx.fillStyle = '#5ce1e6';
  ctx.fillText('N1 RPM', cx, cy + 28);
  ctx.textAlign = 'left';

  const drawBar = (label, frac, y, color, pct) => {
    ctx.fillStyle = '#9db1c9';
    ctx.font = 'bold 15px monospace';
    ctx.fillText(label, 146, y);
    ctx.fillStyle = '#132536';
    ctx.fillRect(146, y + 6, 152, 16);
    ctx.fillStyle = color;
    ctx.fillRect(146, y + 6, Math.max(0, Math.min(1, frac)) * 152, 16);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(`${Math.round(pct)}%`, 258, y);
  };

  drawBar('THR', state.throttle, 42, state.afterburner ? '#ff8b3d' : '#ffd166', state.throttle * 100);
  drawBar('FUEL', state.fuel / 100, 100, state.fuel < 25 ? '#ff5c5c' : '#7ef9c6', state.fuel);
  drawBar('HULL', state.hull / 100, 158, '#5ce1e6', state.hull);

  // Illuminated status tiles
  const pills = [
    { label: state.gearDown ? 'GEAR DN' : 'GEAR UP', on: state.gearDown, col: '#7ef9c6' },
    { label: `FLAP ${Math.round(state.flapsTarget * 20)}°`, on: state.flapsTarget > 0.1, col: '#ffd166' },
    { label: state.afterburner ? 'AB LIT' : 'AB STBY', on: state.afterburner, col: '#ff8b3d' },
  ];
  pills.forEach((p, i) => {
    const px = 14 + i * 98;
    ctx.fillStyle = p.on ? p.col : '#162738';
    ctx.fillRect(px, h - 42, 90, 26);
    ctx.fillStyle = p.on ? '#08121c' : '#859bb5';
    ctx.font = 'bold 14px monospace';
    ctx.fillText(p.label, px + 10, h - 24);
  });

  ctx.strokeStyle = '#336b75';
  ctx.lineWidth = 3;
  ctx.strokeRect(4, 4, w - 8, h - 8);
}

export function createAircraft() {
  const root = new THREE.Group();
  const exterior = new THREE.Group();
  root.add(exterior);

  const liveryTex = makeLiveryTexture();
  const bodyMat = new THREE.MeshStandardMaterial({
    map: liveryTex,
    roughness: 0.34,
    metalness: 0.38,
  });
  const darkMat = new THREE.MeshStandardMaterial({
    color: 0x1a2433,
    roughness: 0.45,
    metalness: 0.62,
  });
  const orangeMat = new THREE.MeshStandardMaterial({
    color: 0xe86a33,
    roughness: 0.35,
    metalness: 0.25,
  });
  const canopyMat = new THREE.MeshStandardMaterial({
    color: 0x55d0f2,
    emissive: 0x164c64,
    emissiveIntensity: 0.55,
    roughness: 0.08,
    metalness: 0.72,
    transparent: true,
    opacity: 0.78,
  });

  // Contoured fuselage profile using LatheGeometry rotated along Z
  const profile = [
    new THREE.Vector2(0.01, -6.4),
    new THREE.Vector2(0.28, -5.6),
    new THREE.Vector2(0.56, -4.4),
    new THREE.Vector2(0.76, -2.8),
    new THREE.Vector2(0.84, -0.5),
    new THREE.Vector2(0.80, 1.8),
    new THREE.Vector2(0.68, 3.6),
    new THREE.Vector2(0.54, 4.3),
    new THREE.Vector2(0.46, 4.3),
  ];
  const fuselageGeo = new THREE.LatheGeometry(profile, 18);
  fuselageGeo.rotateX(Math.PI / 2);
  const fuselage = new THREE.Mesh(fuselageGeo, bodyMat);
  fuselage.castShadow = true;
  exterior.add(fuselage);

  // Dorsal spine & dark radome tip
  const spine = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.36, 4.8), bodyMat);
  spine.position.set(0, 0.68, 0.9);
  exterior.add(spine);

  const radome = new THREE.Mesh(new THREE.ConeGeometry(0.32, 1.15, 14), darkMat);
  radome.rotation.x = -Math.PI / 2;
  radome.position.set(0, 0, -6.15);
  exterior.add(radome);

  // Twin side jet air intakes + dark inlet ducts
  for (const side of [-1, 1]) {
    const intake = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.68, 2.9), bodyMat);
    intake.position.set(side * 0.86, -0.05, -1.0);
    intake.castShadow = true;
    exterior.add(intake);

    const inletHole = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.52, 0.14), darkMat);
    inletHole.position.set(side * 0.86, -0.05, -2.44);
    exterior.add(inletHole);
  }

  // Bubble canopy + visible glowing HUD/instruments inside
  const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.58, 16, 12), canopyMat);
  canopy.scale.set(0.82, 0.74, 2.65);
  canopy.position.set(0, 0.62, -2.15);
  exterior.add(canopy);

  const interiorGlow = new THREE.Mesh(
    new THREE.BoxGeometry(0.56, 0.24, 0.72),
    new THREE.MeshBasicMaterial({ color: 0x62f7c1 })
  );
  interiorGlow.position.set(0, 0.42, -2.55);
  exterior.add(interiorGlow);

  // Sculpted swept wings + winglets + underwing pylons + animated ailerons & flaps
  const ailerons = [];
  const flaps = [];
  for (const side of [-1, 1]) {
    const wing = new THREE.Mesh(makeWingGeometry(side), bodyMat);
    wing.position.set(side * 0.7, -0.06, 0.15);
    wing.castShadow = true;
    exterior.add(wing);

    const winglet = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.72, 0.88), orangeMat);
    winglet.position.set(side * 5.95, 0.28, 1.32);
    winglet.rotation.z = side * -0.25;
    exterior.add(winglet);

    const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.12, 2.2, 8), orangeMat);
    pod.rotation.x = Math.PI / 2;
    pod.position.set(side * 2.9, -0.28, 0.45);
    exterior.add(pod);

    const aileron = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.08, 0.36), orangeMat);
    aileron.position.set(side * 4.5, -0.05, 1.54);
    aileron.rotation.y = side * -0.28;
    exterior.add(aileron);
    ailerons.push({ mesh: aileron, side });

    const flap = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.08, 0.42), darkMat);
    flap.position.set(side * 2.25, -0.06, 1.24);
    flap.rotation.y = side * -0.28;
    exterior.add(flap);
    flaps.push(flap);
  }

  // Twin swept canted vertical fins + horizontal tailplanes
  const elevators = [];
  const finGeo = makeFinGeometry();
  for (const side of [-1, 1]) {
    const vFin = new THREE.Mesh(finGeo, orangeMat);
    vFin.position.set(side * 0.78, 0.42, 2.65);
    vFin.rotation.z = side * -0.26;
    vFin.castShadow = true;
    exterior.add(vFin);

    const hStab = new THREE.Mesh(new THREE.BoxGeometry(1.95, 0.09, 0.92), bodyMat);
    hStab.position.set(side * 1.25, 0.04, 3.45);
    hStab.rotation.y = side * -0.26;
    exterior.add(hStab);
    elevators.push(hStab);
  }

  // Nozzle petals & feathered afterburner glow
  const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.54, 0.64, 0.85, 14), darkMat);
  nozzle.rotation.x = Math.PI / 2;
  nozzle.position.z = 4.42;
  exterior.add(nozzle);

  const abCoreMat = new THREE.MeshBasicMaterial({
    color: 0x62f5ff,
    transparent: true,
    opacity: 0.9,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const abCore = new THREE.Mesh(new THREE.ConeGeometry(0.35, 1.9, 12), abCoreMat);
  abCore.rotation.x = Math.PI / 2;
  abCore.position.z = 5.3;
  exterior.add(abCore);

  const abOuterMat = new THREE.MeshBasicMaterial({
    color: 0xff8c3b,
    transparent: true,
    opacity: 0.6,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const abOuter = new THREE.Mesh(new THREE.ConeGeometry(0.48, 2.6, 12), abOuterMat);
  abOuter.rotation.x = Math.PI / 2;
  abOuter.position.z = 5.65;
  exterior.add(abOuter);

  const strobeL = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), new THREE.MeshBasicMaterial({ color: 0xff3b3b }));
  strobeL.position.set(-5.95, 0.62, 1.32);
  const strobeR = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), new THREE.MeshBasicMaterial({ color: 0x4dff9b }));
  strobeR.position.set(5.95, 0.62, 1.32);
  exterior.add(strobeL, strobeR);

  // Retractable tricycle landing gear
  const gearGroup = new THREE.Group();
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x11151c, roughness: 0.9 });
  for (const [gx, gz] of [[0, -3.4], [-1.35, 0.45], [1.35, 0.45]]) {
    const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.95, 6), darkMat);
    strut.position.set(gx, -0.78, gz);
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.18, 10), tireMat);
    wheel.rotation.z = Math.PI / 2;
    wheel.position.set(gx, -1.25, gz);
    gearGroup.add(strut, wheel);
  }
  exterior.add(gearGroup);

  // First-person 3-Screen Lit 3D Cockpit Rig
  const cockpit = new THREE.Group();
  cockpit.visible = false;
  root.add(cockpit);

  const dashMat = new THREE.MeshStandardMaterial({ color: 0x121b28, roughness: 0.72, metalness: 0.42 });
  const dash = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.62, 0.72), dashMat);
  dash.position.set(0, 0.34, -2.52);
  cockpit.add(dash);

  const glareshield = new THREE.Mesh(new THREE.BoxGeometry(1.96, 0.06, 0.56), darkMat);
  glareshield.position.set(0, 0.65, -2.54);
  cockpit.add(glareshield);

  // Master annunciator LED strip along glareshield
  const ledColors = [0x7ef9c6, 0x7ef9c6, 0xffd166, 0x5ce1e6, 0x7ef9c6];
  ledColors.forEach((col, i) => {
    const led = new THREE.Mesh(
      new THREE.BoxGeometry(0.085, 0.028, 0.025),
      new THREE.MeshBasicMaterial({ color: col })
    );
    led.position.set(-0.34 + i * 0.17, 0.62, -2.18);
    cockpit.add(led);
  });

  function makeMfdScreen(xPos, width, height, canvasW, canvasH) {
    const canvas = document.createElement('canvas');
    canvas.width = canvasW;
    canvas.height = canvasH;
    const ctx = canvas.getContext('2d');
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const bezel = new THREE.Mesh(new THREE.BoxGeometry(width + 0.04, height + 0.04, 0.03), darkMat);
    bezel.position.set(xPos, 0.42, -2.16);
    bezel.rotation.x = -0.14;
    cockpit.add(bezel);

    const screen = new THREE.Mesh(
      new THREE.PlaneGeometry(width, height),
      new THREE.MeshBasicMaterial({ map: tex })
    );
    screen.position.set(xPos, 0.42, -2.142);
    screen.rotation.x = -0.14;
    cockpit.add(screen);
    return { ctx, tex, w: canvasW, h: canvasH };
  }

  const leftMfd = makeMfdScreen(-0.56, 0.48, 0.34, 320, 240);
  const centerPfd = makeMfdScreen(0.0, 0.54, 0.36, 360, 260);
  const rightEicas = makeMfdScreen(0.56, 0.48, 0.34, 320, 240);

  // Canopy struts, curved canopy bow & collimated HUD glass combiner
  for (const side of [-1, 1]) {
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.88, 0.042), darkMat);
    pillar.position.set(side * 0.72, 0.94, -2.42);
    pillar.rotation.z = side * 0.36;
    pillar.rotation.x = -0.45;
    cockpit.add(pillar);
  }
  const canopyArch = new THREE.Mesh(new THREE.TorusGeometry(0.72, 0.025, 6, 20, Math.PI), darkMat);
  canopyArch.position.set(0, 0.76, -2.15);
  canopyArch.rotation.x = 0.34;
  cockpit.add(canopyArch);

  const hudGlass = new THREE.Mesh(
    new THREE.PlaneGeometry(0.56, 0.34),
    new THREE.MeshBasicMaterial({
      color: 0x7ef9c6,
      transparent: true,
      opacity: 0.11,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  hudGlass.position.set(0, 0.84, -2.38);
  hudGlass.rotation.x = -0.18;
  cockpit.add(hudGlass);

  const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.032, 0.32, 8), orangeMat);
  stick.position.set(0, 0.21, -1.94);
  const throttleHandle = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.04, 0.12), orangeMat);
  throttleHandle.position.set(-0.62, 0.24, -1.96);
  cockpit.add(stick, throttleHandle);

  const worldTipL = new THREE.Vector3();
  const worldTipR = new THREE.Vector3();

  function updateVisuals(state, telemetry, cockpitMode, time, waypoint = null, radarTargets = null) {
    exterior.visible = !cockpitMode;
    cockpit.visible = cockpitMode;

    root.position.copy(state.position);
    root.quaternion.copy(state.quaternion);

    for (const a of ailerons) {
      a.mesh.rotation.x = state.rollInput * 0.38 * a.side;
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
    const abScale = state.afterburner ? 1.12 + Math.sin(time * 42) * 0.1 : 0.18 + thr * 0.34;
    abCore.visible = state.status === 'flying' && (state.afterburner || thr > 0.25);
    abOuter.visible = state.status === 'flying' && state.afterburner;
    abCore.scale.set(0.75 + thr * 0.25, abScale, 0.75 + thr * 0.25);
    abOuter.scale.set(0.85 + thr * 0.35, abScale * 1.15, 0.85 + thr * 0.35);
    abCoreMat.opacity = state.afterburner ? 0.92 : 0.24 + thr * 0.3;
    abOuterMat.opacity = state.afterburner ? 0.7 : 0.0;

    if (cockpitMode) {
      stick.rotation.x = state.pitchInput * 0.26;
      stick.rotation.z = -state.rollInput * 0.32;
      throttleHandle.position.z = -1.88 - state.throttle * 0.18;

      drawLeftRadarMfd(leftMfd.ctx, leftMfd.w, leftMfd.h, state, telemetry, waypoint, radarTargets);
      leftMfd.tex.needsUpdate = true;
      drawCenterPfd(centerPfd.ctx, centerPfd.w, centerPfd.h, state, telemetry);
      centerPfd.tex.needsUpdate = true;
      drawRightEicasMfd(rightEicas.ctx, rightEicas.w, rightEicas.h, state);
      rightEicas.tex.needsUpdate = true;
    }
  }

  function getWingtips() {
    root.updateMatrixWorld();
    worldTipL.set(-5.95, 0.52, 1.32).applyMatrix4(root.matrixWorld);
    worldTipR.set(5.95, 0.52, 1.32).applyMatrix4(root.matrixWorld);
    return [worldTipL, worldTipR];
  }

  return { root, updateVisuals, getWingtips };
}
