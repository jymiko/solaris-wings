import * as THREE from '../vendor/three.module.min.js';
import { MISSIONS } from './missions.js';

function buildPitchLadder(svgGroup) {
  const ns = 'http://www.w3.org/2000/svg';
  const horizon = document.createElementNS(ns, 'line');
  horizon.setAttribute('x1', '-110');
  horizon.setAttribute('x2', '110');
  horizon.setAttribute('y1', '0');
  horizon.setAttribute('y2', '0');
  horizon.setAttribute('stroke', '#7ef9c6');
  horizon.setAttribute('stroke-width', '2');
  horizon.setAttribute('opacity', '0.85');
  svgGroup.appendChild(horizon);

  for (const deg of [-30, -20, -10, 10, 20, 30]) {
    const y = -deg * 3.2;
    const line = document.createElementNS(ns, 'line');
    line.setAttribute('x1', '-48');
    line.setAttribute('x2', '-18');
    line.setAttribute('y1', String(y));
    line.setAttribute('y2', String(y));
    line.setAttribute('stroke', '#7ef9c6');
    line.setAttribute('stroke-width', '1.4');
    if (deg < 0) line.setAttribute('stroke-dasharray', '5 4');

    const lineR = line.cloneNode();
    lineR.setAttribute('x1', '18');
    lineR.setAttribute('x2', '48');

    const txt = document.createElementNS(ns, 'text');
    txt.setAttribute('x', '54');
    txt.setAttribute('y', String(y + 4));
    txt.setAttribute('fill', '#7ef9c6');
    txt.setAttribute('font-size', '10');
    txt.setAttribute('font-family', 'monospace');
    txt.textContent = String(Math.abs(deg));

    svgGroup.append(line, lineR, txt);
  }
}

function buildCompassTape(container) {
  let text = '';
  for (let d = -60; d <= 420; d += 15) {
    const norm = ((d % 360) + 360) % 360;
    const label = norm === 0 ? 'N' : norm === 90 ? 'E' : norm === 180 ? 'S' : norm === 270 ? 'W' : String(norm).padStart(3, '0');
    text += `<span style="display:inline-block;width:36px;text-align:center">${label}</span>`;
  }
  container.innerHTML = text;
}

