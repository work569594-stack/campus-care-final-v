import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowRight,
  Building2,
  ClipboardList,
  Compass,
  Eye,
  EyeOff,
  FilePlus2,
  Flame,
  Info,
  LocateFixed,
  MapPin,
  Minus,
  Moon,
  Plus,
  Search,
  Sun,
  UserCheck,
  X,
} from 'lucide-react';
import {
  Campus3DScene,
  type Campus3DControlApi,
  type CampusBuildingSelection,
} from '@/src/components/Campus3DScene';
import { EnvControlPanel } from '@/src/components/campus3d/EnvControlPanel';
import { type CampusEnvironmentState } from '@/src/components/campus3d/types';
import { FloorPlanSVG } from '@/src/components/FloorPlanSVG';
import { StatusBadge, UrgencyBadge } from '@/src/components/StatusBadge';
import { getMapIssueMarkers, getRooms, getStats, subscribeToIssues } from '@/src/lib/data';
import {
  BUILDING_CATEGORIES,
  getMarkerStatusVisual,
  LANDMARK_BY_ID,
  MITS_LANDMARKS,
  resolveIssueLandmark,
  type MitsLandmark,
} from '@/src/lib/mitsCampusGeo';
import type { BuildingCategory, CampusStats, MapIssueMarker, Room } from '@/src/types/campus';

const MARKER_LEGEND = [
  { label: 'Pending', color: '#EF4444' },
  { label: 'Assigned', color: '#F97316' },
  { label: 'Work in Progress', color: '#3B82F6' },
  { label: 'Awaiting Verification', color: '#F59E0B' },
  { label: 'Resolved', color: '#10B981' },
];

const SHORT_CATEGORY_LABELS: Record<BuildingCategory | 'All', string> = {
  All: 'All',
  'Academic Blocks': 'Academic',
  Hostels: 'Hostels',
  'Sports Facilities': 'Sports',
  'Food Courts': 'Food Courts',
  'Administrative Buildings': 'Others',
};

function landmarkToSelection(lm: MitsLandmark): CampusBuildingSelection {
  return {
    id: lm.id,
    building: lm.dbBuilding,
    name: lm.name,
    category: lm.category,
    subtitle: lm.description,
    facilities: lm.facilities,
    sampleRoomId: lm.sampleRoomId,
    matchedRoomIds: lm.matchedRoomIds,
  };
}

