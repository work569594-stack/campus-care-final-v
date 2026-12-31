import { ApiError, apiFetch, getSessionToken } from '@/src/lib/api';
import { CAMPUS_ROOMS, ROOM_MAP } from '@/src/lib/campus';
import {
  compressIssueImage,
  createComplaintSchema,
  createIssueSchema,
  MAX_PHOTOS,
  ticketLookupSchema,
  validateImageFile,
} from '@/src/lib/validation';
import type {
  CampusStats,
  ComplaintStatus,
  CreateComplaintInput,
  CreateIssueInput,
  Issue,
  IssueStatus,
  MapIssueMarker,
  Room,
  StudentComplaint,
  Technician,
  TicketLookupResult,
} from '@/src/types/campus';

const EMPTY_STATS: CampusStats = {
  total_reported: 0,
  open_count: 0,
  pending_count: 0,
  assigned_count: 0,
  in_progress_count: 0,
  urgent_open_count: 0,
  pending_verification_count: 0,
  resolved_total_count: 0,
  overdue_count: 0,
  open_escalations_count: 0,
  resolved_this_week: 0,
  avg_fix_hours: null,
  room_counts: [],
  by_building: [],
  by_category: [],
  daily_trend: [],
  top_problem_rooms: [],
};

export async function getRooms(): Promise<Room[]> {
  try {
    const data = await apiFetch<Room[]>('/api/rooms');
    if (!Array.isArray(data) || data.length === 0) {
      return CAMPUS_ROOMS;
    }
    return data.map((row) => ({
      ...row,
      width: Number(row.width),
      depth: Number(row.depth),
      svgBounds: row.svgBounds ?? ROOM_MAP.get(row.id)?.svgBounds,
    }));
  } catch {
    return CAMPUS_ROOMS;
  }
}

export async function getTechnicians(): Promise<Technician[]> {
  return apiFetch<Technician[]>('/api/technicians');
}

export async function getWorkerRoster(): Promise<Technician[]> {
  return apiFetch<Technician[]>('/api/auth/worker/roster');
}

export async function getIssues(filters?: {
  status?: IssueStatus | 'all';
  urgency?: string;
  category?: string;
  building?: string;
  search?: string;
  overdueOnly?: boolean;
  includeDemo?: boolean;
}): Promise<Issue[]> {
  const params = new URLSearchParams();
  if (filters?.status && filters.status !== 'all') params.set('status', filters.status);
  if (filters?.urgency && filters.urgency !== 'all') params.set('urgency', filters.urgency);
  if (filters?.category && filters.category !== 'all') params.set('category', filters.category);
  if (filters?.building && filters.building !== 'all') params.set('building', filters.building);
  if (filters?.search?.trim()) params.set('search', filters.search.trim());
  if (filters?.overdueOnly) params.set('overdueOnly', 'true');
  if (filters?.includeDemo === false) params.set('includeDemo', 'false');

  const query = params.toString();
  return apiFetch<Issue[]>(query ? `/api/admin/issues?${query}` : '/api/admin/issues');
}

export async function getMapIssueMarkers(): Promise<MapIssueMarker[]> {
  try {
    return await apiFetch<MapIssueMarker[]>('/api/map/issues');
  } catch {
    return [];
  }
}

export async function getWorkerIssues(): Promise<Issue[]> {
  return apiFetch<Issue[]>('/api/worker/issues');
}

export async function getMyIssues(): Promise<Issue[]> {
  try {
    return await apiFetch<Issue[]>('/api/issues/mine');
  } catch (err) {
    if (err instanceof ApiError && err.status === 401) {
      return [];
    }
    throw err;
  }
}

export async function getIssueByTicket(ticketId: string): Promise<TicketLookupResult | null> {
  const parsed = ticketLookupSchema.safeParse(ticketId);
  if (!parsed.success) {
    throw new Error(parsed.error.issues[0]?.message ?? 'Invalid ticket ID');
  }

  try {
    return await apiFetch<TicketLookupResult>(
      `/api/issues/ticket/${encodeURIComponent(parsed.data)}`,
    );
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) {
      return null;
    }
    throw err;
  }
}

