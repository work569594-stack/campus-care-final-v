export type AppRole = 'student' | 'faculty' | 'worker' | 'admin';

export type DemoRole = 'student' | 'faculty' | 'admin';

export type AccountStatus = 'active' | 'pending_approval' | 'rejected' | 'suspended';

export type RegistrationStatus = 'PENDING_APPROVAL' | 'APPROVED' | 'REJECTED';

export type AnnouncementAudience = 'all' | 'students' | 'faculty' | 'staff';

export type AnnouncementCategory = 'general' | 'maintenance' | 'academic' | 'safety' | 'event';

export type NotificationType = 'info' | 'success' | 'warning' | 'complaint' | 'registration' | 'announcement';

export type RoomType =
  | 'classroom'
  | 'smart_class'
  | 'lab'
  | 'seminar_hall'
  | 'staff_room'
  | 'hod_office'
  | 'admin'
  | 'toilet'
  | 'common'
  | 'amenity'
  | 'store';

export type FloorCode = 'GF' | 'FF' | 'OUTDOOR';

export type IssueCategory =
  | 'Lights'
  | 'Fans'
  | 'Projectors'
  | 'Wi-Fi'
  | 'AC'
  | 'Plumbing/Washroom'
  | 'Furniture'
  | 'Electrical'
  | 'Cleanliness'
  | 'Equipment'
  | 'Other';

export type IssueUrgency = 'low' | 'medium' | 'urgent';

export type IssueStatus =
  | 'reported'
  | 'acknowledged'
  | 'assigned'
  | 'in_progress'
  | 'completed'
  | 'resolved';

export type TechnicianSpecialty =
  | 'electrical'
  | 'it_network'
  | 'plumbing'
  | 'carpentry'
  | 'ac';

export type ComplaintType =
  | 'false_completion'
  | 'unresolved'
  | 'partial_fix'
  | 'other';

export type ComplaintStatus = 'open' | 'under_review' | 'resolved';

