import React, { useCallback, useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  MessageSquareWarning,
  Send,
  X,
} from 'lucide-react';
import { useAuth } from '@/src/context/AuthContext';
import { useSound } from '@/src/context/SoundContext';
import { useToast } from '@/src/context/ToastContext';
import { CAMPUS_ROOMS } from '@/src/lib/campus';
import {
  createComplaint,
  getMyComplaints,
  getMyIssues,
  subscribeToIssues,
} from '@/src/lib/data';
import { createComplaintSchema } from '@/src/lib/validation';
import type { ComplaintType, Issue, StudentComplaint } from '@/src/types/campus';

export interface OpenComplaintBoxDetail {
  ticketId?: string;
  roomId?: string;
  complaintType?: ComplaintType;
}

const COMPLAINT_BOX_EVENT = 'campuscare:open-complaint-box';

export function openComplaintBox(detail: OpenComplaintBoxDetail = {}): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent<OpenComplaintBoxDetail>(COMPLAINT_BOX_EVENT, { detail }));
}

const COMPLAINT_TYPES: { value: ComplaintType; label: string; hint: string }[] = [
  {
    value: 'false_completion',
    label: 'False Completion',
    hint: 'Marked completed or resolved even though the problem was not fixed',
  },
  {
    value: 'unresolved',
    label: 'Unresolved Complaint',
    hint: 'Reported issue has been pending too long without action',
  },
  {
    value: 'partial_fix',
    label: 'Partial Fix',
    hint: 'Temporary repair failed again or left unsafe wiring / debris',
  },
  {
    value: 'other',
    label: 'Other Problem',
    hint: 'Repeated disruption, misrouted room, or urgent campus escalation',
  },
];

const TYPE_LABEL_MAP: Record<ComplaintType, string> = {
  false_completion: 'False Completion',
  unresolved: 'Unresolved',
  partial_fix: 'Partial Fix',
  other: 'Other Problem',
};

