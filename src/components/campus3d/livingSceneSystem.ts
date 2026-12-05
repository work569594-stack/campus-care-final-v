import * as THREE from 'three';
import { CAMPUS_3D_TUNING } from './types';

interface PolyRoute {
  points: THREE.Vector3[];
  cumDist: number[];
  totalLength: number;
  closed: boolean;
}

function buildRoute(coords: Array<[number, number]>, closed = false): PolyRoute {
  const pts = coords.map(([x, z]) => new THREE.Vector3(x, 0, z));
  if (closed && pts.length > 1) {
    pts.push(pts[0].clone());
  }
  const cumDist: number[] = [0];
  let total = 0;
  for (let i = 1; i < pts.length; i++) {
    total += pts[i].distanceTo(pts[i - 1]);
    cumDist.push(total);
  }
  return { points: pts, cumDist, totalLength: Math.max(total, 0.01), closed };
}

function sampleRoute(
  route: PolyRoute,
  dist: number,
  outPos: THREE.Vector3,
  outDir: THREE.Vector3,
): void {
  const d = ((dist % route.totalLength) + route.totalLength) % route.totalLength;
  const cd = route.cumDist;
  for (let i = 1; i < cd.length; i++) {
    if (d <= cd[i] || i === cd.length - 1) {
      const segLen = Math.max(cd[i] - cd[i - 1], 0.0001);
      const t = THREE.MathUtils.clamp((d - cd[i - 1]) / segLen, 0, 1);
      outPos.lerpVectors(route.points[i - 1], route.points[i], t);
      outDir.subVectors(route.points[i], route.points[i - 1]).normalize();
      return;
    }
  }
}

const eastJubileeX = (z: number) => 31.5 - ((46.5 - z) / 120.5) * 7.0;

// Exact MITS Gwalior vehicle road loops matching createCampusGroundTexture
const VEHICLE_ROUTES: PolyRoute[] = [
  // Racecourse Rd W -> E and back via Indramani Nagar / Jubilee outer loop
  buildRoute([
    [-82, 46.0],
    [82, 46.0],
    [82, 47.2],
    [-82, 47.2],
  ], true),
  // East Jubilee Rd N <-> S (Gate No. 2 <-> Diamond Jubilee Gate <-> Indramani Nagar)
  buildRoute([
    [eastJubileeX(46.5) - 0.6, 46.5],
    [eastJubileeX(-74.0) - 0.6, -74.0],
    [eastJubileeX(-74.0) + 0.6, -74.0],
    [eastJubileeX(46.5) + 0.6, 46.5],
  ], true),
  // Campus Main Gate -> Main Campus Drive -> Main Bldg South Drive -> East Spine -> Diamond Jubilee Plaza -> Back
  buildRoute([
    [-12, 45.5],
    [-12, 23.8],
    [14.6, 23.8],
    [14.6, -7.5],
    [eastJubileeX(-7.2), -7.2],
    [eastJubileeX(23.8), 23.8],
    [eastJubileeX(42.2), 42.2],
    [14.6, 42.2],
    [14.6, 23.8],
    [-12, 23.8],
    [-12, 45.5],
  ], true),
  // Hostel & West Campus service drive loop
  buildRoute([
    [-12, -14.8],
    [-12, -38],
    [-15, -52],
    [-18, -64],
    [-6, -70],
    [8, -64],
    [5, -48],
    [-12, -38],
    [-12, -14.8],
    [-36, -14.8],
    [-12, -14.8],
  ], true),
];

// Campus walkway routes for pedestrians & cyclists
const WALKWAY_ROUTES: PolyRoute[] = [
  // Main Bldg Front Plaza & Stage Ground promenade
  buildRoute([
    [-11.2, 24.4],
    [13.8, 24.4],
    [13.8, 41.2],
    [-9.5, 41.2],
    [-9.5, 25.0],
  ], true),
  // Golden Jubilee Garden <-> Architecture <-> Library <-> Canteen loop
  buildRoute([
    [-6.0, -5.8],
    [9.0, -5.8],
    [14.6, -5.8],
    [14.6, 17.5],
    [26.0, 17.5],
    [26.0, -6.8],
    [14.6, -6.8],
    [-6.0, -5.8],
  ], true),
  // Statue Ground & West Campus path
  buildRoute([
    [-29.5, 27.2],
    [-15.0, 27.2],
    [-15.0, 42.0],
    [-29.5, 42.0],
  ], true),
  // Girls Hostel <-> Main Drive walkway
  buildRoute([
    [-23.5, -33.0],
    [-23.5, -14.8],
    [-11.4, -14.8],
    [-11.4, 23.0],
    [-11.4, -14.8],
    [-23.5, -14.8],
  ], true),
];

