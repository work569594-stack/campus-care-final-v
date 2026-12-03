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
 * Spatial coordinates calibrated directly to MITS Gwalior's Google Maps satellite
 * layout & UniMap vector survey in STRICT NORTH-UP ORIENTATION:
 *   - North (-Z) = Top (Indramani Nagar Marg, Boys Hostel No. 1 & 3, Playground, Girls Hostel)
 *   - South (+Z) = Bottom (Racecourse Rd, MITS Main Gate, Gate No. 2, Stage Ground)
 *   - West  (-X) = Left (Girls Hostel Rd, Girls Hostel, Water Tank, MBA Block, Statue Ground)
 *   - East  (+X) = Right (Diamond Jubilee Gate, Dept. of Architecture, Library, Canteen, Courts)
 *
 * Key Satellite Alignments:
 * - Main Building (Heritage Dual-Courtyard): [2.5, 11.5], orthogonal (rotationY = 0)
 * - Workshop Sawtooth Bays: Directly North of Main Building at [2.5, 1.8]
 * - Golden Jubilee Garden & New Academic Block (AI): North of Workshops at [1.5, -6.2]
 * - Dept. of Architecture & LT-1/LT-2 + Labs: East wing inside Diamond Jubilee Gate ([19.5, -3.5] & [21.5, 3.0])
 * - MITS Library (LRC) & Canteen (+ Shivji Mandir): East spine south of Architecture ([20.0, 11.5] & [19.5, 19.5])
 * - MITS Playground: Wide central field North of Cross-Campus Ave ([7.0, -23.0])
 * - Girls Hostel: West of Girls Hostel Rd ([-35.5, -28.0])
 * - Boys Hostel Complex (No. 1 & No. 3): North woodland loop beside Indramani Nagar Marg ([-20.0, -47.0])
 */
