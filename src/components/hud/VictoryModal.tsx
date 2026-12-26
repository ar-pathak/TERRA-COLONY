import { Crown, Flag, Home, RotateCcw, Skull, Swords, Trophy } from 'lucide-react';
import { CAMPAIGN_ENDINGS } from '../../config/storyData';
import { FACTIONS } from '../../config/factions';
import { useGameStore } from '../../store/gameStore';
import type { VictoryPath } from '../../types/game';

function formatDuration(sec: number): string {
  const s = Math.floor(Math.max(0, sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}m ${String(r).padStart(2, '0')}s`;
}

const VICTORY_PATH_META: Record<VictoryPath, { label: string; desc: string; color: string }> = {
  military: {
    label: 'Queen Domination',
    desc: 'All enemy Queens have fallen. Eliminate all Enemy Queens to Win · Protect Your Queen at All Costs.',
    color: 'text-amber-200 border-amber-400/50 bg-amber-500/15',
  },
  territorial: {
    label: 'Queen Domination',
    desc: 'All enemy Queens have fallen. Your colony rules the basin!',
    color: 'text-sky-200 border-sky-400/50 bg-sky-500/15',
  },
  economic: {
    label: 'Queen Domination',
    desc: 'All enemy Queens have fallen. Your colony rules the basin!',
    color: 'text-emerald-200 border-emerald-400/50 bg-emerald-500/15',
  },
};

export function VictoryModal() {
  const matchStatus = useGameStore((s) => s.matchStatus);
  const victoryPath = useGameStore((s) => s.victoryPath);
  const victoryWinnerId = useGameStore((s) => s.victoryWinnerId);
  const stats = useGameStore((s) => s.stats);
  const colonies = useGameStore((s) => s.colonies);
  const campaign = useGameStore((s) => s.campaign);
  const commands = useGameStore((s) => s.commands);

  if (matchStatus === 'playing') return null;

  const isVictory = matchStatus === 'victory';
  const endingMeta = campaign.endingId ? CAMPAIGN_ENDINGS[campaign.endingId] : null;
  const pathMeta = victoryPath ? VICTORY_PATH_META[victoryPath] : VICTORY_PATH_META.military;
  const winnerName = victoryWinnerId ? FACTIONS[victoryWinnerId].name : 'A rival colony';
  const totalGathered = stats.resourcesGathered.food + stats.resourcesGathered.material + stats.resourcesGathered.water;

  return (
    <div className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-black/82 p-4">
      <div className="hud-panel w-full max-w-lg rounded-2xl p-5 text-center">
        <div
          className={`mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border ${
            isVictory
              ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-300'
              : 'bg-red-500/20 border-red-400/50 text-red-300'
          }`}
        >
          {isVictory ? <Trophy className="h-8 w-8" /> : <Skull className="h-8 w-8" />}
        </div>

        <h2 className={`mt-3 text-2xl font-black tracking-wide uppercase ${isVictory ? 'text-emerald-200' : 'text-red-200'}`}>
          {isVictory ? 'Victory' : 'Defeat'}
        </h2>

        <div className={`mt-1.5 inline-flex items-center gap-1.5 rounded-full border px-3 py-0.5 text-[10px] font-bold uppercase tracking-wider ${pathMeta.color}`}>
          {victoryPath === 'territorial' ? (
            <Flag className="h-3 w-3" />
          ) : victoryPath === 'economic' ? (
            <Trophy className="h-3 w-3" />
          ) : (
            <Swords className="h-3 w-3" />
          )}
          <span>{pathMeta.label}</span>
        </div>

        <p className="mt-1.5 text-xs text-[#d8ccb8]/85">
          {isVictory && endingMeta
            ? `${endingMeta.title} — ${endingMeta.body}`
            : isVictory
              ? pathMeta.desc
              : victoryPath && victoryPath !== 'military'
                ? `${winnerName} achieved ${pathMeta.label} before your colony.`
                : "Your Queen's Chamber was destroyed. Regroup and conquer the 4 corners."}
        </p>

        {/* Final 4-Colony Standings */}
        <div className="mt-3 grid grid-cols-2 gap-1.5 text-[11px]">
          {colonies.map((c) => (
            <div
              key={c.factionId}
              className="flex items-center justify-between rounded-lg bg-black/38 border border-[#857253]/30 px-2.5 py-1"
            >
              <span className="flex items-center gap-1.5 font-semibold text-amber-100">
                {c.hqAlive ? (
                  <Crown className="h-3 w-3" style={{ color: c.color }} />
                ) : (
                  <Skull className="h-3 w-3 text-neutral-500" />
                )}
                {c.shortName}
              </span>
              <span className={`text-[10px] font-bold uppercase ${c.hqAlive ? 'text-emerald-300' : 'text-red-300/80'}`}>
                {c.hqAlive ? 'Alive' : 'Fallen'}
              </span>
            </div>
          ))}
        </div>

        <div className="mt-3 grid grid-cols-2 sm:grid-cols-4 gap-1.5 text-xs">
          <div className="rounded-xl bg-black/38 border border-[#857253]/30 p-2">
            <div className="text-[9px] uppercase tracking-wider text-[#cbbba0]/65">Duration</div>
            <div className="mt-0.5 text-xs font-bold text-amber-100 tabular-nums">{formatDuration(stats.elapsedSeconds)}</div>
          </div>
          <div className="rounded-xl bg-black/38 border border-[#857253]/30 p-2">
            <div className="text-[9px] uppercase tracking-wider text-[#cbbba0]/65">Kills</div>
            <div className="mt-0.5 text-xs font-bold text-emerald-200 tabular-nums">{stats.enemiesDefeated}</div>
          </div>
          <div className="rounded-xl bg-black/38 border border-[#857253]/30 p-2">
            <div className="text-[9px] uppercase tracking-wider text-[#cbbba0]/65">Units Lost</div>
            <div className="mt-0.5 text-xs font-bold text-red-200 tabular-nums">{stats.unitsLost}</div>
          </div>
          <div className="rounded-xl bg-black/38 border border-[#857253]/30 p-2">
            <div className="text-[9px] uppercase tracking-wider text-[#cbbba0]/65">Queens Slain</div>
            <div className="mt-0.5 text-xs font-bold text-amber-200 tabular-nums">{stats.queensEliminated}/3</div>
          </div>
          <div className="rounded-xl bg-black/38 border border-[#857253]/30 p-2">
            <div className="text-[9px] uppercase tracking-wider text-[#cbbba0]/65">Trained</div>
            <div className="mt-0.5 text-xs font-bold text-sky-200 tabular-nums">{stats.unitsTrained}</div>
          </div>
          <div className="rounded-xl bg-black/38 border border-[#857253]/30 p-2">
            <div className="text-[9px] uppercase tracking-wider text-[#cbbba0]/65">Built</div>
            <div className="mt-0.5 text-xs font-bold text-orange-200 tabular-nums">{stats.buildingsBuilt}</div>
          </div>
          <div className="rounded-xl bg-black/38 border border-[#857253]/30 p-2">
            <div className="text-[9px] uppercase tracking-wider text-[#cbbba0]/65">Techs</div>
            <div className="mt-0.5 text-xs font-bold text-lime-200 tabular-nums">{stats.techsResearched}/6</div>
          </div>
          <div className="rounded-xl bg-black/38 border border-[#857253]/30 p-2" title={`Food: ${Math.floor(stats.resourcesGathered.food)} · Mat: ${Math.floor(stats.resourcesGathered.material)} · Water: ${Math.floor(stats.resourcesGathered.water)}`}>
            <div className="text-[9px] uppercase tracking-wider text-[#cbbba0]/65">Gathered</div>
            <div className="mt-0.5 text-xs font-bold text-yellow-200 tabular-nums">{Math.floor(totalGathered)}</div>
          </div>
        </div>

        <div className="mt-4 flex gap-2">
          <button
            onClick={() => commands?.returnToMainMenu()}
            className="hud-button inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-bold uppercase tracking-wider text-sky-100 cursor-pointer"
          >
            <Home className="h-4 w-4 text-sky-300" />
            Menu
          </button>
          <button
            onClick={() => commands?.restartGame()}
            className="hud-button inline-flex flex-[2] items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-bold uppercase tracking-wider text-amber-100 cursor-pointer"
          >
            <RotateCcw className="h-4 w-4 text-emerald-300" />
            Play Again
          </button>
        </div>
      </div>
    </div>
  );
}
