import { ArrowLeft, Compass } from 'lucide-react';
import { Link } from 'react-router-dom';

export function NotFoundPage() {
  return (
    <div className="max-w-xl mx-auto px-4 py-24 text-center">
      <div className="w-14 h-14 rounded-xl border border-white/10 bg-white/[0.04] text-cyan-300 flex items-center justify-center mx-auto mb-6">
        <Compass className="w-7 h-7" />
      </div>
      <p className="font-mono-tabular text-xs font-medium tracking-[0.2em] uppercase text-cyan-300">
        Error 404
      </p>
      <h1 className="font-display text-3xl font-semibold text-white mt-2">
        Page not found
      </h1>
      <p className="text-sm text-slate-400 mt-3 leading-relaxed">
        The CampusCare route you requested does not exist or may have moved.
        Use the links below to return to an active portal.
      </p>
      <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
        <Link
          to="/"
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-medium btn-gradient text-white"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Home</span>
        </Link>
        <Link
          to="/campus-3d"
          className="px-5 py-2.5 rounded-xl text-sm font-medium border border-white/12 text-slate-200 hover:bg-white/[0.06] transition-colors"
        >
          3D Campus Map
        </Link>
        <Link
          to="/login"
          className="px-5 py-2.5 rounded-xl text-sm font-medium border border-white/12 text-slate-200 hover:bg-white/[0.06] transition-colors"
        >
          Sign In
        </Link>
      </div>
    </div>
  );
}
