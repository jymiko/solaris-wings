import * as THREE from '../vendor/three.module.min.js';
import { RUNWAYS } from './config.js';
import { createFlightState, stepFlightPhysics } from './flightPhysics.js';

export function stageShot(shotName, ctx) {
  const { missions, missionMgr, atmosphere, effects } = ctx;
  const rwy = RUNWAYS[0];
  const carrier = RUNWAYS[2];
  const noop = {
    pitch: 0,
    roll: 0,
    yaw: 0,
    throttleUp: false,
    throttleDown: false,
    wheelThrottleDelta: 0,
    afterburner: false,
    airbrake: false,
    dropPressed: false,
  };

  if (shotName === 'cockpit') {
    const mission = missionMgr.loadMission('caldera-canyon');
    atmosphere.setPreset('caldera');
    const state = createFlightState({
      x: -236,
      y: 164,
      z: -32,
      heading: 0.14,
      pitch: -0.05,
      roll: -0.10,
      speed: 94,
      throttle: 0.84,
      fuel: 58,
      hull: 100,
      egt: 695,
    });
    state.totalGates = mission.gates.length;
    state.gatesCleared = 0;
    state.score = 350;
    for (let i = 0; i < 14; i += 1) {
      stepFlightPhysics(state, noop, 1 / 60);
      missionMgr.update(state, noop, i / 60);
    }
    return {
      mission,
      state,
      camMode: 'cockpit',
      screen: 'play',
      time: 1.4,
      customCam: null,
      callout: 'THERMAL UPDRAFT AHEAD · GATE 1/6',
      ribbon: null,
    };
  }

  if (shotName === 'approach') {
    const mission = missionMgr.loadMission('archipelago-run');
    atmosphere.setPreset('squall');
    missionMgr.markAllGatesCleared();
    const distFromCenter = 435;
    const ax = rwy.x - distFromCenter * Math.sin(rwy.headingRad);
    const az = rwy.z + distFromCenter * Math.cos(rwy.headingRad);
    const state = createFlightState({
      x: ax,
      y: rwy.elevation + 31,
      z: az,
      heading: -rwy.headingRad,
      pitch: -0.052,
      roll: 0.03,
      speed: 52,
      throttle: 0.48,
      gearDown: true,
      flaps: 1.0,
      airbrake: true,
      fuel: 31,
      hull: 100,
      egt: 540,
    });
    state.totalGates = mission.gates.length;
    state.gatesCleared = mission.gates.length;
    state.score = 1850;
    for (let i = 0; i < 12; i += 1) {
      stepFlightPhysics(state, { ...noop, airbrake: true }, 1 / 60);
    }
    return {
      mission,
      state,
      camMode: 'chase',
      screen: 'play',
      time: 2.1,
      customCam: new THREE.Vector3(1.8, 3.9, 14.2),
      callout: 'ILS GLIDESLOPE LOCKED · PAPI 2W/2R',
      ribbon: null,
    };
  }

  if (shotName === 'carrier' || shotName === 'debrief') {
    const mission = missionMgr.loadMission('storm-approach');
    atmosphere.setPreset('sunset');
    missionMgr.markAllGatesCleared();
    const lz = 44;
    const ax = carrier.x - lz * Math.sin(carrier.headingRad);
    const az = carrier.z + lz * Math.cos(carrier.headingRad);
    const state = createFlightState({
      x: ax,
      y: carrier.elevation + 1.54,
      z: az,
      heading: -carrier.headingRad,
      pitch: 0.04,
      roll: -0.02,
      speed: 36,
      throttle: 0.25,
      gearDown: true,
      flaps: 1.0,
      airbrake: true,
      tailhook: true,
      fuel: 24,
      hull: 98,
      egt: 590,
    });
    state.onGround = true;
    state.agl = 1.5;
    state.vsiMps = -0.75;
    state.arrestedWire = 3;
    state.totalGates = mission.gates.length;
    state.gatesCleared = mission.gates.length;
    state.score = 3420;
    for (let s = 0; s < 3; s += 1) {
      effects.spawnTireSmoke(state.position.clone().add(new THREE.Vector3(0, 0, 2.2 + s * 1.2)), true);
    }
    effects.update(0.04, state, ctx.aircraft, false);
    return {
      mission,
      state,
      camMode: 'chase',
      screen: 'play',
      time: 3.6,
      customCam: new THREE.Vector3(-8.5, 5.4, 15.6),
      callout: null,
      ribbon: {
        headline: 'WIRE #3 ARRESTED TRAP · GRADE S',
        metrics: 'CVN-07 HELION · SINK -148 FPM · ALIGN 99% · SCORE 3420',
      },
    };
  }

  const mission = missionMgr.loadMission(missions[0].id);
  atmosphere.setPreset('golden');
  const state = createFlightState({
    x: -232,
    y: 212,
    z: 1410,
    heading: -0.34,
    pitch: -0.03,
    roll: -0.26,
    speed: 102,
    throttle: 0.94,
    afterburner: true,
    fuel: 86,
    hull: 100,
    egt: 825,
  });
  state.totalGates = mission.gates.length;
  state.gatesCleared = 0;
  state.score = 650;

  const simInput = {
    pitch: 0.04,
    roll: -0.05,
    yaw: 0,
    throttleUp: false,
    throttleDown: false,
    wheelThrottleDelta: 0,
    afterburner: true,
    airbrake: false,
    dropPressed: false,
  };
  for (let i = 0; i < 58; i += 1) {
    stepFlightPhysics(state, simInput, 1 / 60);
    ctx.aircraft.updateVisuals(
      state,
      { knots: state.speed * 1.94, altFeet: state.position.y * 3.28, aglFeet: state.agl * 3.28, vsiFpm: 240, headingDeg: 22 },
      false,
      i / 60,
      missionMgr.getActiveWaypoint(),
      missionMgr.getRadarTargets(),
      false
    );
    effects.update(1 / 60, state, ctx.aircraft, false);
  }
  return {
    mission,
    state,
    camMode: 'chase',
    screen: 'play',
    time: 1.6,
    customCam: new THREE.Vector3(3.8, 3.6, 13.8),
    callout: null,
    ribbon: null,
  };
}