export interface SvgBounds {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Department {
  id: string;
  code: string;
  name: string;
  building: string | null;
  active: boolean;
}

export interface CampusBuilding {
  id: string;
  name: string;
  code: string;
  description: string | null;
  category: BuildingCategory;
  model_key: string | null;
  facilities: string[];
  is_active: boolean;
  sort_order: number;
  floor_count?: number;
  room_count?: number;
  open_issue_count?: number;
  created_at: string;
  updated_at: string;
}

export interface CampusFloor {
  id: string;
  building_id: string;
  building_name?: string;
  code: FloorCode;
  label: string;
  level_order: number;
  is_active: boolean;
  room_count?: number;
  created_at: string;
  updated_at: string;
}

export interface Room {
  id: string;
  name: string;
  type: RoomType;
  floor: FloorCode;
  building: string;
  wing: string;
  width: number;
  depth: number;
  needs_review: boolean;
  svgBounds?: SvgBounds;
  building_id?: string | null;
  floor_id?: string | null;
  description?: string | null;
  facilities?: string[];
  is_active?: boolean;
  updated_at?: string | null;
}

export interface LocationDirectory {
  buildings: CampusBuilding[];
  floors: CampusFloor[];
  rooms: Room[];
}

export interface RoomStatusLookup {
  room: Room;
  building: CampusBuilding | null;
  floor: CampusFloor | null;
  isActive: boolean;
}

export interface Technician {
  id: string;
  name: string;
  specialty: TechnicianSpecialty;
  phone: string;
  active: boolean;
  user_id?: string | null;
  claimed?: boolean;
}

export interface Profile {
  id: string;
  full_name: string | null;
  email: string | null;
  enrollment_no: string | null;
  institute_id?: string | null;
  department_id?: string | null;
  department_name?: string | null;
  designation?: string | null;
  phone: string | null;
  account_status?: AccountStatus;
  created_at: string;
  updated_at?: string | null;
}

export interface AuthIdentitySummary {
  provider: 'google' | 'local';
  email: string;
  email_verified: boolean;
  hosted_domain: string | null;
  linked_at: string;
}

export interface RegistrationRequest {
  id: string;
  user_id: string | null;
  google_sub: string | null;
  email: string;
  hosted_domain: string | null;
  institute_id: string;
  full_name: string;
  department_id: string | null;
  department_name?: string | null;
  status: RegistrationStatus;
  admin_note: string | null;
  reviewed_by: string | null;
  reviewed_by_name?: string | null;
  reviewed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface Announcement {
  id: string;
  title: string;
  body: string;
  category: AnnouncementCategory;
  audience: AnnouncementAudience;
  pinned: boolean;
  department_id: string | null;
  department_name?: string | null;
  author_id: string | null;
  author_name?: string | null;
  published_at: string;
  expires_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface NotificationItem {
  id: string;
  user_id: string;
  title: string;
  message: string;
  type: NotificationType;
  link: string | null;
  read_at: string | null;
  created_at: string;
}

export interface AuditLogEntry {
  id: string;
  actor_id: string | null;
  actor_name?: string | null;
  actor_email?: string | null;
  actor_role: string | null;
  action: string;
  target_type: string | null;
  target_id: string | null;
  details_json: string | null;
  ip_address: string | null;
  created_at: string;
}

export interface AdminUserRecord {
  id: string;
  email: string;
  institute_id: string | null;
  full_name: string | null;
  enrollment_no: string | null;
  department_id: string | null;
  department_name: string | null;
  designation: string | null;
  phone: string | null;
  account_status: AccountStatus;
  roles: AppRole[];
  linked_providers: ('google' | 'local')[];
  created_at: string;
}

export interface PlatformSettings {
  require_registration_approval: boolean;
  maintenance_sla_hours: number;
  support_email: string;
  campus_notice_banner: string;
  allow_public_demo: boolean;
}

export interface GoogleAuthStatus {
  configured: boolean;
  domainConfigured: boolean;
  clientId: string | null;
  workspaceDomainLabel: string | null;
}

export interface Issue {
  id: string;
  ticket_id: string;
  room_id: string;
  category: IssueCategory;
  urgency: IssueUrgency;
  title: string;
  description: string;
  photo_urls: string[];
  completion_photo_urls: string[];
  status: IssueStatus;
  reporter_id: string | null;
  assigned_to: string | null;
  assigned_faculty_id?: string | null;
  assigned_faculty_name?: string | null;
  department_id?: string | null;
  assigned_at?: string | null;
  is_demo: boolean;
  idempotency_key: string | null;
  created_at: string;
  updated_at: string;
  resolved_at: string | null;
  verified_by?: string | null;
  verified_by_name?: string | null;
  verified_at?: string | null;
  verification_note?: string | null;
  // Optional joined fields
  room?: Room | null;
  technician?: Technician | null;
  reporter?: Pick<Profile, 'full_name' | 'email' | 'enrollment_no' | 'institute_id'> | null;
}

export interface IssueEvent {
  id: string;
  issue_id: string;
  status: IssueStatus;
  note: string | null;
  actor_id: string | null;
  created_at: string;
}

export interface TicketLookupResult {
  issue: Issue;
  room: Room | null;
  technician: Technician | null;
  events: IssueEvent[];
}

export interface RoomIssueSummary {
  room_id: string;
  open_count: number;
  urgent_count: number;
  total_count: number;
}

export type BuildingCategory =
  | 'Academic Blocks'
  | 'Hostels'
  | 'Food Courts'
  | 'Sports Facilities'
  | 'Administrative Buildings';

export interface MapIssueMarker {
  id: string;
  ticket_id: string;
  room_id: string;
  building: string;
  category: IssueCategory;
  urgency: IssueUrgency;
  status: IssueStatus;
  title: string;
  created_at: string;
  updated_at: string;
  technician_name: string | null;
}

export interface CampusStats {
  total_reported: number;
  open_count: number;
  pending_count: number;
  assigned_count: number;
  in_progress_count: number;
  urgent_open_count: number;
  pending_verification_count: number;
  resolved_total_count: number;
  overdue_count: number;
  open_escalations_count: number;
  resolved_this_week: number;
  avg_fix_hours: number | null;
  room_counts: RoomIssueSummary[];
  by_building: { building: string; open: number; resolved: number; total: number }[];
  by_category: { category: string; count: number }[];
  daily_trend: { date: string; reported: number; resolved: number }[];
  top_problem_rooms: {
    room_id: string;
    name: string;
    building: string;
    floor: string;
    open_count: number;
    urgent_count: number;
  }[];
}

export interface CreateIssueInput {
  room_id: string;
  category: IssueCategory;
  urgency: IssueUrgency;
  title: string;
  description: string;
  photo_urls?: string[];
  idempotency_key: string;
}

export interface StudentComplaint {
  id: string;
  complaint_code: string;
  ticket_id: string | null;
  issue_id: string | null;
  room_id: string | null;
  complaint_type: ComplaintType;
  subject: string;
  message: string;
  reporter_id: string | null;
  status: ComplaintStatus;
  admin_response: string | null;
  created_at: string;
  updated_at: string;
  reporter?: Pick<Profile, 'full_name' | 'email' | 'enrollment_no'> | null;
  room?: Pick<Room, 'id' | 'name' | 'building' | 'floor'> | null;
}

export interface CreateComplaintInput {
  complaint_type: ComplaintType;
  ticket_id?: string | null;
  room_id?: string | null;
  subject: string;
  message: string;
}

export interface DemoUserSummary {
  id: string;
  role: DemoRole;
  full_name: string;
  email: string;
  institute_id: string;
  department_name: string;
  designation: string;
}

export interface DemoSnapshot {
  role: DemoRole;
  isDemo: true;
  label: string;
  user: DemoUserSummary;
  stats: {
    kpis: { label: string; value: string | number; hint: string }[];
  };
  issues: Issue[];
  announcements: Announcement[];
  notifications: NotificationItem[];
  registrations: RegistrationRequest[];
  users: AdminUserRecord[];
  auditLogs: AuditLogEntry[];
  settings: PlatformSettings;
}
