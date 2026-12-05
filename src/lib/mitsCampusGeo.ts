import type { BuildingCategory, IssueStatus, MapIssueMarker } from '@/src/types/campus';

export interface MitsLandmark {
  id: string;
  name: string;
  shortLabel: string;
  dbBuilding: string;
  sampleRoomId: string;
  category: BuildingCategory;
  description: string;
  facilities: string[];
  pos: [number, number]; // [x (+East), z (+South)] — Strictly North-Up orientation
  rotationY?: number;
  radius: number;
  labelY: number;
  presetPos: [number, number, number];
  presetTarget: [number, number, number];
  matchedRoomIds?: string[];
  keywords?: string[];
}

export const BUILDING_CATEGORIES: Array<BuildingCategory | 'All'> = [
  'All',
  'Academic Blocks',
  'Hostels',
  'Food Courts',
  'Sports Facilities',
  'Administrative Buildings',
];

/**
 * Spatial coordinates calibrated directly to MITS Gwalior's official CAD floor plans
 * (Main_GF & Main_FF) and annotated Google Earth satellite surveys in STRICT NORTH-UP:
 *   - North (-Z) = Top (Indramani Nagar Marg, Boys Hostel No. 1 & 3, Playground)
 *   - South (+Z) = Bottom (Racecourse Rd, MITS Main Gate, Gate No. 2, Stage & Statue Grounds)
 *   - West  (-X) = Left (Girls Hostel, Water Tank, Medical Dispensary, NCC & MBA Block, Statue Ground)
 *   - East  (+X) = Right (East Jubilee Rd, Diamond Jubilee Gate, Dept. of Architecture, Library, Courts)
 *
 * Verified North-South Central Spine (S -> N):
 *   Stage Ground [2.5, 34.5] -> Main Building [1.5, 13.0] -> New Academic Block [1.5, -0.5]
 *   -> Golden Jubilee Garden [1.5, -5.8] -> Workshop Block [0.5, -11.2] -> Playground [6.0, -25.5]
 */
