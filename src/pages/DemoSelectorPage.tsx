import { ArrowRight, GraduationCap, Shield, UserCheck } from 'lucide-react';
import { Link } from 'react-router-dom';

const DEMO_ROLES = [
  {
    role: 'student' as const,
    title: 'Student Demo',
    subtitle: 'Sample Student Portal',
    description:
      'Explore complaint tracking, campus announcements, notifications, and profile settings using fictional student entries.',
    to: '/demo/student',
    Icon: UserCheck,
    accent: 'text-cyan-300 border-cyan-400/25 bg-cyan-500/10',
  },
  {
    role: 'faculty' as const,
    title: 'Faculty Demo',
    subtitle: 'Sample Department View',
    description:
      'Review department-scoped complaints, inspect sample student verification requests, and preview faculty notices.',
    to: '/demo/faculty',
    Icon: GraduationCap,
    accent: 'text-violet-300 border-indigo-400/25 bg-indigo-500/10',
  },
  {
    role: 'admin' as const,
    title: 'Administrator Demo',
    subtitle: 'Sample Governance Console',
    description:
      'Inspect sample registration approval queues, user roles, complaint triage, announcements, audit logs, and settings.',
    to: '/demo/admin',
    Icon: Shield,
    accent: 'text-violet-300 border-indigo-400/25 bg-indigo-500/10',
  },
];

export function DemoSelectorPage() {
  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-14">
      <div className="max-w-2xl mb-10">
        <p className="text-xs font-semibold tracking-[0.18em] uppercase text-amber-300">
          Isolated Sandbox Environment
        </p>
        <h1 className="font-display text-3xl sm:text-4xl font-semibold text-white tracking-tight mt-2">
          Explore Demo CampusCare
        </h1>
        <p className="text-sm text-slate-400 mt-3 leading-relaxed">
          Select a role perspective below to inspect CampusCare with completely fictional sample
          records. Demo Mode never exposes real user data and blocks all real database mutations.
        </p>
      </div>

      <div className="grid md:grid-cols-3 gap-6">
        {DEMO_ROLES.map(({ role, title, subtitle, description, to, Icon, accent }) => (
          <Link
            key={role}
            to={to}
            className="glass-card glass-card-hover rounded-2xl border border-white/10 p-6 flex flex-col justify-between group"
          >
            <div>
              <div className={`w-11 h-11 rounded-xl border flex items-center justify-center ${accent}`}>
                <Icon className="w-5 h-5" />
              </div>
              <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500 mt-4">
                {subtitle}
              </p>
              <h2 className="font-display text-lg font-semibold text-white mt-1">{title}</h2>
              <p className="text-xs text-slate-400 mt-2 leading-relaxed">{description}</p>
            </div>
            <div className="mt-6 pt-4 border-t border-white/[0.06] flex items-center justify-between text-xs font-medium text-cyan-300 group-hover:text-cyan-200">
              <span>Enter {title}</span>
              <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" />
            </div>
          </Link>
        ))}
      </div>

      <div className="mt-10 text-center">
        <Link to="/login" className="text-xs text-slate-400 hover:text-white transition-colors">
          Have an institutional account? Return to Sign In →
        </Link>
      </div>
    </div>
  );
}
