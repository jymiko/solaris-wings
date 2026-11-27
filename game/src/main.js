import * as THREE from '../vendor/three.module.min.js';
import { createTerrain, getTerrainHeight } from './terrain.js';
import { createLandmarks } from './landmarks.js';
import { createAtmosphere } from './atmosphere.js';
import { createAircraft } from './aircraft.js';
import { createFlightState, findDeckOrRunwayUnder, getTelemetry, stepFlightPhysics } from './flightPhysics.js';
import { createMissionManager, MISSIONS } from './missions.js';
import { createEffects } from './effects.js';
import { createHud } from './hud.js';
import { createInputHandler } from './input.js';
import { createAudioEngine } from './audio.js';
import { stageShot } from './shots.js';

const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
const seed = Number(params.get('seed') || 1) || 1;

const canvas = document.getElementById('viewport');
const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  powerPreference: 'high-performance',
  preserveDrawingBuffer: Boolean(shotName),
});
let currentDpr = Math.min(window.devicePixelRatio || 1, 2);
renderer.setPixelRatio(currentDpr);
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.14;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(64, window.innerWidth / window.innerHeight, 0.25, 9800);

const terrain = createTerrain(seed);
scene.add(terrain.group);

const landmarks = createLandmarks(seed);
scene.add(landmarks.group);

const atmosphere = createAtmosphere(scene, 'golden', seed);
const aircraft = createAircraft();
scene.add(aircraft.root);

const missionMgr = createMissionManager(scene);
const effects = createEffects(scene);
const audio = createAudioEngine(!shotName);

let screenMode = 'title';
let activeMission = MISSIONS[0];
let state = createFlightState(activeMission.spawn);
let camMode = 'chase';
let simTime = 0;
let smoothedFps = 60;
let crashHandled = false;

const camPos = new THREE.Vector3();
const camTarget = new THREE.Vector3();
const camUp = new THREE.Vector3(0, 1, 0);

function applyCamera(instant = false, customOffset = null) {
  const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(state.quaternion);
  const up = new THREE.Vector3(0, 1, 0).applyQuaternion(state.quaternion);

  if (camMode === 'cockpit') {
    const eyeOffset = new THREE.Vector3(0, 0.77, -1.46).applyQuaternion(state.quaternion);
    const lookPoint = state.position.clone().addScaledVector(forward, 120).addScaledVector(up, -11.5);
    camera.position.copy(state.position).add(eyeOffset);
    camera.up.copy(up);
    camera.lookAt(lookPoint);
    camera.fov = 78;
    camera.updateProjectionMatrix();
    return;
  }

  const baseOffset =
    customOffset ??
    (camMode === 'wingman'
      ? new THREE.Vector3(8.8, 2.8, 9.5)
      : new THREE.Vector3(0, 3.6, 13.6));
  const worldOffset = baseOffset.clone().applyQuaternion(state.quaternion);
  const desiredPos = state.position.clone().add(worldOffset);

  // Prevent chase camera from ever clipping beneath terrain or ocean surface
  const rwyBelow = findDeckOrRunwayUnder(desiredPos.x, desiredPos.z);
  const minFloor = (rwyBelow ? rwyBelow.rwy.elevation : Math.max(0, getTerrainHeight(desiredPos.x, desiredPos.z))) + 2.2;
  if (desiredPos.y < minFloor) desiredPos.y = minFloor;

  const lookAheadDist = customOffset && shotName === 'carrier' ? 8 : 18;
  const lookAt = state.position.clone().addScaledVector(forward, lookAheadDist).addScaledVector(up, 1.0);

  if (instant) {
    camPos.copy(desiredPos);
    camTarget.copy(lookAt);
    camUp.set(0, 1, 0).lerp(up, 0.22).normalize();
  } else {
    camPos.lerp(desiredPos, 0.15);
    camTarget.lerp(lookAt, 0.22);
    camUp.set(0, 1, 0).lerp(up, 0.20).normalize();
  }

  camera.position.copy(camPos);
  camera.up.copy(camUp);
  camera.lookAt(camTarget);
  camera.fov = 62 + Math.min(11, Math.max(0, (state.speed - 62) * 0.14));
  camera.updateProjectionMatrix();
}

