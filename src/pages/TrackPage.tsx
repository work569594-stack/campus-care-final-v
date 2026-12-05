import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { motion } from 'motion/react';
import {
  CalendarCheck2,
  CheckCheck,
  CheckCircle2,
  Clock,
  MapPin,
  MessageSquareWarning,
  Phone,
  RefreshCw,
  Search,
  ShieldCheck,
  UserCheck,
  Wrench,
} from 'lucide-react';
import { openComplaintBox } from '@/src/components/ComplaintBoxWidget';
import { MitsLogo } from '@/src/components/MitsLogo';
import { StatusBadge, UrgencyBadge } from '@/src/components/StatusBadge';
import { useAuth } from '@/src/context/AuthContext';
import { useSmoothScroll } from '@/src/context/LenisContext';
import { useToast } from '@/src/context/ToastContext';
import { getIssueByTicket, getMyIssues, subscribeToIssues } from '@/src/lib/data';
import type { Issue, IssueStatus, TicketLookupResult } from '@/src/types/campus';

const TIMELINE_ORDER: IssueStatus[] = [
  'reported',
  'acknowledged',
  'assigned',
  'in_progress',
  'completed',
  'resolved',
];

const TIMELINE_LABELS: Record<IssueStatus, string> = {
  reported: 'Pending (Reported)',
  acknowledged: 'Acknowledged',
  assigned: 'Assigned',
  in_progress: 'Work in Progress',
  completed: 'Awaiting Verification',
  resolved: 'Resolved (Admin Verified)',
};

const TIMELINE_STAGE_STYLE: Record<IssueStatus, string> = {
  reported: 'bg-slate-500/20 border-slate-400 text-slate-200',
  acknowledged: 'bg-slate-500/20 border-slate-400 text-slate-200',
  assigned: 'bg-orange-500/20 border-orange-400 text-orange-300',
  in_progress: 'bg-blue-500/20 border-blue-400 text-blue-300',
  completed: 'bg-purple-500/20 border-purple-400 text-purple-300',
  resolved: 'bg-green-500/20 border-green-400 text-green-300',
};

