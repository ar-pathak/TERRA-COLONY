import { X } from 'lucide-react';
import { useGameStore } from '../../store/gameStore';

export function HelpModal() {
  const showHelp = useGameStore((s) => s.showHelp);
  const commands = useGameStore((s) => s.commands);

  if (!showHelp) return null;

  const controls = [
    ['WASD', 'Directly pilot the Commander Ant (Senapati)'],
    ['Q / E (Global)', 'Heavy Mandible Strike / War Cry Rally'],
    ['B', 'Categorized Build Menu (Economy / Military / Research / Defence / Traps / Infra)'],
    ['R (in Build Mode)', 'Rotate Wall preview 90°'],
    ['M', 'Full-Screen Tactical World Map (R-Click: Move)'],
    ['C / Double-Space', 'Toggle smooth Commander Follow Cam'],
    ['Arrow Keys / Mid-Drag', 'Free RTS camera panning & scouting'],
    ['G / H / J', 'Squad Orders: Follow / Hold / Charge'],
    ['L', 'Feed / Level Up Queen (Eggs & Unlocks)'],
    ['Z / X / Y / V / N', 'Hatch Worker / Soldier / Scout / Spitter / Guard'],
    ['T / O / 5 / 6', 'Hatch Archer / Tank / Assassin / Siege Beetle'],
    ['I / R', 'Hatch Honeypot Medic / Exploding Bomber Ant'],
    ['` / Backspace', 'Underground Nest (Seal Entrance, Tunnels, Guards)'],
    ['K + Left-Click', 'Attack-Move selected units (uses active Formation)'],
    ['Tab / U / F / P', 'Idle Worker / Tech Tree / All Army / Pause'],
    ['Ctrl + 1..4 / 1..4', 'Assign / Recall control groups (Build closed)'],
    ['Esc / Right-Click', 'Cancel mode / Contextual RTS order'],
  ];

  return (
    <div className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-black/78 p-3">
      <div className="hud-panel w-full max-w-lg rounded-2xl p-4 lg:p-5 text-xs">
        <div className="flex items-center justify-between border-b border-[#857253]/35 pb-2">
          <h3 className="text-sm font-bold uppercase tracking-wider text-amber-200">
            Terra Colony — Controls &amp; 4 Factions
          </h3>
          <button
            onClick={() => commands?.toggleHelp()}
            className="hud-button flex h-7 w-7 items-center justify-center rounded-lg cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-2.5 grid grid-cols-1 gap-1 max-h-[46vh] overflow-y-auto pr-1">
          {controls.map(([key, desc]) => (
            <div key={key} className="flex items-center justify-between gap-2 rounded-lg bg-black/32 px-2.5 py-1">
              <span className="font-mono text-[10px] font-semibold text-sky-200">{key}</span>
              <span className="text-right text-[10px] text-[#e6dac6]/85">{desc}</span>
            </div>
          ))}
        </div>

        <div className="mt-2.5 rounded-lg bg-black/40 border border-[#857253]/35 px-2.5 py-1.5 text-[10px] text-[#e6dac6]/90">
          <strong className="text-amber-200">3 Victory Paths:</strong>{' '}
          <span className="text-red-200">Military</span> (Eliminate 3 enemy Queens) ·{' '}
          <span className="text-sky-200">Territorial</span> (Hold 6/8 Outposts for 90s) ·{' '}
          <span className="text-emerald-200">Economic</span> (Queen Lv.5 + 1500F/1200M/1000W for 30s)
        </div>

        <div className="mt-2 grid grid-cols-2 gap-1.5 text-[10px]">
          <div className="rounded-lg bg-sky-500/12 border border-sky-400/30 p-2 text-sky-100">
            <div className="font-bold">SW · Black Ants (You)</div>
            <div className="opacity-85">Green Meadows: +20% SPD, Seeds &amp; Nectar</div>
          </div>
          <div className="rounded-lg bg-red-500/12 border border-red-400/30 p-2 text-red-100">
            <div className="font-bold">NW · Red Fire Ants</div>
            <div className="opacity-85">Drylands: Scarce Water, +25% ASPD, Burn</div>
          </div>
          <div className="rounded-lg bg-amber-500/12 border border-amber-400/30 p-2 text-amber-100">
            <div className="font-bold">NE · Termites</div>
            <div className="opacity-85">Rotten Forest: Rich Fungi, +30% Armor</div>
          </div>
          <div className="rounded-lg bg-purple-500/12 border border-purple-400/30 p-2 text-purple-100">
            <div className="font-bold">SE · Shadow Spiders</div>
            <div className="opacity-85">Dark Hollows: Prey, Fungi &amp; Web Traps</div>
          </div>
        </div>
      </div>
    </div>
  );
}
