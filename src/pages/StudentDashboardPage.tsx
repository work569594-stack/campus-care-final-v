import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowRight,
  Bell,
  CheckCheck,
  ClipboardList,
  KeyRound,
  Link2,
  Megaphone,
  Pin,
  Plus,
  Search,
  ShieldCheck,
  User,
} from 'lucide-react';
import { StatusBadge, UrgencyBadge } from '@/src/components/StatusBadge';
import { ContextTabs, type ContextTabItem } from '@/src/components/ui/ContextTabs';
import { EmptyState, ErrorState, LoadingState } from '@/src/components/ui/DataStates';
import { useAuth } from '@/src/context/AuthContext';
import { useToast } from '@/src/context/ToastContext';
import {
  getAnnouncements,
  getDepartments,
  getMyComplaints,
  getMyIssues,
  getNotifications,
  markAllNotificationsAsRead,
  markNotificationAsRead,
  subscribeToIssues,
} from '@/src/lib/data';
import type {
  Announcement,
  Department,
  Issue,
  NotificationItem,
  StudentComplaint,
} from '@/src/types/campus';

type StudentSection = 'overview' | 'complaints' | 'announcements' | 'notifications' | 'profile';

const VALID_SECTIONS: StudentSection[] = [
  'overview',
  'complaints',
  'announcements',
  'notifications',
  'profile',
];

