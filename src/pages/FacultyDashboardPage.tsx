import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Bell,
  CheckCheck,
  ClipboardList,
  Megaphone,
  Pin,
  ShieldCheck,
  User,
  UserCheck,
} from 'lucide-react';
import { StatusBadge, UrgencyBadge } from '@/src/components/StatusBadge';
import { ContextTabs, type ContextTabItem } from '@/src/components/ui/ContextTabs';
import { EmptyState, ErrorState, LoadingState } from '@/src/components/ui/DataStates';
import { useAuth } from '@/src/context/AuthContext';
import { useToast } from '@/src/context/ToastContext';
import {
  getAnnouncements,
  getDepartments,
  getFacultyIssues,
  getFacultyOverview,
  getFacultyRequests,
  getNotifications,
  markAllNotificationsAsRead,
  markNotificationAsRead,
  subscribeToIssues,
  updateFacultyIssueStatus,
} from '@/src/lib/data';
import type {
  Announcement,
  Department,
  Issue,
  NotificationItem,
  RegistrationRequest,
} from '@/src/types/campus';

type FacultySection =
  | 'overview'
  | 'complaints'
  | 'requests'
  | 'announcements'
  | 'notifications'
  | 'profile';

const VALID_SECTIONS: FacultySection[] = [
  'overview',
  'complaints',
  'requests',
  'announcements',
  'notifications',
  'profile',
];

