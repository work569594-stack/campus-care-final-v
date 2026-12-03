export interface DeveloperCredit {
  name: string;
  role: string;
  department: string;
  contribution: string;
}

export const PROJECT_CREDITS = {
  projectName: 'CampusCare · MITS Gwalior',
  institution: 'Madhav Institute of Technology & Science (MITS), Gwalior',
  program: 'Campus Infrastructure & Maintenance Engineering Project',
  acknowledgment:
    'Built in collaboration with the MITS Gwalior Estates & Maintenance Cell to streamline classroom, lab, and hostel-adjacent infrastructure issue reporting.',
};

export const DEVELOPER_CREDITS: DeveloperCredit[] = [
  {
    name: 'Aarav Sharma',
    role: 'Lead Full-Stack Architect',
    department: 'B.Tech CSE · MITS Gwalior',
    contribution: 'Express REST/SSE backend, SQLite WAL schema, dual auth & verification pipeline',
  },
  {
    name: 'Ananya Verma',
    role: '3D Spatial & Frontend Engineer',
    department: 'B.Tech IT · MITS Gwalior',
    contribution: 'Three.js interactive 3D campus map, SVG floor plans & responsive glassmorphism UI',
  },
  {
    name: 'Rohan Tiwari',
    role: 'Workflow & Quality Engineer',
    department: 'B.Tech CSE · MITS Gwalior',
    contribution: 'Worker portal, admin verification controls, escalation complaint box & validation',
  },
  {
    name: 'Priya Kushwah',
    role: 'Campus Data & UX Designer',
    department: 'B.Tech ECE · MITS Gwalior',
    contribution: 'MITS Gwalior room directory mapping, floor-plan bounds, accessibility & audio cues',
  },
];
