import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { ArrowUpRight } from 'lucide-react';
import { useSmoothScroll } from '@/src/context/LenisContext';
import {
  EDITORIAL_COPY,
  REEL_FALLBACK_FRAMES,
  SHOWCASE_CARDS,
  type ShowcaseWorkCard,
} from '@/src/lib/editorialContent';

gsap.registerPlugin(ScrollTrigger);

const useIsomorphicLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;

function ShowcaseCardFrame({
  card,
  onOpen,
}: {
  card: ShowcaseWorkCard;
  onOpen: (to: string) => void;
}) {
  const [imgErr, setImgErr] = useState(false);

  return (
    <article
      data-cursor="view"
      onClick={() => onOpen(card.to)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onOpen(card.to);
        }
      }}
      className="editorial-focus group relative shrink-0 w-[84vw] sm:w-[68vw] md:w-[62vw] lg:w-[56vw] max-w-[780px] aspect-[16/10] rounded-2xl bg-[#1A1A1A] border border-[#FBF3EC]/12 p-4 sm:p-6 md:p-7 flex flex-col justify-between shadow-[0_32px_90px_-24px_rgba(0,0,0,0.9)] cursor-pointer overflow-hidden"
    >
      {/* Main Media Frame */}
      <div className="relative flex-1 min-h-0 rounded-xl overflow-hidden bg-[#0E0E0E] border border-[#FBF3EC]/10">
        {!imgErr ? (
          <img
            src={card.image}
            alt={card.imageAlt}
            loading="lazy"
            referrerPolicy="no-referrer"
            onError={() => setImgErr(true)}
            className={`w-full h-full object-cover grayscale-[24%] contrast-[1.06] group-hover:grayscale-0 transition-all duration-500 ease-out ${card.imageClassName ?? 'group-hover:scale-[1.03]'}`}
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center bg-[#121212] p-6">
            <span className="font-editorial text-2xl text-[#FBF3EC]/70">{card.title}</span>
          </div>
        )}

        {/* Measured subtle contrast scrim */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/70 via-black/15 to-transparent"
        />

        {/* Top-left quiet summary */}
        <p className="hidden sm:block absolute bottom-4 left-4 right-32 font-grotesque text-xs text-[#FBF3EC]/90 leading-relaxed max-w-sm">
          {card.summary}
        </p>

        {/* Floating mini inset preview mimicking editorial depth */}
        {!imgErr && (
          <div
            aria-hidden="true"
            className="hidden sm:block absolute bottom-3.5 right-3.5 w-28 md:w-36 aspect-[16/10] rounded-lg overflow-hidden border border-[#FBF3EC]/30 shadow-2xl bg-[#0A0A0A]"
          >
            <img
              src={card.image}
              alt=""
              loading="lazy"
              referrerPolicy="no-referrer"
              className={`w-full h-full object-cover opacity-95 ${card.imageClassName?.includes('scale-') ? 'scale-[1.4]' : 'scale-125'}`}
            />
          </div>
        )}
      </div>

      {/* Bottom Ledger Bar */}
      <div className="pt-3.5 sm:pt-4 flex items-center justify-between gap-4 text-[#FBF3EC]">
        <div className="flex items-baseline gap-3 min-w-0">
          <span className="font-mono-tabular text-[11px] text-[#9A9690] shrink-0">
            {card.num}
          </span>
          <h3 className="font-grotesque text-sm sm:text-base font-semibold tracking-[0.04em] truncate">
            {card.title}
          </h3>
          <span className="hidden md:inline font-grotesque text-xs text-[#9A9690] truncate">
            {card.category}
          </span>
        </div>
        <span className="inline-flex items-center gap-1 font-grotesque text-xs font-medium text-[#FBF3EC] group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform whitespace-nowrap shrink-0">
          <span className="hidden sm:inline">{card.actionLabel}</span>
          <ArrowUpRight className="w-4 h-4" aria-hidden="true" />
        </span>
      </div>
    </article>
  );
}

