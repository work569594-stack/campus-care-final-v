import { useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Clock,
  Cloud,
  CloudFog,
  CloudRain,
  Leaf,
  Lock,
  Radio,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Unlock,
  Users,
} from 'lucide-react';
import {
  formatTimeHours,
  resolveEffectiveSeason,
  TIME_PRESETS,
  type CampusEnvironmentState,
  type SeasonMode,
  type WeatherMode,
} from './types';

interface EnvControlPanelProps {
  env: CampusEnvironmentState;
  viewMode: '3d' | '2d';
  onChangeEnv: (patch: Partial<CampusEnvironmentState>) => void;
  onChangeViewMode: (mode: '3d' | '2d') => void;
}

const WEATHER_OPTIONS: Array<{ id: WeatherMode; label: string; Icon: typeof Sun }> = [
  { id: 'clear', label: 'Clear', Icon: Sun },
  { id: 'cloudy', label: 'Cloudy', Icon: Cloud },
  { id: 'fog', label: 'Fog', Icon: CloudFog },
  { id: 'rain', label: 'Rain', Icon: CloudRain },
];

const SEASON_OPTIONS: Array<{ id: SeasonMode; label: string }> = [
  { id: 'auto', label: 'Auto' },
  { id: 'summer', label: 'Summer' },
  { id: 'monsoon', label: 'Monsoon' },
  { id: 'autumn', label: 'Autumn' },
  { id: 'winter', label: 'Winter' },
];

