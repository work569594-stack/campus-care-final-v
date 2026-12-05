import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import {
  Activity,
  ArrowDown,
  ArrowRight,
  Building2,
  ClipboardCheck,
  Compass,
  Droplets,
  Fan,
  LampCeiling,
  Laptop,
  Layers,
  Map as MapIcon,
  MonitorPlay,
  Search,
  ShieldCheck,
  Sparkles,
  ThermometerSnowflake,
  Wifi,
  Wrench,
  Zap,
} from 'lucide-react';
import { Campus3DScene } from '@/src/components/Campus3DScene';
import { DevelopersSection } from '@/src/components/DevelopersSection';
import { FloorPlanSVG } from '@/src/components/FloorPlanSVG';
import { MagneticButton } from '@/src/components/MagneticButton';
import { MitsLogo } from '@/src/components/MitsLogo';
import { ParallaxShift, ScrollReveal, StaggerRevealGrid } from '@/src/components/motion/RevealPrimitives';
import { useSmoothScroll } from '@/src/context/LenisContext';
import { getStats, subscribeToIssues } from '@/src/lib/data';
import type { CampusStats, Room } from '@/src/types/campus';

gsap.registerPlugin(ScrollTrigger);

const useIsomorphicLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;

const PLATFORM_FEATURES = [
  {
    id: 'reporting',
    eyebrow: '01 · Reporting Engine',
    title: 'Smart Complaint Reporting',
    desc: 'Four-step guided wizard with classroom QR prefill, smart room-type categories, urgency tagging, and compressed photo evidence.',
    to: '/report',
    cta: 'Open wizard',
    Icon: ClipboardCheck,
    accent: 'from-cyan-500/20 to-sky-500/10 border-cyan-400/20',
    span: 'md:col-span-2',
  },
  {
    id: 'map-2d',
    eyebrow: '02 · Spatial Blueprint',
    title: 'Interactive Campus Map',
    desc: 'Inspect MITS Ground and First Floor architectural plans with live open-issue room heatmaps.',
    to: '#campus-heatmap',
    cta: 'Jump to heatmap',
    Icon: MapIcon,
    accent: 'from-violet-500/20 to-indigo-500/10 border-violet-400/20',
    span: 'md:col-span-1',
  },
  {
    id: 'campus-3d',
    eyebrow: '03 · Digital Twin',
    title: '3D Campus Explorer',
    desc: 'Navigate MITS Gwalior buildings, hostels, courts, and active issue pins across dynamic lighting and weather.',
    to: '/campus-3d',
    cta: 'Launch 3D map',
    Icon: Building2,
    accent: 'from-sky-500/20 to-cyan-500/10 border-sky-400/20',
    span: 'md:col-span-1',
  },
  {
    id: 'tracking',
    eyebrow: '04 · Realtime Sync',
    title: 'Live Complaint Tracking',
    desc: 'Watch every ticket progress from submission to worker dispatch and verified Admin closure in real time.',
    to: '/track',
    cta: 'Track a ticket',
    Icon: Activity,
    accent: 'from-emerald-500/20 to-cyan-500/10 border-emerald-400/20',
    span: 'md:col-span-1',
  },
  {
    id: 'admin',
    eyebrow: '05 · Estates Control',
    title: 'Admin Management',
    desc: 'Review incoming issues, assign specialists by trade, inspect completion photos, and approve verified resolutions.',
    to: '/admin/login',
    cta: 'Staff console',
    Icon: ShieldCheck,
    accent: 'from-violet-500/20 to-purple-500/10 border-violet-400/20',
    span: 'md:col-span-1',
  },
  {
    id: 'maintenance',
    eyebrow: '06 · Field Crew',
    title: 'Maintenance Monitoring',
    desc: 'Dedicated worker portal for active field tasks, work-in-progress updates, and repair photo proof uploads.',
    to: '/worker/login',
    cta: 'Worker portal',
    Icon: Wrench,
    accent: 'from-amber-500/20 to-orange-500/10 border-amber-400/20',
    span: 'md:col-span-2',
  },
];

