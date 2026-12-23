import { ArrowLeft, Compass, Eye } from 'lucide-react';
import type { FloorSpec, ProjectedHotspot, UnitFocusFilter, ViewMode } from '../types/project';
import { getFloorHotspots } from '../utils/buildingSpec';

interface CutawayOverlayProps {
  viewMode: ViewMode;
  activeFloor: FloorSpec | null;
  unitFocus: UnitFocusFilter;
  hotspots: ProjectedHotspot[];
  activeHotspotId: '01' | '02' | '03' | '04' | null;
  compassHeading: number;
  onUnitFocusChange: (focus: UnitFocusFilter) => void;
  onHotspotClick: (id: '01' | '02' | '03' | '04') => void;
  onExitInterior: () => void;
  onBackToExterior: () => void;
}

function getCardinalLabel(deg: number): string {
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  return dirs[Math.round(deg / 45) % 8];
}

export function CutawayOverlay({
  viewMode,
  activeFloor,
  unitFocus,
  hotspots,
  activeHotspotId,
  compassHeading,
  onUnitFocusChange,
  onHotspotClick,
  onExitInterior,
  onBackToExterior,
}: CutawayOverlayProps) {
  if (!activeFloor || (viewMode !== 'cutaway' && viewMode !== 'interior')) {
    return null;
  }

  const allHotspots = getFloorHotspots(activeFloor, unitFocus);
  const currentHotspot = allHotspots.find((h) => h.id === activeHotspotId);
  const isTypicalFloor = !activeFloor.isSkipFloor && !activeFloor.isPenthouse;

  return (
    <>
      {/* Top-Left Active Floor & Multi-Unit Context Panel */}
      <div className="pointer-events-auto fixed left-3 top-20 z-20 max-w-md rounded-xl border border-white/12 bg-[#0f1116]/94 px-4 py-3 shadow-xl sm:left-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="font-display text-lg font-semibold text-[#f4f1ea] sm:text-xl">
              Floor {activeFloor.floorNumber} · {activeFloor.category}
            </div>
            <div className="mt-0.5 flex flex-wrap items-center gap-2 font-mono-num text-[11px] text-[#a6a197]">
              <span>
                {activeFloor.isSkipFloor
                  ? 'Open Skip / Refuge Sky Deck'
                  : `${activeFloor.sbaSqFt.toLocaleString()} sq. ft. Plate`}
              </span>
              <span aria-hidden="true">·</span>
              <span>Elevation +{activeFloor.elevationM.toFixed(1)}m</span>
              {!activeFloor.isSkipFloor && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-[#8fd1a6]">{activeFloor.availableCount} Avail</span>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Unit Focus Filter on Typical 3-Unit Brochure Floors (Pages 11-14) */}
        {isTypicalFloor && viewMode === 'cutaway' && (
          <div className="mt-2.5 flex flex-wrap gap-1 border-t border-white/10 pt-2.5">
            {(
              [
                { id: 'all', label: 'All 3 Units' },
                { id: 'west4bhk', label: `4 BHK West (${activeFloor.floorNumber}01)` },
                { id: 'east5bhk', label: `5 BHK East (${activeFloor.floorNumber}02)` },
                {
                  id: 'north5bhk',
                  label: activeFloor.isDuplexUpper
                    ? '5 BHK North Upper'
                    : `5 BHK North (${activeFloor.floorNumber}03)`,
                },
              ] as const
            ).map((btn) => {
              const active = unitFocus === btn.id;
              return (
                <button
                  key={btn.id}
                  type="button"
                  onClick={() => onUnitFocusChange(btn.id)}
                  aria-pressed={active}
                  className={`rounded-md px-2 py-1 text-[10px] font-semibold transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#c8a875] text-[#0d0e11]'
                      : 'border border-white/12 bg-[#161922] text-[#d4cfc4] hover:border-[#c8a875]/60'
                  }`}
                >
                  {btn.label}
                </button>
              );
            })}
          </div>
        )}

        <div className="mt-2.5 flex flex-wrap items-center gap-2 border-t border-white/10 pt-2.5">
          {viewMode === 'interior' ? (
            <button
              type="button"
              onClick={onExitInterior}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#c8a875] px-3 py-1.5 text-xs font-semibold text-[#0d0e11] hover:bg-[#d9ba84] transition-colors cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Exit to Cutaway</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onBackToExterior}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-[#1a1c24] px-3 py-1.5 text-xs font-medium text-[#f4f1ea] hover:border-[#c8a875] transition-colors cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5 text-[#c8a875]" />
              <span>Back to Exterior</span>
            </button>
          )}
          <span className="text-[11px] text-[#9e998e]">
            {viewMode === 'cutaway'
              ? 'Click any 01–04 pin to step inside at eye level'
              : 'Drag to look 360° · WASD / Arrows to walk room'}
          </span>
        </div>
      </div>

      {/* Projected 3D Hotspot Pins in Cutaway Mode */}
      {viewMode === 'cutaway' &&
        hotspots.map((hs) => {
          if (!hs.visible) return null;
          return (
            <button
              key={`${hs.id}-${hs.unitTag}`}
              type="button"
              onClick={() => onHotspotClick(hs.id)}
              style={{
                left: `${hs.screenX}px`,
                top: `${hs.screenY}px`,
                transform: 'translate(-50%, -50%)',
              }}
              aria-label={`Enter ${hs.id} ${hs.label}`}
              className="pointer-events-auto fixed z-20 group flex items-center gap-2 rounded-full border border-[#c8a875] bg-[#0f1116]/95 py-1 pl-1 pr-3 text-left shadow-xl hover:bg-[#c8a875] transition-colors cursor-pointer"
            >
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#c8a875] font-mono-num text-[11px] font-bold text-[#0d0e11] group-hover:bg-[#0d0e11] group-hover:text-[#c8a875]">
                {hs.id}
              </span>
              <span className="flex flex-col leading-tight">
                <span className="text-xs font-semibold text-[#f4f1ea] group-hover:text-[#0d0e11] whitespace-nowrap">
                  {hs.label}
                </span>
                <span className="text-[9px] text-[#c8a875] group-hover:text-[#0d0e11]/80 whitespace-nowrap">
                  {hs.unitTag}
                </span>
              </span>
            </button>
          );
        })}

      {/* Live 360° Compass Heading Readout & Room Switcher in Interior Mode */}
      {viewMode === 'interior' && (
        <div className="pointer-events-auto fixed right-4 top-20 z-20 flex flex-col items-end gap-2 sm:right-6">
          <div className="flex items-center gap-2.5 rounded-xl border border-[#c8a875]/45 bg-[#0f1116]/94 px-4 py-2.5 shadow-xl">
            <Compass className="h-4 w-4 text-[#c8a875]" />
            <div>
              <div className="font-mono-num text-xs font-semibold tracking-wider text-[#f4f1ea]">
                {String(compassHeading).padStart(3, '0')}° OF 360° · LIVE VIEW ·{' '}
                {getCardinalLabel(compassHeading)}
              </div>
              {currentHotspot && (
                <div className="text-[11px] text-[#b8b4aa]">
                  {currentHotspot.id} · {currentHotspot.label} ({currentHotspot.unitTag}) · +
                  {(activeFloor.elevationM + 1.6).toFixed(1)}m
                </div>
              )}
            </div>
          </div>

          {/* Quick 01-04 Room Switcher while inside */}
          <div className="flex flex-wrap justify-end gap-1.5">
            {allHotspots.map((hs) => {
              const active = hs.id === activeHotspotId;
              return (
                <button
                  key={hs.id}
                  type="button"
                  onClick={() => onHotspotClick(hs.id)}
                  className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition-colors cursor-pointer ${
                    active
                      ? 'border-[#c8a875] bg-[#c8a875] text-[#0d0e11] font-semibold'
                      : 'border-white/15 bg-[#0f1116]/94 text-[#d4cfc4] hover:border-[#c8a875]/60'
                  }`}
                >
                  <Eye className="h-3 w-3" />
                  <span className="font-mono-num">{hs.id}</span>
                  <span>{hs.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </>
  );
}
