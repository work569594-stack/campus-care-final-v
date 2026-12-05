import * as THREE from 'three';

export type WeatherMode = 'clear' | 'cloudy' | 'fog' | 'rain';
export type SeasonMode = 'auto' | 'summer' | 'monsoon' | 'autumn' | 'winter';
export type ResolvedSeason = 'summer' | 'monsoon' | 'autumn' | 'winter';
export type TimePresetId = 'sunrise' | 'noon' | 'golden' | 'sunset' | 'night';

export interface CampusEnvironmentState {
  /** Decimal hours 0..24 */
  timeHours: number;
  /** Sync continuously to local wall clock */
  liveTime: boolean;
  weather: WeatherMode;
  season: SeasonMode;
  livingScene: boolean;
  lockAngle: boolean;
}

export interface TimePresetDef {
  id: TimePresetId;
  label: string;
  hours: number;
}

export const TIME_PRESETS: TimePresetDef[] = [
  { id: 'sunrise', label: 'Sunrise', hours: 6.25 },
  { id: 'noon', label: 'Noon', hours: 12.5 },
  { id: 'golden', label: 'Golden', hours: 17.35 },
  { id: 'sunset', label: 'Sunset', hours: 18.45 },
  { id: 'night', label: 'Night', hours: 22.0 },
];

/** MITS Gwalior geographic coordinates (used for solar/lunar elevation & azimuth) */
export const MITS_GEO = {
  latDeg: 26.2311,
  lonDeg: 78.2056,
} as const;

/**
 * Centralized tuning constants for colors, speeds, and particle counts.
 * Adjusting values here updates atmosphere, living agents, and GPU budgets consistently.
 */
export const CAMPUS_3D_TUNING = {
  colors: {
    tealAccent: '#0f6b5c',
    warmBuilding: '#ede5d5',
    modernBuilding: '#ebe7dc',
    hostelBuilding: '#ead8c9',
    roadSurface: '#76808c',
    waterDeep: '#0e5a6f',
    waterShallow: '#28899c',
  },
  speeds: {
    timeLerpRate: 5.5,
    weatherCrossfadeSec: 1.5,
    vehicleMinSpeed: 4.2,
    vehicleMaxSpeed: 7.4,
    pedestrianSpeed: 1.55,
    cyclistSpeed: 3.1,
    birdSpeed: 5.2,
    windBaseSway: 0.45,
  },
  particles: {
    rainCountHigh: 2200,
    rainCountLow: 850,
    autumnLeavesHigh: 260,
    autumnLeavesLow: 90,
    starCount: 720,
    cloudCount: 16,
    vehicleCount: 14,
    pedestrianCount: 22,
    cyclistCount: 6,
    birdFlockCount: 18,
  },
  performance: {
    fpsFallbackThreshold: 30,
    fpsSampleFrames: 45,
  },
} as const;

export function resolveSeasonFromDate(date = new Date()): ResolvedSeason {
  const month = date.getMonth() + 1; // 1..12 (North/Central India Gwalior seasons)
  if (month >= 3 && month <= 6) return 'summer';
  if (month >= 7 && month <= 9) return 'monsoon';
  if (month >= 10 && month <= 11) return 'autumn';
  return 'winter';
}

export function resolveEffectiveSeason(mode: SeasonMode, date = new Date()): ResolvedSeason {
  return mode === 'auto' ? resolveSeasonFromDate(date) : mode;
}

export function formatTimeHours(hours: number): string {
  const wrapped = ((hours % 24) + 24) % 24;
  const h = Math.floor(wrapped);
  const m = Math.floor((wrapped - h) * 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function getLocalDecimalHours(date = new Date()): number {
  return date.getHours() + date.getMinutes() / 60 + date.getSeconds() / 3600;
}

export interface SkyLightingSnapshot {
  sunDir: THREE.Vector3;
  moonDir: THREE.Vector3;
  sunElevationDeg: number;
  isNight: boolean;
  nightFactor: number; // 0 = full day, 1 = deep night
  twilightFactor: number; // peaks around sunrise/sunset
  sunColor: THREE.Color;
  sunIntensity: number;
  hemiSky: THREE.Color;
  hemiGround: THREE.Color;
  hemiIntensity: number;
  fillColor: THREE.Color;
  fillIntensity: number;
  zenithColor: THREE.Color;
  horizonColor: THREE.Color;
  fogColor: THREE.Color;
  fogDensity: number;
  windowGlow: number;
  lampIntensity: number;
  exposure: number;
  bloomStrength: number;
}
