import { useState } from 'react';
import {
  Activity,
  Flag,
  Minus,
  Package,
  Plus,
  ShieldAlert,
  Swords,
  Truck,
  Users,
  X,
} from 'lucide-react';
import { FACTIONS } from '../../config/factions';
import { useGameStore } from '../../store/gameStore';

const STATE_BADGE: Record<string, string> = {
  operational: 'bg-emerald-500/25 border-emerald-400/50 text-emerald-200',
  establishing: 'bg-sky-500/25 border-sky-400/50 text-sky-200',
  understaffed: 'bg-amber-500/25 border-amber-400/50 text-amber-200',
  low_supplies: 'bg-orange-500/25 border-orange-400/50 text-orange-200',
  under_threat: 'bg-red-500/25 border-red-400/50 text-red-200',
  under_siege: 'bg-red-600/35 border-red-400 text-red-100',
  isolated: 'bg-rose-900/50 border-rose-400/60 text-rose-200',
  abandoned: 'bg-neutral-700/50 border-neutral-500/50 text-neutral-300',
  destroyed: 'bg-neutral-900/70 border-red-800 text-red-400',
};

/**
 * Compact collapsible Living World Inspector Drawer (v5.0):
 * - Outposts tab: operational state, worker role split, subtype inventory, supply/reinforce actions
 * - Convoys tab: active physical carrier groups, cargo manifests, route risk, camera follow
 * - Diplomacy tab: faction hostility/stance, strategic objectives, active sieges
 */
