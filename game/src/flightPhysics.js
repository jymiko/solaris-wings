import * as THREE from '../vendor/three.module.min.js';
import { AIRCRAFT, RUNWAYS, THERMALS, WORLD } from './config.js';
import { getTerrainHeight } from './terrain.js';

export function createFlightState(spawn) {
  const q = new THREE.Quaternion().setFromEuler(
    new THREE.Euler(spawn.pitch ?? 0, spawn.heading ?? 0, spawn.roll ?? 0, 'YXZ')
  );
  return {
    position: new THREE.Vector3(spawn.x, spawn.y, spawn.z),
    quaternion: q,
    speed: spawn.speed ?? 82,
    throttle: spawn.throttle ?? 0.74,
    afterburner: Boolean(spawn.afterburner),
    gearDown: Boolean(spawn.gearDown),
    gearAnim: spawn.gearDown ? 1 : 0,
    flaps: spawn.flaps ?? 0,
    flapsTarget: spawn.flaps ?? 0,
    airbrake: Boolean(spawn.airbrake),
    airbrakeAnim: spawn.airbrake ? 1 : 0,
    tailhook: Boolean(spawn.tailhook),
    hasCargo: Boolean(spawn.hasCargo),
    fuel: spawn.fuel ?? 100,
    hull: spawn.hull ?? 100,
    egt: spawn.egt ?? 565,
    egtOverheat: false,
    gLoad: 1.0,
    aoaDeg: 2.4,
    inThermal: false,
    arrestedWire: 0,
    bolterNotice: 0,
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
    status: 'flying',
    debrief: null,
    elapsed: 0,
    score: 0,
    combo: 1,
    gatesCleared: 0,
    totalGates: 0,
    dropCompleted: true,
    bridgeStuntDone: false,
    wind: new THREE.Vector3(3.2, 0, -1.8),
  };
}

