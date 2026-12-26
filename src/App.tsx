import { useEffect, useRef } from 'react';
import type Phaser from 'phaser';
import { GameHUD } from './components/hud/GameHUD';
import { createPhaserGame } from './game/createPhaserGame';
import { useGameStore } from './store/gameStore';

export function App() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const gameRef = useRef<Phaser.Game | null>(null);
  const ready = useGameStore((s) => s.ready);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || gameRef.current) return;

    const game = createPhaserGame(el);
    gameRef.current = game;

    return () => {
      useGameStore.getState().setCommands(null);
      game.destroy(true);
      gameRef.current = null;
    };
  }, []);

  return (
    <main className="relative h-screen w-screen overflow-hidden bg-[#14110e]">
      <div
        ref={containerRef}
        className="h-full w-full"
        onContextMenu={(e) => e.preventDefault()}
      />
      {!ready && (
        <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#14110e] text-amber-200 gap-3">
          <div className="h-10 w-10 rounded-full border-2 border-amber-400/30 border-t-amber-300 animate-spin" />
          <div className="text-sm font-black tracking-[0.22em] uppercase">TERRA COLONY</div>
          <div className="text-[11px] text-[#cbbba0]/70">Preparing the Great Loam Basin…</div>
        </div>
      )}
      <GameHUD />
    </main>
  );
}

export default App;
