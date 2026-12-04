export interface DeveloperMember {
  id: string;
  name: string;
  role: string;
  enrollment: string;
  email: string;
  photo: string;
  photoPosition: string;
  photoAlt: string;
  department: string;
  focus: string;
}

export interface FacultyMentor {
  name: string;
  designation: string;
  role: string;
  institution: string;
  department: string;
  photo: string;
  photoPosition: string;
  photoAlt: string;
  guidanceNote: string;
}

export const PROJECT_CREDITS = {
  projectName: 'CampusCare · MITS Gwalior',
  institution: 'Madhav Institute of Technology & Science (MITS), Gwalior',
  program: 'Campus Infrastructure & Smart Maintenance Initiative',
  acknowledgment:
    'Engineered at MITS Gwalior to connect students, maintenance workers, and campus administration through transparent issue reporting, spatial tracking, and verified resolution.',
};

export const DEVELOPER_TEAM: DeveloperMember[] = [
  {
    id: 'harsh-bairagi',
    name: 'Harsh Bairagi',
    role: 'Lead Creator',
    enrollment: 'BTCS26O1050',
    email: '26cs1ha50@mitsgwl.ac.in',
    photo: '/assets/aistudio/WhatsApp_Image_2026-12-03_at_12.18.30_PM_585dbc44.jpeg',
    photoPosition: 'object-[50%_26%]',
    photoAlt: 'Harsh Bairagi, Lead Creator of CampusCare',
    department: 'B.Tech Computer Science & Engineering',
    focus: 'Frontend Engineering, system architecture, 3D MITS campus mapping, full-stack workflows, and verification pipeline.',
  },
  {
    id: 'adish-jain',
    name: 'Adish Jain',
    role: 'Co-Lead Developer',
    enrollment: 'BTCS26O1006',
    email: '26cs1ad6@mitsgwl.ac.in',
    photo: '/assets/aistudio/WhatsApp_Image_2026-12-03_at_12.22.16_PM_0bdb4de4.jpeg',
    photoPosition: 'object-[50%_58%]',
    photoAlt: 'Adish Jain, Co-Lead Developer of CampusCare',
    department: 'B.Tech Computer Science & Engineering',
    focus: 'Student complaint portal, worker coordination views, and UI polish.',
  },
];

export const FACULTY_MENTOR: FacultyMentor = {
  name: 'Dr. Praphula Kumar Jain',
  designation: 'Assistant Professor',
  role: 'Faculty Mentor',
  institution: 'Madhav Institute of Technology & Science (MITS), Gwalior',
  department: 'Department of Computer Science & Engineering',
  photo: '/assets/aistudio/IMG_20240709_163958_22fcc818.jpg',
  photoPosition: 'object-[50%_18%]',
  photoAlt: 'Dr. Praphula Kumar Jain, Assistant Professor and Faculty Mentor of CampusCare',
  guidanceNote:
    'Provided academic supervision, architectural review, and institutional guidance throughout the design and deployment of CampusCare.',
};