const WORKFLOW_STAGES = [
  {
    num: '01',
    stage: 'Report an Issue',
    headline: 'Pinpoint the room and capture evidence in seconds.',
    desc: 'Students choose the exact room on the MITS floor plan or 3D campus, pick the issue category and urgency, and attach up to 3 compressed photos.',
    metric: 'Avg. filing time < 30s',
  },
  {
    num: '02',
    stage: 'Admin Reviews the Complaint',
    headline: 'Estates officers triage and dispatch the right trade.',
    desc: 'Every submission lands in the Admin triage board with room context, urgency priority, and instant technician specialty matching.',
    metric: 'Assigned by specialty',
  },
  {
    num: '03',
    stage: 'Maintenance Team Takes Action',
    headline: 'Field technicians inspect and upload repair proof.',
    desc: 'Assigned workers mark the task Work in Progress in the Worker Portal, perform the fix on-site, and attach after-repair photos.',
    metric: 'Before & after audit',
  },
  {
    num: '04',
    stage: 'Admin Verifies Completion',
    headline: 'Official inspection before any ticket closes.',
    desc: 'Estates administrators review the worker proof and either verify & resolve the ticket or return it for follow-up.',
    metric: 'Zero false closures',
  },
  {
    num: '05',
    stage: 'Student Sees the Updated Status',
    headline: 'Synchronized timeline and heatmap update automatically.',
    desc: 'The Student Track Report view updates immediately with the Verified & Resolved banner, verification note, and cleaner campus heatmap.',
    metric: 'Live DB & SSE sync',
  },
];

const BENTO_CATEGORIES = [
  {
    name: 'Projectors',
    detail: 'Smart classes, seminar halls & auditorium AV',
    Icon: MonitorPlay,
    span: 'md:col-span-2',
  },
  {
    name: 'Wi-Fi',
    detail: 'Access points & lab LAN drops',
    Icon: Wifi,
    span: 'md:col-span-1',
  },
  {
    name: 'Electrical',
    detail: 'Sockets, panels & power backup',
    Icon: Zap,
    span: 'md:col-span-1',
  },
  {
    name: 'AC',
    detail: 'Split units & central cooling',
    Icon: ThermometerSnowflake,
    span: 'md:col-span-1',
  },
  {
    name: 'Plumbing/Washroom',
    detail: 'Washrooms, taps & water coolers',
    Icon: Droplets,
    span: 'md:col-span-1',
  },
  {
    name: 'Lights',
    detail: 'Tube lights, corridors & lab bays',
    Icon: LampCeiling,
    span: 'md:col-span-1',
  },
  {
    name: 'Fans',
    detail: 'Ceiling & exhaust ventilation',
    Icon: Fan,
    span: 'md:col-span-1',
  },
  {
    name: 'Equipment',
    detail: 'Lab rigs, workshops & computing',
    Icon: Laptop,
    span: 'md:col-span-1',
  },
];

