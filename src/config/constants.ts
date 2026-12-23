export const TILE_SIZE = 32;
export const MAP_TILES_X = 100;
export const MAP_TILES_Y = 100;
export const MAP_WIDTH = TILE_SIZE * MAP_TILES_X; // 3200
export const MAP_HEIGHT = TILE_SIZE * MAP_TILES_Y; // 3200

export const CAMERA_MIN_ZOOM = 0.5;
export const CAMERA_MAX_ZOOM = 1.8;
export const CAMERA_DEFAULT_ZOOM = 1.0;
export const CAMERA_PAN_SPEED = 640;

// 4-Corner HQ Spawn Positions
export const PLAYER_HQ_POS = { x: 460, y: 2740 }; // SW: Garden Soil (Black Ants)
export const TERMITE_HQ_POS = { x: 2740, y: 460 }; // NE: Rotting Wood & Mud (Termites)
export const FIRE_ANT_HQ_POS = { x: 460, y: 460 }; // NW: Dry Sand & Sunny Rocks (Red Fire Ants)
export const SPIDER_HQ_POS = { x: 2740, y: 2740 }; // SE: Dark Hollows & Damp Corners (Spiders)

export const ENEMY_HQ_POS = TERMITE_HQ_POS;

export const STARTING_WORKERS = 5;
export const STARTING_SOLDIERS = 2;

export const MAX_BUILD_QUEUE = 5;
export const HUD_SYNC_INTERVAL_MS = 100; // 10 Hz throttled React updates

export const SPATIAL_HASH_CELL_SIZE = 160;
export const UNDER_ATTACK_COOLDOWN = 6.0;
export const WEATHER_MIN_DURATION = 75;
export const WEATHER_MAX_DURATION = 95;
export const WEATHER_FORECAST_LEAD = 10;

export const RESOURCE_META = {
  food: {
    name: 'Food',
    subtitle: 'Nectar & Crumbs',
    color: '#eab308',
    lightColor: '#fde047',
    defaultAmount: 650,
    richAmount: 1050,
  },
  material: {
    name: 'Material',
    subtitle: 'Mud & Wood',
    color: '#b47b4e',
    lightColor: '#d9a473',
    defaultAmount: 750,
    richAmount: 1150,
  },
  water: {
    name: 'Water',
    subtitle: 'Dew Drops',
    color: '#38bdf8',
    lightColor: '#bae6fd',
    defaultAmount: 600,
    richAmount: 950,
  },
} as const;

export const WEB_TRAP_CONFIG = {
  radius: 36,
  duration: 45,
  slowFactor: 0.55,
  slowDuration: 3.0,
  maxTrapsPerFaction: 6,
} as const;

export const FOG_UPDATE_INTERVAL = 0.14;
export const SIMULATION_FIXED_MAX_DT = 0.05;

export const COMMANDER_CONFIG = {
  respawnTime: 30,
  strikeCooldown: 6.0,
  strikeConeRange: 92,
  strikeDamageMult: 2.0,
  strikeKnockback: 46,
  warCryCooldown: 14.0,
  warCryRadius: 260,
  warCryDuration: 6.0,
  warCryAttackSpeedMult: 1.25,
  warCrySpeedMult: 1.15,
  deadMoraleAttackSpeedMult: 0.9, // -10% ASPD while Commander is dead
  squadRadius: 340,
} as const;

export const QUEEN_LEVELS = [
  { level: 1, maxEggs: 6, eggInterval: 9.5, foodUpkeepPerMin: 10, upgradeCost: { food: 0, material: 0, water: 0 } },
  { level: 2, maxEggs: 10, eggInterval: 7.8, foodUpkeepPerMin: 18, upgradeCost: { food: 95, material: 0, water: 65 } },
  { level: 3, maxEggs: 14, eggInterval: 6.5, foodUpkeepPerMin: 28, upgradeCost: { food: 150, material: 0, water: 105 } },
  { level: 4, maxEggs: 18, eggInterval: 5.4, foodUpkeepPerMin: 40, upgradeCost: { food: 210, material: 0, water: 150 } },
  { level: 5, maxEggs: 24, eggInterval: 4.4, foodUpkeepPerMin: 54, upgradeCost: { food: 280, material: 0, water: 200 } },
] as const;

export const STARVATION_CONFIG = {
  graceSeconds: 10,
  gatherPenaltyMult: 0.75, // -25% worker gather
  damagePenaltyMult: 0.85, // -15% combat damage
  hpDrainPerSec: 1.2,
  eggDecayInterval: 5.0,
  hungerDrainAtZeroFoodPerSec: 4.2,
  hungerRecoverPerSec: 6.0,
} as const;
