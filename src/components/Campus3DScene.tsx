import { useEffect, useMemo, useRef, useState, type MutableRefObject } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import {
  ChevronDown,
  ChevronUp,
  Compass,
  Flame,
  Layers,
  Moon,
  RotateCw,
  Sun,
} from 'lucide-react';
import {
  getMarkerStatusVisual,
  LANDMARK_BY_ID,
  MITS_LANDMARKS,
  resolveIssueLandmark,
  type MitsLandmark,
} from '@/src/lib/mitsCampusGeo';
import type { BuildingCategory, MapIssueMarker } from '@/src/types/campus';
import { createSkySystem } from './campus3d/skySystem';
import { createSeasonSystem } from './campus3d/seasonSystem';
import { createWeatherSystem } from './campus3d/weatherSystem';
import { createReflectiveWaterMaterial } from './campus3d/waterShader';
import { createLivingSceneSystem } from './campus3d/livingSceneSystem';
import {
  CAMPUS_3D_TUNING,
  getLocalDecimalHours,
  type CampusEnvironmentState,
} from './campus3d/types';

export interface CampusBuildingSelection {
  id: string;
  building: string;
  name: string;
  category: BuildingCategory;
  subtitle: string;
  facilities?: string[];
  sampleRoomId: string;
  matchedRoomIds?: string[];
}

export interface Campus3DControlApi {
  zoomIn: () => void;
  zoomOut: () => void;
  resetNorth: () => void;
  recenter: () => void;
  focusLandmark: (id: string) => void;
  focusCoords: (pos: [number, number, number], target: [number, number, number]) => void;
}

interface Campus3DSceneProps {
  compact?: boolean;
  openCountsByBuilding?: Record<string, number>;
  issues?: MapIssueMarker[];
  selectedLandmarkId?: string | null;
  selectedBuilding?: string | null;
  selectedIssueId?: string | null;
  activeCategory?: BuildingCategory | 'All';
  hotspotMode?: boolean;
  showResolvedMarkers?: boolean;
  focusLandmarkId?: string | null;
  hideTopHint?: boolean;
  hideCameraDock?: boolean;
  daylightMode?: boolean;
  environment?: CampusEnvironmentState;
  controlsApiRef?: MutableRefObject<Campus3DControlApi | null>;
  scrollProgressRef?: MutableRefObject<number>;
  onAzimuthChange?: (degrees: number) => void;
  onHoverChange?: (text: string | null) => void;
  onSelectBuilding?: (selection: CampusBuildingSelection) => void;
  onSelectIssue?: (marker: MapIssueMarker) => void;
  onToggleHotspotMode?: () => void;
}

interface CameraPreset {
  id: string;
  label: string;
  landmarkId?: string;
  pos: [number, number, number];
  target: [number, number, number];
}

const OVERVIEW_POS: [number, number, number] = [8, 70, 76];
const OVERVIEW_TARGET: [number, number, number] = [-3, 1, -12];

const CAMERA_PRESETS: CameraPreset[] = [
  { id: 'overview', label: 'MITS Overview', pos: OVERVIEW_POS, target: OVERVIEW_TARGET },
  {
    id: 'main',
    label: 'Main Building',
    landmarkId: 'main-building',
    pos: [15, 24, 37],
    target: [1.5, 2.0, 12.5],
  },
  {
    id: 'new-acad',
    label: 'New Academic',
    landmarkId: 'new-academic',
    pos: [12, 18, 16],
    target: [1.5, 2.2, -1.5],
  },
  {
    id: 'arch',
    label: 'Architecture Wing',
    landmarkId: 'arch-lt',
    pos: [34, 18, 11],
    target: [20.0, 2.0, -2.5],
  },
  {
    id: 'playground',
    label: 'Playground',
    landmarkId: 'playground',
    pos: [22, 26, -4],
    target: [6.0, 0.5, -25.5],
  },
  {
    id: 'hostels',
    label: 'Hostels',
    landmarkId: 'boys-hostel',
    pos: [12, 28, -34],
    target: [-14, 2, -52],
  },
  {
    id: 'courts',
    label: 'Courts & Gates',
    landmarkId: 'courts',
    pos: [36, 17, 46],
    target: [14, 1, 34],
  },
];

const _vec3 = new THREE.Vector3();
const _mat4 = new THREE.Matrix4();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3();
const _upAxis = new THREE.Vector3(0, 1, 0);

function toSelection(lm: MitsLandmark): CampusBuildingSelection {
  return {
    id: lm.id,
    building: lm.dbBuilding,
    name: lm.name,
    category: lm.category,
    subtitle: lm.description,
    facilities: lm.facilities,
    sampleRoomId: lm.sampleRoomId,
    matchedRoomIds: lm.matchedRoomIds,
  };
}

