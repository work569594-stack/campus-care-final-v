import { useCallback, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  CalendarClock,
  CheckCheck,
  CheckCircle2,
  ClipboardCheck,
  HardHat,
  ImagePlus,
  Loader2,
  MapPin,
  Phone,
  Search,
  ShieldCheck,
  Trash2,
  UploadCloud,
  Wrench,
} from 'lucide-react';
import { MitsLogo } from '@/src/components/MitsLogo';
import { StatusBadge, UrgencyBadge } from '@/src/components/StatusBadge';
import { useAuth } from '@/src/context/AuthContext';
import { useSound } from '@/src/context/SoundContext';
import { useToast } from '@/src/context/ToastContext';
import {
  getWorkerIssues,
  subscribeToIssues,
  workerUpdateIssueStatus,
} from '@/src/lib/data';
import { MAX_PHOTOS, validateImageFile } from '@/src/lib/validation';
import type { Issue } from '@/src/types/campus';

type WorkerFilter = 'all' | 'pending' | 'in_progress' | 'completed' | 'resolved';

export function WorkerDashboardPage() {
  const { technician } = useAuth();
  const { play } = useSound();
  const { pushToast } = useToast();

  const [issues, setIssues] = useState<Issue[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<WorkerFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [workNote, setWorkNote] = useState('');
  const [completionFiles, setCompletionFiles] = useState<File[]>([]);
  const [completionPreviews, setCompletionPreviews] = useState<string[]>([]);
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const loadTasks = useCallback(async () => {
    try {
      const list = await getWorkerIssues();
      setIssues(list);
      setSelectedId((curr) => (curr && list.some((i) => i.id === curr) ? curr : list[0]?.id ?? null));
    } catch (err) {
      pushToast({
        title: 'Unable to load assigned tasks',
        description: err instanceof Error ? err.message : undefined,
        variant: 'error',
      });
    } finally {
      setLoading(false);
    }
  }, [pushToast]);

  useEffect(() => {
    void loadTasks();
    const unsub = subscribeToIssues(() => {
      void loadTasks();
    });
    const onFocusOrVisible = () => {
      if (document.visibilityState === 'visible') {
        void loadTasks();
      }
    };
    window.addEventListener('focus', onFocusOrVisible);
    document.addEventListener('visibilitychange', onFocusOrVisible);
    const poll = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void loadTasks();
      }
    }, 8000);

    return () => {
      unsub();
      window.removeEventListener('focus', onFocusOrVisible);
      document.removeEventListener('visibilitychange', onFocusOrVisible);
      window.clearInterval(poll);
    };
  }, [loadTasks]);

  useEffect(() => {
    const urls = completionFiles.map((f) => URL.createObjectURL(f));
    setCompletionPreviews(urls);
    return () => {
      urls.forEach((u) => URL.revokeObjectURL(u));
    };
  }, [completionFiles]);

  const counts = useMemo(() => {
    let pending = 0;
    let inProgress = 0;
    let completed = 0;
    let resolved = 0;
    for (const item of issues) {
      if (item.status === 'in_progress') inProgress += 1;
      else if (item.status === 'completed') completed += 1;
      else if (item.status === 'resolved') resolved += 1;
      else pending += 1;
    }
    return { pending, inProgress, completed, resolved };
  }, [issues]);

  const filteredIssues = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return issues.filter((issue) => {
      if (filter === 'pending' && ['in_progress', 'completed', 'resolved'].includes(issue.status)) {
        return false;
      }
      if (filter === 'in_progress' && issue.status !== 'in_progress') return false;
      if (filter === 'completed' && issue.status !== 'completed') return false;
      if (filter === 'resolved' && issue.status !== 'resolved') return false;
      if (q) {
        return (
          issue.ticket_id.toLowerCase().includes(q) ||
          issue.title.toLowerCase().includes(q) ||
          issue.room_id.toLowerCase().includes(q) ||
          (issue.room?.name ?? '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [issues, filter, searchQuery]);

  const selectedIssue = useMemo(
    () => issues.find((i) => i.id === selectedId) ?? filteredIssues[0] ?? null,
    [issues, selectedId, filteredIssues],
  );

  const handleSelectTask = (id: string) => {
    setSelectedId(id);
    setCompletionFiles([]);
    setWorkNote('');
  };

  const handleCompletionFilesSelected = (incoming: FileList | null) => {
    if (!incoming) return;
    const existingCount = selectedIssue?.completion_photo_urls?.length ?? 0;
    const remainingSlots = Math.max(0, MAX_PHOTOS - existingCount);
    const next = [...completionFiles];

    for (const file of Array.from(incoming)) {
      if (next.length >= remainingSlots) {
        pushToast({
          title:
            remainingSlots === 0
              ? `Maximum ${MAX_PHOTOS} completion photos already attached`
              : `You can add up to ${remainingSlots} more photo(s)`,
          variant: 'error',
        });
        break;
      }
      const err = validateImageFile(file);
      if (err) {
        pushToast({ title: err, variant: 'error' });
        continue;
      }
      next.push(file);
    }
    setCompletionFiles(next);
  };

  const handleWorkerAction = async (issue: Issue, nextStatus: 'in_progress' | 'completed') => {
    setUpdatingId(issue.id);
    try {
      const updated = await workerUpdateIssueStatus(
        issue.id,
        nextStatus,
        workNote,
        completionFiles,
      );
      setWorkNote('');
      setCompletionFiles([]);
      setIssues((curr) => curr.map((item) => (item.id === updated.id ? updated : item)));
      play('success');
      pushToast({
        title:
          nextStatus === 'in_progress'
            ? `${issue.ticket_id} marked Work in Progress`
            : `${issue.ticket_id} marked Completed · Sent for Admin Verification`,
        variant: 'success',
      });
    } catch (err) {
      play('error');
      pushToast({
        title: 'Status update failed',
        description: err instanceof Error ? err.message : undefined,
        variant: 'error',
      });
    } finally {
      setUpdatingId(null);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      {/* Worker Header */}
      <div className="glass-card rounded-2xl p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4 border border-cyan-500/20">
        <div className="flex items-center gap-3.5">
          <MitsLogo size={42} />
          <div>
            <div className="flex items-center gap-2">
              <HardHat className="w-4 h-4 text-cyan-300" />
              <span className="text-xs font-medium text-cyan-300">
                Worker Maintenance Portal
              </span>
            </div>
            <h1 className="font-display text-xl sm:text-2xl font-bold text-white mt-0.5">
              {technician?.name ?? 'Assigned Crew'}
            </h1>
            <p className="text-xs text-slate-400 flex flex-wrap items-center gap-x-3 gap-y-1 mt-0.5">
              <span className="capitalize">
                Specialty: {(technician?.specialty ?? 'maintenance').replace('_', ' ')}
              </span>
              {technician?.phone && (
                <span className="inline-flex items-center gap-1 font-mono-tabular">
                  <Phone className="w-3 h-3 text-slate-500" />
                  {technician.phone}
                </span>
              )}
            </p>
          </div>
        </div>

        <div className="rounded-xl bg-white/[0.04] border border-white/10 px-3.5 py-2 text-xs text-slate-300 max-w-xs">
          <p className="font-medium text-white">Verification Policy</p>
          <p className="text-slate-400 mt-0.5">
            Attach repair photos and mark tasks <strong className="text-indigo-300">Completed</strong>. Admin verifies every fix before official resolution.
          </p>
        </div>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Assigned / Pending', value: counts.pending, tone: 'text-cyan-300' },
          { label: 'Work in Progress', value: counts.inProgress, tone: 'text-sky-300' },
          { label: 'Awaiting Verification', value: counts.completed, tone: 'text-indigo-300' },
          { label: 'Verified Resolved', value: counts.resolved, tone: 'text-emerald-300' },
        ].map((kpi, idx) => (
          <motion.div
            key={kpi.label}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.28, delay: idx * 0.05, ease: [0.16, 1, 0.3, 1] }}
            className="glass-card glass-card-hover rounded-2xl p-4 sm:p-5"
          >
            <p className="text-xs text-slate-400">{kpi.label}</p>
            <p className={`font-mono-tabular text-2xl font-bold mt-1 ${kpi.tone}`}>
              {loading ? '—' : kpi.value}
            </p>
          </motion.div>
        ))}
      </div>

      {/* Filter & Search Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'all', label: `All (${issues.length})` },
              { id: 'pending', label: `Assigned (${counts.pending})` },
              { id: 'in_progress', label: `Work in Progress (${counts.inProgress})` },
              { id: 'completed', label: `Awaiting Verification (${counts.completed})` },
              { id: 'resolved', label: `Verified Resolved (${counts.resolved})` },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setFilter(item.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-medium border transition-colors ${
                filter === item.id
                  ? 'bg-cyan-500/20 text-white border-cyan-400/40'
                  : 'bg-white/[0.03] text-slate-400 border-white/10 hover:text-white'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search ticket, room, title..."
            className="w-full rounded-xl bg-[#0B101D] border border-white/12 pl-9 pr-3 py-2 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-cyan-400"
          />
        </div>
      </div>

      {/* Main Split View */}
      {loading ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 space-y-3">
            {[1, 2, 3].map((n) => (
              <div key={n} className="h-28 rounded-2xl bg-white/[0.04] animate-pulse" />
            ))}
          </div>
          <div className="lg:col-span-5 h-72 rounded-2xl bg-white/[0.04] animate-pulse" />
        </div>
      ) : filteredIssues.length === 0 ? (
        <div className="glass-card rounded-2xl p-10 text-center space-y-2">
          <ClipboardCheck className="w-8 h-8 text-cyan-400 mx-auto" />
          <p className="font-display text-base font-semibold text-white">
            No assigned complaints in this view
          </p>
          <p className="text-xs text-slate-400">
            New tasks dispatched to {technician?.name ?? 'your profile'} from the Admin Console will appear here automatically.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Task List */}
          <div className="lg:col-span-7 space-y-3">
            {filteredIssues.map((issue) => {
              const active = selectedIssue?.id === issue.id;
              return (
                <button
                  key={issue.id}
                  type="button"
                  onClick={() => handleSelectTask(issue.id)}
                  className={`w-full text-left glass-card rounded-2xl p-4 sm:p-5 transition-colors border ${
                    active
                      ? 'border-cyan-400/60 bg-cyan-500/[0.06]'
                      : 'border-white/[0.08] hover:border-white/20'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono-tabular text-xs font-semibold text-cyan-300">
                      {issue.ticket_id}
                    </span>
                    <div className="flex items-center gap-2">
                      <UrgencyBadge urgency={issue.urgency} />
                      <StatusBadge status={issue.status} />
                    </div>
                  </div>

                  <h2 className="font-display text-sm sm:text-base font-semibold text-white mt-2">
                    {issue.title}
                  </h2>

                  <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-400">
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5 text-cyan-400" />
                      {issue.room?.name ?? issue.room_id} ({issue.room_id})
                    </span>
                    <span>{issue.category}</span>
                    <span className="inline-flex items-center gap-1 font-mono-tabular">
                      <CalendarClock className="w-3.5 h-3.5 text-slate-500" />
                      Assigned:{' '}
                      {new Date(issue.assigned_at ?? issue.created_at).toLocaleDateString()}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Detail & Status Update Panel */}
          <AnimatePresence mode="wait">
          {selectedIssue && (
            <motion.div
              key={selectedIssue.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              className="lg:col-span-5 glass-card rounded-2xl p-5 sm:p-6 space-y-5 sticky top-20 border border-white/12"
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono-tabular text-xs font-semibold text-cyan-300">
                    {selectedIssue.ticket_id}
                  </span>
                  <div className="flex items-center gap-2">
                    <UrgencyBadge urgency={selectedIssue.urgency} />
                    <StatusBadge status={selectedIssue.status} />
                  </div>
                </div>
                <h2 className="font-display text-lg font-bold text-white">
                  {selectedIssue.title}
                </h2>
                <p className="text-xs text-slate-400">
                  {selectedIssue.room?.name ?? selectedIssue.room_id} ·{' '}
                  {selectedIssue.room?.building ?? 'MITS Campus'} ({selectedIssue.room?.floor ?? 'GF'})
                </p>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] font-mono-tabular text-slate-400">
                  <span>
                    Assigned:{' '}
                    {new Date(selectedIssue.assigned_at ?? selectedIssue.created_at).toLocaleString()}
                  </span>
                  <span>
                    Reported: {new Date(selectedIssue.created_at).toLocaleDateString()}
                  </span>
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-white/[0.03] border border-white/[0.07] text-sm text-slate-300 leading-relaxed">
                {selectedIssue.description}
              </div>

              {selectedIssue.photo_urls.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-xs font-medium text-slate-400">Student-Uploaded Photos</p>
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
                          alt={`Student photo ${idx + 1}`}
                          className="w-full h-full object-cover"
                        />
                      </a>
                    ))}
                  </div>
                </div>
              )}

              {selectedIssue.completion_photo_urls &&
                selectedIssue.completion_photo_urls.length > 0 && (
                  <div className="space-y-1.5">
                    <p className="text-xs font-medium text-emerald-300">
                      Uploaded Completion Proof ({selectedIssue.completion_photo_urls.length})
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
                            alt={`Completion proof ${idx + 1}`}
                            className="w-full h-full object-cover"
                          />
                        </a>
                      ))}
                    </div>
                  </div>
                )}

              {selectedIssue.status === 'resolved' ? (
                <div className="rounded-xl border border-emerald-400/35 bg-emerald-500/12 p-4 flex items-start gap-2.5 text-xs text-emerald-200">
                  <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold">Verified &amp; Resolved by Admin</p>
                    <p className="text-emerald-200/80 mt-0.5">
                      This task has been inspected and officially closed by MITS Estates.
                    </p>
                  </div>
                </div>
              ) : (
                <div className="space-y-3.5 pt-2 border-t border-white/[0.08]">
                  {selectedIssue.status === 'completed' && (
                    <div className="rounded-xl border border-indigo-400/35 bg-indigo-500/12 p-3 text-xs text-indigo-200 flex items-start gap-2">
                      <CheckCheck className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>
                        Submitted for Admin Verification. Waiting for Estates inspection to officially mark Resolved.
                      </span>
                    </div>
                  )}

                  {/* Multi-photo completion evidence uploader */}
                  <div className="space-y-2">
                    <span className="block text-xs font-medium text-slate-300">
                      Upload Completion Photos (optional, max {MAX_PHOTOS} total)
                    </span>
                    <label
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={(e) => {
                        e.preventDefault();
                        handleCompletionFilesSelected(e.dataTransfer.files);
                      }}
                      className="flex items-center justify-center gap-2 rounded-xl border border-dashed border-white/20 hover:border-cyan-400/60 bg-white/[0.02] hover:bg-cyan-500/[0.05] px-3 py-3 text-xs text-slate-300 cursor-pointer transition-colors"
                    >
                      <UploadCloud className="w-4 h-4 text-cyan-300 shrink-0" />
                      <span>Drop repair proof photos or click to browse</span>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        multiple
                        onChange={(e) => handleCompletionFilesSelected(e.target.files)}
                        className="sr-only"
                      />
                    </label>

                    {completionPreviews.length > 0 && (
                      <div className="grid grid-cols-3 gap-2">
                        {completionPreviews.map((src, idx) => (
                          <div
                            key={src}
                            className="relative rounded-xl overflow-hidden border border-cyan-400/30 aspect-square bg-black/40"
                          >
                            <img
                              src={src}
                              alt={`Completion upload preview ${idx + 1}`}
                              className="w-full h-full object-cover"
                            />
                            <button
                              type="button"
                              aria-label="Remove completion photo"
                              onClick={() =>
                                setCompletionFiles((prev) => prev.filter((_, i) => i !== idx))
                              }
                              className="absolute top-1 right-1 w-6 h-6 rounded-lg bg-black/75 text-white hover:bg-amber-600 flex items-center justify-center"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}

                    {completionPreviews.length === 0 &&
                      (selectedIssue.completion_photo_urls?.length ?? 0) === 0 && (
                        <p className="text-[11px] text-slate-500 inline-flex items-center gap-1.5">
                          <ImagePlus className="w-3.5 h-3.5" />
                          Adding after-repair photos speeds up Admin verification.
                        </p>
                      )}
                  </div>

                  <div>
                    <label htmlFor="worker-note" className="block text-xs font-medium text-slate-300 mb-1.5">
                      Work Note / Action Taken (Optional)
                    </label>
                    <textarea
                      id="worker-note"
                      rows={2}
                      value={workNote}
                      onChange={(e) => setWorkNote(e.target.value)}
                      placeholder="e.g. Replaced capacitor and tested fan speed..."
                      className="w-full rounded-xl bg-[#0B101D] border border-white/12 px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-cyan-400"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      disabled={updatingId === selectedIssue.id || selectedIssue.status === 'in_progress'}
                      onClick={() => void handleWorkerAction(selectedIssue, 'in_progress')}
                      className="py-2.5 px-3 rounded-xl text-xs font-semibold border border-sky-400/40 bg-sky-500/15 hover:bg-sky-500/25 text-sky-200 inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
                    >
                      {updatingId === selectedIssue.id ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Wrench className="w-3.5 h-3.5" />
                      )}
                      <span>Work in Progress</span>
                    </button>

                    <button
                      type="button"
                      disabled={updatingId === selectedIssue.id || selectedIssue.status === 'completed'}
                      onClick={() => void handleWorkerAction(selectedIssue, 'completed')}
                      className="py-2.5 px-3 rounded-xl text-xs font-semibold btn-gradient text-white inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
                    >
                      {updatingId === selectedIssue.id ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      )}
                      <span>Mark Completed</span>
                    </button>
                  </div>
                </div>
              )}
            </motion.div>
          )}
          </AnimatePresence>
        </div>
      )}
    </div>
  );
}