export function ComplaintBoxWidget() {
  const location = useLocation();
  const isLanding = location.pathname === '/';
  const { user } = useAuth();
  const { play } = useSound();
  const { pushToast } = useToast();

  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<'submit' | 'history'>('submit');

  const [complaintType, setComplaintType] = useState<ComplaintType>('false_completion');
  const [ticketId, setTicketId] = useState('');
  const [roomId, setRoomId] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [lastSubmitted, setLastSubmitted] = useState<StudentComplaint | null>(null);

  const [myIssues, setMyIssues] = useState<Issue[]>([]);
  const [myComplaints, setMyComplaints] = useState<StudentComplaint[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);

  const loadStudentContext = useCallback(async () => {
    if (!user) {
      setMyIssues([]);
      setMyComplaints([]);
      return;
    }
    setLoadingHistory(true);
    try {
      const [issuesList, complaintsList] = await Promise.all([
        getMyIssues(),
        getMyComplaints(),
      ]);
      setMyIssues(issuesList);
      setMyComplaints(complaintsList);
    } catch {
      // ignore silent refresh errors
    } finally {
      setLoadingHistory(false);
    }
  }, [user]);

  useEffect(() => {
    if (open) {
      void loadStudentContext();
    }
  }, [open, loadStudentContext]);

  useEffect(() => {
    if (!user) return;
    return subscribeToIssues(() => {
      if (open) void loadStudentContext();
    });
  }, [user, open, loadStudentContext]);

  useEffect(() => {
    const handler = (ev: Event) => {
      const detail = (ev as CustomEvent<OpenComplaintBoxDetail>).detail ?? {};
      if (detail.ticketId) setTicketId(detail.ticketId.toUpperCase());
      if (detail.roomId) setRoomId(detail.roomId);
      if (detail.complaintType) setComplaintType(detail.complaintType);
      setLastSubmitted(null);
      setErrorMsg(null);
      setTab('submit');
      setOpen(true);
    };
    window.addEventListener(COMPLAINT_BOX_EVENT, handler);
    return () => window.removeEventListener(COMPLAINT_BOX_EVENT, handler);
  }, []);

  const handleSelectTicketChip = (issue: Issue) => {
    setTicketId(issue.ticket_id);
    setRoomId(issue.room_id);
    if (!subject.trim()) {
      setSubject(
        issue.status === 'completed' || issue.status === 'resolved'
          ? `${issue.ticket_id} still has an unresolved issue`
          : `Follow-up on ${issue.ticket_id} (${issue.room?.name ?? issue.room_id})`,
      );
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const parsed = createComplaintSchema.safeParse({
      complaint_type: complaintType,
      ticket_id: ticketId.trim() ? ticketId.trim().toUpperCase() : '',
      room_id: roomId.trim() || '',
      subject: subject.trim(),
      message: message.trim(),
    });
    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message ?? 'Please check your complaint details.');
      return;
    }

    setSubmitting(true);
    try {
      const created = await createComplaint(parsed.data);
      setLastSubmitted(created);
      setSubject('');
      setMessage('');
      setTicketId('');
      setRoomId('');
      play('success');
      pushToast({
        title: `Complaint ${created.complaint_code} submitted`,
        description:
          created.complaint_type === 'false_completion' && created.ticket_id
            ? `Linked ticket ${created.ticket_id} has been flagged/reopened for Admin review.`
            : 'Sent to the MITS Estates Admin Escalations console.',
        variant: 'success',
      });
      await loadStudentContext();
    } catch (err) {
      play('error');
      setErrorMsg(err instanceof Error ? err.message : 'Failed to submit complaint.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed bottom-5 left-5 z-40">
      <AnimatePresence mode="wait">
        {!open ? (
          <motion.button
            key="cmp-trigger"
            type="button"
            initial={{ opacity: 0, scale: 0.92, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.92, y: 8 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            onClick={() => setOpen(true)}
            aria-label="Open Student Complaint Box"
            className={
              isLanding
                ? 'editorial-focus px-4 py-2 rounded-full bg-[#0A0A0A] border border-[#FBF3EC]/25 hover:border-[#FBF3EC] text-[#FBF3EC] shadow-xl flex items-center gap-2 transition-colors'
                : 'px-4 py-2.5 rounded-2xl glass-card border border-amber-400/35 hover:border-cyan-400/50 text-white shadow-2xl shadow-black/50 flex items-center gap-2 transition-colors'
            }
          >
            <MessageSquareWarning
              className={`w-3.5 h-3.5 ${isLanding ? 'text-[#FBF3EC]' : 'text-amber-300'}`}
            />
            <span className="text-xs font-medium whitespace-nowrap">Complaint Box</span>
          </motion.button>
        ) : (
          <motion.div
            key="cmp-panel"
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="w-[calc(100vw-2.5rem)] sm:w-[400px] max-h-[82vh] flex flex-col rounded-2xl border border-white/15 shadow-2xl shadow-black/60 overflow-hidden bg-[#090E1A]/95 backdrop-blur-xl origin-bottom-left"
          >
          {/* Header */}
          <div className="px-4 py-3.5 border-b border-white/[0.08] flex items-center justify-between bg-[#070B14]">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-amber-500/15 border border-amber-400/30 flex items-center justify-center shrink-0">
                <MessageSquareWarning className="w-4 h-4 text-amber-300" />
              </div>
              <div>
                <p className="font-display text-sm font-semibold text-white">
                  Student Complaint Box
                </p>
                <p className="text-[11px] text-slate-400">
                  Report false completion, unresolved issues, or escalations
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close Complaint Box"
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.06]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Tabs */}
          <div className="px-4 py-2.5 flex items-center gap-2 border-b border-white/[0.08] bg-[#070B14]/60">
            <button
              type="button"
              onClick={() => setTab('submit')}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
                tab === 'submit'
                  ? 'bg-cyan-500/20 border-cyan-400/40 text-cyan-200'
                  : 'border-transparent text-slate-400 hover:text-white hover:bg-white/[0.04]'
              }`}
            >
              Submit Complaint
            </button>
            <button
              type="button"
              onClick={() => setTab('history')}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
                tab === 'history'
                  ? 'bg-cyan-500/20 border-cyan-400/40 text-cyan-200'
                  : 'border-transparent text-slate-400 hover:text-white hover:bg-white/[0.04]'
              }`}
            >
              My Escalations ({myComplaints.length})
            </button>
          </div>

          {/* Body */}
          <div data-lenis-prevent className="p-4 overflow-y-auto space-y-4">
            {!user ? (
              <div className="rounded-xl bg-white/[0.03] border border-white/10 p-4 text-center space-y-3">
                <AlertCircle className="w-6 h-6 text-cyan-300 mx-auto" />
                <p className="text-xs text-slate-300 leading-relaxed">
                  Sign in with your MITS student account to submit a verified escalation or dispute a false completion.
                </p>
                <Link
                  to="/login"
                  onClick={() => setOpen(false)}
                  className="inline-flex items-center justify-center px-4 py-2 rounded-xl text-xs font-semibold btn-gradient text-white"
                >
                  Student Sign In
                </Link>
              </div>
            ) : tab === 'submit' ? (
              <form onSubmit={handleSubmit} className="space-y-3.5">
                {lastSubmitted && (
                  <div className="rounded-xl border border-emerald-400/35 bg-emerald-500/12 p-3 text-xs text-emerald-300 flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                    <div>
                      <p className="font-semibold">
                        Submitted as {lastSubmitted.complaint_code}
                      </p>
                      <p className="text-emerald-300/80 mt-0.5">
                        MITS Estates can now review your escalation in the Admin Console.
                      </p>
                    </div>
                  </div>
                )}

                {errorMsg && (
                  <div
                    role="alert"
                    className="rounded-xl border border-amber-400/40 bg-amber-500/12 px-3 py-2 text-xs text-amber-300"
                  >
                    {errorMsg}
                  </div>
                )}

                <div>
                  <label className="block text-[11px] font-medium text-slate-300 mb-1.5">
                    Complaint Category
                  </label>
                  <div className="grid grid-cols-2 gap-1.5">
                    {COMPLAINT_TYPES.map((item) => (
                      <button
                        key={item.value}
                        type="button"
                        onClick={() => setComplaintType(item.value)}
                        className={`px-2.5 py-2 rounded-xl text-left text-xs border transition-colors ${
                          complaintType === item.value
                            ? 'bg-amber-500/18 border-amber-400/45 text-white font-medium'
                            : 'bg-white/[0.03] border-white/10 text-slate-300 hover:bg-white/[0.06]'
                        }`}
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>
                  <p className="text-[11px] text-slate-400 mt-1">
                    {COMPLAINT_TYPES.find((t) => t.value === complaintType)?.hint}
                  </p>
                </div>

                {myIssues.length > 0 && (
                  <div>
                    <p className="text-[11px] font-medium text-slate-400 mb-1">
                      Quick-link one of your tickets
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {myIssues.slice(0, 4).map((iss) => (
                        <button
                          key={iss.id}
                          type="button"
                          onClick={() => handleSelectTicketChip(iss)}
                          className={`px-2 py-1 rounded-lg font-mono-tabular text-[11px] border transition-colors ${
                            ticketId.toUpperCase() === iss.ticket_id
                              ? 'bg-cyan-500/20 border-cyan-400/40 text-cyan-300'
                              : 'bg-white/[0.04] border-white/10 text-slate-300 hover:text-white'
                          }`}
                        >
                          {iss.ticket_id}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label htmlFor="cmp-ticket" className="block text-[11px] font-medium text-slate-300 mb-1">
                      Ticket ID (Optional)
                    </label>
                    <input
                      id="cmp-ticket"
                      type="text"
                      value={ticketId}
                      onChange={(e) => setTicketId(e.target.value)}
                      placeholder="CC-2048"
                      className="w-full rounded-xl bg-[#0B101D] border border-white/12 px-2.5 py-2 text-xs font-mono-tabular text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-cyan-400"
                    />
                  </div>
                  <div>
                    <label htmlFor="cmp-room" className="block text-[11px] font-medium text-slate-300 mb-1">
                      Room (Optional)
                    </label>
                    <select
                      id="cmp-room"
                      value={roomId}
                      onChange={(e) => setRoomId(e.target.value)}
                      className="w-full rounded-xl bg-[#0B101D] border border-white/12 px-2.5 py-2 text-xs text-white focus:outline-none focus:ring-2 focus:ring-cyan-400"
                    >
                      <option value="">Select room...</option>
                      {CAMPUS_ROOMS.slice(0, 80).map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.id} · {r.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label htmlFor="cmp-subj" className="block text-[11px] font-medium text-slate-300 mb-1">
                    Subject
                  </label>
                  <input
                    id="cmp-subj"
                    type="text"
                    required
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    placeholder="e.g. Projector still not turning on after completion"
                    className="w-full rounded-xl bg-[#0B101D] border border-white/12 px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-cyan-400"
                  />
                </div>

                <div>
                  <label htmlFor="cmp-msg" className="block text-[11px] font-medium text-slate-300 mb-1">
                    Complaint Details
                  </label>
                  <textarea
                    id="cmp-msg"
                    rows={3}
                    required
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder="Describe what is still broken or why the task should not be closed..."
                    className="w-full rounded-xl bg-[#0B101D] border border-white/12 px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-cyan-400"
                  />
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-2.5 px-4 rounded-xl text-xs font-semibold btn-gradient text-white inline-flex items-center justify-center gap-2 disabled:opacity-60"
                >
                  {submitting ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Send className="w-3.5 h-3.5" />
                  )}
                  <span>Submit to Complaint Box</span>
                </button>
              </form>
            ) : loadingHistory ? (
              <div className="space-y-2">
                {[1, 2].map((n) => (
                  <div key={n} className="h-20 rounded-xl bg-white/[0.04] animate-pulse" />
                ))}
              </div>
            ) : myComplaints.length === 0 ? (
              <p className="text-xs text-slate-400 text-center py-6">
                You have not filed any Complaint Box escalations yet.
              </p>
            ) : (
              <div className="space-y-2.5">
                {myComplaints.map((cmp) => (
                  <div
                    key={cmp.id}
                    className="rounded-xl bg-white/[0.03] border border-white/[0.08] p-3 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="font-mono-tabular font-semibold text-cyan-300">
                        {cmp.complaint_code} · {TYPE_LABEL_MAP[cmp.complaint_type]}
                      </span>
                      <span
                        className={`capitalize font-medium ${
                          cmp.status === 'resolved'
                            ? 'text-emerald-300'
                            : cmp.status === 'under_review'
                              ? 'text-cyan-300'
                              : 'text-amber-300'
                        }`}
                      >
                        {cmp.status.replace('_', ' ')}
                      </span>
                    </div>
                    <p className="text-xs font-semibold text-white">{cmp.subject}</p>
                    {cmp.ticket_id && (
                      <p className="text-[11px] font-mono-tabular text-slate-400">
                        Linked Ticket: {cmp.ticket_id}
                      </p>
                    )}
                    <p className="text-xs text-slate-300 leading-relaxed">{cmp.message}</p>
                    {cmp.admin_response && (
                      <div className="mt-1.5 pt-1.5 border-t border-white/[0.06] text-[11px] text-emerald-300">
                        <strong>Admin Response:</strong> {cmp.admin_response}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </motion.div>
      )}
      </AnimatePresence>
    </div>
  );
}
