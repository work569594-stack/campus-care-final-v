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
    colorClass: 'text-[#FBF3EC] border-[#FBF3EC]/25 bg-transparent',
    Icon: CircleDot,
  },
  acknowledged: {
    label: 'Acknowledged',
    colorClass: 'text-[#C7C2BC] border-[#FBF3EC]/22 bg-transparent',
    Icon: Clock,
  },
  assigned: {
    label: 'Assigned',
    colorClass: 'text-[#FBF3EC] border-[#FBF3EC]/40 bg-[#FBF3EC]/[0.06]',
    Icon: UserCheck,
  },
  in_progress: {
    label: 'Work in Progress',
    colorClass: 'text-[#FBF3EC] border-[#FBF3EC]/55 bg-[#FBF3EC]/[0.1]',
    Icon: Wrench,
  },
  completed: {
    label: 'Awaiting Verification',
    colorClass: 'text-amber-200 border-amber-300/45 bg-amber-500/10',
    Icon: CheckCheck,
  },
  resolved: {
    label: 'Resolved',
    colorClass: 'text-[#0A0A0A] border-[#FBF3EC] bg-[#FBF3EC]',
    Icon: CheckCircle2,
  },
};

export function StatusBadge({ status }: { status: IssueStatus }) {
  const { label, colorClass, Icon } = STATUS_META[status] ?? STATUS_META.reported;
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 border font-mono-tabular text-[10px] uppercase tracking-[0.08em] whitespace-nowrap shrink-0 ${colorClass}`}
    >
      <Icon className="w-3 h-3 shrink-0" />
      <span>{label}</span>
    </span>
  );
}

export function UrgencyBadge({ urgency }: { urgency: IssueUrgency }) {
  if (urgency === 'urgent') {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 border border-amber-300/55 bg-amber-500/12 text-amber-200 font-mono-tabular text-[10px] uppercase tracking-[0.08em] whitespace-nowrap shrink-0">
        <AlertTriangle className="w-3 h-3 shrink-0" />
        <span>Urgent</span>
      </span>
    );
  }
  if (urgency === 'medium') {
    return (
      <span className="inline-flex items-center gap-1.5 font-mono-tabular text-[10px] uppercase tracking-[0.08em] text-[#FBF3EC] whitespace-nowrap shrink-0">
        <span className="w-1.5 h-1.5 rounded-full bg-[#FBF3EC]" aria-hidden="true" />
        <span>Medium</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 font-mono-tabular text-[10px] uppercase tracking-[0.08em] text-[#9A9690] whitespace-nowrap shrink-0">
      <span className="w-1.5 h-1.5 rounded-full bg-[#9A9690]" aria-hidden="true" />
      <span>Low</span>
    </span>
  );
}
