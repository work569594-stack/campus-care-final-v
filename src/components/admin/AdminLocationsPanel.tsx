import { useCallback, useEffect, useMemo, useState } from 'react';
import { Building2, Layers, MapPin, Plus, Power, Search, Edit3, X } from 'lucide-react';
import { useToast } from '@/src/context/ToastContext';
import {
  createAdminBuilding,
  createAdminFloor,
  createAdminRoom,
  getAdminLocationDirectory,
  updateAdminBuilding,
  updateAdminFloor,
  updateAdminRoom,
} from '@/src/lib/data';
import type {
  BuildingCategory,
  CampusBuilding,
  CampusFloor,
  FloorCode,
  LocationDirectory,
  Room,
  RoomType,
} from '@/src/types/campus';

const BUILDING_CATEGORIES: BuildingCategory[] = [
  'Academic Blocks',
  'Hostels',
  'Food Courts',
  'Sports Facilities',
  'Administrative Buildings',
];

const FLOOR_CODES: FloorCode[] = ['GF', 'FF', 'OUTDOOR'];

const ROOM_TYPES: RoomType[] = [
  'classroom',
  'smart_class',
  'lab',
  'seminar_hall',
  'staff_room',
  'hod_office',
  'admin',
  'toilet',
  'common',
  'amenity',
  'store',
];

type SubTab = 'buildings' | 'floors' | 'rooms';

function parseCommaList(raw: string): string[] {
  return raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 20);
}

