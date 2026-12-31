import { useEffect, useState } from 'react';
import { Bell, CheckCircle2, Lock, Megaphone, X, XCircle } from 'lucide-react';
import { useNavigate, useParams } from 'react-router-dom';
import { StatusBadge, UrgencyBadge } from '@/src/components/StatusBadge';
import { ContextTabs, type ContextTabItem } from '@/src/components/ui/ContextTabs';
import { EmptyState, ErrorState, LoadingState } from '@/src/components/ui/DataStates';
import { DEMO_RESTRICTED_MESSAGE, useDemo } from '@/src/context/DemoContext';
import type { DemoRole } from '@/src/types/campus';

const VALID_ROLES: DemoRole[] = ['student', 'faculty', 'admin'];

export function DemoWorkspacePage({ role }: { role: DemoRole }) {
  const { section } = useParams<{ section?: string }>();
  const navigate = useNavigate();
  const [showRestrictedNotice, setShowRestrictedNotice] = useState(false);
  const {
    snapshot,
    loading,
    error,
    loadDemoRole,
    notifyRestricted,
    markDemoNotificationRead,
    markAllDemoNotificationsRead,
    updateDemoIssueStatus,
    reviewDemoRegistration,
  } = useDemo();

  const triggerRestricted = () => {
    setShowRestrictedNotice(true);
    notifyRestricted();
  };

  useEffect(() => {
    if (VALID_ROLES.includes(role) && snapshot?.role !== role) {
      void loadDemoRole(role);
    }
  }, [role, snapshot?.role, loadDemoRole]);

  const activeTab = section || 'overview';

  const tabs: ContextTabItem[] =
    role === 'student'
      ? [
          { id: 'overview', label: 'Overview', to: '/demo/student' },
          { id: 'complaints', label: 'Complaints', to: '/demo/student/complaints' },
          { id: 'announcements', label: 'Announcements', to: '/demo/student/announcements' },
          { id: 'notifications', label: 'Notifications', to: '/demo/student/notifications' },
          { id: 'profile', label: 'Profile', to: '/demo/student/profile' },
        ]
      : role === 'faculty'
        ? [
            { id: 'overview', label: 'Overview', to: '/demo/faculty' },
            { id: 'complaints', label: 'Assigned Complaints', to: '/demo/faculty/complaints' },
            { id: 'requests', label: 'Student Requests', to: '/demo/faculty/requests' },
            { id: 'announcements', label: 'Announcements', to: '/demo/faculty/announcements' },
            { id: 'notifications', label: 'Notifications', to: '/demo/faculty/notifications' },
            { id: 'profile', label: 'Profile', to: '/demo/faculty/profile' },
          ]
        : [
            { id: 'overview', label: 'Overview', to: '/demo/admin' },
            {
              id: 'registrations',
              label: 'Registrations',
              to: '/demo/admin/registrations',
              count: snapshot?.registrations.filter((r) => r.status === 'PENDING_APPROVAL').length,
            },
            { id: 'complaints', label: 'Complaints', to: '/demo/admin/complaints' },
            { id: 'users', label: 'Users & Roles', to: '/demo/admin/users' },
            { id: 'announcements', label: 'Announcements', to: '/demo/admin/announcements' },
            { id: 'audit', label: 'Audit Logs', to: '/demo/admin/audit' },
            { id: 'settings', label: 'Settings', to: '/demo/admin/settings' },
          ];

  if (loading && !snapshot) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10">
        <LoadingState label="Loading isolated Demo Mode workspace..." />
      </div>
    );
  }

  if (error || !snapshot || snapshot.role !== role) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10">
        <ErrorState
          message={error ?? 'Unable to load Demo Mode preview.'}
          onRetry={() => void loadDemoRole(role)}
        />
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-amber-300">
            {snapshot.label} • Sample Data
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-white tracking-tight mt-1">
            {snapshot.user.full_name}
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            {snapshot.user.department_name} · {snapshot.user.institute_id}
          </p>
        </div>

        <button
          type="button"
          onClick={triggerRestricted}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-white/12 bg-white/[0.04] hover:bg-white/[0.08] text-xs font-medium text-slate-200 transition-colors"
        >
          <Lock className="w-3.5 h-3.5 text-amber-300" />
          <span>{role === 'admin' ? 'Publish Real Notice' : 'Submit Real Complaint'}</span>
        </button>
      </div>

      {showRestrictedNotice && (
        <div
          role="alert"
          className="rounded-xl border border-amber-400/35 bg-amber-500/10 px-4 py-3 flex items-start justify-between gap-3 text-xs text-amber-100"
        >
          <div className="flex items-start gap-2.5 min-w-0">
            <Lock className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
            <p className="leading-relaxed">{DEMO_RESTRICTED_MESSAGE}</p>
          </div>
          <button
            type="button"
            onClick={() => setShowRestrictedNotice(false)}
            aria-label="Dismiss demo restriction notice"
            className="p-1 rounded-lg text-amber-300/80 hover:text-white hover:bg-white/[0.08] shrink-0 transition-colors"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      <ContextTabs tabs={tabs} activeId={activeTab} ariaLabel={`${snapshot.label} navigation`} />

      {activeTab === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {snapshot.stats.kpis.map((kpi) => (
              <div
                key={kpi.label}
                className="rounded-xl border border-white/[0.08] bg-[#0B101D]/70 p-5"
              >
                <p className="text-xs text-slate-400">{kpi.label}</p>
                <p className="font-display text-2xl font-semibold text-white font-mono-tabular mt-2">
                  {kpi.value}
                </p>
                <p className="text-[11px] text-slate-500 mt-1">{kpi.hint}</p>
              </div>
            ))}
          </div>

          <div className="grid lg:grid-cols-2 gap-6">
            <div className="rounded-xl border border-white/[0.08] bg-[#0B101D]/65 p-5">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-sm font-semibold text-white">Recent Sample Complaints</h2>
                <button
                  type="button"
                  onClick={() => navigate(`/demo/${role}/complaints`)}
                  className="text-xs text-cyan-300 hover:text-cyan-200"
                >
                  View all
                </button>
              </div>
              <div className="space-y-3">
                {snapshot.issues.slice(0, 3).map((item) => (
                  <div
                    key={item.id}
                    className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-3.5 flex items-start justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="font-mono-tabular text-[11px] text-cyan-300">{item.ticket_id}</p>
                      <p className="text-sm font-medium text-white truncate mt-0.5">{item.title}</p>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        {item.room?.name ?? item.room_id}
                      </p>
                    </div>
                    <StatusBadge status={item.status} />
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-xl border border-white/[0.08] bg-[#0B101D]/65 p-5">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-sm font-semibold text-white">Sample Announcements</h2>
                <button
                  type="button"
                  onClick={() => navigate(`/demo/${role}/announcements`)}
                  className="text-xs text-cyan-300 hover:text-cyan-200"
                >
                  Open feed
                </button>
              </div>
              <div className="space-y-3">
                {snapshot.announcements.slice(0, 3).map((ann) => (
                  <div
                    key={ann.id}
                    className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-3.5"
                  >
                    <p className="text-sm font-medium text-white">{ann.title}</p>
                    <p className="text-xs text-slate-400 mt-1 line-clamp-2">{ann.body}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'complaints' && (
        <div className="rounded-xl border border-white/[0.08] bg-[#0B101D]/65 overflow-hidden">
          <div className="px-5 py-4 border-b border-white/[0.07] flex items-center justify-between gap-4">
            <h2 className="text-sm font-semibold text-white">Sample Complaints</h2>
            <p className="text-[11px] text-amber-300">
              Changes below update temporary browser state only.
            </p>
          </div>
          {snapshot.issues.length === 0 ? (
            <EmptyState title="No sample complaints" description="No fictional complaints available." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-white/[0.03] text-slate-400 uppercase tracking-wider text-[10px]">
                  <tr>
                    <th className="px-5 py-3">Ticket</th>
                    <th className="px-5 py-3">Issue</th>
                    <th className="px-5 py-3">Urgency</th>
                    <th className="px-5 py-3">Status</th>
                    {(role === 'faculty' || role === 'admin') && <th className="px-5 py-3 text-right">Demo Action</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {snapshot.issues.map((item) => (
                    <tr key={item.id} className="hover:bg-white/[0.02]">
                      <td className="px-5 py-3.5 font-mono-tabular text-cyan-300 whitespace-nowrap">
                        {item.ticket_id}
                      </td>
                      <td className="px-5 py-3.5">
                        <p className="text-slate-100 font-medium">{item.title}</p>
                        <p className="text-[11px] text-slate-500">
                          {item.room?.name ?? item.room_id} · {item.category}
                        </p>
                      </td>
                      <td className="px-5 py-3.5">
                        <UrgencyBadge urgency={item.urgency} />
                      </td>
                      <td className="px-5 py-3.5">
                        <StatusBadge status={item.status} />
                      </td>
                      {(role === 'faculty' || role === 'admin') && (
                        <td className="px-5 py-3.5 text-right whitespace-nowrap">
                          {item.status !== 'resolved' && (
                            <button
                              type="button"
                              onClick={() =>
                                updateDemoIssueStatus(
                                  item.id,
                                  role === 'admin' ? 'resolved' : 'in_progress',
                                )
                              }
                              className="px-3 py-1 rounded-lg border border-cyan-400/30 bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-300 transition-colors"
                            >
                              {role === 'admin' ? 'Simulate Resolve' : 'Mark In Progress'}
                            </button>
                          )}
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {(activeTab === 'registrations' || activeTab === 'requests') && (
        <div className="rounded-xl border border-white/[0.08] bg-[#0B101D]/65 overflow-hidden">
          <div className="px-5 py-4 border-b border-white/[0.07]">
            <h2 className="text-sm font-semibold text-white">Sample Verification Requests</h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Preview the approval workflow without touching real student records.
            </p>
          </div>
          {snapshot.registrations.length === 0 ? (
            <EmptyState
              title="No pending requests"
              description="No sample verification requests exist in this view."
            />
          ) : (
            <div className="divide-y divide-white/[0.06]">
              {snapshot.registrations.map((reg) => (
                <div
                  key={reg.id}
                  className="px-5 py-4 flex flex-wrap items-center justify-between gap-4"
                >
                  <div>
                    <p className="text-sm font-medium text-white">{reg.full_name}</p>
                    <p className="text-xs text-slate-400 mt-0.5">
                      <span className="font-mono-tabular text-cyan-300">{reg.institute_id}</span> ·{' '}
                      {reg.department_name} · {reg.email}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {reg.status === 'PENDING_APPROVAL' && role === 'admin' ? (
                      <>
                        <button
                          type="button"
                          onClick={() =>
                            reviewDemoRegistration(reg.id, 'APPROVED', 'Simulated demo approval')
                          }
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-emerald-400/35 bg-emerald-500/15 text-xs text-emerald-300 hover:bg-emerald-500/25"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Approve (Demo)
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            reviewDemoRegistration(reg.id, 'REJECTED', 'Simulated demo rejection')
                          }
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-rose-400/35 bg-rose-500/15 text-xs text-rose-200 hover:bg-rose-500/25"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          Reject (Demo)
                        </button>
                      </>
                    ) : (
                      <span
                        className={`text-xs font-medium ${
                          reg.status === 'APPROVED'
                            ? 'text-emerald-300'
                            : reg.status === 'REJECTED'
                              ? 'text-rose-300'
                              : 'text-amber-300'
                        }`}
                      >
                        {reg.status}
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {activeTab === 'announcements' && (
        <div className="space-y-4">
          {snapshot.announcements.map((ann) => (
            <article
              key={ann.id}
              className="rounded-xl border border-white/[0.08] bg-[#0B101D]/65 p-5"
            >
              <div className="flex items-center gap-2 text-[11px] text-cyan-300 uppercase tracking-wider mb-1.5">
                <Megaphone className="w-3.5 h-3.5" />
                <span>{ann.category}</span>
                <span className="text-slate-600">·</span>
                <span className="text-slate-400">{ann.audience}</span>
              </div>
              <h2 className="text-base font-semibold text-white">{ann.title}</h2>
              <p className="text-sm text-slate-300 mt-2 leading-relaxed">{ann.body}</p>
            </article>
          ))}
        </div>
      )}

      {activeTab === 'notifications' && (
        <div className="rounded-xl border border-white/[0.08] bg-[#0B101D]/65 overflow-hidden">
          <div className="px-5 py-4 border-b border-white/[0.07] flex items-center justify-between">
            <h2 className="text-sm font-semibold text-white flex items-center gap-2">
              <Bell className="w-4 h-4 text-cyan-300" />
              Sample Notifications
            </h2>
            <button
              type="button"
              onClick={markAllDemoNotificationsRead}
              className="text-xs text-cyan-300 hover:text-cyan-200"
            >
              Mark all read
            </button>
          </div>
          <div className="divide-y divide-white/[0.06]">
            {snapshot.notifications.map((n) => (
              <button
                key={n.id}
                type="button"
                onClick={() => markDemoNotificationRead(n.id)}
                className={`w-full text-left px-5 py-4 hover:bg-white/[0.03] transition-colors ${
                  n.read_at ? 'opacity-65' : ''
                }`}
              >
                <p className="text-sm font-medium text-white">{n.title}</p>
                <p className="text-xs text-slate-400 mt-1">{n.message}</p>
              </button>
            ))}
          </div>
        </div>
      )}

      {activeTab === 'users' && (
        <div className="rounded-xl border border-white/[0.08] bg-[#0B101D]/65 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-white/[0.03] text-slate-400 uppercase tracking-wider text-[10px]">
              <tr>
                <th className="px-5 py-3">User</th>
                <th className="px-5 py-3">Institute ID</th>
                <th className="px-5 py-3">Roles</th>
                <th className="px-5 py-3">Auth Methods</th>
                <th className="px-5 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06]">
              {snapshot.users.map((u) => (
                <tr key={u.id}>
                  <td className="px-5 py-3.5">
                    <p className="text-white font-medium">{u.full_name}</p>
                    <p className="text-[11px] text-slate-500">{u.email}</p>
                  </td>
                  <td className="px-5 py-3.5 font-mono-tabular text-cyan-300">{u.institute_id}</td>
                  <td className="px-5 py-3.5 text-slate-200">{u.roles.join(', ')}</td>
                  <td className="px-5 py-3.5 text-slate-400">{u.linked_providers.join(' + ')}</td>
                  <td className="px-5 py-3.5 text-emerald-300">{u.account_status}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {activeTab === 'audit' && (
        <div className="rounded-xl border border-white/[0.08] bg-[#0B101D]/65 divide-y divide-white/[0.06]">
          {snapshot.auditLogs.map((log) => (
            <div key={log.id} className="px-5 py-3.5 flex items-center justify-between gap-4 text-xs">
              <div>
                <p className="font-mono-tabular text-cyan-300">{log.action}</p>
                <p className="text-slate-400 mt-0.5">
                  {log.actor_name} · {log.target_type}:{log.target_id}
                </p>
              </div>
              <span className="text-slate-500 font-mono-tabular whitespace-nowrap">
                {new Date(log.created_at).toLocaleString()}
              </span>
            </div>
          ))}
        </div>
      )}

      {(activeTab === 'profile' || activeTab === 'settings') && (
        <div className="rounded-xl border border-white/[0.08] bg-[#0B101D]/65 p-6 max-w-2xl space-y-4">
          <h2 className="text-sm font-semibold text-white">
            {activeTab === 'settings' ? 'Demo Platform Settings' : 'Demo Profile Summary'}
          </h2>
          <p className="text-xs text-amber-300/90 leading-relaxed">{DEMO_RESTRICTED_MESSAGE}</p>
          <dl className="divide-y divide-white/[0.06] text-xs">
            <div className="py-2.5 flex justify-between">
              <dt className="text-slate-400">Account</dt>
              <dd className="text-slate-100">{snapshot.user.full_name}</dd>
            </div>
            <div className="py-2.5 flex justify-between">
              <dt className="text-slate-400">Email</dt>
              <dd className="text-slate-100">{snapshot.user.email}</dd>
            </div>
            <div className="py-2.5 flex justify-between">
              <dt className="text-slate-400">SLA Target</dt>
              <dd className="font-mono-tabular text-cyan-300">
                {snapshot.settings.maintenance_sla_hours} hours
              </dd>
            </div>
          </dl>
          <button
            type="button"
            onClick={triggerRestricted}
            className="px-4 py-2 rounded-xl border border-white/12 bg-white/[0.05] text-xs font-medium text-slate-200 hover:bg-white/[0.09]"
          >
            Save Changes (Unavailable in Demo)
          </button>
        </div>
      )}
    </div>
  );
}
