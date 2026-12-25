import { useState } from 'react';
import {
  AlertTriangle,
  Box,
  Compass,
  Crosshair,
  Droplets,
  Flame,
  FlaskConical,
  Hammer,
  HeartPulse,
  Layers,
  Pickaxe,
  RotateCw,
  Shield,
  ShieldPlus,
  Sparkles,
  Swords,
  Target,
  Trees,
  Wheat,
  Wrench,
} from 'lucide-react';
import {
  BUILDABLE_CATALOG_BY_CATEGORY,
  BUILDING_CATEGORIES,
  SHARED_BUILDING_CATALOG,
} from '../../config/buildings';
import { TRAP_DEFINITIONS, TRAP_TYPES } from '../../config/combatBalance';
import { OUTPOST_CATALOG, OUTPOST_TYPE_LIST } from '../../config/outposts';
import { useGameStore } from '../../store/gameStore';
import type { BuildingCategory, BuildingType, OutpostType, ResourceBundle, TrapType } from '../../types/game';

const BLDG_ICON: Partial<Record<BuildingType, typeof Shield>> = {
  hq: Shield,
  worker_den: Pickaxe,
  food_storage: Wheat,
  material_storage: Trees,
  water_collector: Droplets,
  resource_processor: Wrench,
  storage: Box,
  barracks: Swords,
  archer_nest: Target,
  heavy_den: ShieldPlus,
  scout_post: Compass,
  healing_chamber: HeartPulse,
  nursery: Sparkles,
  research_chamber: FlaskConical,
  evolution_chamber: Sparkles,
  defence_tower: Crosshair,
  guard_post: Shield,
  trap_workshop: AlertTriangle,
  spitter_mound: Flame,
  soil_wall: Shield,
  wooden_wall: Shield,
  stone_wall: ShieldPlus,
  wall: Shield,
  main_entrance: Layers,
  tunnel_entrance: Layers,
  underground_chamber: Layers,
};

const SHORT_BLDG_NAMES: Partial<Record<BuildingType, string>> = {
  soil_wall: 'Soil Wall',
  reinforced_soil_wall: 'Reinf. Soil',
  wooden_wall: 'Wood Wall',
  root_wall: 'Root Wall',
  thorn_wall: 'Thorn Wall',
  resin_wall: 'Resin Wall',
  stone_wall: 'Stone Wall',
  reinforced_stone_wall: 'Reinf. Stone',
  heavy_wall: 'Heavy Wall',
  wall_gate: 'Wood Gate',
  reinforced_gate: 'Reinf. Gate',
  resource_processor: 'Processor',
  material_storage: 'Mat. Store',
  water_collector: 'Dew Tank',
  research_chamber: 'Research',
  evolution_chamber: 'Evolution',
  underground_chamber: 'Nest Shaft',
  tunnel_entrance: 'Tunnel',
  main_entrance: 'Main Gate',
};

function CostMini({ cost }: { cost: ResourceBundle }) {
  return (
    <div className="mt-0.5 flex items-center gap-1 text-[8px] tabular-nums font-semibold">
      {cost.food > 0 && (
        <span className="flex items-center gap-0.5 text-amber-300">
          <Wheat className="h-2 w-2" />
          {cost.food}
        </span>
      )}
      {cost.material > 0 && (
        <span className="flex items-center gap-0.5 text-orange-300">
          <Trees className="h-2 w-2" />
          {cost.material}
        </span>
      )}
      {cost.water > 0 && (
        <span className="flex items-center gap-0.5 text-sky-300">
          <Droplets className="h-2 w-2" />
          {cost.water}
        </span>
      )}
    </div>
  );
}

