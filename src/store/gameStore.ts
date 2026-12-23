import { create } from 'zustand';
import { FACTIONS } from '../config/factions';
import type { GameCommandAPI, GameHUDState } from '../types/game';

interface GameStoreState extends GameHUDState {
  commands: GameCommandAPI | null;
  fogCanvas: HTMLCanvasElement | null;
  setCommands: (commands: GameCommandAPI | null) => void;
  setFogCanvas: (canvas: HTMLCanvasElement | null) => void;
  syncHUDState: (snapshot: GameHUDState) => void;
}

const INITIAL_HUD: GameHUDState = {
  ready: false,
  matchStatus: 'playing',
  paused: false,
  muted: false,
  elapsedSeconds: 0,
  fps: 60,
  playerFactionId: 'black_ants',
  resources: { ...FACTIONS.black_ants.startingResources },
  caps: { ...FACTIONS.black_ants.baseStorageCaps },
  population: 8,
  maxPopulation: 18,
  idleWorkerCount: 2,
  nurseryCount: 0,
  trainSpeedMult: 1,
  colonies: [],
  controlGroups: { 1: 0, 2: 0, 3: 0, 4: 0 },
  buildMode: null,
  attackMoveMode: false,
  raidAlertText: null,
  raidAlertTimer: 0,
  underAttackAlert: null,
  weather: {
    current: 'clear',
    name: 'Clear & Mild',
    remainingSeconds: 52,
    next: 'rain',
    nextName: 'Rainstorm',
    forecastActive: false,
    playerEffectLabel: 'Standard stats',
    summary: ['All colonies at baseline stats'],
  },
  researchedTechs: [],
  spitterUnlocked: false,
  selection: { mode: 'none', count: 0 },
  stats: {
    elapsedSeconds: 0,
    unitsTrained: 0,
    buildingsBuilt: 0,
    enemiesDefeated: 0,
    unitsLost: 0,
    queensEliminated: 0,
    techsResearched: 0,
    resourcesGathered: { food: 0, material: 0, water: 0 },
  },
  camera: { x: 0, y: 0, width: 1280, height: 720, zoom: 1 },
  minimapEntities: [],
  minimapPings: [],
  minimapTerrainUrl: null,
  minimapFogVersion: 0,
  showHelp: false,
  showTechPanel: false,
};

export const useGameStore = create<GameStoreState>((set) => ({
  ...INITIAL_HUD,
  commands: null,
  fogCanvas: null,
  setCommands: (commands) => set({ commands }),
  setFogCanvas: (fogCanvas) => set({ fogCanvas }),
  syncHUDState: (snapshot) => set(snapshot),
}));