export function findDeckOrRunwayUnder(x, z) {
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

function sampleThermalLift(pos) {
  for (const th of THERMALS) {
    const d = Math.hypot(pos.x - th.x, pos.z - th.z);
    if (d < th.radius && pos.y < th.topY + 35) {
      const falloff = 1 - (d / th.radius) * 0.65;
      return th.liftMps * falloff;
    }
  }
  return 0;
}

export function stepFlightPhysics(state, input, dt) {
  if (state.status !== 'flying') return;

  state.elapsed += dt;
  const clampedDt = Math.max(0.001, Math.min(dt, 0.05));
  if (state.bolterNotice > 0) state.bolterNotice = Math.max(0, state.bolterNotice - clampedDt);

  if (input.throttleUp) state.throttle = Math.min(1, state.throttle + 0.52 * clampedDt);
  if (input.throttleDown) state.throttle = Math.max(0, state.throttle - 0.52 * clampedDt);
  if (input.wheelThrottleDelta) {
    state.throttle = Math.max(0, Math.min(1, state.throttle + input.wheelThrottleDelta));
  }

  // Engine EGT thermal limit forces disciplined afterburner bursts
  const wantsAb = Boolean(input.afterburner && state.fuel > 0 && state.throttle > 0.62 && !state.egtOverheat);
  state.afterburner = wantsAb;
  const targetEgt =
    state.fuel <= 0
      ? AIRCRAFT.egtAmbient - 80
      : AIRCRAFT.egtAmbient + state.throttle * 380 + (state.afterburner ? 210 : 0);
  const egtRate = state.afterburner ? 0.55 : 0.85;
  state.egt += (targetEgt - state.egt) * Math.min(1, clampedDt * egtRate);
  if (state.egt >= AIRCRAFT.egtMax - 12) state.egtOverheat = true;
  if (state.egtOverheat && state.egt < AIRCRAFT.egtOverheat - 45) state.egtOverheat = false;

  state.airbrake = Boolean(input.airbrake);
  state.gearAnim += ((state.gearDown ? 1 : 0) - state.gearAnim) * Math.min(1, clampedDt * 6.5);
  state.airbrakeAnim += ((state.airbrake ? 1 : 0) - state.airbrakeAnim) * Math.min(1, clampedDt * 8.0);
  state.flaps += (state.flapsTarget - state.flaps) * Math.min(1, clampedDt * 5.2);

  const burnRate = state.throttle * AIRCRAFT.fuelBurnBase + (state.afterburner ? AIRCRAFT.fuelBurnAb : 0);
  state.fuel = Math.max(0, state.fuel - burnRate * clampedDt * 16.5);
  const thrustFactor = state.fuel > 0 ? (state.egtOverheat ? 0.76 : 1.0) : 0;

  const authority = Math.min(1.16, Math.max(0.36, state.speed / 56));
  state.pitchInput += (input.pitch - state.pitchInput) * Math.min(1, clampedDt * 11.5);
  state.rollInput += (input.roll - state.rollInput) * Math.min(1, clampedDt * 12.0);
  state.yawInput += (input.yaw - state.yawInput) * Math.min(1, clampedDt * 10.0);

  const dPitch = state.pitchInput * AIRCRAFT.pitchRate * authority * clampedDt;
  const dRoll = -state.rollInput * AIRCRAFT.rollRate * authority * clampedDt;
  const dYaw = (-state.yawInput * AIRCRAFT.yawRate - Math.sin(state.roll) * 0.44) * authority * clampedDt;

  const rotDelta = new THREE.Quaternion().setFromEuler(new THREE.Euler(dPitch, dYaw, dRoll, 'YXZ'));
  state.quaternion.multiply(rotDelta).normalize();

  if (Math.abs(input.roll) < 0.04 && Math.abs(state.roll) < 0.55) {
    const euler = new THREE.Euler().setFromQuaternion(state.quaternion, 'YXZ');
    euler.z *= Math.max(0, 1 - clampedDt * 0.72);
    state.quaternion.setFromEuler(euler);
  }

  const euler = new THREE.Euler().setFromQuaternion(state.quaternion, 'YXZ');
  state.pitch = euler.x;
  state.heading = euler.y;
  state.roll = euler.z;

  const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(state.quaternion);
  const up = new THREE.Vector3(0, 1, 0).applyQuaternion(state.quaternion);

  // Instantaneous G-load & Angle of Attack drive induced turn drag (rewards smooth turn discipline)
  const bankLoad = 1 / Math.max(0.32, Math.abs(Math.cos(state.roll)));
  const pullG = 1 + state.pitchInput * (state.speed / 44) * 2.1 + (bankLoad - 1) * 0.52;
  state.gLoad = state.onGround ? 1.0 : Math.max(-1.4, Math.min(AIRCRAFT.maxG, pullG));
  const cargoPenalty = state.hasCargo ? 1.09 : 1.0;
  const stallSpeed = AIRCRAFT.stallSpeed * cargoPenalty * (1 - state.flaps * 0.17);
  state.aoaDeg = state.onGround
    ? 1.5
    : Math.max(-6, Math.min(26, 2.2 + state.pitchInput * 9.5 + Math.max(0, (stallSpeed + 18 - state.speed) * 0.28)));

  if (!state.onGround && state.gLoad > 6.8) {
    state.hull = Math.max(10, state.hull - (state.gLoad - 6.8) * 3.5 * clampedDt);
  }

  const thrust = thrustFactor * (state.throttle * AIRCRAFT.maxThrust + (state.afterburner ? AIRCRAFT.afterburnerBonus : 0));
  const gExcess = Math.max(0, Math.abs(state.gLoad) - 1.15);
  const inducedLoss = gExcess * gExcess * AIRCRAFT.inducedDrag * state.speed;
  const dragCoeff =
    AIRCRAFT.baseDrag +
    state.flaps * AIRCRAFT.flapDragPenalty +
    state.gearAnim * AIRCRAFT.gearDragPenalty +
    state.airbrakeAnim * AIRCRAFT.brakeDragPenalty +
    (state.hasCargo ? 0.0005 : 0);
  const drag = state.speed * state.speed * dragCoeff + inducedLoss;
  const gravityAlongNose = -forward.y * WORLD.gravity * 1.42;

  state.speed = Math.max(0, Math.min(AIRCRAFT.maxSpeed, state.speed + (thrust - drag + gravityAlongNose) * clampedDt));

  state.stallWarning = !state.onGround && state.speed < stallSpeed + 6.5;
  state.stall = !state.onGround && state.speed < stallSpeed;

  const velocity = forward.clone().multiplyScalar(state.speed);
  if (state.stall) {
    velocity.y -= (stallSpeed - state.speed) * 0.74 + 4.4;
    euler.x -= clampedDt * 0.34;
    state.quaternion.setFromEuler(euler);
  }

  const liftSupport = Math.min(1.06, (state.speed / stallSpeed) * (1 + state.flaps * AIRCRAFT.flapLiftBonus) * Math.abs(up.y));
  velocity.y += (1 - liftSupport) * -5.1;

  const thermalLift = !state.onGround ? sampleThermalLift(state.position) : 0;
  state.inThermal = thermalLift > 0.5;
  velocity.y += thermalLift;
  velocity.addScaledVector(state.wind, state.onGround ? 0.05 : 0.36);

  const prevY = state.position.y;
  state.position.addScaledVector(velocity, clampedDt);
  state.vsiMps = (state.position.y - prevY) / clampedDt;

  const groundY = getTerrainHeight(state.position.x, state.position.z);
  const rwyHit = findDeckOrRunwayUnder(state.position.x, state.position.z);
  const surfaceY = rwyHit ? rwyHit.rwy.elevation : Math.max(0, groundY);
  state.agl = Math.max(0, state.position.y - surfaceY);
  state.terrainWarning = state.agl < 32 && state.vsiMps < -4.6 && !state.gearDown;

  // Carrier ramp-strike check when approaching below flight deck level at stern
  if (
    rwyHit?.rwy.isCarrier &&
    state.position.y < rwyHit.rwy.elevation - 1.2 &&
    rwyHit.lz > rwyHit.rwy.length * 0.42
  ) {
    state.status = 'crashed';
    state.hull = 0;
    state.debrief = {
      outcome: 'CRASH',
      title: 'CARRIER RAMP STRIKE',
      subtitle: 'Approach dropped below stern fantail glideslope on CVN-07 Helion.',
      sinkFpm: Math.round(state.vsiMps * 196.85),
      alignmentPct: 0,
      grade: 'F',
    };
    return;
  }

  const clearance = state.gearDown ? 1.52 : 0.86;
  if (state.position.y <= surfaceY + clearance) {
    if (!rwyHit && state.position.y <= 0.9 && groundY < 0.25) {
      state.status = 'crashed';
      state.hull = 0;
      state.debrief = {
        outcome: 'CRASH',
        title: 'OCEAN IMPACT',
        subtitle: 'Aircraft ditched into Solaris Sea below minimum safe altitude.',
        sinkFpm: Math.round(state.vsiMps * 196.85),
        alignmentPct: 0,
        grade: 'F',
      };
      return;
    }

    if (!rwyHit) {
      const impactSink = Math.abs(state.vsiMps);
      if (!state.gearDown || impactSink > 5.2 || state.speed > 58) {
        state.status = 'crashed';
        state.hull = 0;
        state.debrief = {
          outcome: 'CRASH',
          title: state.fuel <= 0 ? 'BINGO FUEL FORCED IMPACT' : 'TERRAIN IMPACT',
          subtitle: 'Off-runway impact exceeded main landing gear structural load.',
          sinkFpm: Math.round(state.vsiMps * 196.85),
          alignmentPct: 0,
          grade: 'F',
        };
        return;
      }
      state.position.y = surfaceY + clearance;
      state.speed = Math.max(0, state.speed - 25 * clampedDt);
      state.hull = Math.max(15, state.hull - 10 * clampedDt);
      state.onGround = true;
    } else {
      state.position.y = rwyHit.rwy.elevation + clearance;
      const sink = Math.abs(state.vsiMps);
      const headingDelta = Math.abs(((state.heading + rwyHit.rwy.headingRad + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
      const aligned = Math.min(headingDelta, Math.abs(headingDelta - Math.PI));
      const alignmentPct = Math.round(Math.max(0, 100 - aligned * 112));

      const maxSafe = rwyHit.rwy.isCarrier ? AIRCRAFT.safeSinkMps + 3.4 : AIRCRAFT.safeSinkMps + 2.4;
      if (!state.gearDown || sink > maxSafe) {
        state.status = 'crashed';
        state.hull = 0;
        state.debrief = {
          outcome: 'CRASH',
          title: !state.gearDown ? 'GEAR-UP BELLY IMPACT' : 'HARD TOUCHDOWN',
          subtitle: !state.gearDown
            ? `Touched down on ${rwyHit.rwy.name} with gear retracted [G].`
            : `Sink rate (${Math.round(sink * 196.85)} FPM) overloaded oleo struts.`,
          sinkFpm: Math.round(state.vsiMps * 196.85),
          alignmentPct,
          grade: 'F',
        };
        return;
      }

      if (!state.onGround && sink > AIRCRAFT.hardSinkMps && !rwyHit.rwy.isCarrier) {
        state.hull = Math.max(20, state.hull - Math.round((sink - AIRCRAFT.hardSinkMps) * 12));
      }

      if (rwyHit.rwy.isCarrier && !state.arrestedWire) {
        if (state.tailhook && rwyHit.lz > 15 && rwyHit.lz < 115) {
          state.arrestedWire = Math.max(1, Math.min(4, Math.round((115 - rwyHit.lz) / 25)));
        } else if (!state.tailhook && state.speed > 42) {
          state.bolterNotice = 3.0;
        }
      }

      state.onGround = true;
      euler.x = Math.max(-0.02, Math.min(0.08, euler.x * 0.72));
      euler.z *= 0.6;
      state.quaternion.setFromEuler(euler);

      const brakeDecel = state.arrestedWire
        ? 46
        : state.airbrake || state.throttle < 0.25
          ? 24
          : 8.5;
      state.speed = Math.max(0, state.speed - brakeDecel * clampedDt);

      const allObjectivesDone = state.gatesCleared >= state.totalGates && state.dropCompleted;
      if (state.speed < 7.5 && allObjectivesDone) {
        state.status = 'landed';
        const isOptimalWire = state.arrestedWire === 3 || state.arrestedWire === 2;
        const grade =
          (isOptimalWire || (sink < 2.2 && alignmentPct >= 88)) && state.hull >= 88
            ? 'S'
            : state.hull >= 70
              ? 'A'
              : 'B';
        const label = state.arrestedWire
          ? `WIRE #${state.arrestedWire} ARRESTED TRAP`
          : sink < 2.1
            ? 'TOUCHDOWN: BUTTER'
            : sink < 3.6
              ? 'TOUCHDOWN: FIRM'
              : 'TOUCHDOWN: POSITIVE';
        state.score += Math.round(state.fuel * 9 + state.hull * 6 + (grade === 'S' ? 500 : 250));
        state.debrief = {
          outcome: 'LANDED',
          title: label,
          subtitle: state.arrestedWire
            ? `Tailhook caught Wire #${state.arrestedWire} on ${rwyHit.rwy.name} after clearing all waypoints.`
            : `Cleared ${state.gatesCleared}/${state.totalGates} waypoints and rolled out cleanly on ${rwyHit.rwy.name}.`,
          sinkFpm: Math.round(state.vsiMps * 196.85),
          alignmentPct,
          grade,
        };
      }
    }
  } else {
    state.onGround = false;
    state.arrestedWire = 0;
  }
}

export function getTelemetry(state) {
  const knots = state.speed * 1.94384;
  const altFeet = state.position.y * 3.28084;
  const aglFeet = state.agl * 3.28084;
  const vsiFpm = state.vsiMps * 196.85;
  const deg = ((-state.heading * 180) / Math.PI) % 360;
  const headingDeg = (deg + 360) % 360;
  const windSpdKt = Math.round(Math.hypot(state.wind.x, state.wind.z) * 1.94384);
  const windDirDeg = Math.round(((Math.atan2(-state.wind.x, state.wind.z) * 180) / Math.PI + 360) % 360);
  return { knots, altFeet, aglFeet, vsiFpm, headingDeg, windSpdKt, windDirDeg };
}