export async function uploadIssuePhoto(file: File): Promise<string> {
  const validationError = validateImageFile(file);
  if (validationError) {
    throw new Error(validationError);
  }

  const compressed = await compressIssueImage(file);
  const headers: Record<string, string> = {
    'Content-Type': compressed.type,
    'X-Requested-With': 'CampusCare',
  };
  const token = getSessionToken();
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch('/api/uploads', {
    method: 'POST',
    credentials: 'include',
    headers,
    body: compressed,
  });

  const payload = (await res.json().catch(() => ({}))) as { url?: string; error?: string };
  if (!res.ok || !payload.url) {
    throw new Error(payload.error || 'Failed to upload photo attachment.');
  }

  return payload.url;
}

export async function createIssue(
  input: CreateIssueInput,
  files: File[] = [],
): Promise<Issue> {
  if (files.length > MAX_PHOTOS) {
    throw new Error(`You can attach up to ${MAX_PHOTOS} photos.`);
  }
  for (const f of files) {
    const err = validateImageFile(f);
    if (err) throw new Error(err);
  }

  const parsed = createIssueSchema.safeParse(input);
  if (!parsed.success) {
    throw new Error(parsed.error.issues[0]?.message ?? 'Invalid report fields');
  }

  const uploadedUrls: string[] = [...(parsed.data.photo_urls ?? [])];
  for (const file of files) {
    const url = await uploadIssuePhoto(file);
    uploadedUrls.push(url);
  }

  return apiFetch<Issue>('/api/issues', {
    method: 'POST',
    body: JSON.stringify({
      ...parsed.data,
      photo_urls: uploadedUrls,
    }),
  });
}

export async function updateStatus(
  issueId: string,
  status: IssueStatus,
  note?: string,
): Promise<Issue> {
  return apiFetch<Issue>(`/api/admin/issues/${encodeURIComponent(issueId)}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ status, note: note?.trim() || undefined }),
  });
}

export async function workerUpdateIssueStatus(
  issueId: string,
  status: 'in_progress' | 'completed',
  note?: string,
  files: File[] = [],
): Promise<Issue> {
  if (files.length > MAX_PHOTOS) {
    throw new Error(`You can attach up to ${MAX_PHOTOS} completion photos.`);
  }
  for (const f of files) {
    const err = validateImageFile(f);
    if (err) throw new Error(err);
  }

  const uploadedUrls: string[] = [];
  for (const file of files) {
    const url = await uploadIssuePhoto(file);
    uploadedUrls.push(url);
  }

  return apiFetch<Issue>(`/api/worker/issues/${encodeURIComponent(issueId)}/status`, {
    method: 'PATCH',
    body: JSON.stringify({
      status,
      note: note?.trim() || undefined,
      completion_photo_urls: uploadedUrls.length > 0 ? uploadedUrls : undefined,
    }),
  });
}

export async function adminVerifyIssue(
  issueId: string,
  approved: boolean,
  note?: string,
): Promise<Issue> {
  return apiFetch<Issue>(`/api/admin/issues/${encodeURIComponent(issueId)}/verify`, {
    method: 'PATCH',
    body: JSON.stringify({ approved, note: note?.trim() || undefined }),
  });
}

export async function assignTechnician(
  issueId: string,
  technicianId: string | null,
): Promise<Issue> {
  return apiFetch<Issue>(`/api/admin/issues/${encodeURIComponent(issueId)}/assign`, {
    method: 'PATCH',
    body: JSON.stringify({ technicianId }),
  });
}

export async function getMyComplaints(): Promise<StudentComplaint[]> {
  try {
    return await apiFetch<StudentComplaint[]>('/api/complaints/mine');
  } catch (err) {
    if (err instanceof ApiError && err.status === 401) {
      return [];
    }
    throw err;
  }
}

export async function createComplaint(
  input: CreateComplaintInput,
): Promise<StudentComplaint> {
  const parsed = createComplaintSchema.safeParse(input);
  if (!parsed.success) {
    throw new Error(parsed.error.issues[0]?.message ?? 'Invalid complaint details');
  }

  return apiFetch<StudentComplaint>('/api/complaints', {
    method: 'POST',
    body: JSON.stringify({
      complaint_type: parsed.data.complaint_type,
      ticket_id: parsed.data.ticket_id || null,
      room_id: parsed.data.room_id || null,
      subject: parsed.data.subject,
      message: parsed.data.message,
    }),
  });
}

export async function getAllComplaints(): Promise<StudentComplaint[]> {
  return apiFetch<StudentComplaint[]>('/api/admin/complaints');
}

export async function adminUpdateComplaint(
  id: string,
  input: {
    status: ComplaintStatus;
    admin_response?: string;
    reopen_ticket?: boolean;
  },
): Promise<StudentComplaint> {
  return apiFetch<StudentComplaint>(`/api/admin/complaints/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(input),
  });
}

