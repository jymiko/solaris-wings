import * as THREE from '../vendor/three.module.min.js';
import { RUNWAYS } from './config.js';
import { createFlightState, stepFlightPhysics } from './flightPhysics.js';

export function stageShot(shotName, ctx) {
  const { missions, missionMgr, atmosphere, effects } = ctx;
  const rwy = RUNWAYS[0];

  if (shotName === 'cockpit') {
    const mission = missionMgr.loadMission('caldera-canyon');
    atmosphere.setPreset(mission.preset);
    const state = createFlightState({
      x: -232,
      y: 168,
      z: -45,
      heading: 0.14,
      pitch: -0.06,
      roll: -0.08,
      speed: 90,
      throttle: 0.82,
      fuel: 66,
      hull: 100,
    });
    state.totalGates = mission.gates.length;
    state.gatesCleared = 0;
    state.score = 250;
    const noopInput = { pitch: 0, roll: 0, yaw: 0, throttleUp: false, throttleDown: false, afterburner: false, airbrake: false, dropPressed: false };
    for (let i = 0; i < 14; i += 1) {
      stepFlightPhysics(state, noopInput, 1 / 60);
      missionMgr.update(state, noopInput, i / 60);
    }
    return { mission, state, cockpitMode: true, screen: 'play', time: 1.2 };
  }

  if (shotName === 'approach') {
    const mission = missionMgr.loadMission('storm-approach');
    atmosphere.setPreset(mission.preset);
    missionMgr.markAllGatesCleared();
    // Approach Solaris Island Strip along its +Z -> -Z local axis on a 3.5° glideslope
    const distFromCenter = 480;
    const ax = rwy.x - distFromCenter * Math.sin(rwy.headingRad);
    const az = rwy.z + distFromCenter * Math.cos(rwy.headingRad);
    const state = createFlightState({
      x: ax,
      y: rwy.elevation + 32,
      z: az,
      heading: -rwy.headingRad,
      pitch: -0.055,
      roll: 0.02,
      speed: 46,
      throttle: 0.42,
      gearDown: true,
      flaps: 1.0,
      fuel: 28,
      hull: 100,
    });
    state.totalGates = mission.gates.length;
    state.gatesCleared = mission.gates.length;
    state.score = 1250;
    const noopInput = { pitch: 0, roll: 0, yaw: 0, throttleUp: false, throttleDown: false, afterburner: false, airbrake: false, dropPressed: false };
    for (let i = 0; i < 14; i += 1) {
      stepFlightPhysics(state, noopInput, 1 / 60);
    }
    return { mission, state, cockpitMode: false, screen: 'play', time: 2.0 };
  }

  if (shotName === 'debrief') {
    const mission = missionMgr.loadMission('archipelago-run');
    atmosphere.setPreset('sunset');
    missionMgr.markAllGatesCleared();
    const lz = 10;
    const ax = rwy.x - lz * Math.sin(rwy.headingRad);
    const az = rwy.z + lz * Math.cos(rwy.headingRad);
    const state = createFlightState({
      x: ax,
      y: rwy.elevation + 1.55,
      z: az,
      heading: -rwy.headingRad,
      pitch: 0.01,
      roll: 0,
      speed: 0,
      throttle: 0,
      gearDown: true,
      flaps: 1.0,
      fuel: 26,
      hull: 100,
    });
    state.status = 'landed';
    state.onGround = true;
    state.agl = 1.55;
    state.gatesCleared = mission.gates.length;
    state.totalGates = mission.gates.length;
    state.score = 2810;
    state.debrief = {
      outcome: 'LANDED',
      title: 'TOUCHDOWN: BUTTER',
      subtitle: 'Cleared 8/8 gates and stopped cleanly on Solaris Island Strip.',
      sinkFpm: -110,
      alignmentPct: 98,
      fuel: 26,
      score: 2810,
      grade: 'S',
    };
    return { mission, state, cockpitMode: false, screen: 'debrief', time: 3.4 };
  }

  // Default: 'cover' (1-cover.jpg) — golden hour chase view aiming through coastal pass target ring
  const mission = missionMgr.loadMission(missions[0].id);
  atmosphere.setPreset('golden');
  const state = createFlightState({
    x: -235,
    y: 226,
    z: 1385,
    heading: -0.42,
    pitch: -0.02,
    roll: -0.22,
    speed: 96,
    throttle: 0.92,
    afterburner: true,
    fuel: 84,
    hull: 100,
  });
  state.totalGates = mission.gates.length;
  state.gatesCleared = 0;
  state.score = 500;

  const simInput = { pitch: 0.02, roll: -0.06, yaw: 0, throttleUp: false, throttleDown: false, afterburner: true, airbrake: false, dropPressed: false };
  for (let i = 0; i < 65; i += 1) {
    stepFlightPhysics(state, simInput, 1 / 60);
    ctx.aircraft.updateVisuals(
      state,
      { knots: state.speed * 1.94, altFeet: state.position.y * 3.28, headingDeg: 24 },
      false,
      i / 60,
      missionMgr.getActiveWaypoint(),
      missionMgr.getRadarTargets()
    );
    effects.update(1 / 60, state, ctx.aircraft, false);
  }
  return { mission, state, cockpitMode: false, screen: 'play', time: 1.5 };
}