function createFacadeWindowTexture(
  baseHex: string,
  bandHex: string,
  glassHex: string,
  floors: number,
  cols: number,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 512, 256);

  const floorH = 256 / floors;
  const colW = 512 / cols;
  for (let f = 0; f < floors; f++) {
    const y0 = f * floorH;
    // Floor cornice ledge
    ctx.fillStyle = bandHex;
    ctx.fillRect(0, y0, 512, Math.max(4, floorH * 0.14));

    const winY = y0 + floorH * 0.24;
    const winH = floorH * 0.54;
    for (let c = 0; c < cols; c++) {
      const winX = c * colW + colW * 0.16;
      const winW = colW * 0.68;
      ctx.fillStyle = '#0F172A';
      ctx.fillRect(winX - 1, winY - 1, winW + 2, winH + 2);
      ctx.fillStyle = glassHex;
      ctx.fillRect(winX, winY, winW, winH);
      // Subtle top sky reflection inside window pane
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      ctx.fillRect(winX, winY, winW, winH * 0.35);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

function createFacadeEmissiveTexture(floors: number, cols: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, 512, 256);

  const floorH = 256 / floors;
  const colW = 512 / cols;
  for (let f = 0; f < floors; f++) {
    const y0 = f * floorH;
    const winY = y0 + floorH * 0.25;
    const winH = floorH * 0.52;
    for (let c = 0; c < cols; c++) {
      // Deterministic occupancy pattern (~65% lit windows at night for realistic variety)
      const litHash = ((f * 13 + c * 29 + 7) % 10);
      if (litHash < 3) continue;
      const winX = c * colW + colW * 0.17;
      const winW = colW * 0.66;
      ctx.fillStyle = litHash % 2 === 0 ? '#ffd88a' : '#ffe8b8';
      ctx.fillRect(winX, winY, winW, winH);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

function createLampPoolTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
  grad.addColorStop(0, 'rgba(254, 240, 138, 0.9)');
  grad.addColorStop(0.35, 'rgba(253, 224, 71, 0.42)');
  grad.addColorStop(1, 'rgba(253, 224, 71, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createCourtTexture(mode: 'basketball' | 'volleyball'): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 320;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = mode === 'basketball' ? '#B4532A' : '#1B5E4A';
  ctx.fillRect(0, 0, 512, 320);

  ctx.strokeStyle = 'rgba(248, 250, 252, 0.92)';
  ctx.lineWidth = 5;
  ctx.strokeRect(20, 20, 472, 280);

  ctx.beginPath();
  ctx.moveTo(256, 20);
  ctx.lineTo(256, 300);
  ctx.stroke();

  if (mode === 'basketball') {
    ctx.fillStyle = '#1E3A5F';
    ctx.fillRect(20, 108, 86, 104);
    ctx.fillRect(406, 108, 86, 104);
    ctx.strokeStyle = 'rgba(248, 250, 252, 0.9)';
    ctx.beginPath();
    ctx.arc(256, 160, 42, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeRect(20, 108, 86, 104);
    ctx.strokeRect(406, 108, 86, 104);
    ctx.beginPath();
    ctx.arc(46, 160, 96, -Math.PI / 2, Math.PI / 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(466, 160, 96, Math.PI / 2, (Math.PI * 3) / 2);
    ctx.stroke();
  } else {
    ctx.strokeStyle = 'rgba(248, 250, 252, 0.85)';
    ctx.beginPath();
    ctx.moveTo(180, 20);
    ctx.lineTo(180, 300);
    ctx.moveTo(332, 20);
    ctx.lineTo(332, 300);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createPlaygroundTexture(daylight: boolean): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 384;
  const ctx = canvas.getContext('2d')!;

  // Earth-and-grass athletic ground matching Google Maps satellite view
  ctx.fillStyle = daylight ? '#47653A' : '#0E291D';
  ctx.fillRect(0, 0, 512, 384);

  // Sandy compacted clay/earth center pitch & patchy turf
  const grad = ctx.createRadialGradient(256, 192, 24, 256, 192, 230);
  grad.addColorStop(0, daylight ? 'rgba(154, 132, 102, 0.85)' : 'rgba(60, 58, 48, 0.72)');
  grad.addColorStop(0.55, daylight ? 'rgba(128, 120, 86, 0.65)' : 'rgba(42, 54, 38, 0.55)');
  grad.addColorStop(1, daylight ? 'rgba(62, 98, 52, 0.25)' : 'rgba(14, 41, 29, 0.2)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 384);

  // Subtle organic earth patches
  for (let i = 0; i < 90; i++) {
    const px = ((i * 137) % 470) + 21;
    const py = ((i * 89) % 340) + 22;
    const rx = 10 + (i % 22);
    ctx.fillStyle =
      i % 2 === 0
        ? daylight
          ? 'rgba(72, 109, 58, 0.24)'
          : 'rgba(16, 185, 129, 0.08)'
        : daylight
          ? 'rgba(140, 118, 86, 0.22)'
          : 'rgba(120, 90, 55, 0.14)';
    ctx.beginPath();
    ctx.ellipse(px, py, rx, rx * 0.68, (i * 0.4) % Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }

  // Subtle athletics oval track outline
  ctx.strokeStyle = daylight ? 'rgba(162, 126, 90, 0.7)' : 'rgba(180, 120, 60, 0.45)';
  ctx.lineWidth = 18;
  ctx.beginPath();
  ctx.roundRect(36, 34, 440, 316, 136);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.42)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.roundRect(29, 27, 454, 330, 144);
  ctx.stroke();
  ctx.beginPath();
  ctx.roundRect(45, 43, 422, 298, 126);
  ctx.stroke();

  // Center cricket pitch rectangle
  ctx.fillStyle = daylight ? '#B9A482' : '#334155';
  ctx.fillRect(232, 178, 48, 28);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createCampusGroundTexture(daylight: boolean): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 2048;
  canvas.height = 2048;
  const ctx = canvas.getContext('2d')!;

  // Aerial satellite base tone (sunlit olive-earth & woodland terrain)
  ctx.fillStyle = daylight ? '#2B4A2B' : '#060A13';
  ctx.fillRect(0, 0, 2048, 2048);

  const wx = (x: number) => ((x + 95) / 190) * 2048;
  const wz = (z: number) => ((z + 95) / 190) * 2048;
  // Real MITS boundary tapers slightly inward NNW on the east (Jubilee Rd) and NNE on the west
  const eastJubileeX = (z: number) => 31.5 - ((46.5 - z) / 120.5) * 7.0;
  const westBorderX = (z: number) => -41.5 + ((46.5 - z) / 120.5) * 4.5;

  // Deterministic organic satellite ground variation (turf, soil, canopy shadows)
  for (let i = 0; i < 440; i++) {
    const px = ((i * 397) % 1980) + 34;
    const py = ((i * 571) % 1980) + 34;
    const rx = 28 + (i % 56);
    const ry = 20 + ((i * 3) % 44);
    ctx.fillStyle =
      i % 3 === 0
        ? daylight
          ? 'rgba(54, 92, 49, 0.32)'
          : 'rgba(13, 59, 46, 0.25)'
        : i % 3 === 1
          ? daylight
            ? 'rgba(30, 56, 30, 0.34)'
            : 'rgba(15, 23, 42, 0.35)'
          : daylight
            ? 'rgba(84, 92, 62, 0.2)'
            : 'rgba(30, 41, 59, 0.18)';
    ctx.beginPath();
    ctx.ellipse(px, py, rx, ry, (i * 0.5) % Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }

  // Surrounding urban Gwalior neighborhood ground blocks (kept cleanly outside trapezoidal borders)
  const drawSurroundingNeighborhood = (
    x1: number,
    z1: number,
    x2: number,
    z2: number,
    count: number,
  ) => {
    const px1 = wx(x1);
    const pz1 = wz(z1);
    const pw = wx(x2) - px1;
    const ph = wz(z2) - pz1;
    ctx.fillStyle = daylight ? 'rgba(62, 64, 58, 0.55)' : 'rgba(15, 23, 42, 0.62)';
    ctx.fillRect(px1, pz1, pw, ph);

    for (let i = 0; i < count; i++) {
      const bx = px1 + 12 + ((i * 173) % Math.max(20, pw - 42));
      const bz = pz1 + 12 + ((i * 131) % Math.max(20, ph - 36));
      const bw = 18 + (i % 24);
      const bh = 14 + ((i * 5) % 20);
      ctx.fillStyle = daylight
        ? i % 2 === 0
          ? 'rgba(148, 138, 124, 0.45)'
          : 'rgba(118, 114, 108, 0.4)'
        : 'rgba(30, 41, 59, 0.45)';
      ctx.fillRect(bx, bz, bw, bh);
    }
  };
  drawSurroundingNeighborhood(-92, 49, 92, 92, 46); // South across Racecourse Rd
  drawSurroundingNeighborhood(-92, -92, 92, -77, 42); // North across Indramani Nagar Marg
  drawSurroundingNeighborhood(34, -76, 92, 46, 36); // East across Jubilee Rd
  drawSurroundingNeighborhood(-92, -76, -44, 46, 36); // West Mela Ground / Residential

  // Dense dark-emerald northern woodland belt separating Girls Hostel & Boys Hostels
  ctx.fillStyle = daylight ? '#1F3B20' : 'rgba(6, 44, 34, 0.65)';
  ctx.beginPath();
  ctx.roundRect(wx(-38), wz(-74), wx(24) - wx(-38), wz(-35) - wz(-74), 26);
  ctx.fill();

  // Campus manicured lawn fields (Stage Ground, Statue Ground, Main Bldg Front Lawn, Golden Jubilee Garden)
  ctx.fillStyle = daylight ? '#386839' : 'rgba(13, 59, 46, 0.48)';
  ctx.beginPath();
  ctx.roundRect(wx(-8.5), wz(27.0), wx(13.0) - wx(-8.5), wz(42.5) - wz(27.0), 14); // Stage Ground
  ctx.fill();
  ctx.beginPath();
  ctx.roundRect(wx(-30.5), wz(26.5), wx(-14.0) - wx(-30.5), wz(43.0) - wz(26.5), 14); // Statue Ground
  ctx.fill();
  ctx.beginPath();
  ctx.roundRect(wx(-9.5), wz(21.2), wx(12.5) - wx(-9.5), wz(26.2) - wz(21.2), 10); // Main Bldg Front Lawns
  ctx.fill();
  ctx.beginPath();
  ctx.roundRect(wx(-7.0), wz(-8.4), wx(9.5) - wx(-7.0), wz(-3.2) - wz(-8.4), 10); // Golden Jubilee Garden
  ctx.fill();

  // Statue Ground subtle perimeter walkways & central monument frame
  ctx.strokeStyle = daylight ? '#C8C1B4' : '#334155';
  ctx.lineWidth = 4;
  ctx.strokeRect(wx(-29.2), wz(27.8), wx(-15.2) - wx(-29.2), wz(41.8) - wz(27.8));

  // East Diamond Jubilee Gate paved plaza (between Workshop/Garden & Architecture)
  ctx.fillStyle = daylight ? '#96938C' : '#1E293B';
  ctx.beginPath();
  ctx.roundRect(wx(8.8), wz(-13.8), wx(27.8) - wx(8.8), wz(-7.2) - wz(-13.8), 10);
  ctx.fill();

  // Google-Maps-style paved road ribbons & curbs
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const drawRoad = (pts: Array<[number, number]>, widthPx: number, roadColor: string) => {
    ctx.strokeStyle = roadColor;
    ctx.lineWidth = widthPx;
    ctx.beginPath();
    pts.forEach(([x, z], idx) => {
      if (idx === 0) ctx.moveTo(wx(x), wz(z));
      else ctx.lineTo(wx(x), wz(z));
    });
    ctx.stroke();
  };

  const mainAsphalt = daylight ? '#69727D' : '#182235';
  const roadEdge = daylight ? '#A8B1BC' : '#263449';
  const innerRoad = daylight ? '#7B8490' : '#141D2E';
  const laneColor = daylight ? 'rgba(248, 250, 252, 0.58)' : 'rgba(56, 189, 248, 0.34)';

  // Outer curbs for primary arterial & perimeter roads
  drawRoad([[-92, 46.5], [92, 46.5]], 54, roadEdge); // Racecourse Rd
  drawRoad([[-92, -74.0], [92, -74.0]], 40, roadEdge); // Indramani Nagar Marg
  drawRoad([[-12, 46.5], [-12, -36]], 34, roadEdge); // Main Campus Drive
  drawRoad([[eastJubileeX(46.5), 46.5], [eastJubileeX(-74.0), -74.0]], 38, roadEdge); // Angled East Jubilee Rd
  drawRoad([[westBorderX(46.5), 46.5], [westBorderX(-74.0), -74.0]], 18, roadEdge); // West Campus Perimeter Lane

  // 1) Racecourse Road & Mela Rd (South W-E arterial)
  drawRoad([[-92, 46.5], [92, 46.5]], 46, mainAsphalt);
  // 2) Indramani Nagar Marg (Far North W-E perimeter behind Boys Hostel No. 1)
  drawRoad([[-92, -74.0], [92, -74.0]], 32, mainAsphalt);
  // 3) East Perimeter / Jubilee Road (Gate No. 2 -> Diamond Jubilee Gate -> Indramani Nagar)
  drawRoad([[eastJubileeX(46.5), 46.5], [eastJubileeX(-74.0), -74.0]], 30, mainAsphalt);
  // 4) Main Campus Drive (MITS Main Gate -> N along x=-12 -> Woodland loop)
  drawRoad([[-12, 46.5], [-12, -38], [-15, -52]], 26, innerRoad);
  // 5) West Campus Cross-Avenue (West border -> Main Drive north of Dispensary/south of Workshop)
  drawRoad([[westBorderX(-14.8), -14.8], [-12, -14.8]], 22, innerRoad);
  // 6) Girls Hostel Rd spur (turns N at x=-23.5 up to z=-34, hooks E toward Playground NW)
  drawRoad([[-23.5, -14.8], [-23.5, -34.0], [-18.5, -34.0]], 18, innerRoad);
  // 7) Diamond Jubilee Gate Entrance Avenue (East plaza straight out to East Jubilee Rd)
  drawRoad([[9.5, -7.8], [eastJubileeX(-7.2), -7.2]], 22, innerRoad);
  // 8) Boys Hostel Northern Woodland Loop (far north of Playground & separated from Girls Hostel)
  drawRoad([[-15, -52], [-18, -64], [-6, -70], [8, -64], [5, -48], [-12, -38]], 17, innerRoad);
  drawRoad([[-6, -70], [-6, -74.0]], 17, innerRoad);
  // 9) Main Building South Drive + East Academic Spine (separating Main Bldg & Library/Mandir/Courts)
  drawRoad([[-12, 23.8], [15.5, 23.8], [eastJubileeX(23.8), 23.8]], 19, innerRoad);
  drawRoad([[14.6, 26.8], [14.6, -7.8]], 16, innerRoad);
  drawRoad([[2.6, 23.8], [2.6, 20.6]], 18, innerRoad);
  // 10) Stage Ground perimeter path & South-East Gate No. 2 drive
  drawRoad([[14.6, 26.8], [14.6, 42.2], [eastJubileeX(42.2), 42.2]], 15, innerRoad);
  drawRoad([[eastJubileeX(42.2), 42.2], [eastJubileeX(46.5), 46.5]], 16, innerRoad);
  // 11) West Campus Service Roads (North of Statue Ground & North of MBA/NCC Block)
  drawRoad([[westBorderX(25.2), 25.2], [-12, 25.2]], 16, innerRoad);
  drawRoad([[westBorderX(12.2), 12.2], [-12, 12.2]], 14, innerRoad);

  // Main Building Dual-Island Entrance Plaza (exact match to Main_GF.pdf front roundabout)
  ctx.fillStyle = daylight ? '#A8B1BC' : '#1E293B';
  ctx.beginPath();
  ctx.roundRect(wx(-2.2), wz(20.8), wx(7.4) - wx(-2.2), wz(24.8) - wz(20.8), 16);
  ctx.fill();
  ctx.fillStyle = daylight ? '#7B8490' : '#141D2E';
  ctx.beginPath();
  ctx.roundRect(wx(-1.8), wz(21.1), wx(7.0) - wx(-1.8), wz(24.5) - wz(21.1), 13);
  ctx.fill();
  ctx.fillStyle = daylight ? '#386839' : '#0D3B2E';
  ctx.fillRect(wx(-0.8), wz(22.1), wx(1.8) - wx(-0.8), wz(23.6) - wz(22.1));
  ctx.fillRect(wx(3.4), wz(22.1), wx(6.0) - wx(3.4), wz(23.6) - wz(22.1));

  // Subtle dashed centerlines on major roads
  ctx.setLineDash([14, 14]);
  drawRoad([[-92, 46.5], [92, 46.5]], 2.5, laneColor);
  drawRoad([[-92, -74.0], [92, -74.0]], 2, laneColor);
  drawRoad([[-12, 46.5], [-12, -14.8]], 2, laneColor);
  drawRoad([[westBorderX(-14.8), -14.8], [-12, -14.8]], 2, laneColor);
  drawRoad([[eastJubileeX(46.5), 46.5], [eastJubileeX(-74.0), -74.0]], 2, laneColor);
  ctx.setLineDash([]);

  // Parking Bays
  const drawParking = (px: number, pz: number, pw: number, pd: number) => {
    ctx.fillStyle = daylight ? '#5D6672' : '#172133';
    ctx.strokeStyle = 'rgba(248, 250, 252, 0.42)';
    ctx.lineWidth = 2;
    ctx.fillRect(wx(px), wz(pz), wx(px + pw) - wx(px), wz(pz + pd) - wz(pz));
    ctx.strokeRect(wx(px), wz(pz), wx(px + pw) - wx(px), wz(pz + pd) - wz(pz));
  };
  drawParking(-9, 42.6, 8.5, 2.8);
  drawParking(-27, 25.8, 8.5, 3.2);
  drawParking(20, 24.8, 5.5, 3.6);

  // Clean Google Maps-style street labels
  ctx.fillStyle = daylight ? 'rgba(255, 255, 255, 0.86)' : 'rgba(203, 213, 225, 0.65)';
  ctx.font = '700 19px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('RACECOURSE RD', wx(-5), wz(47.2));
  ctx.fillText('MELA RD', wx(-44), wz(47.2));
  ctx.fillText('INDRAMANI NAGAR MARG', wx(-18), wz(-73.3));
  ctx.fillText('EAST JUBILEE RD', wx(eastJubileeX(-2) + 1.4), wz(-2));
  ctx.font = '700 16px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('GIRLS HOSTEL RD', wx(-22.8), wz(-22));

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function drawLandmarkBadge(
  canvas: HTMLCanvasElement,
  title: string,
  openCount: number,
  isSelected: boolean,
  dimmed: boolean,
  hotspotHighlight: boolean,
) {
  const ctx = canvas.getContext('2d')!;
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  ctx.globalAlpha = dimmed ? 0.32 : 1.0;

  ctx.fillStyle = isSelected
    ? 'rgba(29, 78, 216, 0.96)'
    : hotspotHighlight
      ? 'rgba(120, 53, 15, 0.95)'
      : 'rgba(17, 25, 40, 0.92)';
  ctx.strokeStyle = isSelected
    ? 'rgba(147, 197, 253, 1.0)'
    : hotspotHighlight
      ? 'rgba(245, 158, 11, 0.95)'
      : 'rgba(255, 255, 255, 0.28)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(10, 10, w - 20, h - 20, 22);
  ctx.fill();
  ctx.stroke();

  // Status dot indicator on left side (Google Maps POI pin style)
  ctx.fillStyle = hotspotHighlight
    ? '#F59E0B'
    : openCount > 0
      ? '#60A5FA'
      : '#34D399';
  ctx.beginPath();
  ctx.arc(34, h / 2, 8, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#F8FAFC';
  ctx.font = '700 22px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, 54, h / 2 - 12);

  ctx.fillStyle = hotspotHighlight
    ? '#FDE68A'
    : openCount > 0
      ? '#93C5FD'
      : '#A7F3D0';
  ctx.font = '600 17px "JetBrains Mono", monospace';
  const statusLabel = openCount === 0 ? 'All clear' : openCount === 1 ? '1 active issue' : `${openCount} active issues`;
  ctx.fillText(statusLabel, 54, h / 2 + 16);
  ctx.globalAlpha = 1.0;
}

export function Campus3DScene({
  compact = false,
  openCountsByBuilding = {},
  issues = [],
  selectedLandmarkId = null,
  selectedBuilding = null,
  selectedIssueId = null,
  activeCategory = 'All',
  hotspotMode = false,
  showResolvedMarkers = false,
  focusLandmarkId = null,
  hideTopHint = false,
  hideCameraDock = false,
  daylightMode: controlledDaylight,
  environment: controlledEnvironment,
  controlsApiRef,
  scrollProgressRef,
  onAzimuthChange,
  onHoverChange,
  onSelectBuilding,
  onSelectIssue,
  onToggleHotspotMode,
}: Campus3DSceneProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const presetTargetRef = useRef<{ pos: THREE.Vector3; target: THREE.Vector3; active: boolean }>({
    pos: new THREE.Vector3(...OVERVIEW_POS),
    target: new THREE.Vector3(...OVERVIEW_TARGET),
    active: false,
  });
  const requestRenderRef = useRef<(() => void) | null>(null);
  const userInteractedRef = useRef(false);
  const scrollProgressPropRef = useRef(scrollProgressRef);
  scrollProgressPropRef.current = scrollProgressRef;
  const onSelectRef = useRef(onSelectBuilding);
  onSelectRef.current = onSelectBuilding;
  const onSelectIssueRef = useRef(onSelectIssue);
  onSelectIssueRef.current = onSelectIssue;
  const onHoverChangeRef = useRef(onHoverChange);
  onHoverChangeRef.current = onHoverChange;
  const onAzimuthChangeRef = useRef(onAzimuthChange);
  onAzimuthChangeRef.current = onAzimuthChange;

  const autoRotateRef = useRef(false);
  const openCountsRef = useRef<Record<string, number>>(openCountsByBuilding);
  openCountsRef.current = openCountsByBuilding;
  const issuesRef = useRef<MapIssueMarker[]>(issues);
  issuesRef.current = issues;
  const selectedLandmarkRef = useRef<string | null>(selectedLandmarkId);
  selectedLandmarkRef.current = selectedLandmarkId;
  const selectedBuildingRef = useRef<string | null>(selectedBuilding);
  selectedBuildingRef.current = selectedBuilding;
  const selectedIssueIdRef = useRef<string | null>(selectedIssueId);
  selectedIssueIdRef.current = selectedIssueId;
  const activeCategoryRef = useRef<BuildingCategory | 'All'>(activeCategory);
  activeCategoryRef.current = activeCategory;
  const hotspotModeRef = useRef(hotspotMode);
  hotspotModeRef.current = hotspotMode;
  const showResolvedRef = useRef(showResolvedMarkers);
  showResolvedRef.current = showResolvedMarkers;

  const updateDynamicOverlaysRef = useRef<(() => void) | null>(null);
  const rebuildIssueMarkersRef = useRef<(() => void) | null>(null);
  const syncEnvRef = useRef<((nextEnv: CampusEnvironmentState) => void) | null>(null);

  const [activePreset, setActivePreset] = useState('overview');
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [hoveredText, setHoveredText] = useState<string | null>(null);
  const [internalDaylight, setInternalDaylight] = useState(true);
  const daylightMode = controlledDaylight ?? internalDaylight;
  const [autoRotate, setAutoRotate] = useState(false);
  const [webglFailed, setWebglFailed] = useState(false);
  const [sceneReady, setSceneReady] = useState(false);

  const effectiveEnvironment: CampusEnvironmentState = useMemo(
    () =>
      controlledEnvironment ?? {
        timeHours: daylightMode ? 12.5 : 22.0,
        liveTime: false,
        weather: 'clear',
        season: 'auto',
        livingScene: !compact,
        lockAngle: false,
      },
    [controlledEnvironment, daylightMode, compact],
  );
  const envStateRef = useRef<CampusEnvironmentState>(effectiveEnvironment);
  envStateRef.current = effectiveEnvironment;

  const landmarkOpenStats = useMemo(() => {
    const map = new Map<string, { open: number; urgent: number }>();
    for (const lm of MITS_LANDMARKS) {
      map.set(lm.id, { open: 0, urgent: 0 });
    }
    if (issues.length > 0) {
      for (const issue of issues) {
        if (issue.status === 'resolved') continue;
        const lm = resolveIssueLandmark(issue);
        const cur = map.get(lm.id)!;
        cur.open += 1;
        if (issue.urgency === 'urgent') cur.urgent += 1;
      }
    } else {
      for (const lm of MITS_LANDMARKS) {
        map.set(lm.id, { open: openCountsByBuilding[lm.dbBuilding] ?? 0, urgent: 0 });
      }
    }
    return map;
  }, [issues, openCountsByBuilding]);

  const landmarkOpenStatsRef = useRef(landmarkOpenStats);
  landmarkOpenStatsRef.current = landmarkOpenStats;

  const selectPreset = (preset: CameraPreset) => {
    setActivePreset(preset.id);
    presetTargetRef.current.pos.set(...preset.pos);
    presetTargetRef.current.target.set(...preset.target);
    presetTargetRef.current.active = true;
    requestRenderRef.current?.();

    if (preset.landmarkId) {
      const lm = LANDMARK_BY_ID.get(preset.landmarkId);
      if (lm) onSelectRef.current?.(toSelection(lm));
    }
  };

  useEffect(() => {
    if (!focusLandmarkId) return;
    const lm = LANDMARK_BY_ID.get(focusLandmarkId);
    if (!lm) return;
    presetTargetRef.current.pos.set(...lm.presetPos);
    presetTargetRef.current.target.set(...lm.presetTarget);
    presetTargetRef.current.active = true;
    requestRenderRef.current?.();
  }, [focusLandmarkId]);

  useEffect(() => {
    updateDynamicOverlaysRef.current?.();
  }, [
    openCountsByBuilding,
    selectedLandmarkId,
    selectedBuilding,
    activeCategory,
    hotspotMode,
    landmarkOpenStats,
  ]);

  useEffect(() => {
    rebuildIssueMarkersRef.current?.();
  }, [issues, showResolvedMarkers, selectedIssueId, activeCategory]);

  useEffect(() => {
    autoRotateRef.current = autoRotate;
    requestRenderRef.current?.();
  }, [autoRotate]);

  useEffect(() => {
    syncEnvRef.current?.(effectiveEnvironment);
  }, [effectiveEnvironment]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const isSoftwareGl = (() => {
      try {
        const gl = document.createElement('canvas').getContext('webgl2');
        if (!gl) return true;
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
        const gpu = String(gl.getParameter(param));
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglFailed(true);
      return;
    }

    const width = container.clientWidth || 640;
    const height = container.clientHeight || 420;
    renderer.setSize(width, height);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.04;
    const initialDpr = isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2);
    renderer.setPixelRatio(initialDpr);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x9bc4dd);
    scene.fog = new THREE.FogExp2(0xbad5e6, 0.0024);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    scene.environmentIntensity = 0.55;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(40, width / height, 0.5, 420);
    camera.position.set(...OVERVIEW_POS);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl && !reducedMotion;
    controls.dampingFactor = 0.06;
    controls.maxPolarAngle = Math.PI / 2 - 0.08;
    controls.minDistance = 12;
    controls.maxDistance = 160;
    controls.enableZoom = !compact;
    controls.screenSpacePanning = false;
    controls.touches = {
      ONE: THREE.TOUCH.PAN,
      TWO: THREE.TOUCH.DOLLY_ROTATE,
    };
    controls.enableRotate = !envStateRef.current.lockAngle;
    controls.target.set(...OVERVIEW_TARGET);

    // Optional Post-Processing Composer (UnrealBloomPass gated cleanly for night & GPU perf)
    let composer: EffectComposer | null = null;
    let bloomPass: UnrealBloomPass | null = null;
    let outputPass: OutputPass | null = null;
    if (!isSoftwareGl) {
      composer = new EffectComposer(renderer);
      composer.setPixelRatio(initialDpr);
      composer.setSize(width, height);
      composer.addPass(new RenderPass(scene, camera));
      bloomPass = new UnrealBloomPass(
        new THREE.Vector2(Math.floor(width * 0.5), Math.floor(height * 0.5)),
        0.38,
        0.45,
        0.82,
      );
      composer.addPass(bloomPass);
      outputPass = new OutputPass();
      composer.addPass(outputPass);
    }

    // Lighting (Driven dynamically every frame by skySystem solar/lunar snapshot)
    const hemi = new THREE.HemisphereLight(0xdff1ff, 0x3f6142, 1.18);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff5e4, 2.2);
    keyLight.position.set(42, 68, 36);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.left = -85;
    keyLight.shadow.camera.right = 85;
    keyLight.shadow.camera.top = 85;
    keyLight.shadow.camera.bottom = -85;
    keyLight.shadow.camera.near = 8;
    keyLight.shadow.camera.far = 185;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0xb6dcf6, 0.5);
    fillLight.position.set(-44, 24, -36);
    scene.add(fillLight);

    // Modular Sky Dome + Starfield + Solar/Lunar Math
    const skySystem = createSkySystem(envStateRef.current.timeHours);
    scene.add(skySystem.group);

    // Procedural architectural window textures + warm night emissive window masks
    const heritageTex = createFacadeWindowTexture('#E6DEC8', '#CEC2AA', '#334155', 2, 10);
    heritageTex.anisotropy = renderer.capabilities.getMaxAnisotropy();
    const modernTex = createFacadeWindowTexture('#EAE6DB', '#D1D7DF', '#1E3A5F', 3, 10);
    modernTex.anisotropy = renderer.capabilities.getMaxAnisotropy();
    const hostelTex = createFacadeWindowTexture('#E9D8CA', '#CEB9A8', '#2B3E52', 3, 12);
    hostelTex.anisotropy = renderer.capabilities.getMaxAnisotropy();

    const heritageEmissiveTex = createFacadeEmissiveTexture(2, 10);
    const modernEmissiveTex = createFacadeEmissiveTexture(3, 10);
    const hostelEmissiveTex = createFacadeEmissiveTexture(3, 12);

    // Shared materials (Cohesive IITK-3D stylized palette + dynamic weather/season/night modulation)
    const groundTex = createCampusGroundTexture(true);
    groundTex.anisotropy = renderer.capabilities.getMaxAnisotropy();
    const groundMat = new THREE.MeshStandardMaterial({
      map: groundTex,
      color: 0xf6f1e4,
      roughness: 0.92,
      metalness: 0.04,
    });
    const heritageWallMat = new THREE.MeshStandardMaterial({
      map: heritageTex,
      emissiveMap: heritageEmissiveTex,
      emissive: new THREE.Color('#ffd382'),
      emissiveIntensity: 0,
      color: 0xffffff,
      roughness: 0.74,
      metalness: 0.06,
    });
    const wallMat = new THREE.MeshStandardMaterial({
      map: modernTex,
      emissiveMap: modernEmissiveTex,
      emissive: new THREE.Color('#ffd994'),
      emissiveIntensity: 0,
      color: 0xffffff,
      roughness: 0.7,
      metalness: 0.08,
    });
    const hostelWallMat = new THREE.MeshStandardMaterial({
      map: hostelTex,
      emissiveMap: hostelEmissiveTex,
      emissive: new THREE.Color('#ffcf78'),
      emissiveIntensity: 0,
      color: 0xffffff,
      roughness: 0.75,
      metalness: 0.06,
    });
    const heritageRedMat = new THREE.MeshStandardMaterial({
      color: 0xa8483c,
      roughness: 0.68,
      metalness: 0.06,
    });
    const porticoStoneMat = new THREE.MeshStandardMaterial({
      color: 0xddd6c9,
      roughness: 0.68,
      metalness: 0.08,
    });
    const plinthMat = new THREE.MeshStandardMaterial({
      color: 0x9aa4b2,
      roughness: 0.85,
      metalness: 0.08,
    });
    const roofSlabMat = new THREE.MeshStandardMaterial({
      color: 0xd6dce3,
      roughness: 0.62,
      metalness: 0.14,
    });
    const roofTrimMat = new THREE.MeshStandardMaterial({
      color: 0x5c6b7a,
      roughness: 0.45,
      metalness: 0.45,
    });
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: 0x1d4ed8,
      emissive: new THREE.Color('#60a5fa'),
      emissiveIntensity: 0.08,
      roughness: 0.14,
      metalness: 0.12,
      transmission: isSoftwareGl ? 0 : 0.3,
      transparent: true,
      opacity: isSoftwareGl ? 0.65 : 0.84,
      ior: 1.5,
      clearcoat: 1.0,
    });
    const solarMat = new THREE.MeshStandardMaterial({
      color: 0x123e61,
      roughness: 0.24,
      metalness: 0.8,
    });
    const accentBlueMat = new THREE.MeshStandardMaterial({
      color: 0x0f6b5c,
      emissive: new THREE.Color('#0f6b5c'),
      emissiveIntensity: 0.22,
      roughness: 0.34,
      metalness: 0.45,
    });
    const waterTankMat = new THREE.MeshStandardMaterial({
      color: 0xe6ebf0,
      roughness: 0.48,
      metalness: 0.24,
    });
    const templeStoneMat = new THREE.MeshStandardMaterial({
      color: 0xc46f2d,
      roughness: 0.7,
      metalness: 0.1,
    });
    const lawnMat = new THREE.MeshStandardMaterial({
      color: 0x457c49,
      roughness: 0.9,
      metalness: 0.02,
    });
    const stylizedEdgeMat = new THREE.LineBasicMaterial({
      color: 0x1e293b,
      transparent: true,
      opacity: 0.14,
    });
    const extraEdgeGeos: THREE.BufferGeometry[] = [];

    const ground = new THREE.Mesh(new THREE.PlaneGeometry(190, 190), groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    scene.add(ground);

    const clickableMeshes: THREE.Object3D[] = [];
    const clickableIssueMeshes: THREE.Object3D[] = [];

    const registerLandmark = (group: THREE.Group, lm: MitsLandmark) => {
      group.position.set(lm.pos[0], 0, lm.pos[1]);
      if (lm.rotationY) group.rotation.y = lm.rotationY;
      group.userData = { kind: 'landmark', landmark: lm };
      const toAddEdges: THREE.Mesh[] = [];
      group.traverse((child) => {
        if ((child as THREE.Mesh).isMesh) {
          const mesh = child as THREE.Mesh;
          mesh.castShadow = true;
          mesh.receiveShadow = true;
          mesh.userData = { kind: 'landmark', landmark: lm };
          clickableMeshes.push(mesh);
          if (mesh.geometry instanceof THREE.BoxGeometry) {
            const p = mesh.geometry.parameters;
            if (p.width >= 1.4 && p.height >= 1.2 && p.depth >= 1.4) {
              toAddEdges.push(mesh);
            }
          }
        }
      });
      // Subtle stylized architectural edge outlines (IITK-3D aesthetic)
      toAddEdges.forEach((mesh) => {
        const edgesGeo = new THREE.EdgesGeometry(mesh.geometry, 25);
        extraEdgeGeos.push(edgesGeo);
        const lines = new THREE.LineSegments(edgesGeo, stylizedEdgeMat);
        mesh.add(lines);
      });
      scene.add(group);
    };

    // -------------------------------------------------------------------------
    // 1. MAIN BUILDING (CAD-Accurate 4-Court Heritage Core + NW Spur + East Wing & Startup Cell)
    // -------------------------------------------------------------------------
    {
      const lm = LANDMARK_BY_ID.get('main-building')!;
      const g = new THREE.Group();
      const plinth = new THREE.Mesh(new THREE.BoxGeometry(23.6, 0.48, 13.4), plinthMat);
      plinth.position.set(0.5, 0.24, 0.4);

      // Core 2x2 Heritage Grid (OPEN COURT 1–4): West wing, Mid spine, Foyer spine, S/Mid/N wings
      const coreWest = new THREE.Mesh(new THREE.BoxGeometry(1.9, 3.8, 11.0), heritageWallMat);
      coreWest.position.set(-9.4, 2.38, 0.4);
      const coreMidNS = new THREE.Mesh(new THREE.BoxGeometry(1.7, 3.8, 10.8), heritageWallMat);
      coreMidNS.position.set(-3.4, 2.38, 0.4);
      const coreFoyerNS = new THREE.Mesh(new THREE.BoxGeometry(2.1, 4.3, 11.2), heritageWallMat);
      coreFoyerNS.position.set(2.4, 2.62, 0.4);

      const coreSouth = new THREE.Mesh(new THREE.BoxGeometry(13.8, 3.8, 2.1), heritageWallMat);
      coreSouth.position.set(-3.4, 2.38, 4.85);
      const coreCenterEW = new THREE.Mesh(new THREE.BoxGeometry(12.8, 3.8, 1.7), heritageWallMat);
      coreCenterEW.position.set(-3.4, 2.38, 0.4);
      const coreNorth = new THREE.Mesh(new THREE.BoxGeometry(13.8, 3.8, 2.1), heritageWallMat);
      coreNorth.position.set(-3.4, 2.38, -4.05);

      // Protruding North-West Lab / Terrace Spur (CAD top-left wing)
      const nwSpur = new THREE.Mesh(new THREE.BoxGeometry(2.1, 3.2, 4.6), heritageWallMat);
      nwSpur.position.set(-9.3, 2.08, -7.2);
      const nwSpurRoof = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.22, 4.8), roofSlabMat);
      nwSpurRoof.position.set(-9.3, 3.78, -7.2);

      // East Wing (OPEN COURT 5 & 6) + South-East Startup Cell projection
      const eastNorth = new THREE.Mesh(new THREE.BoxGeometry(9.6, 3.6, 1.8), heritageWallMat);
      eastNorth.position.set(7.2, 2.28, -4.05);
      const eastSouth = new THREE.Mesh(new THREE.BoxGeometry(9.6, 3.6, 1.8), heritageWallMat);
      eastSouth.position.set(7.2, 2.28, 4.85);
      const eastMidNS = new THREE.Mesh(new THREE.BoxGeometry(1.6, 3.6, 10.6), heritageWallMat);
      eastMidNS.position.set(6.8, 2.28, 0.4);
      const eastOuterNS = new THREE.Mesh(new THREE.BoxGeometry(1.7, 3.6, 10.6), heritageWallMat);
      eastOuterNS.position.set(11.1, 2.28, 0.4);
      const startupCell = new THREE.Mesh(new THREE.BoxGeometry(3.6, 3.4, 2.7), heritageWallMat);
      startupCell.position.set(4.9, 2.18, 6.9);
      const startupRoof = new THREE.Mesh(new THREE.BoxGeometry(3.85, 0.24, 2.95), roofSlabMat);
      startupRoof.position.set(4.9, 3.98, 6.9);

      // 6 Green Inner Open Courts (Open Courts 1–6)
      for (const [cx, cz, cw, cd] of [
        [-6.4, -1.8, 3.8, 2.7],
        [-0.5, -1.8, 3.8, 2.7],
        [-6.4, 2.6, 3.8, 2.7],
        [-0.5, 2.6, 3.8, 2.7],
        [4.6, 0.4, 2.4, 6.8],
        [8.95, 0.4, 2.4, 6.8],
      ] as Array<[number, number, number, number]>) {
        const courtLawn = new THREE.Mesh(new THREE.BoxGeometry(cw, 0.14, cd), lawnMat);
        courtLawn.position.set(cx, 0.54, cz);
        g.add(courtLawn);
      }

      // Cornice Roof Parapets
      const roofS = new THREE.Mesh(new THREE.BoxGeometry(22.6, 0.24, 2.2), roofSlabMat);
      roofS.position.set(0.9, 4.38, 4.85);
      const roofN = new THREE.Mesh(new THREE.BoxGeometry(22.6, 0.24, 2.2), roofSlabMat);
      roofN.position.set(0.9, 4.38, -4.05);
      const roofMid = new THREE.Mesh(new THREE.BoxGeometry(13.2, 0.22, 1.9), roofSlabMat);
      roofMid.position.set(-3.4, 4.38, 0.4);

      // Front Ceremonial Entrance Foyer & Portico (centered at Foyer Spine x=+2.4, South +6.3)
      const entrancePortal = new THREE.Mesh(new THREE.BoxGeometry(3.6, 4.4, 2.4), heritageRedMat);
      entrancePortal.position.set(1.2, 2.68, 4.85);
      const entranceGlass = new THREE.Mesh(new THREE.BoxGeometry(2.2, 2.8, 2.48), glassMat);
      entranceGlass.position.set(1.2, 2.08, 4.85);
      const porticoSlab = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.34, 2.6), roofSlabMat);
      porticoSlab.position.set(1.2, 2.95, 6.7);
      const domeDrum = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 2.05, 1.05, 20), porticoStoneMat);
      domeDrum.position.set(2.4, 5.28, 0.4);
      const domeCap = new THREE.Mesh(
        new THREE.SphereGeometry(1.68, 20, 14, 0, Math.PI * 2, 0, Math.PI / 2),
        roofSlabMat,
      );
      domeCap.position.set(2.4, 5.8, 0.4);

      g.add(
        plinth,
        coreWest,
        coreMidNS,
        coreFoyerNS,
        coreSouth,
        coreCenterEW,
        coreNorth,
        nwSpur,
        nwSpurRoof,
        eastNorth,
        eastSouth,
        eastMidNS,
        eastOuterNS,
        startupCell,
        startupRoof,
        roofS,
        roofN,
        roofMid,
        entrancePortal,
        entranceGlass,
        porticoSlab,
        domeDrum,
        domeCap,
      );
      for (const px of [-0.4, 0.65, 1.75, 2.8]) {
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.17, 2.4, 10), porticoStoneMat);
        col.position.set(px, 1.6, 7.7);
        g.add(col);
      }

      // Rooftop Solar Panel Arrays matching satellite views (SW Electrical, SE Civil, North Spine & West Wing)
      for (const sx of [-6.4, -2.0, 7.2]) {
        const solarN = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.12, 1.35), solarMat);
        solarN.position.set(sx, 4.58, -4.05);
        solarN.rotation.x = 0.22;
        g.add(solarN);
      }
      for (const sx of [-6.8, -2.2]) {
        const solarS = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.12, 1.35), solarMat);
        solarS.position.set(sx, 4.58, 4.85);
        solarS.rotation.x = 0.22;
        g.add(solarS);
      }
      const solarStartup = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.12, 1.5), solarMat);
      solarStartup.position.set(4.9, 4.18, 6.9);
      solarStartup.rotation.x = 0.22;
      const solarWest = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.12, 7.4), solarMat);
      solarWest.position.set(-9.4, 4.38, 0.4);
      solarWest.rotation.z = -0.18;
      g.add(solarStartup, solarWest);
      registerLandmark(g, lm);
    }

    // -------------------------------------------------------------------------
    // 2. GOLDEN JUBILEE GARDEN MITS (Animated Reflective Water Fountain Basin)
    // -------------------------------------------------------------------------
    const waterShader = createReflectiveWaterMaterial();
    {
      const garden = new THREE.Group();
      garden.position.set(1.5, 0, -5.8);
      const gardenTurf = new THREE.Mesh(new THREE.BoxGeometry(14.4, 0.14, 4.0), lawnMat);
      gardenTurf.position.y = 0.07;
      gardenTurf.receiveShadow = true;
      const walkwayEW = new THREE.Mesh(new THREE.BoxGeometry(14.0, 0.16, 0.65), porticoStoneMat);
      walkwayEW.position.y = 0.08;
      const walkwayNS = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.16, 3.8), porticoStoneMat);
      walkwayNS.position.y = 0.08;
      const basinRim = new THREE.Mesh(new THREE.CylinderGeometry(1.65, 1.75, 0.24, 24), porticoStoneMat);
      basinRim.position.y = 0.14;
      const fountainPool = new THREE.Mesh(new THREE.CircleGeometry(1.42, 28), waterShader.material);
      fountainPool.rotation.x = -Math.PI / 2;
      fountainPool.position.y = 0.27;
      const fountainSpire = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.34, 0.45, 14), porticoStoneMat);
      fountainSpire.position.y = 0.4;

      // Decorative shallow reflecting water channel along Main Bldg front plaza
      const frontBasinRim = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.16, 1.35), porticoStoneMat);
      frontBasinRim.position.set(0, 0.08, 25.0);
      const frontPool = new THREE.Mesh(new THREE.PlaneGeometry(4.0, 1.05), waterShader.material);
      frontPool.rotation.x = -Math.PI / 2;
      frontPool.position.set(0, 0.17, 25.0);

      garden.add(
        gardenTurf,
        walkwayEW,
        walkwayNS,
        basinRim,
        fountainPool,
        fountainSpire,
        frontBasinRim,
        frontPool,
      );
      scene.add(garden);
    }

    // -------------------------------------------------------------------------
    // 3. WORKSHOP BLOCK (Stepped CAD Layout North of Golden Jubilee Garden on Playground South Edge)
    // -------------------------------------------------------------------------
    {
      const lm = LANDMARK_BY_ID.get('workshop')!;
      const g = new THREE.Group();
      const plinth = new THREE.Mesh(new THREE.BoxGeometry(14.6, 0.38, 3.8), plinthMat);
      plinth.position.set(0, 0.19, 0);
      const mainBody = new THREE.Mesh(new THREE.BoxGeometry(14.0, 2.25, 3.2), wallMat);
      mainBody.position.set(0, 1.5, 0);
      // North projecting Smithy & Dumping Store bay (CAD top edge)
      const northBayPlinth = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.38, 2.2), plinthMat);
      northBayPlinth.position.set(2.4, 0.19, -2.5);
      const northBayBody = new THREE.Mesh(new THREE.BoxGeometry(5.8, 2.15, 1.9), wallMat);
      northBayBody.position.set(2.4, 1.45, -2.5);
      const northBayRoof = new THREE.Mesh(new THREE.BoxGeometry(6.1, 0.36, 2.1), heritageRedMat);
      northBayRoof.position.set(2.4, 2.7, -2.5);
      g.add(plinth, mainBody, northBayPlinth, northBayBody, northBayRoof);

      // Characteristic dark maroon-charcoal pitched shed bays matching satellite Photo 5
      for (let i = -3; i <= 3; i += 1) {
        const bay = new THREE.Mesh(new THREE.CylinderGeometry(0.84, 0.84, 3.25, 3), roofTrimMat);
        bay.rotation.x = Math.PI / 2;
        bay.position.set(i * 1.9, 2.95, 0);
        const sky = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.2, 3.05), glassMat);
        sky.position.set(i * 1.9 + 0.22, 3.3, 0);
        sky.rotation.z = -0.35;
        g.add(bay, sky);
      }
      registerLandmark(g, lm);
    }

    // -------------------------------------------------------------------------
    // 4. NEW ACADEMIC BLOCK (Straight E-W Block North of Main Building, South of Golden Jubilee Garden)
    // -------------------------------------------------------------------------
    {
      const lm = LANDMARK_BY_ID.get('new-academic')!;
      const g = new THREE.Group();
      const plinth = new THREE.Mesh(new THREE.BoxGeometry(15.4, 0.44, 4.4), plinthMat);
      plinth.position.y = 0.22;

      const mainBlock = new THREE.Mesh(new THREE.BoxGeometry(14.6, 4.35, 3.6), wallMat);
      mainBlock.position.set(0, 2.6, 0);
      const atrium = new THREE.Mesh(new THREE.BoxGeometry(5.2, 4.65, 3.8), glassMat);
      atrium.position.set(0, 2.75, 0);
      const roofMain = new THREE.Mesh(new THREE.BoxGeometry(15.0, 0.26, 3.9), roofSlabMat);
      roofMain.position.set(0, 4.9, 0);
      const crown = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.45, 4.1), roofSlabMat);
      crown.position.set(0, 5.22, 0);
      const ridgeSolar = new THREE.Mesh(new THREE.BoxGeometry(12.2, 0.14, 1.3), solarMat);
      ridgeSolar.position.set(0, 5.08, -0.7);
      ridgeSolar.rotation.x = 0.2;

      g.add(plinth, mainBlock, atrium, roofMain, crown, ridgeSolar);
      registerLandmark(g, lm);
    }

    // -------------------------------------------------------------------------
    // 5. DEPARTMENT OF ARCHITECTURE & IT/CSE OCTAGON (CAD OPEN COURT 7 Ring)
    //    Features the distinctive 45°-rotated angled pods + white slanted studio roofs
    // -------------------------------------------------------------------------
    {
      const lm = LANDMARK_BY_ID.get('arch-lt')!;
      const g = new THREE.Group();
      const plinth = new THREE.Mesh(new THREE.CylinderGeometry(5.8, 6.1, 0.4, 8), plinthMat);
      plinth.position.y = 0.2;

      // Central Open Court 7 Courtyard Lawn
      const openCourt = new THREE.Mesh(new THREE.CylinderGeometry(2.7, 2.7, 0.16, 8), lawnMat);
      openCourt.position.y = 0.46;

      // North Semicircular GIS / Seminar Head
      const northHead = new THREE.Mesh(new THREE.BoxGeometry(4.4, 3.5, 1.8), wallMat);
      northHead.position.set(0, 2.15, -3.7);
      const northHeadRoof = new THREE.Mesh(new THREE.BoxGeometry(4.7, 0.28, 2.1), roofSlabMat);
      northHeadRoof.position.set(0, 4.02, -3.7);

      g.add(plinth, openCourt, northHead, northHeadRoof);

      // 6 Angled Octagonal Studio & Computing Pods around Open Court 7 (exact match to Main_GF / Main_FF)
      const pods: Array<[number, number, number, number, number]> = [
        [-3.2, -2.5, Math.PI / 4, 3.1, 1.75], // NW: Seminar Hall / Computing Lab
        [-4.2, 0.1, 0, 1.75, 3.1], // W: Programming Lab 4
        [-3.1, 2.5, -Math.PI / 4, 3.1, 1.75], // SW: Programming Lab 3
        [3.2, -2.5, -Math.PI / 4, 3.1, 1.75], // NE: Exhibition / Programming Lab 5
        [4.2, 0.1, 0, 1.75, 3.1], // E: IoT Lab
        [3.1, 2.5, Math.PI / 4, 3.1, 1.75], // SE: Hardware / Microprocessor Lab
      ];

      pods.forEach(([px, pz, rotY, pw, pd]) => {
        const pod = new THREE.Mesh(new THREE.BoxGeometry(pw, 3.3, pd), wallMat);
        pod.position.set(px, 2.05, pz);
        pod.rotation.y = rotY;
        const podRoof = new THREE.Mesh(new THREE.BoxGeometry(pw + 0.24, 0.34, pd + 0.24), roofSlabMat);
        podRoof.position.set(px, 3.88, pz);
        podRoof.rotation.y = rotY;
        const podSolar = new THREE.Mesh(new THREE.BoxGeometry(pw * 0.72, 0.1, pd * 0.55), solarMat);
        podSolar.position.set(px, 4.1, pz);
        podSolar.rotation.y = rotY;
        g.add(pod, podRoof, podSolar);
      });

      registerLandmark(g, lm);
    }

    // -------------------------------------------------------------------------
    // 6. ARCHITECTURE CAD, DATA SCIENCE & LT WING (South Connector into Main Bldg)
    // -------------------------------------------------------------------------
    {
      const lm = LANDMARK_BY_ID.get('arch-lab')!;
      const g = new THREE.Group();
      const plinth = new THREE.Mesh(new THREE.BoxGeometry(9.2, 0.4, 6.2), plinthMat);
      plinth.position.y = 0.2;

      const northConnector = new THREE.Mesh(new THREE.BoxGeometry(8.8, 3.4, 1.8), wallMat);
      northConnector.position.set(0, 2.1, -2.0);
      const northConnectorRoof = new THREE.Mesh(new THREE.BoxGeometry(9.1, 0.24, 2.05), roofSlabMat);
      northConnectorRoof.position.set(0, 3.92, -2.0);

      const westWing = new THREE.Mesh(new THREE.BoxGeometry(1.9, 3.2, 4.2), wallMat);
      westWing.position.set(-3.3, 2.0, 0.8);
      const westRoof = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.24, 4.45), roofSlabMat);
      westRoof.position.set(-3.3, 3.72, 0.8);

      const eastWing = new THREE.Mesh(new THREE.BoxGeometry(1.9, 3.2, 4.2), wallMat);
      eastWing.position.set(3.3, 2.0, 0.8);
      const eastRoof = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.24, 4.45), roofSlabMat);
      eastRoof.position.set(3.3, 3.72, 0.8);

      const openArea = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.14, 3.4), lawnMat);
      openArea.position.set(0, 0.46, 0.6);

      const ltPavilion = new THREE.Mesh(new THREE.BoxGeometry(4.4, 2.8, 1.8), porticoStoneMat);
      ltPavilion.position.set(0, 1.8, 2.4);

      g.add(plinth, northConnector, northConnectorRoof, westWing, westRoof, eastWing, eastRoof, openArea, ltPavilion);
      registerLandmark(g, lm);
    }

    // -------------------------------------------------------------------------
    // 7. MITS LIBRARY / LRC (CAD-Accurate Rectangular Colonnaded Hall East of Main Bldg)
    // -------------------------------------------------------------------------
    {
      const lm = LANDMARK_BY_ID.get('library')!;
      const g = new THREE.Group();
      const plinth = new THREE.Mesh(new THREE.BoxGeometry(11.4, 0.44, 5.4), plinthMat);
      plinth.position.y = 0.22;

      const hall = new THREE.Mesh(new THREE.BoxGeometry(10.4, 3.6, 4.4), wallMat);
      hall.position.y = 2.24;
      const glassBand = new THREE.Mesh(new THREE.BoxGeometry(10.52, 1.45, 4.52), glassMat);
      glassBand.position.y = 2.45;
      const roof = new THREE.Mesh(new THREE.BoxGeometry(11.0, 0.3, 5.0), roofSlabMat);
      roof.position.y = 4.18;
      const skylight = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.35, 2.0), accentBlueMat);
      skylight.position.y = 4.45;
      const eastPortico = new THREE.Mesh(new THREE.BoxGeometry(1.6, 2.8, 2.4), porticoStoneMat);
      eastPortico.position.set(5.4, 1.8, 0);

      g.add(plinth, hall, glassBand, roof, skylight, eastPortico);
      // Rhythmic exterior concrete piers matching CAD GF/FF column grid
      for (const cx of [-4.4, -2.2, 0, 2.2, 4.4]) {
        for (const cz of [-2.35, 2.35]) {
          const pier = new THREE.Mesh(new THREE.BoxGeometry(0.28, 3.6, 0.28), porticoStoneMat);
          pier.position.set(cx, 2.24, cz);
          g.add(pier);
        }
      }
      registerLandmark(g, lm);
    }

    // -------------------------------------------------------------------------
    // 8. MBA, DRONE TECH & C-SHAPED NCC WEST BLOCK (North of Statue Ground)
    // -------------------------------------------------------------------------
    {
      const lm = LANDMARK_BY_ID.get('mba-block')!;
      const g = new THREE.Group();

      // MBA / Department of Drone Technology (East-Center West-Campus Building)
      const mbaPlinth = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.44, 5.4), plinthMat);
      mbaPlinth.position.set(1.6, 0.22, 0);
      const mbaBody = new THREE.Mesh(new THREE.BoxGeometry(8.8, 3.4, 4.4), wallMat);
      mbaBody.position.set(1.6, 2.14, 0);
      const mbaUpper = new THREE.Mesh(new THREE.BoxGeometry(5.8, 1.4, 3.2), wallMat);
      mbaUpper.position.set(1.2, 4.45, -0.3);
      const mbaGlass = new THREE.Mesh(new THREE.BoxGeometry(7.8, 1.35, 4.52), glassMat);
      mbaGlass.position.set(1.6, 2.3, 0);
      const mbaRoof = new THREE.Mesh(new THREE.BoxGeometry(9.2, 0.26, 4.7), roofSlabMat);
      mbaRoof.position.set(1.6, 3.96, 0);
      const mbaCrown = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.24, 3.5), roofSlabMat);
      mbaCrown.position.set(1.2, 5.26, -0.3);

      // C-Shaped NCC Block directly West of MBA Block (exact match to Main_GF.pdf far left)
      const nccPlinth = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.36, 7.2), plinthMat);
      nccPlinth.position.set(-7.6, 0.18, 0.2);
      const nccWest = new THREE.Mesh(new THREE.BoxGeometry(1.7, 2.6, 6.6), porticoStoneMat);
      nccWest.position.set(-9.4, 1.66, 0.2);
      const nccNorth = new THREE.Mesh(new THREE.BoxGeometry(4.8, 2.6, 1.6), wallMat);
      nccNorth.position.set(-7.8, 1.66, -2.3);
      const nccSouth = new THREE.Mesh(new THREE.BoxGeometry(4.8, 2.6, 1.6), wallMat);
      nccSouth.position.set(-7.8, 1.66, 2.7);
      const nccCourt = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.14, 3.2), lawnMat);
      nccCourt.position.set(-6.9, 0.42, 0.2);

      g.add(
        mbaPlinth,
        mbaBody,
        mbaUpper,
        mbaGlass,
        mbaRoof,
        mbaCrown,
        nccPlinth,
        nccWest,
        nccNorth,
        nccSouth,
        nccCourt,
      );
      registerLandmark(g, lm);
    }

    // -------------------------------------------------------------------------
    // 9. MITS MEDICAL DISPENSARY & GYMNASIUM (Greenery North of MBA Block)
    // -------------------------------------------------------------------------
    {
      const lm = LANDMARK_BY_ID.get('medical-dispensary')!;
      const g = new THREE.Group();
      const dispPlinth = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.34, 3.8), plinthMat);
      dispPlinth.position.set(-1.2, 0.17, 0.8);
      const dispBody = new THREE.Mesh(new THREE.BoxGeometry(4.8, 2.2, 3.0), waterTankMat);
      dispBody.position.set(-1.2, 1.44, 0.8);
      const dispRoof = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.22, 3.4), roofSlabMat);
      dispRoof.position.set(-1.2, 2.65, 0.8);
      const crossH = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.1, 0.38), heritageRedMat);
      crossH.position.set(-1.2, 2.8, 0.8);
      const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.1, 1.3), heritageRedMat);
      crossV.position.set(-1.2, 2.8, 0.8);

      // Adjacent Indoor Gymnasium toward Main Campus Drive
      const gymBody = new THREE.Mesh(new THREE.BoxGeometry(4.6, 2.8, 3.2), wallMat);
      gymBody.position.set(4.5, 1.4, -2.2);
      const gymRoof = new THREE.Mesh(new THREE.BoxGeometry(4.9, 0.35, 3.5), roofTrimMat);
      gymRoof.position.set(4.5, 2.95, -2.2);

      g.add(dispPlinth, dispBody, dispRoof, crossH, crossV, gymBody, gymRoof);
      registerLandmark(g, lm);
    }

    // -------------------------------------------------------------------------
    // 10. BOYS HOSTEL COMPLEX (Far North near Indramani Nagar Marg — Hostel 1 & 3)
    // -------------------------------------------------------------------------
    {
      const lm = LANDMARK_BY_ID.get('boys-hostel')!;
      const g = new THREE.Group();
      const plinth1 = new THREE.Mesh(new THREE.BoxGeometry(16.0, 0.45, 7.6), plinthMat);
      plinth1.position.set(-1.0, 0.22, -6.5);
      const bh1North = new THREE.Mesh(new THREE.BoxGeometry(15.0, 3.8, 2.6), hostelWallMat);
      bh1North.position.set(-1.0, 2.35, -8.4);
      const bh1South = new THREE.Mesh(new THREE.BoxGeometry(15.0, 3.8, 2.6), hostelWallMat);
      bh1South.position.set(-1.0, 2.35, -4.6);
      const bh1Spine = new THREE.Mesh(new THREE.BoxGeometry(3.2, 3.8, 5.0), hostelWallMat);
      bh1Spine.position.set(-1.0, 2.35, -6.5);
      const roof1N = new THREE.Mesh(new THREE.BoxGeometry(15.4, 0.24, 2.9), roofSlabMat);
      roof1N.position.set(-1.0, 4.35, -8.4);
      const roof1S = new THREE.Mesh(new THREE.BoxGeometry(15.4, 0.24, 2.9), roofSlabMat);
      roof1S.position.set(-1.0, 4.35, -4.6);

      const plinth3 = new THREE.Mesh(new THREE.BoxGeometry(11.4, 0.42, 6.2), plinthMat);
      plinth3.position.set(3.0, 0.21, 8.5);
      const bh3Body = new THREE.Mesh(new THREE.BoxGeometry(10.6, 3.5, 3.0), hostelWallMat);
      bh3Body.position.set(3.0, 2.15, 8.5);
      const bh3Mess = new THREE.Mesh(new THREE.BoxGeometry(4.4, 2.4, 2.8), porticoStoneMat);
      bh3Mess.position.set(0.0, 1.6, 10.2);
      const roof3 = new THREE.Mesh(new THREE.BoxGeometry(11.0, 0.24, 3.3), roofSlabMat);
      roof3.position.set(3.0, 4.02, 8.5);

      const tank1 = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 1.0, 12), waterTankMat);
      tank1.position.set(4.5, 4.8, -8.4);
      const tank2 = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 1.0, 12), waterTankMat);
      tank2.position.set(6.0, 4.5, 8.5);

      g.add(
        plinth1,
        bh1North,
        bh1South,
        bh1Spine,
        roof1N,
        roof1S,
        plinth3,
        bh3Body,
        bh3Mess,
        roof3,
        tank1,
        tank2,
      );
      registerLandmark(g, lm);
    }

    // -------------------------------------------------------------------------
    // 11. GIRLS HOSTEL COMPLEX (West Perimeter NW of Playground)
    // -------------------------------------------------------------------------
    {
      const lm = LANDMARK_BY_ID.get('girls-hostel')!;
      const g = new THREE.Group();
      const plinth = new THREE.Mesh(new THREE.BoxGeometry(12.2, 0.45, 9.6), plinthMat);
      plinth.position.y = 0.22;
      const wingA = new THREE.Mesh(new THREE.BoxGeometry(11.2, 3.8, 2.8), hostelWallMat);
      wingA.position.set(0, 2.35, -2.7);
      const wingB = new THREE.Mesh(new THREE.BoxGeometry(11.2, 3.8, 2.8), hostelWallMat);
      wingB.position.set(0, 2.35, 2.5);
      const westCorridor = new THREE.Mesh(new THREE.BoxGeometry(2.8, 3.8, 6.4), hostelWallMat);
      westCorridor.position.set(-4.2, 2.35, -0.1);
      const courtyardLawn = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.14, 2.4), lawnMat);
      courtyardLawn.position.set(1.0, 0.5, -0.1);
      const roofA = new THREE.Mesh(new THREE.BoxGeometry(11.6, 0.25, 3.1), roofSlabMat);
      roofA.position.set(0, 4.35, -2.7);
      const roofB = new THREE.Mesh(new THREE.BoxGeometry(11.6, 0.25, 3.1), roofSlabMat);
      roofB.position.set(0, 4.35, 2.5);
      const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 1.0, 12), waterTankMat);
      tank.position.set(-4.0, 4.85, -2.7);
      g.add(plinth, wingA, wingB, westCorridor, courtyardLawn, roofA, roofB, tank);
      registerLandmark(g, lm);
    }

    // -------------------------------------------------------------------------
    // 12. SHIVJI MANDIR, MITS CANTEEN & SOUTH PLAZA (SE of Startup Cell, S of Library)
    // -------------------------------------------------------------------------
    {
      const lm = LANDMARK_BY_ID.get('canteen')!;
      const g = new THREE.Group();
      const plinth = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.35, 4.8), plinthMat);
      plinth.position.set(2.2, 0.18, 0.5);
      const pavilion = new THREE.Mesh(new THREE.BoxGeometry(5.6, 2.3, 3.6), wallMat);
      pavilion.position.set(2.2, 1.45, 0.5);
      const roof = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.24, 4.4), roofSlabMat);
      roof.position.set(2.2, 2.72, 0.5);
      const counterGlow = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.85, 3.74), glassMat);
      counterGlow.position.set(2.2, 1.45, 0.5);

      // Shivji Mandir shrine immediately SE of Startup Cell (exact match to CAD & Photos 1, 2, 5)
      const mandirPad = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.28, 3.2), porticoStoneMat);
      mandirPad.position.set(-4.1, 0.14, -1.6);
      const mandirBase = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.25, 0.3, 8), plinthMat);
      mandirBase.position.set(-4.1, 0.42, -1.6);
      const mandirSanctum = new THREE.Mesh(new THREE.CylinderGeometry(0.74, 0.84, 1.2, 8), templeStoneMat);
      mandirSanctum.position.set(-4.1, 1.12, -1.6);
      const mandirSpire = new THREE.Mesh(new THREE.ConeGeometry(0.82, 1.3, 8), templeStoneMat);
      mandirSpire.position.set(-4.1, 2.35, -1.6);

      g.add(plinth, pavilion, roof, counterGlow, mandirPad, mandirBase, mandirSanctum, mandirSpire);
      for (const [ux, uz] of [[0.2, 3.6], [2.2, 3.8], [4.2, 3.6]]) {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.5, 8), roofTrimMat);
        pole.position.set(ux, 0.85, uz);
        const shade = new THREE.Mesh(new THREE.ConeGeometry(0.85, 0.4, 8), accentBlueMat);
        shade.position.set(ux, 1.72, uz);
        g.add(pole, shade);
      }
      registerLandmark(g, lm);
    }

    // -------------------------------------------------------------------------
    // 13. MITS PLAYGROUND & TRACK (Wide North-Central Athletics Field North of Workshop)
    // -------------------------------------------------------------------------
    const playgroundTex = createPlaygroundTexture(true);
    playgroundTex.anisotropy = renderer.capabilities.getMaxAnisotropy();
    const playgroundMat = new THREE.MeshStandardMaterial({
      map: playgroundTex,
      color: 0xf6f1e4,
      roughness: 0.92,
      metalness: 0.02,
    });
    {
      const lm = LANDMARK_BY_ID.get('playground')!;
      const g = new THREE.Group();
      const turf = new THREE.Mesh(new THREE.BoxGeometry(29.0, 0.18, 16.5), playgroundMat);
      turf.position.y = 0.09;
      g.add(turf);
      for (const [fx, fz] of [[-14.6, -8.4], [14.6, -8.4], [-14.6, 8.4], [14.6, 8.4]]) {
        const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.18, 5.2, 8), roofTrimMat);
        mast.position.set(fx, 2.6, fz);
        const head = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.35, 0.35), waterTankMat);
        head.position.set(fx, 5.25, fz);
        g.add(mast, head);
      }
      registerLandmark(g, lm);
    }

    // -------------------------------------------------------------------------
    // 14. VOLLEYBALL (WEST) & BASKETBALL (EAST) COURTS (South-East near Gate No. 2)
    // -------------------------------------------------------------------------
    const bballTex = createCourtTexture('basketball');
    bballTex.anisotropy = renderer.capabilities.getMaxAnisotropy();
    const vballTex = createCourtTexture('volleyball');
    vballTex.anisotropy = renderer.capabilities.getMaxAnisotropy();
    {
      const lm = LANDMARK_BY_ID.get('courts')!;
      const g = new THREE.Group();
      // Volleyball court sits to the West beside Stage Pavilion (Photo 1)
      const vball = new THREE.Mesh(
        new THREE.BoxGeometry(6.4, 0.18, 3.8),
        new THREE.MeshStandardMaterial({ map: vballTex, roughness: 0.72, metalness: 0.05 }),
      );
      vball.position.set(-4.4, 0.1, -0.8);
      const net = new THREE.Mesh(
        new THREE.BoxGeometry(0.06, 0.65, 3.6),
        new THREE.MeshStandardMaterial({ color: 0xf8fafc, transparent: true, opacity: 0.72 }),
      );
      net.position.set(-4.4, 0.88, -0.8);

      // Terracotta Basketball court sits to the East inside Gate No. 2 corner (Photo 1)
      const bball = new THREE.Mesh(
        new THREE.BoxGeometry(7.8, 0.18, 5.0),
        new THREE.MeshStandardMaterial({ map: bballTex, roughness: 0.72, metalness: 0.05 }),
      );
      bball.position.set(2.8, 0.1, 0.4);
      for (const hx of [-0.9, 6.5]) {
        const hoopPost = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 1.8, 8), roofTrimMat);
        hoopPost.position.set(hx, 0.9, 0.4);
        const board = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.65, 0.95), waterTankMat);
        board.position.set(hx + (hx < 2 ? 0.25 : -0.25), 1.65, 0.4);
        g.add(hoopPost, board);
      }
      g.add(vball, net, bball);
      registerLandmark(g, lm);
    }

    // -------------------------------------------------------------------------
    // 15. STAGE GROUND (Lawn South of Main Building + East-Edge White Cross/T Stage Pavilion)
    // -------------------------------------------------------------------------
    {
      const lm = LANDMARK_BY_ID.get('stage-ground')!;
      const g = new THREE.Group();
      const lawn = new THREE.Mesh(new THREE.BoxGeometry(17.2, 0.16, 11.8), lawnMat);
      lawn.position.y = 0.08;
      // Signature White Cross/T-Shaped Stage Pavilion on the EAST edge facing West (Photos 1 & 4)
      const stageDeck = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.55, 5.4), waterTankMat);
      stageDeck.position.set(9.1, 0.35, 0);
      const stageWing = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.5, 2.2), waterTankMat);
      stageWing.position.set(9.2, 0.32, 0);
      const stageRoof = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.24, 5.6), roofSlabMat);
      stageRoof.position.set(9.1, 2.65, 0);
      for (const pz of [-2.3, 2.3]) {
        const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 2.1, 8), roofTrimMat);
        pillar.position.set(8.2, 1.55, pz);
        g.add(pillar);
      }
      g.add(lawn, stageDeck, stageWing, stageRoof);
      registerLandmark(g, lm);
    }

    // -------------------------------------------------------------------------
    // 16. STATUE GROUND (Heritage Square Lawn with Framed Central Monument Courtyard)
    // -------------------------------------------------------------------------
    {
      const lm = LANDMARK_BY_ID.get('statue-ground')!;
      const g = new THREE.Group();
      const lawn = new THREE.Mesh(new THREE.BoxGeometry(14.4, 0.16, 13.8), lawnMat);
      lawn.position.y = 0.08;
      // Characteristic square framed courtyard monument from Google Earth Photos 2, 3, 6, 7
      const frameOuter = new THREE.Mesh(new THREE.BoxGeometry(4.0, 0.28, 4.0), porticoStoneMat);
      frameOuter.position.y = 0.2;
      const frameInner = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.32, 3.0), lawnMat);
      frameInner.position.y = 0.22;
      const pedestal = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.55, 1.3), porticoStoneMat);
      pedestal.position.y = 1.05;
      const statueFigure = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.44, 1.4, 12), templeStoneMat);
      statueFigure.position.y = 2.5;
      g.add(lawn, frameOuter, frameInner, pedestal, statueFigure);
      registerLandmark(g, lm);
    }

    // -------------------------------------------------------------------------
    // 17. MITS MAIN GATE & VISITOR PARKING (Racecourse Road Entrance)
    // -------------------------------------------------------------------------
    {
      const lm = LANDMARK_BY_ID.get('main-gate')!;
      const g = new THREE.Group();
      const pierL = new THREE.Mesh(new THREE.BoxGeometry(1.2, 3.5, 1.2), porticoStoneMat);
      pierL.position.set(-3.2, 1.75, 0);
      const pierR = new THREE.Mesh(new THREE.BoxGeometry(1.2, 3.5, 1.2), porticoStoneMat);
      pierR.position.set(3.2, 1.75, 0);
      const archBeam = new THREE.Mesh(new THREE.BoxGeometry(8.4, 0.78, 1.4), roofSlabMat);
      archBeam.position.set(0, 3.6, 0);
      const signGlow = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.38, 1.48), accentBlueMat);
      signGlow.position.set(0, 3.6, 0);
      const guardHouse = new THREE.Mesh(new THREE.BoxGeometry(2.1, 2.0, 2.1), wallMat);
      guardHouse.position.set(-5.0, 1.0, -0.4);
      g.add(pierL, pierR, archBeam, signGlow, guardHouse);
      registerLandmark(g, lm);
    }

    // -------------------------------------------------------------------------
    // 18. MITS WATER TANK & PUMP STATION
    // -------------------------------------------------------------------------
    {
      const lm = LANDMARK_BY_ID.get('water-tank')!;
      const g = new THREE.Group();
      const pad = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.4, 0.35, 16), plinthMat);
      pad.position.set(0, 0.18, 0);
      const bowl = new THREE.Mesh(new THREE.CylinderGeometry(2.5, 1.9, 2.3, 20), waterTankMat);
      bowl.position.set(0, 5.4, 0);
      const roofCone = new THREE.Mesh(new THREE.ConeGeometry(2.65, 1.0, 20), roofSlabMat);
      roofCone.position.set(0, 7.05, 0);
      const pumpHouse = new THREE.Mesh(new THREE.BoxGeometry(3.0, 1.9, 2.5), wallMat);
      pumpHouse.position.set(4.2, 0.95, 2.8);
      g.add(pad, bowl, roofCone, pumpHouse);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 4.3, 8), porticoStoneMat);
        leg.position.set(Math.cos(a) * 1.6, 2.25, Math.sin(a) * 1.6);
        g.add(leg);
      }
      registerLandmark(g, lm);
    }

    // Gate No. 2 & Diamond Jubilee Gate visual portals aligned to angled East Jubilee Rd
    const addSmallGate = (gx: number, gz: number, rotY = 0) => {
      const gateG = new THREE.Group();
      const p1 = new THREE.Mesh(new THREE.BoxGeometry(0.7, 2.6, 0.7), porticoStoneMat);
      p1.position.set(-1.9, 1.3, 0);
      const p2 = new THREE.Mesh(new THREE.BoxGeometry(0.7, 2.6, 0.7), porticoStoneMat);
      p2.position.set(1.9, 1.3, 0);
      const top = new THREE.Mesh(new THREE.BoxGeometry(5.0, 0.48, 0.85), roofSlabMat);
      top.position.set(0, 2.75, 0);
      gateG.add(p1, p2, top);
      gateG.position.set(gx, 0, gz);
      gateG.rotation.y = rotY;
      scene.add(gateG);
    };
    addSmallGate(31.2, 44.0, 0); // MITS Gate No. 2 (SE corner on Racecourse Rd)
    addSmallGate(28.4, -7.2, Math.PI / 2 - 0.06); // Diamond Jubilee Gate (East Jubilee Rd)

    // -------------------------------------------------------------------------
    // Instanced Deciduous Trees (Dense Woodland + Avenue & Lawn Borders)
    // -------------------------------------------------------------------------
    const treePositions: Array<[number, number, number]> = [];
    // Dense northern woodland separating Boys Hostel No. 1/No. 3, Girls Hostel & above Playground
    for (let i = 0; i < 126; i++) {
      const angle = i * 2.39996;
      const r = 7.5 + ((i * 7) % 28);
      const tx = -9 + Math.cos(angle) * r * 1.35;
      const tz = -49 + Math.sin(angle) * r * 0.85;
      const nearBoys1 = Math.hypot(tx - -7.0, tz - -68.0) < 10.2;
      const nearBoys3 = Math.hypot(tx - -3.0, tz - -53.0) < 8.4;
      const nearGirls = Math.hypot(tx - -32.0, tz - -25.5) < 9.8;
      const nearWorkshop = Math.hypot(tx - 0.5, tz - -11.2) < 8.8;
      const nearPlayground = tx > -10.5 && tx < 22.0 && tz > -35.5 && tz < -16.0;
      const eastOfJubilee = tx > 24.5;
      const westOfBorder = tx < -36.5;
      if (
        !nearBoys1 &&
        !nearBoys3 &&
        !nearGirls &&
        !nearWorkshop &&
        !nearPlayground &&
        !eastOfJubilee &&
        !westOfBorder &&
        tz < -14 &&
        tz > -71
      ) {
        treePositions.push([tx, tz, 0.92 + (i % 5) * 0.14]);
      }
    }
    const extraTreeCoords: Array<[number, number]> = [
      // Main Campus Drive tree avenue
      [-14.6, 39], [-14.6, 30], [-14.6, 20], [-14.6, 10], [-14.6, 0], [-14.6, -10],
      [-9.4, 39], [-9.4, 30], [-9.4, 21], [-9.4, 3], [-9.4, -7],
      // Statue Ground perimeter trees
      [-31.2, 39], [-31.2, 32], [-27.5, 42.5], [-17.5, 42.5], [-26.5, 25.8], [-17.5, 25.8],
      // Stage Ground & Main Building front lawn trees
      [-6.5, 41.8], [0.0, 41.8], [6.5, 41.8], [-7.5, 25.4], [-2.5, 25.4], [8.5, 25.4],
      // South-East Sports grove around Volleyball & Basketball Courts
      [14.2, 39.5], [14.2, 29.0], [18.5, 40.5], [26.8, 40.5], [27.5, 27.5],
      // West Campus greenery around Dispensary, Water Tank & NCC
      [-28.5, 11.5], [-28.5, 3.0], [-25.0, 1.5], [-17.5, 12.2], [-34.5, -13.0],
      // East Jubilee Rd tree border & Garden edges
      [32.5, 34], [31.5, 18], [30.5, 4], [29.8, -16], [28.8, -32], [27.8, -50],
      [-6.8, -5.8], [9.6, -5.8], [-5.2, 4.5], [9.5, 4.5],
    ];
    for (let i = 0; i < extraTreeCoords.length; i++) {
      treePositions.push([extraTreeCoords[i][0], extraTreeCoords[i][1], 0.86 + (i % 4) * 0.12]);
    }
    const trunkGeo = new THREE.CylinderGeometry(0.14, 0.22, 1.1, 7);
    trunkGeo.translate(0, 0.55, 0);
    // Natural rounded tree canopy (icosahedron detail 1)
    const canopyGeo = new THREE.IcosahedronGeometry(1.12, 1);
    canopyGeo.scale(1.05, 0.88, 1.05);
    canopyGeo.translate(0, 2.05, 0);
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x4b3621, roughness: 0.92 });
    const canopyMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.84 });
    // GPU Wind-Sway Shader on Instanced Tree Canopies
    canopyMat.onBeforeCompile = (shader) => {
      shader.uniforms.uWindTime = { value: 0 };
      shader.uniforms.uWindStrength = { value: CAMPUS_3D_TUNING.speeds.windBaseSway };
      canopyMat.userData.shader = shader;
      shader.vertexShader =
        'uniform float uWindTime;\nuniform float uWindStrength;\n' + shader.vertexShader;
      shader.vertexShader = shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
        #include <begin_vertex>
        float canopyHeightWeight = clamp((position.y - 0.95) * 0.48, 0.0, 1.0);
        float treeSeed = 0.0;
        #ifdef USE_INSTANCING
          treeSeed = instanceMatrix[3][0] * 0.37 + instanceMatrix[3][2] * 0.29;
        #endif
        float gust = sin(uWindTime * 1.9 + treeSeed) + 0.45 * cos(uWindTime * 3.1 + treeSeed * 1.7);
        transformed.x += gust * 0.14 * uWindStrength * canopyHeightWeight;
        transformed.z += cos(uWindTime * 1.5 + treeSeed) * 0.09 * uWindStrength * canopyHeightWeight;
        `,
      );
    };

    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treePositions.length);
    const canopies = new THREE.InstancedMesh(canopyGeo, canopyMat, treePositions.length);
    trunks.castShadow = !isSoftwareGl;
    canopies.castShadow = !isSoftwareGl;
    const treePalette = [
      new THREE.Color(0x2d6a3e),
      new THREE.Color(0x3a7d44),
      new THREE.Color(0x4b8f50),
    ];
    treePositions.forEach(([tx, tz, s], idx) => {
      _vec3.set(tx, 0, tz);
      _quat.setFromAxisAngle(_upAxis, idx * 0.85);
      _scale.set(s, s, s);
      _mat4.compose(_vec3, _quat, _scale);
      trunks.setMatrixAt(idx, _mat4);
      canopies.setMatrixAt(idx, _mat4);
      canopies.setColorAt(idx, treePalette[idx % treePalette.length]);
    });
    trunks.computeBoundingSphere();
    canopies.computeBoundingSphere();
    scene.add(trunks, canopies);

    // Modular Season System (foliage palette, lawn/ground tint, autumn leaves particles)
    const seasonSystem = createSeasonSystem(treePositions.length);
    scene.add(seasonSystem.group);

    // Modular Weather System (clouds, exponential fog, GPU rain streaks, ground ripple shader)
    const weatherSystem = createWeatherSystem();
    scene.add(weatherSystem.group);

    // Modular Living Scene System (moving vehicles + night headlights, pedestrians, cyclists, daytime birds)
    const livingScene = createLivingSceneSystem();
    scene.add(livingScene.group);

    // -------------------------------------------------------------------------
    // Instanced Streetlamps + Warm Night Ground Light Pools
    // -------------------------------------------------------------------------
    const lampCoords: Array<[number, number]> = [
      [-42, 43.2], [-28, 43.2], [-15.5, 43.2], [-8, 43.2], [8, 43.2], [24, 43.2], [38, 43.2],
      [-10.4, 34], [-10.4, 22], [-10.4, 10], [-10.4, -2], [-10.4, -14],
      [13.8, -6.4], [21.0, -6.4], [26.8, -6.4],
      [29.6, 24], [28.8, 10], [28.0, -2],
    ];
    const poleGeo = new THREE.CylinderGeometry(0.06, 0.09, 2.7, 6);
    poleGeo.translate(0, 1.35, 0);
    const bulbGeo = new THREE.SphereGeometry(0.18, 8, 8);
    bulbGeo.translate(0, 2.8, 0);
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.45, metalness: 0.75 });
    const bulbMat = new THREE.MeshStandardMaterial({
      color: 0xfff8dc,
      emissive: new THREE.Color('#fde68a'),
      emissiveIntensity: 0.15,
      roughness: 0.2,
    });
    const poles = new THREE.InstancedMesh(poleGeo, poleMat, lampCoords.length);
    const bulbs = new THREE.InstancedMesh(bulbGeo, bulbMat, lampCoords.length);

    const lampPoolTex = createLampPoolTexture();
    const lampPoolGeo = new THREE.PlaneGeometry(5.2, 5.2);
    lampPoolGeo.rotateX(-Math.PI / 2);
    const lampPoolMat = new THREE.MeshBasicMaterial({
      map: lampPoolTex,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const lampPools = new THREE.InstancedMesh(lampPoolGeo, lampPoolMat, lampCoords.length);

    lampCoords.forEach(([lx, lz], i) => {
      _vec3.set(lx, 0, lz);
      _quat.identity();
      _scale.set(1, 1, 1);
      _mat4.compose(_vec3, _quat, _scale);
      poles.setMatrixAt(i, _mat4);
      bulbs.setMatrixAt(i, _mat4);
      _vec3.set(lx, 0.07, lz);
      _mat4.compose(_vec3, _quat, _scale);
      lampPools.setMatrixAt(i, _mat4);
    });
    poles.computeBoundingSphere();
    bulbs.computeBoundingSphere();
    lampPools.computeBoundingSphere();
    scene.add(poles, bulbs, lampPools);

    // -------------------------------------------------------------------------
    // Instanced Parked Vehicles in MITS Parking Zones
    // -------------------------------------------------------------------------
    const carCoords: Array<[number, number, number]> = [
      [-7.2, 43.9, 0], [-5.2, 43.9, 0], [-3.2, 43.9, 0], [-1.2, 43.9, 0],
      [-25.4, 27.3, 0], [-23.6, 27.3, 0], [-21.8, 27.3, 0], [-20.0, 27.3, 0],
      [21.6, 26.2, Math.PI / 2], [21.6, 27.6, Math.PI / 2], [23.8, 26.2, Math.PI / 2],
    ];
    const carGeo = new THREE.BoxGeometry(1.1, 0.55, 2.1);
    carGeo.translate(0, 0.3, 0);
    const carMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4, metalness: 0.5 });
    const cars = new THREE.InstancedMesh(carGeo, carMat, carCoords.length);
    const carPalette = [new THREE.Color(0x0f6b5c), new THREE.Color(0x94a3b8), new THREE.Color(0xe2e8f0)];
    carCoords.forEach(([cx, cz, ry], i) => {
      _vec3.set(cx, 0, cz);
      _quat.setFromAxisAngle(_upAxis, ry);
      _scale.set(1, 1, 1);
      _mat4.compose(_vec3, _quat, _scale);
      cars.setMatrixAt(i, _mat4);
      cars.setColorAt(i, carPalette[i % carPalette.length]);
    });
    cars.computeBoundingSphere();
    scene.add(cars);

    // -------------------------------------------------------------------------
    // Selection & Hotspot Rings
    // -------------------------------------------------------------------------
    const selectionRingGeo = new THREE.RingGeometry(0.88, 1.0, 48);
    const selectionRingMat = new THREE.MeshBasicMaterial({
      color: 0x3b82f6,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.92,
    });
    const selectionRing = new THREE.Mesh(selectionRingGeo, selectionRingMat);
    selectionRing.rotation.x = -Math.PI / 2;
    selectionRing.position.y = 0.14;
    selectionRing.visible = false;
    scene.add(selectionRing);

    const hotspotRingGeo = new THREE.RingGeometry(0.7, 1.0, 40);
    const hotspotRings: Map<string, THREE.Mesh> = new Map();
    MITS_LANDMARKS.forEach((lm) => {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xf59e0b,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.35,
      });
      const ring = new THREE.Mesh(hotspotRingGeo, mat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(lm.pos[0], 0.16, lm.pos[1]);
      ring.scale.set(lm.radius, lm.radius, 1);
      ring.visible = false;
      scene.add(ring);
      hotspotRings.set(lm.id, ring);
    });

    // -------------------------------------------------------------------------
    // Floating Sprite Labels per Landmark
    // -------------------------------------------------------------------------
    const sprites: {
      lm: MitsLandmark;
      sprite: THREE.Sprite;
      canvas: HTMLCanvasElement;
      tex: THREE.CanvasTexture;
    }[] = [];

    MITS_LANDMARKS.forEach((lm) => {
      const canvas = document.createElement('canvas');
      canvas.width = 400;
      canvas.height = 96;
      const openC = landmarkOpenStatsRef.current.get(lm.id)?.open ?? 0;
      drawLandmarkBadge(canvas, lm.shortLabel, openC, false, false, false);
      const tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      const spriteMat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
      const sprite = new THREE.Sprite(spriteMat);
      sprite.position.set(lm.pos[0], lm.labelY, lm.pos[1]);
      sprite.scale.set(8.2, 1.96, 1);
      sprite.renderOrder = 6;
      scene.add(sprite);
      sprites.push({ lm, sprite, canvas, tex });
    });

    // -------------------------------------------------------------------------
    // Live Clickable 3D Complaint Markers (Legend-matched colors)
    // -------------------------------------------------------------------------
    const markerGroup = new THREE.Group();
    scene.add(markerGroup);

    const pendingGeo = new THREE.OctahedronGeometry(0.55, 0);
    const assignedGeo = new THREE.ConeGeometry(0.5, 1.0, 6);
    const progressGeo = new THREE.SphereGeometry(0.48, 12, 12);
    const verifyGeo = new THREE.BoxGeometry(0.74, 0.74, 0.74);
    const resolvedGeo = new THREE.CylinderGeometry(0.35, 0.35, 0.7, 10);

    const pendingMat = new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0xef4444,
      emissiveIntensity: 0.45,
      roughness: 0.28,
    });
    const assignedMat = new THREE.MeshStandardMaterial({
      color: 0xf97316,
      emissive: 0xf97316,
      emissiveIntensity: 0.45,
      roughness: 0.28,
    });
    const progressMat = new THREE.MeshStandardMaterial({
      color: 0x3b82f6,
      emissive: 0x2563eb,
      emissiveIntensity: 0.5,
      roughness: 0.25,
    });
    const verifyMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.45,
      roughness: 0.25,
    });
    const resolvedMat = new THREE.MeshStandardMaterial({
      color: 0x10b981,
      emissive: 0x10b981,
      emissiveIntensity: 0.35,
      roughness: 0.3,
    });
    const selectedMarkerMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0x38bdf8,
      emissiveIntensity: 0.9,
      roughness: 0.2,
    });

    const animatedMarkers: THREE.Mesh[] = [];

    const rebuildIssueMarkers = () => {
      clickableIssueMeshes.length = 0;
      animatedMarkers.length = 0;
      while (markerGroup.children.length > 0) {
        markerGroup.remove(markerGroup.children[0]);
      }

      const byLandmark = new Map<string, MapIssueMarker[]>();
      const cat = activeCategoryRef.current;

      for (const issue of issuesRef.current) {
        if (!showResolvedRef.current && issue.status === 'resolved') continue;
        const lm = resolveIssueLandmark(issue);
        if (cat !== 'All' && lm.category !== cat) continue;
        const list = byLandmark.get(lm.id) ?? [];
        if (list.length < 14) {
          list.push(issue);
          byLandmark.set(lm.id, list);
        }
      }

      byLandmark.forEach((list, lmId) => {
        const lm = LANDMARK_BY_ID.get(lmId);
        if (!lm) return;

        list.forEach((issue, idx) => {
          const ringRadius = Math.max(2.4, Math.min(lm.radius * 0.48, 4.8));
          const angle = (idx / Math.max(list.length, 1)) * Math.PI * 2;
          const mx = lm.pos[0] + (list.length === 1 ? 0 : Math.cos(angle) * ringRadius);
          const mz = lm.pos[1] + (list.length === 1 ? 0 : Math.sin(angle) * ringRadius);
          const baseY = lm.labelY - 2.1;

          const isSelected = selectedIssueIdRef.current === issue.id;
          let geo: THREE.BufferGeometry = pendingGeo;
          let mat: THREE.Material = pendingMat;
          if (issue.status === 'assigned') {
            geo = assignedGeo;
            mat = assignedMat;
          } else if (issue.status === 'in_progress') {
            geo = progressGeo;
            mat = progressMat;
          } else if (issue.status === 'completed') {
            geo = verifyGeo;
            mat = verifyMat;
          } else if (issue.status === 'resolved') {
            geo = resolvedGeo;
            mat = resolvedMat;
          }
          if (isSelected) mat = selectedMarkerMat;

          const pin = new THREE.Mesh(geo, mat);
          pin.position.set(mx, baseY, mz);
          if (isSelected) pin.scale.set(1.45, 1.45, 1.45);
          pin.userData = { kind: 'issue', issue, landmark: lm, baseY };
          markerGroup.add(pin);
          clickableIssueMeshes.push(pin);
          animatedMarkers.push(pin);
        });
      });

      requestRenderRef.current?.();
    };
    rebuildIssueMarkersRef.current = rebuildIssueMarkers;
    rebuildIssueMarkers();

    const syncDynamicOverlays = () => {
      const selLmId = selectedLandmarkRef.current;
      const selBuilding = selectedBuildingRef.current;
      const resolvedSel =
        (selLmId ? LANDMARK_BY_ID.get(selLmId) : undefined) ??
        (selBuilding ? MITS_LANDMARKS.find((l) => l.dbBuilding === selBuilding) : undefined);

      if (resolvedSel) {
        selectionRing.position.set(resolvedSel.pos[0], 0.14, resolvedSel.pos[1]);
        selectionRing.scale.set(resolvedSel.radius, resolvedSel.radius, 1);
        selectionRing.visible = true;
      } else {
        selectionRing.visible = false;
      }

      const cat = activeCategoryRef.current;
      const isHotspot = hotspotModeRef.current;

      hotspotRings.forEach((ring, lmId) => {
        const stats = landmarkOpenStatsRef.current.get(lmId) ?? { open: 0, urgent: 0 };
        if (!isHotspot || stats.open === 0) {
          ring.visible = false;
          return;
        }
        ring.visible = true;
        const m = ring.material as THREE.MeshBasicMaterial;
        if (stats.urgent > 0 || stats.open >= 4) {
          m.color.setHex(0xef4444);
          m.opacity = 0.44;
        } else if (stats.open >= 2) {
          m.color.setHex(0xf59e0b);
          m.opacity = 0.36;
        } else {
          m.color.setHex(0x3b82f6);
          m.opacity = 0.28;
        }
      });

      sprites.forEach((item) => {
        const stats = landmarkOpenStatsRef.current.get(item.lm.id) ?? { open: 0, urgent: 0 };
        const isSel = resolvedSel?.id === item.lm.id;
        const dimmed = cat !== 'All' && item.lm.category !== cat;
        const hotspotHighlight = isHotspot && (stats.urgent > 0 || stats.open >= 3);
        drawLandmarkBadge(
          item.canvas,
          item.lm.shortLabel,
          stats.open,
          isSel,
          dimmed,
          hotspotHighlight,
        );
        item.tex.needsUpdate = true;
        item.sprite.visible =
          !compact ||
          [
            'main-building',
            'new-academic',
            'arch-lt',
            'arch-lab',
            'library',
            'boys-hostel',
            'girls-hostel',
            'playground',
            'canteen',
            'courts',
          ].includes(item.lm.id);
      });

      requestRenderRef.current?.();
    };
    updateDynamicOverlaysRef.current = syncDynamicOverlays;
    syncDynamicOverlays();

    syncEnvRef.current = (nextEnv: CampusEnvironmentState) => {
      controls.enableRotate = !nextEnv.lockAngle;
      requestRenderRef.current?.();
    };

    // Imperative Camera API for external HUD controls (+, -, Compass, Recenter, Jubilee Gate)
    if (controlsApiRef) {
      const zoomBy = (factor: number) => {
        const offset = camera.position.clone().sub(controls.target);
        const len = offset.length();
        const nextLen = THREE.MathUtils.clamp(len * factor, controls.minDistance, controls.maxDistance);
        offset.setLength(nextLen);
        presetTargetRef.current.target.copy(controls.target);
        presetTargetRef.current.pos.copy(controls.target).add(offset);
        presetTargetRef.current.active = true;
        requestRenderRef.current?.();
      };
      controlsApiRef.current = {
        zoomIn: () => zoomBy(0.76),
        zoomOut: () => zoomBy(1.3),
        resetNorth: () => {
          const offset = camera.position.clone().sub(controls.target);
          const dist = Math.max(offset.length(), 28);
          const elev = Math.max(camera.position.y - controls.target.y, 24);
          const horiz = Math.sqrt(Math.max(dist * dist - elev * elev, 16));
          presetTargetRef.current.target.copy(controls.target);
          presetTargetRef.current.pos.set(controls.target.x, controls.target.y + elev, controls.target.z + horiz);
          presetTargetRef.current.active = true;
          requestRenderRef.current?.();
        },
        recenter: () => {
          presetTargetRef.current.pos.set(...OVERVIEW_POS);
          presetTargetRef.current.target.set(...OVERVIEW_TARGET);
          presetTargetRef.current.active = true;
          requestRenderRef.current?.();
        },
        focusLandmark: (id: string) => {
          const lm = LANDMARK_BY_ID.get(id);
          if (!lm) return;
          presetTargetRef.current.pos.set(...lm.presetPos);
          presetTargetRef.current.target.set(...lm.presetTarget);
          presetTargetRef.current.active = true;
          requestRenderRef.current?.();
        },
        focusCoords: (pos: [number, number, number], target: [number, number, number]) => {
          presetTargetRef.current.pos.set(...pos);
          presetTargetRef.current.target.set(...target);
          presetTargetRef.current.active = true;
          requestRenderRef.current?.();
        },
      };
    }

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    let frameId = 0;
    let renderBusy = false;
    let renderDirty = false;
    let lastTime = performance.now();
    let elapsedSec = 0;
    let lastAzimuthSent = 999;
    let firstFrameNotified = false;
    let lowQualityMode = false;
    const fpsSamples: number[] = [];
    const _nightTint = new THREE.Color('#6a7b96');
    const _wetTint = new THREE.Color('#7f94a3');
    const _dayWhite = new THREE.Color('#ffffff');
    const _tmpGroundColor = new THREE.Color();

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      if (!sync) {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      gl.flush();
      const poll = () => {
        const state = gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const requestRender = () => {
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = requestAnimationFrame((now) => {
        renderDirty = false;
        const rawDt = (now - lastTime) / 1000;
        const dt = Math.min(Math.max(rawDt, 0.001), 0.1);
        lastTime = now;
        elapsedSec += dt;

        // Track rolling FPS during continuous motion -> trigger automatic low-quality fallback if < 30fps
        if (!isSoftwareGl && !lowQualityMode && rawDt > 0.002 && rawDt < 0.5) {
          fpsSamples.push(1 / rawDt);
          if (fpsSamples.length > CAMPUS_3D_TUNING.performance.fpsSampleFrames) {
            fpsSamples.shift();
            const avgFps = fpsSamples.reduce((a, b) => a + b, 0) / fpsSamples.length;
            if (avgFps < CAMPUS_3D_TUNING.performance.fpsSampleFrames * 0 + CAMPUS_3D_TUNING.performance.fpsFallbackThreshold) {
              lowQualityMode = true;
              renderer.shadowMap.enabled = false;
              keyLight.castShadow = false;
              renderer.setPixelRatio(1);
              composer?.setPixelRatio(1);
            }
          }
        }

        const env = envStateRef.current;
        const targetHours = env.liveTime ? getLocalDecimalHours() : env.timeHours;

        // 1) Update Seasons
        const seasonState = seasonSystem.update(
          dt,
          elapsedSec,
          env.season,
          canopies,
          lowQualityMode || isSoftwareGl,
        );

        // 2) Update Weather (smooth 1.5s crossfade)
        const preSnapNight = skySystem.getCurrentTimeHours() < 6 || skySystem.getCurrentTimeHours() > 18.5 ? 1 : 0;
        const weatherState = weatherSystem.update(
          dt,
          elapsedSec,
          env.weather,
          (scene.fog as THREE.FogExp2).color,
          preSnapNight,
          lowQualityMode || isSoftwareGl,
        );

        // 3) Update Sky, Solar/Lunar directional shadows & Atmosphere
        const snap = skySystem.update(
          dt,
          targetHours,
          weatherState.sunDim,
          seasonState.skyTint,
          seasonState.skyWarmth,
          weatherState.rainWeight,
        );

        keyLight.position.copy(snap.sunDir).multiplyScalar(92);
        keyLight.color.copy(snap.sunColor);
        keyLight.intensity = snap.sunIntensity;
        hemi.color.copy(snap.hemiSky);
        hemi.groundColor.copy(snap.hemiGround);
        hemi.intensity = snap.hemiIntensity;
        fillLight.color.copy(snap.fillColor);
        fillLight.intensity = snap.fillIntensity;

        const fog = scene.fog as THREE.FogExp2;
        fog.color.copy(snap.fogColor).lerp(new THREE.Color('#8e9fae'), weatherState.fogColorPull * 0.45);
        fog.density = snap.fogDensity * weatherState.fogDensityMultiplier;
        scene.background = fog.color;
        scene.environmentIntensity = THREE.MathUtils.lerp(0.65, 0.25, snap.nightFactor);
        renderer.toneMappingExposure = snap.exposure * (1 - weatherState.sunDim * 0.14);

        // 4) Update Ground Wetness, Seasonal Tint, Facade Window Glow & Streetlamp Pools
        _tmpGroundColor
          .copy(seasonState.groundTint)
          .lerp(_wetTint, weatherState.groundWetness * 0.48)
          .lerp(_nightTint, snap.nightFactor * 0.58);
        groundMat.color.copy(_tmpGroundColor);
        groundMat.roughness = THREE.MathUtils.lerp(0.92, 0.34, weatherState.groundWetness);
        groundMat.metalness = THREE.MathUtils.lerp(0.04, 0.22, weatherState.groundWetness);

        playgroundMat.color.copy(_tmpGroundColor);
        playgroundMat.roughness = THREE.MathUtils.lerp(0.92, 0.42, weatherState.groundWetness);
        lawnMat.color.copy(seasonState.lawnTint).lerp(_nightTint, snap.nightFactor * 0.55);

        const wallDim = THREE.MathUtils.lerp(1.0, 0.58, snap.nightFactor);
        heritageWallMat.color.copy(_dayWhite).multiplyScalar(wallDim);
        wallMat.color.copy(_dayWhite).multiplyScalar(wallDim);
        hostelWallMat.color.copy(_dayWhite).multiplyScalar(wallDim);

        const windowGlow = snap.windowGlow * 1.15;
        heritageWallMat.emissiveIntensity = windowGlow;
        wallMat.emissiveIntensity = windowGlow;
        hostelWallMat.emissiveIntensity = windowGlow * 1.1;
        glassMat.emissiveIntensity = 0.08 + snap.windowGlow * 0.42;

        bulbMat.emissiveIntensity = 0.12 + snap.lampIntensity * 2.1;
        lampPoolMat.opacity = snap.lampIntensity * 0.28;
        lampPools.visible = snap.lampIntensity > 0.04;

        // 5) Update Tree Canopy Wind Sway + Water Shader + Living Scene
        if (canopyMat.userData.shader) {
          canopyMat.userData.shader.uniforms.uWindTime.value = elapsedSec;
          canopyMat.userData.shader.uniforms.uWindStrength.value =
            seasonState.windStrength + weatherState.windBoost;
        }
        waterShader.update(
          elapsedSec,
          snap.horizonColor,
          snap.zenithColor,
          snap.sunDir,
          snap.sunColor,
          weatherState.rainWeight,
        );
        livingScene.update(dt, elapsedSec, env.livingScene && !reducedMotion, snap.nightFactor);

        // 6) Camera Presets & Orbit Damping
        let animating = false;
        if (presetTargetRef.current.active) {
          const factor = 6.5;
          camera.position.x = THREE.MathUtils.damp(camera.position.x, presetTargetRef.current.pos.x, factor, dt);
          camera.position.y = THREE.MathUtils.damp(camera.position.y, presetTargetRef.current.pos.y, factor, dt);
          camera.position.z = THREE.MathUtils.damp(camera.position.z, presetTargetRef.current.pos.z, factor, dt);
          controls.target.x = THREE.MathUtils.damp(controls.target.x, presetTargetRef.current.target.x, factor, dt);
          controls.target.y = THREE.MathUtils.damp(controls.target.y, presetTargetRef.current.target.y, factor, dt);
          controls.target.z = THREE.MathUtils.damp(controls.target.z, presetTargetRef.current.target.z, factor, dt);

          if (camera.position.distanceTo(presetTargetRef.current.pos) < 0.12) {
            presetTargetRef.current.active = false;
          } else {
            animating = true;
          }
        }

        if (compact && !userInteractedRef.current && !presetTargetRef.current.active && !autoRotateRef.current && scrollProgressPropRef.current && !reducedMotion) {
          const p = THREE.MathUtils.clamp(scrollProgressPropRef.current.current, 0, 1);
          const angleOffset = p * 0.42;
          const baseDx = OVERVIEW_POS[0] - OVERVIEW_TARGET[0];
          const baseDz = OVERVIEW_POS[2] - OVERVIEW_TARGET[2];
          const cosA = Math.cos(angleOffset);
          const sinA = Math.sin(angleOffset);
          const targetCamX = OVERVIEW_TARGET[0] + baseDx * cosA - baseDz * sinA;
          const targetCamZ = OVERVIEW_TARGET[2] + baseDx * sinA + baseDz * cosA;
          const targetCamY = OVERVIEW_POS[1] - p * 12;
          camera.position.x = THREE.MathUtils.damp(camera.position.x, targetCamX, 5.5, dt);
          camera.position.y = THREE.MathUtils.damp(camera.position.y, targetCamY, 5.5, dt);
          camera.position.z = THREE.MathUtils.damp(camera.position.z, targetCamZ, 5.5, dt);
        }

        if (autoRotateRef.current && !presetTargetRef.current.active && !env.lockAngle) {
          controls.autoRotate = true;
          controls.autoRotateSpeed = 0.65;
          animating = true;
        } else {
          controls.autoRotate = false;
        }

        const t = now * 0.002;
        animatedMarkers.forEach((m, idx) => {
          m.rotation.y = t + idx * 0.6;
          m.position.y = (m.userData.baseY as number) + Math.sin(t * 1.3 + idx) * 0.14;
        });

        const dampingChanged = controls.update();
        const azDeg = Math.round(THREE.MathUtils.radToDeg(controls.getAzimuthalAngle()));
        if (azDeg !== lastAzimuthSent) {
          lastAzimuthSent = azDeg;
          onAzimuthChangeRef.current?.(azDeg);
        }

        const timeSettling = Math.abs(targetHours - skySystem.getCurrentTimeHours()) > 0.015;
        const continuousEnv =
          !reducedMotion &&
          (env.livingScene ||
            env.liveTime ||
            weatherState.isAnimating ||
            seasonState.isAnimating ||
            timeSettling ||
            !isSoftwareGl);

        // Render via UnrealBloomPass composer during twilight/night when GPU allows; direct render otherwise
        const useBloom =
          Boolean(composer && bloomPass) &&
          !isSoftwareGl &&
          !lowQualityMode &&
          snap.bloomStrength > 0.08;
        if (useBloom && composer && bloomPass) {
          bloomPass.strength = snap.bloomStrength;
          composer.render();
        } else {
          renderer.render(scene, camera);
        }

        if (!firstFrameNotified) {
          firstFrameNotified = true;
          setSceneReady(true);
        }

        const done = () => {
          renderBusy = false;
          if (renderDirty || animating || dampingChanged || continuousEnv) {
            requestRender();
          }
        };
        if (isSoftwareGl) afterDraw(done);
        else done();
      });
    };

    requestRenderRef.current = requestRender;
    requestRender();

    const onControlStart = () => {
      userInteractedRef.current = true;
      presetTargetRef.current.active = false;
    };
    const onControlChange = () => requestRender();
    controls.addEventListener('start', onControlStart);
    controls.addEventListener('change', onControlChange);

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let lastHover = 0;

    const updatePointer = (e: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    };

    const onPointerMove = (e: PointerEvent) => {
      const now = performance.now();
      if (now - lastHover < 65) return;
      lastHover = now;
      updatePointer(e);
      raycaster.setFromCamera(pointer, camera);

      const markerHits = raycaster.intersectObjects(clickableIssueMeshes, false);
      if (markerHits.length > 0) {
        const issue = markerHits[0].object.userData.issue as MapIssueMarker;
        const text = `${issue.ticket_id} · ${getMarkerStatusVisual(issue.status).label}`;
        renderer.domElement.style.cursor = 'pointer';
        setHoveredText(text);
        onHoverChangeRef.current?.(text);
        return;
      }

      const buildingHits = raycaster.intersectObjects(clickableMeshes, false);
      if (buildingHits.length > 0) {
        const lm = buildingHits[0].object.userData.landmark as MitsLandmark;
        renderer.domElement.style.cursor = 'pointer';
        setHoveredText(lm.name);
        onHoverChangeRef.current?.(lm.name);
        return;
      }

      renderer.domElement.style.cursor = 'grab';
      setHoveredText(null);
      onHoverChangeRef.current?.(null);
    };

    const onClick = (e: MouseEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);

      const markerHits = raycaster.intersectObjects(clickableIssueMeshes, false);
      if (markerHits.length > 0) {
        const issue = markerHits[0].object.userData.issue as MapIssueMarker;
        const lm = markerHits[0].object.userData.landmark as MitsLandmark;
        presetTargetRef.current.pos.set(...lm.presetPos);
        presetTargetRef.current.target.set(...lm.presetTarget);
        presetTargetRef.current.active = true;
        requestRender();
        onSelectIssueRef.current?.(issue);
        return;
      }

      const buildingHits = raycaster.intersectObjects(clickableMeshes, false);
      if (buildingHits.length > 0) {
        const lm = buildingHits[0].object.userData.landmark as MitsLandmark;
        presetTargetRef.current.pos.set(...lm.presetPos);
        presetTargetRef.current.target.set(...lm.presetTarget);
        presetTargetRef.current.active = true;
        requestRender();
        onSelectRef.current?.(toSelection(lm));
      }
    };

    renderer.domElement.addEventListener('pointermove', onPointerMove, { passive: true });
    renderer.domElement.addEventListener('click', onClick);

    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.max(entry.contentRect.width, 1);
        const h = Math.max(entry.contentRect.height, 1);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
        composer?.setSize(w, h);
        bloomPass?.resolution.set(Math.floor(w * 0.5), Math.floor(h * 0.5));
        requestRender();
      }
    });
    ro.observe(container);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setWebglFailed(true);
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);

    const onWindowScroll = () => {
      if (compact && !userInteractedRef.current) {
        requestRender();
      }
    };
    if (compact) {
      window.addEventListener('scroll', onWindowScroll, { passive: true });
    }

    return () => {
      if (compact) window.removeEventListener('scroll', onWindowScroll);
      if (controlsApiRef) controlsApiRef.current = null;
      syncEnvRef.current = null;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      ro.disconnect();
      controls.removeEventListener('start', onControlStart);
      controls.removeEventListener('change', onControlChange);
      controls.dispose();
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('click', onClick);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      skySystem.dispose();
      seasonSystem.dispose();
      weatherSystem.dispose();
      waterShader.dispose();
      livingScene.dispose();
      composer?.dispose();
      bloomPass?.dispose();
      outputPass?.dispose();
      extraEdgeGeos.forEach((g) => g.dispose());
      stylizedEdgeMat.dispose();
      lampPoolGeo.dispose();
      lampPoolMat.dispose();
      lampPoolTex.dispose();
      sprites.forEach((s) => {
        s.tex.dispose();
        s.sprite.material.dispose();
      });
      pendingGeo.dispose();
      assignedGeo.dispose();
      progressGeo.dispose();
      verifyGeo.dispose();
      resolvedGeo.dispose();
      pendingMat.dispose();
      assignedMat.dispose();
      progressMat.dispose();
      verifyMat.dispose();
      resolvedMat.dispose();
      selectedMarkerMat.dispose();
      scene.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          m.geometry.dispose();
          if (Array.isArray(m.material)) {
            m.material.forEach((mat) => mat.dispose());
          } else {
            m.material.dispose();
          }
        }
      });
      envTex.dispose();
      groundTex.dispose();
      playgroundTex.dispose();
      heritageTex.dispose();
      modernTex.dispose();
      hostelTex.dispose();
      heritageEmissiveTex.dispose();
      modernEmissiveTex.dispose();
      hostelEmissiveTex.dispose();
      bballTex.dispose();
      vballTex.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [compact]);

  if (webglFailed) {
    return (
      <div className="w-full h-full min-h-[360px] rounded-2xl bg-[#070B14] border border-white/10 flex flex-col items-center justify-center p-6 text-center gap-3">
        <Layers className="w-8 h-8 text-cyan-400" />
        <p className="text-sm font-medium text-white">MITS Gwalior Campus Map Preview</p>
        <p className="text-xs text-slate-400 max-w-sm">
          3D hardware acceleration is unavailable in this browser session. Switch to 2D view to inspect campus buildings and rooms.
        </p>
      </div>
    );
  }

  return (
    <div
      data-lenis-prevent={!compact ? true : undefined}
      className={`relative w-full overflow-hidden bg-[#05070D] ${
        compact ? 'h-[390px] sm:h-[450px] rounded-2xl border border-white/10' : 'h-full'
      }`}
    >
      <div ref={mountRef} className={`w-full h-full ${compact ? '' : 'touch-none'}`} />

      {!sceneReady && (
        <div
          className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center transition-opacity duration-300"
          style={{ backgroundColor: 'rgba(11, 22, 44, 0.9)' }}
        >
          <div className="flex items-center gap-2.5 px-4 py-2.5 rounded-2xl border border-white/15 bg-[#0B162C] text-xs font-medium text-slate-100 shadow-2xl">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse" />
            <span>Generating MITS 3D campus...</span>
          </div>
        </div>
      )}

      {!hideTopHint && (
        <div
          className="pointer-events-none absolute top-4 left-4 z-10 px-3 py-1.5 rounded-xl border border-white/10 text-xs font-medium text-slate-200 flex items-center gap-2"
          style={{ backgroundColor: 'rgba(11, 22, 44, 0.94)' }}
        >
          <Compass className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
          <span className="truncate max-w-[65vw] sm:max-w-md">
            {hoveredText
              ? `Click · ${hoveredText}`
              : selectedBuilding
                ? `Selected · ${selectedBuilding}`
                : 'MITS Gwalior 3D Campus · Drag to orbit, scroll to zoom'}
          </span>
        </div>
      )}

      {!hideCameraDock && (
        <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-10 flex flex-col items-center max-w-[95vw]">
          <button
            type="button"
            onClick={() => setDockCollapsed((c) => !c)}
            className="px-3 py-1 rounded-t-xl border border-b-0 border-white/10 text-[11px] font-medium text-slate-300 hover:text-white flex items-center gap-1"
            style={{ backgroundColor: 'rgba(11, 22, 44, 0.94)' }}
          >
            {dockCollapsed ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
            <span>{dockCollapsed ? 'Show Controls' : 'Hide Controls'}</span>
          </button>

          {!dockCollapsed && (
            <div
              className="flex flex-wrap items-center justify-center gap-1.5 p-1.5 rounded-2xl border border-white/12 shadow-2xl"
              style={{ backgroundColor: 'rgba(11, 22, 44, 0.94)' }}
            >
              {CAMERA_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  data-sound="toggle"
                  onClick={() => selectPreset(preset)}
                  className={`px-2.5 py-1.5 rounded-xl text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                    activePreset === preset.id
                      ? 'bg-blue-600 text-white border border-blue-400/50'
                      : 'text-slate-300 hover:text-white hover:bg-white/[0.06] border border-transparent'
                  }`}
                >
                  {preset.label}
                </button>
              ))}

              <span className="h-5 w-px bg-white/10 mx-0.5 hidden sm:inline-block" />

              {!compact && onToggleHotspotMode && (
                <button
                  type="button"
                  onClick={onToggleHotspotMode}
                  className={`px-2.5 py-1.5 rounded-xl text-xs font-medium inline-flex items-center gap-1.5 border transition-colors ${
                    hotspotMode
                      ? 'bg-amber-500/25 text-amber-200 border-amber-400/45'
                      : 'text-slate-300 hover:text-white hover:bg-white/[0.06] border-transparent'
                  }`}
                  title="Highlight campus complaint hotspots"
                >
                  <Flame className="w-3.5 h-3.5" />
                  <span>Hotspots</span>
                </button>
              )}

              {controlledDaylight === undefined && (
                <button
                  type="button"
                  onClick={() => setInternalDaylight((d) => !d)}
                  className={`px-2.5 py-1.5 rounded-xl text-xs font-medium inline-flex items-center gap-1.5 border transition-colors ${
                    daylightMode
                      ? 'bg-amber-500/20 text-amber-200 border-amber-400/40'
                      : 'text-slate-300 hover:text-white hover:bg-white/[0.06] border-transparent'
                  }`}
                  title="Toggle campus lighting"
                >
                  {daylightMode ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
                  <span>{daylightMode ? 'Daylight' : 'Night'}</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setAutoRotate((r) => !r)}
                className={`px-2.5 py-1.5 rounded-xl text-xs font-medium inline-flex items-center gap-1.5 border transition-colors ${
                  autoRotate
                    ? 'bg-violet-500/25 text-violet-200 border-violet-400/40'
                    : 'text-slate-300 hover:text-white hover:bg-white/[0.06] border-transparent'
                }`}
                title="Auto-orbit campus"
              >
                <RotateCw className="w-3.5 h-3.5" />
                <span>Orbit</span>
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
