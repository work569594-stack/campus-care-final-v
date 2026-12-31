import { useEffect, useState } from 'react';
import {
  ArrowRight,
  Building2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  ShieldCheck,
} from 'lucide-react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { MitsLogo } from '@/src/components/MitsLogo';
import { useAuth } from '@/src/context/AuthContext';
import { useToast } from '@/src/context/ToastContext';
import { apiFetch } from '@/src/lib/api';
import { getGoogleAuthStatus } from '@/src/lib/data';
import type { GoogleAuthStatus } from '@/src/types/campus';

type LoginMode = 'institute' | 'email' | 'forgot';

declare global {
  interface Window {
    google?: {
      accounts?: {
        id?: {
          initialize: (opts: {
            client_id: string;
            callback: (resp: { credential?: string }) => void;
          }) => void;
          prompt: () => void;
        };
      };
    };
  }
}

export function StudentLoginPage() {
  const { signIn, signInWithInstituteId, signInWithGoogleToken, user, isAdmin, isFaculty, accountStatus } =
    useAuth();
  const { pushToast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from ?? null;

  const [mode, setMode] = useState<LoginMode>('institute');
  const [instituteId, setInstituteId] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [forgotId, setForgotId] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [forgotMessage, setForgotMessage] = useState<string | null>(null);
  const [googleStatus, setGoogleStatus] = useState<GoogleAuthStatus | null>(null);
  const [googleInfo, setGoogleInfo] = useState<string | null>(null);
  const [needsAdminSetup, setNeedsAdminSetup] = useState(false);

  useEffect(() => {
    getGoogleAuthStatus()
      .then((s) => setGoogleStatus(s))
      .catch(() => setGoogleStatus({ configured: false, domainConfigured: false, clientId: null, workspaceDomainLabel: null }));
    apiFetch<{ needsAdminSetup: boolean }>('/api/auth/admin/status')
      .then((s) => setNeedsAdminSetup(Boolean(s.needsAdminSetup)))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!user) return;
    if (accountStatus && accountStatus !== 'active' && !isAdmin) {
      navigate('/pending-approval', { replace: true });
      return;
    }
    if (from) {
      navigate(from, { replace: true });
    } else if (isAdmin) {
      navigate('/admin', { replace: true });
    } else if (isFaculty) {
      navigate('/faculty', { replace: true });
    } else {
      navigate('/student', { replace: true });
    }
  }, [user, isAdmin, isFaculty, accountStatus, from, navigate]);

  const routeAfterLogin = (payload: { isAdmin?: boolean; isFaculty?: boolean; accountStatus?: string | null }) => {
    if (payload.accountStatus && payload.accountStatus !== 'active' && !payload.isAdmin) {
      navigate('/pending-approval', { replace: true });
      return;
    }
    if (from) {
      navigate(from, { replace: true });
      return;
    }
    if (payload.isAdmin) navigate('/admin', { replace: true });
    else if (payload.isFaculty) navigate('/faculty', { replace: true });
    else navigate('/student', { replace: true });
  };

  const handleGoogleSignIn = async () => {
    setError(null);
    setGoogleInfo(null);
    if (!googleStatus?.configured || !googleStatus.clientId || !googleStatus.domainConfigured) {
      setGoogleInfo(
        'Google Workspace sign-in requires GOOGLE_CLIENT_ID and GOOGLE_WORKSPACE_DOMAIN to be configured on the server by the administrator. You can sign in with your Institute ID or explore Demo Mode.',
      );
      return;
    }

    setGoogleBusy(true);
    try {
      await new Promise<void>((resolve, reject) => {
        if (window.google?.accounts?.id) {
          resolve();
          return;
        }
        const script = document.createElement('script');
        script.src = 'https://accounts.google.com/gsi/client';
        script.async = true;
        script.onload = () => resolve();
        script.onerror = () => reject(new Error('Failed to load Google Identity Services.'));
        document.head.appendChild(script);
      });

      window.google?.accounts?.id?.initialize({
        client_id: googleStatus.clientId,
        callback: async (response) => {
          if (!response.credential) {
            setError('Google authentication did not return a valid token.');
            setGoogleBusy(false);
            return;
          }
          try {
            const payload = await signInWithGoogleToken(response.credential);
            pushToast({
              title: payload.accountStatus === 'pending_approval' ? 'Account created — verification pending' : 'Signed in with Google',
              variant: 'success',
            });
            routeAfterLogin(payload);
          } catch (err) {
            setError(err instanceof Error ? err.message : 'Google Workspace sign-in failed.');
          } finally {
            setGoogleBusy(false);
          }
        },
      });
      window.google?.accounts?.id?.prompt();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to start Google sign-in.');
      setGoogleBusy(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setForgotMessage(null);
    setBusy(true);

    try {
      if (mode === 'institute') {
        const payload = await signInWithInstituteId(instituteId.trim(), password);
        pushToast({ title: 'Welcome back', description: 'Signed in with Institute ID.', variant: 'success' });
        routeAfterLogin(payload);
      } else if (mode === 'email') {
        await signIn(email.trim(), password);
        pushToast({ title: 'Welcome back', variant: 'success' });
      } else {
        const res = await apiFetch<{ message: string }>('/api/auth/forgot-password', {
          method: 'POST',
          body: JSON.stringify({ identifier: forgotId.trim() }),
        });
        setForgotMessage(res.message);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-12 lg:py-16">
      <div className="grid lg:grid-cols-12 gap-8 items-start">
        {/* Left: Primary Dual-Auth Panel */}
        <div className="lg:col-span-7 glass-card rounded-2xl border border-white/10 p-6 sm:p-8">
          <div className="flex items-center gap-3 mb-6">
            <MitsLogo size={38} />
            <div>
              <h1 className="font-display text-2xl font-semibold text-white tracking-tight">
                Sign in to CampusCare
              </h1>
              <p className="text-xs text-slate-400">
                MITS Gwalior — Institutional Campus Management Platform
              </p>
            </div>
          </div>

          {/* Option 1: Google Workspace SSO */}
          <button
            type="button"
            disabled={googleBusy}
            onClick={() => void handleGoogleSignIn()}
            className="w-full px-4 py-3 rounded-xl border border-white/15 bg-white/[0.06] hover:bg-white/[0.11] text-sm font-medium text-white flex items-center justify-center gap-2.5 transition-colors disabled:opacity-60"
          >
            {googleBusy ? (
              <Loader2 className="w-4 h-4 animate-spin text-cyan-300" />
            ) : (
              <Building2 className="w-4 h-4 text-cyan-300" />
            )}
            <span>Continue with Google</span>
          </button>
          <p className="text-[11px] text-slate-500 mt-1.5 text-center">
            {googleStatus?.configured && googleStatus.domainConfigured
              ? `Restricted to verified ${googleStatus.workspaceDomainLabel} Google Workspace accounts`
              : 'Google Workspace SSO awaits administrator OAuth configuration'}
          </p>

          {googleInfo && (
            <div className="mt-3 rounded-xl border border-cyan-400/25 bg-cyan-500/[0.07] px-3.5 py-2.5 text-xs text-cyan-100 leading-relaxed">
              {googleInfo}
            </div>
          )}

          <div className="my-5 flex items-center gap-3 text-[11px] text-slate-500 uppercase tracking-wider">
            <span className="h-px flex-1 bg-white/[0.08]" />
            <span>or sign in with credentials</span>
            <span className="h-px flex-1 bg-white/[0.08]" />
          </div>

          {/* Mode Tabs: Institute ID | Email | Reset */}
          <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-white/[0.04] border border-white/[0.08] mb-5">
            {(
              [
                { id: 'institute', label: 'Institute ID' },
                { id: 'email', label: 'Email' },
                { id: 'forgot', label: 'Reset Password' },
              ] as Array<{ id: LoginMode; label: string }>
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setMode(tab.id);
                  setError(null);
                  setForgotMessage(null);
                }}
                className={`py-2 px-2 rounded-lg text-[11px] sm:text-xs font-medium transition-colors text-center leading-tight ${
                  mode === tab.id
                    ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-400/30'
                    : 'text-slate-400 hover:text-white border border-transparent'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {error && (
            <div className="mb-4 rounded-xl border border-amber-400/30 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-300">
              {error}
            </div>
          )}
          {forgotMessage && (
            <div className="mb-4 rounded-xl border border-emerald-400/30 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-300 leading-relaxed">
              {forgotMessage}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'institute' && (
              <>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">
                    Unique Institute ID / Enrollment Number
                  </label>
                  <input
                    type="text"
                    required
                    value={instituteId}
                    onChange={(e) => setInstituteId(e.target.value.toUpperCase())}
                    placeholder="e.g. BTCS26O1050"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-white/[0.04] border border-white/10 text-sm text-white font-mono-tabular placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">Password</label>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter your password"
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
              </>
            )}

            {mode === 'email' && (
              <>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">
                    Registered Email
                  </label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@institution.edu"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-white/[0.04] border border-white/10 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">Password</label>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter your password"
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
              </>
            )}

            {mode === 'forgot' && (
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Institute ID or Registered Email
                </label>
                <input
                  type="text"
                  required
                  value={forgotId}
                  onChange={(e) => setForgotId(e.target.value)}
                  placeholder="Enter your Institute ID or email"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white/[0.04] border border-white/10 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
                />
                <p className="text-[11px] text-slate-500 mt-1.5">
                  For account security, recovery requests are handled without exposing whether an account exists.
                </p>
              </div>
            )}

            <button
              type="submit"
              disabled={busy}
              className="w-full py-2.5 rounded-xl text-sm font-medium btn-gradient text-white flex items-center justify-center gap-2 disabled:opacity-60"
            >
              {busy && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>
                {mode === 'institute'
                  ? 'Sign In with Institute ID'
                  : mode === 'email'
                    ? 'Sign In with Email'
                    : 'Request Password Recovery'}
              </span>
            </button>
          </form>

          <div className="mt-6 pt-5 border-t border-white/[0.07] space-y-3">
            {needsAdminSetup && (
              <div className="rounded-xl border border-indigo-400/25 bg-indigo-500/[0.07] px-3.5 py-2.5 text-xs text-violet-300 flex flex-wrap items-center justify-between gap-2">
                <span>Setting up this campus instance for the first time?</span>
                <Link to="/admin/login" className="font-semibold text-violet-300 hover:text-white underline underline-offset-2">
                  Initialize Admin Account
                </Link>
              </div>
            )}
            <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-slate-400">
              <span>
                New student?{' '}
                <Link to="/register" className="text-cyan-300 hover:text-cyan-200 font-medium">
                  Request verification
                </Link>
              </span>
              <div className="flex items-center gap-4">
                <Link to="/worker/login" className="hover:text-white transition-colors">
                  Worker Portal
                </Link>
                <Link to="/admin/login" className="hover:text-white transition-colors">
                  Admin Login
                </Link>
              </div>
            </div>
          </div>
        </div>

        {/* Right: Option 3 — Explore Demo CampusCare + Security Notice */}
        <div className="lg:col-span-5 space-y-5">
          <div className="glass-card rounded-2xl border border-amber-400/20 bg-amber-500/[0.03] p-6">
            <div className="flex items-center gap-2.5 mb-2">
              <Eye className="w-4 h-4 text-amber-300" />
              <h2 className="font-display text-base font-semibold text-white">
                Explore Demo CampusCare
              </h2>
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">
              Preview CampusCare workflows across <strong className="text-white">Student</strong>,{' '}
              <strong className="text-white">Faculty</strong>, and{' '}
              <strong className="text-white">Administrator</strong> dashboards using strictly isolated
              fictional data. Zero production access required.
            </p>
            <Link
              to="/demo"
              className="mt-5 w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-amber-400/35 bg-amber-500/15 hover:bg-amber-500/25 text-sm font-medium text-amber-100 transition-colors"
            >
              <span>Launch Demo Selector</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>

          <div className="rounded-xl border border-white/[0.08] bg-[#0B101D]/55 p-6 space-y-4">
            <div className="flex items-start gap-3">
              <ShieldCheck className="w-4 h-4 text-cyan-300 shrink-0 mt-0.5" />
              <div>
                <h3 className="text-xs font-semibold text-white">Controlled Institutional Verification</h3>
                <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                  New registrations are reviewed by campus administrators before receiving access to
                  protected reporting and tracking tools.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <KeyRound className="w-4 h-4 text-violet-300 shrink-0 mt-0.5" />
              <div>
                <h3 className="text-xs font-semibold text-white">Dual-Method Account Linking</h3>
                <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                  Link your Institute ID credentials and Google Workspace account under one profile
                  after verified sign-in.
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