export async function getStats(): Promise<CampusStats> {
  try {
    const raw = await apiFetch<Partial<CampusStats>>('/api/stats');
    return {
      total_reported: raw.total_reported ?? 0,
      open_count: raw.open_count ?? 0,
      pending_count: raw.pending_count ?? 0,
      assigned_count: raw.assigned_count ?? 0,
      in_progress_count: raw.in_progress_count ?? 0,
      urgent_open_count: raw.urgent_open_count ?? 0,
      pending_verification_count: raw.pending_verification_count ?? 0,
      resolved_total_count: raw.resolved_total_count ?? 0,
      overdue_count: raw.overdue_count ?? 0,
      open_escalations_count: raw.open_escalations_count ?? 0,
      resolved_this_week: raw.resolved_this_week ?? 0,
      avg_fix_hours: raw.avg_fix_hours ?? null,
      room_counts: raw.room_counts ?? [],
      by_building: raw.by_building ?? [],
      by_category: raw.by_category ?? [],
      daily_trend: raw.daily_trend ?? [],
      top_problem_rooms: raw.top_problem_rooms ?? [],
    };
  } catch {
    return EMPTY_STATS;
  }
}

export function subscribeToIssues(onChange: () => void): () => void {
  if (typeof window === 'undefined' || typeof EventSource === 'undefined') {
    return () => {};
  }

  const source = new EventSource('/api/events/stream');
  let openedOnce = false;
  const handler = () => onChange();
  const handleOpen = () => {
    if (openedOnce) {
      onChange();
    }
    openedOnce = true;
  };
  source.addEventListener('issues_changed', handler);
  source.addEventListener('open', handleOpen);

  return () => {
    source.removeEventListener('issues_changed', handler);
    source.removeEventListener('open', handleOpen);
    source.close();
  };
}

// ---------------------------------------------------------------------------
// Institutional Platform API Helpers
// ---------------------------------------------------------------------------

import type {
  AccountStatus,
  AdminUserRecord,
  Announcement,
  AnnouncementAudience,
  AnnouncementCategory,
  AppRole,
  AuditLogEntry,
  DemoRole,
  DemoSnapshot,
  Department,
  GoogleAuthStatus,
  NotificationItem,
  PlatformSettings,
  RegistrationRequest,
  RegistrationStatus,
} from '@/src/types/campus';

export async function getDepartments(): Promise<Department[]> {
  return apiFetch<Department[]>('/api/departments');
}

export async function getPublicSettings(): Promise<{
  support_email: string;
  campus_notice_banner: string;
  allow_public_demo: boolean;
  require_registration_approval: boolean;
}> {
  return apiFetch('/api/settings/public');
}

export async function getGoogleAuthStatus(): Promise<GoogleAuthStatus> {
  return apiFetch<GoogleAuthStatus>('/api/auth/google/status');
}

export async function getAnnouncements(): Promise<Announcement[]> {
  return apiFetch<Announcement[]>('/api/announcements');
}

