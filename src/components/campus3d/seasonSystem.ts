import * as THREE from 'three';
import {
  CAMPUS_3D_TUNING,
  resolveEffectiveSeason,
  type ResolvedSeason,
  type SeasonMode,
} from './types';

export interface SeasonPalette {
  foliageColors: [THREE.Color, THREE.Color, THREE.Color];
  lawnTint: THREE.Color;
  groundTint: THREE.Color;
  skyTint: THREE.Color;
  skyWarmth: number;
  canopyScale: number;
  windStrength: number;
  leafFallWeight: number;
}

const SEASON_PRESETS: Record<ResolvedSeason, SeasonPalette> = {
  summer: {
    foliageColors: [
      new THREE.Color('#2c6a4a'),
      new THREE.Color('#3c7d54'),
      new THREE.Color('#4f8f5d'),
    ],
    lawnTint: new THREE.Color('#4d8349'),
    groundTint: new THREE.Color('#f6f1e4'),
    skyTint: new THREE.Color('#ffe0b5'),
    skyWarmth: 0.35,
    canopyScale: 1.0,
    windStrength: 0.45,
    leafFallWeight: 0,
  },
  monsoon: {
    foliageColors: [
      new THREE.Color('#0f6b5c'),
      new THREE.Color('#1d7d57'),
      new THREE.Color('#359460'),
    ],
    lawnTint: new THREE.Color('#2d7e52'),
    groundTint: new THREE.Color('#dcebe2'),
    skyTint: new THREE.Color('#a7c4d4'),
    skyWarmth: 0.2,
    canopyScale: 1.08,
    windStrength: 0.72,
    leafFallWeight: 0,
  },
  autumn: {
    foliageColors: [
      new THREE.Color('#b66a2e'),
      new THREE.Color('#ca8933'),
      new THREE.Color('#7f6e38'),
    ],
    lawnTint: new THREE.Color('#7b7d42'),
    groundTint: new THREE.Color('#f0e2ca'),
    skyTint: new THREE.Color('#f7c68f'),
    skyWarmth: 0.55,
    canopyScale: 0.92,
    windStrength: 0.58,
    leafFallWeight: 1,
  },
  winter: {
    foliageColors: [
      new THREE.Color('#365f52'),
      new THREE.Color('#4d7362'),
      new THREE.Color('#668775'),
    ],
    lawnTint: new THREE.Color('#466c55'),
    groundTint: new THREE.Color('#e3ecf2'),
    skyTint: new THREE.Color('#cce2f7'),
    skyWarmth: 0.25,
    canopyScale: 0.84,
    windStrength: 0.32,
    leafFallWeight: 0.12,
  },
};

function createLeafSpriteTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 64, 64);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(32, 8);
  ctx.quadraticCurveTo(52, 26, 32, 56);
  ctx.quadraticCurveTo(12, 26, 32, 8);
  ctx.fill();
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export interface SeasonVisualState {
  resolved: ResolvedSeason;
  lawnTint: THREE.Color;
  groundTint: THREE.Color;
  skyTint: THREE.Color;
  skyWarmth: number;
  canopyScale: number;
  windStrength: number;
  isAnimating: boolean;
}

export interface SeasonSystemHandle {
  group: THREE.Group;
  update: (
    dt: number,
    elapsedSec: number,
    mode: SeasonMode,
    canopies: THREE.InstancedMesh,
    lowQuality: boolean,
  ) => SeasonVisualState;
  dispose: () => void;
}

