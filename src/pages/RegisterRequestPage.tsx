import { useEffect, useState } from 'react';
import { ArrowLeft, Eye, EyeOff, Loader2, ShieldCheck } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '@/src/context/AuthContext';
import { useToast } from '@/src/context/ToastContext';
import { getDepartments } from '@/src/lib/data';
import type { Department } from '@/src/types/campus';

export function RegisterRequestPage() {
  const { user, profile, submitRegistrationRequest } = useAuth();
  const { pushToast } = useToast();
  const navigate = useNavigate();

  const [departments, setDepartments] = useState<Department[]>([]);
  const [fullName, setFullName] = useState(profile?.full_name ?? '');
  const [instituteId, setInstituteId] = useState(profile?.institute_id ?? '');
  const [email, setEmail] = useState(user?.email ?? '');
  const [departmentId, setDepartmentId] = useState(profile?.department_id ?? '');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    getDepartments()
      .then((rows) => {
        if (!active) return;
        setDepartments(rows);
        setDepartmentId((curr) => curr || rows[0]?.id || '');
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (user?.email) {
      setEmail((curr) => curr || user.email);
    }
    if (profile?.full_name) {
      setFullName((curr) => curr || profile.full_name || '');
    }
  }, [user?.email, profile?.full_name]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await submitRegistrationRequest({
        full_name: fullName.trim(),
        institute_id: instituteId.trim().toUpperCase(),
        email: email.trim().toLowerCase(),
        department_id: departmentId,
        password: user ? undefined : password,
      });
      pushToast({
        title: 'Verification request submitted',
        description: 'Your account is pending administrator approval.',
        variant: 'success',
      });
      navigate('/pending-approval');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not submit registration request.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-lg mx-auto px-4 py-12">
      <Link
        to="/login"
        className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-white mb-6 transition-colors"
      >
        <ArrowLeft className="w-3.5 h-3.5" />
        Back to Sign In
      </Link>

      <div className="glass-card rounded-2xl border border-white/10 p-7 sm:p-8">
        <div className="flex items-center gap-3 mb-2">
          <div className="w-10 h-10 rounded-xl border border-cyan-400/25 bg-cyan-500/10 text-cyan-300 flex items-center justify-center">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <h1 className="font-display text-xl font-semibold text-white">
              Request Institutional Access
            </h1>
            <p className="text-xs text-slate-400">
              Verified by Campus Administration before activation
            </p>
          </div>
        </div>

        <p className="text-xs text-slate-400 leading-relaxed mt-3 mb-6">
          Submit your unique Institute ID and department details. New accounts start in{' '}
          <span className="text-amber-300 font-medium">PENDING_APPROVAL</span> status until reviewed
          by an administrator.
        </p>

        {error && (
          <div className="mb-4 rounded-xl border border-amber-400/30 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-300">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">Full Name</label>
            <input
              type="text"
              required
              minLength={2}
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="e.g. Aarav Sharma"
              className="w-full px-3.5 py-2.5 rounded-xl bg-white/[0.04] border border-white/10 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
            />
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Institute ID / Enrollment No.
              </label>
              <input
                type="text"
                required
                value={instituteId}
                onChange={(e) => setInstituteId(e.target.value.toUpperCase())}
                placeholder="BTCS26O1050"
                className="w-full px-3.5 py-2.5 rounded-xl bg-white/[0.04] border border-white/10 text-sm text-white font-mono-tabular placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">Department</label>
              <select
                required
                value={departmentId}
                onChange={(e) => setDepartmentId(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#0B101D] border border-white/10 text-sm text-white focus:outline-none focus:border-cyan-400"
              >
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              Institutional Email
            </label>
            <input
              type="email"
              required
              readOnly={Boolean(user)}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@institution.edu"
              className="w-full px-3.5 py-2.5 rounded-xl bg-white/[0.04] border border-white/10 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-400 read-only:opacity-70"
            />
          </div>

          {!user && (
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Create Password (for Institute ID Login)
              </label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimum 8 characters"
                  className="w-full pl-3.5 pr-10 py-2.5 rounded-xl bg-white/[0.04] border border-white/10 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 rounded-xl text-sm font-medium btn-gradient text-white flex items-center justify-center gap-2 disabled:opacity-60"
          >
            {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>Submit for Verification</span>
          </button>
        </form>
      </div>
    </div>
  );
}
