import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { motion } from 'motion/react';
import { Eye, EyeOff, HardHat, Loader2, UserCheck, Wrench } from 'lucide-react';
import { MitsLogo } from '@/src/components/MitsLogo';
import { useAuth } from '@/src/context/AuthContext';
import { useSound } from '@/src/context/SoundContext';
import { useToast } from '@/src/context/ToastContext';
import { getWorkerRoster } from '@/src/lib/data';
import { studentSignInSchema, workerRegisterSchema } from '@/src/lib/validation';
import type { Technician, TechnicianSpecialty } from '@/src/types/campus';

type WorkerAuthMode = 'signin' | 'register';

const SPECIALTY_OPTIONS: { value: TechnicianSpecialty; label: string }[] = [
  { value: 'electrical', label: 'Electrical' },
  { value: 'it_network', label: 'IT & Network' },
  { value: 'plumbing', label: 'Plumbing & Washroom' },
  { value: 'carpentry', label: 'Carpentry & Furniture' },
  { value: 'ac', label: 'AC & HVAC' },
];

export function WorkerLoginPage() {
  const [searchParams] = useSearchParams();
  const nextUrl = searchParams.get('next') || '/worker';

  const navigate = useNavigate();
  const { user, isWorker, workerSignIn, workerRegister } = useAuth();
  const { play } = useSound();
  const { pushToast } = useToast();

  const [mode, setMode] = useState<WorkerAuthMode>('signin');
  const [roster, setRoster] = useState<Technician[]>([]);
  const [selectedRosterId, setSelectedRosterId] = useState<string>('');

  const [fullName, setFullName] = useState('');
  const [specialty, setSpecialty] = useState<TechnicianSpecialty>('electrical');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (user && isWorker) {
      navigate(nextUrl, { replace: true });
    }
  }, [user, isWorker, navigate, nextUrl]);

  useEffect(() => {
    getWorkerRoster()
      .then(setRoster)
      .catch(() => setRoster([]));
  }, []);

  const unclaimedRoster = roster.filter((t) => !t.claimed);

  const handleSelectRoster = (id: string) => {
    setSelectedRosterId(id);
    if (!id) {
      setFullName('');
      setPhone('');
      return;
    }
    const found = roster.find((t) => t.id === id);
    if (found) {
      setFullName(found.name);
      setSpecialty(found.specialty);
      setPhone(found.phone);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSubmitting(true);

    try {
      if (mode === 'register') {
        const parsed = workerRegisterSchema.safeParse({
          roster_technician_id: selectedRosterId || null,
          full_name: fullName,
          specialty,
          phone,
          email,
          password,
        });
        if (!parsed.success) {
          throw new Error(parsed.error.issues[0]?.message ?? 'Invalid worker registration details');
        }
        await workerRegister(parsed.data);
        play('success');
        pushToast({
          title: 'Worker portal account activated',
          variant: 'success',
        });
        navigate(nextUrl, { replace: true });
        return;
      }

      const parsed = studentSignInSchema.safeParse({ email, password });
      if (!parsed.success) {
        throw new Error(parsed.error.issues[0]?.message ?? 'Invalid credentials');
      }

      await workerSignIn(parsed.data.email, parsed.data.password);
      play('success');
      pushToast({
        title: 'Signed in to Worker Portal',
        variant: 'success',
      });
      navigate(nextUrl, { replace: true });
    } catch (err) {
      play('error');
      setErrorMsg(err instanceof Error ? err.message : 'Unable to authenticate worker account');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-[82vh] flex items-center justify-center px-4 py-12">
      <motion.div
        initial={{ opacity: 0, y: 16, scale: 0.985 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.34, ease: [0.16, 1, 0.3, 1] }}
        className="glass-card rounded-2xl p-6 sm:p-8 max-w-md w-full space-y-6 border border-cyan-500/20 shadow-2xl"
      >
        <div className="text-center space-y-3">
          <div className="flex justify-center">
            <MitsLogo size={48} />
          </div>
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-medium text-cyan-300 mb-1">
              <HardHat className="w-3.5 h-3.5" />
              <span>MITS Maintenance Crew</span>
            </div>
            <h1 className="font-display text-2xl font-bold text-white">
              {mode === 'signin' ? 'Worker Portal Sign In' : 'Activate Worker Account'}
            </h1>
            <p className="text-xs text-slate-400 mt-1">
              View assigned campus tasks and update work status in real time
            </p>
          </div>
        </div>

        {/* Mode Switch */}
        <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-white/[0.04] border border-white/[0.08]">
          <button
            type="button"
            onClick={() => {
              setErrorMsg(null);
              setMode('signin');
            }}
            className={`py-2 rounded-lg text-xs font-medium transition-colors ${
              mode === 'signin' ? 'bg-cyan-500/20 text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            Worker Sign In
          </button>
          <button
            type="button"
            onClick={() => {
              setErrorMsg(null);
              setMode('register');
            }}
            className={`py-2 rounded-lg text-xs font-medium transition-colors ${
              mode === 'register' ? 'bg-cyan-500/20 text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            Claim Roster / Register
          </button>
        </div>

        {errorMsg && (
          <div
            role="alert"
            className="rounded-xl border border-amber-400/40 bg-amber-500/12 px-3.5 py-2.5 text-xs text-amber-200"
          >
            {errorMsg}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === 'register' && (
            <>
              <div>
                <label htmlFor="wk-roster" className="block text-xs font-medium text-slate-300 mb-1.5">
                  Claim Existing Roster Profile (Optional)
                </label>
                <select
                  id="wk-roster"
                  value={selectedRosterId}
                  onChange={(e) => handleSelectRoster(e.target.value)}
                  className="w-full rounded-xl bg-[#0B101D] border border-white/12 px-3 py-2.5 text-sm text-white focus:outline-none focus:ring-2 focus:ring-cyan-400"
                >
                  <option value="">Register as new maintenance worker</option>
                  {unclaimedRoster.map((tech) => (
                    <option key={tech.id} value={tech.id}>
                      {tech.name} ({tech.specialty.replace('_', ' ')})
                    </option>
                  ))}
                </select>
                {unclaimedRoster.length > 0 && (
                  <p className="text-[11px] text-slate-400 mt-1 flex items-center gap-1">
                    <UserCheck className="w-3 h-3 text-cyan-300" />
                    <span>Selecting your roster name links tickets already assigned to you.</span>
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="wk-name" className="block text-xs font-medium text-slate-300 mb-1.5">
                  Full Name
                </label>
                <input
                  id="wk-name"
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Rajesh Verma"
                  className="w-full rounded-xl bg-[#0B101D] border border-white/12 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-cyan-400"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="wk-spec" className="block text-xs font-medium text-slate-300 mb-1.5">
                    Specialty
                  </label>
                  <select
                    id="wk-spec"
                    value={specialty}
                    onChange={(e) => setSpecialty(e.target.value as TechnicianSpecialty)}
                    className="w-full rounded-xl bg-[#0B101D] border border-white/12 px-3 py-2.5 text-sm text-white focus:outline-none focus:ring-2 focus:ring-cyan-400"
                  >
                    {SPECIALTY_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="wk-phone" className="block text-xs font-medium text-slate-300 mb-1.5">
                    Contact Phone
                  </label>
                  <input
                    id="wk-phone"
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91-98262-11001"
                    className="w-full rounded-xl bg-[#0B101D] border border-white/12 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-cyan-400"
                  />
                </div>
              </div>
            </>
          )}

          <div>
            <label htmlFor="wk-email" className="block text-xs font-medium text-slate-300 mb-1.5">
              Worker Email
            </label>
            <input
              id="wk-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="worker@mitsgwalior.in"
              className="w-full rounded-xl bg-[#0B101D] border border-white/12 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-cyan-400"
            />
          </div>

          <div>
            <label htmlFor="wk-pass" className="block text-xs font-medium text-slate-300 mb-1.5">
              {mode === 'register' ? 'Create Password (min 8 chars)' : 'Password'}
            </label>
            <div className="relative">
              <input
                id="wk-pass"
                type={showPassword ? 'text' : 'password'}
                required
                minLength={mode === 'register' ? 8 : 6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full rounded-xl bg-[#0B101D] border border-white/12 pl-3.5 pr-10 py-2.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-cyan-400"
              />
              <button
                type="button"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                onClick={() => setShowPassword((s) => !s)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 px-4 rounded-xl text-sm font-semibold btn-gradient text-white flex items-center justify-center gap-2 disabled:opacity-60"
          >
            {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Wrench className="w-4 h-4" />}
            <span>{mode === 'signin' ? 'Sign In to Worker Portal' : 'Activate & Open Worker Portal'}</span>
          </button>
        </form>

        <div className="pt-2 border-t border-white/[0.08] flex items-center justify-between text-xs text-slate-400">
          <Link to="/login" className="hover:text-white">
            Student Login
          </Link>
          <Link to="/admin/login" className="hover:text-white text-violet-300">
            Admin Console
          </Link>
        </div>
      </motion.div>
    </div>
  );
}
