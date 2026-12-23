import { create } from 'zustand';
import { FACTIONS } from '../config/factions';
import type { GameCommandAPI, GameHUDState } from '../types/game';

interface GameStoreState extends GameHUDState {
  commands: GameCommandAPI | null;
  setCommands: (commands: GameCommandAPI | null) => void;
  syncHUDState: (snapshot: GameHUDState) => void;
}

const INITIAL_HUD: GameHUDState = {
  ready: false,
  matchStatus: 'playing',
  paused: false,
  muted: false,
  elapsedSeconds: 0,
  playerFactionId: 'black_ants',
  enemyFactionId: 'termites',
  resources: { ...FACTIONS.black_ants.startingResources },
  caps: { ...FACTIONS.black_ants.baseStorageCaps },
  population: 7,
  maxPopulation: 18,
  nurseryCount: 0,
  trainSpeedMult: 1,
  playerHqHpPct: 1,
  enemyHqHpPct: 1,
  buildMode: null,
  raidAlertText: null,
  raidAlertTimer: 0,
  selection: { mode: 'none', count: 0 },
  stats: {
    elapsedSeconds: 0,
    unitsTrained: 0,
    buildingsBuilt: 0,
    enemiesDefeated: 0,
    unitsLost: 0,
    resourcesGathered: { food: 0, material: 0, water: 0 },
  },
  camera: { x: 0, y: 0, width: 1280, height: 720, zoom: 1 },
  minimapEntities: [],
  minimapPings: [],
  minimapTerrainUrl: null,
  showHelp: false,
};

export const useGameStore = create<GameStoreState>((set) => ({
  ...INITIAL_HUD,
  commands: null,
  setCommands: (commands) => set({ commands }),
  syncHUDState: (snapshot) => set(snapshot),
}));
