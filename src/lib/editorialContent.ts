import { DEVELOPER_TEAM, FACULTY_MENTOR, PROJECT_CREDITS } from '@/src/lib/credits';

export interface OrbitZoneItem {
  id: string;
  label: string;
  shortTag: string;
  buildingKey: string;
  sampleRoomId: string;
  description: string;
  highlights: string[];
  accentHex: string;
  faceCode: string;
}

export interface ShowcaseWorkCard {
  id: string;
  num: string;
  title: string;
  category: string;
  summary: string;
  to: string;
  image: string;
  imageAlt: string;
  imageClassName?: string;
  actionLabel: string;
}

export interface CapabilityRow {
  num: string;
  title: string;
  description: string;
}

export interface TicketStubCategory {
  id: string;
  code: string;
  title: string;
  categoryQuery: string;
  scope: string;
  steps: { label: string; detail: string }[];
  barcodeSeed: string;
}

export const EDITORIAL_COPY = {
  brand: 'CampusCare',
  institution: 'MITS Gwalior',
  hero: {
    leftLine: 'Spot it early.',
    rightLine: 'Track it fixed.',
    bottomLeft: 'MITS Gwalior — room-level issue reporting for every student.',
    bottomRight: 'Report, verify & close in real time.',
  },
  orbit: {
    heading: 'Campus spaces.',
    hintLeft: 'Click a block to inspect, or hold to turn it',
    hintLeftMobile: 'Tap a block to inspect, or use arrows to rotate',
    hintRight: 'Scroll to continue ↓',
  },
  typedIntro: {
    kicker: 'CampusCare',
    beforeHighlight: 'You spot the problem. CampusCare routes it straight to the right crew — ',
    highlightGrey: 'room by room, with photo proof',
    afterHighlight: ' and live updates until it is actually fixed.',
  },
  workHeadline: {
    prefix: 'Campus that',
    suffix: 'responds.',
  },
  capabilities: {
    kicker: 'Capabilities',
    heading: 'What you can track.',
    aside:
      'Every classroom, lab, corridor, hostel, and court in MITS Gwalior is tied to one shared workflow—so students always know what is happening next.',
  },
  tickets: {
    note: 'CampusCare is free for every MITS Gwalior student. Choose any category stub below to file a pre-tagged room report immediately.',
  },
  promise: {
    kicker: 'Accountability',
    line1: 'Every ticket stays open',
    line2: 'until it’s verified fixed.',
  },
  team: {
    kicker: 'People',
    headingStart: 'Built at MITS,',
    headingMuted: 'for MITS.',
    developers: DEVELOPER_TEAM,
    mentor: FACULTY_MENTOR,
    credits: PROJECT_CREDITS,
  },
  contact: {
    kicker: 'Report now',
    headingStart: 'See something',
    headingMuted: 'broken?',
    description:
      'Pinpoint the exact room on the MITS floor plan, attach a quick photo, and track every repair update straight through verified closure.',
    primaryCta: 'Report an issue',
    primaryTo: '/report',
    secondaryStripLabel: 'Campus portals',
  },
  footer: {
    blurb:
      'Room-level maintenance reporting, interactive campus blueprints, and verified closure for Madhav Institute of Technology & Science, Gwalior.',
    columns: [
      {
        heading: 'Explore',
        links: [
          { label: 'Report Issue', to: '/report' },
          { label: 'Track Ticket', to: '/track' },
          { label: '3D Campus', to: '/campus-3d' },
          { label: 'Try Demo', to: '/demo' },
        ],
      },
      {
        heading: 'Portals',
        links: [
          { label: 'Student Login', to: '/login' },
          { label: 'Register Access', to: '/register' },
          { label: 'Worker Portal', to: '/worker/login' },
          { label: 'Admin Console', to: '/admin/login' },
        ],
      },
      {
        heading: 'Campus',
        meta: [
          'MITS Gwalior',
          'Race Course Road',
          'Gwalior, MP 474005',
        ],
      },
    ],
    bottomLeft: `© ${new Date().getFullYear()} CampusCare · MITS Gwalior`,
    bottomRight: 'Built by students, verified by Estates.',
  },
};