export const MITS_LANDMARKS: MitsLandmark[] = [
  {
    id: 'main-building',
    name: 'Main Building (Heritage Block)',
    shortLabel: 'Main Building',
    dbBuilding: 'Institute Building',
    sampleRoomId: 'FF-CR-105',
    category: 'Academic Blocks',
    description:
      'Central historic dual-courtyard academic heart of MITS housing Civil, Electrical, Mechanical, CSE/IT wings, Startup Cell, Smart Classes, Colloquium Hall, and SAC.',
    facilities: [
      'Startup Cell & Dept. of Civil Engineering',
      'Smart Classrooms & Lecture Halls',
      'Colloquium & Conference Halls',
      'Engineering Labs & Admin Offices',
    ],
    pos: [2.5, 11.5],
    rotationY: 0,
    radius: 13.8,
    labelY: 9.0,
    presetPos: [14, 22, 34],
    presetTarget: [2.5, 2.0, 11.5],
    keywords: [
      'heritage',
      'institute',
      'colloquium',
      'sac',
      'civil',
      'electrical',
      'mechanical',
      'startup cell',
      'main building',
    ],
  },
  {
    id: 'new-academic',
    name: 'New Academic Block (AI & Golden Jubilee Garden)',
    shortLabel: 'New Academic Block',
    dbBuilding: 'New Academic Block',
    sampleRoomId: 'AI-GF-ATR',
    category: 'Academic Blocks',
    description:
      'Multi-storey AI & Emerging Technology academic wing overlooking Golden Jubilee Garden to the south and Cross-Campus Avenue to the north.',
    facilities: [
      'AI & Machine Learning Labs',
      'Smart Classrooms (M001–M205)',
      'Golden Jubilee Garden Plaza',
    ],
    pos: [1.5, -5.5],
    rotationY: 0,
    radius: 8.8,
    labelY: 7.8,
    presetPos: [10, 17, 12],
    presetTarget: [1.5, 2.2, -4.5],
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
    name: 'Department of Architecture & LT-1 / LT-2',
    shortLabel: 'Dept. of Architecture',
    dbBuilding: 'Architecture & LT Complex',
    sampleRoomId: 'ARCH-LT-1',
    category: 'Academic Blocks',
    description:
      'Iconic angled-wing Department of Architecture complex and Lecture Theatres LT-1 & LT-2 located directly inside Diamond Jubilee Gate on the east perimeter.',
    facilities: [
      'Angled Architecture Studio Wings',
      'Lecture Theatres LT-1 & LT-2',
      'Design Jury Courtyard',
    ],
    pos: [19.5, -3.5],
    rotationY: 0,
    radius: 6.6,
    labelY: 7.2,
    presetPos: [31, 16, 11],
    presetTarget: [19.5, 2.0, -3.5],
    matchedRoomIds: ['ARCH-LT-1', 'ARCH-LT-2'],
    keywords: [
      'lt-1',
      'lt-2',
      'lecture theatre',
      'architecture block',
      'diamond jubilee gate',
      'dept of architecture',
    ],
  },
  {
    id: 'arch-lab',
    name: 'Architecture Lab & CAD Studios',
    shortLabel: 'Architecture Lab',
    dbBuilding: 'Architecture & LT Complex',
    sampleRoomId: 'ARCH-LAB',
    category: 'Academic Blocks',
    description:
      'Dedicated Architecture Design Studios (J038–J045), CAD Computing Lab, and Model-Making Workshop along the east Jubilee wing.',
    facilities: [
      'Architecture Model Workshop',
      'CAD Computing Lab',
      'Design Studios 1–5 (J038–J045)',
    ],
    pos: [21.5, 3.0],
    rotationY: 0,
    radius: 5.8,
    labelY: 6.8,
    presetPos: [33, 15, 15],
    presetTarget: [21.5, 2.0, 3.0],
    matchedRoomIds: ['ARCH-LAB', 'ARCH-CAD-LAB', 'ARCH-STUDIO-01'],
    keywords: ['architecture lab', 'cad lab', 'studio', 'j038', 'j045', 'model workshop'],
  },
  {
    id: 'library',
    name: 'MITS Library (Learning Resource Centre)',
    shortLabel: 'MITS Library',
    dbBuilding: 'Library',
    sampleRoomId: 'LIB-MAIN',
    category: 'Academic Blocks',
    description:
      'Central MITS Library & Digital E-Journal rotunda situated directly east of Main Building along the East Campus Spine.',
    facilities: ['Central Reading Hall', 'Digital E-Journal Zone', 'Reference & Archives'],
    pos: [20.0, 11.5],
    rotationY: 0,
    radius: 5.8,
    labelY: 7.2,
    presetPos: [32, 16, 22],
    presetTarget: [20.0, 2.0, 11.5],
    keywords: ['lrc', 'reading hall', 'digital library', 'books', 'mits library'],
  },
  {
    id: 'workshop',
    name: 'Workshop Block (Sawtooth Bays)',
    shortLabel: 'Workshop Block',
    dbBuilding: 'Workshop Block',
    sampleRoomId: 'WS-MACHINE',
    category: 'Academic Blocks',
    description:
      'Sawtooth industrial engineering bays situated behind (north of) New Academic Block across Cross-Campus Avenue, beside the Playground.',
    facilities: ['Machine & CNC Shop', 'Carpentry & Fitting Shops', 'Smithy & Foundry Yard'],
    pos: [-5.5, -14.5],
    rotationY: 0,
    radius: 6.8,
    labelY: 6.2,
    presetPos: [-16, 15, -1],
    presetTarget: [-5.5, 1.6, -14.5],
    keywords: ['carpentry', 'machine shop', 'fitting', 'smithy', 'workshop', 'sawtooth'],
  },
  {
    id: 'mba-block',
    name: 'MBA & West Academic Wing',
    shortLabel: 'MBA Block',
    dbBuilding: 'MBA Block',
    sampleRoomId: 'MBA-MAIN',
    category: 'Academic Blocks',
    description:
      'West-campus management education block across Main Campus Drive with lecture halls and executive seminar case rooms.',
    facilities: ['MBA Lecture Halls', 'Executive Case Seminar Room', 'Faculty Cabins'],
    pos: [-22.5, 14.5],
    rotationY: 0,
    radius: 6.4,
    labelY: 6.8,
    presetPos: [-35, 16, 27],
    presetTarget: [-22.5, 2.0, 14.5],
    keywords: ['management', 'seminar', 'west campus', 'mba'],
  },
  {
    id: 'boys-hostel',
    name: 'Boys Hostel Complex (Hostel No. 1 & 3)',
    shortLabel: 'Boys Hostel',
    dbBuilding: 'Boys Hostel',
    sampleRoomId: 'BH-BLOCK-A',
    category: 'Hostels',
    description:
      'Far-north residential enclave separated from the main academic campus by dense woodland north of the Playground, bordering Indramani Nagar Marg.',
    facilities: ['Boys Hostel No. 1 (North Block)', 'Boys Hostel No. 3', 'Dining Mess & Common Rooms'],
    pos: [-3.0, -61.5],
    rotationY: 0,
    radius: 12.2,
    labelY: 8.0,
    presetPos: [14, 24, -38],
    presetTarget: [-3.0, 2.0, -61.5],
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
      'West-campus residential hostel complex located west of Girls Hostel Road, far south-west of the northern Boys Hostel blocks.',
    facilities: ['Girls Hostel Wings A & B', 'Residential Courtyard', 'Dining Hall & Security Desk'],
    pos: [-41.5, -25.0],
    rotationY: 0,
    radius: 9.2,
    labelY: 7.2,
    presetPos: [-26, 18, -10],
    presetTarget: [-41.5, 2.0, -25.0],
    keywords: ['girls hostel', 'girls hostel rd', 'residence', 'mess', 'west spur', 'hostel'],
  },
  {
    id: 'canteen',
    name: 'MITS Canteen & Shivji Mandir',
    shortLabel: 'MITS Canteen',
    dbBuilding: 'Outdoor & Amenities',
    sampleRoomId: 'OUT-CANTEEN',
    category: 'Food Courts',
    description:
      'Student canteen pavilion and shaded plaza located immediately south of MITS Library beside the Shivji Mandir shrine.',
    facilities: ['Student Dining Counters', 'Shivji Mandir Precinct', 'Shaded Plaza Seating'],
    pos: [19.5, 19.5],
    rotationY: 0,
    radius: 5.8,
    labelY: 5.8,
    presetPos: [29, 14, 30],
    presetTarget: [19.5, 1.4, 19.5],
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
      'Expansive north-central athletics ground north of Cross-Campus Avenue between the Workshop wing and Jubilee Road.',
    facilities: ['400m Athletics Field', 'Cricket & Football Turf', 'Floodlight Masts'],
    pos: [12.5, -27.5],
    rotationY: 0,
    radius: 13.5,
    labelY: 5.6,
    presetPos: [26, 24, -8],
    presetTarget: [12.5, 0.5, -27.5],
    matchedRoomIds: ['SPT-PLAYGROUND'],
    keywords: ['cricket', 'football', 'track', 'field', 'playground', 'sports ground'],
  },
  {
    id: 'courts',
    name: 'Basketball & Volleyball Courts',
    shortLabel: 'Sports Courts',
    dbBuilding: 'Sports Facilities',
    sampleRoomId: 'SPT-BASKETBALL',
    category: 'Sports Facilities',
    description:
      'South-East outdoor sports complex featuring Basketball, Volleyball, and Badminton courts just north of Gate No. 2 & Union Bank corner.',
    facilities: ['Floodlit Basketball Court', 'Volleyball Court', 'Badminton Courts'],
    pos: [21.0, 33.5],
    rotationY: 0,
    radius: 7.2,
    labelY: 5.4,
    presetPos: [33, 16, 45],
    presetTarget: [21.0, 0.8, 33.5],
    matchedRoomIds: ['SPT-BASKETBALL', 'SPT-VOLLEYBALL', 'OUT-BADMINTON', 'OUT-COURT-01', 'OUT-COURT-02'],
    keywords: ['basketball', 'volleyball', 'badminton', 'sports', 'court'],
  },
  {
    id: 'stage-ground',
    name: 'Stage Ground & Cultural Lawn',
    shortLabel: 'Stage Ground',
    dbBuilding: 'Sports Facilities',
    sampleRoomId: 'SPT-STAGE-GROUND',
    category: 'Sports Facilities',
    description:
      'Expansive green cultural lawn and stage pavilion positioned directly south of Main Building along Racecourse Road.',
    facilities: ['Open-Air Stage Pavilion', 'Cultural Event Lawn', 'U-Loop Ceremonial Drive'],
    pos: [2.0, 33.5],
    rotationY: 0,
    radius: 7.8,
    labelY: 5.2,
    presetPos: [12, 16, 48],
    presetTarget: [2.0, 0.8, 33.5],
    matchedRoomIds: ['SPT-STAGE-GROUND', 'OUT-COURT-03', 'OUT-COURT-04'],
    keywords: ['stage', 'amphitheatre', 'event', 'lawn'],
  },
  {
    id: 'statue-ground',
    name: 'Statue Ground & Heritage Garden',
    shortLabel: 'Statue Ground',
    dbBuilding: 'Outdoor & Amenities',
    sampleRoomId: 'OUT-STATUE-GROUND',
    category: 'Administrative Buildings',
    description:
      'Square ceremonial entrance garden and founder statue plaza just inside MITS Main Gate on the west side of Main Campus Drive.',
    facilities: ['Founder Statue Courtyard', 'Cross-Walk Heritage Lawn', 'Admin Visitor Plaza'],
    pos: [-20.5, 31.0],
    rotationY: 0,
    radius: 6.6,
    labelY: 5.4,
    presetPos: [-9, 16, 45],
    presetTarget: [-20.5, 0.8, 31.0],
    matchedRoomIds: ['OUT-STATUE-GROUND', 'GF-ADM-DIRECTOR', 'GF-ADM-BOARD', 'GF-ADM-OFFICE'],
    keywords: ['statue', 'garden', 'admin', 'director', 'office'],
  },
  {
    id: 'main-gate',
    name: 'MITS Main Gate (Racecourse Rd)',
    shortLabel: 'MITS Main Gate',
    dbBuilding: 'Outdoor & Amenities',
    sampleRoomId: 'OUT-MAINGATE',
    category: 'Administrative Buildings',
    description:
      'Primary MITS entrance portal on Racecourse Road leading directly into Main Campus Drive.',
    facilities: ['Main Security Archway', 'Guard & Visitor Lodge', 'Racecourse Rd Drop-Off'],
    pos: [-12.0, 41.5],
    rotationY: 0,
    radius: 6.4,
    labelY: 5.6,
    presetPos: [-2, 14, 56],
    presetTarget: [-12.0, 1.2, 41.5],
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
      'West-campus overhead water reservoir and pump control house south-west of Girls Hostel Road.',
    facilities: ['Overhead Water Reservoir', 'Pump Control House', 'West Utility Yard'],
    pos: [-31.5, -3.5],
    rotationY: 0,
    radius: 5.4,
    labelY: 7.2,
    presetPos: [-42, 15, 10],
    presetTarget: [-31.5, 2.5, -3.5],
    matchedRoomIds: ['OUT-WATERTANK', 'OUT-COURT-05', 'OUT-COURT-06'],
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