export function EnvControlPanel({
  env,
  viewMode,
  onChangeEnv,
  onChangeViewMode,
}: EnvControlPanelProps) {
  const [collapsed, setCollapsed] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 768 : false,
  );

  const effectiveSeason = resolveEffectiveSeason(env.season);
  const formattedClock = formatTimeHours(env.timeHours);

  return (
    <div
      className="pointer-events-auto z-20 rounded-2xl border border-white/15 shadow-2xl transition-all"
      style={{ backgroundColor: 'rgba(11, 22, 44, 0.94)' }}
    >
      {/* Compact Header Strip (always visible, toggles drawer) */}
      <div className="flex items-center justify-between gap-2 px-3 py-2">
        <button
          type="button"
          onClick={() => setCollapsed((c) => !c)}
          className="flex items-center gap-2 text-left text-xs font-semibold text-white hover:text-emerald-200 transition-colors"
          aria-expanded={!collapsed}
        >
          <SlidersHorizontal className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
          <span>Atmosphere & Scene</span>
          <span className="font-mono-tabular text-[11px] text-emerald-300 ml-0.5">
            {formattedClock}
          </span>
          {collapsed ? (
            <ChevronUp className="w-3.5 h-3.5 text-slate-400" />
          ) : (
            <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
          )}
        </button>

        {/* Quick 2D/3D + Lock Angle actions even when collapsed */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onChangeEnv({ lockAngle: !env.lockAngle })}
            className={`px-2 py-1 rounded-lg text-[11px] font-medium border inline-flex items-center gap-1 transition-colors ${
              env.lockAngle
                ? 'bg-emerald-600/30 border-emerald-400/50 text-emerald-200'
                : 'bg-white/[0.04] border-white/10 text-slate-300 hover:text-white'
            }`}
            title={env.lockAngle ? 'Unlock camera rotation' : 'Lock camera angle (pan & zoom only)'}
          >
            {env.lockAngle ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
            <span className="hidden sm:inline">Lock Angle</span>
          </button>

          <div className="inline-flex items-center p-0.5 rounded-lg bg-white/[0.05] border border-white/10">
            <button
              type="button"
              onClick={() => onChangeViewMode('2d')}
              className={`px-2 py-0.5 rounded-md text-[10px] font-semibold transition-colors ${
                viewMode === '2d' ? 'bg-[#0f6b5c] text-white' : 'text-slate-300 hover:text-white'
              }`}
            >
              2D
            </button>
            <button
              type="button"
              onClick={() => onChangeViewMode('3d')}
              className={`px-2 py-0.5 rounded-md text-[10px] font-semibold transition-colors ${
                viewMode === '3d' ? 'bg-[#0f6b5c] text-white' : 'text-slate-300 hover:text-white'
              }`}
            >
              3D
            </button>
          </div>
        </div>
      </div>

      {/* Expandable Controls */}
      {!collapsed && (
        <div className="px-3 pb-3 pt-1.5 border-t border-white/10 space-y-2.5 w-[min(92vw,340px)]">
          {/* 1) 24h Time of Day Slider + Live + Presets */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-medium text-slate-300 inline-flex items-center gap-1.5">
                <Clock className="w-3 h-3 text-amber-300" />
                Time of Day
              </span>
              <div className="flex items-center gap-1.5">
                <span className="font-mono-tabular text-[11px] text-white bg-white/[0.06] px-1.5 py-0.5 rounded">
                  {formattedClock}
                </span>
                <button
                  type="button"
                  onClick={() => onChangeEnv({ liveTime: !env.liveTime })}
                  className={`px-2 py-0.5 rounded-md text-[10px] font-semibold border inline-flex items-center gap-1 transition-colors ${
                    env.liveTime
                      ? 'bg-emerald-600/35 border-emerald-400/50 text-emerald-200'
                      : 'bg-white/[0.04] border-white/10 text-slate-300 hover:text-white'
                  }`}
                >
                  <Radio className="w-2.5 h-2.5" />
                  <span>Live</span>
                </button>
              </div>
            </div>

            <input
              type="range"
              min={0}
              max={23.95}
              step={0.05}
              value={env.timeHours}
              aria-label="Time of day 24-hour slider"
              onChange={(e) =>
                onChangeEnv({
                  timeHours: parseFloat(e.target.value),
                  liveTime: false,
                })
              }
              className="w-full h-1.5 rounded-lg appearance-none cursor-pointer accent-emerald-500 bg-slate-700/80"
            />

            <div className="grid grid-cols-5 gap-1">
              {TIME_PRESETS.map((preset) => {
                const isNear = !env.liveTime && Math.abs(env.timeHours - preset.hours) < 0.45;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => onChangeEnv({ timeHours: preset.hours, liveTime: false })}
                    className={`py-1 rounded-lg text-[10px] font-medium border transition-colors ${
                      isNear
                        ? 'bg-[#0f6b5c] border-emerald-400/50 text-white'
                        : 'bg-white/[0.04] border-white/10 text-slate-300 hover:text-white'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2) Weather Mode */}
          <div className="space-y-1">
            <span className="text-[11px] font-medium text-slate-300 inline-flex items-center gap-1.5">
              <Sparkles className="w-3 h-3 text-sky-300" />
              Weather
            </span>
            <div className="grid grid-cols-4 gap-1">
              {WEATHER_OPTIONS.map(({ id, label, Icon }) => {
                const active = env.weather === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => onChangeEnv({ weather: id })}
                    className={`py-1 px-1.5 rounded-lg text-[10px] font-medium border inline-flex items-center justify-center gap-1 transition-colors ${
                      active
                        ? 'bg-blue-600 border-blue-400/60 text-white'
                        : 'bg-white/[0.04] border-white/10 text-slate-300 hover:text-white'
                    }`}
                  >
                    <Icon className="w-3 h-3 shrink-0" />
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 3) Season Selector */}
          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-medium text-slate-300 inline-flex items-center gap-1.5">
                <Leaf className="w-3 h-3 text-emerald-300" />
                Season
              </span>
              {env.season === 'auto' && (
                <span className="text-[10px] text-emerald-300 capitalize">
                  Active: {effectiveSeason}
                </span>
              )}
            </div>
            <div className="grid grid-cols-5 gap-1">
              {SEASON_OPTIONS.map((opt) => {
                const active = env.season === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onChangeEnv({ season: opt.id })}
                    className={`py-1 rounded-lg text-[10px] font-medium border transition-colors ${
                      active
                        ? 'bg-[#0f6b5c] border-emerald-400/50 text-white'
                        : 'bg-white/[0.04] border-white/10 text-slate-300 hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 4) Living Scene Toggle */}
          <button
            type="button"
            onClick={() => onChangeEnv({ livingScene: !env.livingScene })}
            className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-xl text-xs font-medium border transition-colors ${
              env.livingScene
                ? 'bg-[#0f6b5c]/35 border-emerald-400/45 text-emerald-100'
                : 'bg-white/[0.04] border-white/10 text-slate-300 hover:text-white'
            }`}
          >
            <span className="inline-flex items-center gap-2">
              <Users className="w-3.5 h-3.5 text-emerald-300" />
              <span>Traffic, people &amp; birds</span>
            </span>
            <span className="font-mono-tabular text-[10px] uppercase">
              {env.livingScene ? 'ON' : 'OFF'}
            </span>
          </button>
        </div>
      )}
    </div>
  );
}
