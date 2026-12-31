import { useEffect, useLayoutEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { ArrowRight } from 'lucide-react';
import { EDITORIAL_COPY } from '@/src/lib/editorialContent';

gsap.registerPlugin(ScrollTrigger);

const useIsomorphicLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;

interface SplitHeroSectionProps {
  onFoldProgress?: (progress: number) => void;
}

export function SplitHeroSection({ onFoldProgress }: SplitHeroSectionProps) {
  const wrapperRef = useRef<HTMLElement | null>(null);
  const leftHalfRef = useRef<HTMLDivElement | null>(null);
  const leftShadeRef = useRef<HTMLDivElement | null>(null);
  const rightHalfRef = useRef<HTMLDivElement | null>(null);
  const seamLineRef = useRef<HTMLDivElement | null>(null);
  const mobileHintRef = useRef<HTMLDivElement | null>(null);

  useIsomorphicLayoutEffect(() => {
    const wrapper = wrapperRef.current;
    const leftHalf = leftHalfRef.current;
    const leftShade = leftShadeRef.current;
    const rightHalf = rightHalfRef.current;
    const seamLine = seamLineRef.current;
    if (!wrapper || !leftHalf || !leftShade || !rightHalf) return;

    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      onFoldProgress?.(1);
      return;
    }

    const ctx = gsap.context(() => {
      // Initial calm entrance
      gsap.fromTo(
        '[data-split-reveal]',
        { y: 18, opacity: 0 },
        {
          y: 0,
          opacity: 1,
          duration: 0.78,
          stagger: 0.08,
          ease: 'power3.out',
          clearProps: 'transform',
        },
      );

      const mm = gsap.matchMedia();

      // Desktop: signature 3D book-page fold driven by pure CSS sticky scroll track (zero DOM pin-spacer mutation)
      mm.add('(min-width: 768px)', () => {
        const tl = gsap.timeline({
          scrollTrigger: {
            trigger: wrapper,
            start: 'top top',
            end: 'bottom bottom',
            scrub: 0.4,
            onUpdate: (self) => onFoldProgress?.(self.progress),
          },
        });

        tl.to(
          leftHalf,
          {
            rotateY: -92,
            scale: 0.94,
            opacity: 0.08,
            transformOrigin: 'right center',
            ease: 'power1.in',
          },
          0,
        )
          .to(
            leftShade,
            {
              opacity: 0.78,
              ease: 'power1.in',
            },
            0,
          )
          .to(
            rightHalf,
            {
              xPercent: 12,
              opacity: 0,
              ease: 'power1.in',
            },
            0.05,
          );

        if (seamLine) {
          tl.to(seamLine, { opacity: 0, ease: 'none' }, 0.15);
        }
      });

      // Mobile: graceful vertical fold back without trapping thumb scroll
      mm.add('(max-width: 767px)', () => {
        gsap.to(leftHalf, {
          rotateX: 28,
          opacity: 0.15,
          transformOrigin: 'center bottom',
          ease: 'none',
          scrollTrigger: {
            trigger: wrapper,
            start: 'top top',
            end: 'bottom top',
            scrub: 0.3,
            onUpdate: (self) => onFoldProgress?.(self.progress),
          },
        });
      });
    }, wrapperRef);

    return () => ctx.revert();
  }, [onFoldProgress]);

  return (
    <section
      ref={wrapperRef}
      aria-label="CampusCare hero"
      className="relative w-full min-h-[100svh] md:h-[190svh] motion-reduce:md:h-auto bg-[#000000] z-10"
    >
      {/* Sticky Viewport Stage */}
      <div
        className="md:sticky md:top-0 w-full min-h-[100svh] bg-[#000000] overflow-hidden"
        style={{ perspective: '1400px' }}
      >
        {/* Split Stage */}
        <div
          className="relative w-full min-h-[100svh] grid grid-cols-1 md:grid-cols-2"
          style={{ transformStyle: 'preserve-3d' }}
        >
        {/* LEFT / TOP — Warm Off-White Half */}
        <div
          ref={leftHalfRef}
          className="relative min-h-[50svh] md:min-h-[100svh] bg-[#FBF3EC] text-[#0A0A0A] flex flex-col justify-between px-6 sm:px-10 md:px-12 lg:px-14 pt-24 pb-8 md:py-10 overflow-hidden will-change-transform"
          style={{
            transformStyle: 'preserve-3d',
            backfaceVisibility: 'hidden',
          }}
        >
          {/* Dynamic darkening shadow overlay tied to 3D fold */}
          <div
            ref={leftShadeRef}
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-gradient-to-l from-black/80 via-black/45 to-black/20 opacity-0 z-20"
          />

          <div className="hidden md:block h-10" aria-hidden="true" />

          {/* Headline — Left Side */}
          <div className="relative z-10 flex items-center justify-start md:justify-end">
            <h1
              data-split-reveal
              className="font-editorial text-[clamp(2.35rem,5.2vw,4.9rem)] font-normal leading-[1.06] tracking-[-0.03em] text-[#0A0A0A] md:text-right select-none"
            >
              {EDITORIAL_COPY.hero.leftLine}
            </h1>
          </div>

          {/* Bottom-Left Supporting Line */}
          <div data-split-reveal className="relative z-10 flex flex-col items-start gap-2.5 max-w-xs">
            <p className="font-grotesque text-[13px] leading-relaxed text-[#57534E]">
              {EDITORIAL_COPY.hero.bottomLeft}
            </p>
            <Link
              to="/report"
              className="editorial-focus inline-flex items-center gap-1.5 font-grotesque text-[13px] font-medium text-[#0A0A0A] border-b border-[#0A0A0A]/35 hover:border-[#0A0A0A] pb-0.5 transition-colors duration-200 whitespace-nowrap"
            >
              <span>Report an issue</span>
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </Link>
          </div>
        </div>

        {/* Center Seam Line (Desktop) */}
        <div
          ref={seamLineRef}
          aria-hidden="true"
          className="hidden md:block pointer-events-none absolute top-0 bottom-0 left-1/2 -translate-x-1/2 w-px bg-[#0A0A0A]/10 z-20"
        />

        {/* RIGHT / BOTTOM — Pitch Black Half */}
        <div
          ref={rightHalfRef}
          className="relative min-h-[50svh] md:min-h-[100svh] bg-[#000000] text-[#FBF3EC] flex flex-col justify-between px-6 sm:px-10 md:px-12 lg:px-14 py-10 overflow-hidden will-change-transform"
        >
          {/* Subtle animated architectural orbital sheen behind dark copy */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 overflow-hidden"
          >
            <div className="animate-hero-orbit absolute left-[52%] top-[54%] w-[560px] h-[560px] max-w-[130%] aspect-square rounded-full border border-[#FBF3EC]/[0.07]">
              <div className="absolute inset-8 rounded-full border border-[#FBF3EC]/[0.05]" />
              <div className="absolute inset-20 rounded-full border border-dashed border-[#FBF3EC]/[0.06]" />
              <div className="absolute -top-px left-1/2 -translate-x-1/2 w-24 h-[2px] bg-gradient-to-r from-transparent via-[#FBF3EC]/45 to-transparent" />
              <div className="absolute top-1/2 -right-px -translate-y-1/2 w-[2px] h-24 bg-gradient-to-b from-transparent via-[#FBF3EC]/25 to-transparent" />
            </div>
            <div
              className="absolute inset-0"
              style={{
                background:
                  'radial-gradient(55% 45% at 55% 58%, rgba(251,243,236,0.065) 0%, rgba(0,0,0,0) 70%)',
              }}
            />
          </div>

          <div className="hidden md:block h-10" aria-hidden="true" />

          {/* Headline — Right Side with Blinking Caret */}
          <div className="relative z-10 flex items-center justify-start">
            <p
              data-split-reveal
              aria-hidden="true"
              className="font-editorial text-[clamp(2.35rem,5.2vw,4.9rem)] font-normal leading-[1.06] tracking-[-0.03em] text-[#FBF3EC]"
            >
              <span>Track it </span>
              <span className="animate-dark-word-pulse">fixed.</span>
              <span
                className="animate-editorial-caret inline-block w-[0.06em] h-[0.88em] bg-[#FBF3EC] align-baseline ml-1.5 -mb-[0.06em]"
              />
            </p>
            <span className="sr-only"> {EDITORIAL_COPY.hero.rightLine}</span>
          </div>

          {/* Bottom-Right Supporting Line */}
          <div
            ref={mobileHintRef}
            data-split-reveal
            className="relative z-10 flex flex-col items-start md:items-end md:text-right gap-2.5 ml-auto max-w-xs"
          >
            <p className="font-grotesque text-[13px] leading-relaxed text-[#9A9690]">
              {EDITORIAL_COPY.hero.bottomRight}
            </p>
            <Link
              to="/track"
              className="editorial-focus inline-flex items-center gap-1.5 font-grotesque text-[13px] font-medium text-[#FBF3EC] border-b border-[#FBF3EC]/30 hover:border-[#FBF3EC] pb-0.5 transition-colors duration-200 whitespace-nowrap"
            >
              <span>Track a ticket</span>
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </div>
      </div>
    </section>
  );
}
