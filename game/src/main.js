import * as THREE from '../vendor/three.module.min.js';
import { SKY_PRESETS } from './config.js';
import { createTerrain } from './terrain.js';
import { createAtmosphere } from './atmosphere.js';
import { createAircraft } from './aircraft.js';
import { createFlightState, getTelemetry, stepFlightPhysics } from './flightPhysics.js';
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
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(64, window.innerWidth / window.innerHeight, 0.25, 9500);

const terrain = createTerrain(seed);
scene.add(terrain.group);

const atmosphere = createAtmosphere(scene, 'golden', seed);
const aircraft = createAircraft();
scene.add(aircraft.root);

const missionMgr = createMissionManager(scene);
const effects = createEffects(scene);
const audio = createAudioEngine(!shotName);

let screenMode = 'title';
let activeMission = MISSIONS[0];
let state = createFlightState(activeMission.spawn);
let cockpitMode = false;
let simTime = 0;

const camPos = new THREE.Vector3();
const camTarget = new THREE.Vector3();
const camUp = new THREE.Vector3(0, 1, 0);

function applyCamera(instant = false, customOffset = null) {
  const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(state.quaternion);
  const up = new THREE.Vector3(0, 1, 0).applyQuaternion(state.quaternion);

  if (cockpitMode) {
    const eyeOffset = new THREE.Vector3(0, 0.75, -1.50).applyQuaternion(state.quaternion);
    const lookPoint = state.position.clone().addScaledVector(forward, 120).addScaledVector(up, -9.2);
    camera.position.copy(state.position).add(eyeOffset);
    camera.up.copy(up);
    camera.lookAt(lookPoint);
    camera.fov = 76;
    camera.updateProjectionMatrix();
    return;
  }

  const desiredOffset = customOffset ?? new THREE.Vector3(0, 3.6, 13.8);
  const worldOffset = desiredOffset.clone().applyQuaternion(state.quaternion);
  const desiredPos = state.position.clone().add(worldOffset);
  const lookAheadDist = customOffset && shotName === 'debrief' ? -2 : 18;
  const lookY = customOffset && shotName === 'debrief' ? -2.0 : 1.1;
  const lookAt = state.position.clone().addScaledVector(forward, lookAheadDist).addScaledVector(up, lookY);

  if (instant) {
    camPos.copy(desiredPos);
    camTarget.copy(lookAt);
    camUp.lerp(up, 0.25).normalize();
  } else {
    camPos.lerp(desiredPos, 0.14);
    camTarget.lerp(lookAt, 0.2);
    camUp.set(0, 1, 0).lerp(up, 0.22).normalize();
  }

  camera.position.copy(camPos);
  camera.up.copy(camUp);
  camera.lookAt(camTarget);
  camera.fov = 62 + Math.min(12, Math.max(0, (state.speed - 60) * 0.16));
  camera.updateProjectionMatrix();
}

function startMission(missionId) {
  activeMission = missionMgr.loadMission(missionId);
  const preset = atmosphere.setPreset(activeMission.preset);
  state = createFlightState({
    ...activeMission.spawn,
    fuel: activeMission.startFuel,
  });
  state.totalGates = activeMission.gates.length;
  state.dropCompleted = !activeMission.needsDrop;
  state.wind.set(...(preset.wind ?? [2.5, 0, -1.5]));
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
    if (screenMode === 'play') state.gearDown = !state.gearDown;
  },
  onCycleFlaps: () => {
    if (screenMode === 'play') {
      state.flapsTarget = state.flapsTarget < 0.4 ? 0.5 : state.flapsTarget < 0.9 ? 1.0 : 0;
    }
  },
  onToggleCamera: () => {
    if (screenMode === 'play') cockpitMode = !cockpitMode;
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
  cockpitMode = staged.cockpitMode;
  screenMode = staged.screen;
  simTime = staged.time;

  const telemetry = getTelemetry(state);
  const waypoint = missionMgr.getActiveWaypoint();
  const radarTargets = missionMgr.getRadarTargets();
  const customCam =
    shotName === 'cover'
      ? new THREE.Vector3(4.2, 3.8, 14.5)
      : shotName === 'debrief'
        ? new THREE.Vector3(11.0, 5.2, -13.0)
        : null;

  applyCamera(true, customCam);
  aircraft.updateVisuals(state, telemetry, cockpitMode, simTime, waypoint, radarTargets);
  terrain.update(simTime, state.position);
  atmosphere.update(simTime, state.position);
  hud.setScreen(
    staged.screen,
    staged.screen === 'debrief' ? state.debrief : null,
    activeMission
  );
  hud.update(state, telemetry, activeMission, waypoint, radarTargets, camera, cockpitMode);
  renderer.render(scene, camera);
  window.__SHOT_READY = true;
} else {
  activeMission = missionMgr.loadMission(MISSIONS[0].id);
  hud.setScreen('title', null, activeMission);

  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    simTime += dt;

    if (screenMode === 'title') {
      const angle = simTime * 0.14;
      state.position.set(Math.cos(angle) * 650, 260, Math.sin(angle) * 650 + 180);
      state.quaternion.setFromEuler(new THREE.Euler(-0.08, -angle - Math.PI / 2, -0.18, 'YXZ'));
      const tel = getTelemetry(state);
      aircraft.updateVisuals(state, tel, false, simTime);
      camera.position.set(state.position.x + Math.cos(angle) * 24, state.position.y + 8, state.position.z + Math.sin(angle) * 24);
      camera.up.set(0, 1, 0);
      camera.lookAt(0, 90, 220);
      terrain.update(simTime, state.position);
      atmosphere.update(simTime, state.position);
      renderer.render(scene, camera);
    } else if (screenMode === 'play') {
      const sampled = input.sample();
      stepFlightPhysics(state, sampled, dt);
      const missionEvt = missionMgr.update(state, sampled, simTime);
      if (missionEvt?.type === 'gate' || missionEvt?.type === 'drop') {
        effects.spawnRingBurst(missionEvt.pos);
        audio.playGateChime();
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
      aircraft.updateVisuals(state, telemetry, cockpitMode, simTime, waypoint, radarTargets);
      effects.update(dt, state, aircraft, cockpitMode);
      terrain.update(simTime, state.position);
      atmosphere.update(simTime, state.position);
      audio.update(dt, state);
      hud.update(state, telemetry, activeMission, waypoint, radarTargets, camera, cockpitMode);
      renderer.render(scene, camera);
    } else {
      renderer.render(scene, camera);
    }

    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