export function OutpostConvoyPanel() {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<'outposts' | 'convoys' | 'diplomacy'>('outposts');

  const territories = useGameStore((s) => s.territories);
  const convoys = useGameStore((s) => s.convoys);
  const diplomacy = useGameStore((s) => s.diplomacy);
  const sieges = useGameStore((s) => s.sieges);
  const strategicAI = useGameStore((s) => s.strategicAI);
  const profiler = useGameStore((s) => s.profiler);
  const commands = useGameStore((s) => s.commands);

  const playerOutposts = territories.filter((t) => t.ownerId === 'black_ants');
  const activeConvoys = convoys.filter((c) => c.factionId === 'black_ants');

  if (!open) {
    return (
      <div className="pointer-events-auto flex items-center gap-1 mt-1">
        <button
          onClick={() => setOpen(true)}
          title="Open Living World Operations (Outposts, Convoys, Diplomacy, Profiler)"
          className="hud-button flex items-center gap-1 rounded-lg px-2 py-0.5 text-[9px] font-bold text-sky-200 cursor-pointer"
        >
          <Flag className="h-3 w-3 text-sky-300" />
          <span>Ops ({playerOutposts.length})</span>
          {activeConvoys.length > 0 && (
            <span className="flex items-center gap-0.5 text-amber-300">
              <Truck className="h-2.5 w-2.5" />
              {activeConvoys.length}
            </span>
          )}
          {sieges.length > 0 && (
            <span className="flex items-center gap-0.5 text-red-400">
              <ShieldAlert className="h-2.5 w-2.5" />
              {sieges.length}
            </span>
          )}
        </button>
      </div>
    );
  }

  return (
    <div className="hud-panel pointer-events-auto mt-1 w-[260px] max-h-[340px] flex flex-col rounded-xl p-2 text-[10px]">
      <div className="flex items-center justify-between gap-1 border-b border-[#857253]/35 pb-1 mb-1.5">
        <div className="flex items-center gap-1">
          {(['outposts', 'convoys', 'diplomacy'] as const).map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`rounded px-1.5 py-0.5 text-[9px] font-bold capitalize cursor-pointer ${
                tab === t ? 'bg-amber-700/70 text-amber-100' : 'text-[#cbbba0]/75 hover:text-amber-100'
              }`}
            >
              {t === 'outposts'
                ? `Outposts(${playerOutposts.length})`
                : t === 'convoys'
                  ? `Convoys(${activeConvoys.length})`
                  : 'Diplo'}
            </button>
          ))}
        </div>
        <button onClick={() => setOpen(false)} className="text-[#cbbba0]/70 hover:text-amber-100 cursor-pointer">
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="overflow-y-auto flex-1 space-y-1.5 pr-0.5">
        {tab === 'outposts' && (
          <>
            {playerOutposts.length === 0 ? (
              <div className="text-[#cbbba0]/70 text-[9px] py-2">
                No player outposts yet. Press <strong className="text-amber-200">B → Outposts</strong> to establish one.
              </div>
            ) : (
              playerOutposts.map((op) => (
                <div key={op.id} className="rounded-lg border border-[#857253]/35 bg-black/40 p-1.5 space-y-1">
                  <div className="flex items-center justify-between gap-1">
                    <button
                      onClick={() => commands?.focusCameraOn(op.x, op.y)}
                      className="font-bold text-amber-100 hover:underline text-left cursor-pointer truncate"
                    >
                      {op.name}
                    </button>
                    <span className={`rounded border px-1 py-0.2 text-[8px] font-bold uppercase ${STATE_BADGE[op.operationalState] ?? STATE_BADGE.operational}`}>
                      {op.operationalState.replace('_', ' ')}
                    </span>
                  </div>
                  <div className="text-[8px] text-[#cbbba0]/80">{op.currentObjective}</div>
                  <div className="flex items-center justify-between text-[8px] tabular-nums">
                    <span className="text-amber-300">F:{op.localStock.food}/{op.storageCap.food}</span>
                    <span className="text-orange-300">M:{op.localStock.material}/{op.storageCap.material}</span>
                    <span className="text-sky-300">W:{op.localStock.water}/{op.storageCap.water}</span>
                  </div>
                  <div className="text-[8px] text-[#cbbba0]/75 flex items-center justify-between">
                    <span>
                      In: +{op.incomingStock.food + op.incomingStock.material + op.incomingStock.water} · Stab: {op.stability}%
                    </span>
                    <span className={op.supplyConnected ? 'text-emerald-300 font-bold' : 'text-red-400 font-bold'}>
                      {op.supplyConnected ? 'LINKED' : 'CUT'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-[8px] text-sky-200/85 bg-black/35 rounded px-1 py-0.5">
                    <span className="flex items-center gap-0.5">
                      <Users className="h-2.5 w-2.5" /> {op.workerCount}
                    </span>
                    <span>
                      G{op.roleCounts.gatherer} C{op.roleCounts.carrier} B{op.roleCounts.builder} D{op.roleCounts.defender} S{op.roleCounts.scout}
                    </span>
                  </div>
                  <div className="flex items-center gap-1 pt-0.5">
                    <button
                      onClick={() => commands?.assignWorkerToOutpost(op.id, 1)}
                      title="Assign closest free Worker"
                      className="hud-button flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[8px] text-emerald-200 cursor-pointer"
                    >
                      <Plus className="h-2.5 w-2.5" />W
                    </button>
                    <button
                      onClick={() => commands?.assignWorkerToOutpost(op.id, -1)}
                      title="Release Worker"
                      className="hud-button flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[8px] text-amber-200 cursor-pointer"
                    >
                      <Minus className="h-2.5 w-2.5" />W
                    </button>
                    <button
                      onClick={() => commands?.requestConvoyToOutpost(op.id, 'food', 45)}
                      title="Dispatch Food Convoy from HQ"
                      className="hud-button flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[8px] text-sky-200 cursor-pointer"
                    >
                      <Package className="h-2.5 w-2.5" />+F
                    </button>
                    <button
                      onClick={() => commands?.requestOutpostReinforcement(op.id)}
                      title="Dispatch Combat Reinforcements"
                      className="hud-button ml-auto flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[8px] text-red-200 cursor-pointer"
                    >
                      <Swords className="h-2.5 w-2.5" />Reinf
                    </button>
                  </div>
                </div>
              ))
            )}
          </>
        )}

        {tab === 'convoys' && (
          <>
            {activeConvoys.length === 0 ? (
              <div className="text-[#cbbba0]/70 text-[9px] py-2">
                No active supply convoys. Convoys dispatch automatically when outposts request stock or export surplus.
              </div>
            ) : (
              activeConvoys.map((c) => (
                <button
                  key={c.id}
                  onClick={() => commands?.focusCameraOn(c.x, c.y)}
                  className="w-full rounded-lg border border-[#857253]/35 bg-black/40 p-1.5 text-left hover:border-sky-300 cursor-pointer"
                >
                  <div className="flex items-center justify-between text-[9px]">
                    <span className="font-bold text-sky-200">Convoy #{c.id}</span>
                    <span className={c.status === 'intercepted' ? 'text-red-400 font-bold' : c.routeStatus === 'risky' ? 'text-yellow-300' : 'text-emerald-300'}>
                      {c.status.replace('_', ' ').toUpperCase()}
                    </span>
                  </div>
                  <div className="text-[8px] text-[#cbbba0]/80 truncate">
                    {c.sourceName} → {c.destinationName}
                  </div>
                  <div className="mt-0.5 flex items-center justify-between text-[8px] tabular-nums">
                    <span className="text-amber-200">Cargo: F{c.manifest.food} M{c.manifest.material} W{c.manifest.water}</span>
                    <span className="text-sky-200">{c.carrierCount}C / {c.escortCount}E</span>
                  </div>
                </button>
              ))
            )}
          </>
        )}

        {tab === 'diplomacy' && (
          <div className="space-y-1.5">
            {diplomacy.map((d) => {
              const aiInfo = strategicAI.find((s) => s.factionId === d.to);
              return (
                <div key={d.to} className="rounded-lg border border-[#857253]/35 bg-black/40 p-1.5 space-y-0.5">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-amber-100" style={{ color: FACTIONS[d.to].palette.accent }}>
                      {FACTIONS[d.to].shortName}
                    </span>
                    <span className={`text-[8px] font-bold uppercase ${d.stance === 'war' ? 'text-red-400' : d.stance === 'ceasefire' ? 'text-emerald-300' : 'text-amber-300'}`}>
                      {d.stance} ({d.hostility})
                    </span>
                  </div>
                  <div className="text-[8px] text-[#cbbba0]/75 flex justify-between">
                    <span>Attacks: {d.recentAttacks}</span>
                    <span>Convoys hit: {d.convoyInterceptions}</span>
                  </div>
                  {aiInfo && (
                    <div className="text-[8px] text-[#cbbba0]/65">
                      Outposts: {aiInfo.outpostCount} · Convoys: {aiInfo.activeConvoys} · Sieges: {aiInfo.activeSieges}
                    </div>
                  )}
                </div>
              );
            })}
            <div className="rounded-lg border border-[#857253]/30 bg-black/35 p-1.5 text-[8px] text-[#cbbba0]/80 space-y-0.5">
              <div className="flex items-center gap-1 font-bold text-emerald-300">
                <Activity className="h-2.5 w-2.5" /> Profiler (Sim {profiler.updateMs.toFixed(1)}ms · Draw {profiler.renderMs.toFixed(1)}ms)
              </div>
              <div>
                Tiers: A:{profiler.simActiveCount} R:{profiler.simReducedCount} D:{profiler.simAbstractCount} · Chunks: {profiler.cachedChunks}
              </div>
              <div className="flex gap-1 pt-0.5">
                <button
                  onClick={() => commands?.runStressTestSpawn(100)}
                  className="hud-button rounded px-1 py-0.5 text-[8px] cursor-pointer"
                >
                  100u
                </button>
                <button
                  onClick={() => commands?.runStressTestSpawn(250)}
                  className="hud-button rounded px-1 py-0.5 text-[8px] cursor-pointer"
                >
                  250u
                </button>
                <button
                  onClick={() => commands?.runStressTestSpawn(500)}
                  className="hud-button rounded px-1 py-0.5 text-[8px] cursor-pointer"
                >
                  500u
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
