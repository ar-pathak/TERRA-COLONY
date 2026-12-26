import { Check, Droplets, Grid3X3, PencilLine, Square, Trash2, Trees, Wheat, X } from 'lucide-react';
import { FACTIONS } from '../../config/factions';
import { isWallBuildingType } from '../../config/fortifications';
import { useGameStore } from '../../store/gameStore';
import type { WallPlanMode } from '../../types/game';

/**
 * Compact Smart Area-Based Bulk Wall Construction toolbar mounted inside ActionPanel
 * whenever any wall or gate type is active in Build Mode.
 */
export function WallPlanBar() {
  const buildMode = useGameStore((s) => s.buildMode);
  const wallPlanMode = useGameStore((s) => s.wallPlanMode);
  const summary = useGameStore((s) => s.wallPlanSummary);
  const commands = useGameStore((s) => s.commands);

  if (!buildMode || !isWallBuildingType(buildMode)) return null;
  const wallName = FACTIONS.black_ants.buildings[buildMode].name;
  const hasPlan = Boolean(summary && summary.totalCells > 0);
  const hasShortage =
    Boolean(summary && (summary.shortage.food > 0 || summary.shortage.material > 0 || summary.shortage.water > 0));

  const modes: Array<{ id: WallPlanMode; label: string; icon: typeof Square; tip: string }> = [
    { id: 'single', label: 'Single', icon: Square, tip: 'Place single segment (Shift-click chains)' },
    { id: 'rect', label: 'Area', icon: Grid3X3, tip: 'Click & drag a rectangle perimeter' },
    { id: 'path', label: 'Path', icon: PencilLine, tip: 'Click waypoints to draw a custom wall path' },
  ];

  return (
    <div className="flex flex-wrap items-center justify-between gap-1.5 rounded-lg border border-emerald-400/45 bg-[#192018]/92 px-2 py-1 text-[10px]">
      {/* Placement Mode Switcher */}
      <div className="flex items-center gap-1">
        <span className="font-bold text-emerald-200">{wallName}:</span>
        {modes.map((m) => {
          const Icon = m.icon;
          const active = wallPlanMode === m.id;
          return (
            <button
              key={m.id}
              onClick={() => commands?.setWallPlanMode(m.id)}
              title={m.tip}
              className={`flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[9px] font-bold cursor-pointer border ${
                active
                  ? 'border-emerald-300 bg-emerald-600/40 text-emerald-50'
                  : 'border-[#857253]/35 bg-black/35 text-[#d8ccb8]/80 hover:text-amber-100'
              }`}
            >
              <Icon className="h-2.5 w-2.5" />
              {m.label}
            </button>
          );
        })}
      </div>

      {/* Live Preview Metrics & Confirm/Clear/Cancel */}
      {hasPlan && summary ? (
        <div className="flex flex-wrap items-center gap-2 text-[9px]">
          <span className="font-mono text-emerald-300 font-bold" title="Affordable valid wall segments (Green)">
            {summary.affordableCount} OK
          </span>
          {summary.unaffordableCount > 0 && (
            <span className="font-mono text-red-300 font-bold" title="Unaffordable segments (Red)">
              {summary.unaffordableCount} Short
            </span>
          )}
          {summary.invalidCount > 0 && (
            <span className="font-mono text-orange-300 font-bold" title="Blocked / occupied tiles (Red)">
              {summary.invalidCount} Blocked
            </span>
          )}
          {summary.connectingCount > 0 && (
            <span className="font-mono text-yellow-300 font-bold" title="Existing connected walls (Yellow)">
              {summary.connectingCount} Link
            </span>
          )}

          {/* Affordable Total Cost */}
          <span className="flex items-center gap-1 rounded bg-black/45 px-1.5 py-0.5 font-mono tabular-nums text-[#f2ead8]">
            {summary.totalCost.food > 0 && (
              <span className="flex items-center gap-0.5 text-amber-300">
                <Wheat className="h-2.5 w-2.5" />
                {summary.totalCost.food}
              </span>
            )}
            {summary.totalCost.material > 0 && (
              <span className="flex items-center gap-0.5 text-orange-300">
                <Trees className="h-2.5 w-2.5" />
                {summary.totalCost.material}
              </span>
            )}
            {summary.totalCost.water > 0 && (
              <span className="flex items-center gap-0.5 text-sky-300">
                <Droplets className="h-2.5 w-2.5" />
                {summary.totalCost.water}
              </span>
            )}
          </span>

          {/* Exact Resource Shortage Warning */}
          {hasShortage && (
            <span className="font-mono text-red-300 font-semibold" title="Additional resources needed for full perimeter">
              Need +{summary.shortage.food > 0 ? `${summary.shortage.food}F ` : ''}
              {summary.shortage.material > 0 ? `${summary.shortage.material}M ` : ''}
              {summary.shortage.water > 0 ? `${summary.shortage.water}W` : ''}
            </span>
          )}

          <span className="hidden lg:inline font-mono text-[#cbbba0]/75" title="Remaining colony resources after build">
            Left: {summary.remainingAfter.food}F/{summary.remainingAfter.material}M/{summary.remainingAfter.water}W
          </span>

          <div className="flex items-center gap-1">
            <button
              onClick={() => commands?.confirmWallPlan()}
              disabled={summary.affordableCount === 0}
              className="flex items-center gap-0.5 rounded border border-emerald-300/75 bg-emerald-600/45 px-2 py-0.5 text-[9px] font-bold text-emerald-50 hover:bg-emerald-600/70 disabled:opacity-40 cursor-pointer"
              title="Build all affordable green segments (Enter)"
            >
              <Check className="h-2.5 w-2.5" />
              Build {summary.affordableCount}
            </button>
            <button
              onClick={() => commands?.clearWallPlan()}
              className="flex items-center gap-0.5 rounded border border-amber-400/50 bg-black/45 px-1.5 py-0.5 text-[9px] font-bold text-amber-200 hover:bg-amber-900/40 cursor-pointer"
              title="Clear selection"
            >
              <Trash2 className="h-2.5 w-2.5" />
            </button>
          </div>
        </div>
      ) : wallPlanMode !== 'single' ? (
        <span className="text-[9px] text-emerald-200/80">
          {wallPlanMode === 'rect'
            ? 'Click & drag to preview perimeter walls'
            : 'Click waypoints on map to draw wall path (Enter to confirm)'}
        </span>
      ) : null}

      <button
        onClick={() => commands?.cancelBuildMode()}
        className="flex items-center gap-0.5 rounded border border-white/20 bg-black/45 px-1.5 py-0.5 text-[9px] font-bold text-[#d8ccb8] hover:text-white cursor-pointer"
        title="Cancel wall build mode (Esc)"
      >
        <X className="h-2.5 w-2.5" />
      </button>
    </div>
  );
}
