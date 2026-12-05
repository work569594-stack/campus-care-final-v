import * as THREE from 'three';
import { CAMPUS_3D_TUNING, MITS_GEO, type SkyLightingSnapshot } from './types';

interface SkyKey {
  zenith: THREE.Color;
  horizon: THREE.Color;
  fog: THREE.Color;
  sun: THREE.Color;
  hemiSky: THREE.Color;
  hemiGround: THREE.Color;
  fill: THREE.Color;
}

const NIGHT_KEY: SkyKey = {
  zenith: new THREE.Color('#071226'),
  horizon: new THREE.Color('#132443'),
  fog: new THREE.Color('#0f1d36'),
  sun: new THREE.Color('#9db9e8'),
  hemiSky: new THREE.Color('#284472'),
  hemiGround: new THREE.Color('#0d1626'),
  fill: new THREE.Color('#476ba8'),
};

const DAWN_KEY: SkyKey = {
  zenith: new THREE.Color('#35527c'),
  horizon: new THREE.Color('#f4a97b'),
  fog: new THREE.Color('#d7a58d'),
  sun: new THREE.Color('#ffb574'),
  hemiSky: new THREE.Color('#f6b78f'),
  hemiGround: new THREE.Color('#3f4c3d'),
  fill: new THREE.Color('#88a8d8'),
};

const GOLDEN_KEY: SkyKey = {
  zenith: new THREE.Color('#386996'),
  horizon: new THREE.Color('#f0bd88'),
  fog: new THREE.Color('#d8b896'),
  sun: new THREE.Color('#ffc478'),
  hemiSky: new THREE.Color('#f8cda0'),
  hemiGround: new THREE.Color('#44543d'),
  fill: new THREE.Color('#9ec4e8'),
};

const DAY_KEY: SkyKey = {
  zenith: new THREE.Color('#5a98c8'),
  horizon: new THREE.Color('#c8e1ef'),
  fog: new THREE.Color('#bad5e6'),
  sun: new THREE.Color('#fff5e4'),
  hemiSky: new THREE.Color('#dff1ff'),
  hemiGround: new THREE.Color('#3f6142'),
  fill: new THREE.Color('#b6dcf6'),
};

const _tmpSunPos = new THREE.Vector3();
const _tmpColor = new THREE.Color();

/**
 * Computes solar and lunar direction vectors from local decimal hours (0..24)
 * using MITS Gwalior's latitude & approximate solar declination.
 */
