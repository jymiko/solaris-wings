import * as THREE from '../vendor/three.module.min.js';
import { AIRCRAFT, RUNWAYS, WORLD } from './config.js';
import { getTerrainHeight } from './terrain.js';

export function createFlightState(spawn) {
  const q = new THREE.Quaternion().setFromEuler(
    new THREE.Euler(spawn.pitch ?? 0, spawn.heading ?? 0, spawn.roll ?? 0, 'YXZ')
  );
  return {
    position: new THREE.Vector3(spawn.x, spawn.y, spawn.z),
    quaternion: q,
    speed: spawn.speed ?? 78,
    throttle: spawn.throttle ?? 0.72,
    afterburner: Boolean(spawn.afterburner),
    gearDown: Boolean(spawn.gearDown),
    gearAnim: spawn.gearDown ? 1 : 0,
    flaps: spawn.flaps ?? 0,
    flapsTarget: spawn.flaps ?? 0,
    airbrake: false,
    fuel: spawn.fuel ?? 100,
    hull: spawn.hull ?? 100,
    pitchInput: 0,
    rollInput: 0,
    yawInput: 0,
    pitch: spawn.pitch ?? 0,
    roll: spawn.roll ?? 0,
    heading: spawn.heading ?? 0,
    vsiMps: 0,
    agl: 120,
    stall: false,
    stallWarning: false,
    terrainWarning: false,
    onGround: false,
    status: 'flying', // 'flying' | 'landed' | 'crashed'
    debrief: null,
    elapsed: 0,
    score: 0,
    gatesCleared: 0,
    totalGates: 0,
    dropCompleted: false,
    wind: new THREE.Vector3(2.5, 0, -1.5),
  };
}

function findRunwayUnder(x, z) {
  for (const rwy of RUNWAYS) {
    const dx = x - rwy.x;
    const dz = z - rwy.z;
    const c = Math.cos(-rwy.headingRad);
    const s = Math.sin(-rwy.headingRad);
    const lx = dx * c - dz * s;
    const lz = dx * s + dz * c;
    if (Math.abs(lx) <= rwy.width * 0.56 && Math.abs(lz) <= rwy.length * 0.52) {
      return { rwy, lx, lz };
    }
  }
  return null;
}

