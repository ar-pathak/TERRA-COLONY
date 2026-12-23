import { X } from 'lucide-react';
import { useGameStore } from '../../store/gameStore';

export function HelpModal() {
  const showHelp = useGameStore((s) => s.showHelp);
  const commands = useGameStore((s) => s.commands);

  if (!showHelp) return null;

  const controls = [
    ['WASD / Arrows', 'Pan camera across the 3200×3200 map'],
    ['Middle-Mouse Drag', 'Smooth camera drag panning'],
    ['Mouse Wheel', 'Zoom in / out (0.5x – 1.8x)'],
    ['Left-Click / Drag Box', 'Select unit, building, node, or squad'],
    ['Shift + Left-Click', 'Add / toggle unit in selection'],
    ['Right-Click Ground', 'Move squad in formation (or set Rally Point)'],
    ['Right-Click Resource', 'Send Workers to auto-gather & return'],
    ['Right-Click Enemy', 'Order squad to attack target'],
    ['Q / R / E', 'Build Nursery / Storage Pit / Defense Wall'],
    ['1 / 2 / 3', 'Train Worker / Soldier / Scout (HQ or Nursery)'],
    ['F', 'Select all combat units (Soldiers & Scouts)'],
    ['Space', "Center camera on Queen's Chamber"],
    ['P', 'Pause / Resume simulation'],
    ['Esc', 'Cancel build placement mode'],
  ];

  return (
    <div className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-black/55 backdrop-blur-xs p-4">
      <div className="hud-panel w-full max-w-lg rounded-2xl p-5 text-xs">
        <div className="flex items-center justify-between border-b border-[#857253]/35 pb-2.5">
          <h3 className="text-sm font-bold uppercase tracking-wider text-amber-200">
            Terra Colony — Controls &amp; Biomes
          </h3>
          <button
            onClick={() => commands?.toggleHelp()}
            className="hud-button flex h-7 w-7 items-center justify-center rounded-lg cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-3 grid grid-cols-1 gap-1.5 max-h-[55vh] overflow-y-auto pr-1">
          {controls.map(([key, desc]) => (
            <div key={key} className="flex items-center justify-between gap-3 rounded-lg bg-black/32 px-2.5 py-1.5">
              <span className="font-mono text-[11px] font-semibold text-sky-200">{key}</span>
              <span className="text-right text-[11px] text-[#e6dac6]/85">{desc}</span>
            </div>
          ))}
        </div>

        <div className="mt-3 grid grid-cols-2 gap-2 text-[11px]">
          <div className="rounded-lg bg-emerald-500/12 border border-emerald-400/30 p-2 text-emerald-100">
            <div className="font-bold">Garden Soil (Black Ants)</div>
            <div className="opacity-85">+20% Speed &amp; slow HP regen</div>
          </div>
          <div className="rounded-lg bg-amber-500/12 border border-amber-400/30 p-2 text-amber-100">
            <div className="font-bold">Rotting Wood (Termites)</div>
            <div className="opacity-85">+30% Armor · Enemies -10% SPD</div>
          </div>
        </div>
      </div>
    </div>
  );
}