export function computeSolarAndLunarPositions(
  timeHours: number,
  date = new Date(),
): { sunDir: THREE.Vector3; moonDir: THREE.Vector3; sunElevRad: number } {
  const latRad = THREE.MathUtils.degToRad(MITS_GEO.latDeg);
  const startOfYear = new Date(date.getFullYear(), 0, 1);
  const dayOfYear = Math.max(
    1,
    Math.floor((date.getTime() - startOfYear.getTime()) / 86_400_000) + 1,
  );
  // Solar declination approximation
  const declRad = THREE.MathUtils.degToRad(
    23.44 * Math.sin(((2 * Math.PI) / 365) * (dayOfYear - 81)),
  );
  // Equation of time / longitude offset around IST 82.5°E -> Gwalior 78.2°E (~-17 min)
  const solarHours = timeHours - (82.5 - MITS_GEO.lonDeg) / 15;
  const hourAngle = THREE.MathUtils.degToRad((solarHours - 12) * 15);

  const sinElev =
    Math.sin(latRad) * Math.sin(declRad) +
    Math.cos(latRad) * Math.cos(declRad) * Math.cos(hourAngle);
  const sunElevRad = Math.asin(THREE.MathUtils.clamp(sinElev, -1, 1));

  const cosElev = Math.max(Math.cos(sunElevRad), 0.0001);
  const cosAz =
    (Math.sin(declRad) - Math.sin(latRad) * sinElev) / (Math.cos(latRad) * cosElev);
  let azRad = Math.acos(THREE.MathUtils.clamp(cosAz, -1, 1));
  if (Math.sin(hourAngle) > 0) azRad = Math.PI * 2 - azRad;

  // Map geographic azimuth (0=North/-Z, East=+X, South=+Z, West=-X)
  const horiz = Math.cos(sunElevRad);
  const sx = Math.sin(azRad) * horiz;
  const sy = Math.sin(sunElevRad);
  const sz = -Math.cos(azRad) * horiz;
  const sunDir = new THREE.Vector3(sx, sy, sz).normalize();

  // Moon tracks roughly opposite solar arc with slight orbital tilt so it stays clearly visible at night
  const moonAngle = hourAngle + Math.PI + 0.28;
  const moonElev = Math.asin(
    THREE.MathUtils.clamp(
      Math.sin(latRad) * Math.sin(-declRad * 0.5) +
        Math.cos(latRad) * Math.cos(-declRad * 0.5) * Math.cos(moonAngle),
      -1,
      1,
    ),
  );
  const moonHoriz = Math.cos(moonElev);
  const moonDir = new THREE.Vector3(
    -Math.sin(moonAngle) * moonHoriz,
    Math.sin(moonElev),
    Math.cos(moonAngle) * moonHoriz,
  ).normalize();

  return { sunDir, moonDir, sunElevRad };
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = THREE.MathUtils.clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

export function evaluateSkySnapshot(timeHours: number, date = new Date()): SkyLightingSnapshot {
  const { sunDir, moonDir, sunElevRad } = computeSolarAndLunarPositions(timeHours, date);
  const sunElevDeg = THREE.MathUtils.radToDeg(sunElevRad);

  const dayWeight = smoothstep(-3, 18, sunElevDeg);
  const highNoonWeight = smoothstep(10, 42, sunElevDeg);
  const twilightFactor =
    smoothstep(-8, 2, sunElevDeg) * (1 - smoothstep(4, 22, sunElevDeg));
  const nightFactor = 1 - smoothstep(-8, 4, sunElevDeg);
  const isMorning = timeHours < 12;

  const warmKey = isMorning ? DAWN_KEY : GOLDEN_KEY;

  const zenithColor = new THREE.Color()
    .copy(NIGHT_KEY.zenith)
    .lerp(warmKey.zenith, twilightFactor)
    .lerp(DAY_KEY.zenith, dayWeight * (0.45 + 0.55 * highNoonWeight));
  const horizonColor = new THREE.Color()
    .copy(NIGHT_KEY.horizon)
    .lerp(warmKey.horizon, twilightFactor)
    .lerp(DAY_KEY.horizon, highNoonWeight);
  const fogColor = new THREE.Color()
    .copy(NIGHT_KEY.fog)
    .lerp(warmKey.fog, twilightFactor * 0.9)
    .lerp(DAY_KEY.fog, highNoonWeight);
  const sunColor = new THREE.Color()
    .copy(NIGHT_KEY.sun)
    .lerp(warmKey.sun, smoothstep(-4, 6, sunElevDeg))
    .lerp(DAY_KEY.sun, highNoonWeight);
  const hemiSky = new THREE.Color()
    .copy(NIGHT_KEY.hemiSky)
    .lerp(warmKey.hemiSky, twilightFactor)
    .lerp(DAY_KEY.hemiSky, highNoonWeight);
  const hemiGround = new THREE.Color()
    .copy(NIGHT_KEY.hemiGround)
    .lerp(warmKey.hemiGround, twilightFactor)
    .lerp(DAY_KEY.hemiGround, dayWeight);
  const fillColor = new THREE.Color()
    .copy(NIGHT_KEY.fill)
    .lerp(warmKey.fill, twilightFactor)
    .lerp(DAY_KEY.fill, highNoonWeight);

  // Directional light follows sun during day, switches gently to moon overhead at night
  const moonElevWeight = THREE.MathUtils.clamp(moonDir.y, 0.12, 1);
  const dirVec = sunElevDeg > -2 ? sunDir : moonDir;
  _tmpSunPos.copy(dirVec);
  // Keep minimum grazing shadow angle during low sun/moon so shadows remain well-defined
  if (_tmpSunPos.y < 0.14) {
    _tmpSunPos.y = 0.14;
    _tmpSunPos.normalize();
  }

  const sunIntensity =
    THREE.MathUtils.lerp(0.55 * moonElevWeight + 0.25, 2.35, dayWeight) *
    (0.72 + 0.28 * highNoonWeight);
  const hemiIntensity = THREE.MathUtils.lerp(0.62, 1.18, dayWeight);
  const fillIntensity = THREE.MathUtils.lerp(0.4, 0.52, dayWeight);

  const windowGlow = smoothstep(5, -5, sunElevDeg);
  const lampIntensity = smoothstep(4, -4, sunElevDeg);
  const exposure = THREE.MathUtils.lerp(0.95, 1.06, dayWeight);
  const bloomStrength = THREE.MathUtils.lerp(0.05, 0.42, nightFactor);

  return {
    sunDir: _tmpSunPos.clone(),
    moonDir,
    sunElevRad,
    sunElevationDeg: sunElevDeg,
    isNight: nightFactor > 0.5,
    nightFactor,
    twilightFactor,
    sunColor,
    sunIntensity,
    hemiSky,
    hemiGround,
    hemiIntensity,
    fillColor,
    fillIntensity,
    zenithColor,
    horizonColor,
    fogColor,
    fogDensity: THREE.MathUtils.lerp(0.0044, 0.0024, dayWeight),
    windowGlow,
    lampIntensity,
    exposure,
    bloomStrength,
  } as SkyLightingSnapshot & { sunElevRad: number };
}

export interface SkySystemHandle {
  group: THREE.Group;
  update: (
    dt: number,
    targetTimeHours: number,
    weatherDim: number,
    seasonTint: THREE.Color,
    seasonWarmth: number,
    rainMist: number,
  ) => SkyLightingSnapshot;
  getCurrentTimeHours: () => number;
  setImmediateTimeHours: (hours: number) => void;
  dispose: () => void;
}

export function createSkySystem(initialTimeHours: number): SkySystemHandle {
  const group = new THREE.Group();
  let smoothedHours = initialTimeHours;

  // Procedural Sky Dome shader
  const skyGeo = new THREE.SphereGeometry(265, 32, 20);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uZenith: { value: new THREE.Color('#5a98c8') },
      uHorizon: { value: new THREE.Color('#c8e1ef') },
      uSunDir: { value: new THREE.Vector3(0.4, 0.8, 0.4) },
      uSunColor: { value: new THREE.Color('#fff5e4') },
      uSunVisible: { value: 1.0 },
      uMoonDir: { value: new THREE.Vector3(-0.4, 0.5, -0.4) },
      uMoonVisible: { value: 0.0 },
      uHazeMix: { value: 0.0 },
    },
    vertexShader: `
      varying vec3 vWorldDir;
      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: `
      uniform vec3 uZenith;
      uniform vec3 uHorizon;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform float uSunVisible;
      uniform vec3 uMoonDir;
      uniform float uMoonVisible;
      uniform float uHazeMix;
      varying vec3 vWorldDir;

      void main() {
        vec3 dir = normalize(vWorldDir);
        float h = clamp(dir.y, 0.0, 1.0);
        float grad = pow(h, 0.55);
        vec3 sky = mix(uHorizon, uZenith, grad);

        // Soft horizon haze blend during cloudy/fog/rain states
        sky = mix(sky, uHorizon * 0.92 + vec3(0.05), uHazeMix * (1.0 - smoothstep(0.0, 0.55, h)));

        // Solar halo & crisp disc
        float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
        float sunGlow = pow(sunDot, 16.0) * 0.35 * uSunVisible;
        float sunDisc = smoothstep(0.9986, 0.9994, sunDot) * uSunVisible;
        sky += uSunColor * (sunGlow + sunDisc * 1.45);

        // Lunar disc & soft cool halo at night
        float moonDot = max(dot(dir, normalize(uMoonDir)), 0.0);
        float moonGlow = pow(moonDot, 48.0) * 0.25 * uMoonVisible;
        float moonDisc = smoothstep(0.9991, 0.9996, moonDot) * uMoonVisible;
        sky += vec3(0.84, 0.91, 1.0) * (moonGlow + moonDisc * 1.25);

        gl_FragColor = vec4(sky, 1.0);
      }
    `,
  });
  const skyDome = new THREE.Mesh(skyGeo, skyMat);
  skyDome.frustumCulled = false;
  skyDome.renderOrder = -10;
  group.add(skyDome);

  // Starfield dome (fades in smoothly during twilight -> night)
  const starCount = CAMPUS_3D_TUNING.particles.starCount;
  const starPositions = new Float32Array(starCount * 3);
  const starColors = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount; i++) {
    // Deterministic Fibonacci hemisphere distribution
    const u = ((i * 73) % 997) / 997;
    const v = ((i * 197) % 991) / 991;
    const theta = u * Math.PI * 2;
    const phi = Math.acos(0.08 + v * 0.92); // upper hemisphere
    const r = 240;
    starPositions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    starPositions[i * 3 + 1] = r * Math.cos(phi);
    starPositions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);

    const tint = i % 5 === 0 ? 0.85 : 1.0;
    starColors[i * 3] = tint;
    starColors[i * 3 + 1] = tint * 0.96;
    starColors[i * 3 + 2] = 1.0;
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
  starGeo.setAttribute('color', new THREE.BufferAttribute(starColors, 3));
  const starMat = new THREE.PointsMaterial({
    size: 1.45,
    sizeAttenuation: true,
    vertexColors: true,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    fog: false,
  });
  const stars = new THREE.Points(starGeo, starMat);
  stars.frustumCulled = false;
  stars.renderOrder = -9;
  group.add(stars);

  const update = (
    dt: number,
    targetTimeHours: number,
    weatherDim: number,
    seasonTint: THREE.Color,
    seasonWarmth: number,
    rainMist: number,
  ): SkyLightingSnapshot => {
    // Smooth wrap-aware hour interpolation (no sudden jumps)
    let diff = targetTimeHours - smoothedHours;
    if (diff > 12) diff -= 24;
    if (diff < -12) diff += 24;
    const step = 1 - Math.exp(-CAMPUS_3D_TUNING.speeds.timeLerpRate * dt);
    smoothedHours = ((smoothedHours + diff * step) % 24 + 24) % 24;

    const snap = evaluateSkySnapshot(smoothedHours);

    // Subtle seasonal warmth + overcast/fog desaturation
    const overcastDesat = THREE.MathUtils.clamp(weatherDim * 0.55 + rainMist * 0.35, 0, 0.78);
    _tmpColor.set('#93a4b5');

    snap.zenithColor.lerp(seasonTint, seasonWarmth * 0.14).lerp(_tmpColor, overcastDesat * 0.5);
    snap.horizonColor.lerp(seasonTint, seasonWarmth * 0.18).lerp(_tmpColor, overcastDesat * 0.65);
    snap.fogColor.lerp(seasonTint, seasonWarmth * 0.14).lerp(_tmpColor, overcastDesat * 0.72);

    snap.sunIntensity *= 1 - weatherDim * 0.58;
    snap.hemiIntensity *= 1 - weatherDim * 0.18;

    skyMat.uniforms.uZenith.value.copy(snap.zenithColor);
    skyMat.uniforms.uHorizon.value.copy(snap.horizonColor);
    skyMat.uniforms.uSunDir.value.copy(snap.sunDir);
    skyMat.uniforms.uSunColor.value.copy(snap.sunColor);
    skyMat.uniforms.uSunVisible.value =
      THREE.MathUtils.clamp(1 - weatherDim * 0.85, 0.08, 1) *
      smoothstep(-3, 5, snap.sunElevationDeg);
    skyMat.uniforms.uMoonDir.value.copy(snap.moonDir);
    skyMat.uniforms.uMoonVisible.value =
      snap.nightFactor * (1 - weatherDim * 0.75) * (snap.moonDir.y > 0.02 ? 1 : 0);
    skyMat.uniforms.uHazeMix.value = THREE.MathUtils.clamp(weatherDim * 0.85 + rainMist * 0.5, 0, 1);

    starMat.opacity = THREE.MathUtils.clamp(
      snap.nightFactor * 0.92 * (1 - weatherDim * 0.9),
      0,
      0.92,
    );
    stars.visible = starMat.opacity > 0.02;

    return snap;
  };

  return {
    group,
    update,
    getCurrentTimeHours: () => smoothedHours,
    setImmediateTimeHours: (hours: number) => {
      smoothedHours = ((hours % 24) + 24) % 24;
    },
    dispose: () => {
      skyGeo.dispose();
      skyMat.dispose();
      starGeo.dispose();
      starMat.dispose();
    },
  };
}
