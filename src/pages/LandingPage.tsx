import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ArrowRight, ChevronDown, ChevronUp } from 'lucide-react';
import { FloorPlanSVG } from '@/src/components/FloorPlanSVG';
import { CapabilitiesAndTicketsSection } from '@/src/components/editorial/CapabilitiesAndTicketsSection';
import { ContactAndFooterSection } from '@/src/components/editorial/ContactAndFooterSection';
import { DottedScrollThread } from '@/src/components/editorial/DottedScrollThread';
import { OrbitSpacesSection } from '@/src/components/editorial/OrbitSpacesSection';
import { PromiseAndTeamSection } from '@/src/components/editorial/PromiseAndTeamSection';
import { SplitHeroSection } from '@/src/components/editorial/SplitHeroSection';
import { TypedIntroSection } from '@/src/components/editorial/TypedIntroSection';
import { WorkShowcaseSection } from '@/src/components/editorial/WorkShowcaseSection';
import { useSmoothScroll } from '@/src/context/LenisContext';
import { getStats, subscribeToIssues } from '@/src/lib/data';
import type { CampusStats, Room } from '@/src/types/campus';

export function LandingPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { scrollTo, refreshScroll } = useSmoothScroll();

  const pageRef = useRef<HTMLDivElement | null>(null);
  const [stats, setStats] = useState<CampusStats | null>(null);
  const [loadingStats, setLoadingStats] = useState(true);
  const [heatmapOpen, setHeatmapOpen] = useState(true);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const s = await getStats();
        if (active) setStats(s);
      } catch {
        // Keep graceful null state; never invent numbers
      } finally {
        if (active) setLoadingStats(false);
      }
    };
    void load();
    const unsub = subscribeToIssues(() => {
      void load();
    });
    return () => {
      active = false;
      unsub();
    };
  }, []);

  useEffect(() => {
    if (location.hash === '#developers') {
      const t = window.setTimeout(() => {
        scrollTo('#developers', { offset: -72, duration: 1.0 });
      }, 160);
      return () => window.clearTimeout(t);
    }
    if (location.hash === '#campus-heatmap') {
      setHeatmapOpen(true);
      const t = window.setTimeout(() => {
        scrollTo('#campus-heatmap', { offset: -72, duration: 1.0 });
      }, 180);
      return () => window.clearTimeout(t);
    }
  }, [location.hash, scrollTo]);

  useEffect(() => {
    const t = window.setTimeout(() => refreshScroll(), 180);
    return () => window.clearTimeout(t);
  }, [heatmapOpen, refreshScroll]);

  const handleRoomPick = (room: Room) => {
    const params = new URLSearchParams({ room: room.id });
    if (room.building_id) params.set('building', room.building_id);
    if (room.floor_id) params.set('floor', room.floor_id);
    navigate(`/report?${params.toString()}`);
  };

  return (
    <div ref={pageRef} className="relative w-full bg-[#000000] text-[#FBF3EC] overflow-x-clip">
      {/* Persistent scroll-linked dotted thread with folded dispatch slip marker */}
      <DottedScrollThread containerRef={pageRef} />

      {/* Sections 1 & 2: Split Hero + Reversible 3D Book-Page Fold */}
      <SplitHeroSection />

      {/* Section 3: Lazy-Loaded Orbit of Campus Spaces */}
      <OrbitSpacesSection />

      {/* Section 4: Scroll-Typed Introduction + Real Live Facts */}
      <TypedIntroSection stats={stats} loadingStats={loadingStats} />

      {/* Section 5: Inline Campus Reel -> Pinned Sideways Showcase Cards */}
      <WorkShowcaseSection />

      {/* Sections 6 & 7: Warm Paper Capabilities List + Serrated Ticket Stubs */}
      <CapabilitiesAndTicketsSection />

      {/* Interactive MITS 2D Floor Plan Blueprint Drawer Anchor (#campus-heatmap) */}
      <section
        id="campus-heatmap"
        aria-label="Interactive MITS Gwalior floor plan"
        className="relative z-10 w-full bg-[#000000] text-[#FBF3EC] border-b border-[#FBF3EC]/12 px-6 sm:px-10 md:px-14 scroll-mt-20"
      >
        <div className="max-w-7xl mx-auto py-8">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <button
              type="button"
              onClick={() => setHeatmapOpen((v) => !v)}
              aria-expanded={heatmapOpen}
              className="editorial-focus group flex items-center gap-3 text-left"
            >
              <span className="font-grotesque text-xs text-[#9A9690]">— Live blueprint</span>
              <span className="font-editorial text-xl sm:text-2xl text-[#FBF3EC] group-hover:text-[#9A9690] transition-colors">
                {heatmapOpen ? 'Hide MITS floor heatmap' : 'Show MITS floor heatmap'}
              </span>
              {heatmapOpen ? (
                <ChevronUp className="w-4 h-4 text-[#9A9690]" aria-hidden="true" />
              ) : (
                <ChevronDown className="w-4 h-4 text-[#9A9690]" aria-hidden="true" />
              )}
            </button>

            <button
              type="button"
              onClick={() => navigate('/campus-3d')}
              className="editorial-focus inline-flex items-center gap-1.5 font-grotesque text-xs font-medium text-[#FBF3EC] border-b border-[#FBF3EC]/30 hover:border-[#FBF3EC] pb-0.5 transition-colors whitespace-nowrap"
            >
              <span>Full 3D Campus</span>
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>

          {heatmapOpen && (
            <div className="mt-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              <div className="lg:col-span-9 border border-[#FBF3EC]/14 bg-[#0B0B0B] p-4 sm:p-5 rounded-xl">
                <FloorPlanSVG
                  roomCounts={stats?.room_counts ?? []}
                  heatmapMode
                  onSelectRoom={handleRoomPick}
                />
              </div>
              <div className="lg:col-span-3 space-y-4">
                <h3 className="font-grotesque text-xs text-[#9A9690] border-b border-[#FBF3EC]/14 pb-3">
                  Active hotspot rooms
                </h3>
                {stats && stats.top_problem_rooms.length > 0 ? (
                  <div className="divide-y divide-[#FBF3EC]/10">
                    {stats.top_problem_rooms.map((r) => (
                      <button
                        key={r.room_id}
                        type="button"
                        onClick={() => navigate(`/report?room=${encodeURIComponent(r.room_id)}`)}
                        className="editorial-focus w-full py-3 text-left flex items-baseline justify-between gap-3 hover:text-[#9A9690] transition-colors"
                      >
                        <div className="min-w-0">
                          <p className="font-mono-tabular text-xs text-[#FBF3EC]">{r.room_id}</p>
                          <p className="font-grotesque text-xs text-[#9A9690] truncate mt-0.5">
                            {r.name}
                          </p>
                        </div>
                        <span className="font-mono-tabular text-xs text-[#FBF3EC] shrink-0">
                          {r.open_count}
                        </span>
                      </button>
                    ))}
                  </div>
                ) : (
                  <p className="font-grotesque text-xs text-[#9A9690] leading-relaxed">
                    No active hotspots yet. Pick any room on the blueprint to file a report.
                  </p>
                )}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Sections 8 & 9: Accountability Promise + Team & Mentorship Split */}
      <PromiseAndTeamSection />

      {/* Section 10: Light Contact Block + Dark Footer & Full-Width Wordmark */}
      <ContactAndFooterSection />
    </div>
  );
}
