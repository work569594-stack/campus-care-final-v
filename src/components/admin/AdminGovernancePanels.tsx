import { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  FileText,
  Megaphone,
  Pin,
  Plus,
  Settings,
  Trash2,
  UserCheck,
  Users,
  XCircle,
} from 'lucide-react';
import { EmptyState, ErrorState, LoadingState } from '@/src/components/ui/DataStates';
import { useAuth } from '@/src/context/AuthContext';
import { useToast } from '@/src/context/ToastContext';
import {
  createAdminAnnouncement,
  deleteAdminAnnouncement,
  getAdminAuditLogs,
  getAdminRegistrations,
  getAdminSettings,
  getAdminUsers,
  getAnnouncements,
  getDepartments,
  reviewAdminRegistration,
  updateAdminAnnouncement,
  updateAdminSettings,
  updateAdminUser,
} from '@/src/lib/data';
import type {
  AccountStatus,
  AdminUserRecord,
  Announcement,
  AnnouncementAudience,
  AnnouncementCategory,
  AppRole,
  AuditLogEntry,
  Department,
  PlatformSettings,
  RegistrationRequest,
  RegistrationStatus,
} from '@/src/types/campus';

const ALL_ROLES: AppRole[] = ['student', 'faculty', 'worker', 'admin'];

