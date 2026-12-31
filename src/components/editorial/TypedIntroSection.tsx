import { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { EDITORIAL_COPY } from '@/src/lib/editorialContent';
import type { CampusStats } from '@/src/types/campus';

gsap.registerPlugin(ScrollTrigger);

interface TypedIntroSectionProps {
  stats: CampusStats | null;
  loadingStats: boolean;
}

export function TypedIntroSection({ stats, loadingStats }: TypedIntroSectionProps) {
  const sectionRef = useRef<HTMLElement | null>(null);
  const { kicker, beforeHighlight, highlightGrey, afterHighlight } = EDITORIAL_COPY.typedIntro;
  const fullText = `${beforeHighlight}${highlightGrey}${afterHighlight}`;
  const highlightStart = beforeHighlight.length;
  const highlightEnd = highlightStart + highlightGrey.length;

  const [visibleCount, setVisibleCount] = useState(fullText.length);

  useEffect(() => {
    const el = sectionRef.current;
    if (!el) return;

    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setVisibleCount(fullText.length);
      return;
    }

    setVisibleCount(0);

    const st = ScrollTrigger.create({
      trigger: el,
      start: 'top 76%',
      end: 'bottom 58%',
      scrub: true,
      onUpdate: (self) => {
        // Reveal progressively without blocking scroll; finish cleanly before leaving section
        const eased = Math.min(1, self.progress * 1.12);
        setVisibleCount(Math.round(eased * fullText.length));
      },
    });

    return () => {
      st.kill();
    };
  }, [fullText.length]);

  const partBefore = fullText.slice(0, Math.min(visibleCount, highlightStart));
  const partGrey =
    visibleCount > highlightStart
      ? fullText.slice(highlightStart, Math.min(visibleCount, highlightEnd))
      : '';
  const partAfter = visibleCount > highlightEnd ? fullText.slice(highlightEnd, visibleCount) : '';

  return (
    <section
      ref={sectionRef}
      aria-label="About CampusCare"
      className="relative w-full bg-[#000000] text-[#FBF3EC] py-28 sm:py-36 px-6 sm:px-10 md:px-14 z-10"
    >
      <div className="max-w-7xl mx-auto space-y-12">
        <div className="max-w-4xl space-y-6">
          <p className="font-grotesque text-xs text-[#9A9690] tracking-[0.02em]">
            — {kicker}
          </p>

          {/* Complete accessible copy always available to screen readers */}
          <p className="sr-only">{fullText}</p>

          {/* Scroll-typed visual reveal with vertical caret */}
          <p
            aria-hidden="true"
            className="font-grotesque text-[clamp(1.75rem,3.6vw,3.35rem)] font-medium leading-[1.18] tracking-[-0.028em] text-[#FBF3EC] min-h-[4.7em]"
          >
            <span>{partBefore}</span>
            <span className="text-[#8A8783]">{partGrey}</span>
            <span>{partAfter}</span>
            <span className="animate-editorial-caret inline-block w-[0.055em] h-[0.92em] bg-[#FBF3EC] align-baseline ml-1 -mb-[0.06em]" />
          </p>
        </div>

        {/* Quiet Hairline Facts Strip — real backend stats only */}
        <div className="border-t border-[#FBF3EC]/[0.14] pt-6 flex flex-wrap items-center gap-x-10 gap-y-4 font-grotesque text-xs text-[#9A9690]">
          <div className="flex items-baseline gap-2">
            <span>Reported issues</span>
            <span className="font-mono-tabular text-[#FBF3EC] font-medium">
              {loadingStats ? '—' : stats?.total_reported ?? '—'}
            </span>
          </div>
          <div className="flex items-baseline gap-2">
            <span>Resolved this week</span>
            <span className="font-mono-tabular text-[#FBF3EC] font-medium">
              {loadingStats ? '—' : stats?.resolved_this_week ?? '—'}
            </span>
          </div>
          <div className="flex items-baseline gap-2">
            <span>Median fix time</span>
            <span className="font-mono-tabular text-[#FBF3EC] font-medium">
              {loadingStats
                ? '—'
                : stats?.avg_fix_hours !== null && stats?.avg_fix_hours !== undefined
                  ? `${stats.avg_fix_hours}h`
                  : '—'}
            </span>
          </div>
          <div className="sm:ml-auto text-[#9A9690]">
            MITS Gwalior · Live campus ledger
          </div>
        </div>
      </div>
    </section>
  );
}
