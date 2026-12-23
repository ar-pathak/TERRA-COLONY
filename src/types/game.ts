export type FactionId = 'black_ants' | 'termites';
// Future extension point: | 'red_fire_ants' | 'spiders'

export type BiomeId = 'garden_soil' | 'rotting_wood' | 'neutral_grass';

export type ResourceType = 'food' | 'material' | 'water';

export type UnitType = 'worker' | 'soldier' | 'scout';

export type BuildingType = 'hq' | 'nursery' | 'storage' | 'wall';

export type UnitState =
  | 'idle'
  | 'moving'
  | 'gathering'
  | 'returning'
  | 'building'
  | 'attacking'
  | 'chasing';

export type MatchStatus = 'playing' | 'victory' | 'defeat';

export type BiomeRelation = 'home' | 'enemy' | 'neutral';

export interface ResourceBundle {
  food: number;
  material: number;
  water: number;
}

export interface BiomeEffectModifiers {
  speedMultiplier: number;
  damageReduction: number; // 0.30 means 30% less incoming damage
  attackMultiplier: number;
  hpRegenPerSecond: number;
  label: string;
  shortLabel: string;
  relation: BiomeRelation;
  biomeId: BiomeId;
  biomeName: string;
}

export interface BiomeFactionBuff {
  speedMultiplier?: number;
  damageReduction?: number;
  attackMultiplier?: number;
  hpRegenPerSecond?: number;
  label?: string;
}

export interface BiomeDefinition {
  id: BiomeId;
  name: string;
  description: string;
  minimapColor: string;
  palette: {
    base: string;
    mid: string;
    dark: string;
    accent: string;
    detail: string;
  };
  /** Faction whose home turf is this biome */
  homeFactionId: FactionId | null;
  /** Per-faction bonuses when standing in this biome */
  factionBuffs: Partial<Record<FactionId, BiomeFactionBuff>>;
  /** Generic penalty applied when a unit enters an enemy faction's home biome */
  enemyDebuff: {
    speedMultiplier: number;
    label: string;
  };
}

export interface UnitDefinition {
  type: UnitType;
  name: string;
  hotkey: string;
  description: string;
  maxHp: number;
  attack: number;
  armor: number; // Flat or percent base defense (kept clean: flat subtraction before biome DR)
  speed: number; // px/sec
  radius: number;
  aggroRange: number;
  attackRange: number;
  attackCooldown: number; // seconds
  visionRange: number; // Ready for future Fog of War
  cost: ResourceBundle;
  trainTime: number; // seconds
  carryCapacity: number;
  gatherRate: number; // amount per second
  buildRate: number; // hp/build-progress per second
  populationCost: number;
  canGather: boolean;
  canBuild: boolean;
  autoAggro: boolean;
}

export interface BuildingDefinition {
  type: BuildingType;
  name: string;
  hotkey?: string;
  description: string;
  maxHp: number;
  armor: number;
  radius: number;
  tileFootprint: number; // e.g., 3 for HQ, 2 for Nursery/Storage, 1 for Wall
  cost: ResourceBundle;
  buildTime: number; // seconds
  populationBonus: number;
  storageBonus: Partial<ResourceBundle>;
  trainSpeedBonus: number; // multiplier contribution when built (e.g. 0.35 -> +35% speed)
  trainableUnits: UnitType[];
  blocksMovement: boolean;
  isHQ?: boolean;
  visionRange: number;
}

export interface FactionDefinition {
  id: FactionId;
  name: string;
  shortName: string;
  description: string;
  homeBiomeId: BiomeId;
  palette: {
    primary: string;
    secondary: string;
    accent: string;
    head: string;
    highlight: string;
    selection: string;
    minimap: string;
    emblem: string;
  };
  startingResources: ResourceBundle;
  baseStorageCaps: ResourceBundle;
  units: Record<UnitType, UnitDefinition>;
  buildings: Record<BuildingType, BuildingDefinition>;
}

export interface FloatingTextEvent {
  id: number;
  x: number;
  y: number;
  text: string;
  color: string;
  size?: number;
  vy?: number;
  duration?: number;
}

export interface HitEffectEvent {
  x: number;
  y: number;
  color: string;
  radius?: number;
}

export interface GameEventBus {
  onFloatingText: (evt: Omit<FloatingTextEvent, 'id'>) => void;
  onHitEffect: (evt: HitEffectEvent) => void;
  onSound: (sound: GameSoundId) => void;
  onRaidAlert: (message: string) => void;
  onMinimapPing: (x: number, y: number, color: string) => void;
}

