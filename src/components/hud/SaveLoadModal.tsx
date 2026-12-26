import { useState } from 'react';
import { FolderOpen, Save, Trash2, X } from 'lucide-react';
import { SAVE_SLOTS } from '../../game/systems/SaveLoadSystem';
import { useGameStore } from '../../store/gameStore';

function formatTime(sec: number): string {
  const s = Math.floor(Math.max(0, sec));
  return `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, '0')}s`;
}

export function SaveLoadModal() {
  const show = useGameStore((s) => s.showSaveLoadModal);
  const saveSlots = useGameStore((s) => s.saveSlots);
  const onTitleScreen = useGameStore((s) => s.onTitleScreen);
  const commands = useGameStore((s) => s.commands);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);

  if (!show) return null;

  const byId = new Map(saveSlots.map((s) => [s.slotId, s]));

  return (
    <div className="pointer-events-auto fixed inset-0 z-[60] flex items-center justify-center bg-black/78 p-3">
      <div className="hud-panel w-full max-w-lg rounded-2xl p-4 lg:p-5 text-xs space-y-3">
        <div className="flex items-center justify-between border-b border-[#857253]/35 pb-2">
          <h3 className="text-sm font-bold uppercase tracking-wider text-amber-200">
            Save &amp; Load Slots (Schema v6 · IndexedDB)
          </h3>
          <button
            onClick={() => commands?.toggleSaveLoadModal()}
            className="hud-button flex h-7 w-7 items-center justify-center rounded-lg cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-2">
          {SAVE_SLOTS.map((slotId) => {
            const meta = byId.get(slotId);
            const label =
              slotId === 'autosave'
                ? 'Autosave'
                : slotId === 'slot_1'
                  ? 'Slot 1'
                  : slotId === 'slot_2'
                    ? 'Slot 2'
                    : 'Slot 3';
            return (
              <div
                key={slotId}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#857253]/35 bg-black/40 p-2.5"
              >
                <div className="min-w-0">
                  <div className="font-bold text-amber-100">
                    {label}{' '}
                    {meta && (
                      <span className="ml-1 rounded bg-sky-500/20 border border-sky-400/35 px-1.5 py-0.2 text-[9px] text-sky-200 uppercase">
                        {meta.gameMode} · {meta.difficulty}
                      </span>
                    )}
                  </div>
                  {meta ? (
                    <div className="text-[10px] text-[#cbbba0]/80 mt-0.5 tabular-nums">
                      {meta.chapterTitle} · {formatTime(meta.elapsedSeconds)} · {meta.unitCount} units · {meta.outpostCount} outposts
                      <div className="text-[9px] text-[#cbbba0]/55">{new Date(meta.savedAt).toLocaleString()}</div>
                    </div>
                  ) : (
                    <div className="text-[10px] text-[#cbbba0]/50 mt-0.5">Empty Slot</div>
                  )}
                </div>

                <div className="flex items-center gap-1.5">
                  {!onTitleScreen && slotId !== 'autosave' && (
                    <button
                      onClick={() => commands?.saveGame(slotId)}
                      className="hud-button flex items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-bold text-emerald-200 cursor-pointer"
                    >
                      <Save className="h-3 w-3" /> Save
                    </button>
                  )}
                  {meta && (
                    <>
                      <button
                        onClick={() => commands?.loadGame(slotId)}
                        className="hud-button flex items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-bold text-sky-200 cursor-pointer"
                      >
                        <FolderOpen className="h-3 w-3" /> Load
                      </button>
                      {confirmDelete === slotId ? (
                        <button
                          onClick={() => {
                            commands?.deleteSaveSlot(slotId);
                            setConfirmDelete(null);
                          }}
                          className="rounded-lg border border-red-400 bg-red-900/70 px-2 py-1 text-[10px] font-bold text-red-100 cursor-pointer"
                        >
                          Confirm?
                        </button>
                      ) : (
                        <button
                          onClick={() => setConfirmDelete(slotId)}
                          title="Delete save slot"
                          className="hud-button flex h-7 w-7 items-center justify-center rounded-lg text-red-300 cursor-pointer"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      )}
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