export function RegistrationsPanel({ onCountChange }: { onCountChange?: (pending: number) => void }) {
  const { pushToast } = useToast();
  const [filter, setFilter] = useState<RegistrationStatus | 'all'>('PENDING_APPROVAL');
  const [requests, setRequests] = useState<RegistrationRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [grantRoles, setGrantRoles] = useState<Record<string, 'student' | 'faculty'>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    setLoading(true);
    try {
      const list = await getAdminRegistrations(filter);
      setRequests(list);
      if (filter === 'PENDING_APPROVAL' || filter === 'all') {
        const pending = list.filter((r) => r.status === 'PENDING_APPROVAL').length;
        onCountChange?.(pending);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load registration requests.');
    } finally {
      setLoading(false);
    }
  }, [filter, onCountChange]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleReview = async (req: RegistrationRequest, decision: 'APPROVED' | 'REJECTED') => {
    setBusyId(req.id);
    try {
      await reviewAdminRegistration(req.id, {
        decision,
        admin_note: notes[req.id]?.trim() || undefined,
        grant_role: grantRoles[req.id] ?? 'student',
      });
      pushToast({
        title: `${req.full_name} ${decision === 'APPROVED' ? 'approved' : 'rejected'}`,
        variant: decision === 'APPROVED' ? 'success' : 'info',
      });
      await load();
    } catch (err) {
      pushToast({
        title: 'Review failed',
        description: err instanceof Error ? err.message : undefined,
        variant: 'error',
      });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <UserCheck className="w-4 h-4 text-cyan-300" />
          <h2 className="font-display text-base font-semibold text-white">
            Registration Approvals
          </h2>
        </div>
        <select
          value={filter}
          onChange={(e) => setFilter(e.target.value as RegistrationStatus | 'all')}
          className="rounded-xl bg-[#0B101D] border border-white/12 px-3 py-2 text-xs text-white"
        >
          <option value="PENDING_APPROVAL">Pending Approval</option>
          <option value="APPROVED">Approved</option>
          <option value="REJECTED">Rejected</option>
          <option value="all">All Requests</option>
        </select>
      </div>

      {loading ? (
        <LoadingState label="Loading registration queue..." />
      ) : error ? (
        <ErrorState message={error} onRetry={() => void load()} />
      ) : requests.length === 0 ? (
        <EmptyState
          title="No requests in this queue"
          description="Submitted student verification requests awaiting review will appear here."
        />
      ) : (
        <div className="space-y-3">
          {requests.map((r) => (
            <div
              key={r.id}
              className="rounded-xl border border-white/[0.08] bg-[#0B101D]/70 p-5 space-y-3"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-mono-tabular font-semibold text-cyan-300">
                      {r.institute_id}
                    </span>
                    <span className="text-slate-400">· {r.department_name ?? r.department_id}</span>
                  </div>
                  <h3 className="font-display text-base font-semibold text-white mt-0.5">
                    {r.full_name}
                  </h3>
                  <p className="text-xs text-slate-400">
                    {r.email} · Submitted {new Date(r.created_at).toLocaleString()}
                  </p>
                </div>
                <span
                  className={`text-xs font-medium px-2.5 py-1 rounded-lg border ${
                    r.status === 'APPROVED'
                      ? 'text-emerald-300 border-emerald-400/30 bg-emerald-500/10'
                      : r.status === 'REJECTED'
                        ? 'text-rose-300 border-rose-400/30 bg-rose-500/10'
                        : 'text-amber-300 border-amber-400/30 bg-amber-500/10'
                  }`}
                >
                  {r.status.replace('_', ' ')}
                </span>
              </div>

              {r.status === 'PENDING_APPROVAL' ? (
                <div className="grid grid-cols-1 md:grid-cols-12 gap-3 pt-2 border-t border-white/[0.06] items-end">
                  <div className="md:col-span-2">
                    <label className="block text-[11px] text-slate-400 mb-1">Grant Role</label>
                    <select
                      value={grantRoles[r.id] ?? 'student'}
                      onChange={(e) =>
                        setGrantRoles((prev) => ({
                          ...prev,
                          [r.id]: e.target.value as 'student' | 'faculty',
                        }))
                      }
                      className="w-full rounded-xl bg-[#070B14] border border-white/12 px-2.5 py-2 text-xs text-white"
                    >
                      <option value="student">Student</option>
                      <option value="faculty">Faculty</option>
                    </select>
                  </div>
                  <div className="md:col-span-6">
                    <label className="block text-[11px] text-slate-400 mb-1">
                      Review Note (shown to applicant)
                    </label>
                    <input
                      type="text"
                      value={notes[r.id] ?? ''}
                      onChange={(e) => setNotes((prev) => ({ ...prev, [r.id]: e.target.value }))}
                      placeholder="Optional verification note or rejection reason..."
                      className="w-full rounded-xl bg-[#070B14] border border-white/12 px-3 py-2 text-xs text-white placeholder:text-slate-500"
                    />
                  </div>
                  <div className="md:col-span-4 flex items-center justify-end gap-2">
                    <button
                      type="button"
                      disabled={busyId === r.id}
                      onClick={() => void handleReview(r, 'REJECTED')}
                      className="px-3 py-2 rounded-xl text-xs font-medium border border-rose-400/35 bg-rose-500/10 hover:bg-rose-500/20 text-rose-200 inline-flex items-center gap-1.5"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      <span>Reject</span>
                    </button>
                    <button
                      type="button"
                      disabled={busyId === r.id}
                      onClick={() => void handleReview(r, 'APPROVED')}
                      className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 text-emerald-100 inline-flex items-center gap-1.5"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Approve</span>
                    </button>
                  </div>
                </div>
              ) : (
                r.admin_note && (
                  <p className="text-xs text-slate-400 pt-2 border-t border-white/[0.06]">
                    Note: {r.admin_note}
                    {r.reviewed_by_name ? ` — ${r.reviewed_by_name}` : ''}
                  </p>
                )
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function UsersRolesPanel() {
  const { user: currentUser } = useAuth();
  const { pushToast } = useToast();
  const [users, setUsers] = useState<AdminUserRecord[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    setLoading(true);
    try {
      const [userList, deptList] = await Promise.all([getAdminUsers(), getDepartments()]);
      setUsers(userList);
      setDepartments(deptList);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load users.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const toggleRole = async (u: AdminUserRecord, role: AppRole) => {
    const has = u.roles.includes(role);
    const next = has ? u.roles.filter((r) => r !== role) : [...u.roles, role];
    if (next.length === 0) {
      pushToast({ title: 'Every account must retain at least one role', variant: 'error' });
      return;
    }
    setSavingId(u.id);
    try {
      const updated = await updateAdminUser(u.id, { roles: next });
      setUsers((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
      pushToast({ title: `Updated roles for ${u.full_name ?? u.email}`, variant: 'success' });
    } catch (err) {
      pushToast({
        title: 'Role update failed',
        description: err instanceof Error ? err.message : undefined,
        variant: 'error',
      });
    } finally {
      setSavingId(null);
    }
  };

  const changeStatus = async (u: AdminUserRecord, account_status: AccountStatus) => {
    setSavingId(u.id);
    try {
      const updated = await updateAdminUser(u.id, { account_status });
      setUsers((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
      pushToast({ title: `Account status set to ${account_status}`, variant: 'success' });
    } catch (err) {
      pushToast({
        title: 'Status update failed',
        description: err instanceof Error ? err.message : undefined,
        variant: 'error',
      });
    } finally {
      setSavingId(null);
    }
  };

  if (loading) return <LoadingState label="Loading institutional accounts..." />;
  if (error) return <ErrorState message={error} onRetry={() => void load()} />;

  return (
    <div className="rounded-xl border border-white/[0.08] bg-[#0B101D]/70 p-5 space-y-4">
      <div className="flex items-center gap-2">
        <Users className="w-4 h-4 text-cyan-300" />
        <h2 className="font-display text-base font-semibold text-white">
          Users &amp; Role Assignments ({users.length})
        </h2>
      </div>

      {users.length === 0 ? (
        <EmptyState title="No users found" description="Registered accounts will appear here." />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-white/[0.08] text-[11px] uppercase tracking-wider text-slate-400">
                <th className="py-3 pr-4 font-medium">User</th>
                <th className="py-3 pr-4 font-medium">Institute ID / Dept</th>
                <th className="py-3 pr-4 font-medium">Providers</th>
                <th className="py-3 pr-4 font-medium">Roles</th>
                <th className="py-3 font-medium">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.05] text-xs">
              {users.map((u) => {
                const deptName = departments.find((d) => d.id === u.department_id)?.code;
                const isSelf = u.id === currentUser?.id;
                return (
                  <tr key={u.id} className="align-middle">
                    <td className="py-3 pr-4">
                      <p className="text-sm font-medium text-white">
                        {u.full_name ?? 'Unnamed'} {isSelf ? '(You)' : ''}
                      </p>
                      <p className="text-slate-400">{u.email}</p>
                    </td>
                    <td className="py-3 pr-4 font-mono-tabular text-slate-300">
                      <p>{u.institute_id ?? u.enrollment_no ?? '—'}</p>
                      {deptName && <p className="text-slate-500">{deptName}</p>}
                    </td>
                    <td className="py-3 pr-4 text-slate-400 capitalize">
                      {u.linked_providers.length > 0 ? u.linked_providers.join(', ') : 'local'}
                    </td>
                    <td className="py-3 pr-4">
                      <div className="flex flex-wrap gap-1.5">
                        {ALL_ROLES.map((role) => {
                          const active = u.roles.includes(role);
                          return (
                            <button
                              key={role}
                              type="button"
                              disabled={savingId === u.id}
                              onClick={() => void toggleRole(u, role)}
                              className={`px-2 py-1 rounded-lg border capitalize transition-colors ${
                                active
                                  ? 'border-cyan-400/40 bg-cyan-500/15 text-cyan-300'
                                  : 'border-white/10 bg-white/[0.02] text-slate-500 hover:text-slate-300'
                              }`}
                            >
                              {role}
                            </button>
                          );
                        })}
                      </div>
                    </td>
                    <td className="py-3">
                      <select
                        value={u.account_status}
                        disabled={savingId === u.id || isSelf}
                        onChange={(e) => void changeStatus(u, e.target.value as AccountStatus)}
                        className="rounded-lg bg-[#070B14] border border-white/12 px-2.5 py-1.5 text-xs text-white disabled:opacity-50"
                      >
                        <option value="active">Active</option>
                        <option value="pending_approval">Pending</option>
                        <option value="rejected">Rejected</option>
                        <option value="suspended">Suspended</option>
                      </select>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export function AnnouncementsPanel() {
  const { pushToast } = useToast();
  const [items, setItems] = useState<Announcement[]>([]);
  const [loading, setLoading] = useState(true);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [category, setCategory] = useState<AnnouncementCategory>('general');
  const [audience, setAudience] = useState<AnnouncementAudience>('all');
  const [pinned, setPinned] = useState(false);
  const [creating, setCreating] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setItems(await getAnnouncements());
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !body.trim()) return;
    setCreating(true);
    try {
      const created = await createAdminAnnouncement({
        title: title.trim(),
        body: body.trim(),
        category,
        audience,
        pinned,
      });
      setItems((prev) => [created, ...prev]);
      setTitle('');
      setBody('');
      setPinned(false);
      pushToast({ title: 'Announcement published', variant: 'success' });
    } catch (err) {
      pushToast({
        title: 'Publish failed',
        description: err instanceof Error ? err.message : undefined,
        variant: 'error',
      });
    } finally {
      setCreating(false);
    }
  };

  const handleTogglePin = async (ann: Announcement) => {
    try {
      const updated = await updateAdminAnnouncement(ann.id, { pinned: !ann.pinned });
      setItems((prev) => prev.map((i) => (i.id === updated.id ? updated : i)));
    } catch (err) {
      pushToast({
        title: 'Update failed',
        description: err instanceof Error ? err.message : undefined,
        variant: 'error',
      });
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteAdminAnnouncement(id);
      setItems((prev) => prev.filter((i) => i.id !== id));
      pushToast({ title: 'Announcement removed', variant: 'info' });
    } catch (err) {
      pushToast({
        title: 'Delete failed',
        description: err instanceof Error ? err.message : undefined,
        variant: 'error',
      });
    }
  };

  return (
    <div className="space-y-6">
      <form
        onSubmit={(e) => void handleCreate(e)}
        className="rounded-xl border border-white/[0.08] bg-[#0B101D]/70 p-5 space-y-4"
      >
        <div className="flex items-center gap-2">
          <Plus className="w-4 h-4 text-cyan-300" />
          <h2 className="font-display text-sm font-semibold text-white">Publish Announcement</h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            required
            placeholder="Announcement headline..."
            className="md:col-span-6 rounded-xl bg-[#070B14] border border-white/12 px-3 py-2 text-sm text-white"
          />
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value as AnnouncementCategory)}
            className="md:col-span-3 rounded-xl bg-[#070B14] border border-white/12 px-3 py-2 text-xs text-white"
          >
            <option value="general">General</option>
            <option value="maintenance">Maintenance</option>
            <option value="academic">Academic</option>
            <option value="safety">Safety</option>
            <option value="event">Event</option>
          </select>
          <select
            value={audience}
            onChange={(e) => setAudience(e.target.value as AnnouncementAudience)}
            className="md:col-span-3 rounded-xl bg-[#070B14] border border-white/12 px-3 py-2 text-xs text-white"
          >
            <option value="all">All Users</option>
            <option value="students">Students Only</option>
            <option value="faculty">Faculty Only</option>
            <option value="staff">Staff Only</option>
          </select>
        </div>

        <textarea
          value={body}
          onChange={(e) => setBody(e.target.value)}
          required
          rows={3}
          placeholder="Write institutional details..."
          className="w-full rounded-xl bg-[#070B14] border border-white/12 px-3 py-2 text-sm text-white"
        />

        <div className="flex flex-wrap items-center justify-between gap-3">
          <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={pinned}
              onChange={(e) => setPinned(e.target.checked)}
              className="rounded border-white/20"
            />
            <span>Pin to top of dashboards</span>
          </label>
          <button
            type="submit"
            disabled={creating}
            className="px-4 py-2 rounded-xl text-xs font-semibold btn-gradient text-white"
          >
            {creating ? 'Publishing...' : 'Publish'}
          </button>
        </div>
      </form>

      {loading ? (
        <LoadingState label="Loading announcements..." />
      ) : items.length === 0 ? (
        <EmptyState title="No announcements" description="Published campus notices appear here." />
      ) : (
        <div className="space-y-3">
          {items.map((ann) => (
            <div
              key={ann.id}
              className="rounded-xl border border-white/[0.08] bg-[#0B101D]/70 p-4 flex items-start justify-between gap-4"
            >
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <Megaphone className="w-3.5 h-3.5 text-cyan-300" />
                  <span className="uppercase text-cyan-300 font-medium">{ann.category}</span>
                  <span className="text-slate-500">· Audience: {ann.audience}</span>
                  {ann.pinned && <span className="text-amber-300">· Pinned</span>}
                </div>
                <h3 className="text-sm font-semibold text-white">{ann.title}</h3>
                <p className="text-xs text-slate-400">{ann.body}</p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => void handleTogglePin(ann)}
                  title={ann.pinned ? 'Unpin' : 'Pin'}
                  className="p-2 rounded-lg border border-white/10 hover:bg-white/[0.06] text-slate-300"
                >
                  <Pin className={`w-3.5 h-3.5 ${ann.pinned ? 'text-amber-300' : ''}`} />
                </button>
                <button
                  type="button"
                  onClick={() => void handleDelete(ann.id)}
                  title="Delete"
                  className="p-2 rounded-lg border border-white/10 hover:bg-rose-500/15 text-slate-400 hover:text-rose-300"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function AuditLogsPanel() {
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    setLoading(true);
    try {
      setLogs(await getAdminAuditLogs(150));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load audit logs.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading) return <LoadingState label="Loading activity logs..." />;
  if (error) return <ErrorState message={error} onRetry={() => void load()} />;

  return (
    <div className="rounded-xl border border-white/[0.08] bg-[#0B101D]/70 p-5 space-y-4">
      <div className="flex items-center gap-2">
        <FileText className="w-4 h-4 text-cyan-300" />
        <h2 className="font-display text-base font-semibold text-white">
          Immutable Audit Logs ({logs.length})
        </h2>
      </div>
      {logs.length === 0 ? (
        <EmptyState
          title="No audit events recorded"
          description="Approvals, role changes, verification decisions, and setting updates are logged here."
        />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-white/[0.08] text-[11px] uppercase tracking-wider text-slate-400">
                <th className="py-2.5 pr-4 font-medium">Timestamp</th>
                <th className="py-2.5 pr-4 font-medium">Actor</th>
                <th className="py-2.5 pr-4 font-medium">Action</th>
                <th className="py-2.5 pr-4 font-medium">Entity</th>
                <th className="py-2.5 font-medium">Summary</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.05]">
              {logs.map((log) => (
                <tr key={log.id}>
                  <td className="py-2.5 pr-4 font-mono-tabular text-slate-400 whitespace-nowrap">
                    {new Date(log.created_at).toLocaleString()}
                  </td>
                  <td className="py-2.5 pr-4 text-slate-200 whitespace-nowrap">
                    {log.actor_email ?? 'system'}
                  </td>
                  <td className="py-2.5 pr-4 font-mono-tabular text-cyan-300 whitespace-nowrap">
                    {log.action}
                  </td>
                  <td className="py-2.5 pr-4 text-slate-400 whitespace-nowrap">
                    {log.target_type ?? '—'}
                    {log.target_id ? `:${log.target_id.slice(0, 8)}` : ''}
                  </td>
                  <td className="py-2.5 text-slate-300 max-w-[360px] truncate">
                    {log.details_json ?? '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export function SettingsPanel() {
  const { pushToast } = useToast();
  const [settings, setSettings] = useState<PlatformSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    getAdminSettings()
      .then(setSettings)
      .finally(() => setLoading(false));
  }, []);

  if (loading || !settings) return <LoadingState label="Loading platform settings..." />;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const updated = await updateAdminSettings(settings);
      setSettings(updated);
      pushToast({ title: 'Platform settings saved', variant: 'success' });
    } catch (err) {
      pushToast({
        title: 'Save failed',
        description: err instanceof Error ? err.message : undefined,
        variant: 'error',
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      onSubmit={(e) => void handleSave(e)}
      className="rounded-xl border border-white/[0.08] bg-[#0B101D]/70 p-6 space-y-5 max-w-2xl"
    >
      <div className="flex items-center gap-2">
        <Settings className="w-4 h-4 text-cyan-300" />
        <h2 className="font-display text-base font-semibold text-white">Platform Configuration</h2>
      </div>

      <div className="space-y-4">
        <label className="flex items-center justify-between gap-4 p-3.5 rounded-xl bg-white/[0.03] border border-white/[0.06] cursor-pointer">
          <div>
            <p className="text-sm font-medium text-white">Require registration approval</p>
            <p className="text-xs text-slate-400">
              Hold newly requested accounts in PENDING_APPROVAL until verified by an administrator.
            </p>
          </div>
          <input
            type="checkbox"
            checked={settings.require_registration_approval}
            onChange={(e) =>
              setSettings((s) =>
                s ? { ...s, require_registration_approval: e.target.checked } : s,
              )
            }
          />
        </label>

        <label className="flex items-center justify-between gap-4 p-3.5 rounded-xl bg-white/[0.03] border border-white/[0.06] cursor-pointer">
          <div>
            <p className="text-sm font-medium text-white">Allow public Demo Mode</p>
            <p className="text-xs text-slate-400">
              Enables isolated read-only Student, Faculty, and Admin preview workspaces.
            </p>
          </div>
          <input
            type="checkbox"
            checked={settings.allow_public_demo}
            onChange={(e) =>
              setSettings((s) => (s ? { ...s, allow_public_demo: e.target.checked } : s))
            }
          />
        </label>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs text-slate-400 mb-1">Maintenance SLA (hours)</label>
            <input
              type="number"
              min={1}
              max={720}
              value={settings.maintenance_sla_hours}
              onChange={(e) =>
                setSettings((s) =>
                  s ? { ...s, maintenance_sla_hours: Number(e.target.value) || 48 } : s,
                )
              }
              className="w-full rounded-xl bg-[#070B14] border border-white/12 px-3 py-2 text-sm text-white font-mono-tabular"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-400 mb-1">Support Email</label>
            <input
              type="email"
              value={settings.support_email}
              onChange={(e) =>
                setSettings((s) => (s ? { ...s, support_email: e.target.value } : s))
              }
              className="w-full rounded-xl bg-[#070B14] border border-white/12 px-3 py-2 text-sm text-white"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs text-slate-400 mb-1">Campus Notice Banner</label>
          <input
            type="text"
            value={settings.campus_notice_banner}
            onChange={(e) =>
              setSettings((s) => (s ? { ...s, campus_notice_banner: e.target.value } : s))
            }
            placeholder="Optional notice text"
            className="w-full rounded-xl bg-[#070B14] border border-white/12 px-3 py-2 text-sm text-white"
          />
        </div>
      </div>

      <button
        type="submit"
        disabled={saving}
        className="px-5 py-2 rounded-xl text-sm font-semibold btn-gradient text-white disabled:opacity-60"
      >
        {saving ? 'Saving...' : 'Save Settings'}
      </button>
    </form>
  );
}
