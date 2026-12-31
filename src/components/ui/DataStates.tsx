import { AlertTriangle, Inbox, Loader2, ShieldAlert } from 'lucide-react';
import { Link } from 'react-router-dom';

export function LoadingState({ label = 'Loading data...' }: { label?: string }) {
  return (
    <div className="rounded-2xl border border-white/[0.08] bg-[#0B101D]/60 px-6 py-12 flex flex-col items-center justify-center gap-3 text-slate-400">
      <Loader2 className="w-5 h-5 animate-spin text-cyan-400" />
      <p className="text-sm">{label}</p>
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="rounded-2xl border border-white/[0.08] bg-[#0B101D]/50 px-6 py-12 text-center">
      <div className="w-10 h-10 rounded-xl border border-white/10 bg-white/[0.03] text-slate-400 flex items-center justify-center mx-auto mb-3">
        <Inbox className="w-5 h-5" />
      </div>
      <h3 className="text-sm font-semibold text-white">{title}</h3>
      <p className="text-xs text-slate-400 mt-1 max-w-sm mx-auto leading-relaxed">{description}</p>
      {action && <div className="mt-4 flex justify-center">{action}</div>}
    </div>
  );
}

export function ErrorState({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div className="rounded-2xl border border-amber-400/25 bg-amber-500/[0.06] px-6 py-8 text-center">
      <AlertTriangle className="w-5 h-5 text-amber-300 mx-auto mb-2" />
      <p className="text-sm font-medium text-amber-100">{message}</p>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="mt-3 px-4 py-1.5 rounded-lg border border-amber-300/30 bg-amber-500/10 hover:bg-amber-500/20 text-xs font-medium text-amber-200 transition-colors"
        >
          Try again
        </button>
      )}
    </div>
  );
}

export function PermissionDeniedState({
  title = 'Access Restricted',
  message = 'You do not have permission to view this section. Please sign in with an authorized institutional account.',
  ctaTo = '/login',
  ctaLabel = 'Go to Sign In',
}: {
  title?: string;
  message?: string;
  ctaTo?: string;
  ctaLabel?: string;
}) {
  return (
    <div className="max-w-lg mx-auto my-16 px-4">
      <div className="rounded-2xl border border-white/10 bg-[#0B101D]/80 p-8 text-center">
        <div className="w-12 h-12 rounded-2xl border border-amber-400/30 bg-amber-500/10 text-amber-300 flex items-center justify-center mx-auto mb-4">
          <ShieldAlert className="w-6 h-6" />
        </div>
        <h1 className="font-display text-xl font-semibold text-white">{title}</h1>
        <p className="text-sm text-slate-400 mt-2 leading-relaxed">{message}</p>
        <div className="mt-6 flex items-center justify-center gap-3">
          <Link
            to={ctaTo}
            className="px-4 py-2 rounded-xl text-sm font-medium btn-gradient text-white"
          >
            {ctaLabel}
          </Link>
          <Link
            to="/"
            className="px-4 py-2 rounded-xl text-sm font-medium border border-white/10 text-slate-300 hover:text-white hover:bg-white/[0.05]"
          >
            Home
          </Link>
        </div>
      </div>
    </div>
  );
}