export const MITS_LANDMARKS: MitsLandmark[] = [
  {
    id: 'main-building',
    name: 'Main Building (Institute Heritage Block)',
    shortLabel: 'Main Building',
    dbBuilding: 'Institute Building',
    sampleRoomId: 'FF-CR-105',
    category: 'Academic Blocks',
    description:
      'Historic 4-courtyard (Open Courts 1–6) academic complex housing Electrical, Civil, Mechanical & Chemical departments, Startup Cell, Foyer, Colloquium Hall, and SAC.',
    facilities: [
      '4-Courtyard Heritage Core (Open Courts 1–4)',
      'Electrical, Civil & Mechanical Wings',
      'Startup Cell & Conference / Meeting Wing',
      'Colloquium Hall & Student Activity Center',
    ],
    pos: [1.5, 13.0],
    rotationY: 0,
    radius: 14.5,
    labelY: 9.2,
    presetPos: [15, 24, 37],
    presetTarget: [1.5, 2.0, 12.5],
    keywords: [
      'heritage',
      'institute',
      'colloquium',
      'sac',
      'civil',
      'electrical',
      'mechanical',
      'startup cell',
      'foyer',
      'main building',
    ],
  },
  {
    id: 'new-academic',
    name: 'New Academic Block & Golden Jubilee Garden',
    shortLabel: 'New Academic Block',
    dbBuilding: 'New Academic Block',
    sampleRoomId: 'AI-GF-ATR',
    category: 'Academic Blocks',
    description:
      'Straight East-West modern academic wing immediately north of Main Building, opening onto Golden Jubilee Garden MITS to its north.',
    facilities: [
      'AI & Machine Learning Labs',
      'Smart Classrooms (M001–M205)',
      'Golden Jubilee Garden MITS (North Lawn)',
    ],
    pos: [1.5, -0.5],
    rotationY: 0,
    radius: 8.5,
    labelY: 8.2,
    presetPos: [12, 18, 16],
    presetTarget: [1.5, 2.2, -1.5],
    keywords: [
      'ai building',
      'machine learning',
      'smart class',
      'golden jubilee garden',
      'new academic block',
      'new block',
    ],
  },
  {
    id: 'arch-lt',
    name: 'Department of Architecture & IT/CSE Octagon',
    shortLabel: 'Dept. of Architecture',
    dbBuilding: 'Architecture & LT Complex',
    sampleRoomId: 'ARCH-LT-1',
    category: 'Academic Blocks',
    description:
      'Signature octagonal diamond-ring courtyard (Open Court 7) with angled 45° studio and computing pods inside Diamond Jubilee Gate on East Jubilee Road.',
    facilities: [
      'Octagonal Architecture & CSE Studios',
      'Programming, IoT, Hardware & GIS Labs',
      'Central Open Court 7 & Exhibition Hall',
    ],
    pos: [20.0, -3.2],
    rotationY: 0,
    radius: 7.0,
    labelY: 7.6,
    presetPos: [34, 18, 11],
    presetTarget: [20.0, 2.0, -2.5],
    matchedRoomIds: ['ARCH-LT-1', 'ARCH-LT-2'],
    keywords: [
      'lt-1',
      'lt-2',
      'lecture theatre',
      'architecture block',
      'diamond jubilee gate',
      'dept of architecture',
      'open court 7',
      'iot lab',
    ],
  },
  {
    id: 'arch-lab',
    name: 'Architecture CAD, Data Science & LT Wing',
    shortLabel: 'Architecture & IT Wing',
    dbBuilding: 'Architecture & LT Complex',
    sampleRoomId: 'ARCH-LAB',
    category: 'Academic Blocks',
    description:
      'South connector wing of the Architecture & IT complex housing Data Science Labs 1 & 2, CAD Studios, Open Area plaza, and LT-1 / LT-2 access.',
    facilities: [
      'Data Science Labs 1 & 2',
      'Architecture CAD & Model Studios',
      'IT Department & Open Area Courtyard',
    ],
    pos: [20.2, 4.2],
    rotationY: 0,
    radius: 5.8,
    labelY: 6.6,
    presetPos: [34, 16, 17],
    presetTarget: [20.2, 2.0, 4.2],
    matchedRoomIds: ['ARCH-LAB', 'ARCH-CAD-LAB', 'ARCH-STUDIO-01'],
    keywords: ['architecture lab', 'cad lab', 'studio', 'data science', 'it dept'],
  },
  {
    id: 'library',
    name: 'MITS Library (Learning Resource Centre)',
    shortLabel: 'MITS Library',
    dbBuilding: 'Library',
    sampleRoomId: 'LIB-MAIN',
    category: 'Academic Blocks',
    description:
      'Colonnaded East-West Learning Resource Centre located directly east of Main Building and north-east of Shivji Mandir near East Jubilee Road.',
    facilities: ['Central Reading Hall', 'Digital E-Journal Zone', 'Reference & Archives'],
    pos: [21.2, 13.0],
    rotationY: 0,
    radius: 6.2,
    labelY: 7.0,
    presetPos: [35, 16, 23],
    presetTarget: [21.2, 2.0, 13.0],
    keywords: ['lrc', 'learning resource centre', 'reading hall', 'digital library', 'mits library'],
  },
  {
    id: 'workshop',
    name: 'Workshop Block (South of Playground)',
    shortLabel: 'Workshop Block',
    dbBuilding: 'Workshop Block',
    sampleRoomId: 'WS-MACHINE',
    category: 'Academic Blocks',
    description:
      'Stepped engineering workshop complex located north of Golden Jubilee Garden directly bordering the south edge of MITS Playground.',
    facilities: [
      'Machine, Carpentry & Fitting Shops',
      'Smithy Shop & North Annex Bays',
      'Soil, Concrete & Hydraulics Labs',
    ],
    pos: [0.5, -11.2],
    rotationY: 0,
    radius: 7.5,
    labelY: 6.4,
    presetPos: [-12, 17, 4],
    presetTarget: [0.5, 1.8, -11.2],
    keywords: ['carpentry', 'machine shop', 'fitting', 'smithy', 'workshop', 'hydraulics'],
  },
  {
    id: 'mba-block',
    name: 'MBA, Drone Tech & NCC West Block',
    shortLabel: 'MBA & NCC Block',
    dbBuilding: 'MBA Block',
    sampleRoomId: 'MBA-MAIN',
    category: 'Academic Blocks',
    description:
      'West-campus academic cluster directly north of Statue Ground housing the MBA / Department of Drone Technology building and the C-shaped NCC Block.',
    facilities: [
      'MBA & Drone Technology Classrooms',
      'C-Shaped NCC Block & Parade Yard',
      'Executive Case Seminar Hall',
    ],
    pos: [-20.5, 19.5],
    rotationY: 0,
    radius: 7.8,
    labelY: 7.0,
    presetPos: [-35, 18, 33],
    presetTarget: [-21.5, 2.0, 19.5],
    keywords: ['management', 'drone technology', 'ncc', 'ncc block', 'west campus', 'mba'],
  },
  {
    id: 'medical-dispensary',
    name: 'MITS Medical Dispensary & Gymnasium',
    shortLabel: 'Medical Dispensary',
    dbBuilding: 'Outdoor & Amenities',
    sampleRoomId: 'OUT-COURT-05',
    category: 'Administrative Buildings',
    description:
      'Campus health dispensary and indoor gymnasium pavilion nestled in the greenery north of MBA Block along Main Campus Drive.',
    facilities: ['First-Aid & Medical Dispensary', 'Indoor Gymnasium', 'West Green Belt'],
    pos: [-21.5, 7.2],
    rotationY: 0,
    radius: 4.8,
    labelY: 5.6,
    presetPos: [-34, 14, 18],
    presetTarget: [-21.5, 1.2, 7.2],
    matchedRoomIds: ['OUT-COURT-05'],
    keywords: ['medical', 'dispensary', 'clinic', 'hospital', 'gymnasium', 'gym'],
  },
  {
    id: 'boys-hostel',
    name: 'Boys Hostel Complex (Hostel No. 1 & 3)',
    shortLabel: 'Boys Hostel',
    dbBuilding: 'Boys Hostel',
    sampleRoomId: 'BH-BLOCK-A',
    category: 'Hostels',
    description:
      'Far-north residential enclave separated from the main academic campus and Girls Hostel by the dense northern woodland north of Playground, bordering Indramani Nagar Marg.',
    facilities: ['Boys Hostel No. 1 (North Block)', 'Boys Hostel No. 3', 'Dining Mess & Common Rooms'],
    pos: [-6.0, -61.5],
    rotationY: 0,
    radius: 12.2,
    labelY: 8.2,
    presetPos: [12, 26, -38],
    presetTarget: [-6.0, 2.0, -61.5],
    keywords: ['boys hostel', 'hostel 1', 'hostel 3', 'indramani nagar', 'mess', 'north woodland'],
  },
  {
    id: 'girls-hostel',
    name: 'Girls Hostel Complex',
    shortLabel: 'Girls Hostel',
    dbBuilding: 'Girls Hostel',
    sampleRoomId: 'GH-BLOCK-A',
    category: 'Hostels',
    description:
      'West-campus residential hostel complex along the western perimeter north-west of Playground, well separated from the far-north Boys Hostels.',
    facilities: ['Girls Hostel Wings A & B', 'Residential Courtyard', 'Dining Hall & Security Desk'],
    pos: [-32.0, -25.5],
    rotationY: 0,
    radius: 8.6,
    labelY: 7.4,
    presetPos: [-16, 20, -10],
    presetTarget: [-32.0, 2.0, -25.5],
    keywords: ['girls hostel', 'girls hostel rd', 'residence', 'mess', 'west campus', 'hostel'],
  },
  {
    id: 'canteen',
    name: 'Shivji Mandir, Canteen & South Plaza',
    shortLabel: 'Shivji Mandir & Canteen',
    dbBuilding: 'Outdoor & Amenities',
    sampleRoomId: 'OUT-CANTEEN',
    category: 'Food Courts',
    description:
      'Shivji Mandir shrine and student canteen pavilion situated directly south-east of Startup Cell and south-west of MITS Library.',
    facilities: ['Shivji Mandir Shrine', 'MITS Canteen Counters', 'Shaded Plaza & Badminton Zone'],
    pos: [17.2, 22.0],
    rotationY: 0,
    radius: 5.5,
    labelY: 5.8,
    presetPos: [28, 15, 33],
    presetTarget: [17.2, 1.4, 22.0],
    matchedRoomIds: ['OUT-CANTEEN', 'OUT-TEMPLE'],
    keywords: ['food court', 'cafe', 'snacks', 'canteen', 'dining', 'shivji mandir', 'temple'],
  },
  {
    id: 'playground',
    name: 'MITS Main Playground & Track',
    shortLabel: 'Playground',
    dbBuilding: 'Sports Facilities',
    sampleRoomId: 'SPT-PLAYGROUND',
    category: 'Sports Facilities',
    description:
      'Expansive north-central athletics ground immediately north of Workshop Block, spanning from Main Campus Drive toward East Jubilee Road.',
    facilities: ['Athletics Field', 'Cricket & Football Turf', 'Floodlight Masts'],
    pos: [6.0, -25.5],
    rotationY: 0,
    radius: 15.0,
    labelY: 5.8,
    presetPos: [22, 26, -4],
    presetTarget: [6.0, 0.5, -25.5],
    matchedRoomIds: ['SPT-PLAYGROUND'],
    keywords: ['cricket', 'football', 'track', 'field', 'playground', 'sports ground'],
  },
  {
    id: 'courts',
    name: 'Volleyball & Basketball Courts (SE)',
    shortLabel: 'Sports Courts',
    dbBuilding: 'Sports Facilities',
    sampleRoomId: 'SPT-BASKETBALL',
    category: 'Sports Facilities',
    description:
      'South-East outdoor sports complex east of Stage Ground featuring the Volleyball Court (west) and floodlit Basketball Court (east) inside Gate No. 2.',
    facilities: ['Volleyball Court (West)', 'Basketball Court (East)', 'Gate No. 2 Sports Grove'],
    pos: [22.8, 34.0],
    rotationY: 0,
    radius: 7.4,
    labelY: 5.6,
    presetPos: [36, 17, 46],
    presetTarget: [22.8, 0.8, 34.0],
    matchedRoomIds: ['SPT-BASKETBALL', 'SPT-VOLLEYBALL', 'OUT-BADMINTON', 'OUT-COURT-01', 'OUT-COURT-02'],
    keywords: ['basketball', 'volleyball', 'badminton', 'sports', 'court', 'gate 2'],
  },
  {
    id: 'stage-ground',
    name: 'Stage Ground & Cultural Pavilion',
    shortLabel: 'Stage Ground',
    dbBuilding: 'Sports Facilities',
    sampleRoomId: 'SPT-STAGE-GROUND',
    category: 'Sports Facilities',
    description:
      'Wide green cultural lawn directly south of Main Building along Racecourse Road, anchored by the white cross-shaped stage pavilion on its east border.',
    facilities: ['East-Side White Stage Pavilion', 'Cultural Event Lawn', 'Racecourse Rd Frontage'],
    pos: [2.5, 34.5],
    rotationY: 0,
    radius: 8.5,
    labelY: 5.4,
    presetPos: [12, 18, 50],
    presetTarget: [2.5, 0.8, 34.5],
    matchedRoomIds: ['SPT-STAGE-GROUND', 'OUT-COURT-03', 'OUT-COURT-04'],
    keywords: ['stage', 'amphitheatre', 'event', 'lawn', 'stage ground'],
  },
  {
    id: 'statue-ground',
    name: 'Statue Ground & Heritage Plaza',
    shortLabel: 'Statue Ground',
    dbBuilding: 'Outdoor & Amenities',
    sampleRoomId: 'OUT-STATUE-GROUND',
    category: 'Administrative Buildings',
    description:
      'South-West ceremonial garden west of MITS Main Gate and south of MBA Block, featuring the square central founder monument enclosure.',
    facilities: ['Central Square Monument Courtyard', 'Perimeter Shade Trees', 'Heritage Entrance Lawn'],
    pos: [-21.5, 34.0],
    rotationY: 0,
    radius: 7.5,
    labelY: 5.6,
    presetPos: [-10, 18, 49],
    presetTarget: [-21.5, 0.8, 34.0],
    matchedRoomIds: ['OUT-STATUE-GROUND', 'GF-ADM-DIRECTOR', 'GF-ADM-BOARD', 'GF-ADM-OFFICE'],
    keywords: ['statue', 'garden', 'monument', 'statue ground'],
  },
  {
    id: 'main-gate',
    name: 'MITS Main Gate (Racecourse Rd)',
    shortLabel: 'MITS Main Gate',
    dbBuilding: 'Outdoor & Amenities',
    sampleRoomId: 'OUT-MAINGATE',
    category: 'Administrative Buildings',
    description:
      'Primary MITS entrance portal on Racecourse Road between Statue Ground and Stage Ground, opening onto Main Campus Drive.',
    facilities: ['Main Security Archway', 'Guard & Visitor Lodge', 'Racecourse Rd Drop-Off'],
    pos: [-12.0, 44.0],
    rotationY: 0,
    radius: 6.2,
    labelY: 5.6,
    presetPos: [-2, 15, 58],
    presetTarget: [-12.0, 1.2, 44.0],
    matchedRoomIds: ['OUT-MAINGATE', 'OUT-GATE2', 'OUT-JUBILEE-GATE'],
    keywords: ['gate', 'parking', 'racecourse rd', 'gate 2', 'diamond jubilee gate', 'security', 'main gate'],
  },
  {
    id: 'water-tank',
    name: 'MITS Water Tank & Utilities',
    shortLabel: 'Water Tank',
    dbBuilding: 'Outdoor & Amenities',
    sampleRoomId: 'OUT-WATERTANK',
    category: 'Administrative Buildings',
    description:
      'West-campus overhead water reservoir and pump station along the western perimeter north-west of NCC Block and south-west of Girls Hostel.',
    facilities: ['Overhead Water Reservoir', 'Pump Control House', 'West Utility Yard'],
    pos: [-33.5, -3.5],
    rotationY: 0,
    radius: 5.4,
    labelY: 7.4,
    presetPos: [-45, 16, 10],
    presetTarget: [-33.5, 2.5, -3.5],
    matchedRoomIds: ['OUT-WATERTANK', 'OUT-COURT-06'],
    keywords: ['water tank', 'pump', 'utilities'],
  },
];