function startMission(missionId) {
  activeMission = missionMgr.loadMission(missionId);
  const preset = atmosphere.setPreset(activeMission.preset);
  state = createFlightState({
    ...activeMission.spawn,
    fuel: activeMission.startFuel,
    hasCargo: activeMission.hasCargo,
    tailhook: activeMission.tailhookStart,
  });
  state.totalGates = activeMission.gates.length;
  state.dropCompleted = !activeMission.needsDrop;
  state.wind.set(...(preset.wind ?? [3.2, 0, -1.8]));
  crashHandled = false;
  screenMode = 'play';
  hud.setScreen('play', null, activeMission);
  applyCamera(true);
  audio.unlock();
}

const hud = createHud({
  onSelectMission: (id) => {
    activeMission = missionMgr.loadMission(id);
    atmosphere.setPreset(activeMission.preset);
  },
  onLaunch: (id) => startMission(id),
  onResume: () => {
    screenMode = 'play';
    hud.setScreen('play');
  },
  onShowMenu: () => {
    screenMode = 'title';
    hud.setScreen('title', null, activeMission);
  },
});

const input = createInputHandler(canvas, {
  onToggleGear: () => {
    if (screenMode === 'play') {
      state.gearDown = !state.gearDown;
      hud.showCallout(state.gearDown ? 'LANDING GEAR DOWN' : 'LANDING GEAR RETRACTED', 1.4);
    }
  },
  onCycleFlaps: () => {
    if (screenMode === 'play') {
      state.flapsTarget = state.flapsTarget < 0.4 ? 0.5 : state.flapsTarget < 0.9 ? 1.0 : 0;
      hud.showCallout(`FLAPS SET ${Math.round(state.flapsTarget * 20)}°`, 1.4);
    }
  },
  onToggleTailhook: () => {
    if (screenMode === 'play') {
      state.tailhook = !state.tailhook;
      hud.showCallout(state.tailhook ? 'CARRIER TAILHOOK DEPLOYED' : 'TAILHOOK STOWED', 1.6);
    }
  },
  onCycleCamera: () => {
    if (screenMode === 'play') {
      camMode = camMode === 'chase' ? 'cockpit' : camMode === 'cockpit' ? 'wingman' : 'chase';
    }
  },
  onSetCamera: (mode) => {
    if (screenMode === 'play') camMode = mode;
  },
  onToggleYoke: (active) => {
    if (screenMode === 'play') hud.showCallout(active ? 'MOUSE YOKE ACTIVE (RIGHT-CLICK CENTER)' : 'KEYBOARD STICK MODE', 1.8);
  },
  onToggleInvert: (inv) => {
    if (screenMode === 'play') hud.showCallout(inv ? 'PITCH AXIS INVERTED' : 'PITCH AXIS STANDARD', 1.5);
  },
  onToggleMute: () => {
    const muted = audio.toggleMute();
    if (screenMode === 'play') hud.showCallout(muted ? 'AUDIO MUTED' : 'AUDIO ACTIVE', 1.4);
  },
  onToggleHelp: () => {
    if (screenMode === 'play') hud.toggleHelp();
  },
  onRestart: () => {
    if (screenMode === 'play' || screenMode === 'debrief') startMission(activeMission.id);
  },
  onTogglePause: () => {
    if (screenMode === 'play') {
      screenMode = 'pause';
      hud.setScreen('pause');
    } else if (screenMode === 'pause') {
      screenMode = 'play';
      hud.setScreen('play');
    }
  },
});

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