export function StudentDashboardPage() {
  const { section } = useParams<{ section?: string }>();
  const navigate = useNavigate();
  const {
    user,
    profile,
    roles,
    accountStatus,
    linkedIdentities,
    updateProfile,
    linkInstituteCredentials,
  } = useAuth();
  const { pushToast } = useToast();

  const activeSection: StudentSection = VALID_SECTIONS.includes(section as StudentSection)
    ? (section as StudentSection)
    : 'overview';

  const [issues, setIssues] = useState<Issue[]>([]);
  const [escalations, setEscalations] = useState<StudentComplaint[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');

  // Profile form state
  const [fullName, setFullName] = useState(profile?.full_name ?? user?.full_name ?? '');
  const [phone, setPhone] = useState(profile?.phone ?? '');
  const [departmentId, setDepartmentId] = useState(profile?.department_id ?? '');
  const [savingProfile, setSavingProfile] = useState(false);

  // Link Institute ID credentials state
  const [linkInstituteId, setLinkInstituteId] = useState(
    profile?.institute_id ?? user?.institute_id ?? profile?.enrollment_no ?? '',
  );
  const [linkPassword, setLinkPassword] = useState('');
  const [linking, setLinking] = useState(false);

  useEffect(() => {
    setFullName(profile?.full_name ?? user?.full_name ?? '');
    setPhone(profile?.phone ?? '');
    setDepartmentId(profile?.department_id ?? '');
    setLinkInstituteId(
      profile?.institute_id ?? user?.institute_id ?? profile?.enrollment_no ?? '',
    );
  }, [profile, user]);

  const loadAll = useCallback(async () => {
    setError(null);
    try {
      const [issueList, complaintList, annList, notifList, deptList] = await Promise.all([
        getMyIssues(),
        getMyComplaints(),
        getAnnouncements(),
        getNotifications(),
        getDepartments(),
      ]);
      setIssues(issueList);
      setEscalations(complaintList);
      setAnnouncements(annList);
      setNotifications(notifList);
      setDepartments(deptList);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load your dashboard.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
    const unsub = subscribeToIssues(() => {
      void loadAll();
    });
    const onFocus = () => {
      if (document.visibilityState === 'visible') {
        void loadAll();
      }
    };
    window.addEventListener('focus', onFocus);
    return () => {
      unsub();
      window.removeEventListener('focus', onFocus);
    };
  }, [loadAll]);

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.read_at).length,
    [notifications],
  );

  const metrics = useMemo(() => {
    const total = issues.length;
    const resolved = issues.filter((i) => i.status === 'resolved').length;
    const active = issues.filter((i) => i.status !== 'resolved').length;
    const awaitingVerify = issues.filter((i) => i.status === 'completed').length;
    return { total, resolved, active, awaitingVerify };
  }, [issues]);

  const filteredIssues = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return issues.filter((i) => {
      if (statusFilter !== 'all' && i.status !== statusFilter) return false;
      if (!q) return true;
      return (
        i.ticket_id.toLowerCase().includes(q) ||
        i.title.toLowerCase().includes(q) ||
        i.room_id.toLowerCase().includes(q) ||
        (i.room?.name ?? '').toLowerCase().includes(q)
      );
    });
  }, [issues, searchQuery, statusFilter]);

  const tabs: ContextTabItem[] = [
    { id: 'overview', label: 'Overview', to: '/student/overview' },
    { id: 'complaints', label: 'Complaints', to: '/student/complaints', count: issues.length },
    {
      id: 'announcements',
      label: 'Announcements',
      to: '/student/announcements',
      count: announcements.length,
    },
    {
      id: 'notifications',
      label: 'Notifications',
      to: '/student/notifications',
      count: unreadCount,
    },
    { id: 'profile', label: 'Profile', to: '/student/profile' },
  ];

  const handleMarkRead = async (id: string) => {
    try {
      await markNotificationAsRead(id);
      setNotifications((prev) =>
        prev.map((n) => (n.id === id ? { ...n, read_at: new Date().toISOString() } : n)),
      );
    } catch (err) {
      pushToast({
        title: 'Could not mark notification as read',
        description: err instanceof Error ? err.message : undefined,
        variant: 'error',
      });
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

  const handleProfileSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim()) return;
    setSavingProfile(true);
    try {
      await updateProfile({
        full_name: fullName.trim(),
        phone: phone.trim() || null,
        department_id: departmentId || null,
      });
      pushToast({ title: 'Profile updated', variant: 'success' });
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

  const handleLinkInstitute = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!linkInstituteId.trim() || linkPassword.length < 8) {
      pushToast({
        title: 'Provide your Institute ID and a password (8+ characters)',
        variant: 'error',
      });
      return;
    }
    setLinking(true);
    try {
      await linkInstituteCredentials(linkInstituteId.trim().toUpperCase(), linkPassword);
      setLinkPassword('');
      pushToast({
        title: 'Institute ID sign-in linked',
        description: 'You can now sign in with either method.',
        variant: 'success',
      });
    } catch (err) {
      pushToast({
        title: 'Could not link Institute ID',
        description: err instanceof Error ? err.message : undefined,
        variant: 'error',
      });
    } finally {
      setLinking(false);
    }
  };

  const departmentName = departments.find((d) => d.id === profile?.department_id)?.name;
  const hasInstituteProvider = linkedIdentities.some((i) => i.provider === 'local');
  const hasGoogleProvider = linkedIdentities.some((i) => i.provider === 'google');

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-cyan-300 uppercase tracking-wider">
            Student Workspace
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-white mt-1">
            Welcome, {profile?.full_name ?? user?.full_name ?? 'Student'}
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            <span className="font-mono-tabular">
              {profile?.institute_id ?? profile?.enrollment_no ?? user?.email}
            </span>
            {departmentName ? ` · ${departmentName}` : ''}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            to="/track"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-white/12 bg-white/[0.04] hover:bg-white/[0.08] text-sm font-medium text-slate-200 transition-colors"
          >
            <Search className="w-4 h-4 text-cyan-300" />
            <span>Track Ticket</span>
          </Link>
          <Link
            to="/report"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold btn-gradient text-white"
          >
            <Plus className="w-4 h-4" />
            <span>Report Issue</span>
          </Link>
        </div>
      </div>

      <ContextTabs
        tabs={tabs}
        activeId={activeSection}
        onSelect={(id) => navigate(`/student/${id}`)}
        ariaLabel="Student dashboard sections"
      />

      {loading ? (
        <LoadingState label="Loading your campus records..." />
      ) : error ? (
        <ErrorState message={error} onRetry={() => void loadAll()} />
      ) : (
        <>
          {activeSection === 'overview' && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                {[
                  { label: 'Submitted Complaints', value: metrics.total, tone: 'text-white' },
                  { label: 'Active / Open', value: metrics.active, tone: 'text-amber-300' },
                  {
                    label: 'Awaiting Verification',
                    value: metrics.awaitingVerify,
                    tone: 'text-violet-300',
                  },
                  { label: 'Verified Resolved', value: metrics.resolved, tone: 'text-emerald-300' },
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
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <ClipboardList className="w-4 h-4 text-cyan-300" />
                      <h2 className="font-display text-sm font-semibold text-white">
                        Recent Complaints
                      </h2>
                    </div>
                    <Link
                      to="/student/complaints"
                      className="text-xs font-medium text-cyan-300 hover:underline inline-flex items-center gap-1"
                    >
                      <span>View all</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                  </div>

                  {issues.length === 0 ? (
                    <EmptyState
                      title="No complaints submitted yet"
                      description="Report a classroom, lab, washroom, or facility issue to track its repair status here."
                      action={
                        <Link
                          to="/report"
                          className="px-4 py-2 rounded-xl text-xs font-semibold btn-gradient text-white"
                        >
                          Submit first complaint
                        </Link>
                      }
                    />
                  ) : (
                    <div className="divide-y divide-white/[0.06]">
                      {issues.slice(0, 5).map((issue) => (
                        <Link
                          key={issue.id}
                          to={`/track?ticket=${encodeURIComponent(issue.ticket_id)}`}
                          className="py-3 flex flex-wrap items-center justify-between gap-3 hover:bg-white/[0.02] -mx-2 px-2 rounded-lg transition-colors"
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
                        </Link>
                      ))}
                    </div>
                  )}
                </div>

                <div className="lg:col-span-5 space-y-6">
                  <div className="rounded-xl border border-white/[0.08] bg-[#0B101D]/70 p-5 space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Megaphone className="w-4 h-4 text-cyan-300" />
                        <h2 className="font-display text-sm font-semibold text-white">
                          Campus Announcements
                        </h2>
                      </div>
                      <Link
                        to="/student/announcements"
                        className="text-xs text-cyan-300 hover:underline"
                      >
                        See all
                      </Link>
                    </div>
                    {announcements.length === 0 ? (
                      <p className="text-xs text-slate-400 py-4">No active notices right now.</p>
                    ) : (
                      <div className="space-y-3">
                        {announcements.slice(0, 3).map((ann) => (
                          <div
                            key={ann.id}
                            className="p-3.5 rounded-xl bg-white/[0.03] border border-white/[0.06] space-y-1"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[11px] font-medium uppercase tracking-wide text-cyan-300">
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

                  <div className="rounded-xl border border-white/[0.08] bg-[#0B101D]/70 p-5 space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Bell className="w-4 h-4 text-cyan-300" />
                        <h2 className="font-display text-sm font-semibold text-white">
                          Unread Notifications ({unreadCount})
                        </h2>
                      </div>
                      <Link
                        to="/student/notifications"
                        className="text-xs text-cyan-300 hover:underline"
                      >
                        Manage
                      </Link>
                    </div>
                    {notifications.length === 0 ? (
                      <p className="text-xs text-slate-400 py-2">You are all caught up.</p>
                    ) : (
                      <div className="space-y-2">
                        {notifications.slice(0, 3).map((n) => (
                          <div
                            key={n.id}
                            className={`p-3 rounded-xl border text-xs ${
                              n.read_at
                                ? 'border-white/[0.05] bg-white/[0.02] text-slate-400'
                                : 'border-cyan-400/25 bg-cyan-500/[0.07] text-slate-200'
                            }`}
                          >
                            <p className="font-medium text-white">{n.title}</p>
                            <p className="text-slate-400 mt-0.5 line-clamp-2">{n.message}</p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeSection === 'complaints' && (
            <div className="space-y-6">
              <div className="rounded-xl border border-white/[0.08] bg-[#0B101D]/70 p-5 space-y-4">
                <div className="flex flex-wrap items-center gap-3">
                  <div className="relative flex-1 min-w-[220px]">
                    <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="search"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search by ticket ID, title, or room..."
                      className="w-full rounded-xl bg-[#070B14] border border-white/12 pl-9 pr-3 py-2 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-cyan-400"
                    />
                  </div>

                  <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                    aria-label="Filter complaints by status"
                    className="rounded-xl bg-[#070B14] border border-white/12 px-3 py-2 text-xs text-white"
                  >
                    <option value="all">All Statuses</option>
                    <option value="reported">Reported</option>
                    <option value="acknowledged">Acknowledged</option>
                    <option value="assigned">Assigned</option>
                    <option value="in_progress">In Progress</option>
                    <option value="completed">Awaiting Verification</option>
                    <option value="resolved">Resolved</option>
                  </select>
                </div>

                {filteredIssues.length === 0 ? (
                  <EmptyState
                    title="No complaints match your view"
                    description={
                      issues.length === 0
                        ? 'You have not filed any maintenance complaints yet.'
                        : 'Try clearing your search or selecting another status.'
                    }
                  />
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-white/[0.08] text-[11px] uppercase tracking-wider text-slate-400">
                          <th className="py-3 pr-4 font-medium">Ticket</th>
                          <th className="py-3 pr-4 font-medium">Title</th>
                          <th className="py-3 pr-4 font-medium">Location</th>
                          <th className="py-3 pr-4 font-medium">Priority</th>
                          <th className="py-3 pr-4 font-medium">Status</th>
                          <th className="py-3 font-medium">Updated</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/[0.05] text-sm">
                        {filteredIssues.map((issue) => (
                          <tr
                            key={issue.id}
                            className="hover:bg-white/[0.03] transition-colors"
                          >
                            <td className="py-3 pr-4 font-mono-tabular text-xs font-semibold">
                              <Link
                                to={`/track?ticket=${encodeURIComponent(issue.ticket_id)}`}
                                className="text-cyan-300 hover:underline"
                              >
                                {issue.ticket_id}
                              </Link>
                            </td>
                            <td className="py-3 pr-4 text-white max-w-[260px] truncate">
                              {issue.title}
                            </td>
                            <td className="py-3 pr-4 font-mono-tabular text-xs text-slate-300">
                              {issue.room_id}
                            </td>
                            <td className="py-3 pr-4">
                              <UrgencyBadge urgency={issue.urgency} />
                            </td>
                            <td className="py-3 pr-4">
                              <StatusBadge status={issue.status} />
                            </td>
                            <td className="py-3 font-mono-tabular text-xs text-slate-400 whitespace-nowrap">
                              {new Date(issue.updated_at).toLocaleDateString()}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {escalations.length > 0 && (
                <div className="rounded-xl border border-white/[0.08] bg-[#0B101D]/70 p-5 space-y-3">
                  <h2 className="font-display text-sm font-semibold text-white">
                    My Escalations ({escalations.length})
                  </h2>
                  <div className="space-y-2.5">
                    {escalations.map((c) => (
                      <div
                        key={c.id}
                        className="p-4 rounded-xl bg-white/[0.03] border border-white/[0.06] space-y-1.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                          <span className="font-mono-tabular font-semibold text-cyan-300">
                            {c.complaint_code}
                            {c.ticket_id ? ` · ${c.ticket_id}` : ''}
                          </span>
                          <span className="capitalize text-slate-300">{c.status.replace('_', ' ')}</span>
                        </div>
                        <p className="text-sm font-medium text-white">{c.subject}</p>
                        {c.admin_response && (
                          <p className="text-xs text-emerald-300/90 pt-1">
                            Admin response: {c.admin_response}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {activeSection === 'announcements' && (
            <div className="space-y-4">
              {announcements.length === 0 ? (
                <EmptyState
                  title="No announcements published"
                  description="Institutional notices and maintenance alerts for students will appear here."
                />
              ) : (
                announcements.map((ann) => (
                  <article
                    key={ann.id}
                    className="rounded-xl border border-white/[0.08] bg-[#0B101D]/70 p-5 space-y-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold uppercase tracking-wide text-cyan-300">
                          {ann.category}
                        </span>
                        {ann.pinned && (
                          <span className="inline-flex items-center gap-1 text-amber-300">
                            <Pin className="w-3 h-3" /> Pinned
                          </span>
                        )}
                      </div>
                      <span className="font-mono-tabular text-slate-400">
                        {new Date(ann.created_at).toLocaleDateString()}
                      </span>
                    </div>
                    <h2 className="font-display text-base font-semibold text-white">{ann.title}</h2>
                    <p className="text-sm text-slate-300 leading-relaxed whitespace-pre-line">
                      {ann.body}
                    </p>
                  </article>
                ))
              )}
            </div>
          )}

          {activeSection === 'notifications' && (
            <div className="rounded-xl border border-white/[0.08] bg-[#0B101D]/70 p-5 space-y-4">
              <div className="flex items-center justify-between gap-3">
                <h2 className="font-display text-sm font-semibold text-white">
                  Notifications ({unreadCount} unread)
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
                  title="No notifications yet"
                  description="Updates on your reported tickets, approvals, and announcements will arrive here."
                />
              ) : (
                <div className="divide-y divide-white/[0.06]">
                  {notifications.map((n) => (
                    <div
                      key={n.id}
                      className="py-3.5 flex items-start justify-between gap-4"
                    >
                      <div className="space-y-1 min-w-0">
                        <p className={`text-sm font-medium ${n.read_at ? 'text-slate-300' : 'text-white'}`}>
                          {n.title}
                        </p>
                        <p className="text-xs text-slate-400">{n.message}</p>
                        <p className="font-mono-tabular text-[11px] text-slate-500">
                          {new Date(n.created_at).toLocaleString()}
                        </p>
                      </div>
                      {!n.read_at && (
                        <button
                          type="button"
                          onClick={() => void handleMarkRead(n.id)}
                          className="shrink-0 text-xs font-medium text-cyan-300 hover:underline"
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
                onSubmit={(e) => void handleProfileSave(e)}
                className="lg:col-span-7 rounded-xl border border-white/[0.08] bg-[#0B101D]/70 p-6 space-y-4"
              >
                <div className="flex items-center gap-2">
                  <User className="w-4 h-4 text-cyan-300" />
                  <h2 className="font-display text-base font-semibold text-white">
                    Personal Information
                  </h2>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-400 mb-1">
                      Full Name
                    </label>
                    <input
                      type="text"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      required
                      className="w-full rounded-xl bg-[#070B14] border border-white/12 px-3 py-2 text-sm text-white focus:outline-none focus:ring-2 focus:ring-cyan-400"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-400 mb-1">
                      Phone Number
                    </label>
                    <input
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+91 ..."
                      className="w-full rounded-xl bg-[#070B14] border border-white/12 px-3 py-2 text-sm text-white focus:outline-none focus:ring-2 focus:ring-cyan-400"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-400 mb-1">
                      Department
                    </label>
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
                    <label className="block text-xs font-medium text-slate-400 mb-1">
                      Institutional Email
                    </label>
                    <input
                      type="email"
                      value={user?.email ?? ''}
                      disabled
                      className="w-full rounded-xl bg-white/[0.03] border border-white/[0.08] px-3 py-2 text-sm text-slate-400 cursor-not-allowed"
                    />
                  </div>
                </div>

                <div className="pt-2 flex items-center justify-between gap-4 border-t border-white/[0.06]">
                  <p className="text-xs text-slate-400">
                    Roles: <span className="text-slate-200 capitalize">{roles.join(', ')}</span> · Status:{' '}
                    <span className="text-emerald-300 capitalize">{accountStatus ?? 'active'}</span>
                  </p>
                  <button
                    type="submit"
                    disabled={savingProfile}
                    className="px-4 py-2 rounded-xl text-sm font-semibold btn-gradient text-white disabled:opacity-60"
                  >
                    {savingProfile ? 'Saving...' : 'Save Changes'}
                  </button>
                </div>
              </form>

              <div className="lg:col-span-5 space-y-6">
                <div className="rounded-xl border border-white/[0.08] bg-[#0B101D]/70 p-6 space-y-3">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-cyan-300" />
                    <h2 className="font-display text-sm font-semibold text-white">
                      Linked Sign-In Methods
                    </h2>
                  </div>
                  <div className="space-y-2 text-xs">
                    <div className="flex items-center justify-between p-3 rounded-xl bg-white/[0.03] border border-white/[0.06]">
                      <span className="text-slate-200 font-medium">Google Workspace</span>
                      <span className={hasGoogleProvider ? 'text-emerald-300' : 'text-slate-500'}>
                        {hasGoogleProvider ? 'Connected' : 'Not linked'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between p-3 rounded-xl bg-white/[0.03] border border-white/[0.06]">
                      <span className="text-slate-200 font-medium">Institute ID &amp; Password</span>
                      <span className={hasInstituteProvider ? 'text-emerald-300' : 'text-slate-500'}>
                        {hasInstituteProvider ? 'Connected' : 'Not linked'}
                      </span>
                    </div>
                  </div>
                </div>

                {!hasInstituteProvider && (
                  <form
                    onSubmit={(e) => void handleLinkInstitute(e)}
                    className="rounded-xl border border-white/[0.08] bg-[#0B101D]/70 p-6 space-y-3"
                  >
                    <div className="flex items-center gap-2">
                      <Link2 className="w-4 h-4 text-cyan-300" />
                      <h2 className="font-display text-sm font-semibold text-white">
                        Link Institute ID Sign-In
                      </h2>
                    </div>
                    <p className="text-xs text-slate-400 leading-relaxed">
                      Attach your Institute ID and a password to access your account even when Google sign-in is unavailable.
                    </p>
                    <div>
                      <label className="block text-xs font-medium text-slate-400 mb-1">
                        Institute ID / Enrollment No
                      </label>
                      <input
                        type="text"
                        value={linkInstituteId}
                        onChange={(e) => setLinkInstituteId(e.target.value)}
                        placeholder="e.g. BTCS26O1050"
                        required
                        className="w-full rounded-xl bg-[#070B14] border border-white/12 px-3 py-2 text-sm text-white font-mono-tabular"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-400 mb-1">
                        Set Password (8+ chars)
                      </label>
                      <div className="relative">
                        <KeyRound className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="password"
                          value={linkPassword}
                          onChange={(e) => setLinkPassword(e.target.value)}
                          minLength={8}
                          required
                          placeholder="Create password"
                          className="w-full rounded-xl bg-[#070B14] border border-white/12 pl-9 pr-3 py-2 text-sm text-white"
                        />
                      </div>
                    </div>
                    <button
                      type="submit"
                      disabled={linking}
                      className="w-full py-2 rounded-xl text-sm font-semibold btn-gradient text-white disabled:opacity-60"
                    >
                      {linking ? 'Linking...' : 'Link Credentials'}
                    </button>
                  </form>
                )}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
