import { Eye, LogOut } from 'lucide-react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useDemo } from '@/src/context/DemoContext';

export function DemoBanner() {
  const location = useLocation();
  const navigate = useNavigate();
  const { demoRole, exitDemo } = useDemo();

  if (!location.pathname.startsWith('/demo')) {
    return null;
  }

  const label =
    demoRole === 'faculty'
      ? 'Faculty Demo'
      : demoRole === 'admin'
        ? 'Administrator Demo'
        : demoRole === 'student'
          ? 'Student Demo'
          : 'Demo Selector';

  return (
    <div className="sticky top-16 z-30 border-b border-amber-400/25 bg-amber-950/75 backdrop-blur-md">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-10 flex items-center justify-between gap-4 text-xs">
        <div className="flex items-center gap-2.5 min-w-0 text-amber-200">
          <Eye className="w-3.5 h-3.5 shrink-0 text-amber-300" />
          <span className="font-semibold tracking-wider uppercase shrink-0">DEMO MODE</span>
          <span className="text-amber-200/70 truncate hidden sm:inline">
            {label} — Isolated fictional data. Production records cannot be modified.
          </span>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <Link
            to="/demo"
            className="text-amber-200/80 hover:text-white transition-colors whitespace-nowrap"
          >
            Switch Role
          </Link>
          <button
            type="button"
            onClick={() => {
              exitDemo();
              navigate('/login');
            }}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-amber-300/35 bg-amber-500/15 hover:bg-amber-500/25 text-amber-100 font-medium transition-colors whitespace-nowrap"
          >
            <LogOut className="w-3 h-3" />
            <span>Exit Demo</span>
          </button>
        </div>
      </div>
    </div>
  );
}