export async function getNotifications(): Promise<NotificationItem[]> {
  try {
    return await apiFetch<NotificationItem[]>('/api/notifications');
  } catch (err) {
    if (err instanceof ApiError && err.status === 401) return [];
    throw err;
  }
}

export async function markNotificationAsRead(id: string): Promise<void> {
  await apiFetch(`/api/notifications/${encodeURIComponent(id)}/read`, { method: 'PATCH' });
}

export async function markAllNotificationsAsRead(): Promise<void> {
  await apiFetch('/api/notifications/read-all', { method: 'POST' });
}

export async function getFacultyOverview(): Promise<{
  assigned_count: number;
  open_count: number;
  in_progress_count: number;
  resolved_count: number;
  pending_requests_count: number;
  announcements_count: number;
}> {
  return apiFetch('/api/faculty/overview');
}

export async function getFacultyIssues(): Promise<Issue[]> {
  return apiFetch<Issue[]>('/api/faculty/issues');
}

export async function updateFacultyIssueStatus(
  issueId: string,
  status: 'acknowledged' | 'in_progress',
  note?: string,
): Promise<Issue> {
  return apiFetch<Issue>(`/api/faculty/issues/${encodeURIComponent(issueId)}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ status, note: note?.trim() || undefined }),
  });
}

export async function getFacultyRequests(): Promise<RegistrationRequest[]> {
  return apiFetch<RegistrationRequest[]>('/api/faculty/requests');
}

export async function getAdminOverview(): Promise<{
  pendingRegistrations: number;
  totalUsers: number;
  facultyCount: number;
  studentCount: number;
  announcementsCount: number;
  recentAuditCount: number;
}> {
  return apiFetch('/api/admin/overview');
}

export async function getAdminRegistrations(
  status: RegistrationStatus | 'all' = 'all',
): Promise<RegistrationRequest[]> {
  const qs = status !== 'all' ? `?status=${encodeURIComponent(status)}` : '';
  return apiFetch<RegistrationRequest[]>(`/api/admin/registrations${qs}`);
}

export async function reviewAdminRegistration(
  id: string,
  payload: { decision: 'APPROVED' | 'REJECTED'; admin_note?: string; grant_role?: 'student' | 'faculty' },
): Promise<RegistrationRequest> {
  return apiFetch<RegistrationRequest>(`/api/admin/registrations/${encodeURIComponent(id)}/review`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export async function getAdminUsers(): Promise<AdminUserRecord[]> {
  return apiFetch<AdminUserRecord[]>('/api/admin/users');
}

export async function getAdminFacultyDirectory(): Promise<
  Array<{ id: string; full_name: string; email: string; department_name: string | null }>
> {
  return apiFetch('/api/admin/faculty-directory');
}

export async function updateAdminUser(
  userId: string,
  payload: {
    roles?: AppRole[];
    account_status?: AccountStatus;
    department_id?: string | null;
    designation?: string | null;
  },
): Promise<AdminUserRecord> {
  return apiFetch<AdminUserRecord>(`/api/admin/users/${encodeURIComponent(userId)}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export async function assignIssueFaculty(
  issueId: string,
  facultyUserId: string | null,
): Promise<Issue> {
  return apiFetch<Issue>(`/api/admin/issues/${encodeURIComponent(issueId)}/faculty`, {
    method: 'PATCH',
    body: JSON.stringify({ facultyUserId }),
  });
}

export async function createAdminAnnouncement(payload: {
  title: string;
  body: string;
  category: AnnouncementCategory;
  audience: AnnouncementAudience;
  pinned?: boolean;
  department_id?: string | null;
  expires_at?: string | null;
}): Promise<Announcement> {
  return apiFetch<Announcement>('/api/admin/announcements', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function updateAdminAnnouncement(
  id: string,
  payload: Partial<{
    title: string;
    body: string;
    category: AnnouncementCategory;
    audience: AnnouncementAudience;
    pinned: boolean;
    department_id: string | null;
    expires_at: string | null;
  }>,
): Promise<Announcement> {
  return apiFetch<Announcement>(`/api/admin/announcements/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export async function deleteAdminAnnouncement(id: string): Promise<void> {
  await apiFetch(`/api/admin/announcements/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

export async function getAdminAuditLogs(limit = 120): Promise<AuditLogEntry[]> {
  return apiFetch<AuditLogEntry[]>(`/api/admin/audit-logs?limit=${limit}`);
}

export async function getAdminSettings(): Promise<PlatformSettings> {
  return apiFetch<PlatformSettings>('/api/admin/settings');
}

export async function updateAdminSettings(
  patch: Partial<PlatformSettings>,
): Promise<PlatformSettings> {
  return apiFetch<PlatformSettings>('/api/admin/settings', {
    method: 'PATCH',
    body: JSON.stringify(patch),
  });
}

export async function getDemoSnapshotData(role: DemoRole): Promise<DemoSnapshot> {
  return apiFetch<DemoSnapshot>(`/api/demo/${encodeURIComponent(role)}`);
}

// ---------------------------------------------------------------------------
// Campus Location Hierarchy API Helpers (Public & Admin CRUD)
// ---------------------------------------------------------------------------

import type {
  BuildingCategory,
  CampusBuilding,
  CampusFloor,
  FloorCode,
  LocationDirectory,
  RoomStatusLookup,
  RoomType,
} from '@/src/types/campus';

export async function getLocationDirectory(): Promise<LocationDirectory> {
  return apiFetch<LocationDirectory>('/api/locations');
}

export async function lookupRoomStatus(roomId: string): Promise<RoomStatusLookup | null> {
  try {
    return await apiFetch<RoomStatusLookup>(`/api/locations/rooms/${encodeURIComponent(roomId)}`);
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) {
      return null;
    }
    throw err;
  }
}

export async function getAdminLocationDirectory(): Promise<LocationDirectory> {
  return apiFetch<LocationDirectory>('/api/admin/locations');
}

export async function createAdminBuilding(payload: {
  id: string;
  name: string;
  code: string;
  description?: string | null;
  category: BuildingCategory;
  model_key?: string | null;
  facilities?: string[];
  sort_order?: number;
  is_active?: boolean;
}): Promise<CampusBuilding> {
  return apiFetch<CampusBuilding>('/api/admin/buildings', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function updateAdminBuilding(
  id: string,
  payload: Partial<{
    name: string;
    code: string;
    description: string | null;
    category: BuildingCategory;
    model_key: string | null;
    facilities: string[];
    sort_order: number;
    is_active: boolean;
  }>,
): Promise<CampusBuilding> {
  return apiFetch<CampusBuilding>(`/api/admin/buildings/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export async function createAdminFloor(payload: {
  id: string;
  building_id: string;
  code: FloorCode;
  label: string;
  level_order?: number;
  is_active?: boolean;
}): Promise<CampusFloor> {
  return apiFetch<CampusFloor>('/api/admin/floors', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function updateAdminFloor(
  id: string,
  payload: Partial<{
    code: FloorCode;
    label: string;
    level_order: number;
    is_active: boolean;
  }>,
): Promise<CampusFloor> {
  return apiFetch<CampusFloor>(`/api/admin/floors/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export async function createAdminRoom(payload: {
  id: string;
  name: string;
  type: RoomType;
  building_id: string;
  floor_id: string;
  wing: string;
  width?: number;
  depth?: number;
  description?: string | null;
  facilities?: string[];
  is_active?: boolean;
}): Promise<Room> {
  return apiFetch<Room>('/api/admin/rooms', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function updateAdminRoom(
  id: string,
  payload: Partial<{
    name: string;
    type: RoomType;
    building_id: string;
    floor_id: string;
    wing: string;
    width: number;
    depth: number;
    description: string | null;
    facilities: string[];
    is_active: boolean;
  }>,
): Promise<Room> {
  return apiFetch<Room>(`/api/admin/rooms/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}


