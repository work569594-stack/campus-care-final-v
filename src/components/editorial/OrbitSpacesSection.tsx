import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowRight, ChevronLeft, ChevronRight, List, Search, X } from 'lucide-react';
import { getLocationDirectory, subscribeToIssues } from '@/src/lib/data';
import { EDITORIAL_COPY, ORBIT_ZONES, type OrbitZoneItem } from '@/src/lib/editorialContent';
import type { CampusBuilding, LocationDirectory } from '@/src/types/campus';

const OrbitCanvasThree = lazy(() => import('./OrbitCanvasThree'));

function buildingToZone(b: CampusBuilding, dir: LocationDirectory): OrbitZoneItem {
  const bRooms = dir.rooms.filter((r) => r.building_id === b.id || r.building === b.name);
  const firstRoom = bRooms[0];
  const floorLabels = dir.floors
    .filter((f) => f.building_id === b.id)
    .map((f) => f.label);

  const highlights: string[] =
    b.facilities && b.facilities.length > 0
      ? b.facilities.slice(0, 4)
      : [
          `${bRooms.length} active rooms & spaces`,
          floorLabels.length > 0 ? floorLabels.join(' · ') : 'Mapped floors',
          `${b.open_issue_count ?? 0} currently open tickets`,
        ];

  return {
    id: b.model_key || b.id,
    label: b.name.toUpperCase(),
    shortTag: b.code,
    buildingKey: b.id,
    sampleRoomId: firstRoom?.id ?? '',
    description:
      b.description ||
      `Explore floors, classrooms, and labs inside ${b.name} and jump directly to room-level issue reporting.`,
    highlights,
    accentHex: '#FBF3EC',
    faceCode: b.code.slice(0, 2).toUpperCase(),
  };
}

