import { useState } from 'react';
import {
  BookOpen,
  Crown,
  FolderOpen,
  Play,
  RefreshCw,
  Settings,
  Shield,
  Sparkles,
  Swords,
} from 'lucide-react';
import { useGameStore } from '../../store/gameStore';
import type { DifficultyId, GameMode } from '../../types/game';

/**
 * Full-screen TERRA COLONY Main Menu (*The Myrmid Chronicle*) with live animated canvas backdrop,
 * Campaign/Sandbox setup flow, Continue, Load Slots, Lore Archive, Settings, and Credits.
 */
export function MainMenu() {
  const onTitleScreen = useGameStore((s) => s.onTitleScreen);
  const saveSlots = useGameStore((s) => s.saveSlots);
  const settings = useGameStore((s) => s.settings);
  const commands = useGameStore((s) => s.commands);

  const [view, setView] = useState<'home' | 'new_game' | 'credits'>('home');
  const [mode, setMode] = useState<GameMode>('campaign');
  const [difficulty, setDifficulty] = useState<DifficultyId>('normal');
  const [seedInput, setSeedInput] = useState('4207');

  if (!onTitleScreen) return null;

  const latestSave =
    saveSlots.length > 0
      ? [...saveSlots].sort((a, b) => Date.parse(b.savedAt) - Date.parse(a.savedAt))[0]
      : null;

  const launch = () => {
    const parsedSeed = Number.parseInt(seedInput, 10);
    const seed = Number.isFinite(parsedSeed) && parsedSeed > 0 ? parsedSeed : Math.floor(Math.random() * 90000) + 1000;
    commands?.startNewMatch(mode, difficulty, seed);
  };

  return (
    <div className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-[#0f0c09]/82 p-4">
      {/* Subtle atmospheric amber/meadow radial backdrop */}
      <div
        className={`pointer-events-none absolute inset-0 ${settings.reducedMotion ? '' : 'animate-pulse'}`}
        style={{
          background:
            'radial-gradient(circle at 22% 76%, rgba(86,116,60,0.22) 0%, transparent 45%), radial-gradient(circle at 78% 24%, rgba(180,104,45,0.2) 0%, transparent 45%), radial-gradient(circle at 50% 50%, rgba(18,14,10,0.5) 0%, rgba(12,9,7,0.92) 85%)',
          animationDuration: '8s',
        }}
      />

      <div className="hud-panel relative z-10 w-full max-w-xl rounded-2xl p-6 lg:p-8 text-center shadow-2xl">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-amber-400/60 bg-amber-500/15 text-amber-300 shadow-lg">
          <Crown className="h-8 w-8" />
        </div>

        <h1 className="mt-3 text-3xl lg:text-4xl font-black tracking-[0.16em] text-amber-100 uppercase">
          TERRA COLONY
        </h1>
        <p className="mt-1 text-xs font-semibold uppercase tracking-[0.26em] text-sky-300/90">
          The Myrmid Chronicle
        </p>

        {view === 'home' && (
          <>
            <p className="mx-auto mt-3 max-w-md text-xs leading-relaxed text-[#e6dac6]/82">
              Ecological upheaval splits the Great Loam Basin. Guide your young Queen across eight living
              biomes, establish autonomous outposts, run physical supply convoys, uncover First Brood relics,
              and decide the legacy of your civilization.
            </p>

            <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {latestSave && (
                <button
                  onClick={() => commands?.loadGame(latestSave.slotId)}
                  className="hud-button sm:col-span-2 flex items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-bold text-emerald-200 !border-emerald-400/60 cursor-pointer"
                >
                  <Play className="h-4 w-4 text-emerald-300" />
                  Continue ({latestSave.label} · {latestSave.chapterTitle})
                </button>
              )}

              <button
                onClick={() => setView('new_game')}
                className="hud-button flex items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-bold text-amber-100 !border-amber-400/60 cursor-pointer"
              >
                <Sparkles className="h-4 w-4 text-amber-300" />
                New Game
              </button>

              <button
                onClick={() => commands?.toggleSaveLoadModal()}
                className="hud-button flex items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-bold text-sky-200 cursor-pointer"
              >
                <FolderOpen className="h-4 w-4 text-sky-300" />
                Load Game
              </button>

              <button
                onClick={() => commands?.toggleLoreModal()}
                className="hud-button flex items-center justify-center gap-2 rounded-xl py-2 text-xs font-bold text-purple-200 cursor-pointer"
              >
                <BookOpen className="h-3.5 w-3.5 text-purple-300" />
                Lore &amp; Story
              </button>

              <button
                onClick={() => commands?.toggleSettingsModal()}
                className="hud-button flex items-center justify-center gap-2 rounded-xl py-2 text-xs font-bold text-[#e6dac6] cursor-pointer"
              >
                <Settings className="h-3.5 w-3.5 text-amber-200" />
                Settings
              </button>
            </div>

            <div className="mt-4 flex items-center justify-center gap-4 text-[10px] text-[#cbbba0]/70">
              <button onClick={() => setView('credits')} className="hover:text-amber-200 cursor-pointer underline-offset-2 hover:underline">
                Credits &amp; Licenses
              </button>
              <span>·</span>
              <span>16384×16384 World · Local-First Saves (v6)</span>
            </div>
          </>
        )}

        {view === 'new_game' && (
          <div className="mt-5 text-left space-y-3.5">
            <div>
              <div className="text-[10px] font-bold uppercase tracking-wider text-amber-200/90 mb-1.5">Game Mode</div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => setMode('campaign')}
                  className={`hud-button flex flex-col items-start rounded-xl p-2.5 text-left cursor-pointer ${
                    mode === 'campaign' ? '!border-amber-300 !bg-amber-900/50' : ''
                  }`}
                >
                  <span className="flex items-center gap-1.5 text-xs font-bold text-amber-100">
                    <BookOpen className="h-3.5 w-3.5 text-amber-300" /> Campaign
                  </span>
                  <span className="mt-0.5 text-[10px] text-[#cbbba0]/80">6 chapters, lore relics, choices &amp; 3 endings</span>
                </button>
                <button
                  onClick={() => setMode('sandbox')}
                  className={`hud-button flex flex-col items-start rounded-xl p-2.5 text-left cursor-pointer ${
                    mode === 'sandbox' ? '!border-sky-300 !bg-sky-900/50' : ''
                  }`}
                >
                  <span className="flex items-center gap-1.5 text-xs font-bold text-sky-100">
                    <Swords className="h-3.5 w-3.5 text-sky-300" /> Sandbox
                  </span>
                  <span className="mt-0.5 text-[10px] text-[#cbbba0]/80">Free-form 4-faction RTS warfare</span>
                </button>
              </div>
            </div>

            <div>
              <div className="text-[10px] font-bold uppercase tracking-wider text-amber-200/90 mb-1.5">Difficulty</div>
              <div className="grid grid-cols-3 gap-2">
                {(['easy', 'normal', 'hard'] as DifficultyId[]).map((d) => (
                  <button
                    key={d}
                    onClick={() => setDifficulty(d)}
                    className={`hud-button rounded-lg py-1.5 text-xs font-bold uppercase cursor-pointer ${
                      difficulty === d ? '!border-emerald-300 !bg-emerald-900/50 text-emerald-100' : 'text-[#d8ccb8]'
                    }`}
                  >
                    {d}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="text-[10px] font-bold uppercase tracking-wider text-amber-200/90 mb-1">World Seed</div>
              <div className="flex gap-2">
                <input
                  value={seedInput}
                  onChange={(e) => setSeedInput(e.target.value.replace(/[^0-9]/g, '').slice(0, 7))}
                  className="flex-1 rounded-lg border border-[#857253]/50 bg-black/50 px-3 py-1.5 text-xs font-mono text-amber-100 outline-none focus:border-amber-300"
                />
                <button
                  onClick={() => setSeedInput(String(Math.floor(Math.random() * 90000) + 1000))}
                  title="Randomize Seed"
                  className="hud-button flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs text-amber-200 cursor-pointer"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            <div className="flex gap-2 pt-1">
              <button
                onClick={() => setView('home')}
                className="hud-button flex-1 rounded-xl py-2.5 text-xs font-bold text-[#d8ccb8] cursor-pointer"
              >
                Back
              </button>
              <button
                onClick={launch}
                className="hud-button flex-[2] flex items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-bold text-amber-100 !border-amber-300 cursor-pointer"
              >
                <Shield className="h-4 w-4 text-emerald-300" />
                Found the Colony
              </button>
            </div>
          </div>
        )}

        {view === 'credits' && (
          <div className="mt-4 text-left space-y-2.5 text-xs text-[#e6dac6]/85">
            <div className="rounded-xl border border-[#857253]/35 bg-black/40 p-3 space-y-1.5">
              <div className="font-bold text-amber-200">TERRA COLONY — Production Build</div>
              <p className="text-[11px] leading-relaxed">
                Original science-inspired insect civilization RTS built with React 19, TypeScript, Tailwind CSS 4,
                Phaser 4, Zustand, and Web Audio synthesis. All visual textures, procedural maps, and synthesized soundscapes
                are original first-party assets.
              </p>
              <p className="text-[10px] text-[#cbbba0]/75">
                Icons: Lucide React (ISC) · Rendering: Phaser (MIT) · UI: React (MIT) · State: Zustand (MIT).
                See <code className="text-sky-200">ASSET_LICENSES.md</code> for complete attributions.
              </p>
            </div>
            <button
              onClick={() => setView('home')}
              className="hud-button w-full rounded-xl py-2 text-xs font-bold text-amber-100 cursor-pointer"
            >
              Back to Menu
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
