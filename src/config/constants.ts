export const TILE_SIZE = 32;
export const MAP_TILES_X = 100;
export const MAP_TILES_Y = 100;
export const MAP_WIDTH = TILE_SIZE * MAP_TILES_X; // 3200
export const MAP_HEIGHT = TILE_SIZE * MAP_TILES_Y; // 3200

export const CAMERA_MIN_ZOOM = 0.5;
export const CAMERA_MAX_ZOOM = 1.8;
export const CAMERA_DEFAULT_ZOOM = 1.0;
export const CAMERA_PAN_SPEED = 620; // world px/sec at zoom 1.0

export const PLAYER_HQ_POS = { x: 520, y: 2660 }; // Southwest: Garden Soil
export const ENEMY_HQ_POS = { x: 2680, y: 540 }; // Northeast: Rotting Wood & Mud

export const STARTING_WORKERS = 5;
export const STARTING_SOLDIERS = 2;

export const MAX_BUILD_QUEUE = 5;
export const HUD_SYNC_INTERVAL_MS = 100; // 10 Hz throttled React updates

export const RESOURCE_META = {
  food: {
    name: 'Food',
    subtitle: 'Nectar & Crumbs',
    color: '#eab308',
    lightColor: '#fde047',
    defaultAmount: 650,
    richAmount: 950,
  },
  material: {
    name: 'Material',
    subtitle: 'Mud & Wood',
    color: '#b47b4e',
    lightColor: '#d9a473',
    defaultAmount: 750,
    richAmount: 1050,
  },
  water: {
    name: 'Water',
    subtitle: 'Dew Drops',
    color: '#38bdf8',
    lightColor: '#bae6fd',
    defaultAmount: 600,
    richAmount: 900,
  },
} as const;

export const AI_CONFIG = {
  decisionInterval: 1.5, // seconds
  targetWorkers: 7,
  maxWorkers: 9,
  maxSoldiers: 18,
  maxScouts: 2,
  firstRaidDelay: 55, // seconds
  raidInterval: 48, // seconds
  baseRaidSize: 3,
  defenseRadius: 440,
  wallBuildDistance: 158,
  nurseryBuildDelay: 18,
  storageBuildDelay: 42,
  wallBuildDelay: 30,
  maxWalls: 4,
} as const;

export const SIMULATION_FIXED_MAX_DT = 0.05;
