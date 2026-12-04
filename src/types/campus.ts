export type AppRole = 'student' | 'worker' | 'admin';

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
  phone: string | null;
  created_at: string;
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
  reporter?: Pick<Profile, 'full_name' | 'email' | 'enrollment_no'> | null;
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
