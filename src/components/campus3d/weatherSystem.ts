import * as THREE from 'three';
import { CAMPUS_3D_TUNING, type WeatherMode } from './types';

export interface WeatherVisualState {
  sunDim: number; // 0..1 darkening of sunlight
  fogDensityMultiplier: number; // 1..4
  fogColorPull: number; // contrast softening
  groundWetness: number; // 0..1 specular wet ground
  cloudOpacity: number;
  rainWeight: number;
  windBoost: number;
  isAnimating: boolean;
}

interface WeatherWeights {
  clear: number;
  cloudy: number;
  fog: number;
  rain: number;
}

export interface WeatherSystemHandle {
  group: THREE.Group;
  update: (
    dt: number,
    elapsedSec: number,
    mode: WeatherMode,
    skyColor: THREE.Color,
    nightFactor: number,
    lowQuality: boolean,
  ) => WeatherVisualState;
  dispose: () => void;
}

export function createWeatherSystem(): WeatherSystemHandle {
  const group = new THREE.Group();
  const weights: WeatherWeights = { clear: 1, cloudy: 0, fog: 0, rain: 0 };

  // 1) Soft Drifting Cloud Layer (instanced muted stylized puffs high above campus)
  const cloudCount = CAMPUS_3D_TUNING.particles.cloudCount;
  const puffGeo = new THREE.IcosahedronGeometry(1, 1);
  const cloudMat = new THREE.MeshStandardMaterial({
    color: 0xf4f7fb,
    roughness: 0.95,
    metalness: 0.0,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    fog: false,
  });

  // 3 puffs per cloud cluster = 48 instances
  const puffsPerCloud = 3;
  const cloudMesh = new THREE.InstancedMesh(puffGeo, cloudMat, cloudCount * puffsPerCloud);
  cloudMesh.frustumCulled = false;
  cloudMesh.renderOrder = 2;
  cloudMesh.visible = false;

  const cloudBases: Array<{ x: number; y: number; z: number; sx: number; sy: number; sz: number; speed: number }> = [];
  for (let i = 0; i < cloudCount; i++) {
    cloudBases.push({
      x: (((i * 211) % 180) - 90),
      y: 44 + (i % 4) * 4.5,
      z: (((i * 347) % 170) - 95),
      sx: 7.5 + (i % 5) * 2.1,
      sy: 2.1 + (i % 3) * 0.65,
      sz: 5.2 + (i % 4) * 1.4,
      speed: 1.4 + (i % 5) * 0.35,
    });
  }
  group.add(cloudMesh);

  // 2) GPU Particle Rain Streaks (LineSegments for clean directional streaks)
  const maxDrops = CAMPUS_3D_TUNING.particles.rainCountHigh;
  const rainPositions = new Float32Array(maxDrops * 6); // 2 vertices per streak
  const rainSeeds = new Float32Array(maxDrops);
  for (let i = 0; i < maxDrops; i++) {
    const rx = (((i * 337) % 1000) / 1000 - 0.5) * 125;
    const ry = (((i * 613) % 1000) / 1000) * 44;
    const rz = (((i * 829) % 1000) / 1000 - 0.5) * 145 - 8;
    rainPositions[i * 6] = rx;
    rainPositions[i * 6 + 1] = ry;
    rainPositions[i * 6 + 2] = rz;
    rainPositions[i * 6 + 3] = rx - 0.14;
    rainPositions[i * 6 + 4] = ry + 1.35;
    rainPositions[i * 6 + 5] = rz - 0.08;
    rainSeeds[i] = 0.8 + (((i * 97) % 100) / 100) * 0.45;
  }
  const rainGeo = new THREE.BufferGeometry();
  const rainPosAttr = new THREE.BufferAttribute(rainPositions, 3);
  rainGeo.setAttribute('position', rainPosAttr);
  const rainMat = new THREE.LineBasicMaterial({
    color: 0xcbe4f8,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const rainLines = new THREE.LineSegments(rainGeo, rainMat);
  rainLines.visible = false;
  rainLines.frustumCulled = false;
  group.add(rainLines);

  // 3) Ground Raindrop Ripple Shader Overlay (animated procedural circular ripples across roads & courts)
  const rippleGeo = new THREE.PlaneGeometry(180, 180);
  const rippleMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uIntensity: { value: 0 },
      uTint: { value: new THREE.Color('#c7e6f5') },
    },
    vertexShader: `
      varying vec2 vWorldXZ;
      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldXZ = worldPos.xz;
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uIntensity;
      uniform vec3 uTint;
      varying vec2 vWorldXZ;

      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      void main() {
        if (uIntensity < 0.02) discard;
        vec2 uv = vWorldXZ * 0.42;
        vec2 id = floor(uv);
        vec2 gv = fract(uv) - 0.5;

        float ringAcc = 0.0;
        for (int y = -1; y <= 1; y++) {
          for (int x = -1; x <= 1; x++) {
            vec2 offs = vec2(float(x), float(y));
            vec2 cell = id + offs;
            float n = hash21(cell);
            float t = fract(uTime * 1.15 + n * 5.0);
            vec2 center = offs + vec2(n - 0.5, fract(n * 17.3) - 0.5) * 0.6;
            float d = length(gv - center);
            float radius = t * 0.46;
            float ring = smoothstep(0.035, 0.0, abs(d - radius)) * (1.0 - t);
            ringAcc += ring;
          }
        }

        float distFade = 1.0 - smoothstep(45.0, 88.0, length(vWorldXZ));
        float alpha = clamp(ringAcc * 0.36 * uIntensity * distFade, 0.0, 0.42);
        gl_FragColor = vec4(uTint, alpha);
      }
    `,
  });
  const ripplePlane = new THREE.Mesh(rippleGeo, rippleMat);
  ripplePlane.rotation.x = -Math.PI / 2;
  ripplePlane.position.y = 0.04;
  ripplePlane.visible = false;
  ripplePlane.renderOrder = 1;
  group.add(ripplePlane);

  const _dummyPos = new THREE.Vector3();
  const _dummyQuat = new THREE.Quaternion();
  const _dummyScale = new THREE.Vector3();
  const _dummyMat = new THREE.Matrix4();
  const _cloudTint = new THREE.Color();

  const update = (
    dt: number,
    elapsedSec: number,
    mode: WeatherMode,
    skyColor: THREE.Color,
    nightFactor: number,
    lowQuality: boolean,
  ): WeatherVisualState => {
    const step = 1 - Math.exp(-(dt / (CAMPUS_3D_TUNING.speeds.weatherCrossfadeSec * 0.35)));
    const targetClear = mode === 'clear' ? 1 : 0;
    const targetCloudy = mode === 'cloudy' ? 1 : 0;
    const targetFog = mode === 'fog' ? 1 : 0;
    const targetRain = mode === 'rain' ? 1 : 0;

    weights.clear = THREE.MathUtils.lerp(weights.clear, targetClear, step);
    weights.cloudy = THREE.MathUtils.lerp(weights.cloudy, targetCloudy, step);
    weights.fog = THREE.MathUtils.lerp(weights.fog, targetFog, step);
    weights.rain = THREE.MathUtils.lerp(weights.rain, targetRain, step);

    const cloudStrength = THREE.MathUtils.clamp(weights.cloudy * 0.92 + weights.rain * 0.85, 0, 1);
    const fogStrength = THREE.MathUtils.clamp(weights.fog, 0, 1);
    const rainStrength = THREE.MathUtils.clamp(weights.rain, 0, 1);

    // Clouds update
    cloudMesh.visible = cloudStrength > 0.03;
    if (cloudMesh.visible) {
      cloudMat.opacity = cloudStrength * (0.48 + 0.14 * (1 - nightFactor));
      _cloudTint
        .set(nightFactor > 0.5 ? '#263956' : '#f1f5f9')
        .lerp(skyColor, 0.25)
        .multiplyScalar(1 - rainStrength * 0.22);
      cloudMat.color.copy(_cloudTint);

      for (let i = 0; i < cloudCount; i++) {
        const b = cloudBases[i];
        const x = (((b.x + elapsedSec * b.speed + 110) % 220) + 220) % 220 - 110;
        for (let p = 0; p < puffsPerCloud; p++) {
          const offsetX = (p - 1) * (b.sx * 0.52);
          const offsetZ = p === 1 ? 0 : (p === 0 ? -1.4 : 1.3);
          const puffMul = p === 1 ? 1.0 : 0.72;
          _dummyPos.set(x + offsetX, b.y + (p === 1 ? 0.6 : 0), b.z + offsetZ);
          _dummyQuat.identity();
          _dummyScale.set(b.sx * puffMul, b.sy * puffMul, b.sz * puffMul);
          _dummyMat.compose(_dummyPos, _dummyQuat, _dummyScale);
          cloudMesh.setMatrixAt(i * puffsPerCloud + p, _dummyMat);
        }
      }
      cloudMesh.instanceMatrix.needsUpdate = true;
    }

    // Rain particle update
    const activeDrops = lowQuality
      ? CAMPUS_3D_TUNING.particles.rainCountLow
      : CAMPUS_3D_TUNING.particles.rainCountHigh;
    rainGeo.setDrawRange(0, activeDrops * 2);

    rainLines.visible = rainStrength > 0.03;
    rainMat.opacity = THREE.MathUtils.clamp(rainStrength * 0.58, 0, 0.62);
    if (rainLines.visible) {
      const arr = rainPosAttr.array as Float32Array;
      const fallSpeed = 34;
      for (let i = 0; i < activeDrops; i++) {
        const idx6 = i * 6;
        const speed = fallSpeed * rainSeeds[i];
        arr[idx6 + 1] -= speed * dt;
        arr[idx6 + 4] -= speed * dt;
        arr[idx6] -= dt * 2.2;
        arr[idx6 + 3] -= dt * 2.2;
        if (arr[idx6 + 1] < 0) {
          const resetY = 38 + (i % 7) * 1.4;
          const resetX = (((i * 337) % 1000) / 1000 - 0.5) * 125;
          arr[idx6] = resetX;
          arr[idx6 + 1] = resetY;
          arr[idx6 + 3] = resetX - 0.14;
          arr[idx6 + 4] = resetY + 1.35;
        }
      }
      rainPosAttr.needsUpdate = true;
    }

    // Raindrop ripple plane update
    ripplePlane.visible = rainStrength > 0.05 && !lowQuality;
    rippleMat.uniforms.uTime.value = elapsedSec;
    rippleMat.uniforms.uIntensity.value = rainStrength;
    rippleMat.uniforms.uTint.value.copy(skyColor).lerp(new THREE.Color('#dbeafe'), 0.65);

    const sunDim = THREE.MathUtils.clamp(
      weights.cloudy * 0.45 + weights.fog * 0.55 + weights.rain * 0.72,
      0,
      0.85,
    );
    const fogDensityMultiplier =
      1 + weights.cloudy * 0.35 + weights.rain * 1.15 + weights.fog * 3.2;
    const isTransitioning =
      Math.abs(weights.clear - targetClear) > 0.015 ||
      Math.abs(weights.cloudy - targetCloudy) > 0.015 ||
      Math.abs(weights.fog - targetFog) > 0.015 ||
      Math.abs(weights.rain - targetRain) > 0.015;

    return {
      sunDim,
      fogDensityMultiplier,
      fogColorPull: fogStrength * 0.75 + rainStrength * 0.25,
      groundWetness: rainStrength,
      cloudOpacity: cloudStrength,
      rainWeight: rainStrength,
      windBoost: rainStrength * 0.75 + cloudStrength * 0.2,
      isAnimating: isTransitioning || cloudMesh.visible || rainLines.visible,
    };
  };

  return {
    group,
    update,
    dispose: () => {
      puffGeo.dispose();
      cloudMat.dispose();
      rainGeo.dispose();
      rainMat.dispose();
      rippleGeo.dispose();
      rippleMat.dispose();
    },
  };
}
