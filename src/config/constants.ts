export const TILE_SIZE = 32;
export const MAP_TILES_X = 512;
export const MAP_TILES_Y = 512;
export const MAP_WIDTH = TILE_SIZE * MAP_TILES_X; // 16384
export const MAP_HEIGHT = TILE_SIZE * MAP_TILES_Y; // 16384
export const MAP_CENTER = { x: MAP_WIDTH / 2, y: MAP_HEIGHT / 2 }; // 8192, 8192

export const WORLD_CHUNK_SIZE = 2048; // 8x8 = 64 lazy-streamed chunks
export const WORLD_CHUNK_PX = 512; // Canvas resolution per chunk
export const WORLD_MAX_CACHED_CHUNKS = 24; // LRU memory cap

export const CAMERA_MIN_ZOOM = 0.35;
export const CAMERA_MAX_ZOOM = 1.8;
export const CAMERA_DEFAULT_ZOOM = 0.92;
export const CAMERA_PAN_SPEED = 920;
export const CAMERA_DEAD_ZONE_X = 72; // screen px half-width dead zone
export const CAMERA_DEAD_ZONE_Y = 52; // screen px half-height dead zone
export const CAMERA_FOLLOW_LERP = 6.2; // exponential follow sharpness
export const CAMERA_ZOOM_LERP = 12.0; // smooth zoom interpolation speed

// 4-Corner HQ Spawn Positions across the 16384x16384 world
export const PLAYER_HQ_POS = { x: 1640, y: 14744 }; // SW: Green Meadows (Black Ants)
export const TERMITE_HQ_POS = { x: 14744, y: 1640 }; // NE: Rotten Forest (Termites)
export const FIRE_ANT_HQ_POS = { x: 1640, y: 1640 }; // NW: Drylands (Red Fire Ants)
export const SPIDER_HQ_POS = { x: 14744, y: 14744 }; // SE: Dark Hollows (Spiders)

export const ENEMY_HQ_POS = TERMITE_HQ_POS;

export const STARTING_WORKERS = 5;
export const STARTING_SOLDIERS = 2;

export const MAX_BUILD_QUEUE = 5;
export const HUD_SYNC_INTERVAL_MS = 100; // 10 Hz throttled React updates

export const SPATIAL_HASH_CELL_SIZE = 256;
export const UNDER_ATTACK_COOLDOWN = 6.0;
export const WEATHER_MIN_DURATION = 75;
export const WEATHER_MAX_DURATION = 95;
export const WEATHER_FORECAST_LEAD = 10;

export const RADAR_VIEW_SPAN = 4200; // Corner radar shows local 4200x4200 window

export const TERRITORY_CONFIG = {
  captureRadius: 120,
  captureTime: 6.0, // seconds uncontested to capture
  dropoffRadius: 56,
  visionRange: 320,
  trickleInterval: 8.0, // seconds between passive resource trickles
} as const;

export const RESOURCE_META = {
  food: {
    name: 'Food',
    subtitle: 'Nectar & Crumbs',
    color: '#eab308',
    lightColor: '#fde047',
    defaultAmount: 650,
    richAmount: 1150,
  },
  material: {
    name: 'Material',
    subtitle: 'Mud & Wood',
    color: '#b47b4e',
    lightColor: '#d9a473',
    defaultAmount: 750,
    richAmount: 1250,
  },
  water: {
    name: 'Water',
    subtitle: 'Dew Drops',
    color: '#38bdf8',
    lightColor: '#bae6fd',
    defaultAmount: 600,
    richAmount: 1050,
  },
} as const;

export const WEB_TRAP_CONFIG = {
  radius: 36,
  duration: 45,
  slowFactor: 0.55,
  slowDuration: 3.0,
  maxTrapsPerFaction: 6,
} as const;

export const FOG_UPDATE_INTERVAL = 0.2; // 5 Hz dirty-checked visibility refresh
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
  deadMoraleAttackSpeedMult: 0.9,
  squadRadius: 340,
} as const;

export const QUEEN_LEVELS = [
  { level: 1, maxEggs: 6, eggInterval: 9.5, foodUpkeepPerMin: 12, upgradeCost: { food: 0, material: 0, water: 0 } },
  { level: 2, maxEggs: 10, eggInterval: 7.8, foodUpkeepPerMin: 24, upgradeCost: { food: 95, material: 0, water: 65 } },
  { level: 3, maxEggs: 14, eggInterval: 6.5, foodUpkeepPerMin: 38, upgradeCost: { food: 150, material: 0, water: 105 } },
  { level: 4, maxEggs: 18, eggInterval: 5.4, foodUpkeepPerMin: 54, upgradeCost: { food: 210, material: 0, water: 150 } },
  { level: 5, maxEggs: 24, eggInterval: 4.4, foodUpkeepPerMin: 72, upgradeCost: { food: 280, material: 0, water: 200 } },
] as const;

export const STARVATION_CONFIG = {
  graceSeconds: 10,
  gatherPenaltyMult: 0.75,
  damagePenaltyMult: 0.85,
  hpDrainPerSec: 1.2,
  eggDecayInterval: 5.0,
  hungerDrainAtZeroFoodPerSec: 4.2,
  hungerRecoverPerSec: 6.0,
} as const;

export const ECOSYSTEM_CONFIG = {
  stagBeetle: {
    maxHp: 940,
    armor: 8,
    attack: 32,
    speed: 68,
    radius: 30,
    aggroRange: 250,
    chargeCooldown: 9.0,
    chargeKnockback: 70,
    foodCarcassAmount: 550,
    respawnDelay: 180,
  },
  prayingMantis: {
    maxHp: 680,
    armor: 4,
    attack: 42,
    speed: 118,
    radius: 26,
    aggroRange: 300,
  },
  aphidTrickleInterval: 7.5,
  aphidFoodAmount: 8,
} as const;

export const WORLD_EVENT_CONFIG = {
  firstEventDelay: 42,
  minInterval: 105,
  maxInterval: 135,
  feastAmount: 1250,
  floodDuration: 35,
  floodSlowFactor: 0.55,
  floodPushSpeed: 42,
  sunbeamDuration: 32,
  sunbeamRadius: 96,
  sunbeamDps: 9,
} as const;

export const RESOURCE_REGEN_CONFIG = {
  food: { delaySeconds: 50, ratePerSec: 16 },
  material: { delaySeconds: 75, ratePerSec: 14 },
  water: { delaySeconds: 45, ratePerSec: 18 },
  rainRegenMult: 1.4,
} as const;

export const NUTRITION_CONFIG = {
  startingEnergy: 75,
  startingProtein: 45,
  lowProteinThreshold: 20, // %
  lowProteinEggRateMult: 0.65, // -35% egg laying speed when Protein < 20%
  killProteinBase: 6,
  killProteinSoldier: 9,
  killProteinGuard: 15,
  bossKillProtein: 45,
} as const;

export const COMBAT_ALERT_CONFIG = {
  assistRadius: 400, // Local ally distress-call response radius (world px)
  distressCooldown: 0.75, // Per-faction rate limit for local distress calls (s)
  queenRecallCooldown: 3.0, // Per-faction rate limit for global Queen emergency recall (s)
  manualOverrideSeconds: 2.5, // Honor fresh player move/retreat orders before auto-rallying
} as const;

// Match ending is strictly Queen-only (Eliminate all Enemy Queens / Protect Your Queen).
export const VICTORY_CONFIG = {
  territorialOutposts: 6,
  territorialHoldSeconds: 90,
  economicFood: 1500,
  economicMaterial: 1200,
  economicWater: 1000,
  economicHoldSeconds: 30,
} as const;
