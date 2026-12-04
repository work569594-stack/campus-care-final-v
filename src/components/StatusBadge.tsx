import {
  AlertTriangle,
  CheckCheck,
  CheckCircle2,
  CircleDot,
  Clock,
  UserCheck,
  Wrench,
} from 'lucide-react';
import type { IssueStatus, IssueUrgency } from '@/src/types/campus';

const STATUS_META: Record<
  IssueStatus,
  { label: string; colorClass: string; Icon: typeof CircleDot }
> = {
  reported: {
    label: 'Pending',
    colorClass: 'text-slate-200 bg-slate-500/15 border-slate-400/35',
    Icon: CircleDot,
  },
  acknowledged: {
    label: 'Acknowledged',
    colorClass: 'text-slate-300 bg-slate-500/12 border-slate-400/30',
    Icon: Clock,
  },
  assigned: {
    label: 'Assigned',
    colorClass: 'text-orange-300 bg-orange-500/15 border-orange-400/35',
    Icon: UserCheck,
  },
  in_progress: {
    label: 'Work in Progress',
    colorClass: 'text-blue-300 bg-blue-500/15 border-blue-400/35',
    Icon: Wrench,
  },
  completed: {
    label: 'Awaiting Verification',
    colorClass: 'text-purple-300 bg-purple-500/15 border-purple-400/35',
    Icon: CheckCheck,
  },
  resolved: {
    label: 'Resolved',
    colorClass: 'text-green-300 bg-green-500/15 border-green-400/40',
    Icon: CheckCircle2,
  },
};

export function StatusBadge({ status }: { status: IssueStatus }) {
  const { label, colorClass, Icon } = STATUS_META[status] ?? STATUS_META.reported;
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-medium whitespace-nowrap shrink-0 ${colorClass}`}
    >
      <Icon className="w-3.5 h-3.5 shrink-0" />
      <span>{label}</span>
    </span>
  );
}

export function UrgencyBadge({ urgency }: { urgency: IssueUrgency }) {
  if (urgency === 'urgent') {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-amber-400/40 bg-amber-500/15 text-amber-300 text-xs font-medium whitespace-nowrap shrink-0">
        <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
        <span>Urgent</span>
      </span>
    );
  }
  if (urgency === 'medium') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-cyan-300 whitespace-nowrap shrink-0">
        <span className="w-1.5 h-1.5 rounded-full bg-cyan-400" aria-hidden="true" />
        <span>Medium</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 whitespace-nowrap shrink-0">
      <span className="w-1.5 h-1.5 rounded-full bg-slate-500" aria-hidden="true" />
      <span>Low</span>
    </span>
  );
}