export function FacultyDashboardPage() {
  const { section } = useParams<{ section?: string }>();
  const navigate = useNavigate();
  const { user, profile, roles, linkedIdentities, updateProfile } = useAuth();
  const { pushToast } = useToast();

  const activeSection: FacultySection = VALID_SECTIONS.includes(section as FacultySection)
    ? (section as FacultySection)
    : 'overview';

  const [overview, setOverview] = useState<{
    assigned_count: number;
    open_count: number;
    in_progress_count: number;
    resolved_count: number;
    pending_requests_count: number;
    announcements_count: number;
  } | null>(null);
  const [issues, setIssues] = useState<Issue[]>([]);
  const [requests, setRequests] = useState<RegistrationRequest[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [noteByIssue, setNoteByIssue] = useState<Record<string, string>>({});
  const [updatingIssueId, setUpdatingIssueId] = useState<string | null>(null);

  const [fullName, setFullName] = useState(profile?.full_name ?? user?.full_name ?? '');
  const [phone, setPhone] = useState(profile?.phone ?? '');
  const [departmentId, setDepartmentId] = useState(profile?.department_id ?? '');
  const [designation, setDesignation] = useState(profile?.designation ?? '');
  const [savingProfile, setSavingProfile] = useState(false);

  useEffect(() => {
    setFullName(profile?.full_name ?? user?.full_name ?? '');
    setPhone(profile?.phone ?? '');
    setDepartmentId(profile?.department_id ?? '');
    setDesignation(profile?.designation ?? '');
  }, [profile, user]);

  const loadAll = useCallback(async () => {
    setError(null);
    try {
      const [ov, issueList, reqList, annList, notifList, deptList] = await Promise.all([
        getFacultyOverview(),
        getFacultyIssues(),
        getFacultyRequests(),
        getAnnouncements(),
        getNotifications(),
        getDepartments(),
      ]);
      setOverview(ov);
      setIssues(issueList);
      setRequests(reqList);
      setAnnouncements(annList);
      setNotifications(notifList);
      setDepartments(deptList);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load faculty workspace.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
    const unsub = subscribeToIssues(() => {
      void loadAll();
    });
    return () => unsub();
  }, [loadAll]);

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.read_at).length,
    [notifications],
  );

  const tabs: ContextTabItem[] = [
    { id: 'overview', label: 'Overview', to: '/faculty/overview' },
    {
      id: 'complaints',
      label: 'Assigned Complaints',
      to: '/faculty/complaints',
      count: issues.length,
    },
    {
      id: 'requests',
      label: 'Student Requests',
      to: '/faculty/requests',
      count: requests.filter((r) => r.status === 'PENDING_APPROVAL').length,
    },
    {
      id: 'announcements',
      label: 'Announcements',
      to: '/faculty/announcements',
      count: announcements.length,
    },
    {
      id: 'notifications',
      label: 'Notifications',
      to: '/faculty/notifications',
      count: unreadCount,
    },
    { id: 'profile', label: 'Profile', to: '/faculty/profile' },
  ];

  const handleUpdateIssue = async (issueId: string, status: 'acknowledged' | 'in_progress') => {
    setUpdatingIssueId(issueId);
    try {
      const updated = await updateFacultyIssueStatus(issueId, status, noteByIssue[issueId]);
      setIssues((prev) => prev.map((i) => (i.id === updated.id ? updated : i)));
      setNoteByIssue((prev) => ({ ...prev, [issueId]: '' }));
      pushToast({
        title: `${updated.ticket_id} marked ${status.replace('_', ' ')}`,
        variant: 'success',
      });
      void getFacultyOverview().then(setOverview);
    } catch (err) {
      pushToast({
        title: 'Status update failed',
        description: err instanceof Error ? err.message : undefined,
        variant: 'error',
      });
    } finally {
      setUpdatingIssueId(null);
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await markAllNotificationsAsRead();
      const now = new Date().toISOString();
      setNotifications((prev) => prev.map((n) => ({ ...n, read_at: n.read_at ?? now })));
      pushToast({ title: 'All notifications marked as read', variant: 'success' });
    } catch (err) {
      pushToast({
        title: 'Unable to update notifications',
        description: err instanceof Error ? err.message : undefined,
        variant: 'error',
      });
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      await updateProfile({
        full_name: fullName.trim(),
        phone: phone.trim() || null,
        department_id: departmentId || null,
        designation: designation.trim() || null,
      });
      pushToast({ title: 'Faculty profile updated', variant: 'success' });
    } catch (err) {
      pushToast({
        title: 'Profile update failed',
        description: err instanceof Error ? err.message : undefined,
        variant: 'error',
      });
    } finally {
      setSavingProfile(false);
    }
  };

  const departmentName = departments.find((d) => d.id === profile?.department_id)?.name;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      <div>
        <p className="text-xs font-medium text-cyan-300 uppercase tracking-wider">
          Faculty Workspace
        </p>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-white mt-1">
          {profile?.full_name ?? user?.full_name ?? 'Faculty Member'}
        </h1>
        <p className="text-sm text-slate-400 mt-1">
          {profile?.designation ?? 'Department Faculty'}
          {departmentName ? ` · ${departmentName}` : ''} · {user?.email}
        </p>
      </div>

      <ContextTabs
        tabs={tabs}
        activeId={activeSection}
        onSelect={(id) => navigate(`/faculty/${id}`)}
        ariaLabel="Faculty dashboard sections"
      />

      {loading ? (
        <LoadingState label="Loading faculty workspace..." />
      ) : error ? (
        <ErrorState message={error} onRetry={() => void loadAll()} />
      ) : (
        <>
          {activeSection === 'overview' && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                {[
                  { label: 'Assigned Items', value: overview?.assigned_count ?? 0, tone: 'text-white' },
                  { label: 'Open / Pending', value: overview?.open_count ?? 0, tone: 'text-amber-300' },
                  { label: 'In Progress', value: overview?.in_progress_count ?? 0, tone: 'text-cyan-300' },
                  {
                    label: 'Dept. Pending Requests',
                    value: overview?.pending_requests_count ?? 0,
                    tone: 'text-violet-300',
                  },
                ].map((kpi) => (
                  <div
                    key={kpi.label}
                    className="rounded-xl border border-white/[0.08] bg-[#0B101D]/70 p-5"
                  >
                    <p className="text-xs text-slate-400">{kpi.label}</p>
                    <p className={`font-mono-tabular text-2xl sm:text-3xl font-bold mt-1.5 ${kpi.tone}`}>
                      {kpi.value}
                    </p>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-7 rounded-xl border border-white/[0.08] bg-[#0B101D]/70 p-5 space-y-4">
                  <div className="flex items-center gap-2">
                    <ClipboardList className="w-4 h-4 text-cyan-300" />
                    <h2 className="font-display text-sm font-semibold text-white">
                      Active Assigned Complaints
                    </h2>
                  </div>
                  {issues.length === 0 ? (
                    <EmptyState
                      title="No assigned complaints"
                      description="Complaints assigned to you or your department will appear here."
                    />
                  ) : (
                    <div className="divide-y divide-white/[0.06]">
                      {issues.slice(0, 6).map((issue) => (
                        <div
                          key={issue.id}
                          className="py-3 flex flex-wrap items-center justify-between gap-3"
                        >
                          <div className="min-w-0">
                            <p className="font-mono-tabular text-xs font-semibold text-cyan-300">
                              {issue.ticket_id} · {issue.room_id}
                            </p>
                            <p className="text-sm text-white truncate max-w-[340px]">
                              {issue.title}
                            </p>
                          </div>
                          <div className="flex items-center gap-2">
                            <UrgencyBadge urgency={issue.urgency} />
                            <StatusBadge status={issue.status} />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="lg:col-span-5 rounded-xl border border-white/[0.08] bg-[#0B101D]/70 p-5 space-y-3">
                  <div className="flex items-center gap-2">
                    <Megaphone className="w-4 h-4 text-cyan-300" />
                    <h2 className="font-display text-sm font-semibold text-white">
                      Institutional Notices
                    </h2>
                  </div>
                  {announcements.length === 0 ? (
                    <p className="text-xs text-slate-400 py-4">No active announcements.</p>
                  ) : (
                    <div className="space-y-3">
                      {announcements.slice(0, 3).map((ann) => (
                        <div
                          key={ann.id}
                          className="p-3.5 rounded-xl bg-white/[0.03] border border-white/[0.06] space-y-1"
                        >
                          <div className="flex items-center justify-between gap-2 text-[11px]">
                            <span className="uppercase font-medium text-cyan-300">
                              {ann.category}
                            </span>
                            {ann.pinned && <Pin className="w-3 h-3 text-amber-300" />}
                          </div>
                          <p className="text-sm font-medium text-white">{ann.title}</p>
                          <p className="text-xs text-slate-400 line-clamp-2">{ann.body}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {activeSection === 'complaints' && (
            <div className="space-y-4">
              {issues.length === 0 ? (
                <EmptyState
                  title="No complaints assigned yet"
                  description="Administrators can route department or lab maintenance items directly to your queue."
                />
              ) : (
                issues.map((issue) => (
                  <div
                    key={issue.id}
                    className="rounded-xl border border-white/[0.08] bg-[#0B101D]/70 p-5 space-y-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1">
                        <p className="font-mono-tabular text-xs font-semibold text-cyan-300">
                          {issue.ticket_id} · {issue.room?.name ?? issue.room_id} ({issue.room_id})
                        </p>
                        <h3 className="font-display text-base font-semibold text-white">
                          {issue.title}
                        </h3>
                        <p className="text-xs text-slate-400">{issue.description}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <UrgencyBadge urgency={issue.urgency} />
                        <StatusBadge status={issue.status} />
                      </div>
                    </div>

                    {issue.status !== 'resolved' && issue.status !== 'completed' && (
                      <div className="flex flex-wrap items-center gap-2.5 pt-3 border-t border-white/[0.06]">
                        <input
                          type="text"
                          value={noteByIssue[issue.id] ?? ''}
                          onChange={(e) =>
                            setNoteByIssue((prev) => ({ ...prev, [issue.id]: e.target.value }))
                          }
                          placeholder="Add faculty review note (optional)..."
                          className="flex-1 min-w-[200px] rounded-xl bg-[#070B14] border border-white/12 px-3 py-2 text-xs text-white placeholder:text-slate-500"
                        />
                        <button
                          type="button"
                          disabled={updatingIssueId === issue.id || issue.status === 'acknowledged'}
                          onClick={() => void handleUpdateIssue(issue.id, 'acknowledged')}
                          className="px-3.5 py-2 rounded-xl text-xs font-medium border border-white/15 bg-white/[0.04] hover:bg-white/[0.08] text-slate-200 disabled:opacity-50"
                        >
                          Acknowledge
                        </button>
                        <button
                          type="button"
                          disabled={updatingIssueId === issue.id || issue.status === 'in_progress'}
                          onClick={() => void handleUpdateIssue(issue.id, 'in_progress')}
                          className="px-3.5 py-2 rounded-xl text-xs font-semibold btn-gradient text-white disabled:opacity-50"
                        >
                          Mark In Progress
                        </button>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          )}

          {activeSection === 'requests' && (
            <div className="rounded-xl border border-white/[0.08] bg-[#0B101D]/70 p-5 space-y-4">
              <div className="flex items-center gap-2">
                <UserCheck className="w-4 h-4 text-cyan-300" />
                <h2 className="font-display text-sm font-semibold text-white">
                  Department Verification Requests (Read-Only)
                </h2>
              </div>
              {requests.length === 0 ? (
                <EmptyState
                  title="No department verification requests"
                  description="Student registration requests scoped to your department appear here for faculty awareness. Final approval is performed by administrators."
                />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-white/[0.08] text-[11px] uppercase tracking-wider text-slate-400">
                        <th className="py-3 pr-4 font-medium">Applicant</th>
                        <th className="py-3 pr-4 font-medium">Institute ID</th>
                        <th className="py-3 pr-4 font-medium">Email</th>
                        <th className="py-3 pr-4 font-medium">Status</th>
                        <th className="py-3 font-medium">Submitted</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.05] text-sm">
                      {requests.map((r) => (
                        <tr key={r.id}>
                          <td className="py-3 pr-4 text-white font-medium">{r.full_name}</td>
                          <td className="py-3 pr-4 font-mono-tabular text-xs text-cyan-300">
                            {r.institute_id}
                          </td>
                          <td className="py-3 pr-4 text-xs text-slate-300">{r.email}</td>
                          <td className="py-3 pr-4 text-xs">
                            <span
                              className={
                                r.status === 'APPROVED'
                                  ? 'text-emerald-300'
                                  : r.status === 'REJECTED'
                                    ? 'text-rose-300'
                                    : 'text-amber-300'
                              }
                            >
                              {r.status.replace('_', ' ')}
                            </span>
                          </td>
                          <td className="py-3 font-mono-tabular text-xs text-slate-400">
                            {new Date(r.created_at).toLocaleDateString()}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {activeSection === 'announcements' && (
            <div className="space-y-4">
              {announcements.length === 0 ? (
                <EmptyState
                  title="No announcements published"
                  description="Faculty circulars and campus operational notices will appear here."
                />
              ) : (
                announcements.map((ann) => (
                  <article
                    key={ann.id}
                    className="rounded-xl border border-white/[0.08] bg-[#0B101D]/70 p-5 space-y-2"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold uppercase tracking-wide text-cyan-300">
                        {ann.category} · Audience: {ann.audience}
                      </span>
                      <span className="font-mono-tabular text-slate-400">
                        {new Date(ann.created_at).toLocaleDateString()}
                      </span>
                    </div>
                    <h2 className="font-display text-base font-semibold text-white">{ann.title}</h2>
                    <p className="text-sm text-slate-300 whitespace-pre-line">{ann.body}</p>
                  </article>
                ))
              )}
            </div>
          )}

          {activeSection === 'notifications' && (
            <div className="rounded-xl border border-white/[0.08] bg-[#0B101D]/70 p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-sm font-semibold text-white flex items-center gap-2">
                  <Bell className="w-4 h-4 text-cyan-300" />
                  <span>Notifications ({unreadCount} unread)</span>
                </h2>
                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={() => void handleMarkAllRead()}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-cyan-300 hover:underline"
                  >
                    <CheckCheck className="w-4 h-4" />
                    <span>Mark all read</span>
                  </button>
                )}
              </div>
              {notifications.length === 0 ? (
                <EmptyState
                  title="No notifications"
                  description="New complaint assignments and institutional alerts will appear here."
                />
              ) : (
                <div className="divide-y divide-white/[0.06]">
                  {notifications.map((n) => (
                    <div key={n.id} className="py-3.5 flex items-start justify-between gap-4">
                      <div>
                        <p className={`text-sm font-medium ${n.read_at ? 'text-slate-300' : 'text-white'}`}>
                          {n.title}
                        </p>
                        <p className="text-xs text-slate-400 mt-0.5">{n.message}</p>
                      </div>
                      {!n.read_at && (
                        <button
                          type="button"
                          onClick={async () => {
                            await markNotificationAsRead(n.id);
                            setNotifications((prev) =>
                              prev.map((item) =>
                                item.id === n.id
                                  ? { ...item, read_at: new Date().toISOString() }
                                  : item,
                              ),
                            );
                          }}
                          className="text-xs text-cyan-300 hover:underline shrink-0"
                        >
                          Mark read
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeSection === 'profile' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <form
                onSubmit={(e) => void handleSaveProfile(e)}
                className="lg:col-span-7 rounded-xl border border-white/[0.08] bg-[#0B101D]/70 p-6 space-y-4"
              >
                <div className="flex items-center gap-2">
                  <User className="w-4 h-4 text-cyan-300" />
                  <h2 className="font-display text-base font-semibold text-white">
                    Faculty Profile
                  </h2>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">Full Name</label>
                    <input
                      type="text"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      required
                      className="w-full rounded-xl bg-[#070B14] border border-white/12 px-3 py-2 text-sm text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">Designation</label>
                    <input
                      type="text"
                      value={designation}
                      onChange={(e) => setDesignation(e.target.value)}
                      placeholder="e.g. Assistant Professor"
                      className="w-full rounded-xl bg-[#070B14] border border-white/12 px-3 py-2 text-sm text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">Department</label>
                    <select
                      value={departmentId}
                      onChange={(e) => setDepartmentId(e.target.value)}
                      className="w-full rounded-xl bg-[#070B14] border border-white/12 px-3 py-2 text-sm text-white"
                    >
                      <option value="">Select department</option>
                      {departments.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">Phone</label>
                    <input
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      className="w-full rounded-xl bg-[#070B14] border border-white/12 px-3 py-2 text-sm text-white"
                    />
                  </div>
                </div>
                <div className="pt-2 flex items-center justify-between border-t border-white/[0.06]">
                  <p className="text-xs text-slate-400 capitalize">Roles: {roles.join(', ')}</p>
                  <button
                    type="submit"
                    disabled={savingProfile}
                    className="px-4 py-2 rounded-xl text-sm font-semibold btn-gradient text-white"
                  >
                    {savingProfile ? 'Saving...' : 'Save Profile'}
                  </button>
                </div>
              </form>

              <div className="lg:col-span-5 rounded-xl border border-white/[0.08] bg-[#0B101D]/70 p-6 space-y-3 h-fit">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-cyan-300" />
                  <h2 className="font-display text-sm font-semibold text-white">
                    Linked Identities
                  </h2>
                </div>
                <div className="space-y-2 text-xs">
                  {linkedIdentities.length === 0 ? (
                    <p className="text-slate-400">Standard institutional session active.</p>
                  ) : (
                    linkedIdentities.map((id) => (
                      <div
                        key={id.provider}
                        className="flex items-center justify-between p-3 rounded-xl bg-white/[0.03] border border-white/[0.06]"
                      >
                        <span className="capitalize text-white font-medium">{id.provider}</span>
                        <span className="text-slate-400">{id.email}</span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
