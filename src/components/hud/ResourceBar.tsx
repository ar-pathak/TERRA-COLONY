import {
  Droplets,
  HelpCircle,
  Home,
  Pause,
  Play,
  Shield,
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
  const elapsedSeconds = useGameStore((s) => s.elapsedSeconds);
  const playerHqHpPct = useGameStore((s) => s.playerHqHpPct);
  const enemyHqHpPct = useGameStore((s) => s.enemyHqHpPct);
  const paused = useGameStore((s) => s.paused);
  const muted = useGameStore((s) => s.muted);
  const commands = useGameStore((s) => s.commands);

  const items = [
    {
      key: 'food',
      label: 'Food',
      value: Math.floor(resources.food),
      cap: caps.food,
      color: 'text-amber-300',
      bar: 'bg-amber-400',
      icon: Wheat,
    },
    {
      key: 'material',
      label: 'Material',
      value: Math.floor(resources.material),
      cap: caps.material,
      color: 'text-orange-300',
      bar: 'bg-orange-400',
      icon: Trees,
    },
    {
      key: 'water',
      label: 'Water',
      value: Math.floor(resources.water),
      cap: caps.water,
      color: 'text-sky-300',
      bar: 'bg-sky-400',
      icon: Droplets,
    },
  ];

  return (
    <header className="pointer-events-auto flex flex-wrap items-center justify-between gap-2 px-3 py-2">
      {/* Left: Title + Resources */}
      <div className="hud-panel flex items-center gap-3 rounded-xl px-3.5 py-2">
        <div className="hidden sm:flex items-center gap-2 pr-3 border-r border-[#857253]/35">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-sky-500/20 border border-sky-400/40 text-sky-300">
            <Shield className="h-4 w-4" />
          </div>
          <div className="leading-none">
            <div className="text-[11px] font-bold tracking-[0.16em] text-amber-200/95 uppercase">
              Terra Colony
            </div>
            <div className="text-[10px] text-sky-300/80 font-medium">Black Ants</div>
          </div>
        </div>

        <div className="flex items-center gap-3.5">
          {items.map((item) => {
            const Icon = item.icon;
            const pct = Math.min(100, (item.value / Math.max(1, item.cap)) * 100);
            const isFull = item.value >= item.cap;
            return (
              <div key={item.key} className="min-w-[82px]" title={`${item.label}: ${item.value} / ${item.cap}`}>
                <div className="flex items-center justify-between gap-1.5 text-xs">
                  <span className={`flex items-center gap-1 font-semibold ${item.color}`}>
                    <Icon className="h-3.5 w-3.5" />
                    <span className="tabular-nums">{item.value}</span>
                  </span>
                  <span className={`text-[10px] tabular-nums ${isFull ? 'text-orange-400 font-semibold' : 'text-[#cbbba0]/65'}`}>
                    /{item.cap}
                  </span>
                </div>
                <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-black/50">
                  <div
                    className={`h-full rounded-full transition-all duration-150 ${isFull ? 'bg-orange-400' : item.bar}`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            );
          })}

          <div className="pl-2.5 border-l border-[#857253]/35 flex items-center gap-1.5 text-xs" title="Population (Units + Queued)">
            <Users className="h-3.5 w-3.5 text-emerald-300" />
            <span className={`tabular-nums font-semibold ${population >= maxPopulation ? 'text-orange-300' : 'text-emerald-100'}`}>
              {population}/{maxPopulation}
            </span>
          </div>
        </div>
      </div>

      {/* Center: HQ Integrity & Timer */}
      <div className="hud-panel hidden lg:flex items-center gap-4 rounded-xl px-4 py-2 text-xs">
        <div className="flex items-center gap-2 min-w-[115px]">
          <span className="text-[10px] uppercase tracking-wider text-sky-300/90 font-semibold">Ant HQ</span>
          <div className="h-2 flex-1 overflow-hidden rounded-full bg-black/55">
            <div
              className="h-full rounded-full bg-gradient-to-r from-sky-500 to-blue-400 transition-all duration-150"
              style={{ width: `${Math.round(playerHqHpPct * 100)}%` }}
            />
          </div>
        </div>

        <div className="px-2.5 py-0.5 rounded-md bg-black/40 border border-[#857253]/30 font-mono text-amber-100 tabular-nums font-semibold">
          {formatTime(elapsedSeconds)}
        </div>

        <div className="flex items-center gap-2 min-w-[115px]">
          <div className="h-2 flex-1 overflow-hidden rounded-full bg-black/55">
            <div
              className="h-full rounded-full bg-gradient-to-r from-red-500 to-orange-400 transition-all duration-150 ml-auto"
              style={{ width: `${Math.round(enemyHqHpPct * 100)}%` }}
            />
          </div>
          <span className="text-[10px] uppercase tracking-wider text-red-300/90 font-semibold">Termites</span>
        </div>
      </div>

      {/* Right: Quick Action Controls */}
      <div className="hud-panel flex items-center gap-1.5 rounded-xl px-2 py-1.5">
        <button
          onClick={() => commands?.focusHomeHQ()}
          className="hud-button flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-medium text-amber-100 cursor-pointer"
          title="Focus Queen's Chamber (Space)"
        >
          <Home className="h-3.5 w-3.5 text-sky-300" />
          <span className="hidden md:inline">HQ</span>
        </button>
        <button
          onClick={() => commands?.selectAllCombatUnits()}
          className="hud-button flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-medium text-amber-100 cursor-pointer"
          title="Select All Soldiers & Scouts (F)"
        >
          <Swords className="h-3.5 w-3.5 text-amber-300" />
          <span className="hidden md:inline">Army</span>
        </button>
        <button
          onClick={() => commands?.togglePause()}
          className="hud-button flex h-7 w-7 items-center justify-center rounded-lg text-amber-100 cursor-pointer"
          title={paused ? 'Resume (P)' : 'Pause (P)'}
        >
          {paused ? <Play className="h-3.5 w-3.5 text-emerald-300" /> : <Pause className="h-3.5 w-3.5" />}
        </button>
        <button
          onClick={() => commands?.toggleMute()}
          className="hud-button flex h-7 w-7 items-center justify-center rounded-lg text-amber-100 cursor-pointer"
          title={muted ? 'Unmute Audio' : 'Mute Audio'}
        >
          {muted ? <VolumeX className="h-3.5 w-3.5 text-red-300" /> : <Volume2 className="h-3.5 w-3.5 text-amber-200" />}
        </button>
        <button
          onClick={() => commands?.toggleHelp()}
          className="hud-button flex h-7 w-7 items-center justify-center rounded-lg text-amber-100 cursor-pointer"
          title="Controls & Guide"
        >
          <HelpCircle className="h-3.5 w-3.5 text-amber-200/90" />
        </button>
      </div>
    </header>
  );
}