export function Campus3DPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const initialHotspot = searchParams.get('mode') === 'admin';

  const controlsApiRef = useRef<Campus3DControlApi | null>(null);

  const [stats, setStats] = useState<CampusStats | null>(null);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [mapIssues, setMapIssues] = useState<MapIssueMarker[]>([]);

  const [viewMode, setViewMode] = useState<'3d' | '2d'>('3d');
  const [envState, setEnvState] = useState<CampusEnvironmentState>({
    timeHours: 14.5,
    liveTime: false,
    weather: 'clear',
    season: 'auto',
    livingScene: true,
    lockAngle: false,
  });
  const daylightMode = envState.timeHours >= 6 && envState.timeHours < 18.5;
  const [compassDeg, setCompassDeg] = useState(0);

  const patchEnvState = useCallback((patch: Partial<CampusEnvironmentState>) => {
    setEnvState((prev) => ({ ...prev, ...patch }));
  }, []);

  const toggleDayNightPreset = useCallback(() => {
    setEnvState((prev) => {
      const isCurrentlyDay = prev.timeHours >= 6 && prev.timeHours < 18.5;
      return {
        ...prev,
        liveTime: false,
        timeHours: isCurrentlyDay ? 22.0 : 12.5,
      };
    });
  }, []);

  useEffect(() => {
    if (!envState.liveTime) return;
    const syncClock = () => {
      const now = new Date();
      const dec = now.getHours() + now.getMinutes() / 60 + now.getSeconds() / 3600;
      setEnvState((prev) => (prev.liveTime ? { ...prev, timeHours: dec } : prev));
    };
    syncClock();
    const id = window.setInterval(syncClock, 15000);
    return () => window.clearInterval(id);
  }, [envState.liveTime]);

  const [selected, setSelected] = useState<CampusBuildingSelection | null>(() =>
    typeof window !== 'undefined' && window.innerWidth < 640
      ? null
      : landmarkToSelection(MITS_LANDMARKS[0]),
  );
  const [selectedIssue, setSelectedIssue] = useState<MapIssueMarker | null>(null);
  const [focusLandmarkId, setFocusLandmarkId] = useState<string | null>(null);

  const [globalQuery, setGlobalQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [activeCategory, setActiveCategory] = useState<BuildingCategory | 'All'>('All');
  const [hotspotMode, setHotspotMode] = useState(initialHotspot);
  const [showResolvedMarkers, setShowResolvedMarkers] = useState(false);
  const [hoveredText, setHoveredText] = useState<string | null>(null);

  const [roomQuery, setRoomQuery] = useState('');
  const [floorFilter, setFloorFilter] = useState<'ALL' | 'GF' | 'FF' | 'OUTDOOR'>('ALL');

  const refreshData = useCallback(() => {
    void getStats().then(setStats).catch(() => {});
    void getMapIssueMarkers().then(setMapIssues).catch(() => {});
  }, []);

  useEffect(() => {
    void getRooms().then(setRooms).catch(() => {});
    refreshData();
    return subscribeToIssues(refreshData);
  }, [refreshData]);

  const buildingOpenCounts = useMemo(
    () =>
      (stats?.by_building ?? []).reduce<Record<string, number>>((acc, item) => {
        acc[item.building] = item.open;
        return acc;
      }, {}),
    [stats],
  );

  const roomOpenMap = useMemo(() => {
    const map = new Map<string, { open: number; urgent: number }>();
    for (const rc of stats?.room_counts ?? []) {
      map.set(rc.room_id, { open: rc.open_count, urgent: rc.urgent_count });
    }
    return map;
  }, [stats]);

  const searchResults = useMemo(() => {
    const q = globalQuery.trim().toLowerCase();
    if (!q) return { landmarks: [] as MitsLandmark[], rooms: [] as Room[], issues: [] as MapIssueMarker[] };

    const matchedLandmarks = MITS_LANDMARKS.filter(
      (lm) =>
        lm.name.toLowerCase().includes(q) ||
        lm.shortLabel.toLowerCase().includes(q) ||
        lm.dbBuilding.toLowerCase().includes(q) ||
        lm.category.toLowerCase().includes(q) ||
        (lm.keywords ?? []).some((k) => k.toLowerCase().includes(q)),
    ).slice(0, 6);

    const matchedRooms = rooms
      .filter(
        (r) =>
          r.name.toLowerCase().includes(q) ||
          r.id.toLowerCase().includes(q) ||
          r.building.toLowerCase().includes(q),
      )
      .slice(0, 6);

    const matchedIssues = mapIssues
      .filter(
        (i) =>
          i.ticket_id.toLowerCase().includes(q) ||
          i.title.toLowerCase().includes(q),
      )
      .slice(0, 5);

    return { landmarks: matchedLandmarks, rooms: matchedRooms, issues: matchedIssues };
  }, [globalQuery, rooms, mapIssues]);

  const selectedLandmarkOpenCount = useMemo(() => {
    if (!selected) return 0;
    const lm = LANDMARK_BY_ID.get(selected.id);
    if (!lm) return buildingOpenCounts[selected.building] ?? 0;
    if (mapIssues.length > 0) {
      return mapIssues.filter(
        (i) => i.status !== 'resolved' && resolveIssueLandmark(i).id === lm.id,
      ).length;
    }
    return buildingOpenCounts[selected.building] ?? 0;
  }, [selected, mapIssues, buildingOpenCounts]);

  const buildingRooms = useMemo(() => {
    if (!selected) return [];
    const q = roomQuery.trim().toLowerCase();
    const matchedIds = selected.matchedRoomIds;
    return rooms
      .filter((r) => {
        if (matchedIds && matchedIds.length > 0) {
          return matchedIds.includes(r.id);
        }
        return r.building === selected.building;
      })
      .filter((r) => (floorFilter === 'ALL' ? true : r.floor === floorFilter))
      .filter((r) =>
        q ? r.name.toLowerCase().includes(q) || r.id.toLowerCase().includes(q) : true,
      );
  }, [rooms, selected, roomQuery, floorFilter]);

  const landmarkIssues = useMemo(() => {
    if (!selected) return [];
    return mapIssues
      .filter((i) => resolveIssueLandmark(i).id === selected.id)
      .filter((i) => (showResolvedMarkers ? true : i.status !== 'resolved'))
      .slice(0, 6);
  }, [mapIssues, selected, showResolvedMarkers]);

  const focusAndSelectLandmark = (lm: MitsLandmark, roomIdQuery?: string) => {
    setSelectedIssue(null);
    setSelected(landmarkToSelection(lm));
    setFocusLandmarkId(lm.id);
    controlsApiRef.current?.focusLandmark(lm.id);
    setFloorFilter('ALL');
    setRoomQuery(roomIdQuery ?? '');
    setSearchFocused(false);
    if (viewMode !== '3d') setViewMode('3d');
  };

  const handleSelectRoomSearch = (room: Room) => {
    const lm = resolveIssueLandmark({ room_id: room.id, building: room.building });
    focusAndSelectLandmark(lm, room.id);
    setGlobalQuery('');
  };

  const handleSelectIssueSearch = (issue: MapIssueMarker) => {
    const lm = resolveIssueLandmark(issue);
    setSelected(landmarkToSelection(lm));
    setSelectedIssue(issue);
    setFocusLandmarkId(lm.id);
    controlsApiRef.current?.focusLandmark(lm.id);
    setSearchFocused(false);
    setGlobalQuery('');
    if (viewMode !== '3d') setViewMode('3d');
  };

  const jumpToJubileeGate = () => {
    const arch = LANDMARK_BY_ID.get('arch-lt');
    if (arch) {
      setSelectedIssue(null);
      setSelected(landmarkToSelection(arch));
    }
    controlsApiRef.current?.focusCoords([36, 17, 6], [22, 2, -6]);
  };

  return (
    <div className="flex h-[calc(100vh-4rem)] min-h-[600px] bg-[#000000] overflow-hidden">
      {/* Left Navigation & MITS Architectural Rail (Desktop) */}
      <aside className="hidden lg:flex w-60 shrink-0 flex-col justify-between bg-[#0A0A0A] border-r border-[#FBF3EC]/14 p-4 select-none">
        <div className="space-y-5">
          <div>
            <p className="font-mono-tabular text-[10px] font-medium uppercase tracking-[0.14em] text-[#9A9690]">
              — Campus Space
            </p>
            <p className="font-grotesque text-xs text-[#C7C2BC] mt-1">Explore · Report · Track</p>
          </div>

          <nav className="space-y-1.5" aria-label="Campus Map Actions">
            <button
              type="button"
              onClick={() => setViewMode('3d')}
              className="w-full flex items-center gap-3 px-3.5 py-2.5 bg-[#FBF3EC] text-[#0A0A0A] font-grotesque text-xs font-semibold"
            >
              <MapPin className="w-4 h-4 shrink-0" />
              <span>3D Campus Space</span>
            </button>

            <button
              type="button"
              onClick={() => navigate('/track')}
              className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-slate-300 hover:text-white hover:bg-white/[0.06] text-sm font-medium transition-colors"
            >
              <ClipboardList className="w-4 h-4 shrink-0 text-slate-400" />
              <span>My Complaints</span>
            </button>

            <button
              type="button"
              onClick={() => navigate('/report')}
              className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-slate-300 hover:text-white hover:bg-white/[0.06] text-sm font-medium transition-colors"
            >
              <FilePlus2 className="w-4 h-4 shrink-0 text-slate-400" />
              <span>Submit Complaint</span>
            </button>

            <button
              type="button"
              onClick={() => navigate('/#developers')}
              className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-slate-300 hover:text-white hover:bg-white/[0.06] text-sm font-medium transition-colors"
            >
              <Info className="w-4 h-4 shrink-0 text-slate-400" />
              <span>About CampusCare</span>
            </button>
          </nav>

          <div className="pt-3 border-t border-white/10 space-y-2">
            <p className="text-[11px] font-medium text-slate-400 px-1">Map Overlays</p>
            <button
              type="button"
              onClick={() => setHotspotMode((h) => !h)}
              className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-medium border transition-colors ${
                hotspotMode
                  ? 'bg-amber-500/20 text-amber-300 border-amber-400/40'
                  : 'bg-white/[0.03] text-slate-300 border-white/10 hover:text-white'
              }`}
            >
              <span className="inline-flex items-center gap-2">
                <Flame className="w-3.5 h-3.5 text-amber-300" />
                Hotspot Rings
              </span>
              <span className="font-mono-tabular text-[10px]">{hotspotMode ? 'ON' : 'OFF'}</span>
            </button>

            <button
              type="button"
              onClick={toggleDayNightPreset}
              className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-medium border border-white/10 bg-white/[0.03] text-slate-300 hover:text-white transition-colors"
            >
              <span className="inline-flex items-center gap-2">
                {daylightMode ? (
                  <Sun className="w-3.5 h-3.5 text-amber-300" />
                ) : (
                  <Moon className="w-3.5 h-3.5 text-blue-300" />
                )}
                {daylightMode ? 'Daylight Scene' : 'Night Scene'}
              </span>
            </button>
          </div>
        </div>

        {/* Heritage Architectural Facade Crest */}
        <div className="pt-4 border-t border-white/10 flex flex-col items-center text-center gap-2">
          <svg
            viewBox="0 0 180 86"
            className="w-40 h-20 text-slate-400/75"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
            aria-hidden="true"
          >
            <path d="M12 78 H168" />
            <path d="M22 78 V44 H62 V78" />
            <path d="M118 78 V44 H158 V78" />
            <path d="M62 78 V32 H118 V78" />
            <path d="M76 32 V24 H104 V32" />
            <path d="M80 24 C80 11 100 11 100 24" />
            <path d="M90 12 V5" />
            <rect x="78" y="48" width="24" height="30" />
            <path d="M32 52 H52 M32 62 H52 M128 52 H148 M128 62 H148" />
          </svg>
          <p className="font-display text-sm font-semibold text-white">MITS Gwalior</p>
        </div>
      </aside>

      {/* Main Viewport Area */}
      <div className="relative flex-1 min-w-0 h-full overflow-hidden">
        {viewMode === '3d' ? (
          <Campus3DScene
            openCountsByBuilding={buildingOpenCounts}
            issues={mapIssues}
            selectedLandmarkId={selected?.id ?? null}
            selectedBuilding={selected?.building ?? null}
            selectedIssueId={selectedIssue?.id ?? null}
            activeCategory={activeCategory}
            hotspotMode={hotspotMode}
            showResolvedMarkers={showResolvedMarkers}
            focusLandmarkId={focusLandmarkId}
            hideTopHint
            hideCameraDock
            daylightMode={daylightMode}
            environment={envState}
            controlsApiRef={controlsApiRef}
            onAzimuthChange={setCompassDeg}
            onHoverChange={setHoveredText}
            onToggleHotspotMode={() => setHotspotMode((h) => !h)}
            onSelectBuilding={(sel) => {
              setSelectedIssue(null);
              setSelected(sel);
              setFocusLandmarkId(sel.id);
              setFloorFilter('ALL');
              setRoomQuery('');
            }}
            onSelectIssue={(marker) => {
              const lm = resolveIssueLandmark(marker);
              setSelected(landmarkToSelection(lm));
              setSelectedIssue(marker);
              setFocusLandmarkId(lm.id);
            }}
          />
        ) : (
          <div className="w-full h-full overflow-y-auto bg-[#070B14] pt-20 pb-10 px-4 sm:px-6">
            <div className="max-w-5xl mx-auto">
              <FloorPlanSVG
                rooms={rooms.length > 0 ? rooms : undefined}
                roomCounts={stats?.room_counts ?? []}
                heatmapMode={hotspotMode}
                onSelectRoom={(room) =>
                  navigate(`/report?room=${encodeURIComponent(room.id)}`)
                }
              />
            </div>
          </div>
        )}

        {/* Top Floating Search Bar + Category Filter Tabs + 2D/3D Switcher */}
        <div className="pointer-events-none absolute top-3.5 left-3.5 right-3.5 z-20 flex flex-wrap items-center justify-between gap-2.5">
          {/* Search Input */}
          <div className="pointer-events-auto relative w-full sm:w-72 md:w-80">
            <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={globalQuery}
              onFocus={() => setSearchFocused(true)}
              onChange={(e) => {
                setGlobalQuery(e.target.value);
                setSearchFocused(true);
              }}
              placeholder="Search for buildings (e.g. Main Building, Hostel)"
              className="w-full pl-10 pr-8 py-2.5 rounded-full bg-white text-slate-900 placeholder:text-slate-500 text-xs font-medium shadow-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            {globalQuery && (
              <button
                type="button"
                onClick={() => setGlobalQuery('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-900"
                aria-label="Clear search"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}

            {searchFocused &&
              globalQuery.trim().length > 0 &&
              (searchResults.landmarks.length > 0 ||
                searchResults.rooms.length > 0 ||
                searchResults.issues.length > 0) && (
                <div
                  className="absolute left-0 right-0 mt-2 max-h-72 overflow-y-auto rounded-xl border border-white/15 p-1.5 space-y-1 shadow-2xl z-30"
                  style={{ backgroundColor: 'rgba(11, 22, 44, 0.98)' }}
                >
                  {searchResults.landmarks.map((lm) => (
                    <button
                      key={lm.id}
                      type="button"
                      onClick={() => {
                        focusAndSelectLandmark(lm);
                        setGlobalQuery('');
                      }}
                      className="w-full text-left px-3 py-2 rounded-xl hover:bg-white/[0.08] flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-white truncate">{lm.name}</p>
                        <p className="text-[11px] text-blue-300">{lm.category}</p>
                      </div>
                      <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    </button>
                  ))}

                  {searchResults.rooms.map((rm) => (
                    <button
                      key={rm.id}
                      type="button"
                      onClick={() => handleSelectRoomSearch(rm)}
                      className="w-full text-left px-3 py-1.5 rounded-xl hover:bg-white/[0.08] flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-medium text-slate-200 truncate">{rm.name}</p>
                        <p className="text-[11px] text-slate-400 font-mono-tabular">
                          {rm.id} · {rm.building}
                        </p>
                      </div>
                      <MapPin className="w-3.5 h-3.5 text-blue-400 shrink-0" />
                    </button>
                  ))}

                  {searchResults.issues.map((iss) => (
                    <button
                      key={iss.id}
                      type="button"
                      onClick={() => handleSelectIssueSearch(iss)}
                      className="w-full text-left px-3 py-1.5 rounded-xl hover:bg-white/[0.08] flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-mono-tabular text-[11px] font-semibold text-amber-300">
                          {iss.ticket_id} · {getMarkerStatusVisual(iss.status).label}
                        </p>
                        <p className="text-slate-200 truncate">{iss.title}</p>
                      </div>
                      <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    </button>
                  ))}
                </div>
              )}
          </div>

          {/* Category Filter Chips (Clean single-line horizontal wrap) */}
          <div className="pointer-events-auto flex flex-wrap items-center gap-1.5">
            {BUILDING_CATEGORIES.map((cat) => {
              const active = activeCategory === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setActiveCategory(cat)}
                  className={`px-3 py-1.5 rounded-full text-xs font-medium border shadow-lg transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-blue-600 text-white border-blue-400/60'
                      : 'text-slate-200 border-white/15 hover:text-white'
                  }`}
                  style={active ? undefined : { backgroundColor: 'rgba(11, 22, 44, 0.92)' }}
                >
                  {SHORT_CATEGORY_LABELS[cat]}
                </button>
              );
            })}
          </div>

          {/* 2D | 3D View Switcher */}
          <div
            className="pointer-events-auto inline-flex items-center p-1 rounded-full border border-white/15 shadow-xl"
            style={{ backgroundColor: 'rgba(11, 22, 44, 0.94)' }}
          >
            <button
              type="button"
              onClick={() => setViewMode('2d')}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors ${
                viewMode === '2d'
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              2D
            </button>
            <button
              type="button"
              onClick={() => setViewMode('3d')}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors ${
                viewMode === '3d'
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              3D
            </button>
          </div>
        </div>

        {/* Subtle Hover / Active Location Chip */}
        {viewMode === '3d' && hoveredText && (
          <div
            className="pointer-events-none absolute top-16 left-1/2 -translate-x-1/2 z-10 px-3 py-1 rounded-lg border border-white/15 text-[11px] font-medium text-slate-100 shadow-lg whitespace-nowrap"
            style={{ backgroundColor: 'rgba(11, 22, 44, 0.92)' }}
          >
            {hoveredText}
          </div>
        )}

        {/* Collapsible Floating Atmosphere & Scene Control Panel */}
        {viewMode === '3d' && (
          <div className="pointer-events-none absolute top-28 left-3.5 md:top-auto md:bottom-4 md:left-1/2 md:-translate-x-1/2 z-20">
            <EnvControlPanel
              env={envState}
              viewMode={viewMode}
              onChangeEnv={patchEnvState}
              onChangeViewMode={setViewMode}
            />
          </div>
        )}

        {/* Bottom-Left Complaint Status Legend Card (Matches reference screenshot) */}
        {viewMode === '3d' && (
          <div
            className="hidden sm:block absolute bottom-4 left-3.5 z-20 rounded-xl border border-white/15 p-3.5 shadow-2xl w-52 space-y-2.5"
            style={{ backgroundColor: 'rgba(11, 22, 44, 0.94)' }}
          >
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold text-white">Complaint Status</p>
              <button
                type="button"
                onClick={() => setShowResolvedMarkers((s) => !s)}
                className="text-[10px] font-medium text-blue-300 hover:text-blue-200 inline-flex items-center gap-1"
              >
                {showResolvedMarkers ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                <span>{showResolvedMarkers ? 'Hide' : 'Show'}</span>
              </button>
            </div>
            <div className="space-y-1.5">
              {MARKER_LEGEND.map((item) => (
                <div key={item.label} className="flex items-center gap-2.5 text-xs text-slate-200">
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: item.color }}
                  />
                  <span>{item.label}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Right Building Details / Complaint Marker Inspector Card */}
        {viewMode === '3d' && (selectedIssue ? (
          <div
            className="absolute top-28 sm:top-24 lg:top-16 right-3.5 z-20 max-w-xs sm:max-w-sm w-[calc(100vw-1.75rem)] rounded-xl border border-blue-400/35 p-4 space-y-3.5 shadow-2xl"
            style={{ backgroundColor: 'rgba(11, 22, 44, 0.95)' }}
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="font-mono-tabular text-xs font-semibold text-blue-300">
                  {selectedIssue.ticket_id} · 3D Map Marker
                </p>
                <h2 className="font-display text-base font-semibold text-white mt-0.5">
                  {selectedIssue.title}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setSelectedIssue(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-white/10"
                aria-label="Close complaint card"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status={selectedIssue.status} />
              <UrgencyBadge urgency={selectedIssue.urgency} />
            </div>

            <div className="p-3 rounded-xl bg-white/[0.04] border border-white/10 space-y-1.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-400">Location</span>
                <span className="font-mono-tabular text-white text-right">
                  {selectedIssue.room_id} · {selectedIssue.building}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-400">Category</span>
                <span className="text-slate-200">{selectedIssue.category}</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-400">Assigned Worker</span>
                <span className="text-blue-200 inline-flex items-center gap-1">
                  {selectedIssue.technician_name ? (
                    <>
                      <UserCheck className="w-3 h-3" />
                      <span>{selectedIssue.technician_name}</span>
                    </>
                  ) : (
                    <span className="text-amber-300">Pending dispatch</span>
                  )}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => navigate(`/track?ticket=${encodeURIComponent(selectedIssue.ticket_id)}`)}
                className="py-2 px-3 rounded-xl text-xs font-semibold bg-blue-600 hover:bg-blue-500 text-white inline-flex items-center justify-center gap-1.5"
              >
                <span>Track Ticket</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setSelectedIssue(null)}
                className="py-2 px-3 rounded-xl text-xs font-medium border border-white/15 bg-white/[0.05] hover:bg-white/[0.09] text-slate-200"
              >
                Inspect Building
              </button>
            </div>
          </div>
        ) : selected ? (
          <div
            className="absolute top-28 sm:top-24 lg:top-16 right-3.5 z-20 w-72 sm:w-80 max-w-[calc(100vw-1.75rem)] rounded-xl border border-white/15 p-4 space-y-3 shadow-2xl max-h-[calc(100%-15rem)] overflow-y-auto"
            style={{ backgroundColor: 'rgba(11, 22, 44, 0.95)' }}
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-[11px] font-mono-tabular text-blue-300">
                  {selected.category} · {selectedLandmarkOpenCount} active
                </p>
                <h2 className="font-display text-base font-semibold text-white mt-0.5 flex items-center gap-1.5">
                  <Building2 className="w-4 h-4 text-blue-400 shrink-0" />
                  <span>{selected.name}</span>
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-white/10"
                aria-label="Close inspector"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-slate-300 leading-relaxed">{selected.subtitle}</p>

            {selected.facilities && selected.facilities.length > 0 && (
              <div className="space-y-1">
                <p className="text-xs font-semibold text-white">Facilities:</p>
                <ul className="space-y-0.5 text-xs text-slate-300 pl-3 list-disc">
                  {selected.facilities.map((fac) => (
                    <li key={fac}>{fac}</li>
                  ))}
                </ul>
              </div>
            )}

            {landmarkIssues.length > 0 && (
              <div className="space-y-1.5 pt-1 border-t border-white/10">
                <p className="text-[11px] font-medium text-slate-400">
                  Live Markers ({landmarkIssues.length})
                </p>
                <div className="space-y-1 max-h-24 overflow-y-auto pr-1">
                  {landmarkIssues.map((iss) => {
                    const vis = getMarkerStatusVisual(iss.status);
                    return (
                      <button
                        key={iss.id}
                        type="button"
                        onClick={() => setSelectedIssue(iss)}
                        className="w-full text-left px-2.5 py-1.5 rounded-lg bg-white/[0.04] hover:bg-white/[0.09] border border-white/[0.06] flex items-center justify-between gap-2 text-xs"
                      >
                        <span className="truncate text-slate-200">
                          <span className="font-mono-tabular text-blue-300 mr-1.5">
                            {iss.ticket_id}
                          </span>
                          {iss.title}
                        </span>
                        <span
                          className="text-[10px] font-medium px-1.5 py-0.5 rounded shrink-0"
                          style={{
                            color: vis.cssColor,
                            backgroundColor: 'rgba(255,255,255,0.06)',
                          }}
                        >
                          {vis.label}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Floor filter + room search */}
            <div className="space-y-1.5 pt-1 border-t border-white/10">
              <div className="flex items-center gap-1">
                {(['ALL', 'GF', 'FF', 'OUTDOOR'] as const).map((fl) => (
                  <button
                    key={fl}
                    type="button"
                    onClick={() => setFloorFilter(fl)}
                    className={`px-2 py-0.5 rounded-lg text-[10px] font-medium transition-colors ${
                      floorFilter === fl
                        ? 'bg-blue-600 text-white'
                        : 'text-slate-400 hover:text-white bg-white/[0.04]'
                    }`}
                  >
                    {fl === 'ALL' ? 'All' : fl}
                  </button>
                ))}
              </div>
              <input
                type="text"
                value={roomQuery}
                onChange={(e) => setRoomQuery(e.target.value)}
                placeholder={`Filter rooms in ${selected.name}...`}
                className="w-full px-3 py-1.5 rounded-lg bg-white/[0.05] border border-white/10 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-blue-400"
              />
            </div>

            <div className="max-h-32 overflow-y-auto pr-1 space-y-1">
              {buildingRooms.slice(0, 30).map((room) => {
                const counts = roomOpenMap.get(room.id);
                const open = counts?.open ?? 0;
                return (
                  <button
                    key={room.id}
                    type="button"
                    onClick={() =>
                      navigate(
                        `/report?room=${encodeURIComponent(room.id)}&building=${encodeURIComponent(room.building_id ?? room.building)}&floor=${encodeURIComponent(room.floor_id ?? room.floor)}`,
                      )
                    }
                    className="w-full text-left px-2.5 py-1.5 rounded-lg bg-white/[0.03] hover:bg-white/[0.08] border border-white/[0.06] flex items-center justify-between gap-2 text-xs group"
                  >
                    <div className="min-w-0">
                      <p className="font-medium text-slate-100 truncate group-hover:text-blue-300">
                        {room.name}
                      </p>
                      <p className="text-[10px] text-slate-400 font-mono-tabular">
                        {room.id} · {room.floor}
                      </p>
                    </div>
                    {open > 0 && (
                      <span className="text-[10px] font-mono-tabular px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300 shrink-0">
                        {open} open
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() =>
                navigate(
                  `/report?room=${encodeURIComponent(selected.sampleRoomId)}&building=${encodeURIComponent(selected.building)}`,
                )
              }
              className="w-full py-2.5 px-3 rounded-xl text-xs font-semibold bg-blue-600 hover:bg-blue-500 text-white inline-flex items-center justify-center gap-1.5 shadow-lg transition-colors"
            >
              <span>Report Problem Here</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        ) : null)}

        {/* Bottom-Right Map Navigation Controls Stack (Jubilee Gate, Compass, +, -, Recenter) */}
        {viewMode === '3d' && (
          <div className="absolute bottom-4 right-3.5 z-20 flex flex-col items-end gap-2">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={jumpToJubileeGate}
                className="px-3 py-2 rounded-xl border border-white/15 text-xs font-medium text-white hover:bg-blue-600/80 transition-colors shadow-xl flex items-center gap-1.5"
                style={{ backgroundColor: 'rgba(11, 22, 44, 0.94)' }}
                title="Jump to Jubilee Gate & Architecture Wing"
              >
                <Building2 className="w-3.5 h-3.5 text-blue-300" />
                <span>Jubilee Gate</span>
              </button>

              <button
                type="button"
                onClick={() => controlsApiRef.current?.resetNorth()}
                className="w-10 h-10 rounded-full border border-white/15 text-white hover:bg-blue-600/80 transition-colors shadow-xl flex flex-col items-center justify-center"
                style={{ backgroundColor: 'rgba(11, 22, 44, 0.94)' }}
                title="Align camera North"
                aria-label="Compass North Reset"
              >
                <Compass
                  className="w-4 h-4 text-blue-300 transition-transform duration-150"
                  style={{ transform: `rotate(${-compassDeg}deg)` }}
                />
                <span className="text-[9px] font-bold leading-none text-slate-200">N</span>
              </button>
            </div>

            <div className="flex flex-col gap-1.5">
              <button
                type="button"
                onClick={() => setHotspotMode((h) => !h)}
                className={`lg:hidden w-10 h-10 rounded-xl border transition-colors shadow-xl flex items-center justify-center ${
                  hotspotMode
                    ? 'border-amber-400/50 text-amber-300'
                    : 'border-white/15 text-slate-300 hover:text-white'
                }`}
                style={{ backgroundColor: 'rgba(11, 22, 44, 0.94)' }}
                title="Toggle Hotspot Rings"
                aria-label="Toggle Hotspot Rings"
              >
                <Flame className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={toggleDayNightPreset}
                className="lg:hidden w-10 h-10 rounded-xl border border-white/15 text-white hover:bg-blue-600/80 transition-colors shadow-xl flex items-center justify-center"
                style={{ backgroundColor: 'rgba(11, 22, 44, 0.94)' }}
                title={daylightMode ? 'Switch to Night Scene' : 'Switch to Daylight Scene'}
                aria-label="Toggle Daylight or Night Scene"
              >
                {daylightMode ? <Sun className="w-4 h-4 text-amber-300" /> : <Moon className="w-4 h-4 text-blue-300" />}
              </button>
              <button
                type="button"
                onClick={() => controlsApiRef.current?.zoomIn()}
                className="w-10 h-10 rounded-xl border border-white/15 text-white hover:bg-blue-600/80 transition-colors shadow-xl flex items-center justify-center"
                style={{ backgroundColor: 'rgba(11, 22, 44, 0.94)' }}
                title="Zoom In"
                aria-label="Zoom In"
              >
                <Plus className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => controlsApiRef.current?.zoomOut()}
                className="w-10 h-10 rounded-xl border border-white/15 text-white hover:bg-blue-600/80 transition-colors shadow-xl flex items-center justify-center"
                style={{ backgroundColor: 'rgba(11, 22, 44, 0.94)' }}
                title="Zoom Out"
                aria-label="Zoom Out"
              >
                <Minus className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => controlsApiRef.current?.recenter()}
                className="w-10 h-10 rounded-xl border border-white/15 text-white hover:bg-blue-600/80 transition-colors shadow-xl flex items-center justify-center"
                style={{ backgroundColor: 'rgba(11, 22, 44, 0.94)' }}
                title="Recenter Overview"
                aria-label="Recenter Overview"
              >
                <LocateFixed className="w-4 h-4 text-blue-300" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
