import {
  Bomb,
  Box,
  Compass,
  Crosshair,
  Crown,
  Droplets,
  Flame,
  Hammer,
  HeartPulse,
  Lock,
  Octagon,
  Pickaxe,
  Shield,
  ShieldPlus,
  Sparkles,
  Swords,
  Trees,
  Wheat,
  X,
} from 'lucide-react';
import { BUILDABLE_TYPES, FACTIONS, TRAINABLE_UNIT_TYPES } from '../../config/factions';
import { QUEEN_EVOLUTIONS } from '../../config/queenEvolution';
import { useGameStore } from '../../store/gameStore';
import type { BuildingType, ResourceBundle, UnitType } from '../../types/game';

function CostPills({ cost }: { cost: ResourceBundle }) {
  return (
    <div className="mt-0.5 flex items-center gap-1 text-[8px] lg:text-[9px] tabular-nums font-semibold">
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
  spitter_mound: Flame,
};

const UNIT_ICONS: Record<UnitType, typeof Swords> = {
  worker: Pickaxe,
  soldier: Swords,
  scout: Compass,
  spitter: Flame,
  royal_guard: ShieldPlus,
  medic: HeartPulse,
  bomber: Bomb,
  commander: Crown,
};

export function ActionPanel() {
  const resources = useGameStore((s) => s.resources);
  const population = useGameStore((s) => s.population);
  const maxPopulation = useGameStore((s) => s.maxPopulation);
  const queen = useGameStore((s) => s.queen);
  const selection = useGameStore((s) => s.selection);
  const controlGroups = useGameStore((s) => s.controlGroups);
  const buildMenuOpen = useGameStore((s) => s.buildMenuOpen);
  const buildMode = useGameStore((s) => s.buildMode);
  const attackMoveMode = useGameStore((s) => s.attackMoveMode);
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

  const hasUnitsSelected =
    (selection.mode === 'unit' && selection.unit?.factionId === 'black_ants') ||
    selection.mode === 'multi_units';

  return (
    <div className="hud-panel pointer-events-auto flex flex-col gap-1.5 rounded-xl p-1.5 lg:p-2">
      {/* Mode Banners */}
      {(buildMode || attackMoveMode) && (
        <div
          className={`flex items-center justify-between gap-2 rounded-lg border px-2 py-0.5 text-[10px] font-semibold ${
            attackMoveMode
              ? 'bg-orange-500/20 border-orange-400/50 text-orange-100'
              : 'bg-emerald-500/18 border-emerald-400/45 text-emerald-100'
          }`}
        >
          <span className="flex items-center gap-1 truncate">
            {attackMoveMode ? <Crosshair className="h-3 w-3 shrink-0" /> : <Hammer className="h-3 w-3 shrink-0" />}
            {attackMoveMode
              ? 'Attack-Move: Left-click target'
              : `Place ${buildMode ? faction.buildings[buildMode].name : ''}`}
          </span>
          <button onClick={() => commands?.cancelBuildMode()} className="flex items-center gap-0.5 rounded bg-black/40 px-1.5 py-0.5 text-[9px] cursor-pointer">
            <X className="h-2.5 w-2.5" /> Esc
          </button>
        </div>
      )}

      {/* Primary Action Row */}
      <div className="flex flex-wrap justify-center items-center gap-1 lg:gap-1.5">
        {/* Clean Build Mode Toggle (B) */}
        <button
          onClick={() => commands?.toggleBuildMenu()}
          title="Toggle Build Menu (B): 1 Nursery · 2 Storage · 3 Wall · 4 Spitter Mound"
          className={`hud-button flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[10px] lg:text-[11px] font-bold cursor-pointer ${
            buildMenuOpen ? '!border-amber-300 !bg-amber-900/55 text-amber-100' : 'text-amber-200'
          }`}
        >
          <Hammer className="h-3.5 w-3.5 text-amber-300" />
          <span>Build</span>
          <span className="rounded bg-black/45 px-1 text-[8px] font-mono">B</span>
        </button>

        {/* Build Buttons Bar (Expanded cleanly when B Build Mode is active!) */}
        {buildMenuOpen && (
          <div className="flex flex-wrap justify-center items-center gap-1 border-l border-[#857253]/35 pl-1.5">
            {BUILDABLE_TYPES.map((type, idx) => {
              const def = faction.buildings[type];
              const Icon = BUILDING_ICONS[type];
              const affordable = canAfford(def.cost);
              const isActive = buildMode === type;
              return (
                <button
                  key={type}
                  onClick={() => (isActive ? commands?.cancelBuildMode() : commands?.startBuildMode(type))}
                  disabled={!affordable && !isActive}
                  title={`${def.name} (B -> ${idx + 1}): ${def.description}`}
                  className={`hud-button flex min-w-[54px] lg:min-w-[74px] flex-col items-start rounded-lg px-1.5 py-1 text-left cursor-pointer ${
                    isActive ? '!border-emerald-400 !bg-emerald-950/70' : ''
                  }`}
                >
                  <div className="flex w-full items-center justify-between gap-0.5">
                    <span className="flex items-center gap-0.5 text-[8px] lg:text-[10px] font-bold text-amber-100">
                      <Icon className={`h-2.5 w-2.5 lg:h-3 lg:w-3 ${type === 'spitter_mound' ? 'text-lime-300' : 'text-amber-300'}`} />
                      <span className="truncate">{type === 'spitter_mound' ? 'Turret' : def.name.split(' ')[0]}</span>
                    </span>
                    <span className="rounded bg-black/45 px-1 text-[8px] font-mono text-amber-200">{idx + 1}</span>
                  </div>
                  <CostPills cost={def.cost} />
                </button>
              );
            })}
          </div>
        )}

        {/* Unit Hatching (When HQ or Nursery selected & Build Menu closed) */}
        {selectedProducer && !buildMenuOpen && (
          <div className="flex flex-wrap justify-center items-center gap-1 border-l border-[#857253]/35 pl-1.5">
            {TRAINABLE_UNIT_TYPES.map((unitType) => {
              const uDef = faction.units[unitType];
              const Icon = UNIT_ICONS[unitType];
              const evoMods = queen.evolutionPath ? QUEEN_EVOLUTIONS[queen.evolutionPath].modifiers : null;
              const costMult =
                unitType === 'medic'
                  ? (evoMods?.medicCostMult ?? 1)
                  : unitType === 'bomber'
                    ? (evoMods?.bomberCostMult ?? 1)
                    : 1;
              const effCost: ResourceBundle =
                costMult === 1
                  ? uDef.cost
                  : {
                      food: Math.round(uDef.cost.food * costMult),
                      material: Math.round(uDef.cost.material * costMult),
                      water: Math.round(uDef.cost.water * costMult),
                    };
              const locked =
                ((unitType === 'spitter' || unitType === 'medic' || unitType === 'bomber') && queen.level < 2) ||
                (unitType === 'royal_guard' && queen.level < (uDef.minQueenLevel ?? 3));
              const affordable = !locked && queen.eggs > 0 && canAfford(effCost) && population < maxPopulation;
              const lockLabel = unitType === 'royal_guard' ? 'Queen Lv3' : 'Queen Lv2';
              const shortLabel =
                unitType === 'spitter'
                  ? 'Spitter'
                  : unitType === 'royal_guard'
                    ? 'Guard'
                    : unitType === 'medic'
                      ? 'Medic'
                      : unitType === 'bomber'
                        ? 'Bomber'
                        : uDef.name;
              return (
                <button
                  key={unitType}
                  onClick={() => (locked ? commands?.upgradeQueen() : commands?.trainUnit(unitType))}
                  disabled={!locked && !affordable}
                  title={locked ? `${uDef.name} requires ${lockLabel}` : `Hatch ${uDef.name} (${uDef.hotkey}) — ${uDef.description}`}
                  className={`hud-button flex min-w-[40px] md:min-w-[52px] lg:min-w-[60px] flex-col items-start rounded-lg px-1 py-0.5 md:px-1.5 md:py-1 text-left cursor-pointer ${
                    locked ? '!opacity-65 !border-amber-500/35' : ''
                  }`}
                >
                  <div className="flex w-full items-center justify-between gap-0.5">
                    <span className="flex items-center gap-0.5 text-[8px] lg:text-[9px] font-bold text-sky-100">
                      {locked ? (
                        <Lock className="h-2.5 w-2.5 text-amber-300" />
                      ) : (
                        <Icon
                          className={`h-2.5 w-2.5 lg:h-3 lg:w-3 ${
                            unitType === 'spitter'
                              ? 'text-lime-300'
                              : unitType === 'royal_guard'
                                ? 'text-amber-300'
                                : unitType === 'medic'
                                  ? 'text-yellow-300'
                                  : unitType === 'bomber'
                                    ? 'text-orange-400'
                                    : 'text-sky-300'
                          }`}
                        />
                      )}
                      <span>{shortLabel}</span>
                    </span>
                    <span className="rounded bg-black/45 px-1 text-[8px] font-mono text-sky-200/80">{uDef.hotkey}</span>
                  </div>
                  {locked ? (
                    <div className="mt-0.5 text-[8px] font-semibold text-amber-300">{lockLabel}</div>
                  ) : (
                    <CostPills cost={effCost} />
                  )}
                </button>
              );
            })}
          </div>
        )}

        {/* Tactical Commands when units selected */}
        {hasUnitsSelected && !buildMenuOpen && (
          <div className="flex items-center gap-1 border-l border-[#857253]/35 pl-1.5">
            <button
              onClick={() => commands?.startAttackMoveMode()}
              title="Attack-Move (K + Left-Click)"
              className={`hud-button flex items-center gap-1 rounded-lg px-2 py-1.5 text-[10px] font-bold text-orange-200 cursor-pointer ${
                attackMoveMode ? '!border-orange-400 !bg-orange-950/70' : ''
              }`}
            >
              <Crosshair className="h-3.5 w-3.5" />
              <span className="hidden lg:inline">A-Move</span>
              <span className="rounded bg-black/45 px-1 text-[8px] font-mono">K</span>
            </button>
            <button
              onClick={() => commands?.setSquadOrder('hold')}
              title="Squad Hold Position (H)"
              className="hud-button flex items-center gap-1 rounded-lg px-2 py-1.5 text-[10px] font-bold text-amber-100 cursor-pointer"
            >
              <Octagon className="h-3.5 w-3.5 text-red-300" />
              <span className="hidden lg:inline">Hold</span>
              <span className="rounded bg-black/45 px-1 text-[8px] font-mono">H</span>
            </button>
          </div>
        )}
      </div>

      {/* Training Queue & Control Groups */}
      {((selectedProducer && selectedProducer.queue.length > 0) ||
        Object.values(controlGroups).some((n) => n > 0)) && (
        <div className="flex items-center justify-between gap-2 border-t border-[#857253]/25 pt-1">
          <div className="flex items-center gap-1 overflow-x-auto">
            {selectedProducer && selectedProducer.queue.length > 0 && (
              <>
                <span className="text-[9px] text-[#cbbba0]/70 font-medium">Queue:</span>
                {selectedProducer.queue.map((q, idx) => (
                  <button
                    key={`${q.unitType}-${idx}`}
                    onClick={() => commands?.cancelQueueItem(idx)}
                    title="Click to cancel & refund resource + Egg"
                    className="flex h-6 min-w-[46px] flex-col items-center justify-center rounded bg-black/45 border border-sky-400/35 px-1.5 text-[8px] font-bold uppercase text-sky-200 hover:border-red-400/70 cursor-pointer"
                  >
                    <span>{faction.units[q.unitType].name.replace('Acid ', '').replace('Royal ', '')}</span>
                    {idx === 0 && (
                      <div className="mt-0.5 h-0.5 w-full overflow-hidden rounded-full bg-black/60">
                        <div className="h-full bg-sky-400 transition-all duration-100" style={{ width: `${Math.round(q.progress * 100)}%` }} />
                      </div>
                    )}
                  </button>
                ))}
              </>
            )}
          </div>
          <div className="flex items-center gap-1">
            {[1, 2, 3, 4].map((grp) => {
              const count = controlGroups[grp] ?? 0;
              if (count === 0) return null;
              return (
                <button
                  key={grp}
                  onClick={() => commands?.selectControlGroup(grp)}
                  className="hud-button flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[9px] font-mono font-bold text-sky-200 cursor-pointer"
                >
                  <span>{grp}</span>
                  <span className="text-[8px] text-[#cbbba0]/75">({count})</span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