export const ORBIT_ZONES: OrbitZoneItem[] = [
  {
    id: 'main-building',
    label: 'MAIN BUILDING',
    shortTag: 'Main',
    buildingKey: 'Main Building',
    sampleRoomId: 'MB-GF-101',
    description:
      'Central academic block covering ground and first floor lecture halls, faculty corridors, and the administrative wing.',
    highlights: ['Ground & First Floor blueprints', 'Smart classroom projectors & AC', 'Corridor lighting & electrical'],
    accentHex: '#FBF3EC',
    faceCode: 'MB',
  },
  {
    id: 'labs-workshops',
    label: 'LABS & WORKSHOPS',
    shortTag: 'Labs',
    buildingKey: 'Electrical & Civil Wings',
    sampleRoomId: 'MB-GF-104',
    description:
      'Computing centers, engineering laboratories, and workshop bays requiring rapid electrical, LAN, and equipment care.',
    highlights: ['Lab workstations & benches', 'UPS & socket power faults', 'High-density Wi-Fi access points'],
    accentHex: '#D8D2CA',
    faceCode: 'LB',
  },
  {
    id: 'classrooms',
    label: 'LECTURE HALLS',
    shortTag: 'Halls',
    buildingKey: 'Classrooms',
    sampleRoomId: 'MB-FF-201',
    description:
      'Teaching spaces across both wings where broken AV, cooling, or seating disrupts daily lectures for hundreds of students.',
    highlights: ['Projectors, HDMI & screens', 'Ceiling fans & split AC units', 'Lights & board switches'],
    accentHex: '#BFB8AF',
    faceCode: 'LH',
  },
  {
    id: 'library-startup',
    label: 'LIBRARY & STARTUP',
    shortTag: 'Lib',
    buildingKey: 'Library & Startup Cell',
    sampleRoomId: 'MB-FF-205',
    description:
      'MITS central library, Architecture wing, and Startup Cell—mapped for quiet study lighting, cooling, and network reliability.',
    highlights: ['Reading-hall lighting & AC', 'Washroom & water coolers', 'Network & charging points'],
    accentHex: '#EAE2D8',
    faceCode: 'SC',
  },
  {
    id: 'courts-grounds',
    label: 'GROUNDS & COURTS',
    shortTag: 'Courts',
    buildingKey: 'Sports & Grounds',
    sampleRoomId: 'MB-GF-108',
    description:
      'Stage Ground, Statue Ground, Basketball and Volleyball courts, Golden Jubilee Garden, and primary campus gates.',
    highlights: ['Floodlights & outdoor poles', 'Drinking water & pathways', 'Drainage & safety upkeep'],
    accentHex: '#CFC9C0',
    faceCode: 'GC',
  },
];

