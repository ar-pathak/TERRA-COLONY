import { RotateCcw, Skull, Trophy } from 'lucide-react';
import { useGameStore } from '../../store/gameStore';

function formatDuration(sec: number): string {
  const s = Math.floor(Math.max(0, sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}m ${String(r).padStart(2, '0')}s`;
}

export function VictoryModal() {
  const matchStatus = useGameStore((s) => s.matchStatus);
  const stats = useGameStore((s) => s.stats);
  const commands = useGameStore((s) => s.commands);

  if (matchStatus === 'playing') return null;

  const isVictory = matchStatus === 'victory';

  return (
    <div className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-black/68 backdrop-blur-sm p-4">
      <div className="hud-panel w-full max-w-md rounded-2xl p-6 text-center">
        <div
          className={`mx-auto flex h-16 w-16 items-center justify-center rounded-2xl border ${
            isVictory
              ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-300'
              : 'bg-red-500/20 border-red-400/50 text-red-300'
          }`}
        >
          {isVictory ? <Trophy className="h-9 w-9" /> : <Skull className="h-9 w-9" />}
        </div>

        <h2
          className={`mt-4 text-3xl font-black tracking-wide uppercase ${
            isVictory ? 'text-emerald-200' : 'text-red-200'
          }`}
        >
          {isVictory ? 'Victory' : 'Defeat'}
        </h2>
        <p className="mt-1.5 text-sm text-[#d8ccb8]/85">
          {isVictory
            ? "The Termite Queen's Chamber has fallen. Garden Soil reigns supreme!"
            : "Your Queen's Chamber was destroyed. Rally your colony and try again."}
        </p>

        <div className="mt-5 grid grid-cols-2 gap-2.5 text-xs">
          <div className="rounded-xl bg-black/38 border border-[#857253]/30 p-2.5">
            <div className="text-[10px] uppercase tracking-wider text-[#cbbba0]/65">Duration</div>
            <div className="mt-0.5 text-base font-bold text-amber-100 tabular-nums">
              {formatDuration(stats.elapsedSeconds)}
            </div>
          </div>
          <div className="rounded-xl bg-black/38 border border-[#857253]/30 p-2.5">
            <div className="text-[10px] uppercase tracking-wider text-[#cbbba0]/65">Enemies Defeated</div>
            <div className="mt-0.5 text-base font-bold text-emerald-200 tabular-nums">
              {stats.enemiesDefeated}
            </div>
          </div>
          <div className="rounded-xl bg-black/38 border border-[#857253]/30 p-2.5">
            <div className="text-[10px] uppercase tracking-wider text-[#cbbba0]/65">Ants Trained</div>
            <div className="mt-0.5 text-base font-bold text-sky-200 tabular-nums">
              {stats.unitsTrained}
            </div>
          </div>
          <div className="rounded-xl bg-black/38 border border-[#857253]/30 p-2.5">
            <div className="text-[10px] uppercase tracking-wider text-[#cbbba0]/65">Buildings Built</div>
            <div className="mt-0.5 text-base font-bold text-amber-200 tabular-nums">
              {stats.buildingsBuilt}
            </div>
          </div>
          <div className="col-span-2 rounded-xl bg-black/38 border border-[#857253]/30 p-2.5 flex items-center justify-around">
            <span className="text-amber-300 font-semibold tabular-nums">
              Food: {Math.floor(stats.resourcesGathered.food)}
            </span>
            <span className="text-orange-300 font-semibold tabular-nums">
              Material: {Math.floor(stats.resourcesGathered.material)}
            </span>
            <span className="text-sky-300 font-semibold tabular-nums">
              Water: {Math.floor(stats.resourcesGathered.water)}
            </span>
          </div>
        </div>

        <button
          onClick={() => commands?.restartGame()}
          className="hud-button mt-6 inline-flex w-full items-center justify-center gap-2 rounded-xl py-3 text-sm font-bold uppercase tracking-wider text-amber-100 cursor-pointer"
        >
          <RotateCcw className="h-4 w-4 text-emerald-300" />
          Restart Colony
        </button>
      </div>
    </div>
  );
}