export function OrbitSpacesSection() {
  const sectionRef = useRef<HTMLElement | null>(null);
  const manualAngleOffsetRef = useRef(0);
  const [shouldLoad3D, setShouldLoad3D] = useState(false);
  const [webglFailed, setWebglFailed] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [directory, setDirectory] = useState<LocationDirectory>({
    buildings: [],
    floors: [],
    rooms: [],
  });
  const [selectedZone, setSelectedZone] = useState<OrbitZoneItem | null>(null);
  const [activeFloorId, setActiveFloorId] = useState<string>('ALL');
  const [roomSearch, setRoomSearch] = useState('');
  const [showDirectory, setShowDirectory] = useState(false);

  const fetchLocations = useCallback(() => {
    void getLocationDirectory()
      .then(setDirectory)
      .catch(() => {
        // Keep graceful fallback if offline
      });
  }, []);

  useEffect(() => {
    fetchLocations();
    return subscribeToIssues(fetchLocations);
  }, [fetchLocations]);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => setReducedMotion(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  useEffect(() => {
    const el = sectionRef.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setShouldLoad3D(true);
          io.disconnect();
        }
      },
      { rootMargin: '260px 0px' },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (!selectedZone && !showDirectory) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSelectedZone(null);
        setShowDirectory(false);
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [selectedZone, showDirectory]);

  const zones: OrbitZoneItem[] = useMemo(() => {
    if (directory.buildings.length > 0) {
      return directory.buildings.slice(0, 7).map((b) => buildingToZone(b, directory));
    }
    return ORBIT_ZONES;
  }, [directory]);

  const selectedBuilding = useMemo(
    () =>
      selectedZone
        ? directory.buildings.find((b) => b.id === selectedZone.buildingKey) ?? null
        : null,
    [directory.buildings, selectedZone],
  );

  const selectedFloors = useMemo(() => {
    if (!selectedBuilding) return [];
    return directory.floors.filter((f) => f.building_id === selectedBuilding.id);
  }, [directory.floors, selectedBuilding]);

  const selectedRooms = useMemo(() => {
    if (!selectedBuilding) return [];
    const q = roomSearch.trim().toLowerCase();
    return directory.rooms
      .filter((r) => r.building_id === selectedBuilding.id || r.building === selectedBuilding.name)
      .filter((r) => (activeFloorId === 'ALL' ? true : r.floor_id === activeFloorId))
      .filter((r) =>
        q
          ? r.name.toLowerCase().includes(q) ||
            r.id.toLowerCase().includes(q) ||
            r.wing.toLowerCase().includes(q)
          : true,
      );
  }, [directory.rooms, selectedBuilding, activeFloorId, roomSearch]);

  const handleOpenZone = useCallback((zone: OrbitZoneItem) => {
    setSelectedZone(zone);
    setActiveFloorId('ALL');
    setRoomSearch('');
  }, []);

  const handleWebGLFail = useCallback(() => {
    setWebglFailed(true);
  }, []);

  const rotateBy = (delta: number) => {
    manualAngleOffsetRef.current += delta;
  };

  return (
    <section
      ref={sectionRef}
      id="campus-orbit"
      aria-label="Orbit of MITS Gwalior campus spaces"
      className="relative w-full bg-[#000000] text-[#FBF3EC] py-20 sm:py-24 px-6 sm:px-10 md:px-14 z-10 overflow-x-clip"
    >
      {/* Top Centered Heading */}
      <div className="max-w-7xl mx-auto text-center mb-4 space-y-2">
        <h2 className="font-editorial text-[clamp(1.75rem,3vw,2.65rem)] font-normal tracking-[-0.02em] text-[#FBF3EC]">
          {EDITORIAL_COPY.orbit.heading}
        </h2>
        <p className="font-mono-tabular text-[11px] uppercase tracking-[0.14em] text-[#9A9690]">
          {directory.buildings.length > 0
            ? `${directory.buildings.length} Buildings · ${directory.floors.length} Floors · ${directory.rooms.length} Active Spaces`
            : 'MITS Gwalior · Interactive Spatial Index'}
        </p>
      </div>

      {/* Interactive 3D Orbit or Static Accessible Fallback */}
      <div className="max-w-7xl mx-auto relative">
        {!webglFailed && !reducedMotion && shouldLoad3D ? (
          <Suspense
            fallback={
              <div className="h-[460px] sm:h-[540px] flex items-center justify-center">
                <p className="font-mono-tabular text-xs text-[#9A9690] tracking-wider">
                  Loading campus spaces...
                </p>
              </div>
            }
          >
            <OrbitCanvasThree
              zones={zones}
              onSelectZone={handleOpenZone}
              manualAngleOffsetRef={manualAngleOffsetRef}
              reducedMotion={reducedMotion}
              onWebGLFail={handleWebGLFail}
            />
          </Suspense>
        ) : (
          <div className="py-12 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {zones.map((zone) => (
              <button
                key={zone.buildingKey}
                type="button"
                onClick={() => handleOpenZone(zone)}
                className="editorial-focus text-left border border-[#FBF3EC]/15 hover:border-[#FBF3EC]/60 bg-[#0C0C0C] p-5 transition-colors duration-200 flex flex-col justify-between gap-6 min-h-[168px]"
              >
                <span className="font-editorial text-4xl text-[#FBF3EC]">{zone.faceCode}</span>
                <div className="space-y-1">
                  <p className="font-mono-tabular text-[11px] font-semibold tracking-[0.08em] text-[#FBF3EC]">
                    {zone.label}
                  </p>
                  <p className="font-grotesque text-xs text-[#9A9690] leading-relaxed">
                    {zone.highlights[0]}
                  </p>
                </div>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Touch & Keyboard Controls + Accessible Directory Button */}
      <div className="max-w-7xl mx-auto pt-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-t border-[#FBF3EC]/[0.08]">
        <div className="flex flex-wrap items-center gap-4">
          <p className="font-grotesque text-xs text-[#9A9690] hidden sm:block">
            {EDITORIAL_COPY.orbit.hintLeft}
          </p>
          <p className="font-grotesque text-xs text-[#9A9690] sm:hidden">
            {EDITORIAL_COPY.orbit.hintLeftMobile}
          </p>
          <button
            type="button"
            onClick={() => setShowDirectory(true)}
            className="editorial-focus inline-flex items-center gap-1.5 font-mono-tabular text-[11px] uppercase tracking-[0.08em] text-[#FBF3EC] border border-[#FBF3EC]/25 hover:border-[#FBF3EC] px-3 py-1.5 transition-colors"
          >
            <List className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Browse directory</span>
          </button>
        </div>

        <div className="flex items-center gap-3">
          {!webglFailed && !reducedMotion && (
            <div className="flex items-center gap-1.5 mr-2">
              <button
                type="button"
                onClick={() => rotateBy(-0.55)}
                aria-label="Rotate campus orbit left"
                className="editorial-focus w-9 h-9 rounded-full border border-[#FBF3EC]/20 hover:border-[#FBF3EC]/60 flex items-center justify-center text-[#FBF3EC] transition-colors"
              >
                <ChevronLeft className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => rotateBy(0.55)}
                aria-label="Rotate campus orbit right"
                className="editorial-focus w-9 h-9 rounded-full border border-[#FBF3EC]/20 hover:border-[#FBF3EC]/60 flex items-center justify-center text-[#FBF3EC] transition-colors"
              >
                <ChevronRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          )}

          <span className="font-grotesque text-xs text-[#9A9690] whitespace-nowrap">
            {EDITORIAL_COPY.orbit.hintRight}
          </span>
        </div>
      </div>

      {/* Building Detail Modal with Floors -> Rooms/Labs Click-to-Report */}
      <AnimatePresence>
        {selectedZone && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={() => setSelectedZone(null)}
            className="fixed inset-0 z-[70] bg-black/82 backdrop-blur-sm flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="orbit-zone-modal-title"
          >
            <motion.div
              initial={{ opacity: 0, y: 18, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 10, scale: 0.97 }}
              transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-2xl max-h-[88vh] flex flex-col bg-[#0A0A0A] border border-[#FBF3EC]/22 p-6 sm:p-8 space-y-5 text-[#FBF3EC]"
            >
              <div className="flex items-start justify-between gap-4 border-b border-[#FBF3EC]/12 pb-4">
                <div className="space-y-1.5">
                  <p className="font-mono-tabular text-[11px] tracking-[0.12em] text-[#9A9690]">
                    — {selectedBuilding ? `${selectedBuilding.category} · ${selectedBuilding.code}` : selectedZone.buildingKey}
                  </p>
                  <h3
                    id="orbit-zone-modal-title"
                    className="font-editorial text-2xl sm:text-3xl text-[#FBF3EC]"
                  >
                    {selectedBuilding ? selectedBuilding.name : selectedZone.label}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedZone(null)}
                  aria-label="Close building details"
                  className="editorial-focus w-9 h-9 border border-[#FBF3EC]/20 hover:border-[#FBF3EC] flex items-center justify-center text-[#FBF3EC] transition-colors shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <p className="font-grotesque text-sm text-[#C7C2BC] leading-relaxed">
                {selectedZone.description}
              </p>

              {/* Floor Filter & Room Search */}
              {selectedBuilding && (
                <div className="flex-1 min-h-0 flex flex-col space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => setActiveFloorId('ALL')}
                        className={`px-3 py-1 font-mono-tabular text-[10px] uppercase tracking-[0.08em] border transition-colors ${
                          activeFloorId === 'ALL'
                            ? 'bg-[#FBF3EC] text-[#0A0A0A] border-[#FBF3EC]'
                            : 'border-[#FBF3EC]/20 text-[#9A9690] hover:text-[#FBF3EC]'
                        }`}
                      >
                        All Floors
                      </button>
                      {selectedFloors.map((f) => (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() => setActiveFloorId(f.id)}
                          className={`px-3 py-1 font-mono-tabular text-[10px] uppercase tracking-[0.08em] border transition-colors ${
                            activeFloorId === f.id
                              ? 'bg-[#FBF3EC] text-[#0A0A0A] border-[#FBF3EC]'
                              : 'border-[#FBF3EC]/20 text-[#9A9690] hover:text-[#FBF3EC]'
                          }`}
                        >
                          {f.label} ({f.room_count ?? 0})
                        </button>
                      ))}
                    </div>

                    <div className="relative">
                      <Search className="w-3.5 h-3.5 text-[#9A9690] absolute left-2.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="search"
                        value={roomSearch}
                        onChange={(e) => setRoomSearch(e.target.value)}
                        placeholder="Filter room or lab..."
                        className="bg-[#000000] border border-[#FBF3EC]/18 pl-8 pr-3 py-1.5 text-xs text-[#FBF3EC] placeholder:text-[#7E7A74] focus:outline-none focus:border-[#FBF3EC] w-full sm:w-48"
                      />
                    </div>
                  </div>

                  <div className="flex-1 overflow-y-auto border border-[#FBF3EC]/12 divide-y divide-[#FBF3EC]/10 max-h-60">
                    {selectedRooms.length === 0 ? (
                      <p className="p-4 font-grotesque text-xs text-[#9A9690]">
                        No active rooms match your current filter.
                      </p>
                    ) : (
                      selectedRooms.map((rm) => (
                        <Link
                          key={rm.id}
                          to={`/report?room=${encodeURIComponent(rm.id)}&building=${encodeURIComponent(rm.building_id ?? selectedBuilding.id)}&floor=${encodeURIComponent(rm.floor_id ?? '')}`}
                          onClick={() => setSelectedZone(null)}
                          className="editorial-focus px-4 py-2.5 flex items-center justify-between gap-3 hover:bg-[#FBF3EC]/[0.06] transition-colors group"
                        >
                          <div className="min-w-0">
                            <p className="font-grotesque text-sm text-[#FBF3EC] truncate">
                              {rm.name}
                            </p>
                            <p className="font-mono-tabular text-[10px] text-[#9A9690]">
                              {rm.id} · {rm.floor} · {rm.wing}
                            </p>
                          </div>
                          <span className="font-mono-tabular text-[10px] uppercase tracking-[0.08em] text-[#9A9690] group-hover:text-[#FBF3EC] inline-flex items-center gap-1 shrink-0">
                            Report
                            <ArrowRight className="w-3 h-3" />
                          </span>
                        </Link>
                      ))
                    )}
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-[#FBF3EC]/12">
                {selectedZone.sampleRoomId ? (
                  <Link
                    to={`/report?room=${encodeURIComponent(selectedZone.sampleRoomId)}&building=${encodeURIComponent(selectedBuilding?.id ?? '')}`}
                    onClick={() => setSelectedZone(null)}
                    className="editorial-focus px-5 py-2.5 rounded-full bg-[#FBF3EC] text-[#0A0A0A] hover:bg-white font-grotesque text-xs font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap"
                  >
                    <span>Report in this building</span>
                    <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </Link>
                ) : (
                  <Link
                    to="/report"
                    onClick={() => setSelectedZone(null)}
                    className="editorial-focus px-5 py-2.5 rounded-full bg-[#FBF3EC] text-[#0A0A0A] hover:bg-white font-grotesque text-xs font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap"
                  >
                    <span>Open report form</span>
                    <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </Link>
                )}

                <Link
                  to="/campus-3d"
                  onClick={() => setSelectedZone(null)}
                  className="editorial-focus font-grotesque text-xs font-medium text-[#FBF3EC] border-b border-[#FBF3EC]/35 hover:border-[#FBF3EC] pb-0.5 transition-colors whitespace-nowrap"
                >
                  Open full 3D Campus Space
                </Link>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Accessible Full Building Directory Drawer/Modal */}
      <AnimatePresence>
        {showDirectory && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setShowDirectory(false)}
            className="fixed inset-0 z-[70] bg-black/82 backdrop-blur-sm flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="campus-directory-title"
          >
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 10 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-2xl max-h-[85vh] flex flex-col bg-[#0A0A0A] border border-[#FBF3EC]/22 p-6 sm:p-8 space-y-5 text-[#FBF3EC]"
            >
              <div className="flex items-start justify-between gap-4 border-b border-[#FBF3EC]/12 pb-4">
                <div>
                  <p className="font-mono-tabular text-[11px] uppercase tracking-[0.12em] text-[#9A9690]">
                    — Accessible Directory
                  </p>
                  <h3 id="campus-directory-title" className="font-editorial text-2xl sm:text-3xl mt-1">
                    All Campus Buildings
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setShowDirectory(false)}
                  aria-label="Close directory"
                  className="editorial-focus w-9 h-9 border border-[#FBF3EC]/20 hover:border-[#FBF3EC] flex items-center justify-center"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto divide-y divide-[#FBF3EC]/12">
                {directory.buildings.map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => {
                      setShowDirectory(false);
                      handleOpenZone(buildingToZone(b, directory));
                    }}
                    className="w-full text-left py-4 px-2 flex items-center justify-between gap-4 hover:bg-[#FBF3EC]/[0.04] transition-colors"
                  >
                    <div>
                      <p className="font-editorial text-lg text-[#FBF3EC]">{b.name}</p>
                      <p className="font-mono-tabular text-[11px] text-[#9A9690]">
                        {b.category} · {b.floor_count ?? 0} floors · {b.room_count ?? 0} rooms
                      </p>
                    </div>
                    <ArrowRight className="w-4 h-4 text-[#9A9690] shrink-0" />
                  </button>
                ))}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}
