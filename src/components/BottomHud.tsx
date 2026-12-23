import { ChevronDown, ChevronUp, Sun, Moon, Building2, CloudRain } from 'lucide-react';
import type { ArrivalPreset, ViewMode, WeatherPreset } from '../types/project';
import { computeSunAtmosphere } from '../utils/buildingSpec';

interface BottomHudProps {
  projectName: string;
  viewMode: ViewMode;
  totalFloors: number;
  totalHeightM: number;
  totalResidences: number;
  availableUnits: number;
  timeHour: number;
  weatherPreset: WeatherPreset;
  arrivalPreset: ArrivalPreset;
  hudCollapsed: boolean;
  onTimeChange: (hour: number) => void;
  onWeatherChange: (weather: WeatherPreset) => void;
  onArrivalPresetChange: (preset: ArrivalPreset) => void;
  onChooseFloorClick: () => void;
  onToggleCollapse: () => void;
}

export function BottomHud({
  projectName,
  viewMode,
  totalFloors,
  totalHeightM,
  totalResidences,
  availableUnits,
  timeHour,
  weatherPreset,
  arrivalPreset,
  hudCollapsed,
  onTimeChange,
  onWeatherChange,
  onArrivalPresetChange,
  onChooseFloorClick,
  onToggleCollapse,
}: BottomHudProps) {
  const atmo = computeSunAtmosphere(timeHour);

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-20 flex flex-col items-center px-4 pb-4 sm:px-6">
      {/* Arrival Street-Level Preset Cards */}
      {!hudCollapsed && viewMode === 'arrival' && (
        <div
          aria-label="Arrival camera viewpoints"
          className="pointer-events-auto mb-3 flex flex-wrap items-center justify-center gap-2.5"
        >
          {(
            [
              {
                id: 'atrium',
                title: 'Entrance Atrium',
                detail: 'Triple-height glazed arrival lobby',
              },
              {
                id: 'fountain',
                title: 'Fountain Court',
                detail: 'Reflecting water court & Ambli frontage',
              },
              {
                id: 'portecochere',
                title: 'Porte-Cochère',
                detail: 'Canopy drop-off & 12m TPS entry',
              },
            ] as const
          ).map((card) => {
            const active = arrivalPreset === card.id;
            return (
              <button
                key={card.id}
                type="button"
                onClick={() => onArrivalPresetChange(card.id)}
                aria-pressed={active}
                className={`rounded-xl border px-4 py-2.5 text-left transition-colors cursor-pointer ${
                  active
                    ? 'border-[#c8a875] bg-[#191b22]/95 text-[#f4f1ea]'
                    : 'border-white/12 bg-[#0f1116]/90 text-[#b8b4aa] hover:border-white/30 hover:text-[#f4f1ea]'
                }`}
              >
                <div className="text-xs font-semibold text-[#f4f1ea]">{card.title}</div>
                <div className="mt-0.5 text-[11px] text-[#9e998e]">{card.detail}</div>
              </button>
            );
          })}
        </div>
      )}

      {/* Collapse / Expand HUD Toggle */}
      <button
        type="button"
        onClick={onToggleCollapse}
        aria-expanded={!hudCollapsed}
        className="pointer-events-auto mb-2 inline-flex items-center gap-1.5 rounded-t-lg border border-b-0 border-white/12 bg-[#0f1116]/92 px-3 py-1 text-[11px] font-medium text-[#b8b4aa] hover:text-[#f4f1ea] cursor-pointer"
      >
        {hudCollapsed ? (
          <>
            <ChevronUp className="h-3.5 w-3.5 text-[#c8a875]" />
            <span>Show Controls</span>
          </>
        ) : (
          <>
            <ChevronDown className="h-3.5 w-3.5 text-[#c8a875]" />
            <span>Hide Controls</span>
          </>
        )}
      </button>

      {/* Main Bottom Dock */}
      {!hudCollapsed && (
        <div className="pointer-events-auto flex w-full max-w-6xl flex-col gap-2 rounded-2xl border border-white/12 bg-[#0f1116]/92 p-2.5 shadow-2xl sm:gap-3 sm:p-3.5 lg:flex-row lg:items-center lg:justify-between lg:px-5 lg:py-3">
          {/* Left Identity & Project Specs */}
          <div className="flex flex-wrap items-center justify-between gap-2 lg:justify-start lg:gap-4">
            <div>
              <div className="font-display text-base font-semibold leading-tight text-[#f4f1ea] sm:text-lg">
                {projectName} — Iscon–Ambli Road, Ahmedabad
              </div>
              <div className="mt-0.5 flex flex-wrap items-center gap-1.5 font-mono-num text-[10px] text-[#a6a197] sm:gap-2 sm:text-[11px]">
                <span>{totalFloors} FLOORS</span>
                <span aria-hidden="true">·</span>
                <span>{Math.round(totalHeightM)} M</span>
                <span aria-hidden="true">·</span>
                <span>{totalResidences} RESIDENCES</span>
                <span aria-hidden="true">·</span>
                <span className="text-[#c8a875]">{availableUnits} AVAILABLE</span>
              </div>
            </div>

            <button
              type="button"
              onClick={onChooseFloorClick}
              className="hidden sm:inline-flex items-center gap-1.5 rounded-lg border border-[#c8a875]/50 bg-[#1a1c24] px-3.5 py-2 text-xs font-semibold text-[#f4f1ea] hover:bg-[#c8a875] hover:text-[#0d0e11] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Building2 className="h-3.5 w-3.5" />
              <span>Choose Your Floor</span>
            </button>
          </div>

          {/* Right Controls: Weather Atmosphere + Live Time-of-Day Slider */}
          <div className="flex flex-1 flex-col gap-2 border-t border-white/10 pt-2 sm:flex-row sm:items-center sm:gap-4 sm:pt-2.5 lg:max-w-xl lg:border-t-0 lg:border-l lg:pl-5 lg:pt-0">
            {/* Weather Atmosphere Presets */}
            <div className="flex flex-col gap-1 shrink-0">
              <div className="flex items-center gap-1.5 text-[10px] font-medium text-[#d4cfc4]">
                <CloudRain className="h-3 w-3 text-[#c8a875]" />
                <span>Weather</span>
              </div>
              <div
                role="group"
                aria-label="Weather atmosphere presets"
                className="grid grid-cols-4 gap-1 rounded-lg border border-white/10 bg-[#161820] p-0.5"
              >
                {(
                  [
                    { id: 'clear', label: 'Clear' },
                    { id: 'haze', label: 'Haze' },
                    { id: 'rain', label: 'Rain' },
                    { id: 'mist', label: 'Mist' },
                  ] as const
                ).map((w) => {
                  const active = weatherPreset === w.id;
                  return (
                    <button
                      key={w.id}
                      type="button"
                      onClick={() => onWeatherChange(w.id)}
                      aria-pressed={active}
                      className={`rounded-md px-2 py-1 text-[10px] font-medium transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#c8a875] text-[#0d0e11] font-semibold'
                          : 'text-[#a6a197] hover:text-white'
                      }`}
                    >
                      {w.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Live Time-of-Day Slider (5:00 PM -> 11:00 PM) */}
            <div className="flex flex-1 flex-col gap-1">
              <div className="flex items-center justify-between text-[11px]">
                <div className="flex items-center gap-1.5 font-medium text-[#d4cfc4]">
                  {atmo.nightFactor > 0.55 ? (
                    <Moon className="h-3.5 w-3.5 text-[#c8a875]" />
                  ) : (
                    <Sun className="h-3.5 w-3.5 text-[#e7a45c]" />
                  )}
                  <span>Time of Day</span>
                  <span aria-hidden="true" className="text-[#78746c]">
                    ·
                  </span>
                  <span className="text-[#c8a875]">{atmo.phaseLabel}</span>
                </div>
                <span className="font-mono-num font-medium text-[#f4f1ea]">
                  {atmo.formattedTime}
                </span>
              </div>

              <div className="flex items-center gap-2">
                <label htmlFor="time-of-day-slider" className="sr-only">
                  Time of Day
                </label>
                <input
                  id="time-of-day-slider"
                  type="range"
                  min={17}
                  max={23}
                  step={0.05}
                  value={timeHour}
                  onChange={(e) => onTimeChange(Number(e.target.value))}
                  className="lamarque-slider w-full"
                />
                <div className="hidden sm:flex items-center gap-1 shrink-0">
                  {[
                    { label: '5 PM', val: 17.25 },
                    { label: '7 PM', val: 19.0 },
                    { label: '10 PM', val: 22.0 },
                  ].map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => onTimeChange(preset.val)}
                      className={`rounded px-1.5 py-0.5 font-mono-num text-[10px] transition-colors cursor-pointer ${
                        Math.abs(timeHour - preset.val) < 0.35
                          ? 'bg-[#c8a875] text-[#0d0e11] font-semibold'
                          : 'bg-[#1a1c24] text-[#a6a197] hover:text-white'
                      }`}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