export function TrackPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialTicket = searchParams.get('ticket') ?? '';

  const { user } = useAuth();
  const { scrollTo } = useSmoothScroll();
  const { pushToast } = useToast();

  const [ticketQuery, setTicketQuery] = useState(initialTicket);
  const [lookupResult, setLookupResult] = useState<TicketLookupResult | null>(null);
  const [searching, setSearching] = useState(false);
  const [lookupError, setLookupError] = useState<string | null>(null);

  const [myIssues, setMyIssues] = useState<Issue[]>([]);
  const [loadingMyIssues, setLoadingMyIssues] = useState(false);
  const [refreshingSync, setRefreshingSync] = useState(false);

  const activeTicketRef = useRef<string>(initialTicket);
  const detailSectionRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    activeTicketRef.current = lookupResult?.issue.ticket_id ?? initialTicket;
  }, [lookupResult?.issue.ticket_id, initialTicket]);

  const performLookup = useCallback(
    async (ticket: string, opts: { silent?: boolean; syncUrl?: boolean } = {}) => {
      const normalized = ticket.trim().toUpperCase();
      if (!normalized) return;

      if (!opts.silent) {
        setSearching(true);
        setLookupError(null);
      }

      try {
        const res = await getIssueByTicket(normalized);
        if (!res) {
          if (!opts.silent) {
            setLookupResult(null);
            setLookupError(`No ticket found matching ${normalized}.`);
          }
        } else {
          setLookupError(null);
          setLookupResult(res);
          activeTicketRef.current = res.issue.ticket_id;
          if (opts.syncUrl !== false) {
            setSearchParams({ ticket: res.issue.ticket_id }, { replace: true });
          }
        }
      } catch (err) {
        if (!opts.silent) {
          const msg = err instanceof Error ? err.message : 'Unable to search ticket';
          setLookupError(msg);
          pushToast({ title: msg, variant: 'error' });
        }
      } finally {
        if (!opts.silent) {
          setSearching(false);
        }
      }
    },
    [pushToast, setSearchParams],
  );

  const loadMyIssues = useCallback(
    async (opts: { silent?: boolean } = {}) => {
      if (!user) {
        setMyIssues([]);
        return;
      }
      if (!opts.silent) {
        setLoadingMyIssues(true);
      }
      try {
        const list = await getMyIssues();
        setMyIssues(list);
      } catch (err) {
        if (!opts.silent) {
          pushToast({
            title: 'Unable to load your reports',
            description: err instanceof Error ? err.message : undefined,
            variant: 'error',
          });
        }
      } finally {
        if (!opts.silent) {
          setLoadingMyIssues(false);
        }
      }
    },
    [user, pushToast],
  );

  const syncAll = useCallback(
    async (silent = true) => {
      const activeTicket = activeTicketRef.current;
      await Promise.all([
        loadMyIssues({ silent }),
        activeTicket ? performLookup(activeTicket, { silent, syncUrl: false }) : Promise.resolve(),
      ]);
    },
    [loadMyIssues, performLookup],
  );

  useEffect(() => {
    if (initialTicket) {
      void performLookup(initialTicket, { syncUrl: false });
    }
  }, [initialTicket, performLookup]);

  useEffect(() => {
    void loadMyIssues();
  }, [loadMyIssues]);

  useEffect(() => {
    const unsub = subscribeToIssues(() => {
      void syncAll(true);
    });

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        void syncAll(true);
      }
    };

    window.addEventListener('focus', handleVisibilityOrFocus);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);

    // Fallback polling ensures status stays fresh even if an intermediate proxy buffers SSE
    const pollInterval = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void syncAll(true);
      }
    }, 6000);

    return () => {
      unsub();
      window.removeEventListener('focus', handleVisibilityOrFocus);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      window.clearInterval(pollInterval);
    };
  }, [syncAll]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void performLookup(ticketQuery);
  };

  const handleManualRefresh = async () => {
    setRefreshingSync(true);
    try {
      await syncAll(true);
    } finally {
      setRefreshingSync(false);
    }
  };

  const mySummary = useMemo(() => {
    let resolved = 0;
    let awaitingVerification = 0;
    let active = 0;
    for (const item of myIssues) {
      if (item.status === 'resolved') resolved += 1;
      else if (item.status === 'completed') awaitingVerification += 1;
      else active += 1;
    }
    return {
      total: myIssues.length,
      active,
      awaitingVerification,
      resolved,
    };
  }, [myIssues]);

  const currentStageIdx = lookupResult
    ? TIMELINE_ORDER.indexOf(lookupResult.issue.status)
    : -1;

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 space-y-10">
      <div className="max-w-2xl flex items-start gap-3.5">
        <MitsLogo size={40} className="mt-0.5" />
        <div className="space-y-1.5">
          <h1 className="font-display text-3xl font-bold text-white">Track campus complaints</h1>
          <p className="text-sm text-slate-400">
            Enter any ticket ID (such as CC-2048) for live status, assigned worker details, Admin verification status, or escalate unresolved issues.
          </p>
        </div>
      </div>

      {/* Ticket Search */}
      <form
        onSubmit={handleSubmit}
        className="glass-card rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row gap-3"
      >
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={ticketQuery}
            onChange={(e) => setTicketQuery(e.target.value)}
            placeholder="Enter ticket ID (e.g. CC-2048)"
            aria-label="Ticket ID"
            className="w-full rounded-xl bg-[#0B101D] border border-white/12 pl-10 pr-4 py-3 text-sm font-mono-tabular text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-cyan-400"
          />
        </div>
        <button
          type="submit"
          disabled={searching}
          className="px-6 py-3 rounded-xl text-sm font-semibold btn-gradient text-white whitespace-nowrap shrink-0 disabled:opacity-50"
        >
          {searching ? 'Searching...' : 'Track Ticket'}
        </button>
      </form>

      {lookupError && (
        <div className="glass-card rounded-2xl p-5 border border-amber-400/30 text-sm text-amber-200">
          {lookupError}
        </div>
      )}

      {/* Ticket Detail & Animated Timeline */}
      {lookupResult && (
        <motion.div
          ref={detailSectionRef}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start"
        >
          <div className="lg:col-span-7 glass-card rounded-2xl p-6 space-y-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="font-mono-tabular text-xs font-semibold text-cyan-300">
                  {lookupResult.issue.ticket_id}
                </p>
                <h2 className="font-display text-xl font-semibold text-white mt-1">
                  {lookupResult.issue.title}
                </h2>
              </div>
              <div className="flex items-center gap-2.5">
                <StatusBadge status={lookupResult.issue.status} />
                <UrgencyBadge urgency={lookupResult.issue.urgency} />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 text-xs text-slate-300">
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/[0.04] border border-white/10">
                <MapPin className="w-3.5 h-3.5 text-cyan-400" />
                {lookupResult.room?.name ?? lookupResult.issue.room_id} ({lookupResult.issue.room_id})
              </span>
              <span className="text-slate-400">·</span>
              <span>{lookupResult.issue.category}</span>
              <span className="text-slate-400">·</span>
              <span className="font-mono-tabular text-slate-400">
                Submitted: {new Date(lookupResult.issue.created_at).toLocaleString()}
              </span>
            </div>

            <p className="text-sm text-slate-300 leading-relaxed">
              {lookupResult.issue.description}
            </p>

            {/* Admin Verification & Resolution Details Banner */}
            {lookupResult.issue.status === 'resolved' && (
              <div className="rounded-xl border border-green-400/35 bg-green-500/12 p-4 space-y-2">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2 text-green-300 font-semibold text-sm">
                    <ShieldCheck className="w-4 h-4 shrink-0" />
                    <span>Officially Verified &amp; Resolved</span>
                  </div>
                  {(lookupResult.issue.resolved_at || lookupResult.issue.verified_at) && (
                    <span className="inline-flex items-center gap-1.5 font-mono-tabular text-xs text-green-200/90">
                      <CalendarCheck2 className="w-3.5 h-3.5" />
                      {new Date(
                        lookupResult.issue.verified_at ??
                          lookupResult.issue.resolved_at ??
                          lookupResult.issue.updated_at,
                      ).toLocaleString()}
                    </span>
                  )}
                </div>
                <p className="text-xs text-green-100/90">
                  Verified by{' '}
                  <strong className="text-white">
                    {lookupResult.issue.verified_by_name ?? 'MITS Estates Administrator'}
                  </strong>
                  {lookupResult.issue.verification_note
                    ? ` — ${lookupResult.issue.verification_note}`
                    : ' — Maintenance task inspected and approved as resolved.'}
                </p>
              </div>
            )}

            {lookupResult.issue.status === 'completed' && (
              <div className="rounded-xl border border-purple-400/35 bg-purple-500/12 p-4 flex items-start gap-2.5 text-xs text-purple-200">
                <CheckCheck className="w-4 h-4 shrink-0 mt-0.5 text-purple-300" />
                <div>
                  <p className="font-semibold text-purple-100">Work Completed — Awaiting Admin Verification</p>
                  <p className="text-purple-200/80 mt-0.5">
                    The assigned worker marked this task completed. It will move to Green &ldquo;Resolved&rdquo; once an administrator verifies the fix.
                  </p>
                </div>
              </div>
            )}

            {lookupResult.issue.photo_urls && lookupResult.issue.photo_urls.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-xs font-medium text-slate-400">Student Evidence</p>
                <div className="grid grid-cols-3 gap-3">
                  {lookupResult.issue.photo_urls.map((url, idx) => (
                    <a
                      key={url}
                      href={url}
                      target="_blank"
                      rel="noreferrer"
                      className="rounded-xl overflow-hidden border border-white/10 aspect-video bg-black/40 block"
                    >
                      <img
                        src={url}
                        alt={`Issue evidence ${idx + 1}`}
                        className="w-full h-full object-cover"
                      />
                    </a>
                  ))}
                </div>
              </div>
            )}

            {lookupResult.issue.completion_photo_urls &&
              lookupResult.issue.completion_photo_urls.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-xs font-medium text-emerald-300">Worker Completion Evidence</p>
                  <div className="grid grid-cols-3 gap-3">
                    {lookupResult.issue.completion_photo_urls.map((url, idx) => (
                      <a
                        key={url}
                        href={url}
                        target="_blank"
                        rel="noreferrer"
                        className="rounded-xl overflow-hidden border border-emerald-400/25 aspect-video bg-black/40 block"
                      >
                        <img
                          src={url}
                          alt={`Worker completion proof ${idx + 1}`}
                          className="w-full h-full object-cover"
                        />
                      </a>
                    ))}
                  </div>
                </div>
              )}

            {/* Assigned Worker card */}
            <div className="p-4 rounded-xl bg-white/[0.03] border border-white/[0.08] flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-cyan-500/15 border border-cyan-400/30 flex items-center justify-center text-cyan-300">
                  <Wrench className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-xs text-slate-400">Assigned Worker</p>
                  <p className="text-sm font-semibold text-white">
                    {lookupResult.technician
                      ? `${lookupResult.technician.name} (${lookupResult.technician.specialty.replace('_', ' ')})`
                      : 'Awaiting worker assignment'}
                  </p>
                </div>
              </div>
              {lookupResult.technician && (
                <span className="inline-flex items-center gap-1.5 text-xs font-mono-tabular text-slate-300">
                  <Phone className="w-3.5 h-3.5 text-cyan-400" />
                  {lookupResult.technician.phone}
                </span>
              )}
            </div>

            {/* Escalation Trigger Button */}
            <div className="pt-2 border-t border-white/[0.08] flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-slate-400">
                Issue still persists or falsely marked completed?
              </p>
              <button
                type="button"
                onClick={() =>
                  openComplaintBox({
                    ticketId: lookupResult.issue.ticket_id,
                    roomId: lookupResult.issue.room_id,
                    complaintType:
                      lookupResult.issue.status === 'completed' ||
                      lookupResult.issue.status === 'resolved'
                        ? 'false_completion'
                        : 'unresolved',
                  })
                }
                className="px-3.5 py-2 rounded-xl text-xs font-medium border border-amber-400/35 bg-amber-500/12 hover:bg-amber-500/22 text-amber-200 inline-flex items-center gap-1.5 transition-colors"
              >
                <MessageSquareWarning className="w-3.5 h-3.5" />
                <span>Report False Completion / Unresolved</span>
              </button>
            </div>
          </div>

          {/* Animated Vertical Timeline */}
          <div className="lg:col-span-5 glass-card rounded-2xl p-6 space-y-5">
            <h3 className="font-display text-base font-semibold text-white">Resolution timeline</h3>

            <div className="space-y-4">
              {TIMELINE_ORDER.map((stage, idx) => {
                const reached = idx <= currentStageIdx;
                const event = [...lookupResult.events].reverse().find((e) => e.status === stage);
                return (
                  <motion.div
                    key={stage}
                    initial={{ opacity: 0, x: -8 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: idx * 0.06 }}
                    className="flex items-start gap-3.5"
                  >
                    <div className="flex flex-col items-center">
                      <div
                        className={`w-7 h-7 rounded-full flex items-center justify-center border ${
                          reached
                            ? TIMELINE_STAGE_STYLE[stage]
                            : 'bg-white/[0.03] border-white/10 text-slate-600'
                        }`}
                      >
                        {stage === 'resolved' && reached ? (
                          <CheckCircle2 className="w-4 h-4 text-green-300" />
                        ) : stage === 'completed' && reached ? (
                          <CheckCheck className="w-3.5 h-3.5 text-purple-300" />
                        ) : reached ? (
                          <UserCheck className="w-3.5 h-3.5" />
                        ) : (
                          <Clock className="w-3.5 h-3.5" />
                        )}
                      </div>
                      {idx < TIMELINE_ORDER.length - 1 && (
                        <div
                          className={`w-px h-7 mt-1 ${
                            idx < currentStageIdx ? 'bg-cyan-400/50' : 'bg-white/10'
                          }`}
                        />
                      )}
                    </div>

                    <div className="pt-0.5 space-y-0.5">
                      <p
                        className={`text-sm font-medium ${
                          reached ? 'text-white' : 'text-slate-500'
                        }`}
                      >
                        {TIMELINE_LABELS[stage]}
                      </p>
                      {event ? (
                        <p className="text-xs text-slate-400">
                          {event.note} ·{' '}
                          <span className="font-mono-tabular">
                            {new Date(event.created_at).toLocaleString()}
                          </span>
                        </p>
                      ) : (
                        <p className="text-xs text-slate-500">
                          {reached ? 'Completed' : 'Pending'}
                        </p>
                      )}
                    </div>
                  </motion.div>
                );
              })}
            </div>
          </div>
        </motion.div>
      )}

      {/* My Reports Section */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="font-display text-xl font-semibold text-white">My reports</h2>
            {user && myIssues.length > 0 && (
              <p className="text-xs text-slate-400 font-mono-tabular">
                Total: <span className="text-white">{mySummary.total}</span> · Active:{' '}
                <span className="text-blue-300">{mySummary.active}</span> · Awaiting Verification:{' '}
                <span className="text-purple-300">{mySummary.awaitingVerification}</span> · Resolved:{' '}
                <span className="text-green-300">{mySummary.resolved}</span>
              </p>
            )}
          </div>

          {user ? (
            <button
              type="button"
              onClick={() => void handleManualRefresh()}
              disabled={refreshingSync}
              className="px-3 py-1.5 rounded-xl border border-white/12 bg-white/[0.04] hover:bg-white/[0.08] text-xs font-medium text-slate-200 inline-flex items-center gap-1.5 transition-colors disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-cyan-300 ${refreshingSync ? 'animate-spin' : ''}`} />
              <span>Sync status</span>
            </button>
          ) : (
            <Link to="/login?next=/track" className="text-xs font-medium text-cyan-300 hover:underline">
              Sign in to view your personal reports
            </Link>
          )}
        </div>

        {!user ? (
          <div className="glass-card rounded-2xl p-6 text-sm text-slate-400">
            Sign in with your MITS student account to keep a synced list of every issue you have submitted.
          </div>
        ) : loadingMyIssues ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {[1, 2].map((n) => (
              <div key={n} className="glass-card rounded-2xl p-5 h-28 animate-pulse bg-white/[0.03]" />
            ))}
          </div>
        ) : myIssues.length === 0 ? (
          <div className="glass-card rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <p className="text-sm text-slate-400">You have not submitted any issue reports yet.</p>
            <Link
              to="/report"
              className="px-4 py-2 rounded-xl text-xs font-semibold btn-gradient text-white w-fit"
            >
              Report an issue
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {myIssues.map((issue, idx) => (
              <motion.button
                key={issue.id}
                type="button"
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.28, delay: Math.min(idx * 0.04, 0.25), ease: [0.16, 1, 0.3, 1] }}
                onClick={() => {
                  setTicketQuery(issue.ticket_id);
                  void performLookup(issue.ticket_id);
                  scrollTo(0, { duration: 0.7 });
                }}
                className={`glass-card glass-card-hover rounded-2xl p-5 text-left space-y-3 border ${
                  lookupResult?.issue.id === issue.id
                    ? 'border-cyan-400/50 bg-cyan-500/[0.04]'
                    : issue.status === 'resolved'
                      ? 'border-green-400/25'
                      : 'border-white/[0.08]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono-tabular text-xs font-semibold text-cyan-300">
                    {issue.ticket_id}
                  </span>
                  <StatusBadge status={issue.status} />
                </div>

                <p className="text-sm font-semibold text-white line-clamp-1">{issue.title}</p>

                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                  <span>{issue.room?.name ?? issue.room_id}</span>
                  <span>·</span>
                  <span>{issue.category}</span>
                  {issue.technician && (
                    <>
                      <span>·</span>
                      <span className="text-cyan-300">Worker: {issue.technician.name}</span>
                    </>
                  )}
                  <span>·</span>
                  <span className="font-mono-tabular">
                    Reported: {new Date(issue.created_at).toLocaleDateString()}
                  </span>
                </div>

                {issue.status === 'resolved' && (
                  <div className="pt-2 border-t border-green-400/15 flex flex-wrap items-center justify-between gap-2 text-[11px] text-green-300">
                    <span className="inline-flex items-center gap-1.5 font-medium">
                      <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                      Verified by {issue.verified_by_name ?? 'Admin'}
                    </span>
                    <span className="font-mono-tabular text-green-200/80">
                      Resolved{' '}
                      {new Date(
                        issue.verified_at ?? issue.resolved_at ?? issue.updated_at,
                      ).toLocaleDateString()}
                    </span>
                  </div>
                )}
              </motion.button>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
