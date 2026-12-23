import { AlertTriangle, Pause, ShieldAlert } from 'lucide-react';
import { useGameStore } from '../../store/gameStore';
import { ActionPanel } from './ActionPanel';
import { HelpModal } from './HelpModal';
import { Minimap } from './Minimap';
import { ResourceBar } from './ResourceBar';
import { SelectionInspector } from './SelectionInspector';
import { TechPanel } from './TechPanel';
import { VictoryModal } from './VictoryModal';

export function GameHUD() {
  const ready = useGameStore((s) => s.ready);
  const paused = useGameStore((s) => s.paused);
  const matchStatus = useGameStore((s) => s.matchStatus);
  const raidAlertText = useGameStore((s) => s.raidAlertText);
  const underAttackAlert = useGameStore((s) => s.underAttackAlert);
  const commands = useGameStore((s) => s.commands);

  if (!ready) return null;

  return (
    <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between">
      <div>
        <ResourceBar />

        <div className="flex flex-col items-center gap-1 mt-0.5 px-3">
          {underAttackAlert && matchStatus === 'playing' && (
            <button
              onClick={() => commands?.jumpToUnderAttack()}
              className="pointer-events-auto raid-pulse flex items-center gap-2 rounded-full bg-red-900/92 border border-red-300/80 px-3.5 py-1 text-[11px] font-bold text-red-50 shadow-lg cursor-pointer hover:bg-red-800"
              title="Click or press Space to jump to attack location"
            >
              <ShieldAlert className="h-3.5 w-3.5 text-yellow-300" />
              <span>{underAttackAlert.text} (Space)</span>
            </button>
          )}

          {raidAlertText && matchStatus === 'playing' && (
            <div className="raid-pulse flex items-center gap-2 rounded-full bg-[#241c14]/92 border border-amber-400/60 px-3.5 py-1 text-[11px] font-bold text-amber-100 shadow-lg">
              <AlertTriangle className="h-3.5 w-3.5 text-amber-300" />
              <span>{raidAlertText}</span>
            </div>
          )}

          {paused && matchStatus === 'playing' && (
            <div className="hud-panel flex items-center gap-2 rounded-full px-4 py-1 text-[11px] font-bold uppercase tracking-widest text-amber-200">
              <Pause className="h-3 w-3" />
              <span>Paused</span>
            </div>
          )}
        </div>
      </div>

      <footer className="flex items-end justify-between gap-1.5 p-1.5 lg:gap-2.5 lg:p-3">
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

      <TechPanel />
      <HelpModal />
      <VictoryModal />
    </div>
  );
}
