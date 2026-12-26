import { AlertTriangle, Flag, Pause, ShieldAlert, Trophy } from 'lucide-react';
import { FACTIONS } from '../../config/factions';
import { useGameStore } from '../../store/gameStore';
import { ActionPanel } from './ActionPanel';
import {
  CampaignTracker,
  LoreArchiveModal,
  LoreDiscoveryToast,
  StrategicChoiceModal,
} from './CampaignPanels';
import { CommanderHUD } from './CommanderHUD';
import { HelpModal } from './HelpModal';
import { MainMenu } from './MainMenu';
import { Minimap } from './Minimap';
import { NotificationDrawer } from './NotificationDrawer';
import { OutpostConvoyPanel } from './OutpostConvoyPanel';
import { QueenEvolutionModal } from './QueenEvolutionModal';
import { QueenWidget } from './QueenWidget';
import { ResourceBar } from './ResourceBar';
import { SaveLoadModal } from './SaveLoadModal';
import { SelectionInspector } from './SelectionInspector';
import { SettingsModal } from './SettingsModal';
import { TacticalMapModal } from './TacticalMapModal';
import { TechPanel } from './TechPanel';
import { UndergroundModal } from './UndergroundModal';
import { VictoryModal } from './VictoryModal';

export function GameHUD() {
  const ready = useGameStore((s) => s.ready);
  const onTitleScreen = useGameStore((s) => s.onTitleScreen);
  const paused = useGameStore((s) => s.paused);
  const matchStatus = useGameStore((s) => s.matchStatus);
  const raidAlertText = useGameStore((s) => s.raidAlertText);
  const underAttackAlert = useGameStore((s) => s.underAttackAlert);
  const activeWorldEvent = useGameStore((s) => s.activeWorldEvent);
  const victoryProgress = useGameStore((s) => s.victoryProgress);
  const saveStatusText = useGameStore((s) => s.saveStatusText);
  const queen = useGameStore((s) => s.queen);
  const commands = useGameStore((s) => s.commands);

  if (!ready) return null;

  if (onTitleScreen) {
    return (
      <>
        <MainMenu />
        <SaveLoadModal />
        <LoreArchiveModal />
        <SettingsModal />
      </>
    );
  }

  return (
    <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between overflow-hidden">
      <div className="flex min-h-0 flex-1 flex-col">
        <div className="shrink-0">
          <ResourceBar />
        </div>

        <div className="flex min-h-0 flex-1 items-start justify-between px-2 lg:px-3 mt-1 gap-2 overflow-hidden">
          <div className="flex max-h-full flex-col items-start overflow-y-auto pr-0.5">
            <CommanderHUD />
            <CampaignTracker />
            <OutpostConvoyPanel />
          </div>

          <div className="flex flex-col items-center gap-1 pt-0.5 flex-1">
            {queen.starving && matchStatus === 'playing' && (
              <div className="raid-pulse flex items-center gap-1.5 rounded-full bg-red-950/92 border border-red-400/85 px-3 py-1 text-[10px] font-bold text-red-100 shadow-lg">
                <AlertTriangle className="h-3.5 w-3.5 text-yellow-300" />
                <span>Queen Starving! Egg laying halted</span>
              </div>
            )}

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

            {victoryProgress.territorialHolder && matchStatus === 'playing' && (
              <div className="raid-pulse flex items-center gap-1.5 rounded-full bg-sky-950/92 border border-sky-300/75 px-3 py-0.5 text-[10px] font-bold text-sky-100 shadow-md">
                <Flag className="h-3 w-3 text-sky-300" />
                <span>
                  {FACTIONS[victoryProgress.territorialHolder].shortName} Territorial Win:{' '}
                  {Math.max(0, Math.ceil(victoryProgress.territorialRequired - victoryProgress.territorialSeconds))}s
                </span>
              </div>
            )}

            {victoryProgress.economicHolder && matchStatus === 'playing' && (
              <div className="raid-pulse flex items-center gap-1.5 rounded-full bg-emerald-950/92 border border-emerald-300/75 px-3 py-0.5 text-[10px] font-bold text-emerald-100 shadow-md">
                <Trophy className="h-3 w-3 text-yellow-300" />
                <span>
                  {FACTIONS[victoryProgress.economicHolder].shortName} Economic Win:{' '}
                  {Math.max(0, Math.ceil(victoryProgress.economicRequired - victoryProgress.economicSeconds))}s
                </span>
              </div>
            )}

            {activeWorldEvent && matchStatus === 'playing' && (
              <div className="pointer-events-auto flex items-center gap-1.5 rounded-full bg-amber-950/90 border border-amber-300/70 px-3 py-0.5 text-[10px] font-bold text-amber-100 shadow-md">
                <span>⚡ {activeWorldEvent.name}</span>
                <span className="font-mono opacity-80">{Math.ceil(activeWorldEvent.remainingSeconds)}s</span>
              </div>
            )}

            {raidAlertText && matchStatus === 'playing' && (
              <div className="raid-pulse flex items-center gap-2 rounded-full bg-[#241c14]/92 border border-amber-400/60 px-3.5 py-1 text-[11px] font-bold text-amber-100 shadow-lg">
                <AlertTriangle className="h-3.5 w-3.5 text-amber-300" />
                <span>{raidAlertText}</span>
              </div>
            )}

            {saveStatusText && (
              <div className="rounded-full bg-emerald-950/92 border border-emerald-400/75 px-3 py-0.5 text-[10px] font-bold text-emerald-100 shadow-md">
                {saveStatusText}
              </div>
            )}

            {paused && matchStatus === 'playing' && (
              <div className="hud-panel flex items-center gap-2 rounded-full px-4 py-1 text-[11px] font-bold uppercase tracking-widest text-amber-200">
                <Pause className="h-3 w-3" />
                <span>Paused</span>
              </div>
            )}
          </div>

          <QueenWidget />
        </div>
      </div>

      <footer className="shrink-0 flex items-end justify-between gap-1.5 p-1.5 lg:gap-2.5 lg:p-3">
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

      <QueenEvolutionModal />
      <UndergroundModal />
      <TacticalMapModal />
      <TechPanel />
      <HelpModal />
      <NotificationDrawer />
      <LoreDiscoveryToast />
      <StrategicChoiceModal />
      <LoreArchiveModal />
      <SaveLoadModal />
      <SettingsModal />
      <VictoryModal />
    </div>
  );
}