export function AdminLocationsPanel() {
  const { pushToast } = useToast();
  const [directory, setDirectory] = useState<LocationDirectory>({
    buildings: [],
    floors: [],
    rooms: [],
  });
  const [loading, setLoading] = useState(true);
  const [subTab, setSubTab] = useState<SubTab>('buildings');
  const [search, setSearch] = useState('');
  const [buildingFilter, setBuildingFilter] = useState<string>('ALL');
  const [saving, setSaving] = useState(false);

  // Modal state for Building / Floor / Room add & edit
  const [buildingModal, setBuildingModal] = useState<{ mode: 'create' | 'edit'; item?: CampusBuilding } | null>(null);
  const [floorModal, setFloorModal] = useState<{ mode: 'create' | 'edit'; item?: CampusFloor } | null>(null);
  const [roomModal, setRoomModal] = useState<{ mode: 'create' | 'edit'; item?: Room } | null>(null);

  // Building form fields
  const [bId, setBId] = useState('');
  const [bName, setBName] = useState('');
  const [bCode, setBCode] = useState('');
  const [bCategory, setBCategory] = useState<BuildingCategory>('Academic Blocks');
  const [bModelKey, setBModelKey] = useState('');
  const [bDesc, setBDesc] = useState('');
  const [bFacilities, setBFacilities] = useState('');
  const [bSortOrder, setBSortOrder] = useState(50);

  // Floor form fields
  const [fId, setFId] = useState('');
  const [fBuildingId, setFBuildingId] = useState('');
  const [fCode, setFCode] = useState<FloorCode>('GF');
  const [fLabel, setFLabel] = useState('');
  const [fOrder, setFOrder] = useState(0);

  // Room form fields
  const [rId, setRId] = useState('');
  const [rName, setRName] = useState('');
  const [rType, setRType] = useState<RoomType>('classroom');
  const [rBuildingId, setRBuildingId] = useState('');
  const [rFloorId, setRFloorId] = useState('');
  const [rWing, setRWing] = useState('Main Wing');
  const [rDesc, setRDesc] = useState('');
  const [rFacilities, setRFacilities] = useState('');

  const loadDirectory = useCallback(async () => {
    try {
      const data = await getAdminLocationDirectory();
      setDirectory(data);
    } catch (err) {
      pushToast({
        title: 'Unable to load campus locations',
        description: err instanceof Error ? err.message : undefined,
        variant: 'error',
      });
    } finally {
      setLoading(false);
    }
  }, [pushToast]);

  useEffect(() => {
    void loadDirectory();
  }, [loadDirectory]);

  const filteredBuildings = useMemo(() => {
    const q = search.trim().toLowerCase();
    return directory.buildings.filter((b) =>
      q
        ? b.name.toLowerCase().includes(q) ||
          b.id.toLowerCase().includes(q) ||
          b.code.toLowerCase().includes(q) ||
          b.category.toLowerCase().includes(q)
        : true,
    );
  }, [directory.buildings, search]);

  const filteredFloors = useMemo(() => {
    const q = search.trim().toLowerCase();
    return directory.floors.filter((f) => {
      if (buildingFilter !== 'ALL' && f.building_id !== buildingFilter) return false;
      if (!q) return true;
      return (
        f.label.toLowerCase().includes(q) ||
        f.id.toLowerCase().includes(q) ||
        f.code.toLowerCase().includes(q) ||
        (f.building_name ?? '').toLowerCase().includes(q)
      );
    });
  }, [directory.floors, buildingFilter, search]);

  const filteredRooms = useMemo(() => {
    const q = search.trim().toLowerCase();
    return directory.rooms.filter((r) => {
      if (buildingFilter !== 'ALL' && r.building_id !== buildingFilter) return false;
      if (!q) return true;
      return (
        r.id.toLowerCase().includes(q) ||
        r.name.toLowerCase().includes(q) ||
        r.wing.toLowerCase().includes(q) ||
        r.building.toLowerCase().includes(q)
      );
    });
  }, [directory.rooms, buildingFilter, search]);

  const availableFloorsForRoom = useMemo(
    () => directory.floors.filter((f) => f.building_id === rBuildingId),
    [directory.floors, rBuildingId],
  );

  // Open helpers
  const openCreateBuilding = () => {
    setBId('');
    setBName('');
    setBCode('');
    setBCategory('Academic Blocks');
    setBModelKey('main-building');
    setBDesc('');
    setBFacilities('');
    setBSortOrder(directory.buildings.length * 10 + 10);
    setBuildingModal({ mode: 'create' });
  };

  const openEditBuilding = (b: CampusBuilding) => {
    setBId(b.id);
    setBName(b.name);
    setBCode(b.code);
    setBCategory(b.category);
    setBModelKey(b.model_key ?? '');
    setBDesc(b.description ?? '');
    setBFacilities((b.facilities ?? []).join(', '));
    setBSortOrder(b.sort_order);
    setBuildingModal({ mode: 'edit', item: b });
  };

  const openCreateFloor = () => {
    const defaultBldg = directory.buildings[0]?.id ?? '';
    setFId('');
    setFBuildingId(defaultBldg);
    setFCode('GF');
    setFLabel('Ground Floor');
    setFOrder(0);
    setFloorModal({ mode: 'create' });
  };

  const openEditFloor = (f: CampusFloor) => {
    setFId(f.id);
    setFBuildingId(f.building_id);
    setFCode(f.code);
    setFLabel(f.label);
    setFOrder(f.level_order);
    setFloorModal({ mode: 'edit', item: f });
  };

  const openCreateRoom = () => {
    const defaultBldg = buildingFilter !== 'ALL' ? buildingFilter : directory.buildings[0]?.id ?? '';
    const defaultFlr = directory.floors.find((f) => f.building_id === defaultBldg)?.id ?? '';
    setRId('');
    setRName('');
    setRType('classroom');
    setRBuildingId(defaultBldg);
    setRFloorId(defaultFlr);
    setRWing('Main Wing');
    setRDesc('');
    setRFacilities('');
    setRoomModal({ mode: 'create' });
  };

  const openEditRoom = (r: Room) => {
    setRId(r.id);
    setRName(r.name);
    setRType(r.type);
    setRBuildingId(r.building_id ?? '');
    setRFloorId(r.floor_id ?? '');
    setRWing(r.wing);
    setRDesc(r.description ?? '');
    setRFacilities((r.facilities ?? []).join(', '));
    setRoomModal({ mode: 'edit', item: r });
  };

  // Submit handlers
  const submitBuilding = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!buildingModal) return;
    setSaving(true);
    try {
      if (buildingModal.mode === 'create') {
        await createAdminBuilding({
          id: bId.trim(),
          name: bName.trim(),
          code: bCode.trim(),
          category: bCategory,
          model_key: bModelKey.trim() || null,
          description: bDesc.trim() || null,
          facilities: parseCommaList(bFacilities),
          sort_order: Number(bSortOrder) || 0,
        });
        pushToast({ title: 'Building created', variant: 'success' });
      } else if (buildingModal.item) {
        await updateAdminBuilding(buildingModal.item.id, {
          name: bName.trim(),
          code: bCode.trim(),
          category: bCategory,
          model_key: bModelKey.trim() || null,
          description: bDesc.trim() || null,
          facilities: parseCommaList(bFacilities),
          sort_order: Number(bSortOrder) || 0,
        });
        pushToast({ title: 'Building updated', variant: 'success' });
      }
      setBuildingModal(null);
      await loadDirectory();
    } catch (err) {
      pushToast({
        title: 'Save failed',
        description: err instanceof Error ? err.message : undefined,
        variant: 'error',
      });
    } finally {
      setSaving(false);
    }
  };

  const submitFloor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!floorModal) return;
    setSaving(true);
    try {
      if (floorModal.mode === 'create') {
        await createAdminFloor({
          id: fId.trim(),
          building_id: fBuildingId,
          code: fCode,
          label: fLabel.trim(),
          level_order: Number(fOrder) || 0,
        });
        pushToast({ title: 'Floor added', variant: 'success' });
      } else if (floorModal.item) {
        await updateAdminFloor(floorModal.item.id, {
          code: fCode,
          label: fLabel.trim(),
          level_order: Number(fOrder) || 0,
        });
        pushToast({ title: 'Floor updated', variant: 'success' });
      }
      setFloorModal(null);
      await loadDirectory();
    } catch (err) {
      pushToast({
        title: 'Save failed',
        description: err instanceof Error ? err.message : undefined,
        variant: 'error',
      });
    } finally {
      setSaving(false);
    }
  };

  const submitRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!roomModal) return;
    setSaving(true);
    try {
      if (roomModal.mode === 'create') {
        await createAdminRoom({
          id: rId.trim(),
          name: rName.trim(),
          type: rType,
          building_id: rBuildingId,
          floor_id: rFloorId,
          wing: rWing.trim(),
          description: rDesc.trim() || null,
          facilities: parseCommaList(rFacilities),
        });
        pushToast({ title: 'Location added', variant: 'success' });
      } else if (roomModal.item) {
        await updateAdminRoom(roomModal.item.id, {
          name: rName.trim(),
          type: rType,
          building_id: rBuildingId || undefined,
          floor_id: rFloorId || undefined,
          wing: rWing.trim(),
          description: rDesc.trim() || null,
          facilities: parseCommaList(rFacilities),
        });
        pushToast({ title: 'Location updated', variant: 'success' });
      }
      setRoomModal(null);
      await loadDirectory();
    } catch (err) {
      pushToast({
        title: 'Save failed',
        description: err instanceof Error ? err.message : undefined,
        variant: 'error',
      });
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (kind: SubTab, id: string, nextActive: boolean) => {
    try {
      if (kind === 'buildings') await updateAdminBuilding(id, { is_active: nextActive });
      if (kind === 'floors') await updateAdminFloor(id, { is_active: nextActive });
      if (kind === 'rooms') await updateAdminRoom(id, { is_active: nextActive });
      pushToast({
        title: nextActive ? 'Location activated' : 'Location deactivated (history preserved)',
        variant: 'success',
      });
      await loadDirectory();
    } catch (err) {
      pushToast({
        title: 'Unable to update status',
        description: err instanceof Error ? err.message : undefined,
        variant: 'error',
      });
    }
  };

  const inputClass =
    'w-full bg-[#0A0A0A] border border-[#FBF3EC]/18 px-3 py-2 text-sm text-[#FBF3EC] placeholder:text-[#7E7A74] focus:outline-none focus:border-[#FBF3EC]';

  return (
    <div className="space-y-6">
      {/* Header & Summary */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[#FBF3EC]/14 pb-5">
        <div className="space-y-1">
          <p className="font-mono-tabular text-[11px] uppercase tracking-[0.14em] text-[#9A9690]">
            — Spatial Hierarchy
          </p>
          <h2 className="font-editorial text-2xl sm:text-3xl text-[#FBF3EC]">
            Campus Locations
          </h2>
          <p className="font-grotesque text-xs text-[#9A9690]">
            Manage Buildings → Floors → Rooms &amp; Labs. Deactivating preserves all historical complaints.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            if (subTab === 'buildings') openCreateBuilding();
            if (subTab === 'floors') openCreateFloor();
            if (subTab === 'rooms') openCreateRoom();
          }}
          className="px-4 py-2.5 bg-[#FBF3EC] text-[#0A0A0A] hover:bg-white font-grotesque text-xs font-semibold inline-flex items-center gap-2 transition-colors self-start md:self-auto"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>
            {subTab === 'buildings'
              ? 'Add Building'
              : subTab === 'floors'
                ? 'Add Floor'
                : 'Add Room / Lab'}
          </span>
        </button>
      </div>

      {/* Sub-navigation & Filters */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="inline-flex border border-[#FBF3EC]/16 bg-[#0A0A0A]">
          {[
            { id: 'buildings' as const, label: `Buildings (${directory.buildings.length})`, icon: Building2 },
            { id: 'floors' as const, label: `Floors (${directory.floors.length})`, icon: Layers },
            { id: 'rooms' as const, label: `Rooms & Labs (${directory.rooms.length})`, icon: MapPin },
          ].map((item) => {
            const Icon = item.icon;
            const active = subTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSubTab(item.id)}
                className={`px-3.5 py-2 text-xs font-grotesque font-medium inline-flex items-center gap-2 transition-colors border-r last:border-r-0 border-[#FBF3EC]/12 ${
                  active
                    ? 'bg-[#FBF3EC] text-[#0A0A0A]'
                    : 'text-[#9A9690] hover:text-[#FBF3EC]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span className="whitespace-nowrap">{item.label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-col sm:flex-row gap-2">
          {subTab !== 'buildings' && (
            <select
              value={buildingFilter}
              onChange={(e) => setBuildingFilter(e.target.value)}
              aria-label="Filter by building"
              className="bg-[#0A0A0A] border border-[#FBF3EC]/16 px-3 py-2 text-xs text-[#FBF3EC] focus:outline-none focus:border-[#FBF3EC]"
            >
              <option value="ALL">All Buildings</option>
              {directory.buildings.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          )}
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[#9A9690] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={`Search ${subTab}...`}
              className="bg-[#0A0A0A] border border-[#FBF3EC]/16 pl-8 pr-3 py-2 text-xs text-[#FBF3EC] placeholder:text-[#7E7A74] focus:outline-none focus:border-[#FBF3EC] w-full sm:w-56"
            />
          </div>
        </div>
      </div>

      {/* Data Tables */}
      {loading ? (
        <div className="border border-[#FBF3EC]/12 p-10 text-center font-mono-tabular text-xs text-[#9A9690]">
          Loading location directory...
        </div>
      ) : (
        <div className="border border-[#FBF3EC]/14 bg-[#0A0A0A] overflow-x-auto">
          {subTab === 'buildings' && (
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#FBF3EC]/14 font-mono-tabular text-[10px] uppercase tracking-[0.1em] text-[#9A9690]">
                  <th className="py-3 px-4">ID / Code</th>
                  <th className="py-3 px-4">Building</th>
                  <th className="py-3 px-4">Category</th>
                  <th className="py-3 px-4">Hierarchy</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#FBF3EC]/10">
                {filteredBuildings.map((b) => (
                  <tr key={b.id} className="hover:bg-[#FBF3EC]/[0.03] transition-colors">
                    <td className="py-3 px-4 font-mono-tabular text-[#9A9690]">
                      <div className="text-[#FBF3EC]">{b.code}</div>
                      <div className="text-[10px]">{b.id}</div>
                    </td>
                    <td className="py-3 px-4">
                      <p className="font-grotesque font-medium text-[#FBF3EC]">{b.name}</p>
                      {b.description && (
                        <p className="text-[11px] text-[#9A9690] line-clamp-1 max-w-xs">
                          {b.description}
                        </p>
                      )}
                    </td>
                    <td className="py-3 px-4 text-[#C7C2BC]">{b.category}</td>
                    <td className="py-3 px-4 font-mono-tabular text-[#C7C2BC]">
                      {b.floor_count ?? 0} floors · {b.room_count ?? 0} rooms
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`inline-block font-mono-tabular text-[10px] uppercase tracking-[0.08em] px-2 py-0.5 border ${
                          b.is_active
                            ? 'border-[#FBF3EC]/45 text-[#FBF3EC]'
                            : 'border-[#9A9690]/35 text-[#9A9690]'
                        }`}
                      >
                        {b.is_active ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap space-x-2">
                      <button
                        type="button"
                        onClick={() => openEditBuilding(b)}
                        className="px-2.5 py-1 border border-[#FBF3EC]/20 hover:border-[#FBF3EC] text-[#FBF3EC] inline-flex items-center gap-1"
                      >
                        <Edit3 className="w-3 h-3" /> Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => void toggleActive('buildings', b.id, !b.is_active)}
                        className="px-2.5 py-1 border border-[#FBF3EC]/15 hover:border-[#FBF3EC] text-[#9A9690] hover:text-[#FBF3EC] inline-flex items-center gap-1"
                      >
                        <Power className="w-3 h-3" /> {b.is_active ? 'Deactivate' : 'Activate'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {subTab === 'floors' && (
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#FBF3EC]/14 font-mono-tabular text-[10px] uppercase tracking-[0.1em] text-[#9A9690]">
                  <th className="py-3 px-4">ID</th>
                  <th className="py-3 px-4">Building</th>
                  <th className="py-3 px-4">Code / Label</th>
                  <th className="py-3 px-4">Rooms</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#FBF3EC]/10">
                {filteredFloors.map((f) => (
                  <tr key={f.id} className="hover:bg-[#FBF3EC]/[0.03] transition-colors">
                    <td className="py-3 px-4 font-mono-tabular text-[#9A9690]">{f.id}</td>
                    <td className="py-3 px-4 text-[#FBF3EC]">{f.building_name ?? f.building_id}</td>
                    <td className="py-3 px-4">
                      <span className="font-mono-tabular text-[#FBF3EC] mr-2">{f.code}</span>
                      <span className="text-[#C7C2BC]">{f.label}</span>
                    </td>
                    <td className="py-3 px-4 font-mono-tabular text-[#C7C2BC]">{f.room_count ?? 0}</td>
                    <td className="py-3 px-4">
                      <span
                        className={`inline-block font-mono-tabular text-[10px] uppercase tracking-[0.08em] px-2 py-0.5 border ${
                          f.is_active
                            ? 'border-[#FBF3EC]/45 text-[#FBF3EC]'
                            : 'border-[#9A9690]/35 text-[#9A9690]'
                        }`}
                      >
                        {f.is_active ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap space-x-2">
                      <button
                        type="button"
                        onClick={() => openEditFloor(f)}
                        className="px-2.5 py-1 border border-[#FBF3EC]/20 hover:border-[#FBF3EC] text-[#FBF3EC] inline-flex items-center gap-1"
                      >
                        <Edit3 className="w-3 h-3" /> Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => void toggleActive('floors', f.id, !f.is_active)}
                        className="px-2.5 py-1 border border-[#FBF3EC]/15 hover:border-[#FBF3EC] text-[#9A9690] hover:text-[#FBF3EC] inline-flex items-center gap-1"
                      >
                        <Power className="w-3 h-3" /> {f.is_active ? 'Deactivate' : 'Activate'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {subTab === 'rooms' && (
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#FBF3EC]/14 font-mono-tabular text-[10px] uppercase tracking-[0.1em] text-[#9A9690]">
                  <th className="py-3 px-4">Room ID</th>
                  <th className="py-3 px-4">Name</th>
                  <th className="py-3 px-4">Building · Floor</th>
                  <th className="py-3 px-4">Type</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#FBF3EC]/10">
                {filteredRooms.slice(0, 120).map((r) => (
                  <tr key={r.id} className="hover:bg-[#FBF3EC]/[0.03] transition-colors">
                    <td className="py-3 px-4 font-mono-tabular text-[#FBF3EC]">{r.id}</td>
                    <td className="py-3 px-4">
                      <p className="text-[#FBF3EC] font-medium">{r.name}</p>
                      <p className="text-[11px] text-[#9A9690]">{r.wing}</p>
                    </td>
                    <td className="py-3 px-4 text-[#C7C2BC]">
                      {r.building} · <span className="font-mono-tabular">{r.floor}</span>
                    </td>
                    <td className="py-3 px-4 font-mono-tabular text-[11px] text-[#9A9690]">
                      {r.type.replace('_', ' ')}
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`inline-block font-mono-tabular text-[10px] uppercase tracking-[0.08em] px-2 py-0.5 border ${
                          r.is_active !== false
                            ? 'border-[#FBF3EC]/45 text-[#FBF3EC]'
                            : 'border-[#9A9690]/35 text-[#9A9690]'
                        }`}
                      >
                        {r.is_active !== false ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap space-x-2">
                      <button
                        type="button"
                        onClick={() => openEditRoom(r)}
                        className="px-2.5 py-1 border border-[#FBF3EC]/20 hover:border-[#FBF3EC] text-[#FBF3EC] inline-flex items-center gap-1"
                      >
                        <Edit3 className="w-3 h-3" /> Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => void toggleActive('rooms', r.id, r.is_active === false)}
                        className="px-2.5 py-1 border border-[#FBF3EC]/15 hover:border-[#FBF3EC] text-[#9A9690] hover:text-[#FBF3EC] inline-flex items-center gap-1"
                      >
                        <Power className="w-3 h-3" /> {r.is_active !== false ? 'Deactivate' : 'Activate'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {subTab === 'rooms' && filteredRooms.length > 120 && (
            <p className="py-2.5 px-4 border-t border-[#FBF3EC]/10 font-mono-tabular text-[11px] text-[#9A9690]">
              Showing 120 of {filteredRooms.length} rooms. Use search or building filter to narrow results.
            </p>
          )}
        </div>
      )}

      {/* Building Modal */}
      {buildingModal && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <form onSubmit={submitBuilding} className="w-full max-w-lg bg-[#0A0A0A] border border-[#FBF3EC]/25 p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-[#FBF3EC]/12 pb-3">
              <h3 className="font-editorial text-xl text-[#FBF3EC]">
                {buildingModal.mode === 'create' ? 'Add Building' : 'Edit Building'}
              </h3>
              <button type="button" onClick={() => setBuildingModal(null)} aria-label="Close modal" className="text-[#9A9690] hover:text-[#FBF3EC]">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-mono-tabular text-[10px] uppercase text-[#9A9690] mb-1">Unique ID</label>
                <input required disabled={buildingModal.mode === 'edit'} value={bId} onChange={(e) => setBId(e.target.value)} placeholder="e.g. bldg-new-block" className={`${inputClass} disabled:opacity-50`} />
              </div>
              <div>
                <label className="block font-mono-tabular text-[10px] uppercase text-[#9A9690] mb-1">Short Code</label>
                <input required value={bCode} onChange={(e) => setBCode(e.target.value)} placeholder="e.g. NAB" className={inputClass} />
              </div>
            </div>
            <div>
              <label className="block font-mono-tabular text-[10px] uppercase text-[#9A9690] mb-1">Building Name</label>
              <input required value={bName} onChange={(e) => setBName(e.target.value)} placeholder="e.g. New Academic Block" className={inputClass} />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-mono-tabular text-[10px] uppercase text-[#9A9690] mb-1">Category</label>
                <select value={bCategory} onChange={(e) => setBCategory(e.target.value as BuildingCategory)} className={inputClass}>
                  {BUILDING_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
              <div>
                <label className="block font-mono-tabular text-[10px] uppercase text-[#9A9690] mb-1">Sort Order</label>
                <input type="number" value={bSortOrder} onChange={(e) => setBSortOrder(Number(e.target.value))} className={inputClass} />
              </div>
            </div>
            <div>
              <label className="block font-mono-tabular text-[10px] uppercase text-[#9A9690] mb-1">Description</label>
              <textarea rows={2} value={bDesc} onChange={(e) => setBDesc(e.target.value)} className={inputClass} />
            </div>
            <div>
              <label className="block font-mono-tabular text-[10px] uppercase text-[#9A9690] mb-1">Facilities (comma separated)</label>
              <input value={bFacilities} onChange={(e) => setBFacilities(e.target.value)} placeholder="Lecture Halls, Smart Boards, Labs" className={inputClass} />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setBuildingModal(null)} className="px-4 py-2 border border-[#FBF3EC]/20 text-xs text-[#FBF3EC]">Cancel</button>
              <button type="submit" disabled={saving} className="px-5 py-2 bg-[#FBF3EC] text-[#0A0A0A] text-xs font-semibold disabled:opacity-50">{saving ? 'Saving...' : 'Save Building'}</button>
            </div>
          </form>
        </div>
      )}

      {/* Floor Modal */}
      {floorModal && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <form onSubmit={submitFloor} className="w-full max-w-md bg-[#0A0A0A] border border-[#FBF3EC]/25 p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-[#FBF3EC]/12 pb-3">
              <h3 className="font-editorial text-xl text-[#FBF3EC]">
                {floorModal.mode === 'create' ? 'Add Floor' : 'Edit Floor'}
              </h3>
              <button type="button" onClick={() => setFloorModal(null)} aria-label="Close modal" className="text-[#9A9690] hover:text-[#FBF3EC]">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div>
              <label className="block font-mono-tabular text-[10px] uppercase text-[#9A9690] mb-1">Unique Floor ID</label>
              <input required disabled={floorModal.mode === 'edit'} value={fId} onChange={(e) => setFId(e.target.value)} placeholder="e.g. flr-nab-gf" className={`${inputClass} disabled:opacity-50`} />
            </div>
            <div>
              <label className="block font-mono-tabular text-[10px] uppercase text-[#9A9690] mb-1">Parent Building</label>
              <select required disabled={floorModal.mode === 'edit'} value={fBuildingId} onChange={(e) => setFBuildingId(e.target.value)} className={`${inputClass} disabled:opacity-50`}>
                {directory.buildings.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-mono-tabular text-[10px] uppercase text-[#9A9690] mb-1">Floor Code</label>
                <select value={fCode} onChange={(e) => setFCode(e.target.value as FloorCode)} className={inputClass}>
                  {FLOOR_CODES.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
              <div>
                <label className="block font-mono-tabular text-[10px] uppercase text-[#9A9690] mb-1">Level Order</label>
                <input type="number" value={fOrder} onChange={(e) => setFOrder(Number(e.target.value))} className={inputClass} />
              </div>
            </div>
            <div>
              <label className="block font-mono-tabular text-[10px] uppercase text-[#9A9690] mb-1">Display Label</label>
              <input required value={fLabel} onChange={(e) => setFLabel(e.target.value)} placeholder="Ground Floor" className={inputClass} />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setFloorModal(null)} className="px-4 py-2 border border-[#FBF3EC]/20 text-xs text-[#FBF3EC]">Cancel</button>
              <button type="submit" disabled={saving} className="px-5 py-2 bg-[#FBF3EC] text-[#0A0A0A] text-xs font-semibold disabled:opacity-50">{saving ? 'Saving...' : 'Save Floor'}</button>
            </div>
          </form>
        </div>
      )}

      {/* Room Modal */}
      {roomModal && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <form onSubmit={submitRoom} className="w-full max-w-lg bg-[#0A0A0A] border border-[#FBF3EC]/25 p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-[#FBF3EC]/12 pb-3">
              <h3 className="font-editorial text-xl text-[#FBF3EC]">
                {roomModal.mode === 'create' ? 'Add Room / Lab' : 'Edit Room / Lab'}
              </h3>
              <button type="button" onClick={() => setRoomModal(null)} aria-label="Close modal" className="text-[#9A9690] hover:text-[#FBF3EC]">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-mono-tabular text-[10px] uppercase text-[#9A9690] mb-1">Unique Room ID</label>
                <input required disabled={roomModal.mode === 'edit'} value={rId} onChange={(e) => setRId(e.target.value)} placeholder="e.g. NAB-GF-101" className={`${inputClass} disabled:opacity-50`} />
              </div>
              <div>
                <label className="block font-mono-tabular text-[10px] uppercase text-[#9A9690] mb-1">Room Type</label>
                <select value={rType} onChange={(e) => setRType(e.target.value as RoomType)} className={inputClass}>
                  {ROOM_TYPES.map((t) => <option key={t} value={t}>{t.replace('_', ' ')}</option>)}
                </select>
              </div>
            </div>
            <div>
              <label className="block font-mono-tabular text-[10px] uppercase text-[#9A9690] mb-1">Name</label>
              <input required value={rName} onChange={(e) => setRName(e.target.value)} placeholder="e.g. Computer Lab 3" className={inputClass} />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-mono-tabular text-[10px] uppercase text-[#9A9690] mb-1">Building</label>
                <select
                  required
                  value={rBuildingId}
                  onChange={(e) => {
                    const nextB = e.target.value;
                    setRBuildingId(nextB);
                    setRFloorId(directory.floors.find((f) => f.building_id === nextB)?.id ?? '');
                  }}
                  className={inputClass}
                >
                  {directory.buildings.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                </select>
              </div>
              <div>
                <label className="block font-mono-tabular text-[10px] uppercase text-[#9A9690] mb-1">Floor</label>
                <select required value={rFloorId} onChange={(e) => setRFloorId(e.target.value)} className={inputClass}>
                  {availableFloorsForRoom.map((f) => <option key={f.id} value={f.id}>{f.label} ({f.code})</option>)}
                </select>
              </div>
            </div>
            <div>
              <label className="block font-mono-tabular text-[10px] uppercase text-[#9A9690] mb-1">Wing / Zone</label>
              <input required value={rWing} onChange={(e) => setRWing(e.target.value)} placeholder="East Wing" className={inputClass} />
            </div>
            <div>
              <label className="block font-mono-tabular text-[10px] uppercase text-[#9A9690] mb-1">Description (optional)</label>
              <textarea rows={2} value={rDesc} onChange={(e) => setRDesc(e.target.value)} className={inputClass} />
            </div>
            <div>
              <label className="block font-mono-tabular text-[10px] uppercase text-[#9A9690] mb-1">Facilities (comma separated)</label>
              <input value={rFacilities} onChange={(e) => setRFacilities(e.target.value)} placeholder="Projector, AC, LAN" className={inputClass} />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setRoomModal(null)} className="px-4 py-2 border border-[#FBF3EC]/20 text-xs text-[#FBF3EC]">Cancel</button>
              <button type="submit" disabled={saving} className="px-5 py-2 bg-[#FBF3EC] text-[#0A0A0A] text-xs font-semibold disabled:opacity-50">{saving ? 'Saving...' : 'Save Location'}</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
