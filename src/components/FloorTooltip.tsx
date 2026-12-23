import type { FloorSpec } from '../types/project';

interface FloorTooltipProps {
  floor: FloorSpec | null;
  x: number;
  y: number;
}

export function FloorTooltip({ floor, x, y }: FloorTooltipProps) {
  if (!floor) return null;

  const left = Math.min(window.innerWidth - 250, Math.max(16, x + 16));
  const top = Math.min(window.innerHeight - 130, Math.max(76, y - 20));

  return (
    <div
      role="status"
      aria-live="polite"
      style={{ left: `${left}px`, top: `${top}px` }}
      className="pointer-events-none fixed z-30 w-56 rounded-xl border border-[#c8a875]/45 bg-[#0f1116]/95 px-3.5 py-2.5 shadow-2xl"
    >
      <div className="flex items-baseline justify-between gap-2">
        <span className="font-display text-lg font-semibold text-[#f4f1ea]">
          Floor {floor.floorNumber}
        </span>
        <span className="font-mono-num text-[11px] text-[#c8a875]">
          +{floor.elevationM.toFixed(1)}m
        </span>
      </div>
      <div className="mt-0.5 text-xs font-medium text-[#d8d3c8]">{floor.category}</div>
      <div className="mt-1.5 flex items-center gap-2 border-t border-white/10 pt-1.5 font-mono-num text-[11px] text-[#a5a096]">
        <span>{floor.sbaSqFt.toLocaleString()} sq. ft.</span>
        <span aria-hidden="true">·</span>
        <span className={floor.availableCount > 0 ? 'text-[#8fd1a6]' : 'text-[#d98a7c]'}>
          {floor.availableCount} Avail / {floor.soldCount} Sold
        </span>
      </div>
      <div className="mt-1 text-[10px] tracking-wide text-[#c8a875]">
        Click floor slice to inspect 3D cutaway
      </div>
    </div>
  );
}
