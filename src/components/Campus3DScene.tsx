import { useEffect, useMemo, useRef, useState, type MutableRefObject } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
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
  controlsApiRef?: MutableRefObject<Campus3DControlApi | null>;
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

const OVERVIEW_POS: [number, number, number] = [8, 66, 72];
const OVERVIEW_TARGET: [number, number, number] = [-4, 1, -10];

const CAMERA_PRESETS: CameraPreset[] = [
  { id: 'overview', label: 'MITS Overview', pos: OVERVIEW_POS, target: OVERVIEW_TARGET },
  {
    id: 'main',
    label: 'Main Building',
    landmarkId: 'main-building',
    pos: [14, 22, 34],
    target: [2.5, 2.0, 11.5],
  },
  {
    id: 'new-acad',
    label: 'New Academic',
    landmarkId: 'new-academic',
    pos: [10, 17, 12],
    target: [1.5, 2.2, -4.5],
  },
  {
    id: 'arch',
    label: 'Architecture Wing',
    landmarkId: 'arch-lt',
    pos: [31, 16, 11],
    target: [19.5, 2.0, -3.5],
  },
  {
    id: 'playground',
    label: 'Playground',
    landmarkId: 'playground',
    pos: [26, 24, -8],
    target: [12.5, 0.5, -27.5],
  },
  {
    id: 'hostels',
    label: 'Hostels',
    landmarkId: 'boys-hostel',
    pos: [14, 26, -34],
    target: [-10, 2, -55],
  },
  {
    id: 'courts',
    label: 'Courts & Gates',
    landmarkId: 'courts',
    pos: [33, 16, 45],
    target: [12, 1, 34],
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

  // Deterministic organic satellite ground variation (turf, soil, canopy shadows)
  for (let i = 0; i < 420; i++) {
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

  // Surrounding urban Gwalior neighborhood ground blocks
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
  drawSurroundingNeighborhood(-92, 48, 92, 92, 46); // South across Racecourse Rd
  drawSurroundingNeighborhood(-92, -92, 92, -77, 42); // North across Indramani Nagar Marg
  drawSurroundingNeighborhood(31, -76, 92, 44, 34); // East across Jubilee Rd
  drawSurroundingNeighborhood(-92, -76, -54, 44, 34); // West Mela Ground / Residential

  // Dense dark-emerald northern woodland belt separating Girls Hostel & Boys Hostels
  ctx.fillStyle = daylight ? '#1F3B20' : 'rgba(6, 44, 34, 0.65)';
  ctx.beginPath();
  ctx.roundRect(wx(-52), wz(-74), wx(26) - wx(-52), wz(-36) - wz(-74), 26);
  ctx.fill();

  // Campus manicured lawn fields (Stage Ground, Statue Ground, Central Academic Quads)
  ctx.fillStyle = daylight ? '#386839' : 'rgba(13, 59, 46, 0.48)';
  ctx.beginPath();
  ctx.roundRect(wx(-9.5), wz(25.5), wx(14) - wx(-9.5), wz(43) - wz(25.5), 16);
  ctx.fill();
  ctx.beginPath();
  ctx.roundRect(wx(-28), wz(25.5), wx(-14) - wx(-28), wz(42) - wz(25.5), 16);
  ctx.fill();
  ctx.beginPath();
  ctx.roundRect(wx(-29), wz(4), wx(-14) - wx(-29), wz(23) - wz(4), 16);
  ctx.fill();

  // Statue Ground diagonal walkways & inner square
  ctx.strokeStyle = daylight ? '#C8C1B4' : '#334155';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(wx(-26), wz(25.5));
  ctx.lineTo(wx(-15), wz(36.5));
  ctx.moveTo(wx(-15), wz(25.5));
  ctx.lineTo(wx(-26), wz(36.5));
  ctx.stroke();

  // Google-Maps-style translucent paved road ribbons & curbs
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

  // Outer edges for main arteries
  drawRoad([[-92, 45.5], [92, 45.5]], 54, roadEdge); // Racecourse Rd
  drawRoad([[-92, -74.0], [92, -74.0]], 40, roadEdge); // Indramani Nagar Marg
  drawRoad([[-12, 45.5], [-12, -44]], 36, roadEdge); // Main Campus Drive
  drawRoad([[27.5, 45.5], [27.5, -74.0]], 38, roadEdge); // East Jubilee Rd
  drawRoad([[-52, -10.5], [27.5, -10.5]], 32, roadEdge); // Cross-Campus Ave

  // 1) Racecourse Road & Mela Rd (South W-E arterial)
  drawRoad([[-92, 45.5], [92, 45.5]], 46, mainAsphalt);
  // 2) Indramani Nagar Marg (Far North W-E perimeter behind Boys Hostel No. 1)
  drawRoad([[-92, -74.0], [92, -74.0]], 32, mainAsphalt);
  // 3) East Perimeter / Jubilee Road (Gate No. 2 -> Diamond Jubilee Gate -> Indramani Nagar)
  drawRoad([[27.5, 45.5], [27.5, -74.0]], 30, mainAsphalt);
  // 4) Main Campus Drive (MITS Main Gate -> N along x=-12 -> Woodland loop)
  drawRoad([[-12, 45.5], [-12, -44], [-14, -54]], 28, innerRoad);
  // 5) Cross-Campus Avenue (West Campus -> Main Drive -> Diamond Jubilee Gate)
  drawRoad([[-52, -10.5], [-12, -10.5], [27.5, -10.5]], 26, innerRoad);
  // 6) Girls Hostel Rd (turns N at x=-27.5 up to z=-34, hooks E per Google Maps Photo 2)
  drawRoad([[-27.5, -10.5], [-27.5, -34.0], [-21.0, -34.0]], 20, innerRoad);
  // 7) Boys Hostel Northern Woodland Loop (far north of Playground & separated from Girls Hostel)
  drawRoad([[-14, -54], [-18, -64], [-4, -70], [8, -64], [5, -50], [-12, -44]], 18, innerRoad);
  drawRoad([[-4, -70], [-4, -74.0]], 18, innerRoad);
  // 8) Main Building South Drive + East Academic Spine (separating Main Bldg & Library/Canteen/Arch)
  drawRoad([[-12, 23.5], [27.5, 23.5]], 20, innerRoad);
  drawRoad([[15.2, 23.5], [15.2, -10.5]], 18, innerRoad);
  drawRoad([[2.5, 23.5], [2.5, 19.8]], 20, innerRoad);
  // 9) U-loop Stage Ground drive & South-East Courts drive
  drawRoad([[-3, 45.5], [-3, 38.0], [7, 38.0], [7, 45.5]], 15, innerRoad);
  drawRoad([[-12, 39.5], [27.5, 39.5]], 15, innerRoad);
  // 10) West Campus Service Loop (MBA / Water Tank / Girls Hostel access)
  drawRoad([[-33, 23.5], [-12, 23.5]], 15, innerRoad);
  drawRoad([[-34, 5.5], [-12, 5.5]], 15, innerRoad);
  drawRoad([[-34, 5.5], [-34, -10.5]], 15, innerRoad);

  // Main Building Entrance Roundabout (front of Startup Cell / Civil Dept portico)
  ctx.fillStyle = daylight ? '#A8B1BC' : '#1E293B';
  ctx.beginPath();
  ctx.arc(wx(2.5), wz(23.5), 24, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = daylight ? '#7B8490' : '#141D2E';
  ctx.beginPath();
  ctx.arc(wx(2.5), wz(23.5), 20, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = daylight ? '#386839' : '#0D3B2E';
  ctx.beginPath();
  ctx.arc(wx(2.5), wz(23.5), 10, 0, Math.PI * 2);
  ctx.fill();

  // Subtle dashed centerlines on major roads
  ctx.setLineDash([14, 14]);
  drawRoad([[-92, 45.5], [92, 45.5]], 2.5, laneColor);
  drawRoad([[-92, -74.0], [92, -74.0]], 2, laneColor);
  drawRoad([[-12, 45.5], [-12, -10.5]], 2, laneColor);
  drawRoad([[-52, -10.5], [27.5, -10.5]], 2, laneColor);
  drawRoad([[27.5, 45.5], [27.5, -74.0]], 2, laneColor);
  ctx.setLineDash([]);

  // Parking Bays
  const drawParking = (px: number, pz: number, pw: number, pd: number) => {
    ctx.fillStyle = daylight ? '#5D6672' : '#172133';
    ctx.strokeStyle = 'rgba(248, 250, 252, 0.42)';
    ctx.lineWidth = 2;
    ctx.fillRect(wx(px), wz(pz), wx(px + pw) - wx(px), wz(pz + pd) - wz(pz));
    ctx.strokeRect(wx(px), wz(pz), wx(px + pw) - wx(px), wz(pz + pd) - wz(pz));
  };
  drawParking(-9, 40.5, 9.0, 3.6);
  drawParking(-27, 24.5, 8.5, 4.0);
  drawParking(20, 24.5, 5.5, 4.0);

  // Clean Google Maps-style street labels
  ctx.fillStyle = daylight ? 'rgba(255, 255, 255, 0.86)' : 'rgba(203, 213, 225, 0.65)';
  ctx.font = '700 19px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('RACECOURSE RD', wx(-5), wz(46.2));
  ctx.fillText('MELA RD', wx(-44), wz(46.2));
  ctx.fillText('INDRAMANI NAGAR MARG', wx(-18), wz(-73.3));
  ctx.fillText('JUBILEE RD', wx(28.5), wz(-2));
  ctx.font = '700 16px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('GIRLS HOSTEL RD', wx(-26.3), wz(-22));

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
  controlsApiRef,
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
  const applyLightingRef = useRef<((day: boolean) => void) | null>(null);

  const [activePreset, setActivePreset] = useState('overview');
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [hoveredText, setHoveredText] = useState<string | null>(null);
  const [internalDaylight, setInternalDaylight] = useState(true);
  const daylightMode = controlledDaylight ?? internalDaylight;
  const [autoRotate, setAutoRotate] = useState(false);
  const [webglFailed, setWebglFailed] = useState(false);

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
    applyLightingRef.current?.(daylightMode);
  }, [daylightMode]);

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
    renderer.toneMappingExposure = 1.06;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(daylightMode ? 0x87b5d8 : 0x05070d);
    scene.fog = new THREE.FogExp2(daylightMode ? 0x87b5d8 : 0x05070d, daylightMode ? 0.0028 : 0.0055);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(40, width / height, 0.5, 400);
    camera.position.set(...OVERVIEW_POS);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl && !reducedMotion;
    controls.dampingFactor = 0.06;
    controls.maxPolarAngle = Math.PI / 2 - 0.08;
    controls.minDistance = 12;
    controls.maxDistance = 160;
    controls.target.set(...OVERVIEW_TARGET);

    // Lighting (Natural Sunlit Architectural Daylight + Twilight toggle)
    const hemi = new THREE.HemisphereLight(
      daylightMode ? 0xe0f2fe : 0x7dd3fc,
      daylightMode ? 0x355e3b : 0x0f172a,
      daylightMode ? 1.25 : 0.85,
    );
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(
      daylightMode ? 0xfff8e7 : 0xfff1d6,
      daylightMode ? 2.25 : 1.75,
    );
    keyLight.position.set(42, 68, 36);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.left = -85;
    keyLight.shadow.camera.right = 85;
    keyLight.shadow.camera.top = 85;
    keyLight.shadow.camera.bottom = -85;
    keyLight.shadow.camera.near = 8;
    keyLight.shadow.camera.far = 175;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(
      daylightMode ? 0xbae6fd : 0x8b5cf6,
      daylightMode ? 0.52 : 0.55,
    );
    fillLight.position.set(-44, 24, -36);
    scene.add(fillLight);

    // Procedural architectural window textures
    const heritageTex = createFacadeWindowTexture('#DDD4C0', '#C4B79E', '#334155', 2, 10);
    heritageTex.anisotropy = renderer.capabilities.getMaxAnisotropy();
    const modernTex = createFacadeWindowTexture('#E2DFD5', '#CBD5E1', '#1E3A5F', 3, 10);
    modernTex.anisotropy = renderer.capabilities.getMaxAnisotropy();
    const hostelTex = createFacadeWindowTexture('#E7D5C7', '#CBB6A6', '#2B3E52', 3, 12);
    hostelTex.anisotropy = renderer.capabilities.getMaxAnisotropy();

    // Shared materials (auto-adapt nicely on daylight/night toggle)
    let groundTex = createCampusGroundTexture(daylightMode);
    groundTex.anisotropy = renderer.capabilities.getMaxAnisotropy();
    const groundMat = new THREE.MeshStandardMaterial({
      map: groundTex,
      roughness: 0.92,
      metalness: 0.04,
    });
    const heritageWallMat = new THREE.MeshStandardMaterial({
      map: heritageTex,
      color: daylightMode ? 0xffffff : 0x475569,
      roughness: 0.72,
      metalness: 0.08,
    });
    const wallMat = new THREE.MeshStandardMaterial({
      map: modernTex,
      color: daylightMode ? 0xffffff : 0x475569,
      roughness: 0.68,
      metalness: 0.1,
    });
    const hostelWallMat = new THREE.MeshStandardMaterial({
      map: hostelTex,
      color: daylightMode ? 0xffffff : 0x475569,
      roughness: 0.74,
      metalness: 0.08,
    });
    const heritageRedMat = new THREE.MeshStandardMaterial({
      color: 0xa43f35,
      roughness: 0.65,
      metalness: 0.08,
    });
    const porticoStoneMat = new THREE.MeshStandardMaterial({
      color: daylightMode ? 0xd6cfc2 : 0x475569,
      roughness: 0.65,
      metalness: 0.12,
    });
    const plinthMat = new THREE.MeshStandardMaterial({
      color: daylightMode ? 0x94a3b8 : 0x0f172a,
      roughness: 0.85,
      metalness: 0.1,
    });
    const roofSlabMat = new THREE.MeshStandardMaterial({
      color: daylightMode ? 0xcfd6de : 0x64748b,
      roughness: 0.6,
      metalness: 0.18,
    });
    const roofTrimMat = new THREE.MeshStandardMaterial({
      color: daylightMode ? 0x64748b : 0x475569,
      roughness: 0.42,
      metalness: 0.5,
    });
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: 0x1d4ed8,
      roughness: 0.12,
      metalness: 0.12,
      transmission: isSoftwareGl ? 0 : 0.35,
      transparent: true,
      opacity: isSoftwareGl ? 0.65 : 0.84,
      ior: 1.5,
      clearcoat: 1.0,
    });
    const solarMat = new THREE.MeshStandardMaterial({
      color: 0x0f3b5f,
      roughness: 0.22,
      metalness: 0.82,
    });
    const accentBlueMat = new THREE.MeshStandardMaterial({
      color: 0x2563eb,
      emissive: 0x1d4ed8,
      emissiveIntensity: daylightMode ? 0.15 : 0.55,
      roughness: 0.3,
      metalness: 0.55,
    });
    const waterTankMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      roughness: 0.45,
      metalness: 0.3,
    });
    const templeStoneMat = new THREE.MeshStandardMaterial({
      color: 0xc26a28,
      roughness: 0.68,
      metalness: 0.12,
    });
    const lawnMat = new THREE.MeshStandardMaterial({
      color: daylightMode ? 0x3b7a44 : 0x0d3b2e,
      roughness: 0.9,
      metalness: 0.02,
    });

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
      group.traverse((child) => {
        if ((child as THREE.Mesh).isMesh) {
          child.castShadow = true;
          child.receiveShadow = true;
          child.userData = { kind: 'landmark', landmark: lm };
          clickableMeshes.push(child);
        }
      });
      scene.add(group);
    };

    // -------------------------------------------------------------------------
    // 1. MAIN BUILDING (Straight Orthogonal Heritage Dual-Courtyard Complex)
    // -------------------------------------------------------------------------
    {
      const lm = LANDMARK_BY_ID.get('main-building')!;
      const g = new THREE.Group();
      const plinth = new THREE.Mesh(new THREE.BoxGeometry(22.6, 0.5, 14.2), plinthMat);
      plinth.position.y = 0.25;

      // West Square Courtyard Wing (Civil / Startup Cell side)
      const wSouth = new THREE.Mesh(new THREE.BoxGeometry(10.6, 3.8, 2.5), heritageWallMat);
      wSouth.position.set(-5.3, 2.4, 5.1);
      const wNorth = new THREE.Mesh(new THREE.BoxGeometry(10.6, 3.8, 2.5), heritageWallMat);
      wNorth.position.set(-5.3, 2.4, -4.6);
      const wWest = new THREE.Mesh(new THREE.BoxGeometry(2.5, 3.8, 12.2), heritageWallMat);
      wWest.position.set(-9.5, 2.4, 0.25);

      // Central Heritage Spine & Portico
      const centerSpine = new THREE.Mesh(new THREE.BoxGeometry(2.6, 4.4, 12.4), heritageWallMat);
      centerSpine.position.set(0.0, 2.7, 0.25);

      // East Courtyard Wing (aligned straight with West wing & East Spine road)
      const eSouth = new THREE.Mesh(new THREE.BoxGeometry(10.6, 3.8, 2.5), heritageWallMat);
      eSouth.position.set(5.3, 2.4, 5.1);
      const eNorth = new THREE.Mesh(new THREE.BoxGeometry(10.6, 3.8, 2.5), heritageWallMat);
      eNorth.position.set(5.3, 2.4, -4.6);
      const eEast = new THREE.Mesh(new THREE.BoxGeometry(2.5, 3.8, 12.2), heritageWallMat);
      eEast.position.set(9.5, 2.4, 0.25);

      // Green inner lawns inside the two courtyards
      const lawnW = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.14, 6.6), lawnMat);
      lawnW.position.set(-4.8, 0.56, 0.25);
      const lawnE = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.14, 6.6), lawnMat);
      lawnE.position.set(4.8, 0.56, 0.25);

      // Flat cornice roof parapets
      const roofW = new THREE.Mesh(new THREE.BoxGeometry(11.0, 0.25, 2.7), roofSlabMat);
      roofW.position.set(-5.3, 4.4, 5.1);
      const roofE = new THREE.Mesh(new THREE.BoxGeometry(11.0, 0.25, 2.7), roofSlabMat);
      roofE.position.set(5.3, 4.4, 5.1);
      const roofN = new THREE.Mesh(new THREE.BoxGeometry(21.6, 0.25, 2.7), roofSlabMat);
      roofN.position.set(0, 4.4, -4.6);

      // Front Ceremonial Entrance Portico + Columns + Heritage Central Dome
      const entrancePortal = new THREE.Mesh(new THREE.BoxGeometry(4.0, 4.4, 2.7), heritageRedMat);
      entrancePortal.position.set(0.0, 2.7, 5.1);
      const entranceGlass = new THREE.Mesh(new THREE.BoxGeometry(2.4, 2.8, 2.78), glassMat);
      entranceGlass.position.set(0.0, 2.1, 5.1);
      const porticoSlab = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.35, 2.8), roofSlabMat);
      porticoSlab.position.set(0.0, 2.95, 7.0);
      const domeDrum = new THREE.Mesh(new THREE.CylinderGeometry(1.9, 2.2, 1.1, 20), porticoStoneMat);
      domeDrum.position.set(0.0, 5.4, 0.25);
      const domeCap = new THREE.Mesh(
        new THREE.SphereGeometry(1.8, 20, 14, 0, Math.PI * 2, 0, Math.PI / 2),
        roofSlabMat,
      );
      domeCap.position.set(0.0, 5.95, 0.25);

      g.add(
        plinth,
        wSouth,
        wNorth,
        wWest,
        centerSpine,
        eSouth,
        eNorth,
        eEast,
        lawnW,
        lawnE,
        roofW,
        roofE,
        roofN,
        entrancePortal,
        entranceGlass,
        porticoSlab,
        domeDrum,
        domeCap,
      );
      for (const px of [-1.7, -0.55, 0.55, 1.7]) {
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.17, 2.4, 10), porticoStoneMat);
        col.position.set(px, 1.6, 8.0);
        g.add(col);
      }
      // Rooftop solar panel arrays clearly visible on north & west wings in satellite photo
      for (const sx of [-5.5, 5.5]) {
        const solar = new THREE.Mesh(new THREE.BoxGeometry(6.6, 0.12, 1.5), solarMat);
        solar.position.set(sx, 4.6, -4.6);
        solar.rotation.x = 0.22;
        g.add(solar);
      }
      const solarWest = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.12, 7.6), solarMat);
      solarWest.position.set(-9.5, 4.45, 0.25);
      solarWest.rotation.z = -0.18;
      g.add(solarWest);
      registerLandmark(g, lm);
    }

    // -------------------------------------------------------------------------
    // 2. GOLDEN JUBILEE GARDEN MITS (Directly in front / South of New Academic Block)
    // -------------------------------------------------------------------------
    {
      const garden = new THREE.Group();
      garden.position.set(2.0, 0, 0.5);
      const gardenTurf = new THREE.Mesh(new THREE.BoxGeometry(18.0, 0.14, 4.8), lawnMat);
      gardenTurf.position.y = 0.07;
      gardenTurf.receiveShadow = true;
      const plaza = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.6, 0.22, 20), porticoStoneMat);
      plaza.position.y = 0.14;
      const fountain = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.65, 0.45, 16), accentBlueMat);
      fountain.position.y = 0.35;
      garden.add(gardenTurf, plaza, fountain);
      scene.add(garden);
    }

    // -------------------------------------------------------------------------
    // 3. WORKSHOP BLOCK (Sawtooth Bays BEHIND / North of New Academic Block)
    // -------------------------------------------------------------------------
    {
      const lm = LANDMARK_BY_ID.get('workshop')!;
      const g = new THREE.Group();
      const plinth = new THREE.Mesh(new THREE.BoxGeometry(10.8, 0.4, 4.6), plinthMat);
      plinth.position.y = 0.2;
      const body = new THREE.Mesh(new THREE.BoxGeometry(10.0, 2.3, 3.8), wallMat);
      body.position.y = 1.55;
      g.add(plinth, body);
      for (let i = -2; i <= 2; i += 1) {
        const bay = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.76, 3.6, 3), roofTrimMat);
        bay.rotation.x = Math.PI / 2;
        bay.position.set(i * 1.9, 3.05, 0);
        const sky = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.22, 3.4), glassMat);
        sky.position.set(i * 1.9 + 0.22, 3.42, 0);
        sky.rotation.z = -0.35;
        g.add(bay, sky);
      }
      registerLandmark(g, lm);
    }

    // -------------------------------------------------------------------------
    // 3. NEW ACADEMIC BLOCK (AI Building — Straight North of Golden Jubilee Garden)
    // -------------------------------------------------------------------------
    {
      const lm = LANDMARK_BY_ID.get('new-academic')!;
      const g = new THREE.Group();
      const plinth = new THREE.Mesh(new THREE.BoxGeometry(17.4, 0.45, 5.8), plinthMat);
      plinth.position.y = 0.22;

      const southWing = new THREE.Mesh(new THREE.BoxGeometry(16.4, 4.4, 2.2), wallMat);
      southWing.position.set(0, 2.65, 1.35);
      const northWing = new THREE.Mesh(new THREE.BoxGeometry(16.4, 4.4, 2.2), wallMat);
      northWing.position.set(0, 2.65, -1.35);
      const atrium = new THREE.Mesh(new THREE.BoxGeometry(6.2, 4.7, 4.8), glassMat);
      atrium.position.set(0, 2.8, 0);

      const parapetS = new THREE.Mesh(new THREE.BoxGeometry(16.8, 0.26, 2.5), roofSlabMat);
      parapetS.position.set(0, 4.98, 1.35);
      const parapetN = new THREE.Mesh(new THREE.BoxGeometry(16.8, 0.26, 2.5), roofSlabMat);
      parapetN.position.set(0, 4.98, -1.35);
      const crown = new THREE.Mesh(new THREE.BoxGeometry(6.6, 0.52, 5.2), roofSlabMat);
      crown.position.set(0, 5.32, 0);

      g.add(plinth, southWing, northWing, atrium, parapetS, parapetN, crown);
      registerLandmark(g, lm);
    }

    // -------------------------------------------------------------------------
    // 4. DEPARTMENT OF ARCHITECTURE & LT-1/LT-2 (East Side / Diamond Jubilee Gate)
    //    Features the distinctive angled parallel white-roofed studio wings
    // -------------------------------------------------------------------------
    {
      const lm = LANDMARK_BY_ID.get('arch-lt')!;
      const g = new THREE.Group();
      const plinth = new THREE.Mesh(new THREE.BoxGeometry(11.6, 0.42, 7.6), plinthMat);
      plinth.position.y = 0.21;

      const archHall = new THREE.Mesh(new THREE.BoxGeometry(10.6, 3.6, 2.4), wallMat);
      archHall.position.set(0, 2.25, -2.0);
      const lt1 = new THREE.Mesh(new THREE.BoxGeometry(3.8, 3.2, 2.8), porticoStoneMat);
      lt1.position.set(-3.2, 2.05, 1.5);
      const lt2 = new THREE.Mesh(new THREE.BoxGeometry(3.8, 3.2, 2.8), porticoStoneMat);
      lt2.position.set(3.2, 2.05, 1.5);
      const studioCourt = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.14, 2.6), lawnMat);
      studioCourt.position.set(0, 0.48, 1.5);

      // Iconic angled parallel white-roofed Architecture Studio ribs visible in satellite photos
      for (const sx of [-3.4, -1.1, 1.2, 3.5]) {
        const rib = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.48, 2.5), roofSlabMat);
        rib.position.set(sx, 4.25, -2.0);
        rib.rotation.y = 0.42;
        g.add(rib);
      }

      const glassNorth = new THREE.Mesh(new THREE.BoxGeometry(8.6, 1.3, 2.5), glassMat);
      glassNorth.position.set(0, 2.45, -2.0);
      g.add(plinth, archHall, lt1, lt2, studioCourt, glassNorth);
      registerLandmark(g, lm);
    }

    // -------------------------------------------------------------------------
    // 5. ARCHITECTURE LAB & CAD STUDIOS (East Wing south of Dept. of Architecture)
    // -------------------------------------------------------------------------
    {
      const lm = LANDMARK_BY_ID.get('arch-lab')!;
      const g = new THREE.Group();
      const plinth = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.42, 6.2), plinthMat);
      plinth.position.y = 0.21;

      const studioLawn = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.14, 3.4), lawnMat);
      studioLawn.position.set(-1.6, 0.48, 0.8);
      const modelBay = new THREE.Mesh(new THREE.BoxGeometry(3.2, 3.3, 5.6), wallMat);
      modelBay.position.set(2.4, 2.05, 0);
      // Angled studio wings facing the courtyard matching Google Maps Photo 1
      for (let i = 0; i < 3; i++) {
        const wing = new THREE.Mesh(new THREE.BoxGeometry(1.3, 3.1, 3.2), wallMat);
        wing.position.set(-3.2 + i * 2.0, 1.95, -1.1);
        wing.rotation.y = 0.42;
        const wingRoof = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.24, 3.35), roofSlabMat);
        wingRoof.position.set(-3.2 + i * 2.0, 3.62, -1.1);
        wingRoof.rotation.y = 0.42;
        g.add(wing, wingRoof);
      }
      const roofBay = new THREE.Mesh(new THREE.BoxGeometry(3.5, 0.24, 5.9), roofSlabMat);
      roofBay.position.set(2.4, 3.82, 0);

      g.add(plinth, studioLawn, modelBay, roofBay);
      registerLandmark(g, lm);
    }

    // -------------------------------------------------------------------------
    // 6. MITS LIBRARY / LRC (East of Main Building along East Spine)
    // -------------------------------------------------------------------------
    {
      const lm = LANDMARK_BY_ID.get('library')!;
      const g = new THREE.Group();
      const base = new THREE.Mesh(new THREE.CylinderGeometry(4.6, 4.9, 0.42, 24), plinthMat);
      base.position.y = 0.21;
      const core = new THREE.Mesh(new THREE.CylinderGeometry(3.8, 3.8, 3.5, 24), wallMat);
      core.position.y = 2.18;
      const band = new THREE.Mesh(new THREE.CylinderGeometry(3.92, 3.92, 1.4, 24), glassMat);
      band.position.y = 2.45;
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(4.8, 4.4, 0.38, 24), roofSlabMat);
      cap.position.y = 4.1;
      const lantern = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.8, 0.65, 16), accentBlueMat);
      lantern.position.y = 4.55;
      g.add(base, core, band, cap, lantern);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const fin = new THREE.Mesh(new THREE.BoxGeometry(0.22, 3.5, 0.44), porticoStoneMat);
        fin.position.set(Math.cos(a) * 4.15, 2.18, Math.sin(a) * 4.15);
        fin.rotation.y = -a;
        g.add(fin);
      }
      registerLandmark(g, lm);
    }

    // -------------------------------------------------------------------------
    // 7. MBA BLOCK (West Campus Academic Zone)
    // -------------------------------------------------------------------------
    {
      const lm = LANDMARK_BY_ID.get('mba-block')!;
      const g = new THREE.Group();
      const plinth = new THREE.Mesh(new THREE.BoxGeometry(9.2, 0.45, 8.2), plinthMat);
      plinth.position.y = 0.22;
      const lower = new THREE.Mesh(new THREE.BoxGeometry(8.2, 2.4, 7.0), wallMat);
      lower.position.y = 1.65;
      const upper = new THREE.Mesh(new THREE.BoxGeometry(6.4, 2.0, 5.4), wallMat);
      upper.position.set(-0.3, 3.85, -0.3);
      const gl1 = new THREE.Mesh(new THREE.BoxGeometry(8.34, 1.05, 2.5), glassMat);
      gl1.position.set(0, 1.8, 1.8);
      const cap = new THREE.Mesh(new THREE.BoxGeometry(6.9, 0.3, 5.9), roofSlabMat);
      cap.position.set(-0.3, 4.95, -0.3);
      g.add(plinth, lower, upper, gl1, cap);
      registerLandmark(g, lm);
    }

    // -------------------------------------------------------------------------
    // 8. BOYS HOSTEL COMPLEX (Far North near Indramani Nagar Marg — Hostel 1 & 3)
    // -------------------------------------------------------------------------
    {
      const lm = LANDMARK_BY_ID.get('boys-hostel')!;
      const g = new THREE.Group();
      // Boys Hostel No. 1 (Large dual-wing complex beside Indramani Nagar Marg at world [-5, -68])
      const plinth1 = new THREE.Mesh(new THREE.BoxGeometry(16.0, 0.45, 7.6), plinthMat);
      plinth1.position.set(-2.0, 0.22, -6.5);
      const bh1North = new THREE.Mesh(new THREE.BoxGeometry(15.0, 3.8, 2.6), hostelWallMat);
      bh1North.position.set(-2.0, 2.35, -8.4);
      const bh1South = new THREE.Mesh(new THREE.BoxGeometry(15.0, 3.8, 2.6), hostelWallMat);
      bh1South.position.set(-2.0, 2.35, -4.6);
      const bh1Spine = new THREE.Mesh(new THREE.BoxGeometry(3.2, 3.8, 5.0), hostelWallMat);
      bh1Spine.position.set(-2.0, 2.35, -6.5);
      const roof1N = new THREE.Mesh(new THREE.BoxGeometry(15.4, 0.24, 2.9), roofSlabMat);
      roof1N.position.set(-2.0, 4.35, -8.4);
      const roof1S = new THREE.Mesh(new THREE.BoxGeometry(15.4, 0.24, 2.9), roofSlabMat);
      roof1S.position.set(-2.0, 4.35, -4.6);

      // Boys Hostel No. 3 (South edge of northern forest loop at world [0, -53])
      const plinth3 = new THREE.Mesh(new THREE.BoxGeometry(11.4, 0.42, 6.2), plinthMat);
      plinth3.position.set(3.0, 0.21, 8.5);
      const bh3Body = new THREE.Mesh(new THREE.BoxGeometry(10.6, 3.5, 3.0), hostelWallMat);
      bh3Body.position.set(3.0, 2.15, 8.5);
      const bh3Mess = new THREE.Mesh(new THREE.BoxGeometry(4.4, 2.4, 2.8), porticoStoneMat);
      bh3Mess.position.set(0.0, 1.6, 10.2);
      const roof3 = new THREE.Mesh(new THREE.BoxGeometry(11.0, 0.24, 3.3), roofSlabMat);
      roof3.position.set(3.0, 4.02, 8.5);

      const tank1 = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 1.0, 12), waterTankMat);
      tank1.position.set(4.0, 4.8, -8.4);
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
    // 9. GIRLS HOSTEL COMPLEX (West of Girls Hostel Rd, NW of Playground)
    // -------------------------------------------------------------------------
    {
      const lm = LANDMARK_BY_ID.get('girls-hostel')!;
      const g = new THREE.Group();
      const plinth = new THREE.Mesh(new THREE.BoxGeometry(14.2, 0.45, 10.6), plinthMat);
      plinth.position.y = 0.22;
      const wingA = new THREE.Mesh(new THREE.BoxGeometry(12.6, 3.8, 3.1), hostelWallMat);
      wingA.position.set(0, 2.35, -3.0);
      const wingB = new THREE.Mesh(new THREE.BoxGeometry(12.6, 3.8, 3.1), hostelWallMat);
      wingB.position.set(0, 2.35, 2.8);
      const westCorridor = new THREE.Mesh(new THREE.BoxGeometry(3.2, 3.8, 7.0), hostelWallMat);
      westCorridor.position.set(-4.7, 2.35, -0.1);
      const courtyardLawn = new THREE.Mesh(new THREE.BoxGeometry(8.2, 0.14, 2.8), lawnMat);
      courtyardLawn.position.set(1.2, 0.5, -0.1);
      const roofA = new THREE.Mesh(new THREE.BoxGeometry(13.0, 0.25, 3.4), roofSlabMat);
      roofA.position.set(0, 4.35, -3.0);
      const roofB = new THREE.Mesh(new THREE.BoxGeometry(13.0, 0.25, 3.4), roofSlabMat);
      roofB.position.set(0, 4.35, 2.8);
      const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 1.0, 12), waterTankMat);
      tank.position.set(-4.5, 4.85, -3.0);
      g.add(plinth, wingA, wingB, westCorridor, courtyardLawn, roofA, roofB, tank);
      registerLandmark(g, lm);
    }

    // -------------------------------------------------------------------------
    // 10. MITS CANTEEN & SHIVJI MANDIR (East Spine South of Library)
    // -------------------------------------------------------------------------
    {
      const lm = LANDMARK_BY_ID.get('canteen')!;
      const g = new THREE.Group();
      const plinth = new THREE.Mesh(new THREE.BoxGeometry(8.0, 0.35, 5.4), plinthMat);
      plinth.position.y = 0.18;
      const pavilion = new THREE.Mesh(new THREE.BoxGeometry(6.2, 2.3, 4.0), wallMat);
      pavilion.position.y = 1.45;
      const roof = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.24, 4.8), roofSlabMat);
      roof.position.y = 2.72;
      const counterGlow = new THREE.Mesh(new THREE.BoxGeometry(5.0, 0.85, 4.14), glassMat);
      counterGlow.position.y = 1.45;
      // Adjacent Shivji Mandir shrine on the west edge facing Main Building
      const mandirBase = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.3, 0.3, 8), plinthMat);
      mandirBase.position.set(-5.2, 0.15, -1.6);
      const mandirSanctum = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.85, 1.15, 8), templeStoneMat);
      mandirSanctum.position.set(-5.2, 0.85, -1.6);
      const mandirSpire = new THREE.Mesh(new THREE.ConeGeometry(0.82, 1.25, 8), templeStoneMat);
      mandirSpire.position.set(-5.2, 2.02, -1.6);
      g.add(plinth, pavilion, roof, counterGlow, mandirBase, mandirSanctum, mandirSpire);
      for (const [ux, uz] of [[-2.4, 3.1], [0, 3.3], [2.4, 3.1]]) {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.5, 8), roofTrimMat);
        pole.position.set(ux, 0.85, uz);
        const shade = new THREE.Mesh(new THREE.ConeGeometry(0.9, 0.42, 8), accentBlueMat);
        shade.position.set(ux, 1.72, uz);
        g.add(pole, shade);
      }
      registerLandmark(g, lm);
    }

    // -------------------------------------------------------------------------
    // 11. MITS PLAYGROUND & TRACK (North-Central Earth & Grass Field)
    // -------------------------------------------------------------------------
    let playgroundTex = createPlaygroundTexture(daylightMode);
    playgroundTex.anisotropy = renderer.capabilities.getMaxAnisotropy();
    const playgroundMat = new THREE.MeshStandardMaterial({
      map: playgroundTex,
      roughness: 0.92,
      metalness: 0.02,
    });
    {
      const lm = LANDMARK_BY_ID.get('playground')!;
      const g = new THREE.Group();
      const turf = new THREE.Mesh(new THREE.BoxGeometry(24.0, 0.18, 18.0), playgroundMat);
      turf.position.y = 0.09;
      g.add(turf);
      for (const [fx, fz] of [[-12.2, -9.2], [12.2, -9.2], [-12.2, 9.2], [12.2, 9.2]]) {
        const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.18, 5.2, 8), roofTrimMat);
        mast.position.set(fx, 2.6, fz);
        const head = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.35, 0.35), waterTankMat);
        head.position.set(fx, 5.25, fz);
        g.add(mast, head);
      }
      registerLandmark(g, lm);
    }

    // -------------------------------------------------------------------------
    // 12. BASKETBALL & VOLLEYBALL COURTS (South-East near Gate No. 2)
    // -------------------------------------------------------------------------
    const bballTex = createCourtTexture('basketball');
    bballTex.anisotropy = renderer.capabilities.getMaxAnisotropy();
    const vballTex = createCourtTexture('volleyball');
    vballTex.anisotropy = renderer.capabilities.getMaxAnisotropy();
    {
      const lm = LANDMARK_BY_ID.get('courts')!;
      const g = new THREE.Group();
      const bball = new THREE.Mesh(
        new THREE.BoxGeometry(8.8, 0.18, 5.4),
        new THREE.MeshStandardMaterial({ map: bballTex, roughness: 0.72, metalness: 0.05 }),
      );
      bball.position.set(1.6, 0.1, -1.8);
      const vball = new THREE.Mesh(
        new THREE.BoxGeometry(7.2, 0.18, 4.2),
        new THREE.MeshStandardMaterial({ map: vballTex, roughness: 0.72, metalness: 0.05 }),
      );
      vball.position.set(-2.0, 0.1, 3.2);
      for (const hx of [-2.6, 5.8]) {
        const hoopPost = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 1.8, 8), roofTrimMat);
        hoopPost.position.set(hx, 0.9, -1.8);
        const board = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.65, 0.95), waterTankMat);
        board.position.set(hx + (hx < 2 ? 0.25 : -0.25), 1.65, -1.8);
        g.add(hoopPost, board);
      }
      const net = new THREE.Mesh(
        new THREE.BoxGeometry(0.06, 0.65, 4.0),
        new THREE.MeshStandardMaterial({ color: 0xf8fafc, transparent: true, opacity: 0.7 }),
      );
      net.position.set(-2.0, 0.88, 3.2);
      g.add(bball, vball, net);
      registerLandmark(g, lm);
    }

    // -------------------------------------------------------------------------
    // 13. STAGE GROUND (Open Amphitheatre Lawn South of Main Building)
    // -------------------------------------------------------------------------
    {
      const lm = LANDMARK_BY_ID.get('stage-ground')!;
      const g = new THREE.Group();
      const lawn = new THREE.Mesh(new THREE.BoxGeometry(15.5, 0.16, 10.2), lawnMat);
      lawn.position.y = 0.08;
      const stageDeck = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.7, 3.6), porticoStoneMat);
      stageDeck.position.set(0, 0.4, -2.5);
      const stageArch = new THREE.Mesh(new THREE.BoxGeometry(7.0, 0.25, 3.8), roofSlabMat);
      stageArch.position.set(0, 2.8, -2.5);
      const pL = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 2.2, 8), roofTrimMat);
      pL.position.set(-3.1, 1.65, -2.5);
      const pR = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 2.2, 8), roofTrimMat);
      pR.position.set(3.1, 1.65, -2.5);
      g.add(lawn, stageDeck, stageArch, pL, pR);
      registerLandmark(g, lm);
    }

    // -------------------------------------------------------------------------
    // 14. STATUE GROUND (Heritage Entrance Lawn West of Main Campus Drive)
    // -------------------------------------------------------------------------
    {
      const lm = LANDMARK_BY_ID.get('statue-ground')!;
      const g = new THREE.Group();
      const lawn = new THREE.Mesh(new THREE.BoxGeometry(10.5, 0.16, 10.5), lawnMat);
      lawn.position.y = 0.08;
      const plaza = new THREE.Mesh(new THREE.CylinderGeometry(2.8, 3.1, 0.35, 24), plinthMat);
      plaza.position.y = 0.25;
      const pedestal = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.7, 1.4), porticoStoneMat);
      pedestal.position.y = 1.25;
      const statueFigure = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.45, 1.45, 12), templeStoneMat);
      statueFigure.position.y = 2.8;
      g.add(lawn, plaza, pedestal, statueFigure);
      registerLandmark(g, lm);
    }

    // -------------------------------------------------------------------------
    // 15. MITS MAIN GATE & VISITOR PARKING (Racecourse Road Entrance)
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
    // 16. MITS WATER TANK & PUMP STATION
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
      const pumpHouse = new THREE.Mesh(new THREE.BoxGeometry(3.2, 2.0, 2.6), wallMat);
      pumpHouse.position.set(4.5, 1.0, 3.2);
      g.add(pad, bowl, roofCone, pumpHouse);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 4.3, 8), porticoStoneMat);
        leg.position.set(Math.cos(a) * 1.6, 2.25, Math.sin(a) * 1.6);
        g.add(leg);
      }
      registerLandmark(g, lm);
    }

    // Gate No. 2 & Diamond Jubilee Gate visual portals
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
    addSmallGate(27.5, 42.0, 0); // Gate No. 2
    addSmallGate(27.5, -10.5, Math.PI / 2); // Diamond Jubilee Gate

    // -------------------------------------------------------------------------
    // Instanced Deciduous Trees (Dense Woodland + Straight Avenue Borders)
    // -------------------------------------------------------------------------
    const treePositions: Array<[number, number, number]> = [];
    // Dense northern woodland separating Boys Hostel No. 1/No. 3, Girls Hostel & above Playground
    for (let i = 0; i < 116; i++) {
      const angle = i * 2.39996;
      const r = 8.0 + ((i * 7) % 28);
      const tx = -12 + Math.cos(angle) * r * 1.45;
      const tz = -47 + Math.sin(angle) * r * 0.85;
      const nearBoys1 = Math.hypot(tx - -5.0, tz - -68.0) < 10.2;
      const nearBoys3 = Math.hypot(tx - 0.0, tz - -53.0) < 8.4;
      const nearGirls = Math.hypot(tx - -41.5, tz - -25.0) < 10.6;
      const nearWorkshop = Math.hypot(tx - -5.5, tz - -14.5) < 7.8;
      const nearPlayground = tx > -1 && tx < 25.5 && tz > -37.5 && tz < -17.5;
      if (
        !nearBoys1 &&
        !nearBoys3 &&
        !nearGirls &&
        !nearWorkshop &&
        !nearPlayground &&
        tz < -13 &&
        tz > -71
      ) {
        treePositions.push([tx, tz, 0.92 + (i % 5) * 0.14]);
      }
    }
    const extraTreeCoords: Array<[number, number]> = [
      [-14.8, 36], [-14.8, 26], [-14.8, 14], [-14.8, 4], [-14.8, -6],
      [-9.2, 36], [-9.2, 26], [-9.2, 14], [-9.2, 4],
      [-28, 36], [-34, 32], [-38, 14], [-40, -2], [-46, -15],
      [13.5, 39], [29.8, 22], [29.8, 8], [29.8, -4], [29.8, -20], [29.8, -36], [29.8, -54],
      [-7.5, 0.5], [11.5, 0.5], [-19, -22], [-22, -29],
      [-31, -18], [16.5, 6.5], [16.5, 16.5],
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

    // -------------------------------------------------------------------------
    // Instanced Streetlamps
    // -------------------------------------------------------------------------
    const lampCoords: Array<[number, number]> = [
      [-45, 42.4], [-28, 42.4], [-15, 42.4], [-8, 42.4], [8, 42.4], [24, 42.4], [42, 42.4],
      [-10.2, 32], [-10.2, 20], [-10.2, 8], [-10.2, -3],
      [-4, -8.8], [8, -8.8], [20, -8.8],
      [25.2, 2], [25.2, 16], [25.2, 30],
    ];
    const poleGeo = new THREE.CylinderGeometry(0.06, 0.09, 2.7, 6);
    poleGeo.translate(0, 1.35, 0);
    const bulbGeo = new THREE.SphereGeometry(0.18, 8, 8);
    bulbGeo.translate(0, 2.8, 0);
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.45, metalness: 0.75 });
    const bulbMat = new THREE.MeshStandardMaterial({
      color: 0xe0f2fe,
      emissive: 0x38bdf8,
      emissiveIntensity: daylightMode ? 0.2 : 0.9,
      roughness: 0.2,
    });
    const poles = new THREE.InstancedMesh(poleGeo, poleMat, lampCoords.length);
    const bulbs = new THREE.InstancedMesh(bulbGeo, bulbMat, lampCoords.length);
    lampCoords.forEach(([lx, lz], i) => {
      _vec3.set(lx, 0, lz);
      _quat.identity();
      _scale.set(1, 1, 1);
      _mat4.compose(_vec3, _quat, _scale);
      poles.setMatrixAt(i, _mat4);
      bulbs.setMatrixAt(i, _mat4);
    });
    poles.computeBoundingSphere();
    bulbs.computeBoundingSphere();
    scene.add(poles, bulbs);

    // -------------------------------------------------------------------------
    // Instanced Parked Vehicles in MITS Parking Zones
    // -------------------------------------------------------------------------
    const carCoords: Array<[number, number, number]> = [
      [-7.2, 42.3, 0], [-5.2, 42.3, 0], [-3.2, 42.3, 0], [-1.2, 42.3, 0],
      [-25.4, 26.5, 0], [-23.6, 26.5, 0], [-21.8, 26.5, 0], [-20.0, 26.5, 0],
      [21.6, 26.0, Math.PI / 2], [21.6, 27.6, Math.PI / 2], [23.8, 26.0, Math.PI / 2],
    ];
    const carGeo = new THREE.BoxGeometry(1.1, 0.55, 2.1);
    carGeo.translate(0, 0.3, 0);
    const carMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4, metalness: 0.5 });
    const cars = new THREE.InstancedMesh(carGeo, carMat, carCoords.length);
    const carPalette = [new THREE.Color(0x2563eb), new THREE.Color(0x94a3b8), new THREE.Color(0xe2e8f0)];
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

    applyLightingRef.current = (day: boolean) => {
      scene.background = new THREE.Color(day ? 0x87b5d8 : 0x05070d);
      scene.fog = new THREE.FogExp2(day ? 0x87b5d8 : 0x05070d, day ? 0.0028 : 0.0055);
      hemi.color.setHex(day ? 0xe0f2fe : 0x7dd3fc);
      hemi.groundColor.setHex(day ? 0x355e3b : 0x0f172a);
      hemi.intensity = day ? 1.25 : 0.85;
      keyLight.color.setHex(day ? 0xfff8e7 : 0xfff1d6);
      keyLight.intensity = day ? 2.25 : 1.75;
      fillLight.color.setHex(day ? 0xbae6fd : 0x8b5cf6);
      fillLight.intensity = day ? 0.52 : 0.55;
      heritageWallMat.color.setHex(day ? 0xffffff : 0x475569);
      wallMat.color.setHex(day ? 0xffffff : 0x475569);
      hostelWallMat.color.setHex(day ? 0xffffff : 0x475569);
      porticoStoneMat.color.setHex(day ? 0xd6cfc2 : 0x475569);
      plinthMat.color.setHex(day ? 0x94a3b8 : 0x0f172a);
      roofSlabMat.color.setHex(day ? 0xcfd6de : 0x64748b);
      lawnMat.color.setHex(day ? 0x3b7a44 : 0x0d3b2e);
      bulbMat.emissiveIntensity = day ? 0.2 : 0.9;

      const nextGround = createCampusGroundTexture(day);
      nextGround.anisotropy = renderer.capabilities.getMaxAnisotropy();
      groundTex.dispose();
      groundTex = nextGround;
      groundMat.map = groundTex;
      groundMat.needsUpdate = true;

      const nextPg = createPlaygroundTexture(day);
      nextPg.anisotropy = renderer.capabilities.getMaxAnisotropy();
      playgroundTex.dispose();
      playgroundTex = nextPg;
      playgroundMat.map = playgroundTex;
      playgroundMat.needsUpdate = true;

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
    let lastAzimuthSent = 999;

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
        const dt = Math.min((now - lastTime) / 1000, 0.1);
        lastTime = now;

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

        if (autoRotateRef.current && !presetTargetRef.current.active) {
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

        renderer.render(scene, camera);

        const done = () => {
          renderBusy = false;
          if (renderDirty || animating || dampingChanged) {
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
        requestRender();
      }
    });
    ro.observe(container);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setWebglFailed(true);
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);

    return () => {
      if (controlsApiRef) controlsApiRef.current = null;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      ro.disconnect();
      controls.removeEventListener('start', onControlStart);
      controls.removeEventListener('change', onControlChange);
      controls.dispose();
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('click', onClick);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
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
      className={`relative w-full overflow-hidden bg-[#05070D] ${
        compact ? 'h-[390px] sm:h-[450px] rounded-2xl border border-white/10' : 'h-full'
      }`}
    >
      <div ref={mountRef} className="w-full h-full" />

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
