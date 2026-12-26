import { useState } from 'react';
import {
  AlertTriangle,
  ArrowUpCircle,
  Bomb,
  Bug,
  Compass,
  Crosshair,
  Crown,
  Droplets,
  Flame,
  FlaskConical,
  Gauge,
  Hammer,
  Heart,
  HeartPulse,
  Layers,
  Leaf,
  Pickaxe,
  Shield,
  ShieldAlert,
  ShieldPlus,
  Sparkles,
  Swords,
  Target,
  Trash2,
  Trees,
  Wheat,
  Wrench,
} from 'lucide-react';
import { FACTIONS } from '../../config/factions';
import { WALL_EQUIPMENT_CATALOG, WALL_EQUIPMENT_LIST } from '../../config/fortifications';
import { useGameStore } from '../../store/gameStore';
import type { BiomeEffectModifiers, ScoutRole, UnitState } from '../../types/game';

const SCOUT_ROLES: Array<{ id: ScoutRole; label: string }> = [
  { id: 'recon', label: 'Recon' },
  { id: 'patrol', label: 'Patrol' },
  { id: 'outpost', label: 'Outpost' },
  { id: 'sabotage', label: 'Sabotage' },
  { id: 'war', label: 'War' },
];

const STATE_LABELS: Record<UnitState, string> = {
  idle: 'Idle',
  moving: 'Moving',
  searching: 'Searching',
  gathering: 'Gathering',
  returning: 'Returning',
  building: 'Building',
  attacking: 'In Combat',
  chasing: 'Pursuing',
  defending: 'Defending',
  patrolling: 'Patrolling',
  retreating: 'Retreating',
  following: 'Following',
  dead: 'Dead',
};

function BiomeBadge({ biome }: { biome: BiomeEffectModifiers }) {
  const isHome = biome.relation === 'home';
  const isEnemy = biome.relation === 'enemy';
  const classes = isHome
    ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
    : isEnemy
      ? 'bg-red-500/20 border-red-400/50 text-red-200'
      : 'bg-[#5c5346]/30 border-[#857253]/40 text-[#d8ccb8]';

  return (
    <div className={`inline-flex max-w-full items-center gap-1 rounded-lg border px-1.5 py-0.5 text-[9px] lg:text-[10px] font-semibold ${classes}`}>
      {isHome ? (
        <Sparkles className="h-2.5 w-2.5 lg:h-3 lg:w-3 shrink-0" />
      ) : isEnemy ? (
        <AlertTriangle className="h-2.5 w-2.5 lg:h-3 lg:w-3 shrink-0" />
      ) : (
        <Leaf className="h-2.5 w-2.5 lg:h-3 lg:w-3 shrink-0" />
      )}
      <span className="truncate">
        {biome.biomeName}: <span className="opacity-95">{biome.shortLabel}</span>
      </span>
    </div>
  );
}