export const SHOWCASE_CARDS: ShowcaseWorkCard[] = [
  {
    id: 'founders-statue',
    num: '01',
    title: 'FOUNDER STATUE & MAIN BLOCK',
    category: 'Heritage courtyard · Main building',
    summary: 'The founder memorial and main stone academic block—front and center in campus upkeep and reporting.',
    to: '/report',
    image: '/assets/aistudio/maxresdefault_a693b70d.jpg',
    imageAlt: 'Illuminated founder statue of Maharaja Sir Jiwaji Rao Scindia in front of the MITS Gwalior main building',
    imageClassName: 'scale-[1.22] object-center group-hover:scale-[1.26]',
    actionLabel: 'Open report form',
  },
  {
    id: 'ai-computing-lab',
    num: '02',
    title: 'CENTRE FOR AI & COMPUTING',
    category: 'High performance computing · Smart labs',
    summary: 'Modern computing and AI laboratory workstations connected to live room-level issue tracking.',
    to: '/#campus-heatmap',
    image: '/assets/aistudio/mits-coding_6b4e4bff.jpeg',
    imageAlt: 'MITS Gwalior Centre for Artificial Intelligence and High Performance Computing lab with students and faculty',
    imageClassName: 'object-center group-hover:scale-[1.03]',
    actionLabel: 'Jump to floor plan',
  },
  {
    id: 'interactive-workshop',
    num: '03',
    title: 'INTERACTIVE LAB & SESSIONS',
    category: 'Display systems · Workshop rooms',
    summary: 'Students working around smart displays and lab benches backed by fast AV, power, and cooling support.',
    to: '/campus-3d',
    image: '/assets/aistudio/images__1__b2162760.jpg',
    imageAlt: 'Students attending a hands-on session in a MITS Gwalior computer lab',
    imageClassName: 'object-[50%_35%] group-hover:scale-[1.03]',
    actionLabel: 'Launch 3D space',
  },
  {
    id: 'academic-computer-centre',
    num: '04',
    title: 'ACADEMIC COMPUTER CENTRE',
    category: 'Student labs · Daily practicals',
    summary: 'Workstation rows, lighting, electrical supply, and network access kept reliable across teaching hours.',
    to: '/track',
    image: '/assets/aistudio/images_44c37e2e.jpg',
    imageAlt: 'Interior view of a MITS Gwalior academic computer laboratory with students at workstations',
    imageClassName: 'object-center group-hover:scale-[1.03]',
    actionLabel: 'Track a ticket',
  },
  {
    id: 'cricket-ground',
    num: '05',
    title: 'CAMPUS CRICKET GROUND',
    category: 'Open grounds · Outdoor sports',
    summary: 'Expansive green campus cricket field and adjacent academic building tracked for outdoor maintenance.',
    to: '/campus-3d',
    image: '/assets/aistudio/sportsnew_2a62ca89.jpg',
    imageAlt: 'Cricket match underway on the green MITS Gwalior campus cricket ground',
    imageClassName: 'object-center group-hover:scale-[1.03]',
    actionLabel: 'Inspect campus zone',
  },
  {
    id: 'outdoor-sports-court',
    num: '06',
    title: 'OUTDOOR SPORTS COURT',
    category: 'Campus athletics · Student life',
    summary: 'Shared outdoor courts supported by lighting, surface care, and rapid facility reporting.',
    to: '/report',
    image: '/assets/aistudio/images__2__c6d5803a.jpg',
    imageAlt: 'MITS Gwalior students gathered together on the green outdoor campus sports court',
    imageClassName: 'object-[50%_30%] group-hover:scale-[1.03]',
    actionLabel: 'Report issue here',
  },
  {
    id: 'basketball-court',
    num: '07',
    title: 'BASKETBALL & ATHLETICS',
    category: 'Sports complex · Campus grounds',
    summary: 'Outdoor basketball court and sports facilities kept well-lit, clean, and ready for student athletes.',
    to: '/admin/login',
    image: '/assets/aistudio/images__3__09d59fc4.jpg',
    imageAlt: 'MITS Gwalior student basketball team celebrating with a trophy on the outdoor court',
    imageClassName: 'object-[50%_22%] group-hover:scale-[1.03]',
    actionLabel: 'Staff sign in',
  },
];

export const CAPABILITY_ROWS: CapabilityRow[] = [
  {
    num: '01',
    title: 'Room-level reporting',
    description:
      'Pick the exact hall, lab, corridor, or washroom on the blueprint and attach up to three photos so nothing gets lost in translation.',
  },
  {
    num: '02',
    title: 'Spatial 2D & 3D mapping',
    description:
      'Interactive ground and first floor plans plus a full 3D MITS campus twin highlight active problem zones at a glance.',
  },
  {
    num: '03',
    title: 'Maintenance dispatch',
    description:
      'Estates staff route tickets to matching electrical, AV, plumbing, cooling, or network specialists with priority context.',
  },
  {
    num: '04',
    title: 'Photo-verified closure',
    description:
      'Field technicians upload repair proof before requesting closure. Admin approval syncs Resolved status straight to the student’s Track Report.',
  },
  {
    num: '05',
    title: 'Direct escalation box',
    description:
      'If a ticket is marked completed prematurely or stays unresolved, students can flag and reopen it straight from the Complaint Box.',
  },
];

