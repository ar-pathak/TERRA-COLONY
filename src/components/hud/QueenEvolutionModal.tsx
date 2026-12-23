import { Bug, Crown, Shield, Sparkles, Swords, X } from 'lucide-react';
import { QUEEN_EVOLUTION_LIST } from '../../config/queenEvolution';
import { useGameStore } from '../../store/gameStore';
import type { QueenEvolutionPath } from '../../types/game';

const PATH_ICONS: Record<QueenEvolutionPath, typeof Crown> = {
  military: Swords,
  economic: Sparkles,
  defensive: Shield,
  biological: Bug,
};

export function QueenEvolutionModal() {
  const showEvolutionModal = useGameStore((s) => s.showEvolutionModal);
  const queen = useGameStore((s) => s.queen);
  const commands = useGameStore((s) => s.commands);

  if (!showEvolutionModal || queen.evolutionPath !== null || queen.level < 2) return null;

  return (
    <div className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-black/82 p-3">
      <div className="hud-panel w-full max-w-2xl rounded-2xl p-4 lg:p-5 text-xs">
        <div className="flex items-center justify-between border-b border-[#857253]/35 pb-2.5">
          <div className="flex items-center gap-2">
            <Crown className="h-5 w-5 text-yellow-300" />
            <div>
              <h3 className="text-sm font-bold uppercase tracking-wider text-amber-200">
                Choose Queen Evolution Path
              </h3>
              <p className="text-[10px] text-[#d8ccb8]/80">
                Permanent one-time specialization unlocked at Queen Level 2.
              </p>
            </div>
          </div>
          <button
            onClick={() => commands?.toggleEvolutionModal()}
            title="Decide later (click badge on Queen panel)"
            className="hud-button flex h-7 w-7 items-center justify-center rounded-lg cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {QUEEN_EVOLUTION_LIST.map((evo) => {
            const Icon = PATH_ICONS[evo.id];
            return (
              <button
                key={evo.id}
                onClick={() => commands?.chooseQueenEvolution(evo.id)}
                className={`hud-button flex flex-col items-start rounded-xl border p-3 text-left transition cursor-pointer hover:brightness-115 ${evo.accentClass}`}
              >
                <div className="flex w-full items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 text-xs font-bold">
                    <Icon className="h-4 w-4" style={{ color: evo.color }} />
                    <span>{evo.name}</span>
                  </span>
                  <span className="rounded bg-black/45 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide">
                    {evo.subtitle}
                  </span>
                </div>
                <ul className="mt-2 space-y-1 text-[10px] text-[#f5f0e6]/90">
                  {evo.perks.map((perk) => (
                    <li key={perk} className="flex items-start gap-1.5">
                      <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full" style={{ backgroundColor: evo.color }} />
                      <span>{perk}</span>
                    </li>
                  ))}
                </ul>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