export function BuildMenu() {
  const [category, setCategory] = useState<BuildingCategory | 'outposts'>('economy');
  const resources = useGameStore((s) => s.resources);
  const buildMode = useGameStore((s) => s.buildMode);
  const buildTrapMode = useGameStore((s) => s.buildTrapMode);
  const outpostBuildMode = useGameStore((s) => s.outpostBuildMode);
  const buildRotation = useGameStore((s) => s.buildRotation);
  const trapCount = useGameStore((s) => s.trapCount);
  const hasTrapWorkshop = useGameStore((s) => s.hasTrapWorkshop);
  const commands = useGameStore((s) => s.commands);

  const canAfford = (cost: ResourceBundle) =>
    resources.food >= cost.food &&
    resources.material >= cost.material &&
    resources.water >= cost.water;

  const list = category === 'outposts' ? [] : BUILDABLE_CATALOG_BY_CATEGORY[category];
  const selectedDef = buildMode ? SHARED_BUILDING_CATALOG[buildMode] : null;

  return (
    <div className="flex flex-col gap-1 border-l border-[#857253]/35 pl-1.5 max-w-[92vw]">
      {/* Category Tabs */}
      <div className="flex flex-wrap items-center gap-1">
        {BUILDING_CATEGORIES.map((cat) => (
          <button
            key={cat.id}
            onClick={() => setCategory(cat.id)}
            className={`rounded-md border px-1.5 py-0.5 text-[9px] font-bold cursor-pointer transition-colors ${
              category === cat.id
                ? 'border-amber-300 bg-amber-900/60 text-amber-100'
                : 'border-[#857253]/30 bg-black/35 text-[#cbbba0]/80 hover:text-amber-100'
            }`}
          >
            {cat.label}
          </button>
        ))}
        <button
          onClick={() => setCategory('outposts')}
          className={`rounded-md border px-1.5 py-0.5 text-[9px] font-bold cursor-pointer transition-colors ${
            category === 'outposts'
              ? 'border-sky-300 bg-sky-900/60 text-sky-100'
              : 'border-sky-500/35 bg-black/35 text-sky-200/80 hover:text-sky-100'
          }`}
        >
          Outposts
        </button>

        {selectedDef?.rotatable && (
          <button
            onClick={() => commands?.rotateBuildPreview()}
            title="Rotate Wall Preview (R)"
            className="hud-button ml-auto flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[9px] font-bold text-yellow-200 cursor-pointer"
          >
            <RotateCw className="h-2.5 w-2.5" />
            <span>{buildRotation}° (R)</span>
          </button>
        )}

        {category === 'walls_traps' && (
          <span className="ml-auto text-[8px] font-semibold text-lime-200/80">
            Shift+Click chains walls · Traps: {trapCount}{hasTrapWorkshop ? ' · +Re-arm' : ''}
          </span>
        )}
      </div>

      {/* Building & Trap Cards */}
      <div className="flex flex-wrap items-stretch gap-1">
        {list.map((type) => {
          const def = SHARED_BUILDING_CATALOG[type];
          const Icon = BLDG_ICON[type] ?? Hammer;
          const affordable = canAfford(def.cost);
          const isActive = buildMode === type;
          return (
            <button
              key={type}
              onClick={() => (isActive ? commands?.cancelBuildMode() : commands?.startBuildMode(type))}
              disabled={!affordable && !isActive}
              title={`${def.name} (${def.buildTime}s): ${def.description}`}
              className={`hud-button flex min-w-[78px] max-w-[116px] flex-col items-start rounded-lg px-1.5 py-1 text-left cursor-pointer ${
                isActive ? '!border-emerald-400 !bg-emerald-950/75' : ''
              }`}
            >
              <div className="flex w-full items-center justify-between gap-1">
                <span className="flex items-center gap-0.5 text-[8px] lg:text-[9px] font-bold text-amber-100 truncate">
                  <Icon className="h-2.5 w-2.5 shrink-0 text-amber-300" />
                  <span className="truncate">{SHORT_BLDG_NAMES[type] ?? def.name}</span>
                </span>
                <span className="text-[7px] font-mono text-[#cbbba0]/65">{def.buildTime}s</span>
              </div>
              <CostMini cost={def.cost} />
            </button>
          );
        })}

        {category === 'outposts' &&
          OUTPOST_TYPE_LIST.map((oType: OutpostType) => {
            const def = OUTPOST_CATALOG[oType];
            const affordable = canAfford(def.cost);
            const isActive = outpostBuildMode === oType;
            return (
              <button
                key={oType}
                onClick={() => (isActive ? commands?.cancelBuildMode() : commands?.startOutpostMode(oType))}
                disabled={!affordable && !isActive}
                title={`${def.name}: ${def.description}`}
                className={`hud-button flex min-w-[78px] max-w-[116px] flex-col items-start rounded-lg px-1.5 py-1 text-left cursor-pointer ${
                  isActive ? '!border-sky-400 !bg-sky-950/75' : '!border-sky-500/35'
                }`}
              >
                <div className="flex w-full items-center justify-between gap-1">
                  <span className="flex items-center gap-0.5 text-[8px] lg:text-[9px] font-bold text-sky-100 truncate">
                    <Compass className="h-2.5 w-2.5 shrink-0 text-sky-300" />
                    <span className="truncate">{def.shortName}</span>
                  </span>
                  <span className="text-[7px] font-mono text-sky-200/70">+{def.defenseBonusArmor}A</span>
                </div>
                <CostMini cost={def.cost} />
              </button>
            );
          })}

        {category === 'walls_traps' &&
          TRAP_TYPES.map((tType: TrapType) => {
            const def = TRAP_DEFINITIONS[tType];
            const affordable = canAfford(def.cost);
            const isActive = buildTrapMode === tType;
            return (
              <button
                key={tType}
                onClick={() => (isActive ? commands?.cancelBuildMode() : commands?.startTrapMode(tType))}
                disabled={!affordable && !isActive}
                title={`${def.name} (${def.cooldown}s cd): ${def.description}`}
                className={`hud-button flex min-w-[78px] max-w-[116px] flex-col items-start rounded-lg px-1.5 py-1 text-left cursor-pointer ${
                  isActive ? '!border-yellow-400 !bg-yellow-950/70' : '!border-amber-500/35'
                }`}
              >
                <div className="flex w-full items-center justify-between gap-1">
                  <span className="flex items-center gap-0.5 text-[8px] lg:text-[9px] font-bold text-yellow-100 truncate">
                    <AlertTriangle className="h-2.5 w-2.5 shrink-0 text-yellow-300" />
                    <span className="truncate">{def.name}</span>
                  </span>
                  <span className="text-[7px] font-mono text-yellow-200/65">{def.cooldown}s</span>
                </div>
                <CostMini cost={def.cost} />
              </button>
            );
          })}
      </div>
    </div>
  );
}
