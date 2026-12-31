import { CheckCircle2, Clock, RefreshCw, XCircle } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '@/src/context/AuthContext';

export function PendingApprovalPage() {
  const { user, profile, accountStatus, pendingRegistration, refreshProfile, signOut } = useAuth();

  const isRejected = accountStatus === 'rejected' || pendingRegistration?.status === 'REJECTED';
  const isApproved = accountStatus === 'active';

  return (
    <div className="max-w-xl mx-auto px-4 py-16">
      <div className="glass-card rounded-2xl border border-white/10 p-8">
        <div className="flex items-center gap-3 mb-6">
          <div
            className={`w-11 h-11 rounded-xl border flex items-center justify-center shrink-0 ${
              isApproved
                ? 'border-emerald-400/35 bg-emerald-500/10 text-emerald-300'
                : isRejected
                  ? 'border-rose-400/35 bg-rose-500/10 text-rose-300'
                  : 'border-amber-400/35 bg-amber-500/10 text-amber-300'
            }`}
          >
            {isApproved ? (
              <CheckCircle2 className="w-5 h-5" />
            ) : isRejected ? (
              <XCircle className="w-5 h-5" />
            ) : (
              <Clock className="w-5 h-5" />
            )}
          </div>
          <div>
            <h1 className="font-display text-xl font-semibold text-white">
              {isApproved
                ? 'Account Verified'
                : isRejected
                  ? 'Registration Not Approved'
                  : 'Verification Pending'}
            </h1>
            <p className="text-xs text-slate-400 mt-0.5">
              Status: {pendingRegistration?.status ?? (isApproved ? 'APPROVED' : 'PENDING_APPROVAL')}
            </p>
          </div>
        </div>

        <p className="text-sm text-slate-300 leading-relaxed">
          {isApproved
            ? 'Your institutional account has been verified and activated. You can now access CampusCare portals.'
            : isRejected
              ? pendingRegistration?.admin_note ||
                'Your registration request was not approved by the administrator. Please contact Campus Estates administration if you need assistance.'
              : 'Your registration request has been submitted for administrator verification. Once approved, you will gain full access to submit complaints, track repairs, and view institutional notices.'}
        </p>

        {(pendingRegistration || profile) && (
          <dl className="mt-6 rounded-xl border border-white/[0.08] bg-white/[0.02] divide-y divide-white/[0.06] text-xs">
            <div className="px-4 py-2.5 flex justify-between gap-4">
              <dt className="text-slate-400">Name</dt>
              <dd className="text-slate-100 font-medium text-right">
                {pendingRegistration?.full_name || profile?.full_name || '—'}
              </dd>
            </div>
            <div className="px-4 py-2.5 flex justify-between gap-4">
              <dt className="text-slate-400">Institute ID</dt>
              <dd className="text-cyan-300 font-mono-tabular text-right">
                {pendingRegistration?.institute_id || profile?.institute_id || 'Not submitted'}
              </dd>
            </div>
            <div className="px-4 py-2.5 flex justify-between gap-4">
              <dt className="text-slate-400">Email</dt>
              <dd className="text-slate-200 text-right truncate">
                {pendingRegistration?.email || user?.email || '—'}
              </dd>
            </div>
            {pendingRegistration?.department_name && (
              <div className="px-4 py-2.5 flex justify-between gap-4">
                <dt className="text-slate-400">Department</dt>
                <dd className="text-slate-200 text-right">{pendingRegistration.department_name}</dd>
              </div>
            )}
          </dl>
        )}

        <div className="mt-6 flex flex-wrap items-center gap-3">
          {isApproved ? (
            <Link
              to="/student"
              className="px-4 py-2 rounded-xl text-sm font-medium btn-gradient text-white"
            >
              Open Student Dashboard
            </Link>
          ) : !pendingRegistration ? (
            <Link
              to="/register"
              className="px-4 py-2 rounded-xl text-sm font-medium btn-gradient text-white"
            >
              Complete Verification Request
            </Link>
          ) : (
            <button
              type="button"
              onClick={() => void refreshProfile()}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium border border-white/15 text-slate-200 hover:bg-white/[0.06]"
            >
              <RefreshCw className="w-4 h-4" />
              Refresh Status
            </button>
          )}
          <Link
            to="/demo"
            className="px-4 py-2 rounded-xl text-sm font-medium border border-white/10 text-slate-300 hover:text-white hover:bg-white/[0.05]"
          >
            Explore Demo
          </Link>
          {user && (
            <button
              type="button"
              onClick={() => void signOut()}
              className="ml-auto text-xs text-slate-400 hover:text-amber-300"
            >
              Sign out
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
