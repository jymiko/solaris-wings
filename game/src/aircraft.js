import * as THREE from '../vendor/three.module.min.js';
import { getTerrainHeight } from './terrain.js';

function makePanelTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#e7ebf0';
  ctx.fillRect(0, 0, 512, 512);

  // Clean aerospace titanium-white & terracotta squadron bands (no stretched text on curved lathe)
  ctx.fillStyle = '#dfe5ec';
  ctx.fillRect(0, 0, 512, 160);
  ctx.fillStyle = '#e4632e';
  ctx.fillRect(0, 184, 512, 62);
  ctx.fillStyle = '#1b283b';
  ctx.fillRect(0, 246, 512, 24);
  ctx.fillStyle = '#ffd166';
  ctx.fillRect(0, 270, 512, 9);

  ctx.strokeStyle = 'rgba(24, 36, 54, 0.28)';
  ctx.lineWidth = 2;
  for (let y = 32; y < 512; y += 48) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(512, y);
    ctx.stroke();
  }
  for (let x = 48; x < 512; x += 96) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 512);
    ctx.stroke();
  }

  ctx.fillStyle = 'rgba(24, 36, 54, 0.30)';
  for (let y = 36; y < 512; y += 48) {
    for (let x = 12; x < 512; x += 18) {
      ctx.fillRect(x, y, 2, 2);
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function makeInsigniaTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 256, 128);

  ctx.fillStyle = '#182436';
  ctx.beginPath();
  ctx.arc(54, 64, 34, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#ffd166';
  ctx.beginPath();
  ctx.arc(54, 64, 21, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#e4632e';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(12, 64);
  ctx.lineTo(96, 64);
  ctx.stroke();

  ctx.fillStyle = '#182436';
  ctx.font = 'bold 34px monospace';
  ctx.fillText('SV-07', 108, 76);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeWingGeometry(side) {
  const shape = new THREE.Shape();
  shape.moveTo(0, 1.15);
  shape.lineTo(side * 1.45, 0.45);
  shape.lineTo(side * 5.45, -0.82);
  shape.lineTo(side * 5.55, -1.72);
  shape.lineTo(0, -1.55);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.13,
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
  shape.lineTo(1.75, 0);
  shape.lineTo(0.92, 1.92);
  shape.lineTo(-0.12, 1.92);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.085,
    bevelEnabled: true,
    bevelSize: 0.02,
    bevelThickness: 0.02,
    bevelSegments: 1,
  });
  geo.rotateY(Math.PI / 2);
  return geo;
}

function drawCenterPfd(ctx, w, h, state, telemetry) {
  ctx.fillStyle = '#06131f';
  ctx.fillRect(0, 0, w, h);

  ctx.save();
  ctx.beginPath();
  ctx.rect(10, 10, w - 20, h - 20);
  ctx.clip();

  ctx.translate(w / 2, h / 2 + 4);
  ctx.rotate(-state.roll);
  const pitchShift = state.pitch * 145;

  const skyGrad = ctx.createLinearGradient(0, -240 + pitchShift, 0, pitchShift);
  skyGrad.addColorStop(0, '#0c3559');
  skyGrad.addColorStop(1, '#2670a6');
  ctx.fillStyle = skyGrad;
  ctx.fillRect(-280, -280 + pitchShift, 560, 280);

  const gndGrad = ctx.createLinearGradient(0, pitchShift, 0, 240 + pitchShift);
  gndGrad.addColorStop(0, '#784b27');
  gndGrad.addColorStop(1, '#3b2412');
  ctx.fillStyle = gndGrad;
  ctx.fillRect(-280, pitchShift, 560, 280);

  ctx.strokeStyle = '#7ef9c6';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-240, pitchShift);
  ctx.lineTo(240, pitchShift);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(220, 255, 240, 0.82)';
  ctx.fillStyle = '#d9fff0';
  ctx.font = 'bold 11px monospace';
  ctx.lineWidth = 2;
  for (const deg of [-20, -10, -5, 5, 10, 20]) {
    const py = pitchShift - deg * 2.8;
    const halfSpan = Math.abs(deg) === 5 ? 22 : 42;
    ctx.beginPath();
    ctx.moveTo(-halfSpan, py);
    ctx.lineTo(-10, py);
    ctx.moveTo(10, py);
    ctx.lineTo(halfSpan, py);
    ctx.stroke();
    if (Math.abs(deg) >= 10) {
      ctx.fillText(String(Math.abs(deg)), halfSpan + 5, py + 4);
    }
  }
  ctx.restore();

  ctx.strokeStyle = '#ffd166';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.moveTo(w / 2 - 30, h / 2 + 4);
  ctx.lineTo(w / 2 - 9, h / 2 + 4);
  ctx.lineTo(w / 2, h / 2 + 13);
  ctx.lineTo(w / 2 + 9, h / 2 + 4);
  ctx.lineTo(w / 2 + 30, h / 2 + 4);
  ctx.stroke();

  ctx.fillStyle = 'rgba(5, 16, 26, 0.88)';
  ctx.fillRect(12, 12, 92, 32);
  ctx.fillRect(w - 104, 12, 92, 32);
  ctx.fillRect(w / 2 - 48, 12, 96, 30);

  ctx.strokeStyle = 'rgba(126, 249, 198, 0.55)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(12, 12, 92, 32);
  ctx.strokeRect(w - 104, 12, 92, 32);
  ctx.strokeRect(w / 2 - 48, 12, 96, 30);

  ctx.fillStyle = '#7ef9c6';
  ctx.font = 'bold 18px monospace';
  ctx.fillText(`${String(Math.round(telemetry.knots)).padStart(3, '0')}KT`, 18, 34);
  ctx.fillText(`${String(Math.round(telemetry.altFeet)).padStart(4, '0')}F`, w - 96, 34);
  ctx.fillStyle = '#ffd166';
  ctx.fillText(`HDG ${String(Math.round(telemetry.headingDeg)).padStart(3, '0')}°`, w / 2 - 40, 33);

  ctx.fillStyle = 'rgba(5, 16, 26, 0.86)';
  ctx.fillRect(12, h - 34, w - 24, 22);
  ctx.fillStyle = '#9fd8eb';
  ctx.font = 'bold 13px monospace';
  const aoa = (state.aoaDeg ?? 2.4).toFixed(1);
  const gVal = (state.gLoad ?? 1.0).toFixed(1);
  ctx.fillText(`AOA ${aoa}°   G-LOAD ${gVal}G   VSI ${telemetry.vsiFpm >= 0 ? '+' : ''}${Math.round(telemetry.vsiFpm)}`, 20, h - 18);

  ctx.strokeStyle = '#3c7c89';
  ctx.lineWidth = 3;
  ctx.strokeRect(3, 3, w - 6, h - 6);
}

