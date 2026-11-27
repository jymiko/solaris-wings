import * as THREE from '../vendor/three.module.min.js';
import { MISSIONS } from './missions.js';

function buildPitchLadder(svgGroup) {
  const ns = 'http://www.w3.org/2000/svg';
  const horizon = document.createElementNS(ns, 'line');
  horizon.setAttribute('x1', '-112');
  horizon.setAttribute('x2', '112');
  horizon.setAttribute('y1', '0');
  horizon.setAttribute('y2', '0');
  horizon.setAttribute('stroke', '#7ef9c6');
  horizon.setAttribute('stroke-width', '2');
  horizon.setAttribute('opacity', '0.86');
  svgGroup.appendChild(horizon);

  for (const deg of [-30, -20, -10, 10, 20, 30]) {
    const y = -deg * 3.2;
    const line = document.createElementNS(ns, 'line');
    line.setAttribute('x1', '-48');
    line.setAttribute('x2', '-18');
    line.setAttribute('y1', String(y));
    line.setAttribute('y2', String(y));
    line.setAttribute('stroke', '#7ef9c6');
    line.setAttribute('stroke-width', '1.5');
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

// Pre-allocated DOM node pool eliminates per-frame innerHTML layout thrash
function createTapePool(container, count = 9) {
  const rows = [];
  container.innerHTML = '';
  for (let i = 0; i < count; i += 1) {
    const row = document.createElement('div');
    row.className = 'tape-tick-row';
    const dash = document.createElement('span');
    dash.textContent = '—';
    const num = document.createElement('span');
    row.append(dash, num);
    container.appendChild(row);
    rows.push({ row, num, lastVal: -999999 });
  }
  return rows;
}

function updateTapePool(pool, centerVal, step, pxPerUnit, padDigits) {
  const base = Math.floor(centerVal / step) * step;
  const half = Math.floor(pool.length / 2);
  for (let i = 0; i < pool.length; i += 1) {
    const offset = i - half;
    const val = base + offset * step;
    const item = pool[i];
    if (val < 0) {
      item.row.style.display = 'none';
      continue;
    }
    const top = 76 + (centerVal - val) * pxPerUnit;
    if (top < -14 || top > 166) {
      item.row.style.display = 'none';
      continue;
    }
    item.row.style.display = 'flex';
    item.row.style.transform = `translate3d(0, ${(top - 7).toFixed(1)}px, 0)`;
    if (item.lastVal !== val) {
      item.lastVal = val;
      item.num.textContent = String(val).padStart(padDigits, '0');
    }
  }
}

export function createHud(callbacks) {
  const hudRoot = document.getElementById('hud');
  const titleOverlay = document.getElementById('title-overlay');
  const debriefOverlay = document.getElementById('debrief-overlay');
  const pauseOverlay = document.getElementById('pause-overlay');
  const helpDrawer = document.getElementById('help-drawer');

  const compassTape = document.getElementById('compass-tape');
  const compassBug = document.getElementById('compass-bug');
  const hudHdg = document.getElementById('hud-hdg');
  const hudWind = document.getElementById('hud-wind');
  const hudMissionName = document.getElementById('hud-mission-name');
  const hudObjective = document.getElementById('hud-objective');
  const hudFps = document.getElementById('hud-fps');
  const hudCamLabel = document.getElementById('hud-cam-label');

  const hudSpd = document.getElementById('hud-spd');
  const hudMach = document.getElementById('hud-mach');
  const hudG = document.getElementById('hud-g');
  const hudAoa = document.getElementById('hud-aoa');
  const hudAlt = document.getElementById('hud-alt');
  const hudAgl = document.getElementById('hud-agl');
  const hudVsi = document.getElementById('hud-vsi');
  const ilsBars = document.getElementById('ils-bars');
  const ilsGsDot = document.getElementById('ils-gs-dot');
  const ilsLocDot = document.getElementById('ils-loc-dot');
  const yokeGuide = document.getElementById('yoke-guide');
  const yokeDot = document.getElementById('yoke-dot');
  const pitchLadder = document.getElementById('pitch-ladder');
  const bankPointer = document.getElementById('bank-pointer');
  const targetDiamond = document.getElementById('target-diamond');
  const targetDistLabel = document.getElementById('target-dist-label');
  const warningBanner = document.getElementById('warning-banner');
  const calloutBanner = document.getElementById('callout-banner');
  const touchdownRibbon = document.getElementById('touchdown-ribbon');
  const tdHeadline = document.getElementById('td-headline');
  const tdMetrics = document.getElementById('td-metrics');

  const barThr = document.getElementById('bar-thr');
  const barFuel = document.getElementById('bar-fuel');
  const barEgt = document.getElementById('bar-egt');
  const barHull = document.getElementById('bar-hull');
  const hudThr = document.getElementById('hud-thr');
  const hudFuel = document.getElementById('hud-fuel');
  const hudEgt = document.getElementById('hud-egt');
  const hudHull = document.getElementById('hud-hull');
  const pillGear = document.getElementById('pill-gear');
  const pillFlaps = document.getElementById('pill-flaps');
  const pillBrk = document.getElementById('pill-brk');
  const pillHook = document.getElementById('pill-hook');
  const pillAb = document.getElementById('pill-ab');
  const hudScore = document.getElementById('hud-score');
  const radarCtx = document.getElementById('radar-canvas').getContext('2d');

  buildPitchLadder(pitchLadder);
  buildCompassTape(compassTape);
  const spdPool = createTapePool(document.getElementById('spd-ticks'), 9);
  const altPool = createTapePool(document.getElementById('alt-ticks'), 9);

  let selectedMissionId = MISSIONS[0].id;
  let calloutTimer = 0;
  const missionGrid = document.getElementById('mission-grid');
  const debriefMissions = document.getElementById('debrief-missions');

  function renderMissionButtons() {
    missionGrid.innerHTML = '';
    debriefMissions.innerHTML = '';
    for (const m of MISSIONS) {
      const card = document.createElement('button');
      card.className = `mission-card${m.id === selectedMissionId ? ' selected' : ''}`;
      card.innerHTML = `<div class="mission-card-top"><span>${m.name}</span><span class="mission-card-badge">${m.badge}</span></div><div class="mission-card-desc">${m.description}</div>`;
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

  function showCallout(text, duration = 2.4) {
    calloutBanner.textContent = text;
    calloutBanner.classList.remove('hidden');
    calloutTimer = duration;
  }

  function toggleHelp() {
    helpDrawer.classList.toggle('hidden');
  }

  function showTouchdownRibbon(headline, metrics) {
    if (!headline) {
      touchdownRibbon.classList.add('hidden');
      return;
    }
    tdHeadline.textContent = headline;
    tdMetrics.textContent = metrics;
    touchdownRibbon.classList.remove('hidden');
  }

  function setScreen(mode, debriefInfo = null, mission = null) {
    titleOverlay.classList.toggle('hidden', mode !== 'title');
    debriefOverlay.classList.toggle('hidden', mode !== 'debrief');
    pauseOverlay.classList.toggle('hidden', mode !== 'pause');
    hudRoot.classList.toggle('hidden', mode === 'title' || mode === 'debrief');
    if (mode !== 'play') showTouchdownRibbon(null);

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

    radarCtx.strokeStyle = 'rgba(126, 249, 198, 0.20)';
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
      return [half + (dx * cos - dz * sin) * scale, half + (dx * sin + dz * cos) * scale];
    };

    const [rwx, rwy] = toRadar(targets.runway.x, targets.runway.z);
    radarCtx.fillStyle = '#5ce1e6';
    radarCtx.fillRect(rwx - 4, rwy - 4, 8, 8);

    for (const g of targets.gates) {
      if (g.cleared) continue;
      const [gx, gy] = toRadar(g.x, g.z);
      radarCtx.fillStyle = g.active ? '#ffd166' : 'rgba(126, 249, 198, 0.58)';
      radarCtx.beginPath();
      radarCtx.arc(gx, gy, g.active ? 4.4 : 2.5, 0, Math.PI * 2);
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

    radarCtx.fillStyle = '#ffffff';
    radarCtx.beginPath();
    radarCtx.moveTo(half, half - 6);
    radarCtx.lineTo(half - 4, half + 4);
    radarCtx.lineTo(half + 4, half + 4);
    radarCtx.closePath();
    radarCtx.fill();
  }

  const projVec = new THREE.Vector3();

  function update(state, telemetry, mission, waypoint, radarTargets, camera, camMode, fps = 60, dt = 0.016, sampledInput = null) {
    const cockpitMode = camMode === 'cockpit';
    hudRoot.classList.toggle('cockpit-active', cockpitMode);
    hudMissionName.textContent = mission.name.toUpperCase();
    const distM = Math.round(Math.hypot(waypoint.x - state.position.x, waypoint.z - state.position.z));
    hudObjective.textContent = `${waypoint.label} · ${distM.toLocaleString()} m`;

    hudFps.textContent = `${Math.round(fps)} FPS`;
    hudCamLabel.textContent = camMode === 'cockpit' ? '3D COCKPIT' : camMode === 'wingman' ? 'WINGMAN CAM' : 'CHASE CAM';

    const hdgInt = Math.round(telemetry.headingDeg) % 360;
    hudHdg.textContent = String(hdgInt).padStart(3, '0');
    hudWind.textContent = `WND ${String(telemetry.windDirDeg ?? 210).padStart(3, '0')}°/${String(telemetry.windSpdKt ?? 7).padStart(2, '0')}KT`;

    const tapePx = -((telemetry.headingDeg + 60) / 15) * 36 - 18;
    compassTape.style.transform = `translate3d(${tapePx.toFixed(1)}px, 0, 0)`;

    const bearingRad = Math.atan2(waypoint.x - state.position.x, -(waypoint.z - state.position.z));
    const bearingDeg = ((bearingRad * 180) / Math.PI + 360) % 360;
    const relBearing = ((bearingDeg - telemetry.headingDeg + 540) % 360) - 180;
    const bugOffset = Math.max(-145, Math.min(145, (relBearing / 15) * 36));
    compassBug.style.left = `calc(50% + ${bugOffset.toFixed(1)}px)`;

    hudSpd.textContent = String(Math.round(telemetry.knots)).padStart(3, '0');
    hudMach.textContent = (telemetry.knots / 661).toFixed(2);
    hudG.textContent = (state.gLoad ?? 1.0).toFixed(1);
    hudAoa.textContent = (state.aoaDeg ?? 2.4).toFixed(1);
    hudAlt.textContent = String(Math.round(telemetry.altFeet)).padStart(4, '0');
    hudAgl.textContent = String(Math.round(telemetry.aglFeet));
    hudVsi.textContent = `${telemetry.vsiFpm >= 0 ? '+' : ''}${Math.round(telemetry.vsiFpm)}`;

    updateTapePool(spdPool, telemetry.knots, 20, 1.35, 3);
    updateTapePool(altPool, telemetry.altFeet, 100, 0.27, 4);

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

    if (sampledInput?.mouseYoke) {
      yokeGuide.classList.remove('hidden');
      yokeDot.setAttribute('cx', (sampledInput.mouseX * 52).toFixed(1));
      yokeDot.setAttribute('cy', (-sampledInput.mouseY * 52).toFixed(1));
    } else {
      yokeGuide.classList.add('hidden');
    }

    const pitchDeg = (state.pitch * 180) / Math.PI;
    const rollDeg = (state.roll * 180) / Math.PI;
    pitchLadder.setAttribute('transform', `translate(400, 250) rotate(${rollDeg.toFixed(1)}) translate(0, ${(pitchDeg * 3.2).toFixed(1)})`);
    bankPointer.setAttribute('transform', `rotate(${-rollDeg.toFixed(1)})`);

    projVec.set(waypoint.x, waypoint.y, waypoint.z).project(camera);
    if (projVec.z < 1) {
      const sx = Math.max(84, Math.min(716, (projVec.x * 0.5 + 0.5) * 800));
      const sy = Math.max(62, Math.min(438, (-projVec.y * 0.5 + 0.5) * 500));
      targetDiamond.classList.remove('hidden');
      targetDiamond.setAttribute('transform', `translate(${sx.toFixed(1)}, ${sy.toFixed(1)})`);
      targetDistLabel.textContent = distM >= 1000 ? `${(distM / 1000).toFixed(1)}km` : `${distM}m`;
    } else {
      targetDiamond.classList.add('hidden');
    }

    const thrPct = Math.round(state.throttle * 100);
    const fuelPct = Math.round(state.fuel);
    const hullPct = Math.round(state.hull);
    const egtVal = Math.round(state.egt ?? 560);
    const egtPct = Math.round(Math.max(5, Math.min(100, ((egtVal - 380) / (960 - 380)) * 100)));

    barThr.style.width = `${thrPct}%`;
    barFuel.style.width = `${fuelPct}%`;
    barEgt.style.width = `${egtPct}%`;
    barHull.style.width = `${hullPct}%`;
    hudThr.textContent = `${thrPct}%`;
    hudFuel.textContent = `${fuelPct}%`;
    hudEgt.textContent = `${egtVal}°`;
    hudHull.textContent = `${hullPct}%`;

    pillGear.textContent = state.gearDown ? 'GEAR DN' : 'GEAR UP';
    pillGear.className = `sys-pill${state.gearDown ? ' active' : ''}`;
    const flapDeg = Math.round(state.flapsTarget * 20);
    pillFlaps.textContent = `FLAP ${flapDeg}°`;
    pillFlaps.className = `sys-pill${flapDeg > 0 ? ' active' : ''}`;
    pillBrk.textContent = state.airbrake ? 'BRK OUT' : 'BRK IN';
    pillBrk.className = `sys-pill${state.airbrake ? ' warn' : ''}`;
    pillHook.textContent = state.tailhook ? 'HOOK DN' : 'HOOK UP';
    pillHook.className = `sys-pill${state.tailhook ? ' active' : ''}`;
    pillAb.textContent = state.afterburner ? 'AB LIT' : 'AB OFF';
    pillAb.className = `sys-pill${state.afterburner ? ' warn' : ''}`;

    hudScore.textContent = String(state.score).padStart(4, '0');

    if (calloutTimer > 0) {
      calloutTimer -= dt;
      if (calloutTimer <= 0) calloutBanner.classList.add('hidden');
    }

    if (state.bolterNotice > 0) {
      warningBanner.textContent = 'BOLTER! GO AROUND · DEPLOY TAILHOOK [T]';
      warningBanner.classList.remove('hidden');
    } else if (state.egtOverheat) {
      warningBanner.textContent = 'EGT OVERHEAT · REDUCE AFTERBURNER';
      warningBanner.classList.remove('hidden');
    } else if (state.stallWarning) {
      warningBanner.textContent = 'STALL WARNING · LOWER NOSE & ADD POWER';
      warningBanner.classList.remove('hidden');
    } else if (state.terrainWarning) {
      warningBanner.textContent = 'PULL UP · TERRAIN / GEAR UP';
      warningBanner.classList.remove('hidden');
    } else if (state.inThermal) {
      warningBanner.textContent = 'THERMAL UPDRAFT · +CLIMB FREE LIFT';
      warningBanner.style.background = 'rgba(18, 132, 108, 0.88)';
      warningBanner.classList.remove('hidden');
    } else if (state.fuel <= 18 && state.fuel > 0) {
      warningBanner.textContent = 'BINGO FUEL · DIVERT TO STRIP';
      warningBanner.style.background = 'rgba(235, 58, 58, 0.88)';
      warningBanner.classList.remove('hidden');
    } else {
      warningBanner.style.background = 'rgba(235, 58, 58, 0.88)';
      warningBanner.classList.add('hidden');
    }

    updateRadar(state, radarTargets);
  }

  return { setScreen, showCallout, toggleHelp, showTouchdownRibbon, update };
}
