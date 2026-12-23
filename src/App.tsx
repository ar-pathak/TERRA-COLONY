import { useEffect, useRef } from 'react';
import type Phaser from 'phaser';
import { GameHUD } from './components/hud/GameHUD';
import { createPhaserGame } from './game/createPhaserGame';
import { useGameStore } from './store/gameStore';

export function App() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const gameRef = useRef<Phaser.Game | null>(null);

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
      <GameHUD />
    </main>
  );
}

export default App;