export const TICKET_STUBS: TicketStubCategory[] = [
  {
    id: 'projectors',
    code: 'CAT-01',
    title: 'PROJECTORS & AV',
    categoryQuery: 'Projectors',
    scope: 'Smart classes · Seminar halls',
    steps: [
      { label: 'ROOM', detail: 'Exact hall / lab' },
      { label: 'FAULT', detail: 'HDMI / bulb / sync' },
      { label: 'PROOF', detail: 'Photo optional' },
      { label: 'ROUTE', detail: 'AV & IT Crew' },
      { label: 'GATE', detail: 'Admin verified' },
    ],
    barcodeSeed: '21132112312132112321',
  },
  {
    id: 'electrical',
    code: 'CAT-02',
    title: 'ELECTRICAL',
    categoryQuery: 'Electrical',
    scope: 'Sockets · Panels · Backup',
    steps: [
      { label: 'ROOM', detail: 'Wing / switchboard' },
      { label: 'FAULT', detail: 'Power / tripping' },
      { label: 'PROOF', detail: 'Safety photo' },
      { label: 'ROUTE', detail: 'Electrical Team' },
      { label: 'GATE', detail: 'Admin verified' },
    ],
    barcodeSeed: '13211223113212213112',
  },
  {
    id: 'ac-cooling',
    code: 'CAT-03',
    title: 'AC & COOLING',
    categoryQuery: 'AC',
    scope: 'Split units · Ducting · Labs',
    steps: [
      { label: 'ROOM', detail: 'Unit / bay number' },
      { label: 'FAULT', detail: 'Leak / no cooling' },
      { label: 'PROOF', detail: 'Display / leak' },
      { label: 'ROUTE', detail: 'HVAC Crew' },
      { label: 'GATE', detail: 'Admin verified' },
    ],
    barcodeSeed: '31122113211231211321',
  },
  {
    id: 'plumbing',
    code: 'CAT-04',
    title: 'PLUMBING',
    categoryQuery: 'Plumbing/Washroom',
    scope: 'Washrooms · Taps · Coolers',
    steps: [
      { label: 'ROOM', detail: 'Floor / block' },
      { label: 'FAULT', detail: 'Leak / clog / RO' },
      { label: 'PROOF', detail: 'Location photo' },
      { label: 'ROUTE', detail: 'Plumbing Crew' },
      { label: 'GATE', detail: 'Admin verified' },
    ],
    barcodeSeed: '12312113221123112132',
  },
];

export const REEL_FALLBACK_FRAMES = [
  {
    src: '/assets/aistudio/maxresdefault_a693b70d.jpg',
    label: 'MAIN BUILDING',
    className: 'scale-[1.22]',
  },
  {
    src: '/assets/aistudio/mits-coding_6b4e4bff.jpeg',
    label: 'AI & COMPUTING',
  },
  {
    src: '/assets/aistudio/images__1__b2162760.jpg',
    label: 'SMART LAB',
  },
  {
    src: '/assets/aistudio/images_44c37e2e.jpg',
    label: 'COMPUTER CENTRE',
  },
  {
    src: '/assets/aistudio/sportsnew_2a62ca89.jpg',
    label: 'CRICKET GROUND',
  },
  {
    src: '/assets/aistudio/images__2__c6d5803a.jpg',
    label: 'SPORTS COURT',
  },
  {
    src: '/assets/aistudio/images__3__09d59fc4.jpg',
    label: 'BASKETBALL',
  },
];