export function WorkShowcaseSection() {
  const navigate = useNavigate();
  const { scrollTo } = useSmoothScroll();

  const sectionRef = useRef<HTMLElement | null>(null);
  const headlineRowRef = useRef<HTMLDivElement | null>(null);
  const inlineReelRef = useRef<HTMLDivElement | null>(null);
  const wordLeftRef = useRef<HTMLSpanElement | null>(null);
  const wordRightRef = useRef<HTMLSpanElement | null>(null);
  const trackViewportRef = useRef<HTMLDivElement | null>(null);
  const trackInnerRef = useRef<HTMLDivElement | null>(null);

  const [reelIdx, setReelIdx] = useState(0);
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => setReducedMotion(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  // Gentle cycling campus reel inside the inline headline slot (fallback until real MP4 supplied)
  useEffect(() => {
    if (reducedMotion) return;
    const id = window.setInterval(() => {
      setReelIdx((i) => (i + 1) % REEL_FALLBACK_FRAMES.length);
    }, 1800);
    return () => window.clearInterval(id);
  }, [reducedMotion]);

  const handleOpenCard = (to: string) => {
    if (to.startsWith('/#')) {
      scrollTo(to.slice(1), { offset: -72, duration: 0.95 });
    } else {
      navigate(to);
    }
  };

  useIsomorphicLayoutEffect(() => {
    const section = sectionRef.current;
    const headlineRow = headlineRowRef.current;
    const inlineReel = inlineReelRef.current;
    const trackViewport = trackViewportRef.current;
    const trackInner = trackInnerRef.current;
    if (!section || !headlineRow || !inlineReel || !trackViewport || !trackInner) return;

    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const ctx = gsap.context(() => {
      const mm = gsap.matchMedia();

      mm.add('(min-width: 768px)', () => {
        const getScrollDistance = () =>
          Math.max(0, trackInner.scrollWidth - window.innerWidth + 140);

        // Pure CSS sticky scroll track — zero GSAP pin-spacer DOM mutations
        const tl = gsap.timeline({
          scrollTrigger: {
            trigger: section,
            start: 'top top',
            end: 'bottom bottom',
            scrub: 0.5,
            invalidateOnRefresh: true,
          },
        });

        // Beat 1: inline preview expands, words part and dim smoothly
        tl.to(
          wordLeftRef.current,
          { xPercent: -35, opacity: 0.14, ease: 'power2.inOut', duration: 0.22 },
          0,
        )
          .to(
            wordRightRef.current,
            { xPercent: 35, opacity: 0.14, ease: 'power2.inOut', duration: 0.22 },
            0,
          )
          .to(
            inlineReel,
            {
              scale: 3.4,
              opacity: 0,
              ease: 'power2.in',
              duration: 0.24,
            },
            0.03,
          )
          .to(headlineRow, { opacity: 0, duration: 0.1, ease: 'none' }, 0.22)
          // Beat 2: horizontal card stack enters and sweeps smoothly sideways
          .fromTo(
            trackViewport,
            { opacity: 0, scale: 0.92 },
            { opacity: 1, scale: 1, duration: 0.16, ease: 'power2.out' },
            0.12,
          )
          .to(
            trackInner,
            {
              x: () => -getScrollDistance(),
              ease: 'none',
              duration: 0.85,
            },
            0.2,
          );
      });
    }, sectionRef);

    return () => ctx.revert();
  }, []);

  const activeFrame = REEL_FALLBACK_FRAMES[reelIdx] ?? REEL_FALLBACK_FRAMES[0];

  return (
    <section
      ref={sectionRef}
      id="campus-workflows"
      aria-label="CampusCare core workflows"
      className={`relative w-full bg-[#000000] text-[#FBF3EC] z-10 ${
        reducedMotion ? 'py-20' : 'md:h-[380svh]'
      }`}
    >
      {/* DESKTOP STICKY STAGE */}
      {!reducedMotion && (
        <div className="hidden md:flex sticky top-0 w-full h-[100svh] items-center justify-center overflow-hidden">
          {/* Centered Headline with Inline Preview Slot */}
          <div
            ref={headlineRowRef}
            className="relative z-10 px-6 flex items-center justify-center gap-5 lg:gap-7 select-none"
          >
            <span
              ref={wordLeftRef}
              className="font-editorial text-[clamp(2.6rem,5.4vw,5.4rem)] leading-none tracking-[-0.03em] text-[#FBF3EC] whitespace-nowrap will-change-transform"
            >
              {EDITORIAL_COPY.workHeadline.prefix}
            </span>

            <div
              ref={inlineReelRef}
              aria-hidden="true"
              className="relative w-[138px] lg:w-[168px] aspect-[16/10] rounded-xl overflow-hidden bg-[#141414] border border-[#FBF3EC]/25 shrink-0 will-change-transform"
            >
              <img
                src={activeFrame.src}
                alt=""
                referrerPolicy="no-referrer"
                className={`w-full h-full object-cover transition-opacity duration-500 ${activeFrame.className ?? ''}`}
              />
              <span className="absolute inset-x-0 bottom-1.5 text-center font-mono-tabular text-[9px] font-semibold tracking-[0.12em] text-[#FBF3EC] drop-shadow-[0_1px_4px_rgba(0,0,0,0.95)]">
                {activeFrame.label}
              </span>
            </div>

            <span
              ref={wordRightRef}
              className="font-editorial text-[clamp(2.6rem,5.4vw,5.4rem)] leading-none tracking-[-0.03em] text-[#FBF3EC] whitespace-nowrap will-change-transform"
            >
              {EDITORIAL_COPY.workHeadline.suffix}
            </span>
          </div>

          {/* Horizontal Sticky Card Track */}
          <div
            ref={trackViewportRef}
            className="absolute inset-0 flex items-center z-20 opacity-0 will-change-transform"
          >
            <div
              ref={trackInnerRef}
              className="flex items-center gap-7 lg:gap-10 pl-[12vw] pr-[14vw] will-change-transform"
            >
              {SHOWCASE_CARDS.map((card) => (
                <ShowcaseCardFrame key={card.id} card={card} onOpen={handleOpenCard} />
              ))}
            </div>
          </div>
        </div>
      )}

      {/* MOBILE / REDUCED-MOTION SWIPEABLE STRIP */}
      <div className={`${reducedMotion ? 'block' : 'md:hidden'} py-20 space-y-8`}>
        <div className="px-6 flex flex-wrap items-center gap-3">
          <h2 className="font-editorial text-[clamp(2rem,8vw,3rem)] leading-[1.1] tracking-[-0.025em] text-[#FBF3EC]">
            {EDITORIAL_COPY.workHeadline.prefix}{' '}
            <span className="inline-block w-16 aspect-[16/10] rounded-md overflow-hidden align-middle border border-[#FBF3EC]/25 mx-1">
              <img
                src={activeFrame.src}
                alt=""
                referrerPolicy="no-referrer"
                className={`w-full h-full object-cover ${activeFrame.className ?? ''}`}
              />
            </span>{' '}
            {EDITORIAL_COPY.workHeadline.suffix}
          </h2>
        </div>

        <div className="flex gap-4 overflow-x-auto no-scrollbar px-6 snap-x snap-mandatory pb-2">
          {SHOWCASE_CARDS.map((card) => (
            <div key={card.id} className="snap-center shrink-0">
              <ShowcaseCardFrame card={card} onOpen={handleOpenCard} />
            </div>
          ))}
        </div>

        <div className="px-6 flex items-center justify-between text-xs font-grotesque text-[#9A9690]">
          <span>Swipe to browse workflows</span>
          <Link to="/report" className="text-[#FBF3EC] border-b border-[#FBF3EC]/40 pb-0.5">
            Report now
          </Link>
        </div>
      </div>
    </section>
  );
}