export function SelectionInspector() {
  const selection = useGameStore((s) => s.selection);
  const commands = useGameStore((s) => s.commands);
  const [confirmDemolishId, setConfirmDemolishId] = useState<number | null>(null);

  if (selection.mode === 'none') {
    return (
      <div className="hud-panel pointer-events-auto hidden md:flex w-[195px] lg:w-[270px] flex-col justify-between rounded-xl p-2.5 lg:p-3.5 text-[11px] text-[#cbbba0]/75">
        <div className="flex items-center gap-1.5 font-semibold text-amber-200/85">
          <Compass className="h-3.5 w-3.5" />
          <span>No Selection</span>
        </div>
        <p className="mt-1 text-[10px] leading-snug text-[#cbbba0]/70">
          Drag-box prioritizes army. Double-click unit for same type. Send Scouts into Fog!
        </p>
      </div>
    );
  }

  if (selection.mode === 'unit' && selection.unit) {
    const u = selection.unit;
    const hpPct = Math.max(0, Math.min(100, (u.hp / Math.max(1, u.maxHp)) * 100));
    const isPlayer = u.factionId === 'black_ants';
    const Icon =
      u.unitType === 'commander'
        ? Crown
        : u.unitType === 'royal_guard' || u.unitType === 'tank'
          ? ShieldPlus
          : u.unitType === 'archer'
            ? Target
            : u.unitType === 'assassin'
              ? Crosshair
              : u.unitType === 'siege_beetle'
                ? Shield
                : u.unitType === 'medic'
                  ? HeartPulse
                  : u.unitType === 'bomber'
                    ? Bomb
                    : u.unitType === 'soldier'
                      ? Swords
                      : u.unitType === 'scout'
                        ? Compass
                        : u.unitType === 'spitter'
                          ? Flame
                          : Pickaxe;
    const fColor = FACTIONS[u.factionId].palette.accent;

    return (
      <div className="hud-panel pointer-events-auto w-[158px] lg:w-[275px] rounded-xl p-2 lg:p-3 text-xs">
        <div className="flex items-start justify-between gap-1.5">
          <div className="flex items-center gap-2 min-w-0">
            <div
              className="flex h-8 w-8 lg:h-9 lg:w-9 shrink-0 items-center justify-center rounded-lg border"
              style={{
                backgroundColor: `${fColor}28`,
                borderColor: `${fColor}80`,
                color: '#f5f0e6',
              }}
            >
              <Icon className="h-4 w-4 lg:h-5 lg:w-5" />
            </div>
            <div className="min-w-0">
              <div className="truncate text-[11px] lg:text-xs font-bold text-amber-100 leading-tight">{u.name}</div>
              <div className="text-[9px] lg:text-[10px] uppercase tracking-wider text-[#cbbba0]/75">
                {STATE_LABELS[u.state]}
              </div>
            </div>
          </div>
          {!isPlayer && (
            <span className="shrink-0 rounded bg-red-500/20 border border-red-400/40 px-1 py-0.5 text-[8px] font-bold uppercase text-red-200">
              AI
            </span>
          )}
        </div>

        <div className="mt-2">
          <div className="flex items-center justify-between text-[9px] lg:text-[10px] text-[#e6dac6]">
            <span className="flex items-center gap-1">
              <Heart className="h-2.5 w-2.5 text-emerald-400" /> HP
            </span>
            <span className="tabular-nums font-semibold">
              {u.hp}/{u.maxHp}
            </span>
          </div>
          <div className="mt-0.5 h-1.5 lg:h-2 overflow-hidden rounded-full bg-black/55">
            <div
              className="h-full rounded-full transition-all duration-100"
              style={{ width: `${hpPct}%`, backgroundColor: isPlayer ? '#34d399' : fColor }}
            />
          </div>
        </div>

        <div className="mt-2 grid grid-cols-3 gap-1 text-[9px] lg:text-[10px]">
          <div className="rounded-md bg-black/35 border border-[#857253]/25 px-1 py-0.5 text-center">
            <div className="text-[#cbbba0]/65 flex items-center justify-center gap-0.5">
              <Swords className="h-2.5 w-2.5 text-amber-300" /> ATK
            </div>
            <div className="font-bold text-amber-100 tabular-nums">{u.effectiveAttack}</div>
          </div>
          <div className="rounded-md bg-black/35 border border-[#857253]/25 px-1 py-0.5 text-center">
            <div className="text-[#cbbba0]/65 flex items-center justify-center gap-0.5">
              <Shield className="h-2.5 w-2.5 text-sky-300" /> ARM
            </div>
            <div className="font-bold text-amber-100 tabular-nums">
              {u.armor}
              {u.damageReductionPct > 0 && <span className="text-emerald-300">+{u.damageReductionPct}%</span>}
            </div>
          </div>
          <div className="rounded-md bg-black/35 border border-[#857253]/25 px-1 py-0.5 text-center">
            <div className="text-[#cbbba0]/65 flex items-center justify-center gap-0.5">
              <Gauge className="h-2.5 w-2.5 text-emerald-300" /> SPD
            </div>
            <div className={`font-bold tabular-nums ${u.isWebbed ? 'text-purple-300' : u.effectiveSpeed > u.speed ? 'text-emerald-300' : u.effectiveSpeed < u.speed ? 'text-red-300' : 'text-amber-100'}`}>
              {u.effectiveSpeed}
            </div>
          </div>
        </div>

        {(u.isBurning || u.isWebbed || u.isAcidShredded) && (
          <div className="mt-1.5 flex flex-wrap gap-1">
            {u.isBurning && (
              <span className="inline-flex items-center gap-0.5 rounded bg-orange-500/20 border border-orange-400/45 px-1.5 py-0.5 text-[9px] font-bold text-orange-200">
                <Flame className="h-2.5 w-2.5" /> Venom Burn
              </span>
            )}
            {u.isWebbed && (
              <span className="inline-flex items-center gap-0.5 rounded bg-purple-500/25 border border-purple-400/50 px-1.5 py-0.5 text-[9px] font-bold text-purple-200">
                Webbed (-45% SPD)
              </span>
            )}
            {u.isAcidShredded && (
              <span className="inline-flex items-center gap-0.5 rounded bg-lime-500/22 border border-lime-400/45 px-1.5 py-0.5 text-[9px] font-bold text-lime-200">
                Armor Shredded
              </span>
            )}
          </div>
        )}

        {u.canGather && u.carryingAmount > 0 && u.carryingType && (
          <div className="mt-1.5 flex items-center justify-between rounded bg-amber-500/12 border border-amber-400/30 px-1.5 py-0.5 text-[9px] text-amber-200">
            <span className="capitalize">{u.carryingType}</span>
            <span className="font-bold tabular-nums">
              {u.carryingAmount}/{u.carryCapacity}
            </span>
          </div>
        )}

        {isPlayer && u.unitType === 'scout' && (
          <div className="mt-1.5">
            <div className="text-[8px] font-bold uppercase tracking-wider text-sky-300/85 mb-0.5">Scout Role</div>
            <div className="flex flex-wrap gap-1">
              {SCOUT_ROLES.map((sr) => (
                <button
                  key={sr.id}
                  onClick={() => commands?.setScoutRole(sr.id)}
                  className={`rounded border px-1.5 py-0.5 text-[8px] font-bold cursor-pointer ${
                    u.scoutRole === sr.id
                      ? 'border-sky-300 bg-sky-800/70 text-sky-100'
                      : 'border-[#857253]/30 bg-black/35 text-[#cbbba0]/80 hover:text-amber-100'
                  }`}
                >
                  {sr.label}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="mt-1.5">
          <BiomeBadge biome={u.biome} />
        </div>
      </div>
    );
  }

  if (selection.mode === 'multi_units' && selection.multiUnits) {
    const m = selection.multiUnits;
    return (
      <div className="hud-panel pointer-events-auto w-[158px] lg:w-[275px] rounded-xl p-2 lg:p-3 text-xs">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5 font-bold text-[11px] lg:text-xs text-amber-100">
            <Bug className="h-3.5 w-3.5 text-sky-300" />
            <span>{m.total} Selected</span>
          </div>
          <span className="text-[9px] text-emerald-300 tabular-nums font-semibold">
            {Math.round(m.avgHpPct * 100)}% HP
          </span>
        </div>

        <div className="mt-1.5 flex flex-wrap gap-1">
          {m.groups.map((grp) => (
            <span key={grp.unitType} className="rounded bg-black/40 border border-[#857253]/35 px-1.5 py-0.5 text-[9px] font-semibold text-amber-100">
              {grp.count}× {grp.name}
            </span>
          ))}
        </div>

        <div className="mt-1.5 hidden lg:grid grid-cols-6 gap-1">
          {m.units.map((u) => {
            const UnitIcon =
              u.unitType === 'commander'
                ? Crown
                : u.unitType === 'royal_guard' || u.unitType === 'tank'
                  ? ShieldPlus
                  : u.unitType === 'archer'
                    ? Target
                    : u.unitType === 'assassin'
                      ? Crosshair
                      : u.unitType === 'siege_beetle'
                        ? Shield
                        : u.unitType === 'medic'
                          ? HeartPulse
                          : u.unitType === 'bomber'
                            ? Bomb
                            : u.unitType === 'soldier'
                              ? Swords
                              : u.unitType === 'scout'
                                ? Compass
                                : u.unitType === 'spitter'
                                  ? Flame
                                  : Pickaxe;
            return (
              <button
                key={u.id}
                onClick={() => commands?.selectUnitById(u.id)}
                title={`${FACTIONS.black_ants.units[u.unitType].name} (${Math.round(u.hpPct * 100)}% HP)`}
                className="hud-button relative flex h-7 flex-col items-center justify-center rounded cursor-pointer"
              >
                <UnitIcon
                  className={`h-3 w-3 ${
                    u.unitType === 'spitter'
                      ? 'text-lime-300'
                      : u.unitType === 'scout'
                        ? 'text-sky-300'
                        : u.unitType === 'soldier'
                          ? 'text-amber-200'
                          : 'text-emerald-200'
                  }`}
                />
                <div className="mt-0.5 h-1 w-5 overflow-hidden rounded-full bg-black/60">
                  <div className="h-full bg-emerald-400" style={{ width: `${Math.round(u.hpPct * 100)}%` }} />
                </div>
              </button>
            );
          })}
        </div>

        <div className="mt-1.5">
          <BiomeBadge biome={m.dominantBiome} />
        </div>
      </div>
    );
  }

  if (selection.mode === 'building' && selection.building) {
    const b = selection.building;
    const hpPct = Math.max(0, Math.min(100, (b.hp / Math.max(1, b.maxHp)) * 100));
    const isPlayer = b.factionId === 'black_ants';
    const fColor = FACTIONS[b.factionId].palette.accent;

    return (
      <div className="hud-panel pointer-events-auto w-[158px] lg:w-[275px] rounded-xl p-2 lg:p-3 text-xs">
        <div className="flex items-start justify-between gap-1.5">
          <div className="flex items-center gap-2 min-w-0">
            <div
              className="flex h-8 w-8 lg:h-9 lg:w-9 shrink-0 items-center justify-center rounded-lg border"
              style={{ backgroundColor: `${fColor}28`, borderColor: `${fColor}80`, color: '#f5f0e6' }}
            >
              {b.isConstructed ? <Shield className="h-4 w-4 lg:h-5 lg:w-5" /> : <Hammer className="h-4 w-4 lg:h-5 lg:w-5" />}
            </div>
            <div className="min-w-0">
              <div className="truncate text-[11px] lg:text-xs font-bold text-amber-100 leading-tight" title={b.name}>
                {b.name}
              </div>
              <div className="flex flex-wrap items-center gap-1 text-[9px] lg:text-[10px] text-[#cbbba0]/75">
                <span className="font-bold text-amber-300/95">Lv.{b.level}/{b.maxLevel}</span>
                <span>·</span>
                <span className="capitalize">{b.category.replace('_', '/')}</span>
                <span>·</span>
                <span className={b.operationalState === 'operational' ? 'text-emerald-300' : b.operationalState === 'damaged' ? 'text-red-300' : 'text-amber-300'}>
                  {!b.isConstructed
                    ? `Building (${Math.round(b.buildProgress * 100)}%)`
                    : b.operationalState}
                </span>
              </div>
            </div>
          </div>
          {!isPlayer && (
            <span className="shrink-0 rounded bg-red-500/20 border border-red-400/40 px-1 py-0.5 text-[8px] font-bold uppercase text-red-200">
              AI
            </span>
          )}
        </div>

        <div className="mt-2">
          <div className="flex items-center justify-between text-[9px] lg:text-[10px] text-[#e6dac6]">
            <span className="flex items-center gap-1">
              <ShieldAlert className="h-2.5 w-2.5 text-sky-300" /> HP
            </span>
            <span className="tabular-nums font-semibold">
              {b.hp}/{b.maxHp}
            </span>
          </div>
          <div className="mt-0.5 h-1.5 lg:h-2 overflow-hidden rounded-full bg-black/55">
            <div className="h-full rounded-full" style={{ width: `${hpPct}%`, backgroundColor: isPlayer ? '#38bdf8' : fColor }} />
          </div>
        </div>

        <div className="mt-1.5 flex items-center justify-between text-[9px] lg:text-[10px] text-[#cbbba0]/80">
          <span>
            Armor <strong className="text-amber-100">{b.armor}</strong>
            {b.damageReductionPct > 0 && <span className="text-emerald-300"> +{b.damageReductionPct}%</span>}
            {b.hasTurret && <span className="text-lime-300"> · ATK {b.attackDamage}</span>}
          </span>
          {isPlayer && (
            <span className="text-[8px] lg:text-[9px] text-[#cbbba0]/70">
              {!b.isConstructed
                ? `${b.assignedWorkers} builder(s)`
                : b.buildingType === 'guard_post'
                  ? `${b.assignedGuards} guard(s)`
                  : b.trainableUnits.length > 0
                    ? `Train ${Math.round(b.trainSpeedMult * 100)}%`
                    : ''}
            </span>
          )}
        </div>

        {/* Building Actions: Upgrade, Repair, Demolish, Guard Assignment & Shortcuts */}
        {isPlayer && (
          <div className="mt-1.5 flex flex-wrap gap-1">
            {b.isConstructed && b.level < b.maxLevel && (
              <button
                onClick={() => commands?.upgradeSelectedBuilding()}
                disabled={!b.canUpgrade}
                title={`Upgrade to Lv.${b.level + 1}: ${b.upgradeCost.food}F / ${b.upgradeCost.material}M / ${b.upgradeCost.water}W`}
                className="hud-button flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[9px] font-bold text-amber-200 cursor-pointer"
              >
                <ArrowUpCircle className="h-2.5 w-2.5 text-emerald-300" />
                Up Lv.{b.level + 1}
              </button>
            )}
            {b.isConstructed && b.hp < b.maxHp && (
              <button
                onClick={() => commands?.repairSelectedBuilding()}
                disabled={!b.canRepair}
                title={`Repair full HP (${b.repairCost} Material)`}
                className="hud-button flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[9px] font-bold text-sky-200 cursor-pointer"
              >
                <Wrench className="h-2.5 w-2.5" />
                {b.repairCost}M
              </button>
            )}
            {b.buildingType === 'guard_post' && b.isConstructed && (
              <button
                onClick={() => commands?.assignGuardsToSelectedPost()}
                className="hud-button flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[9px] font-bold text-sky-200 cursor-pointer"
              >
                <ShieldPlus className="h-2.5 w-2.5" />
                Guards
              </button>
            )}
            {b.wallMask !== undefined && b.isConstructed && (
              <div className="w-full mt-0.5 border-t border-[#857253]/25 pt-1">
                <div className="flex items-center justify-between text-[8px] uppercase tracking-wider text-amber-200/85 mb-0.5">
                  <span>Wall Equipment</span>
                  {b.mountedEquipment && (
                    <span className="text-lime-300 font-bold">{WALL_EQUIPMENT_CATALOG[b.mountedEquipment].shortName} Lv.{b.equipmentLevel ?? 1}</span>
                  )}
                </div>
                <div className="flex flex-wrap gap-1">
                  {WALL_EQUIPMENT_LIST.map((eqId) => {
                    const eq = WALL_EQUIPMENT_CATALOG[eqId];
                    const active = b.mountedEquipment === eqId;
                    return (
                      <button
                        key={eqId}
                        onClick={() => commands?.mountWallEquipment(eqId)}
                        title={`${eq.name}: ${eq.description} (${eq.cost.food}F/${eq.cost.material}M/${eq.cost.water}W)`}
                        className={`rounded border px-1.5 py-0.5 text-[8px] font-bold cursor-pointer ${
                          active
                            ? 'border-lime-300 bg-lime-900/60 text-lime-100'
                            : 'border-[#857253]/35 bg-black/40 text-amber-100/90 hover:border-amber-300'
                        }`}
                      >
                        {eq.shortName}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
            {b.buildingType === 'research_chamber' && b.isConstructed && (
              <button
                onClick={() => commands?.toggleTechPanel()}
                className="hud-button flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[9px] font-bold text-lime-200 cursor-pointer"
              >
                <FlaskConical className="h-2.5 w-2.5" />
                Tech
              </button>
            )}
            {b.buildingType === 'evolution_chamber' && b.isConstructed && (
              <button
                onClick={() => commands?.toggleEvolutionModal()}
                className="hud-button flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[9px] font-bold text-purple-200 cursor-pointer"
              >
                <Sparkles className="h-2.5 w-2.5" />
                Evolve
              </button>
            )}
            {(b.buildingType === 'main_entrance' ||
              b.buildingType === 'tunnel_entrance' ||
              b.buildingType === 'underground_chamber') &&
              b.isConstructed && (
                <button
                  onClick={() => commands?.toggleUnderground()}
                  className="hud-button flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[9px] font-bold text-amber-200 cursor-pointer"
                >
                  <Layers className="h-2.5 w-2.5" />
                  Nest
                </button>
              )}
            {!b.isHQ && (
              confirmDemolishId === b.id ? (
                <button
                  onClick={() => {
                    commands?.demolishSelectedBuilding();
                    setConfirmDemolishId(null);
                  }}
                  className="ml-auto rounded border border-red-400 bg-red-900/75 px-1.5 py-0.5 text-[9px] font-bold text-red-100 cursor-pointer"
                >
                  Confirm?
                </button>
              ) : (
                <button
                  onClick={() => setConfirmDemolishId(b.id)}
                  title="Demolish structure (50% resource refund)"
                  className="hud-button ml-auto flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[9px] font-bold text-red-300 hover:!border-red-400/70 cursor-pointer"
                >
                  <Trash2 className="h-2.5 w-2.5" />
                </button>
              )
            )}
          </div>
        )}

        <div className="mt-1.5">
          <BiomeBadge biome={b.biome} />
        </div>
      </div>
    );
  }

  if (selection.mode === 'resource' && selection.resource) {
    const r = selection.resource;
    const pct = Math.max(0, Math.min(100, (r.amount / Math.max(1, r.maxAmount)) * 100));
    const Icon = r.resourceType === 'food' ? Wheat : r.resourceType === 'material' ? Trees : Droplets;
    const color = r.resourceType === 'food' ? 'text-amber-300' : r.resourceType === 'material' ? 'text-orange-300' : 'text-sky-300';
    const barColor = r.resourceType === 'food' ? 'bg-amber-400' : r.resourceType === 'material' ? 'bg-orange-400' : 'bg-sky-400';

    return (
      <div className="hud-panel pointer-events-auto w-[195px] lg:w-[250px] rounded-xl p-2.5 lg:p-3 text-xs">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-black/40 border border-[#857253]/40">
            <Icon className={`h-4 w-4 ${color}`} />
          </div>
          <div>
            <div className="text-[11px] font-bold text-amber-100">{r.name}</div>
            <div className="text-[9px] text-[#cbbba0]/70">
              {r.biomeName}
              {r.nutrition && r.resourceType === 'food' && (
                <span className={r.nutrition === 'protein' ? 'text-rose-300 font-semibold' : 'text-yellow-300 font-semibold'}>
                  {' '}· {r.nutrition === 'protein' ? 'Protein' : 'Energy'}
                </span>
              )}
              {r.regenRatePerSec ? ` · +${r.regenRatePerSec}/s` : ''}
            </div>
          </div>
        </div>
        <div className="mt-2 flex items-center justify-between text-[10px]">
          <span className="text-[#cbbba0]/75 capitalize">
            {r.state === 'depleted'
              ? `Depleted (${r.regenDelayRemaining}s)`
              : r.state === 'regenerating'
                ? `Regrowing (${Math.round(r.regenProgress * 100)}%)`
                : r.state}
          </span>
          <span className="font-bold text-amber-100 tabular-nums">
            {r.amount}/{r.maxAmount}
          </span>
        </div>
        <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-black/55">
          <div
            className={`h-full rounded-full ${r.state === 'regenerating' ? 'bg-emerald-400' : r.state === 'depleted' ? 'bg-neutral-500' : barColor}`}
            style={{ width: `${r.state === 'depleted' ? Math.round(r.regenProgress * 100) : pct}%` }}
          />
        </div>
      </div>
    );
  }

  return null;
}