export function stepFlightPhysics(state, input, dt) {
  if (state.status !== 'flying') return;

  state.elapsed += dt;
  const clampedDt = Math.max(0.001, Math.min(dt, 0.05));

  if (input.throttleUp) state.throttle = Math.min(1, state.throttle + 0.48 * clampedDt);
  if (input.throttleDown) state.throttle = Math.max(0, state.throttle - 0.48 * clampedDt);
  state.afterburner = Boolean(input.afterburner && state.fuel > 0 && state.throttle > 0.65);
  state.airbrake = Boolean(input.airbrake);

  state.gearAnim += ((state.gearDown ? 1 : 0) - state.gearAnim) * Math.min(1, clampedDt * 6);
  state.flaps += (state.flapsTarget - state.flaps) * Math.min(1, clampedDt * 5);

  // Fuel depletion scales with throttle & afterburner
  const burnRate = state.throttle * AIRCRAFT.fuelBurnBase + (state.afterburner ? AIRCRAFT.fuelBurnAb : 0);
  state.fuel = Math.max(0, state.fuel - burnRate * clampedDt * 18);
  const thrustFactor = state.fuel > 0 ? 1 : 0;

  // Responsive control authority across speeds
  const authority = Math.min(1.15, Math.max(0.32, state.speed / 58));
  state.pitchInput += (input.pitch - state.pitchInput) * Math.min(1, clampedDt * 10);
  state.rollInput += (input.roll - state.rollInput) * Math.min(1, clampedDt * 10);
  state.yawInput += (input.yaw - state.yawInput) * Math.min(1, clampedDt * 10);

  const dPitch = state.pitchInput * AIRCRAFT.pitchRate * authority * clampedDt;
  const dRoll = -state.rollInput * AIRCRAFT.rollRate * authority * clampedDt;
  const dYaw = (-state.yawInput * AIRCRAFT.yawRate - Math.sin(state.roll) * 0.42) * authority * clampedDt;

  const rotDelta = new THREE.Quaternion().setFromEuler(new THREE.Euler(dPitch, dYaw, dRoll, 'YXZ'));
  state.quaternion.multiply(rotDelta).normalize();

  // Gentle auto-level assistance only when pilot releases roll & pitch
  if (Math.abs(input.roll) < 0.05 && Math.abs(state.roll) < 0.65) {
    const euler = new THREE.Euler().setFromQuaternion(state.quaternion, 'YXZ');
    euler.z *= Math.max(0, 1 - clampedDt * 0.85);
    state.quaternion.setFromEuler(euler);
  }

  const euler = new THREE.Euler().setFromQuaternion(state.quaternion, 'YXZ');
  state.pitch = euler.x;
  state.heading = euler.y;
  state.roll = euler.z;

  const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(state.quaternion);
  const up = new THREE.Vector3(0, 1, 0).applyQuaternion(state.quaternion);

  // Speed, thrust, lift & drag
  const thrust = thrustFactor * (state.throttle * AIRCRAFT.maxThrust + (state.afterburner ? AIRCRAFT.afterburnerBonus : 0));
  const dragCoeff =
    AIRCRAFT.baseDrag +
    state.flaps * AIRCRAFT.flapDragPenalty +
    state.gearAnim * AIRCRAFT.gearDragPenalty +
    (state.airbrake ? AIRCRAFT.brakeDragPenalty : 0);
  const drag = state.speed * state.speed * dragCoeff;
  const gravityAlongNose = -forward.y * WORLD.gravity * 1.45;

  state.speed = Math.max(8, Math.min(AIRCRAFT.maxSpeed, state.speed + (thrust - drag + gravityAlongNose) * clampedDt));

  const stallSpeed = AIRCRAFT.stallSpeed * (1 - state.flaps * 0.16);
  state.stallWarning = !state.onGround && state.speed < stallSpeed + 6;
  state.stall = !state.onGround && state.speed < stallSpeed;

  const velocity = forward.clone().multiplyScalar(state.speed);
  if (state.stall) {
    velocity.y -= (stallSpeed - state.speed) * 0.72 + 4.5;
    euler.x -= clampedDt * 0.35;
    state.quaternion.setFromEuler(euler);
  }

  // Subtle lift balance & wind drift
  const liftSupport = Math.min(1.05, (state.speed / stallSpeed) * (1 + state.flaps * AIRCRAFT.flapLiftBonus) * Math.abs(up.y));
  const sinkAdjust = (1 - liftSupport) * -5.2;
  velocity.y += sinkAdjust;
  velocity.addScaledVector(state.wind, 0.35);

  const prevY = state.position.y;
  state.position.addScaledVector(velocity, clampedDt);
  state.vsiMps = (state.position.y - prevY) / clampedDt;

  const groundY = getTerrainHeight(state.position.x, state.position.z);
  const waterOrGround = Math.max(0, groundY);
  state.agl = Math.max(0, state.position.y - waterOrGround);
  state.terrainWarning = state.agl < 32 && state.vsiMps < -4.5 && !state.gearDown;

  // Touchdown / runway / terrain collision resolution
  const clearance = state.gearDown ? 1.55 : 0.85;
  if (state.position.y <= waterOrGround + clearance) {
    const rwyHit = findRunwayUnder(state.position.x, state.position.z);
    if (state.position.y <= 0.85 && groundY < 0.2) {
      state.status = 'crashed';
      state.hull = 0;
      state.debrief = {
        outcome: 'CRASH',
        title: 'OCEAN IMPACT',
        subtitle: 'Aircraft ditched offshore below minimum altitude.',
        sinkFpm: Math.round(state.vsiMps * 196.85),
        alignmentPct: 0,
        grade: 'F',
      };
      return;
    }

    if (!rwyHit) {
      const impactSink = Math.abs(state.vsiMps);
      if (!state.gearDown || impactSink > 5.0 || state.speed > 56) {
        state.status = 'crashed';
        state.hull = 0;
        state.debrief = {
          outcome: 'CRASH',
          title: state.fuel <= 0 ? 'FORCED LANDING IMPACT' : 'TERRAIN IMPACT',
          subtitle: 'Off-field touchdown exceeded structural gear limits.',
          sinkFpm: Math.round(state.vsiMps * 196.85),
          alignmentPct: 0,
          grade: 'F',
        };
        return;
      }
      state.position.y = waterOrGround + clearance;
      state.speed = Math.max(0, state.speed - 24 * clampedDt);
      state.hull = Math.max(15, state.hull - 12 * clampedDt);
      state.onGround = true;
    } else {
      // Runway touchdown!
      state.position.y = rwyHit.rwy.elevation + clearance;
      const sink = Math.abs(state.vsiMps);
      const headingDelta = Math.abs(((state.heading + rwyHit.rwy.headingRad + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
      const aligned = Math.min(headingDelta, Math.abs(headingDelta - Math.PI));
      const alignmentPct = Math.round(Math.max(0, 100 - aligned * 110));

      if (!state.gearDown || sink > AIRCRAFT.safeSinkMps + 2.4) {
        state.status = 'crashed';
        state.hull = 0;
        state.debrief = {
          outcome: 'CRASH',
          title: !state.gearDown ? 'GEAR-UP BELLY IMPACT' : 'HARD LANDING',
          subtitle: !state.gearDown
            ? 'Runway contact with landing gear retracted.'
            : `Vertical sink rate (${Math.round(sink * 196.85)} FPM) collapsed main gear.`,
          sinkFpm: Math.round(state.vsiMps * 196.85),
          alignmentPct,
          grade: 'F',
        };
        return;
      }

      if (!state.onGround && sink > AIRCRAFT.hardSinkMps) {
        state.hull = Math.max(20, state.hull - Math.round((sink - AIRCRAFT.hardSinkMps) * 14));
      }
      state.onGround = true;
      euler.x = Math.max(-0.02, Math.min(0.08, euler.x * 0.7));
      euler.z *= 0.6;
      state.quaternion.setFromEuler(euler);

      const brakeDecel = state.airbrake || state.throttle < 0.25 ? 24 : 9;
      state.speed = Math.max(0, state.speed - brakeDecel * clampedDt);

      const allObjectivesDone = state.gatesCleared >= state.totalGates && state.dropCompleted;
      if (state.speed < 8 && allObjectivesDone) {
        state.status = 'landed';
        const grade = sink < 2.1 && alignmentPct >= 88 && state.hull >= 90 ? 'S' : state.hull >= 70 ? 'A' : 'B';
        const label = sink < 2.1 ? 'TOUCHDOWN: BUTTER' : sink < 3.6 ? 'TOUCHDOWN: FIRM' : 'TOUCHDOWN: HEAVY';
        state.score += Math.round(state.fuel * 8 + state.hull * 5 + (grade === 'S' ? 400 : 200));
        state.debrief = {
          outcome: 'LANDED',
          title: label,
          subtitle: `Cleared ${state.gatesCleared}/${state.totalGates} objectives and stopped cleanly on ${rwyHit.rwy.name}.`,
          sinkFpm: Math.round(state.vsiMps * 196.85),
          alignmentPct,
          grade,
        };
      }
    }
  } else {
    state.onGround = false;
  }
}

export function getTelemetry(state) {
  const knots = state.speed * 1.94384;
  const altFeet = state.position.y * 3.28084;
  const aglFeet = state.agl * 3.28084;
  const vsiFpm = state.vsiMps * 196.85;
  const deg = ((-state.heading * 180) / Math.PI) % 360;
  const headingDeg = (deg + 360) % 360;
  return { knots, altFeet, aglFeet, vsiFpm, headingDeg };
}
