import {
  Bell,
  CloudRain,
  Crown,
  Droplets,
  Flag,
  Flame,
  FlaskConical,
  HelpCircle,
  Home,
  Layers,
  Menu,
  Moon,
  Pause,
  Pickaxe,
  Play,
  Save,
  Settings,
  Skull,
  Sun,
  Swords,
  Trees,
  Users,
  Volume2,
  VolumeX,
  Wheat,
} from 'lucide-react';
import { useGameStore } from '../../store/gameStore';
import type { WeatherId } from '../../types/game';

function formatTime(seconds: number): string {
  const s = Math.floor(Math.max(0, seconds));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

const WEATHER_ICON: Record<WeatherId, typeof Sun> = {
  clear: Sun,
  rain: CloudRain,
  heatwave: Flame,
  night: Moon,
};

const WEATHER_STYLE: Record<WeatherId, string> = {
  clear: 'text-amber-200 border-[#857253]/35',
  rain: 'text-sky-200 border-sky-400/50 bg-sky-950/50',
  heatwave: 'text-orange-200 border-orange-400/50 bg-orange-950/50',
  night: 'text-indigo-200 border-indigo-400/50 bg-indigo-950/50',
};

export function ResourceBar() {
  const resources = useGameStore((s) => s.resources);
  const caps = useGameStore((s) => s.caps);
  const nutrition = useGameStore((s) => s.nutrition);
  const netFoodRatePerMin = useGameStore((s) => s.netFoodRatePerMin);
  const isStarving = useGameStore((s) => s.isStarving);
  const queen = useGameStore((s) => s.queen);
  const playerTerritoryCount = useGameStore((s) => s.playerTerritoryCount);
  const territories = useGameStore((s) => s.territories);
  const population = useGameStore((s) => s.population);
  const maxPopulation = useGameStore((s) => s.maxPopulation);
  const idleWorkerCount = useGameStore((s) => s.idleWorkerCount);
  const elapsedSeconds = useGameStore((s) => s.elapsedSeconds);
  const fps = useGameStore((s) => s.fps);
  const colonies = useGameStore((s) => s.colonies);
  const weather = useGameStore((s) => s.weather);
  const difficulty = useGameStore((s) => s.difficulty);
  const researchedTechs = useGameStore((s) => s.researchedTechs);
  const paused = useGameStore((s) => s.paused);
  const muted = useGameStore((s) => s.muted);
  const commands = useGameStore((s) => s.commands);

  const WeatherIcon = WEATHER_ICON[weather.current];

  const items = [
    { key: 'food', label: 'Food', value: Math.floor(resources.food), cap: caps.food, color: 'text-amber-300', bar: 'bg-amber-400', icon: Wheat },
    { key: 'material', label: 'Material', value: Math.floor(resources.material), cap: caps.material, color: 'text-orange-300', bar: 'bg-orange-400', icon: Trees },
    { key: 'water', label: 'Water', value: Math.floor(resources.water), cap: caps.water, color: 'text-sky-300', bar: 'bg-sky-400', icon: Droplets },
  ];

  const weatherTooltip = [
    `${weather.name} (${Math.ceil(weather.remainingSeconds)}s left)`,
    ...weather.summary,
    weather.nextName ? `Next: ${weather.nextName}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  return (
    <header className="pointer-events-auto flex items-center justify-between gap-1.5 px-1.5 py-1 lg:gap-2 lg:px-3 lg:py-2 max-w-full">
      {/* Left: Resources + Pop + Idle Worker */}
      <div className="hud-panel flex items-center gap-1 lg:gap-1.5 rounded-xl px-1.5 py-1 lg:px-2 xl:px-3 lg:py-1.5 min-w-0 shrink">
        <div className="flex items-center gap-1 lg:gap-1.5 xl:gap-2.5">
          {items.map((item) => {
            const Icon = item.icon;
            const pct = Math.min(100, (item.value / Math.max(1, item.cap)) * 100);
            const isFull = item.value >= item.cap;
            return (
              <div
                key={item.key}
                className="min-w-[30px] lg:min-w-[52px] xl:min-w-[66px]"
                title={
                  item.key === 'food'
                    ? `Food: ${item.value} / ${item.cap}\nEnergy: ${nutrition.energyRatio}% (Seeds/Nectar/Aphids)\nProtein: ${nutrition.proteinRatio}% (Kills/Bosses)${nutrition.lowProtein ? '\n⚠ Low Protein: -35% Egg speed!' : ''}`
                    : `${item.label}: ${item.value} / ${item.cap}`
                }
              >
                <div className="flex items-center justify-between gap-0.5 text-[10px] lg:text-xs">
                  <span className={`flex items-center gap-0.5 font-semibold ${item.color}`}>
                    <Icon className="h-3 w-3 shrink-0" />
                    <span className="tabular-nums">{item.value}</span>
                  </span>
                  {item.key === 'food' ? (
                    <span
                      className={`hidden lg:inline text-[8px] lg:text-[9px] tabular-nums font-bold ${
                        netFoodRatePerMin >= 0 ? 'text-emerald-300' : 'text-red-400'
                      }`}
                      title={`Net Food Rate: ${netFoodRatePerMin >= 0 ? '+' : ''}${netFoodRatePerMin}/m`}
                    >
                      {netFoodRatePerMin >= 0 ? `+${netFoodRatePerMin}` : netFoodRatePerMin}
                      <span className="hidden xl:inline">/m</span>
                    </span>
                  ) : (
                    <span className={`hidden xl:inline text-[9px] tabular-nums ${isFull ? 'text-orange-400 font-semibold' : 'text-[#cbbba0]/60'}`}>
                      /{item.cap}
                    </span>
                  )}
                </div>
                <div className="mt-0.5 h-1 w-full overflow-hidden rounded-full bg-black/50">
                  <div className={`h-full rounded-full transition-all duration-150 ${isFull ? 'bg-orange-400' : item.bar}`} style={{ width: `${pct}%` }} />
                </div>
                {item.key === 'food' && (
                  <div className="mt-0.5 flex h-[3px] w-full overflow-hidden rounded-full bg-black/60" title={`Energy ${nutrition.energyRatio}% / Protein ${nutrition.proteinRatio}%`}>
                    <div className="h-full bg-yellow-300 transition-all duration-200" style={{ width: `${nutrition.energyRatio}%` }} />
                    <div className={`h-full transition-all duration-200 ${nutrition.lowProtein ? 'bg-red-500' : 'bg-rose-400'}`} style={{ width: `${nutrition.proteinRatio}%` }} />
                  </div>
                )}
              </div>
            );
          })}

          <div className="pl-1.5 border-l border-[#857253]/35 flex items-center gap-1 text-[10px] lg:text-xs" title={`Population · Eggs ready: ${queen.eggs}/${queen.maxEggs}`}>
            <Users className="h-3 w-3 text-emerald-300" />
            <span className={`tabular-nums font-semibold ${isStarving || population >= maxPopulation ? 'text-orange-300' : 'text-emerald-100'}`}>
              {population}/{maxPopulation}
            </span>
          </div>

          <button
            onClick={() => commands?.toggleTacticalMap()}
            title="Territory Outposts owned — Strategic drop-offs, trickles & vision. Eliminate all Enemy Queens to Win (Click or press M)"
            className="hud-button hidden md:flex items-center gap-0.5 rounded-lg px-1.5 py-0.5 text-[10px] font-bold text-sky-200 cursor-pointer shrink-0"
          >
            <Flag className="h-3 w-3 text-sky-300" />
            <span className="tabular-nums">{playerTerritoryCount}/{territories.length || 8}</span>
          </button>

          <button
            onClick={() => commands?.cycleIdleWorker()}
            disabled={idleWorkerCount === 0}
            title="Cycle Idle Worker (Tab)"
            className={`hud-button flex shrink-0 items-center gap-0.5 rounded-lg px-1.5 py-0.5 text-[10px] font-bold cursor-pointer ${
              idleWorkerCount > 0 ? '!border-amber-400/75 text-amber-200' : 'text-[#cbbba0]/50'
            }`}
          >
            <Pickaxe className="h-3 w-3" />
            <span className="tabular-nums">{idleWorkerCount}</span>
          </button>
        </div>
      </div>

      {/* Center: 4-Colony Queens + Weather + Timer */}
      <div className="hud-panel flex items-center gap-1 lg:gap-2 rounded-xl px-1.5 py-1 lg:px-2.5 lg:py-1.5 text-[10px] shrink-0">
        <div className="flex items-center gap-0.5 lg:gap-1">
          {colonies.map((c) => (
            <div
              key={c.factionId}
              title={`${c.shortName}: ${c.hqAlive ? (c.seenByPlayer ? `${Math.round(c.hqHpPct * 100)}% HQ HP` : 'Queen Alive') : 'Eliminated'}`}
              className={`flex items-center gap-0.5 lg:gap-1 rounded-md border px-1 py-0.5 ${
                c.hqAlive ? 'bg-black/38 border-[#857253]/35' : 'bg-black/25 border-white/10 opacity-45 line-through'
              }`}
            >
              {c.hqAlive ? (
                <Crown className="h-2.5 w-2.5 shrink-0" style={{ color: c.color }} />
              ) : (
                <Skull className="h-2.5 w-2.5 shrink-0 text-neutral-400" />
              )}
              {c.hqAlive && (
                <div className="h-1.5 w-3 lg:w-5 overflow-hidden rounded-full bg-black/60">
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

        {/* Dynamic Weather Indicator + Forecast */}
        <div
          title={weatherTooltip}
          className={`flex items-center gap-0.5 lg:gap-1 rounded-md border px-1 lg:px-1.5 py-0.5 font-semibold ${WEATHER_STYLE[weather.current]} ${
            weather.forecastActive ? 'raid-pulse' : ''
          }`}
        >
          <WeatherIcon className="h-3 w-3 shrink-0" />
          <span className="hidden xl:inline">{weather.forecastActive && weather.nextName ? `→ ${weather.nextName.split(' ')[0]}` : weather.name.split(' ')[0]}</span>
          <span className="font-mono tabular-nums opacity-85 text-[9px] lg:text-[10px]">{Math.ceil(weather.remainingSeconds)}s</span>
        </div>

        <div className="px-1 lg:px-1.5 py-0.5 rounded-md bg-black/45 border border-[#857253]/30 font-mono text-[9px] lg:text-[10px] text-amber-100 tabular-nums font-semibold">
          {formatTime(elapsedSeconds)}
        </div>
        <button
          onClick={() =>
            commands?.setDifficulty(
              difficulty === 'easy' ? 'normal' : difficulty === 'normal' ? 'hard' : 'easy',
            )
          }
          title={`AI Raid Difficulty: ${difficulty.toUpperCase()} (Click to cycle Easy / Normal / Hard)`}
          className={`inline-flex rounded-md border px-1 lg:px-1.5 py-0.5 text-[8px] lg:text-[9px] font-bold uppercase cursor-pointer ${
            difficulty === 'hard'
              ? 'border-red-400/55 bg-red-950/60 text-red-200'
              : difficulty === 'easy'
                ? 'border-emerald-400/55 bg-emerald-950/60 text-emerald-200'
                : 'border-amber-400/45 bg-amber-950/50 text-amber-200'
          }`}
        >
          <span className="hidden lg:inline">{difficulty}</span>
          <span className="lg:hidden">{difficulty[0]}</span>
        </button>
        <span className="hidden xl:inline text-[9px] font-mono text-[#cbbba0]/60 tabular-nums">{fps}fps</span>
      </div>

      {/* Right: Nest / Tech / Quick Controls */}
      <div className="hud-panel flex items-center gap-0.5 lg:gap-1 rounded-xl px-1 py-1 lg:px-2 lg:py-1.5 shrink-0">
        <button
          onClick={() => commands?.toggleUnderground()}
          className="hud-button flex items-center gap-1 rounded-lg px-1.5 py-1 text-[10px] font-bold text-amber-200 cursor-pointer"
          title="Underground Nest & Fungus Gardens (` or Backspace)"
        >
          <Layers className="h-3 w-3 lg:h-3.5 lg:w-3.5 text-amber-300" />
          <span className="hidden xl:inline">Nest</span>
        </button>
        <button
          onClick={() => commands?.toggleTechPanel()}
          className="hud-button flex items-center gap-0.5 lg:gap-1 rounded-lg px-1 lg:px-1.5 py-1 text-[10px] font-bold text-lime-200 cursor-pointer"
          title="Colony Evolution Tech Tree (U)"
        >
          <FlaskConical className="h-3 w-3 lg:h-3.5 lg:w-3.5 text-lime-300" />
          <span className="hidden xl:inline">Tech</span>
          <span className="text-[8px] lg:text-[9px] opacity-80 tabular-nums">{researchedTechs.length}/6</span>
        </button>
        <button
          onClick={() => commands?.toggleNotifications()}
          className="hud-button hidden sm:flex h-6 w-6 lg:h-7 lg:w-7 items-center justify-center rounded-lg text-amber-200 cursor-pointer"
          title="Event Notification Log"
        >
          <Bell className="h-3.5 w-3.5" />
        </button>
        <button
          onClick={() => commands?.toggleSaveLoadModal()}
          className="hud-button flex h-6 w-6 lg:h-7 lg:w-7 items-center justify-center rounded-lg text-emerald-200 cursor-pointer"
          title="Save / Load Slots (v6)"
        >
          <Save className="h-3 w-3 lg:h-3.5 lg:w-3.5" />
        </button>
        <button
          onClick={() => commands?.toggleSettingsModal()}
          className="hud-button flex h-6 w-6 lg:h-7 lg:w-7 items-center justify-center rounded-lg text-[#e6dac6] cursor-pointer"
          title="Settings & Audio Mixer"
        >
          <Settings className="h-3 w-3 lg:h-3.5 lg:w-3.5" />
        </button>
        <button
          onClick={() => commands?.returnToMainMenu()}
          className="hud-button flex h-6 w-6 lg:h-7 lg:w-7 items-center justify-center rounded-lg text-sky-200 cursor-pointer"
          title="Main Menu"
        >
          <Menu className="h-3 w-3 lg:h-3.5 lg:w-3.5" />
        </button>
        <button
          onClick={() => commands?.focusHomeHQ()}
          className="hud-button hidden xl:flex h-6 w-6 lg:h-7 lg:w-7 items-center justify-center rounded-lg text-amber-100 cursor-pointer"
          title="Focus Queen's Chamber (Space)"
        >
          <Home className="h-3.5 w-3.5 text-sky-300" />
        </button>
        <button
          onClick={() => commands?.selectAllCombatUnits()}
          className="hud-button hidden xl:flex h-6 w-6 lg:h-7 lg:w-7 items-center justify-center rounded-lg text-amber-100 cursor-pointer"
          title="Select All Combat Units (F)"
        >
          <Swords className="h-3.5 w-3.5 text-amber-300" />
        </button>
        <button
          onClick={() => commands?.togglePause()}
          className="hud-button flex h-6 w-6 lg:h-7 lg:w-7 items-center justify-center rounded-lg text-amber-100 cursor-pointer"
          title={paused ? 'Resume (P)' : 'Pause (P)'}
        >
          {paused ? <Play className="h-3 w-3 text-emerald-300" /> : <Pause className="h-3 w-3" />}
        </button>
        <button
          onClick={() => commands?.toggleMute()}
          className="hud-button flex h-6 w-6 lg:h-7 lg:w-7 items-center justify-center rounded-lg text-amber-100 cursor-pointer"
          title={muted ? 'Unmute Audio' : 'Mute Audio'}
        >
          {muted ? <VolumeX className="h-3 w-3 text-red-300" /> : <Volume2 className="h-3 w-3 text-amber-200" />}
        </button>
        <button
          onClick={() => commands?.toggleHelp()}
          className="hud-button flex h-6 w-6 lg:h-7 lg:w-7 items-center justify-center rounded-lg text-amber-100 cursor-pointer"
          title="Controls & Guide"
        >
          <HelpCircle className="h-3 w-3 text-amber-200/90" />
        </button>
      </div>
    </header>
  );
}
