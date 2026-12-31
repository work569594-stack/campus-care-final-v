import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  ChevronDown,
  ClipboardList,
  GraduationCap,
  HardHat,
  LayoutDashboard,
  LogOut,
  Menu,
  Shield,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { MitsLogo } from '@/src/components/MitsLogo';
import { NotificationMenu } from '@/src/components/ui/NotificationMenu';
import { useAuth } from '@/src/context/AuthContext';
import { useSmoothScroll } from '@/src/context/LenisContext';
import { useSound } from '@/src/context/SoundContext';

export function Navbar() {
  const { user, profile, isAdmin, isFaculty, isWorker, signOut } = useAuth();
  const { enabled, toggle } = useSound();
  const { scrollTo } = useSmoothScroll();
  const location = useLocation();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const accountMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    if (!menuOpen) return;
    const onClickOutside = (e: MouseEvent) => {
      if (accountMenuRef.current && !accountMenuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', onClickOutside);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onClickOutside);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [menuOpen]);

  const isDemo = location.pathname.startsWith('/demo');
  const isLanding = location.pathname === '/';

  const editorialNavLinks = [
    { label: 'Report', to: '/report' },
    { label: 'Track', to: '/track' },
    { label: '3D Map', to: '/campus-3d' },
    ...(isAdmin
      ? [{ label: 'Admin', to: '/admin' }]
      : isFaculty
        ? [{ label: 'Faculty', to: '/faculty' }]
        : isWorker
          ? [{ label: 'Worker', to: '/worker' }]
          : user
            ? [{ label: 'Dashboard', to: '/student' }]
            : [{ label: 'Demo', to: '/demo' }]),
  ];

  const navLinks = [
    { label: 'Home', to: '/' },
    { label: '3D Campus', to: '/campus-3d' },
    { label: 'Report Issue', to: '/report' },
    { label: 'Track', to: '/track' },
    ...(isAdmin
      ? [{ label: 'Admin', to: '/admin' }]
      : isFaculty
        ? [{ label: 'Faculty Portal', to: '/faculty' }]
        : isWorker
          ? [{ label: 'Worker Portal', to: '/worker' }]
          : user
            ? [{ label: 'Dashboard', to: '/student' }]
            : [{ label: 'Explore Demo', to: '/demo' }]),
  ];

  const displayName =
    profile?.full_name ||
    (user?.user_metadata?.full_name as string | undefined) ||
    user?.email?.split('@')[0] ||
    'Account';

  const initials = displayName
    .split(' ')
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('');

  const handleSignOut = async () => {
    setMenuOpen(false);
    await signOut();
    navigate('/');
  };

  if (isLanding) {
    const portalHref = isAdmin
      ? '/admin'
      : isFaculty
        ? '/faculty'
        : isWorker
          ? '/worker'
          : user && !isDemo
            ? '/student'
            : '/report';
    const ctaText = user && !isDemo ? 'Dashboard' : 'Report issue';

    return (
      <>
        <header className="fixed top-0 inset-x-0 z-50 h-16 px-6 sm:px-10 md:px-14 flex items-center justify-between gap-8 mix-blend-difference text-[#FBF3EC] pointer-events-none">
          {/* Zone 1: Single-line brand wordmark */}
          <Link
            to="/"
            onClick={(e) => {
              e.preventDefault();
              scrollTo(0, { duration: 0.9 });
            }}
            className="pointer-events-auto editorial-focus font-grotesque text-[15px] font-semibold tracking-[-0.02em] whitespace-nowrap shrink-0"
          >
            CampusCare
          </Link>

          {/* Zone 2: 4 concise single-line text links */}
          <nav
            className="hidden md:flex items-center gap-7 pointer-events-auto"
            aria-label="Primary navigation"
          >
            {editorialNavLinks.map((link) => (
              <Link
                key={link.label}
                to={link.to}
                className="editorial-focus font-grotesque text-[13px] font-normal hover:opacity-65 transition-opacity whitespace-nowrap shrink-0"
              >
                {link.label}
              </Link>
            ))}
          </nav>

          {/* Zone 3: 1 primary action */}
          <div className="flex items-center gap-4 shrink-0 pointer-events-auto">
            <Link
              to={portalHref}
              className="editorial-focus hidden sm:inline-flex items-center gap-1.5 font-grotesque text-[13px] font-medium hover:opacity-65 transition-opacity whitespace-nowrap shrink-0"
            >
              <span>{ctaText}</span>
              <span aria-hidden="true">→</span>
            </Link>
            <button
              type="button"
              onClick={() => setMobileOpen((o) => !o)}
              aria-label="Toggle navigation menu"
              className="editorial-focus md:hidden w-9 h-9 flex items-center justify-center shrink-0"
            >
              {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </header>

        <AnimatePresence>
          {mobileOpen && (
            <motion.nav
              initial={{ opacity: 0, y: -12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -12 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              aria-label="Mobile navigation"
              className="fixed inset-x-0 top-16 z-40 md:hidden bg-[#000000] text-[#FBF3EC] border-b border-[#FBF3EC]/15 px-6 py-6 space-y-1"
            >
              {editorialNavLinks.map((link) => (
                <Link
                  key={link.label}
                  to={link.to}
                  onClick={() => setMobileOpen(false)}
                  className="editorial-focus block py-3 font-editorial text-2xl border-b border-[#FBF3EC]/10"
                >
                  {link.label}
                </Link>
              ))}
              <Link
                to="/login"
                onClick={() => setMobileOpen(false)}
                className="editorial-focus block pt-4 font-grotesque text-sm text-[#9A9690]"
              >
                Sign in →
              </Link>
            </motion.nav>
          )}
        </AnimatePresence>
      </>
    );
  }

  return (
    <header
      className={`sticky top-0 z-50 border-b transition-colors duration-200 ${
        scrolled
          ? 'border-[#FBF3EC]/18 bg-[#000000]/96 backdrop-blur-md'
          : 'border-[#FBF3EC]/12 bg-[#000000]'
      }`}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-6">
        {/* Zone 1: Brand Mark */}
        <Link
          to="/"
          onClick={(e) => {
            if (location.pathname === '/') {
              e.preventDefault();
              scrollTo(0, { duration: 0.9 });
            }
          }}
          className="editorial-focus flex items-center gap-3 whitespace-nowrap shrink-0 group"
        >
          <MitsLogo size={28} />
          <span className="h-4 w-px bg-[#FBF3EC]/20" aria-hidden="true" />
          <span className="font-grotesque text-[15px] font-semibold tracking-[-0.02em] text-[#FBF3EC] group-hover:opacity-75 transition-opacity">
            CampusCare
          </span>
        </Link>

        {/* Zone 2: Horizontal Navigation Links */}
        <nav className="hidden md:flex items-center gap-6" aria-label="Primary navigation">
          {navLinks.map((link) => {
            const active =
              link.to === '/'
                ? location.pathname === '/'
                : location.pathname === link.to || location.pathname.startsWith(`${link.to}/`);
            return (
              <Link
                key={link.label}
                to={link.to}
                className={`editorial-focus font-grotesque text-[13px] whitespace-nowrap shrink-0 transition-colors relative py-1.5 ${
                  active ? 'text-[#FBF3EC]' : 'text-[#9A9690] hover:text-[#FBF3EC]'
                }`}
              >
                {link.label}
                {active && (
                  <motion.span
                    layoutId="nav-active-underline"
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    className="absolute left-0 right-0 -bottom-0.5 h-px bg-[#FBF3EC]"
                  />
                )}
              </Link>
            );
          })}
        </nav>

        {/* Zone 3: Notifications, Audio Toggle, Account */}
        <div className="flex items-center gap-2 shrink-0">
          <NotificationMenu />

          <button
            type="button"
            data-sound="toggle"
            onClick={toggle}
            aria-label={enabled ? 'Mute interface sounds' : 'Unmute interface sounds'}
            title={enabled ? 'Sound effects on' : 'Sound effects muted'}
            className="editorial-focus w-9 h-9 border border-[#FBF3EC]/15 hover:border-[#FBF3EC]/50 text-[#FBF3EC] flex items-center justify-center transition-colors shrink-0"
          >
            {enabled ? (
              <Volume2 className="w-4 h-4 text-[#FBF3EC]" />
            ) : (
              <VolumeX className="w-4 h-4 text-[#9A9690]" />
            )}
          </button>

          {user && !isDemo ? (
            <div className="relative" ref={accountMenuRef}>
              <button
                type="button"
                onClick={() => setMenuOpen((o) => !o)}
                className="editorial-focus flex items-center gap-2 pl-1.5 pr-2.5 py-1.5 border border-[#FBF3EC]/18 hover:border-[#FBF3EC]/50 text-xs text-[#FBF3EC] transition-colors whitespace-nowrap shrink-0"
              >
                <span className="w-6 h-6 bg-[#FBF3EC] text-[#0A0A0A] font-mono-tabular text-[11px] font-semibold flex items-center justify-center">
                  {initials || 'U'}
                </span>
                <span className="hidden sm:inline font-grotesque max-w-[120px] truncate">{displayName}</span>
                <ChevronDown
                  className={`w-3.5 h-3.5 text-[#9A9690] transition-transform duration-200 ${
                    menuOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              <AnimatePresence>
                {menuOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 6, scale: 0.97 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 4, scale: 0.97 }}
                    transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                    className="absolute right-0 mt-2 w-60 bg-[#0A0A0A] border border-[#FBF3EC]/20 p-1.5 shadow-2xl z-50 origin-top-right"
                  >
                    <div className="px-3 py-2 border-b border-[#FBF3EC]/12">
                      <p className="font-grotesque text-xs font-medium text-[#FBF3EC] truncate">{displayName}</p>
                      <p className="font-mono-tabular text-[10px] text-[#9A9690] truncate">
                        {profile?.institute_id || user.email}
                      </p>
                    </div>
                    <Link
                      to="/student"
                      onClick={() => setMenuOpen(false)}
                      className="flex items-center gap-2.5 px-3 py-2 font-grotesque text-xs text-[#FBF3EC] hover:bg-[#FBF3EC]/[0.08] mt-1 transition-colors"
                    >
                      <LayoutDashboard className="w-3.5 h-3.5 text-[#9A9690]" />
                      Student Dashboard
                    </Link>
                    <Link
                      to="/student/complaints"
                      onClick={() => setMenuOpen(false)}
                      className="flex items-center gap-2.5 px-3 py-2 font-grotesque text-xs text-[#FBF3EC] hover:bg-[#FBF3EC]/[0.08] transition-colors"
                    >
                      <ClipboardList className="w-3.5 h-3.5 text-[#9A9690]" />
                      My Complaints
                    </Link>
                    {(isFaculty || isAdmin) && (
                      <Link
                        to="/faculty"
                        onClick={() => setMenuOpen(false)}
                        className="flex items-center gap-2.5 px-3 py-2 font-grotesque text-xs text-[#FBF3EC] hover:bg-[#FBF3EC]/[0.08] transition-colors"
                      >
                        <GraduationCap className="w-3.5 h-3.5 text-[#9A9690]" />
                        Faculty Portal
                      </Link>
                    )}
                    {isWorker && (
                      <Link
                        to="/worker"
                        onClick={() => setMenuOpen(false)}
                        className="flex items-center gap-2.5 px-3 py-2 font-grotesque text-xs text-[#FBF3EC] hover:bg-[#FBF3EC]/[0.08] transition-colors"
                      >
                        <HardHat className="w-3.5 h-3.5 text-[#9A9690]" />
                        Worker Portal
                      </Link>
                    )}
                    {isAdmin && (
                      <Link
                        to="/admin"
                        onClick={() => setMenuOpen(false)}
                        className="flex items-center gap-2.5 px-3 py-2 font-grotesque text-xs text-[#FBF3EC] hover:bg-[#FBF3EC]/[0.08] transition-colors"
                      >
                        <Shield className="w-3.5 h-3.5 text-[#9A9690]" />
                        Admin Console
                      </Link>
                    )}
                    <button
                      type="button"
                      onClick={handleSignOut}
                      className="w-full flex items-center gap-2.5 px-3 py-2 font-grotesque text-xs text-[#9A9690] hover:text-[#FBF3EC] hover:bg-[#FBF3EC]/[0.08] border-t border-[#FBF3EC]/10 mt-1 transition-colors"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      Sign out
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          ) : (
            <Link
              to="/login"
              className="editorial-focus px-4 py-2 rounded-full bg-[#FBF3EC] text-[#0A0A0A] hover:bg-white font-grotesque text-xs font-semibold whitespace-nowrap shrink-0 transition-colors"
            >
              Sign In
            </Link>
          )}

          <button
            type="button"
            onClick={() => setMobileOpen((o) => !o)}
            aria-label="Toggle navigation menu"
            className="editorial-focus md:hidden w-9 h-9 border border-[#FBF3EC]/18 flex items-center justify-center text-[#FBF3EC]"
          >
            {mobileOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
          </button>
        </div>
      </div>

      <AnimatePresence>
        {mobileOpen && (
          <motion.nav
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="md:hidden overflow-hidden border-t border-[#FBF3EC]/14 bg-[#000000]"
          >
            <div className="px-5 py-4 space-y-1">
              {navLinks.map((link) => (
                <Link
                  key={link.label}
                  to={link.to}
                  onClick={() => setMobileOpen(false)}
                  className="block py-2.5 font-editorial text-xl text-[#FBF3EC] border-b border-[#FBF3EC]/10"
                >
                  {link.label}
                </Link>
              ))}
              <div className="pt-2 flex gap-4 text-xs font-mono-tabular text-[#9A9690]">
                <Link to="/worker/login" onClick={() => setMobileOpen(false)} className="hover:text-[#FBF3EC]">
                  Worker Portal
                </Link>
                <Link to="/admin/login" onClick={() => setMobileOpen(false)} className="hover:text-[#FBF3EC]">
                  Admin Login
                </Link>
              </div>
            </div>
          </motion.nav>
        )}
      </AnimatePresence>
    </header>
  );
}
