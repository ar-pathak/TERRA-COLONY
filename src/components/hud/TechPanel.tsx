import {
  Check,
  Droplets,
  FlaskConical,
  Lock,
  Trees,
  Wheat,
  X,
} from 'lucide-react';
import { TIER_1_TECHS, TIER_2_TECHS } from '../../config/techTree';
import { useGameStore } from '../../store/gameStore';
import type { TechDefinition } from '../../types/game';

export function TechPanel() {
  const showTechPanel = useGameStore((s) => s.showTechPanel);
  const researchedTechs = useGameStore((s) => s.researchedTechs);
  const resources = useGameStore((s) => s.resources);
  const commands = useGameStore((s) => s.commands);

  if (!showTechPanel) return null;

  const hasTier1 = TIER_1_TECHS.some((t) => researchedTechs.includes(t.id));

  const renderCard = (tech: TechDefinition) => {
    const done = researchedTechs.includes(tech.id);
    const locked = tech.tier === 2 && !hasTier1;
    const canAfford =
      resources.food >= tech.cost.food &&
      resources.material >= tech.cost.material &&
      resources.water >= tech.cost.water;

    return (
      <button
        key={tech.id}
        onClick={() => commands?.researchTech(tech.id)}
        disabled={done || locked || !canAfford}
        className={`hud-button flex flex-col items-start rounded-xl p-2.5 text-left cursor-pointer ${
          done
            ? '!border-emerald-400/60 !bg-emerald-950/55 !opacity-95'
            : locked
              ? '!opacity-45'
              : ''
        }`}
      >
        <div className="flex w-full items-center justify-between gap-2">
          <span className="text-xs font-bold text-amber-100">{tech.name}</span>
          {done ? (
            <span className="inline-flex items-center gap-0.5 rounded bg-emerald-500/25 px-1.5 py-0.5 text-[9px] font-bold uppercase text-emerald-200">
              <Check className="h-2.5 w-2.5" /> Evolved
            </span>
          ) : locked ? (
            <span className="inline-flex items-center gap-0.5 rounded bg-black/50 px-1.5 py-0.5 text-[9px] font-bold uppercase text-neutral-300">
              <Lock className="h-2.5 w-2.5" /> Tier 1
            </span>
          ) : null}
        </div>
        <div className="mt-1 text-[10px] font-semibold text-lime-300">{tech.effectLabel}</div>
        <p className="mt-0.5 text-[10px] leading-snug text-[#d8ccb8]/75">{tech.description}</p>
        {!done && (
          <div className="mt-2 flex items-center gap-2 text-[10px] font-semibold tabular-nums">
            <span className="flex items-center gap-0.5 text-amber-300">
              <Wheat className="h-3 w-3" /> {tech.cost.food}
            </span>
            <span className="flex items-center gap-0.5 text-orange-300">
              <Trees className="h-3 w-3" /> {tech.cost.material}
            </span>
            <span className="flex items-center gap-0.5 text-sky-300">
              <Droplets className="h-3 w-3" /> {tech.cost.water}
            </span>
          </div>
        )}
      </button>
    );
  };

  return (
    <div className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-black/58 backdrop-blur-xs p-3">
      <div className="hud-panel w-full max-w-2xl rounded-2xl p-4 lg:p-5 text-xs">
        <div className="flex items-center justify-between border-b border-[#857253]/35 pb-2.5">
          <div className="flex items-center gap-2">
            <FlaskConical className="h-4 w-4 text-lime-300" />
            <h3 className="text-sm font-bold uppercase tracking-wider text-amber-200">
              Colony Evolution — Tech Tree (U)
            </h3>
          </div>
          <button
            onClick={() => commands?.toggleTechPanel()}
            className="hud-button flex h-7 w-7 items-center justify-center rounded-lg cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-3">
          <div className="text-[10px] font-bold uppercase tracking-widest text-amber-300/80 mb-1.5">
            Tier 1 — Core Adaptation
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {TIER_1_TECHS.map(renderCard)}
          </div>
        </div>

        <div className="mt-3.5">
          <div className="text-[10px] font-bold uppercase tracking-widest text-lime-300/85 mb-1.5">
            Tier 2 — Apex Specialization {hasTier1 ? '(Unlocked)' : '(Requires 1 Tier 1 Tech)'}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {TIER_2_TECHS.map(renderCard)}
          </div>
        </div>
      </div>
    </div>
  );
}
