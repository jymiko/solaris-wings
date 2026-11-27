import * as THREE from '../vendor/three.module.min.js';
import { BRIDGE, RUNWAYS } from './config.js';
import { getTerrainHeight } from './terrain.js';

export const MISSIONS = [
  {
    id: 'archipelago-run',
    name: 'Archipelago Bridge & Ring Blitz',
    badge: 'GOLDEN HOUR',
    preset: 'golden',
    runwayIndex: 0,
    startFuel: 96,
    needsDrop: false,
    hasCargo: false,
    tailhookStart: false,
    description: 'Thread Solaris Strait Bridge & 8 coastal pylon rings with clean G-discipline, then land on RWY 04.',
    spawn: { x: -335, y: 235, z: 1580, heading: -0.22, pitch: -0.02, roll: -0.14, speed: 86, throttle: 0.80 },
    gates: [
      { x: -130, y: 188, z: 1140, heading: -0.20, radius: 42 },
      { x: 175, y: 215, z: 590, heading: -0.28, radius: 40 },
      { x: 340, y: 255, z: 60, heading: 0.12, radius: 40 },
      { x: 140, y: 288, z: -420, heading: 0.55, radius: 38 },
      { x: -340, y: 250, z: -720, heading: 1.05, radius: 38 },
      { x: -860, y: 205, z: -480, heading: 2.35, radius: 40 },
      { x: -720, y: 172, z: 120, heading: 2.95, radius: 42 },
      { x: -210, y: 112, z: 360, heading: 3.32, radius: 44 },
    ],
  },
  {
    id: 'caldera-canyon',
    name: 'Caldera Thermal & Radar Recon',
    badge: 'LOW FUEL · THERMALS',
    preset: 'caldera',
    runwayIndex: 1,
    startFuel: 58,
    needsDrop: false,
    hasCargo: false,
    tailhookStart: false,
    description: 'Ride volcanic thermal updrafts on 58% fuel reserve, scan 6 canyon gates, and land at North Outpost.',
    spawn: { x: -205, y: 182, z: 140, heading: 0.18, pitch: -0.04, roll: 0.12, speed: 88, throttle: 0.72 },
    gates: [
      { x: -255, y: 128, z: -260, heading: 0.14, radius: 38 },
      { x: -298, y: 196, z: -560, heading: -0.18, radius: 36 },
      { x: -188, y: 138, z: -860, heading: -0.46, radius: 36 },
      { x: -22, y: 116, z: -1150, heading: 0.45, radius: 38 },
      { x: -240, y: 168, z: -1450, heading: 1.05, radius: 38 },
      { x: -580, y: 155, z: -1410, heading: 1.48, radius: 40 },
    ],
  },
  {
    id: 'storm-approach',
    name: 'Squall Crosswind & Carrier Trap',
    badge: 'CARRIER OPS · 25KT',
    preset: 'squall',
    runwayIndex: 2,
    startFuel: 52,
    needsDrop: false,
    hasCargo: false,
    tailhookStart: true,
    description: 'Battle rain squalls & crosswind gusts through 5 beacons, deploy hook [T], and trap on CVN-07 Helion.',
    spawn: { x: 460, y: 270, z: 340, heading: 2.35, pitch: -0.03, roll: -0.18, speed: 80, throttle: 0.68 },
    gates: [
      { x: 740, y: 225, z: 760, heading: 2.50, radius: 42 },
      { x: 980, y: 190, z: 1280, heading: 2.75, radius: 42 },
      { x: 1180, y: 155, z: 1880, heading: 3.15, radius: 42 },
      { x: 1245, y: 98, z: 2390, heading: 0.58, radius: 42 },
      { x: 1385, y: 58, z: 2180, heading: 0.58, radius: 40 },
    ],
  },
  {
    id: 'thermal-rescue',
    name: 'Sunset Harbor Supply & Rescue',
    badge: 'HEAVY CARGO [X]',
    preset: 'sunset',
    runwayIndex: 0,
    startFuel: 82,
    needsDrop: true,
    hasCargo: true,
    tailhookStart: false,
    dropZone: { x: 1220, y: 68, z: -480, radius: 100 },
    description: 'Haul heavy rescue pod over volcanic ridges, drop parachute crate [X] onto East Harbor flare, and RTB.',
    spawn: { x: 160, y: 238, z: 640, heading: -0.82, pitch: 0.03, roll: 0.14, speed: 84, throttle: 0.78 },
    gates: [
      { x: 480, y: 262, z: 320, heading: -0.78, radius: 42 },
      { x: 860, y: 242, z: -40, heading: -0.72, radius: 42 },
      { x: 1155, y: 168, z: -355, heading: -0.52, radius: 45 },
      { x: 760, y: 215, z: 180, heading: 2.25, radius: 44 },
      { x: 290, y: 158, z: 680, heading: 2.55, radius: 44 },
    ],
  },
];

