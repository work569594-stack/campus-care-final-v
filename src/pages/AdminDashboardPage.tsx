import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  BarChart3,
  Box,
  CheckCheck,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Clock,
  FileText,
  Flame,
  LayoutGrid,
  MapPin,
  Megaphone,
  MessageSquareWarning,
  RotateCcw,
  Search,
  Settings,
  ShieldCheck,
  UserCheck,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  AnnouncementsPanel,
  AuditLogsPanel,
  RegistrationsPanel,
  SettingsPanel,
  UsersRolesPanel,
} from '@/src/components/admin/AdminGovernancePanels';
import { AdminLocationsPanel } from '@/src/components/admin/AdminLocationsPanel';
import { FloorPlanSVG } from '@/src/components/FloorPlanSVG';
import { MitsLogo } from '@/src/components/MitsLogo';
import { StatusBadge, UrgencyBadge } from '@/src/components/StatusBadge';
import { useSound } from '@/src/context/SoundContext';
import { useToast } from '@/src/context/ToastContext';
import { ALL_CATEGORIES, BUILDINGS, CAMPUS_ROOMS } from '@/src/lib/campus';
import {
  adminUpdateComplaint,
  adminVerifyIssue,
  assignIssueFaculty,
  assignTechnician,
  getAdminFacultyDirectory,
  getAdminOverview,
  getAllComplaints,
  getIssues,
  getRooms,
  getStats,
  getTechnicians,
  subscribeToIssues,
  updateStatus,
} from '@/src/lib/data';
import type {
  CampusStats,
  ComplaintStatus,
  Issue,
  IssueCategory,
  IssueStatus,
  IssueUrgency,
  Room,
  StudentComplaint,
  Technician,
} from '@/src/types/campus';

type AdminTab =
  | 'overview'
  | 'issues'
  | 'escalations'
  | 'registrations'
  | 'users'
  | 'announcements'
  | 'audit'
  | 'heatmap'
  | 'locations'
  | 'technicians'
  | 'settings';

const VALID_ADMIN_TABS: AdminTab[] = [
  'overview',
  'issues',
  'escalations',
  'registrations',
  'users',
  'announcements',
  'audit',
  'heatmap',
  'locations',
  'technicians',
  'settings',
];

const PIE_COLORS = ['#06B6D4', '#8B5CF6', '#38BDF8', '#F59E0B', '#10B981', '#6366F1'];

const ALL_STATUSES: IssueStatus[] = [
  'reported',
  'acknowledged',
  'assigned',
  'in_progress',
  'completed',
  'resolved',
];

const COMPLAINT_TYPE_LABELS: Record<StudentComplaint['complaint_type'], string> = {
  false_completion: 'False Completion',
  unresolved: 'Unresolved Complaint',
  partial_fix: 'Partial Fix',
  other: 'Other Problem',
};

