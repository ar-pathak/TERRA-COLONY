import { AlertTriangle, Pause } from 'lucide-react';
import { useGameStore } from '../../store/gameStore';
import { ActionPanel } from './ActionPanel';
import { HelpModal } from './HelpModal';
import { Minimap } from './Minimap';
import { ResourceBar } from './ResourceBar';
import { SelectionInspector } from './SelectionInspector';
import { VictoryModal } from './VictoryModal';

export function GameHUD() {
  const ready = useGameStore((s) => s.ready);
  const paused = useGameStore((s) => s.paused);
  const matchStatus = useGameStore((s) => s.matchStatus);
  const raidAlertText = useGameStore((s) => s.raidAlertText);

  if (!ready) return null;

  return (
    <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between">
      {/* Top Bar */}
      <div>
        <ResourceBar />

        {/* Dynamic Alert Badges */}
        <div className="flex flex-col items-center gap-1.5 mt-1 px-4">
          {raidAlertText && matchStatus === 'playing' && (
            <div className="raid-pulse flex items-center gap-2 rounded-full bg-red-950/90 border border-red-400/70 px-4 py-1.5 text-xs font-bold text-red-100 shadow-lg">
              <AlertTriangle className="h-4 w-4 text-red-300" />
              <span>{raidAlertText}</span>
            </div>
          )}

          {paused && matchStatus === 'playing' && (
            <div className="hud-panel flex items-center gap-2 rounded-full px-4 py-1 text-xs font-bold uppercase tracking-widest text-amber-200">
              <Pause className="h-3.5 w-3.5" />
              <span>Paused</span>
            </div>
          )}
        </div>
      </div>

      {/* Bottom Bar: Inspector | Action / Build Panel | Live Minimap */}
      <footer className="flex items-end justify-between gap-2 p-2.5 max-lg:overflow-x-auto">
        <div className="shrink-0">
          <SelectionInspector />
        </div>
        <div className="min-w-0 flex-1 flex justify-center">
          <ActionPanel />
        </div>
        <div className="shrink-0">
          <Minimap />
        </div>
      </footer>

      <HelpModal />
      <VictoryModal />
    </div>
  );
}
