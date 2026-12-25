import {
  ArrowUpCircle,
  Crown,
  Droplets,
  Egg,
  Heart,
  Layers,
  Sparkles,
  Wheat,
} from 'lucide-react';
import { QUEEN_EVOLUTIONS } from '../../config/queenEvolution';
import { WORKER_PRIORITIES } from '../../config/foodEcosystem';
import { useGameStore } from '../../store/gameStore';

export function QueenWidget() {
  const queen = useGameStore((s) => s.queen);
  const workerPriority = useGameStore((s) => s.workerPriority);
  const commands = useGameStore((s) => s.commands);

  const isMax = queen.level >= queen.maxLevel;
  const hungerColor = queen.starving
    ? 'bg-red-500'
    : queen.hunger < 55
      ? 'bg-amber-400'
      : 'bg-emerald-400';

  return (
    <div
      title="Economic Victory: Reach Queen Lv.5 + hold 1500 Food / 1200 Material / 1000 Water for 30s"
      className={`hud-panel pointer-events-auto flex flex-col gap-1 rounded-xl p-1.5 lg:p-2 w-[166px] lg:w-[200px] ${
        queen.starving ? '!border-red-400/80' : ''
      }`}
    >
      <div className="flex items-center justify-between text-[10px] font-bold">
        <span className="flex items-center gap-1 text-amber-200">
          <Crown className="h-3.5 w-3.5 text-yellow-300" />
          <span>Queen Lv.{queen.level}</span>
        </span>
        <span className="flex items-center gap-1 text-amber-100 tabular-nums" title="Eggs ready to hatch into units">
          <Egg className="h-3 w-3 text-yellow-200" />
          {queen.eggs}/{queen.maxEggs}
        </span>
      </div>

      {/* Hunger Meter */}
      <div title={`Queen Hunger: ${queen.hunger}% (Upkeep: ${queen.foodUpkeepPerMin}/m)`}>
        <div className="flex items-center justify-between text-[8px] lg:text-[9px] text-[#d8ccb8]/80">
          <span className="flex items-center gap-0.5">
            <Heart className={`h-2.5 w-2.5 ${queen.starving ? 'text-red-400' : 'text-emerald-400'}`} />
            {queen.starving ? 'STARVING' : 'Hunger'}
          </span>
          <span className="tabular-nums font-semibold">{queen.hunger}%</span>
        </div>
        <div className="mt-0.5 h-1.5 w-full overflow-hidden rounded-full bg-black/55">
          <div className={`h-full rounded-full transition-all duration-150 ${hungerColor}`} style={{ width: `${queen.hunger}%` }} />
        </div>
      </div>

      {/* Queen Evolution Path Badge or Prompt */}
      {queen.evolutionPath ? (
        <div
          className="rounded border px-1.5 py-0.5 text-center text-[8px] font-bold uppercase tracking-wide"
          style={{
            borderColor: `${QUEEN_EVOLUTIONS[queen.evolutionPath].color}88`,
            backgroundColor: `${QUEEN_EVOLUTIONS[queen.evolutionPath].color}22`,
            color: '#fef3c7',
          }}
          title={QUEEN_EVOLUTIONS[queen.evolutionPath].perks.join('\n')}
        >
          {QUEEN_EVOLUTIONS[queen.evolutionPath].name} · {QUEEN_EVOLUTIONS[queen.evolutionPath].subtitle}
        </div>
      ) : queen.level >= 2 ? (
        <button
          onClick={() => commands?.toggleEvolutionModal()}
          className="raid-pulse hud-button flex items-center justify-center gap-1 rounded-md !border-amber-300/80 !bg-amber-900/50 py-0.5 text-[8px] font-bold uppercase text-amber-100 cursor-pointer"
        >
          <Sparkles className="h-2.5 w-2.5 text-yellow-300" />
          <span>Choose Evolution Path!</span>
        </button>
      ) : null}

      {/* Egg Incubation Progress */}
      <div className="h-1 w-full overflow-hidden rounded-full bg-black/50" title={`Next egg in ${Math.ceil(queen.eggInterval * (1 - queen.eggProgress))}s`}>
        <div className="h-full rounded-full bg-yellow-300/90 transition-all duration-150" style={{ width: `${Math.round(queen.eggProgress * 100)}%` }} />
      </div>

      {queen.lowProtein && !queen.starving && (
        <div className="rounded bg-amber-500/20 border border-amber-400/55 px-1.5 py-0.5 text-center text-[8px] font-bold text-amber-200">
          Low Protein · Hunt/Fight (-35% Eggs)
        </div>
      )}

      {/* Autonomous Worker Priority Selector */}
      <div className="grid grid-cols-7 gap-0.5 border-t border-[#857253]/25 pt-1">
        {WORKER_PRIORITIES.map((p) => (
          <button
            key={p.id}
            onClick={(e) => {
              e.currentTarget.blur();
              commands?.setWorkerPriority(p.id);
            }}
            title={`${p.label}: ${p.desc}`}
            className={`rounded px-0.5 py-0.5 text-center text-[6.5px] lg:text-[7.5px] font-bold cursor-pointer outline-none ${
              workerPriority === p.id
                ? p.id === 'explore' || p.id === 'defend'
                  ? 'bg-sky-500/35 text-sky-100 border border-sky-400/60'
                  : 'bg-emerald-500/35 text-emerald-100 border border-emerald-400/60'
                : 'bg-black/30 text-[#cbbba0]/70 hover:text-amber-100'
            }`}
          >
            {p.short}
          </button>
        ))}
      </div>

      {/* Feed / Level Up Queen (L) + Underground Nest shortcut */}
      <div className="flex items-center gap-1">
        {!isMax && queen.nextUpgradeCost ? (
          <button
            onClick={() => commands?.upgradeQueen()}
            disabled={!queen.canUpgrade}
            title="Level Up Queen (L): faster egg laying, larger egg cap, unlocks Spitter/Medic/Bomber & Evolution (Lv2) & Royal Guard (Lv3)"
            className="hud-button flex flex-1 items-center justify-between gap-1 rounded-md px-1.5 py-1 text-[9px] font-bold text-amber-100 cursor-pointer"
          >
            <span className="flex items-center gap-0.5">
              <ArrowUpCircle className="h-3 w-3 text-emerald-300" />
              <span>Lv.{queen.level + 1} (L)</span>
            </span>
            <span className="flex items-center gap-1 tabular-nums text-[8px]">
              <span className="flex items-center text-amber-300">
                <Wheat className="h-2.5 w-2.5" />
                {queen.nextUpgradeCost.food}
              </span>
              <span className="flex items-center text-sky-300">
                <Droplets className="h-2.5 w-2.5" />
                {queen.nextUpgradeCost.water}
              </span>
            </span>
          </button>
        ) : (
          <div className="flex-1 rounded-md bg-amber-500/15 border border-amber-400/35 py-0.5 text-center text-[9px] font-bold text-amber-200">
            Apex Queen
          </div>
        )}
        <button
          onClick={() => commands?.toggleUnderground()}
          title="Open Underground Nest & Fungus Gardens (` or Backspace)"
          className="hud-button flex items-center justify-center rounded-md px-1.5 py-1 text-amber-200 cursor-pointer"
        >
          <Layers className="h-3 w-3 text-amber-300" />
        </button>
      </div>
    </div>
  );
}
