import { X } from 'lucide-react';
import { useGameStore } from '../../store/gameStore';

export function HelpModal() {
  const showHelp = useGameStore((s) => s.showHelp);
  const commands = useGameStore((s) => s.commands);

  if (!showHelp) return null;

  const controls = [
    ['Arrow Keys / Mid-Drag', 'Pan camera across the 3200×3200 map'],
    ['Mouse Wheel', 'Zoom in / out (0.5x – 1.8x)'],
    ['Left-Click / Drag Box', 'Select (prioritizes Soldiers/Scouts over Workers)'],
    ['Double-Click Unit', 'Select all visible units of same type'],
    ['Ctrl + 1..4 / 1..4', 'Assign / Recall control groups'],
    ['Tab', 'Cycle & focus Idle Workers'],
    ['A + Left-Click', 'Attack-Move selected units'],
    ['S', 'Stop / Hold selected units'],
    ['Q / W / E / T', 'Build Nursery / Storage / Wall / Spitter Mound'],
    ['Z / X / C / V', 'Train Worker / Soldier / Scout / Acid Spitter'],
    ['U', 'Open Colony Evolution Tech Tree'],
    ['F / Space / P', 'All Combat / HQ (or Alert!) / Pause'],
    ['Esc / Right-Click', 'Cancel build or Attack-Move mode'],
  ];

  return (
    <div className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-black/58 backdrop-blur-xs p-3">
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

        <div className="mt-3 grid grid-cols-2 gap-1.5 text-[10px]">
          <div className="rounded-lg bg-sky-500/12 border border-sky-400/30 p-2 text-sky-100">
            <div className="font-bold">SW · Black Ants (You)</div>
            <div className="opacity-85">Garden Soil: +20% SPD, +HP Regen</div>
          </div>
          <div className="rounded-lg bg-red-500/12 border border-red-400/30 p-2 text-red-100">
            <div className="font-bold">NW · Red Fire Ants</div>
            <div className="opacity-85">Dry Sand: +25% ATK SPD, Burn DoT</div>
          </div>
          <div className="rounded-lg bg-amber-500/12 border border-amber-400/30 p-2 text-amber-100">
            <div className="font-bold">NE · Termites</div>
            <div className="opacity-85">Rotting Wood: +30% Armor, Strong Walls</div>
          </div>
          <div className="rounded-lg bg-purple-500/12 border border-purple-400/30 p-2 text-purple-100">
            <div className="font-bold">SE · Shadow Spiders</div>
            <div className="opacity-85">Dark Hollows: Ambush DMG, Web Traps</div>
          </div>
        </div>
      </div>
    </div>
  );
}