if (shotName) {
  const staged = stageShot(shotName, {
    missions: MISSIONS,
    missionMgr,
    atmosphere,
    aircraft,
    effects,
  });
  activeMission = staged.mission;
  state = staged.state;
  camMode = staged.camMode;
  screenMode = staged.screen;
  simTime = staged.time;

  const telemetry = getTelemetry(state);
  const waypoint = missionMgr.getActiveWaypoint();
  const radarTargets = missionMgr.getRadarTargets();

  applyCamera(true, staged.customCam);
  aircraft.updateVisuals(state, telemetry, camMode === 'cockpit', simTime, waypoint, radarTargets, true);
  terrain.update(simTime, state.position);
  landmarks.update(simTime, state.position);
  atmosphere.update(simTime, state.position);
  hud.setScreen(staged.screen, null, activeMission);
  if (staged.callout) hud.showCallout(staged.callout, 10);
  if (staged.ribbon) hud.showTouchdownRibbon(staged.ribbon.headline, staged.ribbon.metrics);
  hud.update(state, telemetry, activeMission, waypoint, radarTargets, camera, camMode, 60, 0.016, null);
  renderer.render(scene, camera);
  window.__SHOT_READY = true;
} else {
  activeMission = missionMgr.loadMission(MISSIONS[0].id);
  hud.setScreen('title', null, activeMission);

  let last = performance.now();
  let lowFpsFrames = 0;

  function frame(now) {
    const rawDt = Math.max(0.001, (now - last) / 1000);
    const dt = Math.min(0.05, rawDt);
    last = now;
    simTime += dt;

    const instFps = Math.min(144, 1 / rawDt);
    smoothedFps = smoothedFps * 0.92 + instFps * 0.08;
    if (smoothedFps < 50 && currentDpr > 1.0) {
      lowFpsFrames += 1;
      if (lowFpsFrames > 45) {
        currentDpr = 1.0;
        renderer.setPixelRatio(currentDpr);
        lowFpsFrames = 0;
      }
    } else {
      lowFpsFrames = 0;
    }

    if (screenMode === 'title') {
      const angle = simTime * 0.14;
      state.position.set(Math.cos(angle) * 620 - 80, 235, Math.sin(angle) * 620 + 820);
      state.quaternion.setFromEuler(new THREE.Euler(-0.06, -angle - Math.PI / 2, -0.20, 'YXZ'));
      const tel = getTelemetry(state);
      aircraft.updateVisuals(state, tel, false, simTime);
      camera.position.set(state.position.x + Math.cos(angle) * 22, state.position.y + 7, state.position.z + Math.sin(angle) * 22);
      camera.up.set(0, 1, 0);
      camera.lookAt(-120, 95, 1080);
      terrain.update(simTime, state.position);
      landmarks.update(simTime, state.position);
      atmosphere.update(simTime, state.position);
      renderer.render(scene, camera);
    } else if (screenMode === 'play') {
      const sampled = input.sample();
      stepFlightPhysics(state, sampled, dt);
      const missionEvt = missionMgr.update(state, sampled, simTime);
      if (missionEvt) {
        if (missionEvt.type === 'drop') {
          effects.spawnSupplyDrop(missionEvt.pos);
          audio.playDropChime();
        } else {
          effects.spawnRingBurst(missionEvt.pos);
          audio.playGateChime();
        }
        if (missionEvt.callout) hud.showCallout(missionEvt.callout, 2.5);
      }

      if (state.status === 'crashed' && !crashHandled) {
        crashHandled = true;
        effects.spawnCrashBurst(state.position);
        audio.playCrashSound();
      }

      if (state.status !== 'flying' && state.debrief) {
        screenMode = 'debrief';
        hud.setScreen(
          'debrief',
          { ...state.debrief, fuel: state.fuel, score: state.score },
          activeMission
        );
      }

      const telemetry = getTelemetry(state);
      const waypoint = missionMgr.getActiveWaypoint();
      const radarTargets = missionMgr.getRadarTargets();
      applyCamera(false);
      aircraft.updateVisuals(state, telemetry, camMode === 'cockpit', simTime, waypoint, radarTargets, false);
      effects.update(dt, state, aircraft, camMode === 'cockpit');
      terrain.update(simTime, state.position);
      landmarks.update(simTime, state.position);
      atmosphere.update(simTime, state.position);
      audio.update(dt, state);
      hud.update(state, telemetry, activeMission, waypoint, radarTargets, camera, camMode, smoothedFps, dt, sampled);
      renderer.render(scene, camera);
    } else {
      effects.update(dt, state, aircraft, false);
      renderer.render(scene, camera);
    }

    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