export const LANDMARK_BY_ID = new Map(MITS_LANDMARKS.map((l) => [l.id, l]));

/**
 * Resolves any complaint marker (including legacy rooms) to its exact 3D MITS landmark.
 */
export function resolveIssueLandmark(issue: Pick<MapIssueMarker, 'room_id' | 'building'>): MitsLandmark {
  for (const lm of MITS_LANDMARKS) {
    if (lm.matchedRoomIds?.includes(issue.room_id)) {
      return lm;
    }
  }
  const byDbBuilding = MITS_LANDMARKS.find((lm) => lm.dbBuilding === issue.building);
  return byDbBuilding ?? MITS_LANDMARKS[0];
}

export function getMarkerStatusVisual(status: IssueStatus): {
  label: string;
  hex: number;
  cssColor: string;
} {
  switch (status) {
    case 'reported':
    case 'acknowledged':
      return { label: 'Pending', hex: 0xef4444, cssColor: '#EF4444' };
    case 'assigned':
      return { label: 'Assigned', hex: 0xf97316, cssColor: '#F97316' };
    case 'in_progress':
      return { label: 'Work in Progress', hex: 0x3b82f6, cssColor: '#3B82F6' };
    case 'completed':
      return { label: 'Awaiting Verification', hex: 0xf59e0b, cssColor: '#F59E0B' };
    case 'resolved':
    default:
      return { label: 'Resolved', hex: 0x10b981, cssColor: '#10B981' };
  }
}
