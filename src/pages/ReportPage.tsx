import React, { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ImagePlus,
  Loader2,
  Lock,
  MapPin,
  Search,
  Trash2,
  Unlock,
  UploadCloud,
} from 'lucide-react';
import { FloorPlanSVG } from '@/src/components/FloorPlanSVG';
import { StatusBadge, UrgencyBadge } from '@/src/components/StatusBadge';
import { useAuth } from '@/src/context/AuthContext';
import { useSmoothScroll } from '@/src/context/LenisContext';
import { useSound } from '@/src/context/SoundContext';
import { useToast } from '@/src/context/ToastContext';
import { getCategoriesForRoomType } from '@/src/lib/campus';
import {
  createIssue,
  getLocationDirectory,
  getStats,
  lookupRoomStatus,
} from '@/src/lib/data';
import { createIssueSchema, MAX_PHOTOS, validateImageFile } from '@/src/lib/validation';
import type {
  Issue,
  IssueCategory,
  IssueUrgency,
  LocationDirectory,
  RoomIssueSummary,
} from '@/src/types/campus';

const STEP_TITLES = [
  '01. Location',
  '02. Category',
  '03. Details & Photos',
  '04. Review & Submit',
];

function createIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `cc-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
}

export function ReportPage() {
  const [searchParams] = useSearchParams();
  const initialRoomParam = (searchParams.get('room') ?? '').trim();
  const initialBuildingParam = (searchParams.get('building') ?? '').trim();
  const initialCatParam = (searchParams.get('category') as IssueCategory | null) ?? null;

  const { refreshProfile } = useAuth();
  const { scrollTo } = useSmoothScroll();
  const { play } = useSound();
  const { pushToast } = useToast();

  const [directory, setDirectory] = useState<LocationDirectory>({
    buildings: [],
    floors: [],
    rooms: [],
  });
  const [roomCounts, setRoomCounts] = useState<RoomIssueSummary[]>([]);
  const [loadingLocations, setLoadingLocations] = useState(true);
  const [step, setStep] = useState(1);

  // Location state + pre-fill validation
  const [selectedRoomId, setSelectedRoomId] = useState<string>('');
  const [locationLocked, setLocationLocked] = useState(false);
  const [locationWarning, setLocationWarning] = useState<string | null>(null);
  const [buildingFilter, setBuildingFilter] = useState<string>('ALL');
  const [floorFilter, setFloorFilter] = useState<string>('ALL');
  const [roomSearch, setRoomSearch] = useState('');

  // Form fields
  const [category, setCategory] = useState<IssueCategory>(initialCatParam ?? 'Projectors');
  const [urgency, setUrgency] = useState<IssueUrgency>('medium');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [previews, setPreviews] = useState<string[]>([]);
  const [fieldError, setFieldError] = useState<string | null>(null);

  // Submission + idempotency
  const [submitting, setSubmitting] = useState(false);
  const [idempotencyKey, setIdempotencyKey] = useState(createIdempotencyKey);
  const [createdTicket, setCreatedTicket] = useState<Issue | null>(null);

  useEffect(() => {
    let active = true;
    setLoadingLocations(true);
    setLocationWarning(null);

    Promise.all([
      getLocationDirectory(),
      getStats().catch(() => null),
      initialRoomParam ? lookupRoomStatus(initialRoomParam).catch(() => null) : Promise.resolve(null),
    ])
      .then(([dir, stats, roomLookup]) => {
        if (!active) return;
        setDirectory(dir);
        if (stats) setRoomCounts(stats.room_counts);

        if (initialRoomParam) {
          if (!roomLookup) {
            setLocationWarning(
              `The requested location "${initialRoomParam}" was not found in the campus directory. Please select a valid active location below.`,
            );
            setSelectedRoomId('');
            setLocationLocked(false);
            setBuildingFilter(dir.buildings[0]?.name ?? 'ALL');
            return;
          }
          if (!roomLookup.isActive) {
            setLocationWarning(
              `Location "${roomLookup.room.name}" (${roomLookup.room.id}) is currently inactive and cannot accept new reports. Please choose an active location.`,
            );
            setSelectedRoomId('');
            setLocationLocked(false);
            setBuildingFilter(dir.buildings[0]?.name ?? 'ALL');
            return;
          }
          setSelectedRoomId(roomLookup.room.id);
          setBuildingFilter(roomLookup.room.building);
          setFloorFilter(roomLookup.room.floor);
          setLocationLocked(true);
          return;
        }

        if (initialBuildingParam) {
          const matchB = dir.buildings.find(
            (b) =>
              b.id === initialBuildingParam ||
              b.name.toLowerCase() === initialBuildingParam.toLowerCase(),
          );
          if (matchB) {
            setBuildingFilter(matchB.name);
            const firstRm = dir.rooms.find(
              (r) => r.building_id === matchB.id || r.building === matchB.name,
            );
            if (firstRm) setSelectedRoomId(firstRm.id);
            return;
          }
        }

        if (dir.buildings.length > 0) {
          setBuildingFilter(dir.buildings[0].name);
        }
      })
      .finally(() => {
        if (active) setLoadingLocations(false);
      });

    return () => {
      active = false;
    };
  }, [initialRoomParam, initialBuildingParam]);

  useEffect(() => {
    const urls = files.map((f) => URL.createObjectURL(f));
    setPreviews(urls);
    return () => {
      urls.forEach((u) => URL.revokeObjectURL(u));
    };
  }, [files]);

  const rooms = directory.rooms;

  const buildingNames = useMemo(
    () => directory.buildings.map((b) => b.name),
    [directory.buildings],
  );

  const selectedRoom = useMemo(
    () => rooms.find((r) => r.id === selectedRoomId) ?? null,
    [rooms, selectedRoomId],
  );

  const availableCategories = useMemo(
    () => getCategoriesForRoomType(selectedRoom?.type),
    [selectedRoom],
  );

  useEffect(() => {
    if (selectedRoom && !availableCategories.includes(category)) {
      setCategory(availableCategories[0]);
    }
  }, [selectedRoom, availableCategories, category]);

  const filteredRooms = useMemo(() => {
    const q = roomSearch.trim().toLowerCase();
    return rooms.filter((r) => {
      if (!q && buildingFilter !== 'ALL' && r.building !== buildingFilter) return false;
      if (!q && floorFilter !== 'ALL' && r.floor !== floorFilter) return false;
      if (q) {
        return (
          r.id.toLowerCase().includes(q) ||
          r.name.toLowerCase().includes(q) ||
          r.wing.toLowerCase().includes(q) ||
          r.building.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [rooms, buildingFilter, floorFilter, roomSearch]);

  const handleFilesSelected = (incoming: FileList | null) => {
    if (!incoming) return;
    const next = [...files];
    for (const file of Array.from(incoming)) {
      if (next.length >= MAX_PHOTOS) {
        pushToast({ title: `Maximum ${MAX_PHOTOS} photos allowed`, variant: 'error' });
        break;
      }
      const err = validateImageFile(file);
      if (err) {
        pushToast({ title: err, variant: 'error' });
        continue;
      }
      next.push(file);
    }
    setFiles(next);
  };

  const goNext = () => {
    setFieldError(null);
    if (step === 1 && !selectedRoom) {
      play('error');
      setFieldError('Please select a valid active room or location before continuing.');
      return;
    }
    if (step === 3) {
      const check = createIssueSchema.safeParse({
        room_id: selectedRoomId,
        category,
        urgency,
        title,
        description,
        idempotency_key: idempotencyKey,
      });
      if (!check.success) {
        play('error');
        setFieldError(check.error.issues[0]?.message ?? 'Check your issue summary and details.');
        return;
      }
    }
    play('stepNext');
    setStep((s) => Math.min(4, s + 1));
    scrollTo(0, { duration: 0.45 });
  };

  const goBack = () => {
    setFieldError(null);
    play('stepBack');
    setStep((s) => Math.max(1, s - 1));
    scrollTo(0, { duration: 0.45 });
  };

  const handleSubmit = async () => {
    if (submitting) return;
    setFieldError(null);

    if (!selectedRoom) {
      play('error');
      setFieldError('A valid active campus location is required to submit a report.');
      return;
    }

    const check = createIssueSchema.safeParse({
      room_id: selectedRoomId,
      category,
      urgency,
      title,
      description,
      idempotency_key: idempotencyKey,
    });
    if (!check.success) {
      play('error');
      setFieldError(check.error.issues[0]?.message ?? 'Please check all required fields.');
      return;
    }

    setSubmitting(true);
    try {
      const created = await createIssue(
        {
          room_id: selectedRoomId,
          category,
          urgency,
          title,
          description,
          idempotency_key: idempotencyKey,
        },
        files,
      );
      setCreatedTicket(created);
      play('success');
      pushToast({
        title: `Ticket ${created.ticket_id} submitted`,
        description: 'Your report has been registered and added to live tracking.',
        variant: 'success',
      });
    } catch (err) {
      play('error');
      const msg = err instanceof Error ? err.message : 'Unable to submit issue right now';
      if (msg.toLowerCase().includes('session has expired') || msg.toLowerCase().includes('sign in')) {
        void refreshProfile();
      }
      setFieldError(msg);
      pushToast({
        title: 'Report submission failed',
        description: msg,
        variant: 'error',
        retryLabel: 'Retry submit',
        onRetry: () => void handleSubmit(),
      });
    } finally {
      setSubmitting(false);
    }
  };

  const fieldInput =
    'w-full bg-[#0A0A0A] border border-[#FBF3EC]/18 px-3.5 py-2.5 text-sm text-[#FBF3EC] placeholder:text-[#7E7A74] focus:outline-none focus:border-[#FBF3EC] transition-colors';

  if (createdTicket) {
    return (
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
        className="max-w-2xl mx-auto px-6 py-20"
      >
        <div className="bg-[#0A0A0A] border border-[#FBF3EC]/25 p-8 sm:p-10 text-center space-y-6">
          <div className="flex items-center justify-center">
            <CheckCircle2 className="w-9 h-9 text-[#FBF3EC]" strokeWidth={1.5} />
          </div>
          <div className="space-y-2">
            <p className="font-mono-tabular text-[11px] uppercase tracking-[0.14em] text-[#9A9690]">
              — Ticket Registered
            </p>
            <h1 className="font-editorial text-4xl sm:text-5xl text-[#FBF3EC]">
              {createdTicket.ticket_id}
            </h1>
            <p className="font-grotesque text-sm text-[#C7C2BC] max-w-md mx-auto">
              {createdTicket.title} · {selectedRoom?.name ?? createdTicket.room_id}
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <StatusBadge status={createdTicket.status} />
            <UrgencyBadge urgency={createdTicket.urgency} />
          </div>
          <div className="pt-4 border-t border-[#FBF3EC]/12 flex flex-wrap items-center justify-center gap-3">
            <Link
              to={`/track?ticket=${encodeURIComponent(createdTicket.ticket_id)}`}
              className="px-6 py-3 rounded-full bg-[#FBF3EC] text-[#0A0A0A] hover:bg-white font-grotesque text-xs font-semibold transition-colors"
            >
              Track this issue
            </Link>
            <Link
              to="/track"
              className="px-5 py-3 border border-[#FBF3EC]/25 hover:border-[#FBF3EC] text-[#FBF3EC] font-grotesque text-xs font-medium transition-colors"
            >
              View my reports
            </Link>
            <button
              type="button"
              onClick={() => {
                setCreatedTicket(null);
                setStep(1);
                setTitle('');
                setDescription('');
                setFiles([]);
                setIdempotencyKey(createIdempotencyKey());
              }}
              className="px-5 py-3 border border-[#FBF3EC]/15 hover:border-[#FBF3EC]/45 text-[#9A9690] hover:text-[#FBF3EC] font-grotesque text-xs font-medium transition-colors"
            >
              Report another issue
            </button>
          </div>
        </div>
      </motion.div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-10 py-12 space-y-8 text-[#FBF3EC]">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#FBF3EC]/14 pb-6">
        <div className="space-y-2">
          <p className="font-mono-tabular text-[11px] uppercase tracking-[0.14em] text-[#9A9690]">
            — Issue Intake · MITS Gwalior
          </p>
          <h1 className="font-editorial text-3xl sm:text-5xl font-normal tracking-[-0.025em] text-[#FBF3EC]">
            Report a campus issue.
          </h1>
          <p className="font-grotesque text-sm text-[#9A9690] max-w-xl">
            Pinpoint the exact location, classify the fault, and receive a live tracking ticket.
          </p>
        </div>

        {selectedRoom && (
          <div className="border border-[#FBF3EC]/25 bg-[#0A0A0A] px-4 py-2.5 flex items-center gap-2.5 text-xs shrink-0">
            <MapPin className="w-3.5 h-3.5 text-[#FBF3EC] shrink-0" />
            <span className="font-grotesque font-medium text-[#FBF3EC]">{selectedRoom.name}</span>
            <span className="text-[#9A9690]">·</span>
            <span className="font-mono-tabular text-[#9A9690]">{selectedRoom.id}</span>
          </div>
        )}
      </div>

      {/* Invalid / Inactive Location Warning Banner */}
      {locationWarning && (
        <div
          role="alert"
          className="border border-[#FBF3EC]/45 bg-[#121212] px-4 py-3.5 text-sm text-[#FBF3EC] flex items-start gap-3"
        >
          <AlertTriangle className="w-4 h-4 text-[#FBF3EC] shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p className="font-grotesque text-sm">{locationWarning}</p>
            <Link
              to="/campus-3d"
              className="font-mono-tabular text-[11px] uppercase tracking-[0.08em] text-[#9A9690] hover:text-[#FBF3EC] underline underline-offset-4"
            >
              Browse active locations in 3D Campus Space
            </Link>
          </div>
        </div>
      )}

      {/* Minimal Stepper */}
      <div className="space-y-2.5">
        <div className="h-px w-full bg-[#FBF3EC]/14 overflow-hidden">
          <div
            className="h-full bg-[#FBF3EC] transition-all duration-300"
            style={{ width: `${(step / STEP_TITLES.length) * 100}%` }}
          />
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {STEP_TITLES.map((label, idx) => {
            const num = idx + 1;
            const active = step === num;
            const completed = step > num;
            return (
              <button
                key={label}
                type="button"
                onClick={() => {
                  if (num < step) {
                    play('stepBack');
                    setStep(num);
                  }
                }}
                className={`px-3.5 py-2.5 text-left font-mono-tabular text-[11px] tracking-[0.06em] border transition-colors ${
                  active
                    ? 'bg-[#FBF3EC] text-[#0A0A0A] border-[#FBF3EC]'
                    : completed
                      ? 'bg-[#0A0A0A] border-[#FBF3EC]/30 text-[#FBF3EC] cursor-pointer'
                      : 'bg-transparent border-[#FBF3EC]/12 text-[#7E7A74] cursor-default'
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>
      </div>

      {fieldError && (
        <div
          role="alert"
          className="border border-[#FBF3EC]/45 bg-[#121212] px-4 py-3 text-sm text-[#FBF3EC] flex items-center gap-2.5"
        >
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span className="font-grotesque">{fieldError}</span>
        </div>
      )}

      <AnimatePresence mode="wait">
        {/* Step 1: Location */}
        {step === 1 && (
          <motion.div
            key="step-1"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className="space-y-6"
          >
            {loadingLocations ? (
              <div className="border border-[#FBF3EC]/14 bg-[#0A0A0A] p-12 text-center font-mono-tabular text-xs text-[#9A9690]">
                Loading campus directory...
              </div>
            ) : locationLocked && selectedRoom ? (
              <div className="border border-[#FBF3EC]/25 bg-[#0A0A0A] p-6 sm:p-8 space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#FBF3EC]/12 pb-4">
                  <div className="space-y-1">
                    <p className="inline-flex items-center gap-1.5 font-mono-tabular text-[11px] uppercase tracking-[0.12em] text-[#9A9690]">
                      <Lock className="w-3 h-3" />
                      Selected from Campus Space
                    </p>
                    <h2 className="font-editorial text-2xl sm:text-3xl text-[#FBF3EC]">
                      {selectedRoom.name}
                    </h2>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setLocationLocked(false)}
                      className="px-3.5 py-2 border border-[#FBF3EC]/25 hover:border-[#FBF3EC] font-mono-tabular text-[10px] uppercase tracking-[0.08em] text-[#FBF3EC] inline-flex items-center gap-1.5 transition-colors"
                    >
                      <Unlock className="w-3 h-3" />
                      Change location
                    </button>
                    <Link
                      to="/campus-3d"
                      className="px-3.5 py-2 border border-[#FBF3EC]/15 hover:border-[#FBF3EC]/45 font-mono-tabular text-[10px] uppercase tracking-[0.08em] text-[#9A9690] hover:text-[#FBF3EC] transition-colors"
                    >
                      Open 3D Space
                    </Link>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
                  <div className="space-y-1 border-l border-[#FBF3EC]/18 pl-3">
                    <p className="font-mono-tabular text-[10px] uppercase text-[#9A9690]">Building</p>
                    <p className="font-grotesque text-sm text-[#FBF3EC]">{selectedRoom.building}</p>
                  </div>
                  <div className="space-y-1 border-l border-[#FBF3EC]/18 pl-3">
                    <p className="font-mono-tabular text-[10px] uppercase text-[#9A9690]">Floor</p>
                    <p className="font-grotesque text-sm text-[#FBF3EC]">{selectedRoom.floor}</p>
                  </div>
                  <div className="space-y-1 border-l border-[#FBF3EC]/18 pl-3">
                    <p className="font-mono-tabular text-[10px] uppercase text-[#9A9690]">Wing / Zone</p>
                    <p className="font-grotesque text-sm text-[#FBF3EC]">{selectedRoom.wing}</p>
                  </div>
                  <div className="space-y-1 border-l border-[#FBF3EC]/18 pl-3">
                    <p className="font-mono-tabular text-[10px] uppercase text-[#9A9690]">Location ID</p>
                    <p className="font-mono-tabular text-sm text-[#FBF3EC]">{selectedRoom.id}</p>
                  </div>
                </div>
              </div>
            ) : (
              <>
                <div className="bg-[#0A0A0A] border border-[#FBF3EC]/14 p-5 space-y-5">
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <div>
                      <label htmlFor="building-select" className="block font-mono-tabular text-[10px] uppercase tracking-[0.1em] text-[#9A9690] mb-1.5">
                        Building
                      </label>
                      <select
                        id="building-select"
                        value={buildingFilter}
                        onChange={(e) => {
                          setBuildingFilter(e.target.value);
                          setFloorFilter('ALL');
                        }}
                        className={fieldInput}
                      >
                        <option value="ALL">All Buildings</option>
                        {buildingNames.map((b) => (
                          <option key={b} value={b}>{b}</option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label htmlFor="floor-select" className="block font-mono-tabular text-[10px] uppercase tracking-[0.1em] text-[#9A9690] mb-1.5">
                        Floor
                      </label>
                      <select
                        id="floor-select"
                        value={floorFilter}
                        onChange={(e) => setFloorFilter(e.target.value)}
                        className={fieldInput}
                      >
                        <option value="ALL">All Floors</option>
                        <option value="GF">Ground Floor (GF)</option>
                        <option value="FF">First Floor (FF)</option>
                        <option value="OUTDOOR">Outdoor</option>
                      </select>
                    </div>

                    <div>
                      <label htmlFor="room-search" className="block font-mono-tabular text-[10px] uppercase tracking-[0.1em] text-[#9A9690] mb-1.5">
                        Search room code or name
                      </label>
                      <div className="relative">
                        <Search className="w-4 h-4 text-[#9A9690] absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          id="room-search"
                          type="search"
                          value={roomSearch}
                          onChange={(e) => setRoomSearch(e.target.value)}
                          placeholder="e.g. FF-CR-105, Colloquium"
                          className={`${fieldInput} pl-9`}
                        />
                      </div>
                    </div>
                  </div>

                  <div data-lenis-prevent className="max-h-56 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 pr-1">
                    {filteredRooms.map((r) => {
                      const isSelected = r.id === selectedRoomId;
                      return (
                        <button
                          key={r.id}
                          type="button"
                          onClick={() => {
                            play('roomSelect');
                            setSelectedRoomId(r.id);
                            setLocationWarning(null);
                          }}
                          className={`p-3 border text-left transition-colors ${
                            isSelected
                              ? 'bg-[#FBF3EC] text-[#0A0A0A] border-[#FBF3EC]'
                              : 'bg-[#000000] border-[#FBF3EC]/12 hover:border-[#FBF3EC]/45 text-[#FBF3EC]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className={`font-mono-tabular text-xs font-semibold ${isSelected ? 'text-[#0A0A0A]' : 'text-[#FBF3EC]'}`}>
                              {r.id}
                            </span>
                            <span className={`font-mono-tabular text-[10px] ${isSelected ? 'text-[#57534E]' : 'text-[#9A9690]'}`}>
                              {r.floor}
                            </span>
                          </div>
                          <p className="font-grotesque text-xs font-medium mt-1 truncate">{r.name}</p>
                          <p className={`font-grotesque text-[11px] truncate ${isSelected ? 'text-[#57534E]' : 'text-[#9A9690]'}`}>
                            {r.building} · {r.wing}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="bg-[#0A0A0A] border border-[#FBF3EC]/14 p-4 sm:p-5">
                  <FloorPlanSVG
                    rooms={rooms}
                    selectedRoomId={selectedRoomId}
                    roomCounts={roomCounts}
                    onSelectRoom={(room) => {
                      setSelectedRoomId(room.id);
                      setLocationWarning(null);
                    }}
                  />
                </div>
              </>
            )}
          </motion.div>
        )}

        {/* Step 2: Category */}
        {step === 2 && (
          <motion.div
            key="step-2"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className="bg-[#0A0A0A] border border-[#FBF3EC]/14 p-6 sm:p-8 space-y-5"
          >
            <div>
              <h2 className="font-editorial text-2xl sm:text-3xl text-[#FBF3EC]">
                What needs attention in {selectedRoom?.name ?? selectedRoomId}?
              </h2>
              <p className="font-grotesque text-xs text-[#9A9690] mt-1">
                Categories tailored for this space ({selectedRoom?.type.replace('_', ' ')}).
              </p>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
              {availableCategories.map((cat) => {
                const active = category === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    data-sound="toggle"
                    onClick={() => setCategory(cat)}
                    className={`p-4 border text-left transition-colors ${
                      active
                        ? 'bg-[#FBF3EC] text-[#0A0A0A] border-[#FBF3EC]'
                        : 'bg-[#000000] border-[#FBF3EC]/14 hover:border-[#FBF3EC]/50 text-[#FBF3EC]'
                    }`}
                  >
                    <p className="font-grotesque text-sm font-medium">{cat}</p>
                  </button>
                );
              })}
            </div>
          </motion.div>
        )}

        {/* Step 3: Details & Photos */}
        {step === 3 && (
          <motion.div
            key="step-3"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className="bg-[#0A0A0A] border border-[#FBF3EC]/14 p-6 sm:p-8 space-y-6"
          >
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-4">
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label htmlFor="issue-title" className="font-mono-tabular text-[10px] uppercase tracking-[0.1em] text-[#9A9690]">
                      Short summary
                    </label>
                    <span className="font-mono-tabular text-[10px] text-[#9A9690]">
                      {title.trim().length}/120 (min 5)
                    </span>
                  </div>
                  <input
                    id="issue-title"
                    type="text"
                    value={title}
                    onChange={(e) => {
                      setTitle(e.target.value);
                      if (fieldError) setFieldError(null);
                    }}
                    maxLength={120}
                    placeholder={`e.g. ${category} issue in ${selectedRoom?.id ?? 'room'}`}
                    className={fieldInput}
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label htmlFor="issue-desc" className="font-mono-tabular text-[10px] uppercase tracking-[0.1em] text-[#9A9690]">
                      Detailed description
                    </label>
                    <span className="font-mono-tabular text-[10px] text-[#9A9690]">
                      {description.trim().length}/1500 (min 10)
                    </span>
                  </div>
                  <textarea
                    id="issue-desc"
                    rows={4}
                    value={description}
                    onChange={(e) => {
                      setDescription(e.target.value);
                      if (fieldError) setFieldError(null);
                    }}
                    maxLength={1500}
                    placeholder="Describe exact row, equipment unit, or safety hazard..."
                    className={fieldInput}
                  />
                </div>

                <div>
                  <span className="block font-mono-tabular text-[10px] uppercase tracking-[0.1em] text-[#9A9690] mb-2">
                    Urgency level
                  </span>
                  <div className="grid grid-cols-3 gap-2">
                    {(['low', 'medium', 'urgent'] as const).map((level) => {
                      const active = urgency === level;
                      return (
                        <button
                          key={level}
                          type="button"
                          data-sound="toggle"
                          onClick={() => setUrgency(level)}
                          className={`py-2.5 px-3 border font-mono-tabular text-xs uppercase tracking-[0.06em] transition-colors ${
                            active
                              ? 'bg-[#FBF3EC] text-[#0A0A0A] border-[#FBF3EC]'
                              : 'bg-[#000000] border-[#FBF3EC]/15 text-[#9A9690] hover:text-[#FBF3EC]'
                          }`}
                        >
                          {level}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="space-y-3">
                <span className="block font-mono-tabular text-[10px] uppercase tracking-[0.1em] text-[#9A9690]">
                  Attach photos (optional · max 3 · 5 MB each)
                </span>
                <label
                  data-cursor="drag"
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    handleFilesSelected(e.dataTransfer.files);
                  }}
                  className="flex flex-col items-center justify-center gap-2.5 border border-dashed border-[#FBF3EC]/25 hover:border-[#FBF3EC]/65 bg-[#000000] p-6 text-center cursor-pointer transition-colors min-h-[172px]"
                >
                  <UploadCloud className="w-7 h-7 text-[#FBF3EC]" strokeWidth={1.4} />
                  <div className="space-y-1">
                    <p className="font-grotesque text-sm text-[#FBF3EC]">
                      Drag &amp; drop photos or click to browse
                    </p>
                    <p className="font-mono-tabular text-[10px] text-[#9A9690]">
                      JPEG, PNG, or WebP · Auto-compressed
                    </p>
                  </div>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    multiple
                    onChange={(e) => handleFilesSelected(e.target.files)}
                    className="sr-only"
                  />
                </label>

                {previews.length > 0 && (
                  <div className="grid grid-cols-3 gap-2.5">
                    {previews.map((src, idx) => (
                      <div key={src} className="relative overflow-hidden border border-[#FBF3EC]/18 aspect-square bg-[#000000]">
                        <img src={src} alt={`Attachment ${idx + 1}`} className="w-full h-full object-cover" />
                        <button
                          type="button"
                          aria-label="Remove photo"
                          onClick={() => setFiles((prev) => prev.filter((_, i) => i !== idx))}
                          className="absolute top-1.5 right-1.5 w-7 h-7 bg-black/80 border border-[#FBF3EC]/30 text-[#FBF3EC] hover:bg-[#FBF3EC] hover:text-[#0A0A0A] flex items-center justify-center transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {previews.length === 0 && (
                  <p className="text-[11px] font-grotesque text-[#9A9690] inline-flex items-center gap-1.5">
                    <ImagePlus className="w-3.5 h-3.5" />
                    Photos help maintenance staff bring the right parts on the first visit.
                  </p>
                )}
              </div>
            </div>
          </motion.div>
        )}

        {/* Step 4: Review & Submit */}
        {step === 4 && (
          <motion.div
            key="step-4"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className="bg-[#0A0A0A] border border-[#FBF3EC]/14 p-6 sm:p-8 space-y-5"
          >
            <h2 className="font-editorial text-2xl sm:text-3xl text-[#FBF3EC]">Review your report</h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="p-4 border border-[#FBF3EC]/14 bg-[#000000] space-y-1">
                <p className="font-mono-tabular text-[10px] uppercase text-[#9A9690]">Location</p>
                <p className="font-grotesque text-sm font-medium text-[#FBF3EC]">{selectedRoom?.name}</p>
                <p className="font-mono-tabular text-xs text-[#9A9690]">
                  {selectedRoom?.id} · {selectedRoom?.building} · {selectedRoom?.floor}
                </p>
              </div>
              <div className="p-4 border border-[#FBF3EC]/14 bg-[#000000] space-y-2">
                <p className="font-mono-tabular text-[10px] uppercase text-[#9A9690]">Category &amp; Urgency</p>
                <div className="flex items-center gap-3">
                  <span className="font-grotesque text-sm font-medium text-[#FBF3EC]">{category}</span>
                  <UrgencyBadge urgency={urgency} />
                </div>
              </div>
            </div>

            <div className="p-4 border border-[#FBF3EC]/14 bg-[#000000] space-y-1.5">
              <p className="font-mono-tabular text-[10px] uppercase text-[#9A9690]">Issue Details</p>
              <p className="font-grotesque text-sm font-medium text-[#FBF3EC]">{title}</p>
              <p className="font-grotesque text-sm text-[#C7C2BC] whitespace-pre-wrap">{description}</p>
            </div>

            {previews.length > 0 && (
              <div className="flex items-center gap-3">
                {previews.map((src, idx) => (
                  <img
                    key={src}
                    src={src}
                    alt={`Review attachment ${idx + 1}`}
                    className="w-20 h-20 object-cover border border-[#FBF3EC]/20"
                  />
                ))}
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Navigation */}
      <div className="flex items-center justify-between pt-4 border-t border-[#FBF3EC]/12">
        <button
          type="button"
          onClick={goBack}
          disabled={step === 1 || submitting}
          className="px-4 py-2.5 border border-[#FBF3EC]/20 hover:border-[#FBF3EC] text-[#FBF3EC] font-grotesque text-xs font-medium disabled:opacity-35 inline-flex items-center gap-2 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back</span>
        </button>

        {step < 4 ? (
          <button
            type="button"
            onClick={goNext}
            className="px-6 py-2.5 rounded-full bg-[#FBF3EC] text-[#0A0A0A] hover:bg-white font-grotesque text-xs font-semibold inline-flex items-center gap-2 transition-colors"
          >
            <span>Continue</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        ) : (
          <button
            type="button"
            disabled={submitting}
            onClick={() => void handleSubmit()}
            className="px-6 py-2.5 rounded-full bg-[#FBF3EC] text-[#0A0A0A] hover:bg-white font-grotesque text-xs font-semibold disabled:opacity-55 inline-flex items-center gap-2 transition-colors"
          >
            {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>{submitting ? 'Submitting ticket...' : 'Submit Issue'}</span>
          </button>
        )}
      </div>
    </div>
  );
}
