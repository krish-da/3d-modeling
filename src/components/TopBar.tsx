import { SlidersHorizontal, Calendar, Box } from 'lucide-react';
import type { FloorSpec, ViewMode } from '../types/project';

interface TopBarProps {
  projectName: string;
  viewMode: ViewMode;
  activeNavSection: 'residences' | 'penthouse' | 'arrival';
  floors: FloorSpec[];
  selectedFloorNumber: number | null;
  onSelectSection: (section: 'residences' | 'penthouse' | 'arrival') => void;
  onSelectFloor: (floorNumber: number | null) => void;
  onOpenBooking: () => void;
  onOpenProjectDrawer: () => void;
  onOpenBlenderBridge: () => void;
}

export function TopBar({
  projectName,
  activeNavSection,
  floors,
  selectedFloorNumber,
  onSelectSection,
  onSelectFloor,
  onOpenBooking,
  onOpenProjectDrawer,
  onOpenBlenderBridge,
}: TopBarProps) {
  return (
    <header className="pointer-events-auto relative z-20 flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-[#0d0e11]/94 px-3 py-2.5 sm:gap-3 sm:px-5 sm:py-3">
      {/* Brand Zone: Single-line wordmark */}
      <button
        type="button"
        onClick={() => onSelectSection('residences')}
        className="font-display text-lg font-semibold tracking-wide text-[#f4f1ea] whitespace-nowrap shrink-0 hover:text-[#d9ba84] transition-colors cursor-pointer sm:text-2xl"
      >
        {projectName}
      </button>

      {/* Center Segmented Nav */}
      <nav
        aria-label="Primary sections"
        className="flex items-center gap-0.5 rounded-lg border border-white/10 bg-[#16181e] p-1"
      >
        {(
          [
            { id: 'residences', label: 'Residences' },
            { id: 'penthouse', label: 'Penthouse' },
            { id: 'arrival', label: 'Arrival' },
          ] as const
        ).map((item) => {
          const active = activeNavSection === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectSection(item.id)}
              aria-pressed={active}
              className={`rounded-md px-2.5 py-1.5 text-[11px] font-medium tracking-wide transition-colors whitespace-nowrap shrink-0 cursor-pointer sm:px-3.5 sm:text-xs ${
                active
                  ? 'bg-[#c8a875] text-[#0d0e11] font-semibold'
                  : 'text-[#b8b4aa] hover:text-[#f4f1ea]'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </nav>

      {/* Right Action Zone */}
      <div className="flex w-full items-center justify-between gap-1.5 sm:w-auto sm:justify-end sm:gap-2 shrink-0">
        <label htmlFor="floor-select" className="sr-only">
          Choose a floor
        </label>
        <select
          id="floor-select"
          aria-label="Choose a floor"
          value={selectedFloorNumber ?? ''}
          onChange={(e) => {
            const val = e.target.value;
            onSelectFloor(val ? Number(val) : null);
          }}
          className="h-9 min-w-0 flex-1 rounded-lg border border-white/15 bg-[#16181e] px-2 text-xs font-medium text-[#f4f1ea] outline-none focus:border-[#c8a875] cursor-pointer sm:flex-none sm:px-3"
        >
          <option value="">Choose a floor (All 29)</option>
          {floors
            .slice()
            .reverse()
            .map((f) => (
              <option key={f.floorNumber} value={f.floorNumber}>
                Floor {f.floorNumber} — {f.category} ({f.availableCount} Avail)
              </option>
            ))}
        </select>

        <button
          type="button"
          onClick={onOpenBlenderBridge}
          aria-label="Open Blender Bridge Slide Bar"
          title="Local Blender Bridge & OSM Pipeline"
          className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#c8a875]/45 bg-[#181b23] px-2.5 text-xs font-medium text-[#e9d3a8] hover:border-[#c8a875] hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer sm:px-3"
        >
          <Box className="h-3.5 w-3.5 text-[#c8a875]" />
          <span className="hidden md:inline">Blender Bridge</span>
        </button>

        <button
          type="button"
          onClick={onOpenProjectDrawer}
          aria-label="Open Project Input Settings"
          title="Project Input Settings"
          className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-white/15 bg-[#16181e] px-2.5 text-xs font-medium text-[#d4cfc4] hover:border-[#c8a875]/60 hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer sm:px-3"
        >
          <SlidersHorizontal className="h-3.5 w-3.5 text-[#c8a875]" />
          <span className="hidden lg:inline">Project Input</span>
        </button>

        <button
          type="button"
          onClick={onOpenBooking}
          className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#c8a875] px-2.5 text-xs font-semibold tracking-wide text-[#0d0e11] hover:bg-[#d9ba84] transition-colors whitespace-nowrap shrink-0 cursor-pointer sm:px-4"
        >
          <Calendar className="h-3.5 w-3.5" />
          <span className="sm:hidden">Book</span>
          <span className="hidden sm:inline">Book a Viewing</span>
        </button>
      </div>
    </header>
  );
}