export interface LivingSceneHandle {
  group: THREE.Group;
  update: (dt: number, elapsedSec: number, enabled: boolean, nightFactor: number) => void;
  dispose: () => void;
}

export function createLivingSceneSystem(): LivingSceneHandle {
  const group = new THREE.Group();

  // ---------------------------------------------------------------------------
  // 1) Instanced Moving Vehicles (Chassis + Night Headlights)
  // ---------------------------------------------------------------------------
  const vehicleCount = CAMPUS_3D_TUNING.particles.vehicleCount;
  const carBodyGeo = new THREE.BoxGeometry(0.92, 0.42, 1.85);
  carBodyGeo.translate(0, 0.28, 0);
  const carBodyMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.42,
    metalness: 0.48,
  });
  const carBodies = new THREE.InstancedMesh(carBodyGeo, carBodyMat, vehicleCount);
  carBodies.castShadow = false;
  carBodies.frustumCulled = false;

  const carPalette = [
    new THREE.Color('#2563eb'),
    new THREE.Color('#e2e8f0'),
    new THREE.Color('#0f6b5c'),
    new THREE.Color('#d97706'),
    new THREE.Color('#64748b'),
    new THREE.Color('#b91c1c'),
  ];

  // Dual front headlight beam glow cones (visible at dusk/night)
  const headGeo = new THREE.BoxGeometry(0.76, 0.14, 0.16);
  headGeo.translate(0, 0.25, 0.94);
  const headMat = new THREE.MeshBasicMaterial({
    color: 0xfef3c7,
    transparent: true,
    opacity: 0,
  });
  const headlights = new THREE.InstancedMesh(headGeo, headMat, vehicleCount);
  headlights.frustumCulled = false;

  const beamGeo = new THREE.ConeGeometry(0.9, 3.2, 8, 1, true);
  beamGeo.rotateX(-Math.PI / 2);
  beamGeo.translate(0, 0.2, 2.55);
  const beamMat = new THREE.MeshBasicMaterial({
    color: 0xfef08a,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const headBeams = new THREE.InstancedMesh(beamGeo, beamMat, vehicleCount);
  headBeams.frustumCulled = false;

  const vehicles = Array.from({ length: vehicleCount }, (_, i) => {
    const route = VEHICLE_ROUTES[i % VEHICLE_ROUTES.length];
    const speed =
      CAMPUS_3D_TUNING.speeds.vehicleMinSpeed +
      ((i * 1.37) % 1) *
        (CAMPUS_3D_TUNING.speeds.vehicleMaxSpeed - CAMPUS_3D_TUNING.speeds.vehicleMinSpeed);
    carBodies.setColorAt(i, carPalette[i % carPalette.length]);
    return {
      route,
      dist: ((i * 29.5) % route.totalLength),
      speed,
    };
  });
  if (carBodies.instanceColor) carBodies.instanceColor.needsUpdate = true;
  group.add(carBodies, headlights, headBeams);

  // ---------------------------------------------------------------------------
  // 2) Instanced Pedestrians & Cyclists on Walkways
  // ---------------------------------------------------------------------------
  const pedCount = CAMPUS_3D_TUNING.particles.pedestrianCount;
  const pedGeo = new THREE.CapsuleGeometry(0.14, 0.42, 4, 6);
  pedGeo.translate(0, 0.38, 0);
  const pedMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.78 });
  const pedestriansMesh = new THREE.InstancedMesh(pedGeo, pedMat, pedCount);
  pedestriansMesh.frustumCulled = false;

  const pedPalette = [
    new THREE.Color('#0f6b5c'),
    new THREE.Color('#3b82f6'),
    new THREE.Color('#f59e0b'),
    new THREE.Color('#e2e8f0'),
    new THREE.Color('#ec4899'),
  ];
  const pedestrians = Array.from({ length: pedCount }, (_, i) => {
    const route = WALKWAY_ROUTES[i % WALKWAY_ROUTES.length];
    pedestriansMesh.setColorAt(i, pedPalette[i % pedPalette.length]);
    return {
      route,
      dist: (i * 11.7) % route.totalLength,
      speed: CAMPUS_3D_TUNING.speeds.pedestrianSpeed * (0.85 + (i % 4) * 0.12),
      dirSign: i % 2 === 0 ? 1 : -1,
      lateralOffset: ((i % 3) - 1) * 0.35,
      phase: i * 1.1,
    };
  });
  if (pedestriansMesh.instanceColor) pedestriansMesh.instanceColor.needsUpdate = true;
  group.add(pedestriansMesh);

  const cyclistCount = CAMPUS_3D_TUNING.particles.cyclistCount;
  const cyclistGeo = new THREE.BoxGeometry(0.28, 0.68, 1.05);
  cyclistGeo.translate(0, 0.36, 0);
  const cyclistMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.55 });
  const cyclistsMesh = new THREE.InstancedMesh(cyclistGeo, cyclistMat, cyclistCount);
  cyclistsMesh.frustumCulled = false;
  const cyclists = Array.from({ length: cyclistCount }, (_, i) => {
    const route = WALKWAY_ROUTES[i % WALKWAY_ROUTES.length];
    cyclistsMesh.setColorAt(i, i % 2 === 0 ? new THREE.Color('#0f6b5c') : new THREE.Color('#38bdf8'));
    return {
      route,
      dist: (i * 19.3) % route.totalLength,
      speed: CAMPUS_3D_TUNING.speeds.cyclistSpeed * (0.9 + (i % 3) * 0.1),
      dirSign: i % 2 === 0 ? 1 : -1,
    };
  });
  if (cyclistsMesh.instanceColor) cyclistsMesh.instanceColor.needsUpdate = true;
  group.add(cyclistsMesh);

  // ---------------------------------------------------------------------------
  // 3) Instanced Daytime Bird Flocks (Hidden smoothly at night)
  // ---------------------------------------------------------------------------
  const birdCount = CAMPUS_3D_TUNING.particles.birdFlockCount;
  const birdGeo = new THREE.BufferGeometry();
  // Clean V-wing glider silhouette
  const wingVerts = new Float32Array([
    0, 0, 0.25,
    -0.55, 0.12, -0.15,
    0, 0, -0.05,
    0, 0, 0.25,
    0, 0, -0.05,
    0.55, 0.12, -0.15,
  ]);
  birdGeo.setAttribute('position', new THREE.BufferAttribute(wingVerts, 3));
  birdGeo.computeVertexNormals();
  const birdMat = new THREE.MeshBasicMaterial({
    color: 0x1e293b,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.88,
  });
  const birdsMesh = new THREE.InstancedMesh(birdGeo, birdMat, birdCount);
  birdsMesh.frustumCulled = false;

  const birds = Array.from({ length: birdCount }, (_, i) => ({
    flockCenterX: i < 9 ? -6 : 8,
    flockCenterZ: i < 9 ? -42 : 12,
    radius: 14 + (i % 5) * 4.5,
    height: 19 + (i % 4) * 3.2,
    angle: (i / 9) * Math.PI * 2 + (i % 3) * 0.2,
    speed: (CAMPUS_3D_TUNING.speeds.birdSpeed / 18) * (0.85 + (i % 4) * 0.1),
    flapOffset: i * 0.9,
  }));
  group.add(birdsMesh);

  const _pos = new THREE.Vector3();
  const _dir = new THREE.Vector3();
  const _right = new THREE.Vector3();
  const _up = new THREE.Vector3(0, 1, 0);
  const _quat = new THREE.Quaternion();
  const _scale = new THREE.Vector3();
  const _mat = new THREE.Matrix4();

  const update = (dt: number, elapsedSec: number, enabled: boolean, nightFactor: number) => {
    group.visible = enabled;
    if (!enabled) return;

    const nightGlow = THREE.MathUtils.clamp((nightFactor - 0.15) * 1.4, 0, 1);
    headlights.visible = nightGlow > 0.04;
    headBeams.visible = nightGlow > 0.06;
    headMat.opacity = nightGlow * 0.95;
    beamMat.opacity = nightGlow * 0.2;

    // Update vehicles
    for (let i = 0; i < vehicleCount; i++) {
      const v = vehicles[i];
      v.dist = (v.dist + v.speed * dt) % v.route.totalLength;
      sampleRoute(v.route, v.dist, _pos, _dir);
      const yaw = Math.atan2(_dir.x, _dir.z);
      _quat.setFromAxisAngle(_up, yaw);
      _scale.set(1, 1, 1);
      _mat.compose(_pos, _quat, _scale);
      carBodies.setMatrixAt(i, _mat);
      if (headlights.visible) headlights.setMatrixAt(i, _mat);
      if (headBeams.visible) headBeams.setMatrixAt(i, _mat);
    }
    carBodies.instanceMatrix.needsUpdate = true;
    if (headlights.visible) headlights.instanceMatrix.needsUpdate = true;
    if (headBeams.visible) headBeams.instanceMatrix.needsUpdate = true;

    // Update pedestrians
    for (let i = 0; i < pedCount; i++) {
      const p = pedestrians[i];
      p.dist = (p.dist + p.speed * p.dirSign * dt + p.route.totalLength) % p.route.totalLength;
      sampleRoute(p.route, p.dist, _pos, _dir);
      _right.set(-_dir.z, 0, _dir.x);
      _pos.addScaledVector(_right, p.lateralOffset);
      _pos.y = Math.abs(Math.sin(elapsedSec * 7.5 + p.phase)) * 0.08;
      const yaw = Math.atan2(_dir.x * p.dirSign, _dir.z * p.dirSign);
      _quat.setFromAxisAngle(_up, yaw);
      _scale.set(1, 1, 1);
      _mat.compose(_pos, _quat, _scale);
      pedestriansMesh.setMatrixAt(i, _mat);
    }
    pedestriansMesh.instanceMatrix.needsUpdate = true;

    // Update cyclists
    for (let i = 0; i < cyclistCount; i++) {
      const c = cyclists[i];
      c.dist = (c.dist + c.speed * c.dirSign * dt + c.route.totalLength) % c.route.totalLength;
      sampleRoute(c.route, c.dist, _pos, _dir);
      const yaw = Math.atan2(_dir.x * c.dirSign, _dir.z * c.dirSign);
      _quat.setFromAxisAngle(_up, yaw);
      _scale.set(1, 1, 1);
      _mat.compose(_pos, _quat, _scale);
      cyclistsMesh.setMatrixAt(i, _mat);
    }
    cyclistsMesh.instanceMatrix.needsUpdate = true;

    // Update daytime bird flocks (hide smoothly at night)
    const dayVisibility = 1 - THREE.MathUtils.clamp((nightFactor - 0.1) * 1.5, 0, 1);
    birdsMesh.visible = dayVisibility > 0.05;
    birdMat.opacity = dayVisibility * 0.85;
    if (birdsMesh.visible) {
      for (let i = 0; i < birdCount; i++) {
        const b = birds[i];
        b.angle += b.speed * dt;
        const bx = b.flockCenterX + Math.cos(b.angle) * b.radius;
        const bz = b.flockCenterZ + Math.sin(b.angle) * b.radius;
        const by = b.height + Math.sin(elapsedSec * 1.6 + b.flapOffset) * 0.9;
        _pos.set(bx, by, bz);
        // Tangent heading along circular orbit
        const headingYaw = Math.atan2(-Math.sin(b.angle), Math.cos(b.angle));
        _quat.setFromAxisAngle(_up, headingYaw);
        const flapY = 0.7 + Math.sin(elapsedSec * 11.5 + b.flapOffset) * 0.65;
        _scale.set(1, flapY, 1);
        _mat.compose(_pos, _quat, _scale);
        birdsMesh.setMatrixAt(i, _mat);
      }
      birdsMesh.instanceMatrix.needsUpdate = true;
    }
  };

  return {
    group,
    update,
    dispose: () => {
      carBodyGeo.dispose();
      carBodyMat.dispose();
      headGeo.dispose();
      headMat.dispose();
      beamGeo.dispose();
      beamMat.dispose();
      pedGeo.dispose();
      pedMat.dispose();
      cyclistGeo.dispose();
      cyclistMat.dispose();
      birdGeo.dispose();
      birdMat.dispose();
    },
  };
}
