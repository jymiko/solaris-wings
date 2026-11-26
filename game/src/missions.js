import * as THREE from '../vendor/three.module.min.js';
import { RUNWAYS } from './config.js';
import { getTerrainHeight } from './terrain.js';

export const MISSIONS = [
  {
    id: 'archipelago-run',
    name: 'Archipelago Ring Run',
    badge: 'GOLDEN HOUR',
    preset: 'golden',
    runwayIndex: 0,
    startFuel: 100,
    needsDrop: false,
    description: 'Thread 8 elevated coastal & ridge gates at golden hour, then land cleanly on Solaris Strip.',
    spawn: { x: -340, y: 245, z: 1580, heading: -0.22, pitch: -0.02, roll: -0.14, speed: 84, throttle: 0.78 },
    gates: [
      { x: -120, y: 215, z: 1120, heading: -0.18, radius: 42 },
      { x: 180, y: 225, z: 580, heading: -0.28, radius: 40 },
      { x: 340, y: 260, z: 60, heading: 0.12, radius: 40 },
      { x: 140, y: 295, z: -420, heading: 0.55, radius: 38 },
      { x: -340, y: 255, z: -720, heading: 1.05, radius: 38 },
      { x: -860, y: 210, z: -480, heading: 2.35, radius: 40 },
      { x: -720, y: 175, z: 120, heading: 2.95, radius: 42 },
      { x: -240, y: 115, z: 320, heading: 3.35, radius: 44 },
    ],
  },
  {
    id: 'caldera-canyon',
    name: 'Caldera Canyon Recon',
    badge: 'HIGH-SUN',
    preset: 'caldera',
    runwayIndex: 1,
    startFuel: 72,
    needsDrop: false,
    description: 'Dive through the volcanic caldera canyon gates with tight fuel reserves and land at North Outpost.',
    spawn: { x: -205, y: 185, z: 140, heading: 0.18, pitch: -0.04, roll: 0.12, speed: 88, throttle: 0.74 },
    gates: [
      { x: -260, y: 125, z: -260, heading: 0.14, radius: 38 },
      { x: -305, y: 198, z: -560, heading: -0.18, radius: 36 },
      { x: -192, y: 135, z: -860, heading: -0.48, radius: 36 },
      { x: -17, y: 110, z: -1160, heading: 0.45, radius: 38 },
      { x: -240, y: 165, z: -1460, heading: 1.05, radius: 38 },
      { x: -580, y: 155, z: -1420, heading: 1.48, radius: 40 },
    ],
  },
  {
    id: 'storm-approach',
    name: 'Storm Island Approach',
    badge: 'CROSSWIND',
    preset: 'squall',
    runwayIndex: 0,
    startFuel: 54,
    needsDrop: false,
    description: 'Navigate ridge beacons in coastal crosswinds and fly a PAPI-guided final approach on low fuel.',
    spawn: { x: 860, y: 310, z: -580, heading: 2.48, pitch: -0.03, roll: -0.18, speed: 78, throttle: 0.68 },
    gates: [
      { x: 580, y: 265, z: -240, heading: 2.62, radius: 40 },
      { x: 340, y: 225, z: 180, heading: 2.85, radius: 40 },
      { x: 160, y: 165, z: 540, heading: 3.10, radius: 42 },
      { x: -140, y: 118, z: 1480, heading: 0.28, radius: 44 },
      { x: -68, y: 68, z: 1200, heading: 0.28, radius: 42 },
    ],
  },
  {
    id: 'thermal-rescue',
    name: 'Thermal Beacon Rescue',
    badge: 'SUNSET DROP',
    preset: 'sunset',
    runwayIndex: 0,
    startFuel: 88,
    needsDrop: true,
    dropZone: { x: 1240, y: 68, z: -480, radius: 95 },
    description: 'Cross volcanic thermal ridges, release emergency supplies [X] over East Harbor, then return home.',
    spawn: { x: 160, y: 240, z: 640, heading: -0.82, pitch: 0.03, roll: 0.14, speed: 82, throttle: 0.76 },
    gates: [
      { x: 480, y: 265, z: 320, heading: -0.78, radius: 42 },
      { x: 860, y: 245, z: -40, heading: -0.72, radius: 42 },
      { x: 1160, y: 170, z: -360, heading: -0.52, radius: 45 },
      { x: 760, y: 220, z: 180, heading: 2.25, radius: 44 },
      { x: 320, y: 165, z: 680, heading: 2.52, radius: 44 },
    ],
  },
];