export function createHud(callbacks) {
  const hudRoot = document.getElementById('hud');
  const titleOverlay = document.getElementById('title-overlay');
  const debriefOverlay = document.getElementById('debrief-overlay');
  const pauseOverlay = document.getElementById('pause-overlay');

  const compassTape = document.getElementById('compass-tape');
  const compassBug = document.getElementById('compass-bug');
  const hudHdg = document.getElementById('hud-hdg');
  const hudMissionName = document.getElementById('hud-mission-name');
  const hudObjective = document.getElementById('hud-objective');
  const hudSpd = document.getElementById('hud-spd');
  const hudMach = document.getElementById('hud-mach');
  const hudG = document.getElementById('hud-g');
  const hudAlt = document.getElementById('hud-alt');
  const hudAgl = document.getElementById('hud-agl');
  const hudVsi = document.getElementById('hud-vsi');
  const ilsBars = document.getElementById('ils-bars');
  const ilsGsDot = document.getElementById('ils-gs-dot');
  const ilsLocDot = document.getElementById('ils-loc-dot');
  const pitchLadder = document.getElementById('pitch-ladder');
  const bankPointer = document.getElementById('bank-pointer');
  const targetDiamond = document.getElementById('target-diamond');
  const targetDistLabel = document.getElementById('target-dist-label');
  const warningBanner = document.getElementById('warning-banner');

  const barThr = document.getElementById('bar-thr');
  const barFuel = document.getElementById('bar-fuel');
  const barHull = document.getElementById('bar-hull');
  const hudThr = document.getElementById('hud-thr');
  const hudFuel = document.getElementById('hud-fuel');
  const hudHull = document.getElementById('hud-hull');
  const pillGear = document.getElementById('pill-gear');
  const pillFlaps = document.getElementById('pill-flaps');
  const pillAb = document.getElementById('pill-ab');
  const pillCam = document.getElementById('pill-cam');
  const hudScore = document.getElementById('hud-score');
  const radarCtx = document.getElementById('radar-canvas').getContext('2d');

  buildPitchLadder(pitchLadder);
  buildCompassTape(compassTape);

  let selectedMissionId = MISSIONS[0].id;
  const missionGrid = document.getElementById('mission-grid');
  const debriefMissions = document.getElementById('debrief-missions');

  function renderMissionButtons() {
    missionGrid.innerHTML = '';
    debriefMissions.innerHTML = '';
    for (const m of MISSIONS) {
      const card = document.createElement('button');
      card.className = `mission-card${m.id === selectedMissionId ? ' selected' : ''}`;
      card.innerHTML = `<div class="mission-card-top"><span>${m.name}</span><span>${m.badge}</span></div><div class="mission-card-desc">${m.description}</div>`;
      card.onclick = () => {
        selectedMissionId = m.id;
        renderMissionButtons();
        callbacks.onSelectMission?.(m.id);
      };
      missionGrid.appendChild(card);

      const mini = document.createElement('button');
      mini.className = `mini-mission${m.id === selectedMissionId ? ' selected' : ''}`;
      mini.textContent = m.name;
      mini.onclick = () => {
        selectedMissionId = m.id;
        renderMissionButtons();
        callbacks.onLaunch?.(m.id);
      };
      debriefMissions.appendChild(mini);
    }
  }
  renderMissionButtons();

  document.getElementById('btn-launch').onclick = () => callbacks.onLaunch?.(selectedMissionId);
  document.getElementById('btn-retry').onclick = () => callbacks.onLaunch?.(selectedMissionId);
  document.getElementById('btn-next').onclick = () => {
    const idx = MISSIONS.findIndex((m) => m.id === selectedMissionId);
    const next = MISSIONS[(idx + 1) % MISSIONS.length];
    selectedMissionId = next.id;
    renderMissionButtons();
    callbacks.onLaunch?.(selectedMissionId);
  };
  document.getElementById('btn-resume').onclick = () => callbacks.onResume?.();
  document.getElementById('btn-menu').onclick = () => callbacks.onShowMenu?.();

  function setScreen(mode, debriefInfo = null, mission = null) {
    titleOverlay.classList.toggle('hidden', mode !== 'title');
    debriefOverlay.classList.toggle('hidden', mode !== 'debrief');
    pauseOverlay.classList.toggle('hidden', mode !== 'pause');
    hudRoot.classList.toggle('hidden', mode === 'title' || mode === 'debrief');

    if (mission) {
      selectedMissionId = mission.id;
      renderMissionButtons();
    }

    if (mode === 'debrief' && debriefInfo) {
      document.getElementById('debrief-kicker').textContent = debriefInfo.outcome === 'LANDED' ? 'SORTIE COMPLETE' : 'FLIGHT TERMINATED';
      const titleEl = document.getElementById('debrief-title');
      titleEl.textContent = debriefInfo.title;
      titleEl.style.color = debriefInfo.outcome === 'LANDED' ? '#7ef9c6' : '#ff6b6b';
      document.getElementById('debrief-sub').textContent = debriefInfo.subtitle;
      document.getElementById('debrief-stats').innerHTML = `
        <div class="stat-box"><div class="stat-label">SINK RATE</div><div class="stat-value">${debriefInfo.sinkFpm} FPM</div></div>
        <div class="stat-box"><div class="stat-label">ALIGNMENT</div><div class="stat-value">${debriefInfo.alignmentPct}%</div></div>
        <div class="stat-box"><div class="stat-label">FUEL LEFT</div><div class="stat-value">${Math.round(debriefInfo.fuel)}%</div></div>
        <div class="stat-box"><div class="stat-label">GRADE · SCORE</div><div class="stat-value">${debriefInfo.grade} · ${debriefInfo.score}</div></div>
      `;
    }
  }

  function updateRadar(state, targets) {
    const size = 144;
    const half = size / 2;
    const scale = 0.025;
    radarCtx.clearRect(0, 0, size, size);

    radarCtx.strokeStyle = 'rgba(126, 249, 198, 0.18)';
    radarCtx.lineWidth = 1;
    for (const r of [26, 50, 68]) {
      radarCtx.beginPath();
      radarCtx.arc(half, half, r, 0, Math.PI * 2);
      radarCtx.stroke();
    }

    const cos = Math.cos(state.heading);
    const sin = Math.sin(state.heading);
    const toRadar = (wx, wz) => {
      const dx = wx - state.position.x;
      const dz = wz - state.position.z;
      const rx = (dx * cos - dz * sin) * scale;
      const rz = (dx * sin + dz * cos) * scale;
      return [half + rx, half + rz];
    };

    // Runway marker
    const [rwx, rwy] = toRadar(targets.runway.x, targets.runway.z);
    radarCtx.fillStyle = '#5ce1e6';
    radarCtx.fillRect(rwx - 4, rwy - 4, 8, 8);

    // Gates
    for (const g of targets.gates) {
      if (g.cleared) continue;
      const [gx, gy] = toRadar(g.x, g.z);
      radarCtx.fillStyle = g.active ? '#ffd166' : 'rgba(126, 249, 198, 0.55)';
      radarCtx.beginPath();
      radarCtx.arc(gx, gy, g.active ? 4.2 : 2.5, 0, Math.PI * 2);
      radarCtx.fill();
    }

    if (targets.dropZone) {
      const [dx, dy] = toRadar(targets.dropZone.x, targets.dropZone.z);
      radarCtx.strokeStyle = '#ff6b6b';
      radarCtx.lineWidth = 2;
      radarCtx.beginPath();
      radarCtx.arc(dx, dy, 5, 0, Math.PI * 2);
      radarCtx.stroke();
    }

    // Player chevron
    radarCtx.fillStyle = '#ffffff';
    radarCtx.beginPath();
    radarCtx.moveTo(half, half - 6);
    radarCtx.lineTo(half - 4, half + 4);
    radarCtx.lineTo(half + 4, half + 4);
    radarCtx.closePath();
    radarCtx.fill();
  }

  const projVec = new THREE.Vector3();
  const spdTicksEl = document.getElementById('spd-ticks');
  const altTicksEl = document.getElementById('alt-ticks');

  function renderVerticalTape(container, centerVal, step, pxPerUnit, padDigits) {
    const base = Math.floor(centerVal / step) * step;
    let html = '';
    for (let offset = -3; offset <= 3; offset += 1) {
      const val = base + offset * step;
      if (val < 0) continue;
      const dy = (centerVal - val) * pxPerUnit;
      const top = 76 + dy;
      if (top < -12 || top > 164) continue;
      html += `<div style="position:absolute;left:0;right:0;top:${top.toFixed(0)}px;transform:translateY(-50%);display:flex;justify-content:space-between;padding:0 4px;opacity:0.78"><span>—</span><span>${String(val).padStart(padDigits, '0')}</span></div>`;
    }
    container.innerHTML = html;
  }

  function update(state, telemetry, mission, waypoint, radarTargets, camera, cockpitMode) {
    hudRoot.classList.toggle('cockpit-active', Boolean(cockpitMode));
    hudMissionName.textContent = mission.name.toUpperCase();
    const distM = Math.round(Math.hypot(waypoint.x - state.position.x, waypoint.z - state.position.z));
    hudObjective.textContent = `${waypoint.label} · ${distM.toLocaleString()} m`;

    const hdgInt = Math.round(telemetry.headingDeg) % 360;
    hudHdg.textContent = String(hdgInt).padStart(3, '0');
    const tapePx = -((telemetry.headingDeg + 60) / 15) * 36 - 18;
    compassTape.style.transform = `translateX(${tapePx}px)`;

    const bearingRad = Math.atan2(waypoint.x - state.position.x, -(waypoint.z - state.position.z));
    const bearingDeg = ((bearingRad * 180) / Math.PI + 360) % 360;
    const relBearing = ((bearingDeg - telemetry.headingDeg + 540) % 360) - 180;
    const bugOffset = Math.max(-135, Math.min(135, (relBearing / 15) * 36));
    compassBug.style.left = `calc(50% + ${bugOffset.toFixed(1)}px)`;

    hudSpd.textContent = String(Math.round(telemetry.knots)).padStart(3, '0');
    hudMach.textContent = (telemetry.knots / 661).toFixed(2);
    const gLoad = 1 + Math.abs(state.roll) * 0.65 + Math.max(-0.4, state.pitchInput * 0.9);
    hudG.textContent = gLoad.toFixed(1);
    hudAlt.textContent = String(Math.round(telemetry.altFeet)).padStart(4, '0');
    hudAgl.textContent = String(Math.round(telemetry.aglFeet));
    hudVsi.textContent = `${telemetry.vsiFpm >= 0 ? '+' : ''}${Math.round(telemetry.vsiFpm)}`;
    renderVerticalTape(spdTicksEl, telemetry.knots, 20, 1.35, 3);
    renderVerticalTape(altTicksEl, telemetry.altFeet, 100, 0.27, 4);

    if (waypoint.kind === 'RUNWAY') {
      ilsBars.classList.remove('hidden');
      const idealAlt = waypoint.y + distM * Math.tan((3.5 * Math.PI) / 180);
      const gsErr = Math.max(-52, Math.min(52, (state.position.y - idealAlt) * 1.4));
      const locErr = Math.max(-52, Math.min(52, relBearing * 2.2));
      ilsGsDot.setAttribute('cy', String(250 + gsErr));
      ilsLocDot.setAttribute('cx', String(400 + locErr));
    } else {
      ilsBars.classList.add('hidden');
    }

    const pitchDeg = (state.pitch * 180) / Math.PI;
    const rollDeg = (state.roll * 180) / Math.PI;
    pitchLadder.setAttribute('transform', `translate(400, 250) rotate(${rollDeg.toFixed(1)}) translate(0, ${(pitchDeg * 3.2).toFixed(1)})`);
    bankPointer.setAttribute('transform', `rotate(${-rollDeg.toFixed(1)})`);

    // Project active target waypoint onto SVG 800x500 reticle space
    projVec.set(waypoint.x, waypoint.y, waypoint.z).project(camera);
    if (projVec.z < 1) {
      const sx = Math.max(80, Math.min(720, (projVec.x * 0.5 + 0.5) * 800));
      const sy = Math.max(60, Math.min(440, (-projVec.y * 0.5 + 0.5) * 500));
      targetDiamond.classList.remove('hidden');
      targetDiamond.setAttribute('transform', `translate(${sx.toFixed(1)}, ${sy.toFixed(1)})`);
      targetDistLabel.textContent = distM >= 1000 ? `${(distM / 1000).toFixed(1)}km` : `${distM}m`;
    } else {
      targetDiamond.classList.add('hidden');
    }

    const thrPct = Math.round(state.throttle * 100);
    const fuelPct = Math.round(state.fuel);
    const hullPct = Math.round(state.hull);
    barThr.style.width = `${thrPct}%`;
    barFuel.style.width = `${fuelPct}%`;
    barHull.style.width = `${hullPct}%`;
    hudThr.textContent = `${thrPct}%`;
    hudFuel.textContent = `${fuelPct}%`;
    hudHull.textContent = `${hullPct}%`;

    pillGear.textContent = state.gearDown ? 'GEAR DN' : 'GEAR UP';
    pillGear.className = `sys-pill${state.gearDown ? ' active' : ''}`;
    const flapDeg = Math.round(state.flapsTarget * 20);
    pillFlaps.textContent = `FLAPS ${flapDeg}°`;
    pillFlaps.className = `sys-pill${flapDeg > 0 ? ' active' : ''}`;
    pillAb.textContent = state.afterburner ? 'AB LIT' : 'AB OFF';
    pillAb.className = `sys-pill${state.afterburner ? ' warn' : ''}`;
    pillCam.textContent = cockpitMode ? 'COCKPIT' : 'CHASE';

    hudScore.textContent = String(state.score).padStart(4, '0');

    if (state.stallWarning) {
      warningBanner.textContent = 'STALL WARNING · ADD THROTTLE';
      warningBanner.classList.remove('hidden');
    } else if (state.terrainWarning) {
      warningBanner.textContent = 'PULL UP · LOW TERRAIN';
      warningBanner.classList.remove('hidden');
    } else if (state.fuel <= 18 && state.fuel > 0) {
      warningBanner.textContent = 'BINGO FUEL · RETURN TO STRIP';
      warningBanner.classList.remove('hidden');
    } else {
      warningBanner.classList.add('hidden');
    }

    updateRadar(state, radarTargets);
  }

  return { setScreen, update };
}
