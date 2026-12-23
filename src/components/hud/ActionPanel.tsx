import {
  Box,
  Compass,
  Droplets,
  Hammer,
  Pickaxe,
  Shield,
  Sparkles,
  Swords,
  Trees,
  Wheat,
  X,
} from 'lucide-react';
import { BUILDABLE_TYPES, FACTIONS, TRAINABLE_UNIT_TYPES } from '../../config/factions';
import { useGameStore } from '../../store/gameStore';
import type { BuildingType, ResourceBundle, UnitType } from '../../types/game';

function CostPills({ cost }: { cost: ResourceBundle }) {
  return (
    <div className="mt-1 flex items-center gap-1.5 text-[9px] tabular-nums font-semibold">
      {cost.food > 0 && (
        <span className="flex items-center gap-0.5 text-amber-300">
          <Wheat className="h-2.5 w-2.5" />
          {cost.food}
        </span>
      )}
      {cost.material > 0 && (
        <span className="flex items-center gap-0.5 text-orange-300">
          <Trees className="h-2.5 w-2.5" />
          {cost.material}
        </span>
      )}
      {cost.water > 0 && (
        <span className="flex items-center gap-0.5 text-sky-300">
          <Droplets className="h-2.5 w-2.5" />
          {cost.water}
        </span>
      )}
    </div>
  );
}

const BUILDING_ICONS: Record<BuildingType, typeof Shield> = {
  hq: Shield,
  nursery: Sparkles,
  storage: Box,
  wall: Shield,
};

const UNIT_ICONS: Record<UnitType, typeof Swords> = {
  worker: Pickaxe,
  soldier: Swords,
  scout: Compass,
};

export function ActionPanel() {
  const resources = useGameStore((s) => s.resources);
  const population = useGameStore((s) => s.population);
  const maxPopulation = useGameStore((s) => s.maxPopulation);
  const selection = useGameStore((s) => s.selection);
  const buildMode = useGameStore((s) => s.buildMode);
  const commands = useGameStore((s) => s.commands);

  const faction = FACTIONS.black_ants;
  const canAfford = (cost: ResourceBundle) =>
    resources.food >= cost.food &&
    resources.material >= cost.material &&
    resources.water >= cost.water;

  const selectedProducer =
    selection.mode === 'building' &&
    selection.building &&
    selection.building.factionId === 'black_ants' &&
    selection.building.isConstructed &&
    selection.building.trainableUnits.length > 0
      ? selection.building
      : null;

  return (
    <div className="hud-panel pointer-events-auto flex flex-col gap-2 rounded-xl p-2.5">
      {/* Build Placement Active Banner */}
      {buildMode && (
        <div className="flex items-center justify-between gap-2 rounded-lg bg-emerald-500/18 border border-emerald-400/45 px-2.5 py-1 text-[11px] text-emerald-100">
          <span className="flex items-center gap-1.5 font-semibold">
            <Hammer className="h-3.5 w-3.5" />
            Placing {faction.buildings[buildMode].name} — Left-click map to build
          </span>
          <button
            onClick={() => commands?.cancelBuildMode()}
            className="flex items-center gap-0.5 rounded bg-black/35 px-1.5 py-0.5 text-[10px] hover:bg-black/55 cursor-pointer"
          >
            <X className="h-3 w-3" /> Cancel (Esc)
          </button>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2.5">
        {/* Build Colony Structures */}
        <div className="flex items-center gap-1.5">
          <span className="hidden xl:block text-[9px] uppercase tracking-widest text-[#cbbba0]/65 font-semibold px-1 [writing-mode:vertical-rl] rotate-180">
            Build
          </span>
          {BUILDABLE_TYPES.map((type) => {
            const def = faction.buildings[type];
            const Icon = BUILDING_ICONS[type];
            const affordable = canAfford(def.cost);
            const isActive = buildMode === type;
            return (
              <button
                key={type}
                onClick={() =>
                  isActive ? commands?.cancelBuildMode() : commands?.startBuildMode(type)
                }
                disabled={!affordable && !isActive}
                title={`${def.name} (${def.hotkey}): ${def.description}`}
                className={`hud-button relative flex min-w-[94px] flex-col items-start rounded-lg px-2.5 py-1.5 text-left cursor-pointer ${
                  isActive ? '!border-emerald-400 !bg-emerald-950/70' : ''
                }`}
              >
                <div className="flex w-full items-center justify-between gap-1">
                  <span className="flex items-center gap-1 text-[11px] font-bold text-amber-100">
                    <Icon className="h-3.5 w-3.5 text-amber-300" />
                    {def.name.split(' ')[0]}
                  </span>
                  <span className="rounded bg-black/45 px-1 text-[9px] font-mono text-[#cbbba0]/80">
                    {def.hotkey}
                  </span>
                </div>
                <CostPills cost={def.cost} />
              </button>
            );
          })}
        </div>

        {/* Unit Training (Shown when Player HQ or Nursery is selected) */}
        {selectedProducer && (
          <>
            <div className="h-10 w-px bg-[#857253]/35 hidden sm:block" />
            <div className="flex items-center gap-1.5">
              <span className="hidden xl:block text-[9px] uppercase tracking-widest text-sky-300/75 font-semibold px-1 [writing-mode:vertical-rl] rotate-180">
                Train
              </span>
              {TRAINABLE_UNIT_TYPES.map((unitType) => {
                const uDef = faction.units[unitType];
                const Icon = UNIT_ICONS[unitType];
                const affordable = canAfford(uDef.cost) && population < maxPopulation;
                return (
                  <button
                    key={unitType}
                    onClick={() => commands?.trainUnit(unitType)}
                    disabled={!affordable}
                    title={`Train ${uDef.name} (${uDef.hotkey}): ${uDef.description}`}
                    className="hud-button flex min-w-[88px] flex-col items-start rounded-lg px-2.5 py-1.5 text-left cursor-pointer"
                  >
                    <div className="flex w-full items-center justify-between gap-1">
                      <span className="flex items-center gap-1 text-[11px] font-bold text-sky-100">
                        <Icon className="h-3.5 w-3.5 text-sky-300" />
                        {uDef.name}
                      </span>
                      <span className="rounded bg-black/45 px-1 text-[9px] font-mono text-sky-200/80">
                        {uDef.hotkey}
                      </span>
                    </div>
                    <CostPills cost={uDef.cost} />
                  </button>
                );
              })}
            </div>
          </>
        )}
      </div>

      {/* Training Queue Bar */}
      {selectedProducer && selectedProducer.queue.length > 0 && (
        <div className="flex items-center gap-1.5 border-t border-[#857253]/25 pt-1.5">
          <span className="text-[10px] text-[#cbbba0]/70 font-medium pr-1">Queue:</span>
          {selectedProducer.queue.map((q, idx) => (
            <button
              key={`${q.unitType}-${idx}`}
              onClick={() => commands?.cancelQueueItem(idx)}
              title="Click to cancel & refund"
              className="group relative flex h-7 min-w-[54px] flex-col items-center justify-center rounded-md bg-black/45 border border-sky-400/35 px-2 text-[9px] font-bold uppercase text-sky-200 hover:border-red-400/70 cursor-pointer"
            >
              <span>{faction.units[q.unitType].name}</span>
              {idx === 0 && (
                <div className="mt-0.5 h-1 w-full overflow-hidden rounded-full bg-black/60">
                  <div
                    className="h-full bg-sky-400 transition-all duration-100"
                    style={{ width: `${Math.round(q.progress * 100)}%` }}
                  />
                </div>
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
