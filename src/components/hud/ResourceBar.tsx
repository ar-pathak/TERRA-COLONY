import {
  Crown,
  Droplets,
  HelpCircle,
  Home,
  Pause,
  Pickaxe,
  Play,
  Shield,
  Skull,
  Swords,
  Trees,
  Users,
  Volume2,
  VolumeX,
  Wheat,
} from 'lucide-react';
import { useGameStore } from '../../store/gameStore';

function formatTime(seconds: number): string {
  const s = Math.floor(Math.max(0, seconds));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

export function ResourceBar() {
  const resources = useGameStore((s) => s.resources);
  const caps = useGameStore((s) => s.caps);
  const population = useGameStore((s) => s.population);
  const maxPopulation = useGameStore((s) => s.maxPopulation);
  const idleWorkerCount = useGameStore((s) => s.idleWorkerCount);
  const elapsedSeconds = useGameStore((s) => s.elapsedSeconds);
  const colonies = useGameStore((s) => s.colonies);
  const paused = useGameStore((s) => s.paused);
  const muted = useGameStore((s) => s.muted);
  const commands = useGameStore((s) => s.commands);

  const items = [
    { key: 'food', label: 'Food', value: Math.floor(resources.food), cap: caps.food, color: 'text-amber-300', bar: 'bg-amber-400', icon: Wheat },
    { key: 'material', label: 'Material', value: Math.floor(resources.material), cap: caps.material, color: 'text-orange-300', bar: 'bg-orange-400', icon: Trees },
    { key: 'water', label: 'Water', value: Math.floor(resources.water), cap: caps.water, color: 'text-sky-300', bar: 'bg-sky-400', icon: Droplets },
  ];

  return (
    <header className="pointer-events-auto flex items-center justify-between gap-1.5 px-2 py-1.5 lg:px-3 lg:py-2">
      {/* Left: Resources + Pop + Idle Worker */}
      <div className="hud-panel flex items-center gap-2 lg:gap-3 rounded-xl px-2.5 py-1.5 lg:px-3.5 lg:py-2">
        <div className="hidden xl:flex items-center gap-2 pr-2.5 border-r border-[#857253]/35">
          <div className="flex h-6 w-6 items-center justify-center rounded-lg bg-sky-500/20 border border-sky-400/40 text-sky-300">
            <Shield className="h-3.5 w-3.5" />
          </div>
          <div className="leading-none">
            <div className="text-[10px] font-bold tracking-[0.16em] text-amber-200 uppercase">Terra Colony</div>
            <div className="text-[9px] text-sky-300/80 font-medium">4-Faction RTS</div>
          </div>
        </div>

        <div className="flex items-center gap-2 lg:gap-3">
          {items.map((item) => {
            const Icon = item.icon;
            const pct = Math.min(100, (item.value / Math.max(1, item.cap)) * 100);
            const isFull = item.value >= item.cap;
            return (
              <div key={item.key} className="min-w-[56px] lg:min-w-[78px]" title={`${item.label}: ${item.value} / ${item.cap}`}>
                <div className="flex items-center justify-between gap-1 text-[10px] lg:text-xs">
                  <span className={`flex items-center gap-0.5 font-semibold ${item.color}`}>
                    <Icon className="h-3 w-3 lg:h-3.5 lg:w-3.5" />
                    <span className="tabular-nums">{item.value}</span>
                  </span>
                  <span className={`hidden sm:inline text-[9px] tabular-nums ${isFull ? 'text-orange-400 font-semibold' : 'text-[#cbbba0]/60'}`}>
                    /{item.cap}
                  </span>
                </div>
                <div className="mt-0.5 h-1 w-full overflow-hidden rounded-full bg-black/50 lg:h-1.5">
                  <div
                    className={`h-full rounded-full transition-all duration-150 ${isFull ? 'bg-orange-400' : item.bar}`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            );
          })}

          <div className="pl-1.5 lg:pl-2.5 border-l border-[#857253]/35 flex items-center gap-1 text-[10px] lg:text-xs" title="Population (Units + Queued)">
            <Users className="h-3 w-3 lg:h-3.5 lg:w-3.5 text-emerald-300" />
            <span className={`tabular-nums font-semibold ${population >= maxPopulation ? 'text-orange-300' : 'text-emerald-100'}`}>
              {population}/{maxPopulation}
            </span>
          </div>

          <button
            onClick={() => commands?.cycleIdleWorker()}
            disabled={idleWorkerCount === 0}
            title="Cycle Idle Worker (Tab)"
            className={`hud-button flex items-center gap-1 rounded-lg px-1.5 py-1 text-[10px] font-bold cursor-pointer ${
              idleWorkerCount > 0 ? '!border-amber-400/75 text-amber-200' : 'text-[#cbbba0]/50'
            }`}
          >
            <Pickaxe className="h-3 w-3" />
            <span className="tabular-nums">{idleWorkerCount}</span>
            <span className="hidden lg:inline text-[9px] opacity-75">Tab</span>
          </button>
        </div>
      </div>

      {/* Center: 4-Colony Queens Status + Timer (visible even on narrow viewports!) */}
      <div className="hud-panel flex items-center gap-2 lg:gap-3 rounded-xl px-2 py-1.5 lg:px-3 lg:py-2 text-[10px]">
        <div className="flex items-center gap-1 lg:gap-1.5">
          {colonies.map((c) => (
            <div
              key={c.factionId}
              title={`${c.shortName}: ${c.hqAlive ? (c.seenByPlayer ? `${Math.round(c.hqHpPct * 100)}% HQ HP` : 'Queen Alive (Unscouted)') : 'Eliminated'}`}
              className={`flex items-center gap-1 rounded-md border px-1.5 py-0.5 ${
                c.hqAlive
                  ? 'bg-black/38 border-[#857253]/35'
                  : 'bg-black/25 border-white/10 opacity-45 line-through'
              }`}
            >
              {c.hqAlive ? (
                <Crown className="h-2.5 w-2.5 shrink-0" style={{ color: c.color }} />
              ) : (
                <Skull className="h-2.5 w-2.5 shrink-0 text-neutral-400" />
              )}
              <span className="hidden xl:inline font-semibold text-[#efe6d2]">{c.shortName.split(' ')[0]}</span>
              {c.hqAlive && (
                <div className="h-1.5 w-4 lg:w-7 overflow-hidden rounded-full bg-black/60">
                  <div
                    className="h-full rounded-full transition-all duration-150"
                    style={{
                      width: `${c.seenByPlayer ? Math.round(c.hqHpPct * 100) : 100}%`,
                      backgroundColor: c.seenByPlayer ? c.color : 'rgba(255,255,255,0.28)',
                    }}
                  />
                </div>
              )}
            </div>
          ))}
        </div>

        <div className="px-1.5 py-0.5 rounded-md bg-black/45 border border-[#857253]/30 font-mono text-amber-100 tabular-nums font-semibold">
          {formatTime(elapsedSeconds)}
        </div>
      </div>

      {/* Right: Quick Controls */}
      <div className="hud-panel flex items-center gap-1 rounded-xl px-1.5 py-1 lg:gap-1.5 lg:px-2 lg:py-1.5">
        <button
          onClick={() => commands?.focusHomeHQ()}
          className="hud-button flex items-center gap-1 rounded-lg px-1.5 py-1 lg:px-2 lg:py-1.5 text-[10px] font-medium text-amber-100 cursor-pointer"
          title="Focus Queen's Chamber (Space)"
        >
          <Home className="h-3.5 w-3.5 text-sky-300" />
          <span className="hidden lg:inline">HQ</span>
        </button>
        <button
          onClick={() => commands?.selectAllCombatUnits()}
          className="hud-button flex items-center gap-1 rounded-lg px-1.5 py-1 lg:px-2 lg:py-1.5 text-[10px] font-medium text-amber-100 cursor-pointer"
          title="Select All Soldiers & Scouts (F)"
        >
          <Swords className="h-3.5 w-3.5 text-amber-300" />
          <span className="hidden lg:inline">Army</span>
        </button>
        <button
          onClick={() => commands?.togglePause()}
          className="hud-button flex h-6 w-6 lg:h-7 lg:w-7 items-center justify-center rounded-lg text-amber-100 cursor-pointer"
          title={paused ? 'Resume (P)' : 'Pause (P)'}
        >
          {paused ? <Play className="h-3 w-3 lg:h-3.5 lg:w-3.5 text-emerald-300" /> : <Pause className="h-3 w-3 lg:h-3.5 lg:w-3.5" />}
        </button>
        <button
          onClick={() => commands?.toggleMute()}
          className="hud-button flex h-6 w-6 lg:h-7 lg:w-7 items-center justify-center rounded-lg text-amber-100 cursor-pointer"
          title={muted ? 'Unmute Audio' : 'Mute Audio'}
        >
          {muted ? <VolumeX className="h-3 w-3 lg:h-3.5 lg:w-3.5 text-red-300" /> : <Volume2 className="h-3 w-3 lg:h-3.5 lg:w-3.5 text-amber-200" />}
        </button>
        <button
          onClick={() => commands?.toggleHelp()}
          className="hud-button flex h-6 w-6 lg:h-7 lg:w-7 items-center justify-center rounded-lg text-amber-100 cursor-pointer"
          title="Controls & Guide"
        >
          <HelpCircle className="h-3 w-3 lg:h-3.5 lg:w-3.5 text-amber-200/90" />
        </button>
      </div>
    </header>
  );
}