export function createMissionManager(scene) {
  const group = new THREE.Group();
  scene.add(group);

  let gates = [];
  let guideChevrons = [];
  let activeMission = MISSIONS[0];
  let currentIndex = 0;
  let dropMesh = null;
  let dropCompleted = true;

  function clearObjects() {
    while (group.children.length > 0) {
      group.remove(group.children[0]);
    }
    gates = [];
    guideChevrons = [];
    dropMesh = null;
  }

  function buildGateMesh(g) {
    const gateGroup = new THREE.Group();
    gateGroup.position.set(g.x, g.y, g.z);
    gateGroup.rotation.y = -g.heading;

    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xffd166,
      transparent: true,
      opacity: 0.9,
    });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(g.radius, 1.45, 12, 40), ringMat);
    gateGroup.add(ring);

    const innerMat = new THREE.MeshBasicMaterial({
      color: 0x5ce1e6,
      transparent: true,
      opacity: 0.28,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const inner = new THREE.Mesh(new THREE.RingGeometry(g.radius - 3.8, g.radius - 1.3, 40), innerMat);
    gateGroup.add(inner);

    const topBeacon = new THREE.Mesh(
      new THREE.OctahedronGeometry(3.2, 0),
      new THREE.MeshBasicMaterial({ color: 0x7ef9c6 })
    );
    topBeacon.position.y = g.radius + 4.2;
    gateGroup.add(topBeacon);

    for (let c = 0; c < 4; c += 1) {
      const angle = (c / 4) * Math.PI * 2 + Math.PI / 4;
      const bracket = new THREE.Mesh(
        new THREE.ConeGeometry(2.8, 8.2, 4),
        new THREE.MeshBasicMaterial({ color: 0xffd166 })
      );
      bracket.position.set(Math.cos(angle) * (g.radius + 4.5), Math.sin(angle) * (g.radius + 4.5), -3.5);
      bracket.rotation.x = -Math.PI / 2;
      gateGroup.add(bracket);
    }

    group.add(gateGroup);
    return { ...g, mesh: gateGroup, ringMat, innerMat, cleared: false };
  }

  function buildFlightTunnel(gateList) {
    const mat = new THREE.MeshBasicMaterial({
      color: 0x7ef9c6,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
    });
    const geo = new THREE.TorusGeometry(8.5, 0.55, 6, 4);
    for (let i = 0; i < gateList.length - 1; i += 1) {
      const a = gateList[i];
      const b = gateList[i + 1];
      for (const frac of [0.35, 0.68]) {
        const m = new THREE.Mesh(geo, mat.clone());
        m.position.set(
          a.x + (b.x - a.x) * frac,
          a.y + (b.y - a.y) * frac,
          a.z + (b.z - a.z) * frac
        );
        m.lookAt(b.x, b.y, b.z);
        group.add(m);
        guideChevrons.push({ mesh: m, segIndex: i });
      }
    }
  }

  function buildDropZone(dz) {
    const groundY = Math.max(2, getTerrainHeight(dz.x, dz.z));
    const dzGroup = new THREE.Group();
    dzGroup.position.set(dz.x, groundY + 1.5, dz.z);

    const pad = new THREE.Mesh(
      new THREE.RingGeometry(dz.radius * 0.36, dz.radius * 0.50, 36),
      new THREE.MeshBasicMaterial({ color: 0xff6b6b, side: THREE.DoubleSide })
    );
    pad.rotation.x = -Math.PI / 2;
    dzGroup.add(pad);

    const innerPad = new THREE.Mesh(
      new THREE.RingGeometry(dz.radius * 0.14, dz.radius * 0.22, 32),
      new THREE.MeshBasicMaterial({ color: 0xffd166, side: THREE.DoubleSide })
    );
    innerPad.rotation.x = -Math.PI / 2;
    dzGroup.add(innerPad);

    const pillar = new THREE.Mesh(
      new THREE.CylinderGeometry(3.2, 9.5, 240, 14, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0xff9f43,
        transparent: true,
        opacity: 0.24,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    pillar.position.y = 120;
    dzGroup.add(pillar);
    group.add(dzGroup);
    return { ...dz, groundY, mesh: dzGroup };
  }

  function loadMission(missionId) {
    clearObjects();
    activeMission = MISSIONS.find((m) => m.id === missionId) ?? MISSIONS[0];
    gates = activeMission.gates.map(buildGateMesh);
    buildFlightTunnel(activeMission.gates);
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
        g.ringMat.opacity = 0.96;
        g.innerMat.opacity = 0.36 * pulse;
        g.mesh.scale.setScalar(1 + Math.sin(time * 3.8) * 0.035);
      } else {
        g.mesh.visible = i <= currentIndex + 2;
        g.ringMat.color.setHex(0x5ce1e6);
        g.ringMat.opacity = 0.45;
        g.innerMat.opacity = 0.12;
        g.mesh.scale.setScalar(1);
      }
    }
    for (const ch of guideChevrons) {
      ch.mesh.visible = ch.segIndex === currentIndex || ch.segIndex === currentIndex - 1;
    }
  }

  function update(state, input, time) {
    refreshStyles(time);
    let event = null;

    if (!state.bridgeStuntDone) {
      const dBridge = Math.hypot(state.position.x - BRIDGE.x, state.position.z - BRIDGE.z);
      if (dBridge < 85 && state.position.y > 6 && state.position.y < BRIDGE.deckY - 2) {
        state.bridgeStuntDone = true;
        state.score += 400;
        event = {
          type: 'stunt',
          pos: state.position.clone(),
          callout: 'STRAIT BRIDGE UNDERPASS +400',
        };
      }
    }

    if (currentIndex < gates.length) {
      const target = gates[currentIndex];
      const dist = Math.hypot(
        state.position.x - target.x,
        state.position.y - target.y,
        state.position.z - target.z
      );
      if (dist <= target.radius + 6.5) {
        target.cleared = true;
        const centerPrecision = dist < target.radius * 0.45 ? 100 : 0;
        currentIndex += 1;
        state.gatesCleared = currentIndex;
        const pts = 250 + centerPrecision;
        state.score += pts;
        event = {
          type: 'gate',
          pos: new THREE.Vector3(target.x, target.y, target.z),
          callout: centerPrecision > 0 ? `BULLSEYE GATE ${currentIndex}/${gates.length} +${pts}` : `GATE ${currentIndex}/${gates.length} CLEARED +${pts}`,
        };
      }
    }

    if (activeMission.needsDrop && !dropCompleted && dropMesh) {
      const distHz = Math.hypot(state.position.x - dropMesh.x, state.position.z - dropMesh.z);
      if (input.dropPressed && distHz <= dropMesh.radius + 30 && state.agl < 235) {
        dropCompleted = true;
        state.dropCompleted = true;
        state.hasCargo = false;
        state.score += 550;
        dropMesh.mesh.visible = false;
        event = {
          type: 'drop',
          pos: state.position.clone(),
          callout: 'SUPPLY POD ON TARGET +550 · AIRFRAME LIGHTENED',
        };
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
      label: rwy.isCarrier ? `TRAP ${rwy.code}` : `LAND ${rwy.code}`,
      x: rwy.x,
      y: rwy.elevation + 8,
      z: rwy.z,
      isCarrier: Boolean(rwy.isCarrier),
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
    for (const ch of guideChevrons) {
      ch.mesh.visible = false;
    }
    currentIndex = gates.length;
    dropCompleted = true;
  }

  return { loadMission, update, getActiveWaypoint, getRadarTargets, markAllGatesCleared };
}