export function LandingPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { scrollTo } = useSmoothScroll();

  const [stats, setStats] = useState<CampusStats | null>(null);
  const [loadingStats, setLoadingStats] = useState(true);
  const [activeWorkflowIdx, setActiveWorkflowIdx] = useState(0);

  const pageRef = useRef<HTMLDivElement | null>(null);
  const heroSectionRef = useRef<HTMLElement | null>(null);
  const heroScrollProgressRef = useRef(0);
  const storyHeadingRef = useRef<HTMLHeadingElement | null>(null);
  const workflowContainerRef = useRef<HTMLDivElement | null>(null);

  const load = async () => {
    try {
      const s = await getStats();
      setStats(s);
    } finally {
      setLoadingStats(false);
    }
  };

  useEffect(() => {
    void load();
    const unsub = subscribeToIssues(() => {
      void load();
    });
    return unsub;
  }, []);

  useEffect(() => {
    if (location.hash === '#developers') {
      const timer = window.setTimeout(() => {
        scrollTo('#developers', { offset: -84, duration: 1.1 });
      }, 120);
      return () => window.clearTimeout(timer);
    }
  }, [location.hash, scrollTo]);

  useIsomorphicLayoutEffect(() => {
    if (typeof window === 'undefined') return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const ctx = gsap.context(() => {
      // 1) Hero initial choreographed entrance
      const tl = gsap.timeline({ defaults: { ease: 'power4.out' } });
      tl.fromTo(
        '[data-hero-eyebrow]',
        { opacity: 0, y: 14 },
        { opacity: 1, y: 0, duration: 0.55 },
      )
        .fromTo(
          '[data-hero-line]',
          { yPercent: 110, opacity: 0 },
          { yPercent: 0, opacity: 1, duration: 0.8, stagger: 0.09 },
          '-=0.35',
        )
        .fromTo(
          '[data-hero-copy]',
          { opacity: 0, y: 18 },
          { opacity: 1, y: 0, duration: 0.65 },
          '-=0.45',
        )
        .fromTo(
          '[data-hero-actions]',
          { opacity: 0, y: 16 },
          { opacity: 1, y: 0, duration: 0.6 },
          '-=0.45',
        )
        .fromTo(
          '[data-hero-stage]',
          { opacity: 0, scale: 0.96, y: 16 },
          { opacity: 1, scale: 1, y: 0, duration: 0.85, clearProps: 'transform' },
          '-=0.6',
        );

      // 2) Hero 3D camera subtle orbit synced to scroll progress
      if (heroSectionRef.current) {
        ScrollTrigger.create({
          trigger: heroSectionRef.current,
          start: 'top top',
          end: 'bottom top',
          scrub: true,
          onUpdate: (self) => {
            heroScrollProgressRef.current = self.progress;
          },
        });
      }

      // 3) MITS Story display typography gentle scale-down & spotlight polish
      const mm = gsap.matchMedia();
      mm.add('(min-width: 768px)', () => {
        if (storyHeadingRef.current) {
          gsap.fromTo(
            storyHeadingRef.current,
            { scale: 1.03, opacity: 0.72 },
            {
              scale: 1,
              opacity: 1,
              ease: 'none',
              scrollTrigger: {
                trigger: storyHeadingRef.current,
                start: 'top 85%',
                end: 'top 35%',
                scrub: 0.6,
              },
            },
          );
        }
      });

      // 4) 5-Step Workflow active card tracking via ScrollTrigger
      const stepCards = gsap.utils.toArray<HTMLElement>('[data-workflow-step]');
      stepCards.forEach((card, idx) => {
        ScrollTrigger.create({
          trigger: card,
          start: 'top 56%',
          end: 'bottom 44%',
          onEnter: () => setActiveWorkflowIdx(idx),
          onEnterBack: () => setActiveWorkflowIdx(idx),
        });
      });
    }, pageRef);

    return () => ctx.revert();
  }, []);

  const buildingOpenCounts = (stats?.by_building ?? []).reduce<Record<string, number>>(
    (acc, item) => {
      acc[item.building] = item.open;
      return acc;
    },
    {},
  );

  const handleRoomPick = (room: Room) => {
    navigate(`/report?room=${encodeURIComponent(room.id)}`);
  };

  return (
    <div ref={pageRef} className="space-y-28 sm:space-y-32 pb-12">
      {/* 1. HERO SECTION */}
      <section
        ref={heroSectionRef}
        className="relative max-w-7xl mx-auto px-4 sm:px-6 pt-8 sm:pt-14"
      >
        {/* Atmospheric Spotlight */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 w-[min(92vw,960px)] h-[420px] rounded-full bg-gradient-to-r from-cyan-500/12 via-sky-500/8 to-violet-600/14 blur-3xl -z-10"
        />

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-8 items-center">
          <div className="lg:col-span-6 space-y-6">
            <div data-hero-eyebrow className="inline-flex items-center gap-2.5">
              <MitsLogo size={26} />
              <p className="text-xs font-medium tracking-wider uppercase text-cyan-300">
                MITS Gwalior · Digital Campus Care
              </p>
            </div>

            <h1 className="font-display text-4xl sm:text-5xl lg:text-6xl font-bold tracking-tight text-white leading-[1.06]">
              <span className="block overflow-hidden pb-1">
                <span data-hero-line className="inline-block">
                  Fix your campus.
                </span>
              </span>
              <span className="block overflow-hidden pb-1">
                <span
                  data-hero-line
                  className="inline-block bg-gradient-to-r from-cyan-300 via-sky-300 to-violet-400 bg-clip-text text-transparent"
                >
                  Report. Track. Resolve.
                </span>
              </span>
            </h1>

            <p
              data-hero-copy
              className="text-base sm:text-lg text-slate-300/90 max-w-xl leading-relaxed"
            >
              Pinpoint broken classroom projectors, lab rigs, Wi-Fi dead zones, or hostel repairs
              across MITS Gwalior in under 30 seconds and watch every ticket move to verified
              resolution.
            </p>

            <div data-hero-actions className="flex flex-wrap items-center gap-3.5 pt-2">
              <MagneticButton
                type="button"
                onClick={() => navigate('/report')}
                className="px-6 py-3 rounded-2xl text-sm font-semibold btn-gradient text-white inline-flex items-center gap-2 whitespace-nowrap shrink-0"
              >
                <span>Report an issue</span>
                <ArrowRight className="w-4 h-4" />
              </MagneticButton>

              <Link
                to="/campus-3d"
                className="px-5 py-3 rounded-2xl text-sm font-medium border border-white/15 bg-white/[0.04] hover:bg-white/[0.08] text-slate-100 inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0"
              >
                <Compass className="w-4 h-4 text-violet-300" />
                <span>Explore 3D Campus</span>
              </Link>

              <Link
                to="/track"
                className="px-4 py-3 rounded-2xl text-sm font-medium text-slate-300 hover:text-white inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
              >
                <Search className="w-4 h-4 text-cyan-300" />
                <span>Track ticket</span>
              </Link>
            </div>
          </div>

          {/* Interactive 3D MITS Campus Preview */}
          <div data-hero-stage data-cursor="view" className="lg:col-span-6 relative group">
            <Campus3DScene
              compact
              scrollProgressRef={heroScrollProgressRef}
              openCountsByBuilding={buildingOpenCounts}
              onSelectBuilding={(sel) => navigate(`/report?room=${encodeURIComponent(sel.sampleRoomId)}`)}
            />
            <Link
              to="/campus-3d"
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium bg-[#070B14]/90 border border-white/15 text-slate-200 hover:text-white hover:border-cyan-400/40 absolute top-4 right-4 z-20 transition-colors"
            >
              <span>Full 3D Explorer</span>
              <ArrowRight className="w-3.5 h-3.5 text-cyan-300" />
            </Link>
          </div>
        </div>

        {/* Live Counters Strip (Strictly from DB aggregates) */}
        <StaggerRevealGrid className="mt-10 grid grid-cols-1 sm:grid-cols-3 gap-4" stagger={0.08}>
          <div
            data-stagger-item
            className="glass-card glass-card-hover rounded-2xl p-5 flex items-center justify-between"
          >
            <div>
              <p className="text-xs text-slate-400">Issues reported</p>
              <p className="font-mono-tabular text-2xl sm:text-3xl font-semibold text-white mt-1">
                {loadingStats ? '—' : stats?.total_reported ?? 0}
              </p>
            </div>
            <span className="text-xs text-slate-400 font-mono-tabular">
              {stats ? `${stats.open_count} open` : 'Live DB'}
            </span>
          </div>

          <div
            data-stagger-item
            className="glass-card glass-card-hover rounded-2xl p-5 flex items-center justify-between"
          >
            <div>
              <p className="text-xs text-slate-400">Resolved this week</p>
              <p className="font-mono-tabular text-2xl sm:text-3xl font-semibold text-emerald-300 mt-1">
                {loadingStats ? '—' : stats?.resolved_this_week ?? 0}
              </p>
            </div>
            <span className="text-xs text-slate-400">7-day window</span>
          </div>

          <div
            data-stagger-item
            className="glass-card glass-card-hover rounded-2xl p-5 flex items-center justify-between"
          >
            <div>
              <p className="text-xs text-slate-400">Avg. fix time</p>
              <p className="font-mono-tabular text-2xl sm:text-3xl font-semibold text-cyan-300 mt-1">
                {loadingStats
                  ? '—'
                  : stats?.avg_fix_hours !== null && stats?.avg_fix_hours !== undefined
                    ? `${stats.avg_fix_hours}h`
                    : 'No resolved data'}
              </p>
            </div>
            <span className="text-xs text-slate-400">Verified tickets</span>
          </div>
        </StaggerRevealGrid>

        {/* Subtle Scroll Cue */}
        <div className="mt-8 flex justify-center">
          <button
            type="button"
            onClick={() => scrollTo('#campus-story', { offset: -84, duration: 1.05 })}
            className="inline-flex flex-col items-center gap-1.5 text-[11px] font-medium tracking-wider uppercase text-slate-400 hover:text-cyan-300 transition-colors"
          >
            <span>Scroll to explore</span>
            <ArrowDown className="w-4 h-4 text-cyan-300 animate-scroll-cue" />
          </button>
        </div>
      </section>

      <div className="max-w-7xl mx-auto px-4 sm:px-6">
        <div className="editorial-divider" aria-hidden="true" />
      </div>

      {/* 2. CAMPUS INTRODUCTION & STORY SECTION */}
      <section id="campus-story" className="max-w-7xl mx-auto px-4 sm:px-6 scroll-mt-24">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-7 space-y-6">
            <ScrollReveal variant="fade-up">
              <p className="text-xs font-medium tracking-wider uppercase text-cyan-300">
                Madhav Institute of Technology &amp; Science · Gwalior
              </p>
            </ScrollReveal>

            <h2
              ref={storyHeadingRef}
              className="font-display text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-white leading-[1.12]"
            >
              Every classroom, workshop, hostel, and academic block connected in one live layer.
            </h2>

            <ScrollReveal variant="blur-in" delay={0.08}>
              <p className="text-base text-slate-300/90 leading-relaxed max-w-2xl">
                Built specifically around MITS Gwalior’s campus layout—from the heritage Main
                Building and New Academic Blocks to Architecture wings, Statue Ground, hostels, and
                sports courts—CampusCare turns scattered verbal complaints into accountable,
                spatially mapped engineering fixes.
              </p>
            </ScrollReveal>
          </div>

          <div className="lg:col-span-5">
            <ParallaxShift yOffset={-28}>
              <StaggerRevealGrid className="space-y-4" stagger={0.09}>
                <div
                  data-stagger-item
                  className="glass-card glass-card-hover rounded-2xl p-5 flex items-start gap-4"
                >
                  <div className="w-10 h-10 rounded-xl bg-cyan-500/15 border border-cyan-400/25 flex items-center justify-center text-cyan-300 shrink-0">
                    <Layers className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="font-display text-base font-semibold text-white">
                      Room-Level Precision
                    </h3>
                    <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                      Ground &amp; First Floor interactive SVG plans route technicians directly to
                      the exact bench, bay, or washroom.
                    </p>
                  </div>
                </div>

                <div
                  data-stagger-item
                  className="glass-card glass-card-hover rounded-2xl p-5 flex items-start gap-4"
                >
                  <div className="w-10 h-10 rounded-xl bg-violet-500/15 border border-violet-400/25 flex items-center justify-center text-violet-300 shrink-0">
                    <ShieldCheck className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="font-display text-base font-semibold text-white">
                      Verified Before Closure
                    </h3>
                    <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                      Workers upload completion proof and Admin inspects repairs before student
                      tracking shifts to Resolved.
                    </p>
                  </div>
                </div>
              </StaggerRevealGrid>
            </ParallaxShift>
          </div>
        </div>
      </section>

      {/* 3. PLATFORM FEATURES SHOWCASE (6 INTERACTIVE BENTO CARDS) */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 space-y-8">
        <ScrollReveal
          variant="fade-up"
          className="flex flex-wrap items-end justify-between gap-4"
        >
          <div className="space-y-2 max-w-2xl">
            <p className="text-xs font-medium tracking-wider uppercase text-cyan-300">
              Platform Architecture
            </p>
            <h2 className="font-display text-2xl sm:text-4xl font-semibold text-white tracking-tight">
              Six connected tools across students, workers, and estates
            </h2>
          </div>
          <Link
            to="/campus-3d"
            className="text-sm font-medium text-cyan-300 hover:text-cyan-200 inline-flex items-center gap-1.5"
          >
            <span>Open 3D Campus Explorer</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </ScrollReveal>

        <StaggerRevealGrid className="grid grid-cols-1 md:grid-cols-4 gap-4" stagger={0.07}>
          {PLATFORM_FEATURES.map((feat) => {
            const Icon = feat.Icon;
            const isHash = feat.to.startsWith('#');
            return (
              <div
                key={feat.id}
                data-stagger-item
                data-cursor="view"
                onClick={() => {
                  if (isHash) {
                    scrollTo(feat.to, { offset: -84, duration: 1.1 });
                  } else {
                    navigate(feat.to);
                  }
                }}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    if (isHash) scrollTo(feat.to, { offset: -84, duration: 1.1 });
                    else navigate(feat.to);
                  }
                }}
                className={`group cursor-pointer glass-card glass-card-hover rounded-2xl p-6 flex flex-col justify-between gap-6 ${feat.span}`}
              >
                <div className="flex items-start justify-between gap-4">
                  <div
                    className={`w-11 h-11 rounded-xl bg-gradient-to-br border flex items-center justify-center text-white transition-transform duration-300 group-hover:scale-105 ${feat.accent}`}
                  >
                    <Icon className="w-5 h-5" />
                  </div>
                  <span className="font-mono-tabular text-[11px] text-slate-400">
                    {feat.eyebrow}
                  </span>
                </div>

                <div className="space-y-2">
                  <h3 className="font-display text-lg font-semibold text-white group-hover:text-cyan-200 transition-colors">
                    {feat.title}
                  </h3>
                  <p className="text-sm text-slate-400 leading-relaxed">{feat.desc}</p>
                </div>

                <div className="pt-2 border-t border-white/[0.06] flex items-center justify-between text-xs font-medium text-cyan-300">
                  <span>{feat.cta}</span>
                  <ArrowRight className="w-3.5 h-3.5 transition-transform duration-200 group-hover:translate-x-1" />
                </div>
              </div>
            );
          })}
        </StaggerRevealGrid>
      </section>

      {/* 4. SCROLL-LINKED 5-STEP WORKFLOW ("HOW IT WORKS") */}
      <section ref={workflowContainerRef} className="max-w-7xl mx-auto px-4 sm:px-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
          {/* Pinned / Sticky Left Narrative Column */}
          <div className="lg:col-span-5 lg:sticky lg:top-24 space-y-6">
            <ScrollReveal variant="fade-up" className="space-y-3">
              <p className="text-xs font-medium tracking-wider uppercase text-cyan-300">
                End-to-End Accountability
              </p>
              <h2 className="font-display text-2xl sm:text-4xl font-semibold text-white tracking-tight">
                How CampusCare moves every ticket to verified closure
              </h2>
              <p className="text-sm sm:text-base text-slate-400 leading-relaxed">
                Follow the five-stage operational pipeline linking student reports, Estates triage,
                technician field work, and verified student feedback.
              </p>
            </ScrollReveal>

            {/* Interactive Step Progress Rail */}
            <div className="glass-card rounded-2xl p-5 space-y-4 border border-white/[0.1]">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-400">Active stage</span>
                <span className="font-mono-tabular font-semibold text-cyan-300">
                  {WORKFLOW_STAGES[activeWorkflowIdx]?.num} / 05
                </span>
              </div>

              <div className="h-1 w-full rounded-full bg-white/[0.06] overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-cyan-400 to-violet-500 transition-all duration-300"
                  style={{ width: `${((activeWorkflowIdx + 1) / WORKFLOW_STAGES.length) * 100}%` }}
                />
              </div>

              <div className="space-y-1.5 pt-1">
                <p className="font-display text-base font-semibold text-white">
                  {WORKFLOW_STAGES[activeWorkflowIdx]?.stage}
                </p>
                <p className="text-xs text-slate-300/90 leading-relaxed">
                  {WORKFLOW_STAGES[activeWorkflowIdx]?.headline}
                </p>
              </div>
            </div>
          </div>

          {/* Right Scroll-Driven Stage Stack */}
          <div className="lg:col-span-7 space-y-4">
            {WORKFLOW_STAGES.map((item, idx) => {
              const isActive = activeWorkflowIdx === idx;
              return (
                <article
                  key={item.num}
                  data-workflow-step
                  onMouseEnter={() => setActiveWorkflowIdx(idx)}
                  className={`glass-card rounded-2xl p-6 sm:p-7 transition-all duration-300 border ${
                    isActive
                      ? 'border-cyan-400/45 bg-cyan-500/[0.05] shadow-[0_14px_40px_-16px_rgba(6,182,212,0.28)]'
                      : 'border-white/[0.08] opacity-85 hover:opacity-100'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                    <span className="font-mono-tabular text-xs font-semibold text-cyan-300">
                      STAGE {item.num}
                    </span>
                    <span className="font-mono-tabular text-[11px] text-slate-400">
                      {item.metric}
                    </span>
                  </div>
                  <h3 className="font-display text-lg sm:text-xl font-semibold text-white">
                    {item.stage}
                  </h3>
                  <p className="text-sm text-slate-300/90 mt-2 leading-relaxed">{item.desc}</p>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      {/* 5. QUICK REPORT BY CATEGORY BENTO */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 space-y-8">
        <ScrollReveal
          variant="fade-up"
          className="flex flex-wrap items-end justify-between gap-4"
        >
          <div className="space-y-2">
            <h2 className="font-display text-2xl sm:text-3xl font-semibold text-white">
              Report across every campus system
            </h2>
            <p className="text-sm text-slate-400">
              Categories automatically adapt to classrooms, labs, workshops, and washrooms.
            </p>
          </div>
          <Link
            to="/report"
            className="text-sm font-medium text-cyan-300 hover:text-cyan-200 inline-flex items-center gap-1.5"
          >
            <span>Open full report wizard</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </ScrollReveal>

        <StaggerRevealGrid className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4" stagger={0.05}>
          {BENTO_CATEGORIES.map(({ name, detail, Icon, span }) => (
            <button
              key={name}
              type="button"
              data-stagger-item
              onClick={() => navigate(`/report?category=${encodeURIComponent(name)}`)}
              className={`glass-card glass-card-hover rounded-2xl p-5 text-left flex flex-col justify-between gap-6 ${span}`}
            >
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-cyan-500/20 to-violet-500/20 border border-white/10 flex items-center justify-center text-cyan-300">
                <Icon className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-display text-base font-semibold text-white">{name}</h3>
                <p className="text-xs text-slate-400 mt-1">{detail}</p>
              </div>
            </button>
          ))}
        </StaggerRevealGrid>
      </section>

      {/* 6. INTERACTIVE CAMPUS HEATMAP PREVIEW */}
      <section id="campus-heatmap" className="max-w-7xl mx-auto px-4 sm:px-6 space-y-6 scroll-mt-24">
        <ScrollReveal
          variant="fade-up"
          className="flex flex-wrap items-end justify-between gap-4"
        >
          <div className="space-y-2">
            <h2 className="font-display text-2xl sm:text-3xl font-semibold text-white">
              Live MITS Gwalior floor heatmap
            </h2>
            <p className="text-sm text-slate-400">
              Click any room on the Ground or First Floor plan to pre-fill a maintenance report.
            </p>
          </div>
          <Link
            to="/campus-3d"
            className="text-sm font-medium text-violet-300 hover:text-violet-200 inline-flex items-center gap-1.5"
          >
            <Building2 className="w-4 h-4" />
            <span>Explore 3D Campus</span>
          </Link>
        </ScrollReveal>

        <ScrollReveal variant="scale-in" className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-9 glass-card rounded-2xl p-4 sm:p-5">
            <FloorPlanSVG
              roomCounts={stats?.room_counts ?? []}
              heatmapMode
              onSelectRoom={handleRoomPick}
            />
          </div>

          <div className="lg:col-span-3 glass-card rounded-2xl p-5 space-y-4">
            <div className="flex items-center gap-2">
              <Wrench className="w-4 h-4 text-amber-400" />
              <h3 className="font-display text-sm font-semibold text-white">
                Top 5 hotspot rooms
              </h3>
            </div>

            {stats && stats.top_problem_rooms.length > 0 ? (
              <div className="space-y-2.5">
                {stats.top_problem_rooms.map((r) => (
                  <button
                    key={r.room_id}
                    type="button"
                    onClick={() => navigate(`/report?room=${encodeURIComponent(r.room_id)}`)}
                    className="w-full text-left p-3 rounded-xl bg-white/[0.03] hover:bg-white/[0.07] border border-white/[0.06] transition-colors space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono-tabular text-xs font-semibold text-cyan-300">
                        {r.room_id}
                      </span>
                      <span className="font-mono-tabular text-xs text-amber-300">
                        {r.open_count} open
                      </span>
                    </div>
                    <p className="text-xs text-slate-300 truncate">{r.name}</p>
                  </button>
                ))}
              </div>
            ) : (
              <div className="py-6 text-center space-y-2">
                <Sparkles className="w-5 h-5 text-slate-500 mx-auto" />
                <p className="text-xs text-slate-400">
                  No open hotspot rooms recorded yet. Report an issue to populate live analytics.
                </p>
              </div>
            )}
          </div>
        </ScrollReveal>
      </section>

      {/* 7. DEVELOPERS & ACADEMIC MENTORSHIP */}
      <DevelopersSection />

      {/* 8. FINAL CTA */}
      <section className="max-w-5xl mx-auto px-4 sm:px-6">
        <ScrollReveal
          variant="scale-in"
          className="glass-card glass-card-hover rounded-2xl p-8 sm:p-10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6 border border-cyan-500/20"
        >
          <div className="space-y-2">
            <h2 className="font-display text-2xl sm:text-3xl font-semibold text-white">
              Spotted something broken on campus?
            </h2>
            <p className="text-sm text-slate-300">
              Sign in with your MITS student account and file a verified report in four quick steps.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <Link
              to="/report"
              className="px-6 py-3 rounded-2xl text-sm font-semibold btn-gradient text-white whitespace-nowrap shrink-0"
            >
              Report an issue
            </Link>
            <Link
              to="/campus-3d"
              className="px-5 py-3 rounded-2xl text-sm font-medium border border-white/15 bg-white/[0.04] hover:bg-white/[0.08] text-slate-200 whitespace-nowrap shrink-0 transition-colors"
            >
              3D Explorer
            </Link>
          </div>
        </ScrollReveal>
      </section>
    </div>
  );
}