export function createMissionManager(scene) {
  const group = new THREE.Group();
  scene.add(group);

  let gates = [];
  let activeMission = MISSIONS[0];
  let currentIndex = 0;
  let dropMesh = null;
  let dropCompleted = true;

  function clearObjects() {
    while (group.children.length > 0) {
      group.remove(group.children[0]);
    }
    gates = [];
    dropMesh = null;
  }

  function buildGateMesh(g) {
    const gateGroup = new THREE.Group();
    gateGroup.position.set(g.x, g.y, g.z);
    gateGroup.rotation.y = -g.heading;

    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xffd166,
      transparent: true,
      opacity: 0.85,
    });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(g.radius, 1.35, 10, 32), ringMat);
    gateGroup.add(ring);

    const innerMat = new THREE.MeshBasicMaterial({
      color: 0x5ce1e6,
      transparent: true,
      opacity: 0.25,
      side: THREE.DoubleSide,
    });
    const inner = new THREE.Mesh(new THREE.RingGeometry(g.radius - 3.5, g.radius - 1.2, 32), innerMat);
    gateGroup.add(inner);

    const beacon = new THREE.Mesh(
      new THREE.SphereGeometry(2.6, 10, 10),
      new THREE.MeshBasicMaterial({ color: 0x7ef9c6 })
    );
    beacon.position.y = g.radius + 3;
    gateGroup.add(beacon);

    // Directional guide chevrons around ring perimeter
    for (let c = 0; c < 4; c += 1) {
      const angle = (c / 4) * Math.PI * 2 + Math.PI / 4;
      const chev = new THREE.Mesh(
        new THREE.ConeGeometry(2.6, 7.5, 4),
        new THREE.MeshBasicMaterial({ color: 0xffd166 })
      );
      chev.position.set(Math.cos(angle) * (g.radius + 4), Math.sin(angle) * (g.radius + 4), -4);
      chev.rotation.x = -Math.PI / 2;
      gateGroup.add(chev);
    }

    group.add(gateGroup);
    return { ...g, mesh: gateGroup, ringMat, innerMat, cleared: false };
  }

  function buildDropZone(dz) {
    const groundY = Math.max(4, getTerrainHeight(dz.x, dz.z));
    const dzGroup = new THREE.Group();
    dzGroup.position.set(dz.x, groundY + 1.5, dz.z);

    const pad = new THREE.Mesh(
      new THREE.RingGeometry(dz.radius * 0.42, dz.radius * 0.52, 32),
      new THREE.MeshBasicMaterial({ color: 0xff6b6b, side: THREE.DoubleSide })
    );
    pad.rotation.x = -Math.PI / 2;
    dzGroup.add(pad);

    const pillar = new THREE.Mesh(
      new THREE.CylinderGeometry(3, 8, 220, 12, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0xff9f43,
        transparent: true,
        opacity: 0.22,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    pillar.position.y = 110;
    dzGroup.add(pillar);
    group.add(dzGroup);
    return { ...dz, groundY, mesh: dzGroup };
  }

  function loadMission(missionId) {
    clearObjects();
    activeMission = MISSIONS.find((m) => m.id === missionId) ?? MISSIONS[0];
    gates = activeMission.gates.map(buildGateMesh);
    currentIndex = 0;
    dropCompleted = !activeMission.needsDrop;
    if (activeMission.needsDrop && activeMission.dropZone) {
      dropMesh = buildDropZone(activeMission.dropZone);
    }
    refreshStyles(0);
    return activeMission;
  }

  function refreshStyles(time) {
    const pulse = 0.72 + Math.sin(time * 5.2) * 0.25;
    for (let i = 0; i < gates.length; i += 1) {
      const g = gates[i];
      if (g.cleared) {
        g.mesh.visible = false;
      } else if (i === currentIndex) {
        g.mesh.visible = true;
        g.ringMat.color.setHex(0xffd166);
        g.ringMat.opacity = 0.95;
        g.innerMat.opacity = 0.34 * pulse;
        g.mesh.scale.setScalar(1 + Math.sin(time * 3.5) * 0.03);
      } else {
        g.mesh.visible = i <= currentIndex + 2;
        g.ringMat.color.setHex(0x5ce1e6);
        g.ringMat.opacity = 0.42;
        g.innerMat.opacity = 0.1;
        g.mesh.scale.setScalar(1);
      }
    }
  }

  function update(state, input, time) {
    refreshStyles(time);
    let event = null;

    if (currentIndex < gates.length) {
      const target = gates[currentIndex];
      const dist = Math.hypot(
        state.position.x - target.x,
        state.position.y - target.y,
        state.position.z - target.z
      );
      if (dist <= target.radius + 6) {
        target.cleared = true;
        currentIndex += 1;
        state.gatesCleared = currentIndex;
        state.score += 250;
        event = { type: 'gate', pos: new THREE.Vector3(target.x, target.y, target.z) };
      }
    }

    if (activeMission.needsDrop && !dropCompleted && dropMesh) {
      const distHz = Math.hypot(state.position.x - dropMesh.x, state.position.z - dropMesh.z);
      if (input.dropPressed && distHz <= dropMesh.radius + 25 && state.agl < 220) {
        dropCompleted = true;
        state.dropCompleted = true;
        state.score += 500;
        dropMesh.mesh.visible = false;
        event = { type: 'drop', pos: state.position.clone() };
      }
    }

    return event;
  }

  function getActiveWaypoint() {
    if (currentIndex < gates.length) {
      const g = gates[currentIndex];
      return {
        kind: 'GATE',
        label: `GATE ${currentIndex + 1}/${gates.length}`,
        x: g.x,
        y: g.y,
        z: g.z,
      };
    }
    if (activeMission.needsDrop && !dropCompleted && dropMesh) {
      return {
        kind: 'DROP',
        label: 'DROP ZONE [X]',
        x: dropMesh.x,
        y: dropMesh.groundY + 70,
        z: dropMesh.z,
      };
    }
    const rwy = RUNWAYS[activeMission.runwayIndex] ?? RUNWAYS[0];
    return {
      kind: 'RUNWAY',
      label: `LAND ${rwy.code}`,
      x: rwy.x,
      y: rwy.elevation + 8,
      z: rwy.z,
    };
  }

  function getRadarTargets() {
    return {
      gates: gates.map((g, idx) => ({
        x: g.x,
        z: g.z,
        cleared: g.cleared,
        active: idx === currentIndex,
      })),
      dropZone: dropMesh && !dropCompleted ? { x: dropMesh.x, z: dropMesh.z } : null,
      runway: RUNWAYS[activeMission.runwayIndex] ?? RUNWAYS[0],
    };
  }

  function markAllGatesCleared() {
    for (const g of gates) {
      g.cleared = true;
      g.mesh.visible = false;
    }
    currentIndex = gates.length;
    dropCompleted = true;
  }

  return { loadMission, update, getActiveWaypoint, getRadarTargets, markAllGatesCleared };
}
