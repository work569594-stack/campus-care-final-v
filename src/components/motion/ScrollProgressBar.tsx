import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';

export function ScrollProgressBar() {
  const location = useLocation();
  const barRef = useRef<HTMLDivElement | null>(null);
  const hidden = location.pathname === '/campus-3d';
  const isLanding = location.pathname === '/';

  useEffect(() => {
    if (hidden) return;
    const bar = barRef.current;
    if (!bar) return;

    let rafId = 0;
    const updateProgress = () => {
      rafId = 0;
      const maxScroll = document.documentElement.scrollHeight - window.innerHeight;
      const progress = maxScroll > 0 ? Math.min(1, Math.max(0, window.scrollY / maxScroll)) : 0;
      bar.style.transform = `scaleX(${progress})`;
    };

    const scheduleUpdate = () => {
      if (!rafId) {
        rafId = requestAnimationFrame(updateProgress);
      }
    };

    updateProgress();
    window.addEventListener('scroll', scheduleUpdate, { passive: true });
    window.addEventListener('resize', scheduleUpdate, { passive: true });

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', scheduleUpdate);
      window.removeEventListener('resize', scheduleUpdate);
    };
  }, [hidden, location.pathname]);

  if (hidden) return null;

  return (
    <div
      aria-hidden="true"
      className={`fixed top-0 left-0 right-0 z-[60] h-[2px] pointer-events-none bg-transparent ${
        isLanding ? 'mix-blend-difference' : ''
      }`}
    >
      <div
        ref={barRef}
        className={`h-full w-full origin-left ${
          isLanding
            ? 'bg-[#FBF3EC]'
            : 'bg-gradient-to-r from-cyan-400 via-sky-400 to-violet-500 shadow-[0_0_12px_rgba(6,182,212,0.65)]'
        }`}
        style={{ transform: 'scaleX(0)' }}
      />
    </div>
  );
}