export type GameSoundId =
  | 'select'
  | 'command'
  | 'hit'
  | 'build_start'
  | 'build_complete'
  | 'train_complete'
  | 'deposit'
  | 'raid_alert'
  | 'unit_death'
  | 'victory'
  | 'defeat'
  | 'error';

export interface SelectionUnitSnapshot {
  kind: 'unit';
  id: number;
  factionId: FactionId;
  unitType: UnitType;
  name: string;
  hp: number;
  maxHp: number;
  attack: number;
  effectiveAttack: number;
  speed: number;
  effectiveSpeed: number;
  armor: number;
  damageReductionPct: number;
  state: UnitState;
  carryingType: ResourceType | null;
  carryingAmount: number;
  carryCapacity: number;
  biome: BiomeEffectModifiers;
  canGather: boolean;
  canBuild: boolean;
}

export interface SelectionBuildingSnapshot {
  kind: 'building';
  id: number;
  factionId: FactionId;
  buildingType: BuildingType;
  name: string;
  hp: number;
  maxHp: number;
  armor: number;
  damageReductionPct: number;
  isConstructed: boolean;
  buildProgress: number; // 0..1
  trainableUnits: UnitType[];
  queue: Array<{ unitType: UnitType; progress: number; remaining: number }>;
  trainSpeedMult: number;
  biome: BiomeEffectModifiers;
  rallySet: boolean;
}

export interface SelectionResourceSnapshot {
  kind: 'resource';
  id: number;
  resourceType: ResourceType;
  name: string;
  amount: number;
  maxAmount: number;
  biomeName: string;
}

export interface MultiSelectionUnitGroup {
  unitType: UnitType;
  name: string;
  count: number;
  avgHpPct: number;
}

export interface SelectionSnapshot {
  mode: 'none' | 'unit' | 'multi_units' | 'building' | 'resource';
  count: number;
  unit?: SelectionUnitSnapshot;
  building?: SelectionBuildingSnapshot;
  resource?: SelectionResourceSnapshot;
  multiUnits?: {
    total: number;
    groups: MultiSelectionUnitGroup[];
    dominantBiome: BiomeEffectModifiers;
    avgHpPct: number;
    units: Array<{ id: number; unitType: UnitType; hpPct: number; biomeRelation: BiomeRelation }>;
  };
}

export interface MinimapEntitySnapshot {
  x: number;
  y: number;
  kind: 'unit' | 'building' | 'resource';
  factionId?: FactionId;
  resourceType?: ResourceType;
  isHQ?: boolean;
  radius: number;
}

export interface MinimapPingSnapshot {
  x: number;
  y: number;
  color: string;
  age: number;
  maxAge: number;
}

export interface CameraViewportSnapshot {
  x: number;
  y: number;
  width: number;
  height: number;
  zoom: number;
}

export interface MatchStats {
  elapsedSeconds: number;
  unitsTrained: number;
  buildingsBuilt: number;
  enemiesDefeated: number;
  unitsLost: number;
  resourcesGathered: ResourceBundle;
}

export interface GameHUDState {
  ready: boolean;
  matchStatus: MatchStatus;
  paused: boolean;
  muted: boolean;
  elapsedSeconds: number;
  playerFactionId: FactionId;
  enemyFactionId: FactionId;
  resources: ResourceBundle;
  caps: ResourceBundle;
  population: number;
  maxPopulation: number;
  nurseryCount: number;
  trainSpeedMult: number;
  enemyHqHpPct: number;
  playerHqHpPct: number;
  buildMode: BuildingType | null;
  raidAlertText: string | null;
  raidAlertTimer: number;
  selection: SelectionSnapshot;
  stats: MatchStats;
  camera: CameraViewportSnapshot;
  minimapEntities: MinimapEntitySnapshot[];
  minimapPings: MinimapPingSnapshot[];
  minimapTerrainUrl: string | null;
  showHelp: boolean;
}

export interface WorldPoint {
  x: number;
  y: number;
}

export interface GameCommandAPI {
  trainUnit: (unitType: UnitType) => void;
  cancelQueueItem: (index: number) => void;
  startBuildMode: (buildingType: BuildingType) => void;
  cancelBuildMode: () => void;
  selectUnitById: (id: number) => void;
  selectAllCombatUnits: () => void;
  focusCameraOn: (worldX: number, worldY: number) => void;
  focusHomeHQ: () => void;
  commandFromMinimap: (worldX: number, worldY: number) => void;
  togglePause: () => void;
  toggleMute: () => void;
  toggleHelp: () => void;
  restartGame: () => void;
}
