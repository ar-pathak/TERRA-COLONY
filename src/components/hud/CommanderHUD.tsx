import {
  Camera,
  Crown,
  Flame,
  Footprints,
  Megaphone,
  Shield,
  Skull,
  Swords,
} from 'lucide-react';
import { useGameStore } from '../../store/gameStore';

export function CommanderHUD() {
  const commander = useGameStore((s) => s.commander);
  const commands = useGameStore((s) => s.commands);

  const hpPct = Math.max(0, Math.min(100, (commander.hp / Math.max(1, commander.maxHp)) * 100));
  const strikeReady = commander.alive && commander.strikeCooldown <= 0;
  const cryReady = commander.alive && commander.warCryCooldown <= 0;

  return (
    <div className="hud-panel pointer-events-auto flex flex-col gap-1 rounded-xl p-1.5 lg:p-2 w-[178px] lg:w-[216px]">
      {/* Portrait + HP / Respawn */}
      <button
        onClick={() => commands?.selectCommander()}
        title="Select & Focus Commander Ant (WASD to move directly)"
        className={`flex items-center gap-2 rounded-lg border px-1.5 py-1 text-left transition cursor-pointer ${
          commander.selected
            ? 'bg-amber-500/20 border-amber-300/80'
            : 'bg-black/35 border-[#857253]/35 hover:border-amber-300/60'
        }`}
      >
        <div className={`flex h-7 w-7 lg:h-8 lg:w-8 shrink-0 items-center justify-center rounded-lg border ${
          commander.alive
            ? 'bg-amber-500/22 border-amber-300/60 text-amber-200'
            : 'bg-red-950/60 border-red-400/45 text-red-300'
        }`}>
          {commander.alive ? <Crown className="h-4 w-4" /> : <Skull className="h-4 w-4" />}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between text-[10px] font-bold leading-none">
            <span className="text-amber-100 truncate">
              Commander {commander.hasChitinSheen && <span className="text-amber-300" title="Stag Beetle Trophy: +4 Armor, +15% Max HP">★</span>}
            </span>
            <span className="tabular-nums text-[9px] text-amber-200/85">
              {commander.alive ? `${commander.hp}/${commander.maxHp}` : `${Math.ceil(commander.respawnTimer)}s`}
            </span>
          </div>
          <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-black/60">
            {commander.alive ? (
              <div className="h-full rounded-full bg-gradient-to-r from-amber-400 to-yellow-300 transition-all duration-100" style={{ width: `${hpPct}%` }} />
            ) : (
              <div
                className="h-full rounded-full bg-red-400/80"
                style={{ width: `${Math.max(0, 100 - (commander.respawnTimer / 30) * 100)}%` }}
              />
            )}
          </div>
        </div>
      </button>

      {/* Abilities Row: Heavy Mandible Strike (Q) + War Cry (E) + Follow Cam (C) */}
      <div className="grid grid-cols-3 gap-1">
        <button
          onClick={() => commands?.castCommanderStrike()}
          disabled={!strikeReady}
          title="Heavy Mandible Strike (Global Q): 2x burst cone cleave + knockback"
          className="hud-button flex flex-col items-center justify-center rounded-md py-1 px-1 text-[8px] lg:text-[9px] font-bold text-amber-200 cursor-pointer"
        >
          <Flame className="h-3 w-3 text-amber-300" />
          <span className="tabular-nums">
            {commander.strikeCooldown > 0 ? `${Math.ceil(commander.strikeCooldown)}s` : 'Q'}
          </span>
        </button>

        <button
          onClick={() => commands?.castCommanderWarCry()}
          disabled={!cryReady}
          title="War Cry (Global E): +25% ASPD & +15% SPD to nearby allies (6s)"
          className="hud-button flex flex-col items-center justify-center rounded-md py-1 px-1 text-[8px] lg:text-[9px] font-bold text-yellow-200 cursor-pointer"
        >
          <Megaphone className="h-3 w-3 text-yellow-300" />
          <span className="tabular-nums">
            {commander.warCryCooldown > 0 ? `${Math.ceil(commander.warCryCooldown)}s` : 'E'}
          </span>
        </button>

        <button
          onClick={() => commands?.toggleFollowCam()}
          title="Toggle Commander Follow Cam (C or double-tap Space)"
          className={`hud-button flex flex-col items-center justify-center rounded-md py-1 px-1 text-[8px] lg:text-[9px] font-bold cursor-pointer ${
            commander.followCam ? '!border-sky-300 !bg-sky-900/55 text-sky-100' : 'text-[#d8ccb8]'
          }`}
        >
          <Camera className="h-3 w-3" />
          <span>{commander.followCam ? 'Lock' : 'C'}</span>
        </button>
      </div>

      {/* Squad Orders: Follow (G) / Hold (H) / Charge (J) */}
      <div className="grid grid-cols-3 gap-1">
        {(
          [
            { id: 'follow', label: 'G', icon: Footprints, tip: 'Squad Follow Me (G)' },
            { id: 'hold', label: 'H', icon: Shield, tip: 'Squad Hold Position (H)' },
            { id: 'charge', label: 'J', icon: Swords, tip: 'Squad Charge! (J)' },
          ] as const
        ).map((ord) => {
          const Icon = ord.icon;
          const active = commander.squadOrder === ord.id;
          return (
            <button
              key={ord.id}
              onClick={() => commands?.setSquadOrder(ord.id)}
              title={ord.tip}
              className={`hud-button flex items-center justify-center gap-0.5 rounded-md py-0.5 text-[8px] lg:text-[9px] font-bold cursor-pointer ${
                active ? '!border-amber-300 !bg-amber-900/45 text-amber-100' : 'text-[#d8ccb8]'
              }`}
            >
              <Icon className="h-2.5 w-2.5" />
              <span>{ord.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