export function AdminDashboardPage() {
  const { section } = useParams<{ section?: string }>();
  const navigate = useNavigate();
  const { enabled: soundEnabled, toggle: toggleSound, play } = useSound();
  const { pushToast } = useToast();

  const routeTab: AdminTab = VALID_ADMIN_TABS.includes(section as AdminTab)
    ? (section as AdminTab)
    : 'overview';

  const [collapsed, setCollapsed] = useState(false);
  const [tab, setTabState] = useState<AdminTab>(routeTab);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setTabState(routeTab);
  }, [routeTab]);

  const setTab = useCallback(
    (next: AdminTab) => {
      setTabState(next);
      navigate(next === 'overview' ? '/admin' : `/admin/${next}`);
    },
    [navigate],
  );

  const [issues, setIssues] = useState<Issue[]>([]);
  const [complaints, setComplaints] = useState<StudentComplaint[]>([]);
  const [rooms, setRooms] = useState<Room[]>(CAMPUS_ROOMS);
  const [technicians, setTechnicians] = useState<Technician[]>([]);
  const [facultyDirectory, setFacultyDirectory] = useState<
    Array<{ id: string; full_name: string; email: string; department_name: string | null }>
  >([]);
  const [pendingRegistrations, setPendingRegistrations] = useState(0);
  const [stats, setStats] = useState<CampusStats | null>(null);

  // Filters
  const [statusFilter, setStatusFilter] = useState<IssueStatus | 'all' | 'pending'>('all');
  const [categoryFilter, setCategoryFilter] = useState<IssueCategory | 'all'>('all');
  const [urgencyFilter, setUrgencyFilter] = useState<IssueUrgency | 'all'>('all');
  const [buildingFilter, setBuildingFilter] = useState<string>('all');
  const [overdueOnly, setOverdueOnly] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [sortAsc, setSortAsc] = useState(false);

  // Slide-over drawer
  const [selectedIssue, setSelectedIssue] = useState<Issue | null>(null);
  const [statusNote, setStatusNote] = useState('');
  const [savingDrawer, setSavingDrawer] = useState(false);

  // Escalations draft state
  const [complaintDrafts, setComplaintDrafts] = useState<
    Record<string, { status: ComplaintStatus; response: string }>
  >({});
  const [savingComplaintId, setSavingComplaintId] = useState<string | null>(null);

  const loadAll = useCallback(async (opts?: { silent?: boolean }) => {
    try {
      const [issueList, roomList, techList, campusStats, complaintList, adminOverview, facultyList] =
        await Promise.all([
          getIssues(),
          getRooms(),
          getTechnicians(),
          getStats(),
          getAllComplaints(),
          getAdminOverview().catch(() => null),
          getAdminFacultyDirectory().catch(() => []),
        ]);
      setIssues(issueList);
      setRooms(roomList);
      setTechnicians(techList);
      setStats(campusStats);
      setComplaints(complaintList);
      if (adminOverview) setPendingRegistrations(adminOverview.pendingRegistrations);
      setFacultyDirectory(facultyList);
      setSelectedIssue((curr) =>
        curr ? issueList.find((i) => i.id === curr.id) ?? curr : null,
      );
      setComplaintDrafts((prev) => {
        const next = { ...prev };
        for (const c of complaintList) {
          if (!next[c.id]) {
            next[c.id] = { status: c.status, response: c.admin_response ?? '' };
          }
        }
        return next;
      });
    } catch (err) {
      if (!opts?.silent) {
        pushToast({
          title: 'Unable to load admin data',
          description: err instanceof Error ? err.message : undefined,
          variant: 'error',
        });
      }
    } finally {
      setLoading(false);
    }
  }, [pushToast]);

  useEffect(() => {
    void loadAll();
    const unsub = subscribeToIssues(() => {
      void loadAll({ silent: true });
    });
    const onFocusOrVisible = () => {
      if (document.visibilityState === 'visible') {
        void loadAll({ silent: true });
      }
    };
    window.addEventListener('focus', onFocusOrVisible);
    document.addEventListener('visibilitychange', onFocusOrVisible);
    const poll = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void loadAll({ silent: true });
      }
    }, 8000);

    return () => {
      unsub();
      window.removeEventListener('focus', onFocusOrVisible);
      document.removeEventListener('visibilitychange', onFocusOrVisible);
      window.clearInterval(poll);
    };
  }, [loadAll]);

  const filteredIssues = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const overdueCutoffMs = Date.now() - 48 * 3600 * 1000;

    const list = issues.filter((i) => {
      if (statusFilter === 'pending') {
        if (i.status !== 'reported' && i.status !== 'acknowledged') return false;
      } else if (statusFilter !== 'all' && i.status !== statusFilter) {
        return false;
      }
      if (categoryFilter !== 'all' && i.category !== categoryFilter) return false;
      if (urgencyFilter !== 'all' && i.urgency !== urgencyFilter) return false;
      if (buildingFilter !== 'all' && i.room?.building !== buildingFilter) return false;
      if (overdueOnly) {
        if (i.status === 'resolved' || new Date(i.created_at).getTime() > overdueCutoffMs) {
          return false;
        }
      }
      if (q) {
        return (
          i.ticket_id.toLowerCase().includes(q) ||
          i.title.toLowerCase().includes(q) ||
          i.room_id.toLowerCase().includes(q) ||
          (i.room?.name ?? '').toLowerCase().includes(q) ||
          (i.technician?.name ?? '').toLowerCase().includes(q)
        );
      }
      return true;
    });

    return list.sort((a, b) => {
      const da = new Date(a.created_at).getTime();
      const db = new Date(b.created_at).getTime();
      return sortAsc ? da - db : db - da;
    });
  }, [
    issues,
    statusFilter,
    categoryFilter,
    urgencyFilter,
    buildingFilter,
    overdueOnly,
    searchQuery,
    sortAsc,
  ]);

  const needsReviewRooms = useMemo(
    () => rooms.filter((r) => r.needs_review),
    [rooms],
  );

  const pendingVerificationCount = useMemo(
    () => issues.filter((i) => i.status === 'completed').length,
    [issues],
  );

  const openEscalationsCount = useMemo(
    () => complaints.filter((c) => c.status !== 'resolved').length,
    [complaints],
  );

  const workerWorkloadMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const issue of issues) {
      if (issue.assigned_to && issue.status !== 'resolved') {
        map.set(issue.assigned_to, (map.get(issue.assigned_to) ?? 0) + 1);
      }
    }
    return map;
  }, [issues]);

  const handleStatusChange = async (issue: Issue, nextStatus: IssueStatus) => {
    const prevIssues = issues;
    setIssues((curr) =>
      curr.map((item) => (item.id === issue.id ? { ...item, status: nextStatus } : item)),
    );
    setSelectedIssue((curr) => (curr?.id === issue.id ? { ...curr, status: nextStatus } : curr));

    setSavingDrawer(true);
    try {
      const updated = await updateStatus(issue.id, nextStatus, statusNote);
      setStatusNote('');
      setIssues((curr) => curr.map((i) => (i.id === updated.id ? updated : i)));
      setSelectedIssue(updated);
      void getStats().then(setStats);
      play('success');
      pushToast({
        title: `${issue.ticket_id} updated to ${nextStatus.replace('_', ' ')}`,
        variant: 'success',
      });
    } catch (err) {
      setIssues(prevIssues);
      setSelectedIssue(issue);
      pushToast({
        title: 'Status update failed',
        description: err instanceof Error ? err.message : undefined,
        variant: 'error',
      });
    } finally {
      setSavingDrawer(false);
    }
  };

  const handleVerifyTask = async (issue: Issue, approved: boolean) => {
    setSavingDrawer(true);
    try {
      const updated = await adminVerifyIssue(issue.id, approved, statusNote);
      setStatusNote('');
      setIssues((curr) => curr.map((i) => (i.id === updated.id ? updated : i)));
      setSelectedIssue(updated);
      void getStats().then(setStats);
      play('success');
      pushToast({
        title: approved
          ? `${issue.ticket_id} verified & marked Resolved`
          : `${issue.ticket_id} returned to worker (${updated.technician?.name ?? 'assigned crew'})`,
        variant: approved ? 'success' : 'info',
      });
    } catch (err) {
      play('error');
      pushToast({
        title: 'Verification failed',
        description: err instanceof Error ? err.message : undefined,
        variant: 'error',
      });
    } finally {
      setSavingDrawer(false);
    }
  };

  const handleAssignTech = async (issue: Issue, techId: string) => {
    const prevIssues = issues;
    const techObj = technicians.find((t) => t.id === techId) ?? null;

    setIssues((curr) =>
      curr.map((item) =>
        item.id === issue.id ? { ...item, assigned_to: techId || null, technician: techObj } : item,
      ),
    );
    setSelectedIssue((curr) =>
      curr?.id === issue.id ? { ...curr, assigned_to: techId || null, technician: techObj } : curr,
    );

    setSavingDrawer(true);
    try {
      const updated = await assignTechnician(issue.id, techId || null);
      setIssues((curr) => curr.map((i) => (i.id === updated.id ? updated : i)));
      setSelectedIssue(updated);
      void getStats().then(setStats);
      play('toggle');
      pushToast({
        title: techObj ? `Assigned to ${techObj.name}` : 'Worker unassigned',
        variant: 'success',
      });
    } catch (err) {
      setIssues(prevIssues);
      setSelectedIssue(issue);
      pushToast({
        title: 'Assignment failed',
        description: err instanceof Error ? err.message : undefined,
        variant: 'error',
      });
    } finally {
      setSavingDrawer(false);
    }
  };

  const handleAssignFaculty = async (issue: Issue, facultyUserId: string) => {
    setSavingDrawer(true);
    try {
      const updated = await assignIssueFaculty(issue.id, facultyUserId || null);
      setIssues((curr) => curr.map((i) => (i.id === updated.id ? updated : i)));
      setSelectedIssue(updated);
      pushToast({
        title: facultyUserId ? 'Faculty coordinator assigned' : 'Faculty coordinator cleared',
        variant: 'success',
      });
    } catch (err) {
      pushToast({
        title: 'Faculty assignment failed',
        description: err instanceof Error ? err.message : undefined,
        variant: 'error',
      });
    } finally {
      setSavingDrawer(false);
    }
  };

  const handleSaveComplaint = async (complaint: StudentComplaint, reopenTicket = false) => {
    const draft = complaintDrafts[complaint.id] ?? {
      status: complaint.status,
      response: complaint.admin_response ?? '',
    };
    setSavingComplaintId(complaint.id);
    try {
      const updated = await adminUpdateComplaint(complaint.id, {
        status: draft.status,
        admin_response: draft.response,
        reopen_ticket: reopenTicket,
      });
      setComplaints((curr) => curr.map((c) => (c.id === updated.id ? updated : c)));
      if (reopenTicket) {
        void loadAll();
      }
      play('success');
      pushToast({
        title: reopenTicket
          ? `${complaint.complaint_code} saved & linked ticket reopened`
          : `${complaint.complaint_code} updated`,
        variant: 'success',
      });
    } catch (err) {
      play('error');
      pushToast({
        title: 'Unable to update complaint',
        description: err instanceof Error ? err.message : undefined,
        variant: 'error',
      });
    } finally {
      setSavingComplaintId(null);
    }
  };

  const navItems: { id: AdminTab; label: string; Icon: typeof LayoutGrid; badge?: number }[] = [
    { id: 'overview', label: 'Overview', Icon: LayoutGrid },
    {
      id: 'issues',
      label: 'Issues Table',
      Icon: ClipboardList,
      badge: pendingVerificationCount > 0 ? pendingVerificationCount : undefined,
    },
    {
      id: 'escalations',
      label: 'Escalations',
      Icon: MessageSquareWarning,
      badge: openEscalationsCount > 0 ? openEscalationsCount : undefined,
    },
    {
      id: 'registrations',
      label: 'Registrations',
      Icon: UserCheck,
      badge: pendingRegistrations > 0 ? pendingRegistrations : undefined,
    },
    { id: 'users', label: 'Users & Roles', Icon: Users },
    { id: 'announcements', label: 'Announcements', Icon: Megaphone },
    { id: 'heatmap', label: 'Heatmap & Audit', Icon: Flame },
    { id: 'locations', label: 'Locations', Icon: MapPin },
    { id: 'technicians', label: 'Workers', Icon: ShieldCheck },
    { id: 'audit', label: 'Audit Logs', Icon: FileText },
    { id: 'settings', label: 'Settings', Icon: Settings },
  ];

  const showOperationalSummary =
    tab === 'overview' ||
    tab === 'issues' ||
    tab === 'escalations' ||
    tab === 'heatmap' ||
    tab === 'technicians';

  return (
    <div className="min-h-[calc(100vh-4rem)] flex flex-col md:flex-row">
      {/* Collapsible Desktop Sidebar */}
      <aside
        className={`hidden md:flex border-r border-white/[0.08] bg-[#070B14] transition-all duration-200 flex-col justify-between shrink-0 ${
          collapsed ? 'w-[72px]' : 'w-60'
        }`}
      >
        <div className="p-3 space-y-6">
          <div className={`flex items-center ${collapsed ? 'justify-center' : 'justify-between px-1'}`}>
            <div className="flex items-center gap-2.5 overflow-hidden">
              <MitsLogo size={32} />
              {!collapsed && (
                <span className="font-display text-sm font-semibold text-white whitespace-nowrap">
                  MITS Estates
                </span>
              )}
            </div>
          </div>

          <nav className="space-y-1" aria-label="Admin sections">
            {navItems.map(({ id, label, Icon, badge }) => {
              const active = tab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setTab(id)}
                  title={collapsed ? label : undefined}
                  className={`w-full flex items-center ${
                    collapsed ? 'justify-center px-2' : 'justify-between px-3'
                  } py-2.5 rounded-xl text-sm font-medium transition-colors ${
                    active
                      ? 'bg-cyan-500/15 text-white border border-cyan-400/30'
                      : 'text-slate-400 hover:text-white hover:bg-white/[0.05] border border-transparent'
                  }`}
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <Icon className="w-4 h-4 shrink-0 text-cyan-300" />
                    {!collapsed && <span className="truncate">{label}</span>}
                  </span>
                  {!collapsed && badge !== undefined && (
                    <span className="font-mono-tabular text-[11px] px-1.5 py-0.5 rounded bg-indigo-500/20 text-violet-300 border border-indigo-400/30">
                      {badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="p-3 border-t border-white/[0.08]">
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="w-full py-2 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] text-slate-300 flex items-center justify-center gap-2 text-xs"
          >
            {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
            {!collapsed && <span>Collapse</span>}
          </button>
        </div>
      </aside>

      {/* Mobile Horizontal Navigation */}
      <div className="md:hidden border-b border-white/[0.08] bg-[#070B14]/95 px-3 py-2.5 overflow-x-auto">
        <nav className="flex items-center gap-1.5 min-w-max" aria-label="Admin sections">
          {navItems.map(({ id, label, Icon, badge }) => {
            const active = tab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium whitespace-nowrap transition-colors ${
                  active
                    ? 'bg-cyan-500/15 text-white border border-cyan-400/35'
                    : 'text-slate-400 hover:text-white hover:bg-white/[0.05] border border-transparent'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0 text-cyan-300" />
                <span>{label}</span>
                {badge !== undefined && (
                  <span className="font-mono-tabular text-[10px] px-1.5 py-0.5 rounded bg-indigo-500/20 text-violet-300 border border-indigo-400/30">
                    {badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Main Content */}
      <div className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-bold text-white">
              Campus Maintenance Console
            </h1>
            <p className="text-xs text-slate-400 mt-0.5">
              Worker assignment, task completion verification, escalations &amp; floor heatmap
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            <Link
              to="/campus-3d?mode=admin"
              className="inline-flex items-center gap-2 px-3 py-2 rounded-xl border border-amber-400/35 bg-amber-500/12 hover:bg-amber-500/20 text-xs font-medium text-amber-300 transition-colors"
            >
              <Box className="w-3.5 h-3.5" />
              <span>3D Hotspot View</span>
            </Link>

            <button
              type="button"
              data-sound="toggle"
              onClick={toggleSound}
              className="inline-flex items-center gap-2 px-3 py-2 rounded-xl border border-white/10 bg-white/[0.04] hover:bg-white/[0.08] text-xs text-slate-200"
            >
              {soundEnabled ? (
                <Volume2 className="w-3.5 h-3.5 text-cyan-300" />
              ) : (
                <VolumeX className="w-3.5 h-3.5 text-slate-500" />
              )}
              <span>{soundEnabled ? 'Sounds On' : 'Muted'}</span>
            </button>
          </div>
        </div>

        {showOperationalSummary && (
          <>
        {/* Pending Verification Banner */}
        {pendingVerificationCount > 0 && (
          <div className="rounded-xl border border-indigo-400/35 bg-indigo-500/12 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 text-xs sm:text-sm text-violet-300">
              <CheckCheck className="w-4 h-4 text-violet-300 shrink-0" />
              <span>
                <strong>{pendingVerificationCount}</strong>{' '}
                {pendingVerificationCount === 1 ? 'task marked Completed' : 'tasks marked Completed'} by maintenance workers — awaiting Admin verification before official resolution.
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                setStatusFilter('completed');
                setTab('issues');
              }}
              className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-indigo-500/25 hover:bg-indigo-500/35 text-white border border-indigo-400/40 transition-colors"
            >
              Review Pending Verification
            </button>
          </div>
        )}

        {/* Primary KPI Cards with Sparklines */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {[
            { label: 'Total Complaints', value: stats?.total_reported ?? 0, tone: 'text-white' },
            { label: 'Pending Intake', value: stats?.pending_count ?? 0, tone: 'text-amber-300' },
            {
              label: 'Awaiting Verification',
              value: stats?.pending_verification_count ?? pendingVerificationCount,
              tone: 'text-violet-300',
            },
            {
              label: 'Avg. Resolution Time',
              value:
                stats?.avg_fix_hours !== null && stats?.avg_fix_hours !== undefined
                  ? `${stats.avg_fix_hours}h`
                  : '—',
              tone: 'text-emerald-300',
            },
          ].map((kpi) => (
            <div key={kpi.label} className="glass-card glass-card-hover rounded-2xl p-5 flex items-center justify-between gap-3">
              <div>
                <p className="text-xs text-slate-400">{kpi.label}</p>
                <p className={`font-mono-tabular text-2xl font-bold mt-1 ${kpi.tone}`}>
                  {loading ? '—' : kpi.value}
                </p>
              </div>
              <div className="w-20 h-10">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={stats?.daily_trend ?? []}>
                    <Area
                      type="monotone"
                      dataKey="reported"
                      stroke="#06B6D4"
                      fill="#06B6D4"
                      fillOpacity={0.18}
                      strokeWidth={1.5}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>
          ))}
        </div>

        {/* Workflow Stage Breakdown (Assigned, Work in Progress, Successfully Resolved, Overdue >48h) */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <button
            type="button"
            onClick={() => {
              setStatusFilter('assigned');
              setOverdueOnly(false);
              setTab('issues');
            }}
            className="glass-card glass-card-hover rounded-2xl px-4 py-3 text-left flex items-center justify-between"
          >
            <span className="text-xs text-slate-400">Assigned</span>
            <span className="font-mono-tabular text-lg font-bold text-violet-300">
              {loading ? '—' : stats?.assigned_count ?? 0}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setStatusFilter('in_progress');
              setOverdueOnly(false);
              setTab('issues');
            }}
            className="glass-card glass-card-hover rounded-2xl px-4 py-3 text-left flex items-center justify-between"
          >
            <span className="text-xs text-slate-400">Work in Progress</span>
            <span className="font-mono-tabular text-lg font-bold text-cyan-300">
              {loading ? '—' : stats?.in_progress_count ?? 0}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setStatusFilter('resolved');
              setOverdueOnly(false);
              setTab('issues');
            }}
            className="glass-card glass-card-hover rounded-2xl px-4 py-3 text-left flex items-center justify-between"
          >
            <span className="text-xs text-slate-400">Successfully Resolved</span>
            <span className="font-mono-tabular text-lg font-bold text-emerald-300">
              {loading ? '—' : stats?.resolved_total_count ?? 0}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setStatusFilter('all');
              setOverdueOnly(true);
              setTab('issues');
            }}
            className={`glass-card glass-card-hover rounded-2xl px-4 py-3 text-left flex items-center justify-between border ${
              (stats?.overdue_count ?? 0) > 0
                ? 'border-amber-400/35 bg-amber-500/[0.06]'
                : 'border-white/[0.08]'
            }`}
          >
            <span className="text-xs text-slate-300 inline-flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-amber-300" />
              <span>Overdue (&gt;48h)</span>
            </span>
            <span className="font-mono-tabular text-lg font-bold text-amber-300">
              {loading ? '—' : stats?.overdue_count ?? 0}
            </span>
          </button>
        </div>
          </>
        )}

        {/* OVERVIEW TAB */}
        {tab === 'overview' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 glass-card rounded-2xl p-5 space-y-4">
              <div className="flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-cyan-300" />
                <h2 className="font-display text-sm font-semibold text-white">
                  Issues by building
                </h2>
              </div>
              <div className="h-64">
                {stats && stats.by_building.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={stats.by_building}>
                      <XAxis dataKey="building" stroke="#94A3B8" fontSize={11} />
                      <YAxis stroke="#94A3B8" fontSize={11} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#0B101D',
                          borderColor: 'rgba(255,255,255,0.1)',
                          borderRadius: '12px',
                          fontSize: '12px',
                        }}
                      />
                      <Bar dataKey="open" name="Open" fill="#06B6D4" radius={[6, 6, 0, 0]} />
                      <Bar dataKey="resolved" name="Resolved" fill="#8B5CF6" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="h-full flex items-center justify-center text-xs text-slate-400">
                    No building analytics recorded yet.
                  </div>
                )}
              </div>
            </div>

            <div className="lg:col-span-5 glass-card rounded-2xl p-5 space-y-4">
              <h2 className="font-display text-sm font-semibold text-white">
                Distribution by category
              </h2>
              <div className="h-64">
                {stats && stats.by_category.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={stats.by_category}
                        dataKey="count"
                        nameKey="category"
                        innerRadius={52}
                        outerRadius={84}
                        paddingAngle={3}
                      >
                        {stats.by_category.map((_, idx) => (
                          <Cell key={idx} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#0B101D',
                          borderColor: 'rgba(255,255,255,0.1)',
                          borderRadius: '12px',
                          fontSize: '12px',
                        }}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="h-full flex items-center justify-center text-xs text-slate-400">
                    No category data recorded yet.
                  </div>
                )}
              </div>
            </div>

            <div className="lg:col-span-12 glass-card rounded-2xl p-5 space-y-4">
              <h2 className="font-display text-sm font-semibold text-white">
                14-day reported vs resolved trend
              </h2>
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={stats?.daily_trend ?? []}>
                    <XAxis dataKey="date" stroke="#94A3B8" fontSize={11} />
                    <YAxis stroke="#94A3B8" fontSize={11} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0B101D',
                        borderColor: 'rgba(255,255,255,0.1)',
                        borderRadius: '12px',
                        fontSize: '12px',
                      }}
                    />
                    <Area
                      type="monotone"
                      dataKey="reported"
                      name="Reported"
                      stroke="#06B6D4"
                      fill="#06B6D4"
                      fillOpacity={0.2}
                    />
                    <Area
                      type="monotone"
                      dataKey="resolved"
                      name="Resolved"
                      stroke="#10B981"
                      fill="#10B981"
                      fillOpacity={0.18}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        )}

        {/* ISSUES TABLE TAB */}
        {tab === 'issues' && (
          <div className="glass-card rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="relative flex-1 min-w-[200px]">
                <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search ticket ID, room, title, or worker name..."
                  className="w-full rounded-xl bg-[#0B101D] border border-white/12 pl-9 pr-3 py-2 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-cyan-400"
                />
              </div>

              <select
                aria-label="Filter by status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as IssueStatus | 'all' | 'pending')}
                className="rounded-xl bg-[#0B101D] border border-white/12 px-3 py-2 text-xs text-white"
              >
                <option value="all">All Statuses</option>
                <option value="pending">Pending (Reported + Ack)</option>
                {ALL_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s === 'completed'
                      ? 'awaiting verification'
                      : s === 'in_progress'
                        ? 'work in progress'
                        : s.replace('_', ' ')}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filter by category"
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value as IssueCategory | 'all')}
                className="rounded-xl bg-[#0B101D] border border-white/12 px-3 py-2 text-xs text-white"
              >
                <option value="all">All Categories</option>
                {ALL_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filter by priority"
                value={urgencyFilter}
                onChange={(e) => setUrgencyFilter(e.target.value as IssueUrgency | 'all')}
                className="rounded-xl bg-[#0B101D] border border-white/12 px-3 py-2 text-xs text-white"
              >
                <option value="all">All Priorities</option>
                <option value="urgent">Urgent</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </select>

              <select
                aria-label="Filter by building"
                value={buildingFilter}
                onChange={(e) => setBuildingFilter(e.target.value)}
                className="rounded-xl bg-[#0B101D] border border-white/12 px-3 py-2 text-xs text-white"
              >
                <option value="all">All Buildings</option>
                {BUILDINGS.map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={() => setOverdueOnly((o) => !o)}
                className={`px-3 py-2 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 transition-colors ${
                  overdueOnly
                    ? 'bg-amber-500/20 border-amber-400/45 text-amber-300'
                    : 'bg-white/[0.04] border-white/12 text-slate-300 hover:text-white'
                }`}
              >
                <Clock className="w-3.5 h-3.5" />
                <span>Overdue (&gt;48h)</span>
              </button>

              <button
                type="button"
                onClick={() => setSortAsc((s) => !s)}
                className="px-3 py-2 rounded-xl border border-white/12 bg-white/[0.04] text-xs text-slate-200"
              >
                Date: {sortAsc ? 'Oldest first' : 'Newest first'}
              </button>

              {(statusFilter !== 'all' ||
                categoryFilter !== 'all' ||
                urgencyFilter !== 'all' ||
                buildingFilter !== 'all' ||
                overdueOnly ||
                searchQuery.trim() !== '') && (
                <button
                  type="button"
                  onClick={() => {
                    setStatusFilter('all');
                    setCategoryFilter('all');
                    setUrgencyFilter('all');
                    setBuildingFilter('all');
                    setOverdueOnly(false);
                    setSearchQuery('');
                  }}
                  className="px-2.5 py-2 rounded-xl text-xs text-cyan-300 hover:underline"
                >
                  Clear filters
                </button>
              )}
            </div>

            {loading ? (
              <div className="space-y-2">
                {[1, 2, 3, 4].map((n) => (
                  <div key={n} className="h-12 rounded-xl bg-white/[0.04] animate-pulse" />
                ))}
              </div>
            ) : filteredIssues.length === 0 ? (
              <div className="py-10 text-center text-sm text-slate-400">
                No issues match your current filters.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-white/[0.08] text-[11px] text-slate-400">
                      <th className="py-3 pr-4 font-medium">Ticket</th>
                      <th className="py-3 pr-4 font-medium">Issue</th>
                      <th className="py-3 pr-4 font-medium">Room</th>
                      <th className="py-3 pr-4 font-medium">Urgency</th>
                      <th className="py-3 pr-4 font-medium">Status</th>
                      <th className="py-3 font-medium">Assigned Worker</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.05] text-sm">
                    {filteredIssues.map((issue) => (
                      <tr
                        key={issue.id}
                        onClick={() => setSelectedIssue(issue)}
                        className="hover:bg-white/[0.04] cursor-pointer transition-colors"
                      >
                        <td className="py-3 pr-4 font-mono-tabular text-xs font-semibold text-cyan-300 whitespace-nowrap">
                          {issue.ticket_id}
                        </td>
                        <td className="py-3 pr-4 text-slate-100 max-w-[260px] truncate">
                          {issue.title}
                        </td>
                        <td className="py-3 pr-4 font-mono-tabular text-xs text-slate-300 whitespace-nowrap">
                          {issue.room_id}
                        </td>
                        <td className="py-3 pr-4">
                          <UrgencyBadge urgency={issue.urgency} />
                        </td>
                        <td className="py-3 pr-4">
                          <StatusBadge status={issue.status} />
                        </td>
                        <td className="py-3 text-xs whitespace-nowrap">
                          {issue.technician ? (
                            <span className="text-slate-100 font-medium inline-flex items-center gap-1.5">
                              <UserCheck className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
                              <span>{issue.technician.name}</span>
                            </span>
                          ) : (
                            <span className="text-slate-500">Unassigned</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* STUDENT ESCALATIONS / COMPLAINT BOX TAB */}
        {tab === 'escalations' && (
          <div className="space-y-4">
            {complaints.length === 0 ? (
              <div className="glass-card rounded-2xl p-10 text-center space-y-2">
                <MessageSquareWarning className="w-8 h-8 text-cyan-300 mx-auto" />
                <p className="font-display text-base font-semibold text-white">
                  No student escalations reported yet
                </p>
                <p className="text-xs text-slate-400">
                  Reports submitted via the Student Complaint Box (false completions, unresolved complaints, partial fixes) appear here.
                </p>
              </div>
            ) : (
              complaints.map((complaint) => {
                const draft = complaintDrafts[complaint.id] ?? {
                  status: complaint.status,
                  response: complaint.admin_response ?? '',
                };
                return (
                  <div
                    key={complaint.id}
                    className="glass-card rounded-2xl p-5 space-y-4 border border-white/[0.08]"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="font-mono-tabular font-semibold text-cyan-300">
                            {complaint.complaint_code}
                          </span>
                          <span className="text-amber-300 font-medium">
                            · {COMPLAINT_TYPE_LABELS[complaint.complaint_type]}
                          </span>
                          {complaint.ticket_id && (
                            <span className="font-mono-tabular text-slate-300">
                              · Ticket {complaint.ticket_id}
                            </span>
                          )}
                          {complaint.room_id && (
                            <span className="font-mono-tabular text-slate-400">
                              · {complaint.room?.name ?? complaint.room_id}
                            </span>
                          )}
                        </div>
                        <h3 className="font-display text-base font-semibold text-white">
                          {complaint.subject}
                        </h3>
                        <p className="text-xs text-slate-400">
                          Submitted by {complaint.reporter?.full_name ?? 'Student'} (
                          {complaint.reporter?.enrollment_no ?? complaint.reporter?.email ?? 'MITS'}) ·{' '}
                          {new Date(complaint.created_at).toLocaleString()}
                        </p>
                      </div>

                      <span
                        className={`text-xs font-medium px-2.5 py-1 rounded-lg border capitalize ${
                          complaint.status === 'resolved'
                            ? 'text-emerald-300 bg-emerald-500/12 border-emerald-400/30'
                            : complaint.status === 'under_review'
                              ? 'text-cyan-300 bg-cyan-500/12 border-cyan-400/30'
                              : 'text-amber-300 bg-amber-500/15 border-amber-400/35'
                        }`}
                      >
                        {complaint.status.replace('_', ' ')}
                      </span>
                    </div>

                    <p className="text-sm text-slate-300 bg-white/[0.03] border border-white/[0.06] rounded-xl p-3.5">
                      {complaint.message}
                    </p>

                    <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
                      <div className="md:col-span-3">
                        <label className="block text-[11px] font-medium text-slate-400 mb-1">
                          Escalation Status
                        </label>
                        <select
                          value={draft.status}
                          onChange={(e) =>
                            setComplaintDrafts((prev) => ({
                              ...prev,
                              [complaint.id]: {
                                ...draft,
                                status: e.target.value as ComplaintStatus,
                              },
                            }))
                          }
                          className="w-full rounded-xl bg-[#0B101D] border border-white/12 px-3 py-2 text-xs text-white"
                        >
                          <option value="open">Open</option>
                          <option value="under_review">Under Review</option>
                          <option value="resolved">Resolved</option>
                        </select>
                      </div>

                      <div className="md:col-span-5">
                        <label className="block text-[11px] font-medium text-slate-400 mb-1">
                          Admin Response
                        </label>
                        <input
                          type="text"
                          value={draft.response}
                          onChange={(e) =>
                            setComplaintDrafts((prev) => ({
                              ...prev,
                              [complaint.id]: { ...draft, response: e.target.value },
                            }))
                          }
                          placeholder="Add response for the student..."
                          className="w-full rounded-xl bg-[#0B101D] border border-white/12 px-3 py-2 text-xs text-white placeholder:text-slate-500"
                        />
                      </div>

                      <div className="md:col-span-4 flex flex-wrap items-center justify-end gap-2">
                        {complaint.ticket_id && (
                          <button
                            type="button"
                            disabled={savingComplaintId === complaint.id}
                            onClick={() => void handleSaveComplaint(complaint, true)}
                            className="px-3 py-2 rounded-xl text-xs font-medium border border-amber-400/35 bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 inline-flex items-center gap-1.5"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>Reopen {complaint.ticket_id}</span>
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={savingComplaintId === complaint.id}
                          onClick={() => void handleSaveComplaint(complaint, false)}
                          className="px-3.5 py-2 rounded-xl text-xs font-semibold btn-gradient text-white"
                        >
                          Save Update
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}

        {/* HEATMAP & ROOM AUDIT TAB */}
        {tab === 'heatmap' && (
          <div className="space-y-6">
            <div className="glass-card rounded-2xl p-5">
              <FloorPlanSVG
                rooms={rooms}
                roomCounts={stats?.room_counts ?? []}
                heatmapMode
                showNeedsReview
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="glass-card rounded-2xl p-5 space-y-3">
                <h2 className="font-display text-sm font-semibold text-white">
                  Top 5 problem rooms
                </h2>
                {stats && stats.top_problem_rooms.length > 0 ? (
                  <div className="space-y-2">
                    {stats.top_problem_rooms.map((r) => (
                      <div
                        key={r.room_id}
                        className="p-3 rounded-xl bg-white/[0.03] border border-white/[0.07] flex items-center justify-between text-xs"
                      >
                        <div>
                          <p className="font-semibold text-white">{r.name}</p>
                          <p className="font-mono-tabular text-slate-400">
                            {r.room_id} · {r.building}
                          </p>
                        </div>
                        <span className="font-mono-tabular text-amber-300 font-semibold">
                          {r.open_count} open
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-slate-400">No open hotspot rooms yet.</p>
                )}
              </div>

              <div className="glass-card rounded-2xl p-5 space-y-3">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-300" />
                  <h2 className="font-display text-sm font-semibold text-white">
                    Rooms flagged for physical verification ({needsReviewRooms.length})
                  </h2>
                </div>
                <div className="space-y-2">
                  {needsReviewRooms.map((r) => (
                    <div
                      key={r.id}
                      className="p-3 rounded-xl bg-amber-500/10 border border-amber-400/25 flex items-center justify-between text-xs"
                    >
                      <div>
                        <p className="font-semibold text-amber-300">{r.name}</p>
                        <p className="font-mono-tabular text-amber-300/80">
                          {r.id} · {r.width}×{r.depth}m · {r.wing}
                        </p>
                      </div>
                      <span className="text-amber-300 font-medium">Needs review</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* WORKERS TAB */}
        {tab === 'technicians' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {technicians.length === 0 ? (
              <div className="glass-card rounded-2xl p-6 text-sm text-slate-400 sm:col-span-2 lg:col-span-3">
                No active maintenance workers found.
              </div>
            ) : (
              technicians.map((tech) => {
                const activeCount = workerWorkloadMap.get(tech.id) ?? 0;
                return (
                  <div key={tech.id} className="glass-card rounded-2xl p-5 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <p className="font-display text-base font-semibold text-white">{tech.name}</p>
                      <span
                        className={`text-[11px] font-medium ${
                          tech.user_id ? 'text-emerald-300' : 'text-slate-400'
                        }`}
                      >
                        {tech.user_id ? 'Portal Active' : 'Unclaimed ID'}
                      </span>
                    </div>
                    <p className="text-xs text-cyan-300 capitalize">
                      Specialty: {tech.specialty.replace('_', ' ')}
                    </p>
                    <p className="font-mono-tabular text-xs text-slate-400">{tech.phone}</p>
                    <p className="font-mono-tabular text-xs text-slate-300 pt-1 border-t border-white/[0.06]">
                      Active assigned tickets: <strong className="text-white">{activeCount}</strong>
                    </p>
                  </div>
                );
              })
            )}
          </div>
        )}

        {/* GOVERNANCE TABS */}
        {tab === 'registrations' && (
          <RegistrationsPanel onCountChange={(pending) => setPendingRegistrations(pending)} />
        )}
        {tab === 'users' && <UsersRolesPanel />}
        {tab === 'announcements' && <AnnouncementsPanel />}
        {tab === 'audit' && <AuditLogsPanel />}
        {tab === 'locations' && <AdminLocationsPanel />}
        {tab === 'settings' && <SettingsPanel />}
      </div>

      {/* Slide-over Issue Detail Drawer */}
      <AnimatePresence>
      {selectedIssue && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-xs"
        >
          <motion.div
            data-lenis-prevent
            initial={{ x: 40, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: 40, opacity: 0 }}
            transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
            className="w-full max-w-md bg-[#0B101D] border-l border-white/10 h-full overflow-y-auto p-6 space-y-5 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="font-mono-tabular text-xs font-semibold text-cyan-300">
                  {selectedIssue.ticket_id}
                </p>
                <h2 className="font-display text-lg font-semibold text-white mt-1">
                  {selectedIssue.title}
                </h2>
              </div>
              <button
                type="button"
                aria-label="Close drawer"
                onClick={() => setSelectedIssue(null)}
                className="p-1.5 rounded-lg bg-white/[0.06] text-slate-300 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <StatusBadge status={selectedIssue.status} />
              <UrgencyBadge urgency={selectedIssue.urgency} />
            </div>

            <div className="grid grid-cols-1 gap-3">
              <div className="p-3.5 rounded-xl bg-white/[0.03] border border-white/[0.08] space-y-1 text-xs">
                <p className="text-slate-400">Location</p>
                <p className="text-sm font-medium text-white">
                  {selectedIssue.room?.name ?? selectedIssue.room_id} ({selectedIssue.room_id})
                </p>
                <p className="text-slate-400">{selectedIssue.category}</p>
              </div>

              {/* Visible Assigned Worker Summary */}
              <div className="p-3.5 rounded-xl bg-white/[0.03] border border-white/[0.08] space-y-1 text-xs">
                <p className="text-slate-400">Assigned Worker</p>
                {selectedIssue.technician ? (
                  <>
                    <p className="text-sm font-semibold text-cyan-300 flex items-center gap-1.5">
                      <UserCheck className="w-4 h-4 text-cyan-300 shrink-0" />
                      <span>{selectedIssue.technician.name}</span>
                    </p>
                    <p className="text-slate-400 capitalize">
                      {selectedIssue.technician.specialty.replace('_', ' ')} ·{' '}
                      <span className="font-mono-tabular">{selectedIssue.technician.phone}</span>
                    </p>
                    {selectedIssue.assigned_at && (
                      <p className="text-[11px] font-mono-tabular text-slate-500">
                        Assigned: {new Date(selectedIssue.assigned_at).toLocaleString()}
                      </p>
                    )}
                  </>
                ) : (
                  <p className="text-sm text-amber-300 font-medium">Not yet assigned</p>
                )}
              </div>
            </div>

            <p className="text-sm text-slate-300 leading-relaxed">{selectedIssue.description}</p>

            {/* Student-uploaded photos */}
            {selectedIssue.photo_urls && selectedIssue.photo_urls.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-xs font-medium text-slate-400">
                  Student Evidence ({selectedIssue.photo_urls.length})
                </p>
                <div className="grid grid-cols-3 gap-2">
                  {selectedIssue.photo_urls.map((url, idx) => (
                    <a
                      key={url}
                      href={url}
                      target="_blank"
                      rel="noreferrer"
                      className="block rounded-xl overflow-hidden border border-white/10 aspect-square bg-black/40"
                    >
                      <img
                        src={url}
                        alt={`Student evidence ${idx + 1}`}
                        className="w-full h-full object-cover"
                      />
                    </a>
                  ))}
                </div>
              </div>
            )}

            {/* Worker completion photos */}
            {selectedIssue.completion_photo_urls &&
              selectedIssue.completion_photo_urls.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-xs font-medium text-emerald-300">
                    Worker Completion Proof ({selectedIssue.completion_photo_urls.length})
                  </p>
                  <div className="grid grid-cols-3 gap-2">
                    {selectedIssue.completion_photo_urls.map((url, idx) => (
                      <a
                        key={url}
                        href={url}
                        target="_blank"
                        rel="noreferrer"
                        className="block rounded-xl overflow-hidden border border-emerald-400/30 aspect-square bg-black/40"
                      >
                        <img
                          src={url}
                          alt={`Completion evidence ${idx + 1}`}
                          className="w-full h-full object-cover"
                        />
                      </a>
                    ))}
                  </div>
                </div>
              )}

            {/* Admin Verification Panel when Worker marked Completed */}
            {selectedIssue.status === 'completed' && (
              <div className="rounded-xl border border-indigo-400/40 bg-indigo-500/12 p-4 space-y-3">
                <div className="flex items-start gap-2">
                  <ShieldCheck className="w-4 h-4 text-violet-300 shrink-0 mt-0.5" />
                  <div>
                    <p className="text-xs font-semibold text-violet-300">
                      Admin Verification Required
                    </p>
                    <p className="text-[11px] text-violet-300/80 mt-0.5">
                      {selectedIssue.technician?.name ?? 'The assigned worker'} marked this task Completed. Verify the repair before closing it as Resolved.
                    </p>
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={savingDrawer}
                    onClick={() => void handleVerifyTask(selectedIssue, true)}
                    className="py-2 px-3 rounded-xl text-xs font-semibold bg-green-500/20 hover:bg-green-500/30 border border-green-400/40 text-green-100 inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Verify &amp; Resolve</span>
                  </button>
                  <button
                    type="button"
                    disabled={savingDrawer}
                    onClick={() => void handleVerifyTask(selectedIssue, false)}
                    className="py-2 px-3 rounded-xl text-xs font-semibold bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/40 text-amber-100 inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Return to Worker</span>
                  </button>
                </div>
              </div>
            )}

            {selectedIssue.status === 'resolved' && (
              <div className="rounded-xl border border-green-400/35 bg-green-500/12 p-3.5 space-y-1 text-xs text-green-200">
                <p className="font-semibold text-green-100 flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-green-300 shrink-0" />
                  <span>Verified &amp; Resolved</span>
                </p>
                <p className="text-green-200/85">
                  Verified by {selectedIssue.verified_by_name ?? 'Admin'} ·{' '}
                  {new Date(
                    selectedIssue.verified_at ?? selectedIssue.resolved_at ?? selectedIssue.updated_at,
                  ).toLocaleString()}
                </p>
                {selectedIssue.verification_note && (
                  <p className="text-green-100/80">{selectedIssue.verification_note}</p>
                )}
              </div>
            )}

            {/* Assign Worker */}
            <div className="space-y-2">
              <label htmlFor="assign-tech" className="block text-xs font-medium text-slate-300">
                Assign Worker
              </label>
              <select
                id="assign-tech"
                disabled={savingDrawer}
                value={selectedIssue.assigned_to ?? ''}
                onChange={(e) => void handleAssignTech(selectedIssue, e.target.value)}
                className="w-full rounded-xl bg-[#0B101D] border border-white/12 px-3 py-2.5 text-sm text-white"
              >
                <option value="">Unassigned</option>
                {technicians.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} ({t.specialty.replace('_', ' ')})
                  </option>
                ))}
              </select>
            </div>

            {/* Optional Faculty Coordinator */}
            <div className="space-y-2">
              <label htmlFor="assign-faculty" className="block text-xs font-medium text-slate-300">
                Assign Faculty Coordinator (Optional)
              </label>
              <select
                id="assign-faculty"
                disabled={savingDrawer}
                value={selectedIssue.assigned_faculty_id ?? ''}
                onChange={(e) => void handleAssignFaculty(selectedIssue, e.target.value)}
                className="w-full rounded-xl bg-[#0B101D] border border-white/12 px-3 py-2.5 text-sm text-white"
              >
                <option value="">None</option>
                {facultyDirectory.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.full_name}
                    {f.department_name ? ` (${f.department_name})` : ''}
                  </option>
                ))}
              </select>
            </div>

            {/* Update Status + Timeline Note */}
            <div className="space-y-3">
              <label htmlFor="status-note" className="block text-xs font-medium text-slate-300">
                Optional timeline / verification note
              </label>
              <input
                id="status-note"
                type="text"
                value={statusNote}
                onChange={(e) => setStatusNote(e.target.value)}
                placeholder="e.g. Inspected and verified in Room 105"
                className="w-full rounded-xl bg-[#0B101D] border border-white/12 px-3 py-2 text-sm text-white placeholder:text-slate-500"
              />

              <p className="text-xs font-medium text-slate-300 pt-1">Update status manually</p>
              <div className="grid grid-cols-2 gap-2">
                {ALL_STATUSES.map((st) => (
                  <button
                    key={st}
                    type="button"
                    disabled={savingDrawer || selectedIssue.status === st}
                    onClick={() => void handleStatusChange(selectedIssue, st)}
                    className={`py-2 px-3 rounded-xl text-xs font-medium capitalize border transition-colors ${
                      selectedIssue.status === st
                        ? 'bg-cyan-500/20 border-cyan-400 text-white'
                        : 'bg-white/[0.03] border-white/10 hover:bg-white/[0.08] text-slate-300'
                    }`}
                  >
                    {st.replace('_', ' ')}
                  </button>
                ))}
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
      </AnimatePresence>
    </div>
  );
}