export function createSeasonSystem(treeCount: number): SeasonSystemHandle {
  const group = new THREE.Group();
  let currentResolved: ResolvedSeason = resolveEffectiveSeason('auto');
  let transitionProgress = 1;

  const curPalette: SeasonPalette = {
    foliageColors: [
      SEASON_PRESETS[currentResolved].foliageColors[0].clone(),
      SEASON_PRESETS[currentResolved].foliageColors[1].clone(),
      SEASON_PRESETS[currentResolved].foliageColors[2].clone(),
    ],
    lawnTint: SEASON_PRESETS[currentResolved].lawnTint.clone(),
    groundTint: SEASON_PRESETS[currentResolved].groundTint.clone(),
    skyTint: SEASON_PRESETS[currentResolved].skyTint.clone(),
    skyWarmth: SEASON_PRESETS[currentResolved].skyWarmth,
    canopyScale: SEASON_PRESETS[currentResolved].canopyScale,
    windStrength: SEASON_PRESETS[currentResolved].windStrength,
    leafFallWeight: SEASON_PRESETS[currentResolved].leafFallWeight,
  };

  // Falling autumn leaves particle buffer
  const maxLeaves = CAMPUS_3D_TUNING.particles.autumnLeavesHigh;
  const leafPos = new Float32Array(maxLeaves * 3);
  const leafColors = new Float32Array(maxLeaves * 3);
  const leafSeeds = new Float32Array(maxLeaves);
  const leafPalette = [
    new THREE.Color('#d97706'),
    new THREE.Color('#b45309'),
    new THREE.Color('#eab308'),
    new THREE.Color('#c2410c'),
  ];
  for (let i = 0; i < maxLeaves; i++) {
    leafPos[i * 3] = (((i * 197) % 1000) / 1000 - 0.5) * 95;
    leafPos[i * 3 + 1] = (((i * 313) % 1000) / 1000) * 14 + 0.5;
    leafPos[i * 3 + 2] = (((i * 541) % 1000) / 1000 - 0.5) * 125 - 10;
    leafSeeds[i] = (i * 0.6180339) % 1;
    const c = leafPalette[i % leafPalette.length];
    leafColors[i * 3] = c.r;
    leafColors[i * 3 + 1] = c.g;
    leafColors[i * 3 + 2] = c.b;
  }

  const leafGeo = new THREE.BufferGeometry();
  const posAttr = new THREE.BufferAttribute(leafPos, 3);
  leafGeo.setAttribute('position', posAttr);
  leafGeo.setAttribute('color', new THREE.BufferAttribute(leafColors, 3));
  const leafTex = createLeafSpriteTexture();
  const leafMat = new THREE.PointsMaterial({
    size: 0.68,
    map: leafTex,
    alphaTest: 0.15,
    vertexColors: true,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const leavesPoints = new THREE.Points(leafGeo, leafMat);
  leavesPoints.visible = false;
  leavesPoints.frustumCulled = false;
  group.add(leavesPoints);

  const _tmpColor = new THREE.Color();
  let lastAppliedScale = -1;
  let forceColorSync = true;

  const update = (
    dt: number,
    elapsedSec: number,
    mode: SeasonMode,
    canopies: THREE.InstancedMesh,
    lowQuality: boolean,
  ): SeasonVisualState => {
    const nextResolved = resolveEffectiveSeason(mode);
    if (nextResolved !== currentResolved) {
      currentResolved = nextResolved;
      transitionProgress = 0;
      forceColorSync = true;
    }

    const target = SEASON_PRESETS[currentResolved];
    const blend = 1 - Math.exp(-3.2 * dt);

    if (transitionProgress < 1 || forceColorSync) {
      for (let c = 0; c < 3; c++) {
        curPalette.foliageColors[c].lerp(target.foliageColors[c], blend);
      }
      curPalette.lawnTint.lerp(target.lawnTint, blend);
      curPalette.groundTint.lerp(target.groundTint, blend);
      curPalette.skyTint.lerp(target.skyTint, blend);
      curPalette.skyWarmth = THREE.MathUtils.lerp(curPalette.skyWarmth, target.skyWarmth, blend);
      curPalette.canopyScale = THREE.MathUtils.lerp(curPalette.canopyScale, target.canopyScale, blend);
      curPalette.windStrength = THREE.MathUtils.lerp(curPalette.windStrength, target.windStrength, blend);
      curPalette.leafFallWeight = THREE.MathUtils.lerp(
        curPalette.leafFallWeight,
        target.leafFallWeight,
        blend,
      );

      for (let idx = 0; idx < treeCount; idx++) {
        const base = curPalette.foliageColors[idx % 3];
        // Slight organic variation per tree index
        _tmpColor.copy(base).offsetHSL(((idx % 7) - 3) * 0.004, 0, ((idx % 5) - 2) * 0.012);
        canopies.setColorAt(idx, _tmpColor);
      }
      if (canopies.instanceColor) canopies.instanceColor.needsUpdate = true;

      transitionProgress = Math.min(1, transitionProgress + dt * 0.85);
      if (transitionProgress >= 0.995) {
        forceColorSync = false;
      }
    }

    const activeLeafCount = lowQuality
      ? CAMPUS_3D_TUNING.particles.autumnLeavesLow
      : CAMPUS_3D_TUNING.particles.autumnLeavesHigh;
    leafGeo.setDrawRange(0, activeLeafCount);

    const showLeaves = curPalette.leafFallWeight > 0.05 && !lowQuality;
    leavesPoints.visible = showLeaves;
    leafMat.opacity = THREE.MathUtils.clamp(curPalette.leafFallWeight * 0.9, 0, 0.9);

    if (showLeaves) {
      const arr = posAttr.array as Float32Array;
      for (let i = 0; i < activeLeafCount; i++) {
        const idx3 = i * 3;
        const seed = leafSeeds[i];
        arr[idx3] += Math.sin(elapsedSec * 1.4 + seed * 12) * dt * 1.2 + dt * 0.45;
        arr[idx3 + 1] -= dt * (1.1 + seed * 0.9);
        arr[idx3 + 2] += Math.cos(elapsedSec * 1.1 + seed * 10) * dt * 0.7;
        if (arr[idx3 + 1] < 0.15) {
          arr[idx3 + 1] = 12 + seed * 4;
          arr[idx3] = ((seed * 97 - Math.floor(seed * 97)) - 0.5) * 95;
        }
      }
      posAttr.needsUpdate = true;
    }

    const scaleChanged = Math.abs(lastAppliedScale - curPalette.canopyScale) > 0.002;
    if (scaleChanged) {
      lastAppliedScale = curPalette.canopyScale;
    }

    return {
      resolved: currentResolved,
      lawnTint: curPalette.lawnTint,
      groundTint: curPalette.groundTint,
      skyTint: curPalette.skyTint,
      skyWarmth: curPalette.skyWarmth,
      canopyScale: curPalette.canopyScale,
      windStrength: curPalette.windStrength,
      isAnimating: showLeaves || transitionProgress < 0.99,
    };
  };

  return {
    group,
    update,
    dispose: () => {
      leafGeo.dispose();
      leafMat.dispose();
      leafTex.dispose();
    },
  };
}