function drawLeftRadarMfd(ctx, w, h, state, telemetry, waypoint, radarTargets) {
  ctx.fillStyle = '#05111b';
  ctx.fillRect(0, 0, w, h);

  const cx = w / 2;
  const cy = h / 2 + 6;
  const cos = Math.cos(state.heading);
  const sin = Math.sin(state.heading);
  const scale = 0.042;

  for (let gx = -5; gx <= 5; gx += 1) {
    for (let gz = -5; gz <= 5; gz += 1) {
      const lx = gx * 220;
      const lz = gz * 220;
      const wx = state.position.x + lx * cos + lz * sin;
      const wz = state.position.z - lx * sin + lz * cos;
      const th = getTerrainHeight(wx, wz);
      if (th > 1.5) {
        ctx.fillStyle = th > 140 ? 'rgba(232, 106, 51, 0.24)' : 'rgba(126, 249, 198, 0.14)';
        ctx.fillRect(cx + lx * scale - 4, cy + lz * scale - 4, 8, 8);
      }
    }
  }

  ctx.strokeStyle = 'rgba(126, 249, 198, 0.26)';
  ctx.lineWidth = 1.5;
  for (const r of [34, 68, 100]) {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  const mapPt = (wx, wz) => {
    const dx = wx - state.position.x;
    const dz = wz - state.position.z;
    return [cx + (dx * cos - dz * sin) * scale, cy + (dx * sin + dz * cos) * scale];
  };

  if (radarTargets?.gates?.length) {
    ctx.strokeStyle = 'rgba(92, 225, 230, 0.35)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    let started = false;
    for (const g of radarTargets.gates) {
      if (g.cleared) continue;
      const [gx, gy] = mapPt(g.x, g.z);
      if (!started) {
        ctx.moveTo(cx, cy);
        started = true;
      }
      ctx.lineTo(gx, gy);
    }
    ctx.stroke();

    for (const g of radarTargets.gates) {
      if (g.cleared) continue;
      const [gx, gy] = mapPt(g.x, g.z);
      ctx.fillStyle = g.active ? '#ffd166' : '#7ef9c6';
      ctx.beginPath();
      ctx.arc(gx, gy, g.active ? 5.8 : 3.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  if (radarTargets?.runway) {
    const [rx, ry] = mapPt(radarTargets.runway.x, radarTargets.runway.z);
    ctx.fillStyle = '#5ce1e6';
    ctx.fillRect(rx - 5, ry - 5, 10, 10);
  }

  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(cx, cy - 9);
  ctx.lineTo(cx - 6, cy + 6);
  ctx.lineTo(cx, cy + 3);
  ctx.lineTo(cx + 6, cy + 6);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = 'rgba(5, 17, 27, 0.88)';
  ctx.fillRect(8, 8, w - 16, 24);
  ctx.fillRect(8, h - 30, w - 16, 22);

  ctx.fillStyle = '#ffd166';
  ctx.font = 'bold 14px monospace';
  const distM = waypoint ? Math.round(Math.hypot(waypoint.x - state.position.x, waypoint.z - state.position.z)) : 0;
  ctx.fillText(`HSI · ${waypoint?.label ?? 'NAV'}`, 14, 25);
  ctx.fillStyle = '#7ef9c6';
  ctx.fillText(`RNG ${distM}m · AGL ${Math.round(telemetry.aglFeet)}FT`, 14, h - 14);

  ctx.strokeStyle = '#3c7c89';
  ctx.lineWidth = 3;
  ctx.strokeRect(3, 3, w - 6, h - 6);
}

function drawRightEicasMfd(ctx, w, h, state) {
  ctx.fillStyle = '#05111b';
  ctx.fillRect(0, 0, w, h);

  const drawDial = (cx, cy, r, frac, valText, subText, col) => {
    ctx.strokeStyle = '#183247';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.arc(cx, cy, r, Math.PI * 0.75, Math.PI * 2.25);
    ctx.stroke();

    ctx.strokeStyle = col;
    ctx.beginPath();
    ctx.arc(cx, cy, r, Math.PI * 0.75, Math.PI * (0.75 + 1.5 * Math.max(0, Math.min(1, frac))));
    ctx.stroke();

    ctx.fillStyle = '#f4f7fb';
    ctx.font = 'bold 15px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(valText, cx, cy + 5);
    ctx.fillStyle = '#6ad8e8';
    ctx.font = 'bold 10px monospace';
    ctx.fillText(subText, cx, cy + 20);
    ctx.textAlign = 'left';
  };

  const n1 = Math.min(1.06, 0.26 + state.throttle * 0.70 + (state.afterburner ? 0.10 : 0));
  const egt = state.egt ?? 560;
  const egtFrac = (egt - 380) / (960 - 380);
  drawDial(62, 62, 38, n1 / 1.06, `${Math.round(n1 * 100)}%`, 'N1 RPM', state.afterburner ? '#ff8b3d' : '#7ef9c6');
  drawDial(62, 150, 38, egtFrac, `${Math.round(egt)}°`, 'EGT °C', egt > 890 ? '#ff5c5c' : '#ffd166');

  // Clean non-overlapping right-hand system bars (label left, value right-aligned ABOVE bar)
  const drawBar = (label, frac, yTop, color, valStr) => {
    ctx.fillStyle = '#9db1c9';
    ctx.font = 'bold 13px monospace';
    ctx.fillText(label, 124, yTop);
    ctx.fillStyle = '#f4f7fb';
    ctx.textAlign = 'right';
    ctx.fillText(valStr, w - 16, yTop);
    ctx.textAlign = 'left';

    ctx.fillStyle = '#132738';
    ctx.fillRect(124, yTop + 6, w - 140, 13);
    ctx.fillStyle = color;
    ctx.fillRect(124, yTop + 6, Math.max(0, Math.min(1, frac)) * (w - 140), 13);
  };

  drawBar('THRUST', state.throttle, 34, state.afterburner ? '#ff8b3d' : '#ffd166', `${Math.round(state.throttle * 100)}%`);
  drawBar('FUEL', state.fuel / 100, 86, state.fuel < 25 ? '#ff5c5c' : '#7ef9c6', `${Math.round(state.fuel)}%`);
  drawBar('AIRFRAME', state.hull / 100, 138, '#5ce1e6', `${Math.round(state.hull)}%`);

  const pills = [
    { label: state.gearDown ? 'GEAR DN' : 'GEAR UP', on: state.gearDown, col: '#7ef9c6' },
    { label: `FLP ${Math.round(state.flapsTarget * 20)}°`, on: state.flapsTarget > 0.1, col: '#ffd166' },
    { label: state.airbrake ? 'BRK OUT' : 'BRK IN', on: state.airbrake, col: '#ff8b3d' },
    { label: state.tailhook ? 'HOOK DN' : 'AB ' + (state.afterburner ? 'LIT' : 'RDY'), on: state.tailhook || state.afterburner, col: '#5ce1e6' },
  ];
  pills.forEach((p, i) => {
    const px = 12 + i * 75;
    ctx.fillStyle = p.on ? p.col : '#142636';
    ctx.fillRect(px, h - 36, 70, 24);
    ctx.fillStyle = p.on ? '#06111a' : '#89a2bd';
    ctx.font = 'bold 11px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(p.label, px + 35, h - 20);
    ctx.textAlign = 'left';
  });

  ctx.strokeStyle = '#3c7c89';
  ctx.lineWidth = 3;
  ctx.strokeRect(3, 3, w - 6, h - 6);
}

export function createAircraft() {
  const root = new THREE.Group();
  const exterior = new THREE.Group();
  root.add(exterior);

  const panelTex = makePanelTexture();
  const insigniaTex = makeInsigniaTexture();
  const bodyMat = new THREE.MeshStandardMaterial({
    map: panelTex,
    roughness: 0.30,
    metalness: 0.42,
  });
  const darkMat = new THREE.MeshStandardMaterial({
    color: 0x202c3d,
    roughness: 0.42,
    metalness: 0.65,
  });
  const gunmetalMat = new THREE.MeshStandardMaterial({
    color: 0x36465c,
    roughness: 0.36,
    metalness: 0.58,
  });
  const orangeMat = new THREE.MeshStandardMaterial({
    color: 0xe4632e,
    roughness: 0.34,
    metalness: 0.28,
  });
  const canopyMat = new THREE.MeshStandardMaterial({
    color: 0x62dafc,
    emissive: 0x174e68,
    emissiveIntensity: 0.55,
    roughness: 0.06,
    metalness: 0.78,
    transparent: true,
    opacity: 0.74,
  });

  const profile = [
    new THREE.Vector2(0.01, -6.65),
    new THREE.Vector2(0.24, -5.85),
    new THREE.Vector2(0.52, -4.65),
    new THREE.Vector2(0.75, -3.0),
    new THREE.Vector2(0.86, -0.6),
    new THREE.Vector2(0.84, 1.9),
    new THREE.Vector2(0.72, 3.7),
    new THREE.Vector2(0.56, 4.35),
  ];
  const fuselageGeo = new THREE.LatheGeometry(profile, 22);
  fuselageGeo.rotateX(Math.PI / 2);
  const fuselage = new THREE.Mesh(fuselageGeo, bodyMat);
  fuselage.castShadow = true;
  exterior.add(fuselage);

  const spine = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.36, 4.9), bodyMat);
  spine.position.set(0, 0.68, 0.95);
  exterior.add(spine);

  const radome = new THREE.Mesh(new THREE.ConeGeometry(0.30, 1.25, 16), darkMat);
  radome.rotation.x = -Math.PI / 2;
  radome.position.set(0, 0, -6.35);
  const pitot = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.025, 0.65, 6), gunmetalMat);
  pitot.rotation.x = Math.PI / 2;
  pitot.position.set(0, 0, -7.1);
  exterior.add(radome, pitot);

  const airbrakePivot = new THREE.Group();
  airbrakePivot.position.set(0, 0.85, 0.35);
  const airbrakeLeaf = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.07, 1.35), orangeMat);
  airbrakeLeaf.position.set(0, 0.04, 0.65);
  airbrakePivot.add(airbrakeLeaf);
  exterior.add(airbrakePivot);

  for (const side of [-1, 1]) {
    const intake = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.68, 3.3), bodyMat);
    intake.position.set(side * 0.88, -0.06, -0.85);
    intake.castShadow = true;
    exterior.add(intake);

    const inletLip = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.54, 0.18), darkMat);
    inletLip.position.set(side * 0.88, -0.06, -2.51);
    exterior.add(inletLip);

    const lerx = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.09, 2.35), bodyMat);
    lerx.position.set(side * 1.05, 0.14, -1.65);
    lerx.rotation.y = side * -0.26;
    exterior.add(lerx);
  }

  const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.58, 18, 14), canopyMat);
  canopy.scale.set(0.82, 0.74, 2.75);
  canopy.position.set(0, 0.64, -2.18);
  exterior.add(canopy);

  const canopyFrame = new THREE.Mesh(new THREE.TorusGeometry(0.49, 0.035, 6, 16, Math.PI), gunmetalMat);
  canopyFrame.position.set(0, 0.62, -2.05);
  canopyFrame.rotation.x = 0.24;
  exterior.add(canopyFrame);

  const pilotHelmet = new THREE.Mesh(
    new THREE.SphereGeometry(0.19, 12, 10),
    new THREE.MeshStandardMaterial({ color: 0xf4f7fb, roughness: 0.25 })
  );
  pilotHelmet.position.set(0, 0.72, -2.15);
  const pilotVisor = new THREE.Mesh(
    new THREE.SphereGeometry(0.17, 10, 8),
    new THREE.MeshStandardMaterial({ color: 0x111926, roughness: 0.1, metalness: 0.85 })
  );
  pilotVisor.position.set(0, 0.74, -2.23);
  const interiorHud = new THREE.Mesh(
    new THREE.BoxGeometry(0.48, 0.22, 0.55),
    new THREE.MeshBasicMaterial({ color: 0x7ef9c6 })
  );
  interiorHud.position.set(0, 0.54, -2.65);
  exterior.add(pilotHelmet, pilotVisor, interiorHud);

  const ailerons = [];
  const flaps = [];
  const decalMat = new THREE.MeshBasicMaterial({ map: insigniaTex, transparent: true, depthWrite: false });
  for (const side of [-1, 1]) {
    const wing = new THREE.Mesh(makeWingGeometry(side), bodyMat);
    wing.position.set(side * 0.68, -0.04, 0.12);
    wing.castShadow = true;
    exterior.add(wing);

    const decal = new THREE.Mesh(new THREE.PlaneGeometry(1.65, 0.82), decalMat);
    decal.rotation.x = -Math.PI / 2;
    decal.rotation.z = side < 0 ? 0.22 : -0.22;
    decal.position.set(side * 2.85, 0.05, 0.58);
    exterior.add(decal);

    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.18, 1.95), gunmetalMat);
    rail.position.set(side * 6.18, -0.02, 1.28);
    exterior.add(rail);

    const winglet = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.76, 0.92), orangeMat);
    winglet.position.set(side * 6.22, 0.34, 1.38);
    winglet.rotation.z = side * -0.28;
    exterior.add(winglet);

    const pylon = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.11, 2.35, 10), orangeMat);
    pylon.rotation.x = Math.PI / 2;
    pylon.position.set(side * 3.05, -0.28, 0.42);
    const noseCap = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.42, 10), darkMat);
    noseCap.rotation.x = -Math.PI / 2;
    noseCap.position.set(side * 3.05, -0.28, -0.95);
    exterior.add(pylon, noseCap);

    const aileron = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.08, 0.36), orangeMat);
    aileron.position.set(side * 4.65, -0.04, 1.62);
    aileron.rotation.y = side * -0.27;
    exterior.add(aileron);
    ailerons.push({ mesh: aileron, side });

    const flap = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.08, 0.44), gunmetalMat);
    flap.position.set(side * 2.32, -0.06, 1.32);
    flap.rotation.y = side * -0.27;
    exterior.add(flap);
    flaps.push(flap);
  }

  const elevators = [];
  const rudders = [];
  const finGeo = makeFinGeometry();
  for (const side of [-1, 1]) {
    const vFin = new THREE.Mesh(finGeo, orangeMat);
    vFin.position.set(side * 0.82, 0.38, 2.55);
    vFin.rotation.z = side * -0.28;
    vFin.castShadow = true;
    exterior.add(vFin);

    const rudder = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.18, 0.32), darkMat);
    rudder.position.set(side * 0.66, 1.02, 3.18);
    rudder.rotation.z = side * -0.28;
    exterior.add(rudder);
    rudders.push(rudder);

    const hStab = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.09, 0.96), bodyMat);
    hStab.position.set(side * 1.38, 0.04, 3.55);
    hStab.rotation.y = side * -0.28;
    exterior.add(hStab);
    elevators.push(hStab);
  }

  const abPlumes = [];
  const abCoreMat = new THREE.MeshBasicMaterial({
    color: 0x76f7ff,
    transparent: true,
    opacity: 0.92,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const abOuterMat = new THREE.MeshBasicMaterial({
    color: 0xff8c3b,
    transparent: true,
    opacity: 0.66,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const diamondMat = new THREE.MeshBasicMaterial({
    color: 0xfff3c4,
    transparent: true,
    opacity: 0.88,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  for (const nx of [-0.38, 0.38]) {
    const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.40, 0.88, 14), darkMat);
    nozzle.rotation.x = Math.PI / 2;
    nozzle.position.set(nx, 0.02, 4.46);
    const turbineGlow = new THREE.Mesh(
      new THREE.CircleGeometry(0.28, 12),
      new THREE.MeshBasicMaterial({ color: 0xff9240 })
    );
    turbineGlow.position.set(nx, 0.02, 4.91);
    exterior.add(nozzle, turbineGlow);

    const plume = new THREE.Group();
    plume.position.set(nx, 0.02, 4.9);
    const core = new THREE.Mesh(new THREE.ConeGeometry(0.24, 2.2, 12), abCoreMat);
    core.rotation.x = Math.PI / 2;
    core.position.z = 1.1;
    const outer = new THREE.Mesh(new THREE.ConeGeometry(0.34, 3.1, 12), abOuterMat);
    outer.rotation.x = Math.PI / 2;
    outer.position.z = 1.55;
    plume.add(core, outer);

    for (let d = 0; d < 3; d += 1) {
      const ring = new THREE.Mesh(new THREE.OctahedronGeometry(0.15 - d * 0.03, 0), diamondMat);
      ring.scale.set(1, 1, 1.8);
      ring.position.z = 0.55 + d * 0.68;
      plume.add(ring);
    }
    exterior.add(plume);
    abPlumes.push({ plume, core, outer });
  }

  const navL = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 8), new THREE.MeshBasicMaterial({ color: 0xff3b3b }));
  navL.position.set(-6.22, 0.72, 1.38);
  const navR = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 8), new THREE.MeshBasicMaterial({ color: 0x4dff9b }));
  navR.position.set(6.22, 0.72, 1.38);
  const strobeMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const strobeTop = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), strobeMat);
  strobeTop.position.set(0, 0.92, 2.1);
  exterior.add(navL, navR, strobeTop);

  const gearGroup = new THREE.Group();
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x141922, roughness: 0.88 });
  const hubMat = new THREE.MeshStandardMaterial({ color: 0xd5dde8, roughness: 0.35, metalness: 0.6 });
  for (const [gx, gz] of [[0, -3.5], [-1.38, 0.48], [1.38, 0.48]]) {
    const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.98, 8), hubMat);
    strut.position.set(gx, -0.78, gz);
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.52, 0.68), bodyMat);
    door.position.set(gx + (gx === 0 ? 0.22 : Math.sign(gx) * 0.22), -0.58, gz);
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.18, 12), tireMat);
    wheel.rotation.z = Math.PI / 2;
    wheel.position.set(gx, -1.26, gz);
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.20, 10), hubMat);
    rim.rotation.z = Math.PI / 2;
    rim.position.set(gx, -1.26, gz);
    gearGroup.add(strut, door, wheel, rim);
  }
  const taxiLamp = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), new THREE.MeshBasicMaterial({ color: 0xfff3c4 }));
  taxiLamp.position.set(0, -0.92, -3.58);
  gearGroup.add(taxiLamp);
  exterior.add(gearGroup);

  const tailhookPivot = new THREE.Group();
  tailhookPivot.position.set(0, -0.36, 3.1);
  const hookBar = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 1.55), orangeMat);
  hookBar.position.set(0, 0, 0.75);
  tailhookPivot.add(hookBar);
  exterior.add(tailhookPivot);

  const cockpit = new THREE.Group();
  cockpit.visible = false;
  root.add(cockpit);

  const cockpitFillLight = new THREE.PointLight(0x9ad8ff, 1.85, 4.5);
  cockpitFillLight.position.set(0, 1.15, -1.65);
  const panelBounceLight = new THREE.PointLight(0x7ef9c6, 0.95, 2.8);
  panelBounceLight.position.set(0, 0.55, -1.92);
  cockpit.add(cockpitFillLight, panelBounceLight);

  const dashMat = new THREE.MeshStandardMaterial({ color: 0x1e2b3c, roughness: 0.55, metalness: 0.45 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x384b63, roughness: 0.38, metalness: 0.62 });

  const dash = new THREE.Mesh(new THREE.BoxGeometry(2.04, 0.64, 0.68), dashMat);
  dash.position.set(0, 0.31, -2.56);
  const glareshield = new THREE.Mesh(new THREE.BoxGeometry(2.08, 0.065, 0.58), trimMat);
  glareshield.position.set(0, 0.65, -2.52);
  const glareLip = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.026, 0.05), orangeMat);
  glareLip.position.set(0, 0.66, -2.22);
  cockpit.add(dash, glareshield, glareLip);

  for (const side of [-1, 1]) {
    const consoleBox = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.36, 1.05), dashMat);
    consoleBox.position.set(side * 0.88, 0.02, -1.92);
    cockpit.add(consoleBox);
  }

  const ledColors = [0x7ef9c6, 0x7ef9c6, 0xffd166, 0x5ce1e6, 0x7ef9c6, 0xffd166];
  ledColors.forEach((col, i) => {
    const led = new THREE.Mesh(
      new THREE.BoxGeometry(0.082, 0.026, 0.025),
      new THREE.MeshBasicMaterial({ color: col })
    );
    led.position.set(-0.38 + i * 0.152, 0.625, -2.17);
    cockpit.add(led);
  });

  function makeMfdScreen(xPos, width, height, canvasW, canvasH) {
    const canvas = document.createElement('canvas');
    canvas.width = canvasW;
    canvas.height = canvasH;
    const ctx = canvas.getContext('2d');
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const bezel = new THREE.Mesh(new THREE.BoxGeometry(width + 0.045, height + 0.045, 0.032), trimMat);
    bezel.position.set(xPos, 0.42, -2.16);
    bezel.rotation.x = -0.14;
    cockpit.add(bezel);

    for (let b = -2; b <= 2; b += 1) {
      const btn = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.016, 0.018), gunmetalMat);
      btn.position.set(xPos + b * (width * 0.18), 0.42 - height * 0.52, -2.14);
      cockpit.add(btn);
    }

    const screen = new THREE.Mesh(
      new THREE.PlaneGeometry(width, height),
      new THREE.MeshBasicMaterial({ map: tex })
    );
    screen.position.set(xPos, 0.42, -2.141);
    screen.rotation.x = -0.14;
    cockpit.add(screen);
    return { ctx, tex, w: canvasW, h: canvasH };
  }

  const leftMfd = makeMfdScreen(-0.57, 0.48, 0.34, 320, 240);
  const centerPfd = makeMfdScreen(0.0, 0.54, 0.36, 360, 260);
  const rightEicas = makeMfdScreen(0.57, 0.48, 0.34, 320, 240);

  for (const side of [-1, 1]) {
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.92, 0.052), trimMat);
    pillar.position.set(side * 0.72, 0.95, -2.42);
    pillar.rotation.z = side * 0.35;
    pillar.rotation.x = -0.44;
    cockpit.add(pillar);
  }
  const canopyArch = new THREE.Mesh(new THREE.TorusGeometry(0.74, 0.032, 8, 24, Math.PI), trimMat);
  canopyArch.position.set(0, 0.77, -2.15);
  canopyArch.rotation.x = 0.34;
  cockpit.add(canopyArch);

  const hudFrame = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.025, 0.04), trimMat);
  hudFrame.position.set(0, 0.68, -2.36);
  const hudGlass = new THREE.Mesh(
    new THREE.PlaneGeometry(0.56, 0.35),
    new THREE.MeshBasicMaterial({
      color: 0x7ef9c6,
      transparent: true,
      opacity: 0.10,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  hudGlass.position.set(0, 0.85, -2.38);
  hudGlass.rotation.x = -0.18;
  cockpit.add(hudFrame, hudGlass);

  const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.034, 0.32, 8), orangeMat);
  stick.position.set(0, 0.21, -1.94);
  const throttleHandle = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.045, 0.13), orangeMat);
  throttleHandle.position.set(-0.66, 0.27, -1.94);
  cockpit.add(stick, throttleHandle);

  const worldTipL = new THREE.Vector3();
  const worldTipR = new THREE.Vector3();
  let mfdCycle = 0;

  function updateVisuals(state, telemetry, cockpitMode, time, waypoint = null, radarTargets = null, forceAllMfds = false) {
    exterior.visible = !cockpitMode;
    cockpit.visible = cockpitMode;

    root.position.copy(state.position);
    root.quaternion.copy(state.quaternion);

    for (const a of ailerons) {
      a.mesh.rotation.x = state.rollInput * 0.40 * a.side;
    }
    for (const f of flaps) {
      f.rotation.x = state.flaps * 0.50;
    }
    for (const e of elevators) {
      e.rotation.x = -state.pitchInput * 0.28;
    }
    for (const r of rudders) {
      r.rotation.y = state.yawInput * 0.34;
    }

    airbrakePivot.rotation.x = -(state.airbrakeAnim ?? (state.airbrake ? 1 : 0)) * 0.78;
    tailhookPivot.rotation.x = (state.tailhook ? 1 : 0) * 0.62;

    gearGroup.visible = state.gearAnim > 0.04;
    gearGroup.scale.y = Math.max(0.05, state.gearAnim);

    strobeMat.opacity = Math.sin(time * 9.5) > 0.72 ? 1.0 : 0.15;
    strobeMat.transparent = true;

    const thr = Math.max(0.05, state.throttle);
    const flicker = 1.0 + Math.sin(time * 54) * 0.08;
    const showAb = state.status === 'flying' && state.afterburner;
    for (const p of abPlumes) {
      p.plume.visible = state.status === 'flying' && (showAb || thr > 0.22);
      const lenScale = showAb ? 1.15 * flicker : 0.18 + thr * 0.28;
      p.plume.scale.set(showAb ? 1.0 : 0.75, showAb ? 1.0 : 0.75, lenScale);
      p.outer.visible = showAb;
    }
    abCoreMat.opacity = showAb ? 0.94 : 0.24 + thr * 0.28;
    abOuterMat.opacity = showAb ? 0.68 : 0.0;
    diamondMat.opacity = showAb ? 0.90 : 0.0;

    if (cockpitMode) {
      stick.rotation.x = state.pitchInput * 0.26;
      stick.rotation.z = -state.rollInput * 0.32;
      throttleHandle.position.z = -1.86 - state.throttle * 0.18;

      if (forceAllMfds) {
        drawLeftRadarMfd(leftMfd.ctx, leftMfd.w, leftMfd.h, state, telemetry, waypoint, radarTargets);
        leftMfd.tex.needsUpdate = true;
        drawCenterPfd(centerPfd.ctx, centerPfd.w, centerPfd.h, state, telemetry);
        centerPfd.tex.needsUpdate = true;
        drawRightEicasMfd(rightEicas.ctx, rightEicas.w, rightEicas.h, state);
        rightEicas.tex.needsUpdate = true;
      } else {
        // Round-robin 1 MFD texture upload per frame keeps 60-120 FPS silky smooth
        mfdCycle = (mfdCycle + 1) % 3;
        if (mfdCycle === 0) {
          drawCenterPfd(centerPfd.ctx, centerPfd.w, centerPfd.h, state, telemetry);
          centerPfd.tex.needsUpdate = true;
        } else if (mfdCycle === 1) {
          drawLeftRadarMfd(leftMfd.ctx, leftMfd.w, leftMfd.h, state, telemetry, waypoint, radarTargets);
          leftMfd.tex.needsUpdate = true;
        } else {
          drawRightEicasMfd(rightEicas.ctx, rightEicas.w, rightEicas.h, state);
          rightEicas.tex.needsUpdate = true;
        }
      }
    }
  }

  function getWingtips() {
    root.updateMatrixWorld();
    worldTipL.set(-6.22, 0.56, 1.38).applyMatrix4(root.matrixWorld);
    worldTipR.set(6.22, 0.56, 1.38).applyMatrix4(root.matrixWorld);
    return [worldTipL, worldTipR];
  }

  return { root, updateVisuals, getWingtips };
}
