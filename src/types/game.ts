export type FactionId = 'black_ants' | 'termites' | 'red_fire_ants' | 'spiders';
export type AttackerId = FactionId | 'neutral';

export type VictoryPath = 'military' | 'territorial' | 'economic';

export type GameMode = 'campaign' | 'sandbox';

export type CampaignEndingId = 'ecological_guardian' | 'imperial_conqueror' | 'deep_architect';

export type NotificationSeverity = 'info' | 'warning' | 'danger' | 'success' | 'story';

export interface NotificationItem {
  id: number;
  severity: NotificationSeverity;
  text: string;
  timestamp: number;
  x?: number;
  y?: number;
}

export interface UserSettings {
  masterVolume: number; // 0..1
  musicVolume: number; // 0..1
  ambientVolume: number; // 0..1
  sfxVolume: number; // 0..1
  muted: boolean;
  reducedMotion: boolean;
}

export interface SaveSlotMeta {
  slotId: string;
  label: string;
  savedAt: string;
  elapsedSeconds: number;
  gameMode: GameMode;
  difficulty: DifficultyId;
  unitCount: number;
  outpostCount: number;
  chapterTitle: string;
  schemaVersion: number;
}

export interface LoreRelicSnapshot {
  id: string;
  title: string;
  subtitle: string;
  body: string;
  biomeLabel: string;
  x: number;
  y: number;
  discovered: boolean;
}

export interface StrategicChoiceOption {
  id: string;
  label: string;
  summary: string;
  alignment: 'ecological' | 'imperial' | 'deep';
  effectText: string;
}

export interface StrategicChoiceSnapshot {
  id: string;
  title: string;
  prompt: string;
  options: StrategicChoiceOption[];
}

export interface CampaignSnapshot {
  gameMode: GameMode;
  chapterIndex: number; // 0..5
  chapterId: string;
  chapterTitle: string;
  chapterNarrative: string;
  objectiveLabel: string;
  objectiveProgress: number;
  objectiveTarget: number;
  completed: boolean;
  endingId: CampaignEndingId | null;
  discoveredRelicCount: number;
  totalRelics: number;
  relics: LoreRelicSnapshot[];
  pendingChoice: StrategicChoiceSnapshot | null;
  choicesMade: Array<{ choiceId: string; optionId: string; alignment: 'ecological' | 'imperial' | 'deep' }>;
  latestLorePopup: LoreRelicSnapshot | null;
}

export interface RoamerRaiderSnapshot {
  id: number;
  campId: number;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  carryingFood: number;
  returning: boolean;
}

export type ResourceNodeState = 'available' | 'depleting' | 'depleted' | 'regenerating';

export type BiomeId =
  | 'garden_soil'
  | 'rotting_wood'
  | 'dry_sand'
  | 'rocky_highlands'
  | 'dark_hollows'
  | 'wetlands'
  | 'ancient_roots'
  | 'neutral_grass';

export type WallEquipmentType =
  | 'thorn_launcher'
  | 'resin_sprayer'
  | 'stone_dropper'
  | 'spitter_platform'
  | 'pheromone_alarm'
  | 'mandible_guard';

export type OutpostType =
  | 'forward_nest'
  | 'resource_outpost'
  | 'military_outpost'
  | 'scout_outpost'
  | 'defensive_outpost'
  | 'water_outpost'
  | 'mining_outpost';

export type TerritoryState =
  | 'unclaimed'
  | 'claiming'
  | 'controlled'
  | 'contested'
  | 'under_siege'
  | 'lost'
  | 'abandoned';

export type ScoutRole = 'recon' | 'patrol' | 'outpost' | 'sabotage' | 'war';

export type StrategicOverlayMode = 'none' | 'territory' | 'supply' | 'resources';

export type OutpostRole = 'gatherer' | 'carrier' | 'builder' | 'defender' | 'scout' | 'repair';

export type OutpostOperationalState =
  | 'establishing'
  | 'operational'
  | 'understaffed'
  | 'low_supplies'
  | 'under_threat'
  | 'under_siege'
  | 'isolated'
  | 'abandoned'
  | 'destroyed';

export interface OutpostRoleAllocation {
  gatherer: number;
  carrier: number;
  builder: number;
  defender: number;
  scout: number;
  repair: number;
}

export interface OutpostInventory {
  food: number;
  material: number;
  water: number;
  subtypes: Record<FoodSubtype, number>;
}

export type ConvoyStatus =
  | 'forming'
  | 'en_route'
  | 'evading'
  | 'intercepted'
  | 'returning'
  | 'delivered'
  | 'destroyed';

export interface ConvoySnapshot {
  id: number;
  factionId: FactionId;
  sourceId: number | 'hq';
  sourceName: string;
  destinationId: number | 'hq';
  destinationName: string;
  manifest: ResourceBundle;
  totalQuantity: number;
  carrierCount: number;
  escortCount: number;
  x: number;
  y: number;
  destX: number;
  destY: number;
  threatLevel: 'low' | 'medium' | 'high';
  status: ConvoyStatus;
  routeStatus: 'safe' | 'risky' | 'cut';
}

export type StrategicObjective =
  | 'resource_expansion'
  | 'defensive_expansion'
  | 'military_expansion'
  | 'scouting_expansion'
  | 'territory_denial'
  | 'supply_protection'
  | 'border_pressure';

export interface DiplomacyRelationSnapshot {
  from: FactionId;
  to: FactionId;
  hostility: number; // 0..100
  recentAttacks: number;
  territoryDisputes: number;
  convoyInterceptions: number;
  defensiveWins: number;
  ceasefireRemaining: number;
  stance: 'war' | 'hostile' | 'tense' | 'ceasefire';
}

export interface StrategicFactionSnapshot {
  factionId: FactionId;
  objective: StrategicObjective;
  outpostCount: number;
  knownSites: number;
  activeConvoys: number;
  activeSieges: number;
  militaryStrength: number;
}

export interface SiegeSnapshot {
  id: number;
  outpostId: number;
  outpostName: string;
  attackerFactionId: FactionId;
  defenderFactionId: FactionId;
  x: number;
  y: number;
  status: 'forming' | 'active' | 'breached' | 'relieved' | 'withdrawn';
  supplyCut: boolean;
  elapsedSeconds: number;
  intensity: number;
}

export interface ReinforcementSnapshot {
  id: number;
  factionId: FactionId;
  targetOutpostId: number | null;
  targetX: number;
  targetY: number;
  unitCount: number;
  status: 'dispatching' | 'moving' | 'arrived' | 'aborted';
}

export interface PerformanceSnapshot {
  frameMs: number;
  updateMs: number;
  renderMs: number;
  pathfindingMs: number;
  aiMs: number;
  combatMs: number;
  chunkGenMs: number;
  activeUnits: number;
  simActiveCount: number;
  simReducedCount: number;
  simAbstractCount: number;
  cachedChunks: number;
  convoyCount: number;
  remainsCount: number;
  drawCountHint: number;
}

export type SimTier = 1 | 2 | 3; // 1 = Active, 2 = Reduced, 3 = Abstract

export interface ScoutIntelReport {
  id: number;
  kind: 'colony' | 'army' | 'defense' | 'resource' | 'outpost' | 'raider';
  summary: string;
  x: number;
  y: number;
  factionId?: FactionId | 'raiders';
  threatLevel: 'low' | 'medium' | 'high';
  timestamp: number;
  staleAfterSeconds: number;
}

export interface RemainsSnapshot {
  id: number;
  sourceName: string;
  x: number;
  y: number;
  foodRemaining: number;
  maxFood: number;
  proteinValue: number;
  decayProgress: number; // 0..1
  contamination: number; // 0..1
}

export interface SupplyLinkSnapshot {
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  status: 'safe' | 'risky' | 'cut';
}

export interface RaiderCampSnapshot {
  id: number;
  x: number;
  y: number;
  foodStored: number;
  raiderCount: number;
}

export type ResourceType = 'food' | 'material' | 'water';

export type FoodSubtype = 'seeds' | 'nectar' | 'honeydew' | 'insect' | 'fruit' | 'fungi';

export type WorkerPriority = 'balanced' | 'food' | 'material' | 'water' | 'construct' | 'explore' | 'defend';

export type WorldBossType = 'stag_beetle' | 'praying_mantis';

export type WorldEventType = 'dropped_feast' | 'hose_flood' | 'sunbeam';

export interface ActiveWorldEventSnapshot {
  type: WorldEventType;
  name: string;
  remainingSeconds: number;
  x: number;
  y: number;
  radius: number;
}

export interface WorldPropDef {
  id: number;
  kind:
    | 'bottle_cap'
    | 'pencil'
    | 'autumn_leaf'
    | 'moss_pebble'
    | 'twig'
    | 'flower_patch'
    | 'mushroom_clump'
    | 'boulder'
    | 'dead_stump'
    | 'bush';
  x: number;
  y: number;
  angle: number;
  scale: number;
}

export interface UnitTypeExtensions {
  hasChitinSheen?: boolean;
}

export type UnitType =
  | 'worker'
  | 'soldier'
  | 'scout'
  | 'archer'
  | 'tank'
  | 'assassin'
  | 'spitter'
  | 'royal_guard'
  | 'medic'
  | 'bomber'
  | 'siege_beetle'
  | 'commander';

export type DamageType = 'melee' | 'pierce' | 'siege' | 'acid' | 'burn' | 'trap';

export type TrapType = 'spike_trap' | 'slow_trap' | 'damage_trap';

export type FormationType = 'line' | 'defensive' | 'wedge' | 'spread' | 'column' | 'escort' | 'siege';

export type DifficultyId = 'easy' | 'normal' | 'hard';

export type RaidType =
  | 'worker_raid'
  | 'small_invasion'
  | 'heavy_assault'
  | 'siege_attack'
  | 'underground_invasion';

export type AIAssaultState =
  | 'scouting'
  | 'analyzing_defenses'
  | 'finding_entry_point'
  | 'evaluating_breach_options'
  | 'moving_to_entry'
  | 'attacking_wall'
  | 'breach_completed'
  | 'invading_colony'
  | 'attacking_targets'
  | 'replanning'
  | 'retreating';

export type EntryPointKind = 'opening' | 'open_gate' | 'destroyed_wall' | 'breach';

export type UnitNavStatus = 'ok' | 'wall_following' | 'blocked_waiting' | 'queuing';

export type TileClassification = 'walkable' | 'blocked' | 'temp_blocked' | 'destructible';

export type BuildingCategory =
  | 'economy'
  | 'military'
  | 'research'
  | 'defence'
  | 'walls_traps'
  | 'infrastructure';

export type BuildingOperationalState =
  | 'blueprint'
  | 'constructing'
  | 'operational'
  | 'damaged'
  | 'upgrading'
  | 'destroyed';

export type QueenEvolutionPath = 'military' | 'economic' | 'defensive' | 'biological';

export type ChamberId =
  | 'royal_chamber'
  | 'fungus_garden'
  | 'larvae_nursery'
  | 'granary_cistern'
  | 'tunnel_barricade'
  | 'drainage_tunnel';

export interface ChamberSnapshot {
  id: ChamberId;
  name: string;
  shortName: string;
  level: number;
  maxLevel: number;
  nextCost: ResourceBundle | null;
  canAfford: boolean;
  description: string;
  effectPerLevel: string;
  color: string;
  cx: number;
  cy: number;
}

export interface UndergroundSnapshot {
  moisture: number; // 0..100
  flooded: boolean;
  fungusFoodPerMin: number;
  surfaceBreached: boolean;
  entranceSealed: boolean;
  internalGuards: number;
  blockedTunnels: string[];
  connectedChambers: ChamberId[];
  chambers: ChamberSnapshot[];
}

export interface QueenEvolutionModifiers {
  combatDamageMult: number;
  commanderRespawnMult: number;
  bomberCostMult: number;
  bomberDamageMult: number;
  workerGatherMult: number;
  storageCapMult: number;
  queenUpkeepMult: number;
  buildingHpMult: number;
  turretRangeMult: number;
  turretDamageMult: number;
  hqDoubleSpit: boolean;
  eggSpeedMult: number;
  aphidTrickleMult: number;
  medicCostMult: number;
  medicHealMult: number;
}

export type BuildingType =
  | 'hq'
  | 'nursery'
  | 'storage'
  | 'wall'
  | 'spitter_mound'
  | 'worker_den'
  | 'food_storage'
  | 'material_storage'
  | 'water_collector'
  | 'resource_processor'
  | 'barracks'
  | 'archer_nest'
  | 'heavy_den'
  | 'scout_post'
  | 'healing_chamber'
  | 'research_chamber'
  | 'evolution_chamber'
  | 'defence_tower'
  | 'guard_post'
  | 'trap_workshop'
  | 'soil_wall'
  | 'reinforced_soil_wall'
  | 'wooden_wall'
  | 'stone_wall'
  | 'reinforced_stone_wall'
  | 'root_wall'
  | 'thorn_wall'
  | 'resin_wall'
  | 'heavy_wall'
  | 'wall_gate'
  | 'reinforced_gate'
  | 'main_entrance'
  | 'tunnel_entrance'
  | 'underground_chamber';

export type SquadOrderMode = 'free' | 'follow' | 'hold' | 'charge';

export type WeatherId = 'clear' | 'rain' | 'heatwave' | 'night';

export type TechId =
  | 'chitin_plating'
  | 'pheromone_trails'
  | 'fast_hatching'
  | 'acid_glands'
  | 'serrated_mandibles'
  | 'keen_antennae';

export type UnitState =
  | 'idle'
  | 'moving'
  | 'searching'
  | 'gathering'
  | 'returning'
  | 'building'
  | 'attacking'
  | 'chasing'
  | 'defending'
  | 'patrolling'
  | 'retreating'
  | 'following'
  | 'dead';

export type MatchStatus = 'playing' | 'victory' | 'defeat';

export type BiomeRelation = 'home' | 'enemy' | 'neutral';

export type FogState = 0 | 1 | 2; // 0 = unexplored, 1 = explored, 2 = visible

export interface ResourceBundle {
  food: number;
  material: number;
  water: number;
}

export interface BiomeEffectModifiers {
  speedMultiplier: number;
  damageReduction: number;
  attackMultiplier: number;
  attackSpeedMultiplier: number;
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
  attackSpeedMultiplier?: number;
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
  homeFactionId: FactionId | null;
  factionBuffs: Partial<Record<FactionId, BiomeFactionBuff>>;
  enemyDebuff: {
    speedMultiplier: number;
    label: string;
  };
}

export interface WeatherFactionModifiers {
  speedMultiplier?: number;
  damageReduction?: number;
  attackMultiplier?: number;
  hpRegenPerSecond?: number;
  burnDurationMultiplier?: number;
  ambushMultiplierBonus?: number;
  webCooldownMultiplier?: number;
  label?: string;
}

export interface WeatherDefinition {
  id: WeatherId;
  name: string;
  shortName: string;
  description: string;
  visionPenaltyNonScout: number; // e.g. 0.8 -> -20% vision for non-scouts at night
  factionEffects: Partial<Record<FactionId, WeatherFactionModifiers>>;
  tintColor: string;
  tintAlpha: number;
}

export interface WeatherSnapshot {
  current: WeatherId;
  name: string;
  remainingSeconds: number;
  next: WeatherId | null;
  nextName: string | null;
  forecastActive: boolean;
  playerEffectLabel: string;
  summary: string[];
}

export interface TechDefinition {
  id: TechId;
  name: string;
  tier: 1 | 2;
  description: string;
  cost: ResourceBundle;
  effectLabel: string;
}

export interface TechModifiers {
  hpMultiplier: number;
  armorBonus: number;
  gatherSpeedMultiplier: number;
  moveSpeedMultiplier: number;
  trainSpeedBonus: number;
  soldierAttackMultiplier: number;
  visionMultiplier: number;
  unlocksSpitter: boolean;
  revealsWebsFarther: boolean;
  spitterRangeMult: number;
  spitterExtraShred: number;
  turretDamageMult: number;
}

export interface UnitDefinition {
  type: UnitType;
  name: string;
  hotkey: string;
  description: string;
  maxHp: number;
  attack: number;
  armor: number;
  speed: number;
  radius: number;
  aggroRange: number;
  attackRange: number;
  attackCooldown: number;
  visionRange: number;
  cost: ResourceBundle;
  trainTime: number;
  carryCapacity: number;
  gatherRate: number;
  buildRate: number;
  populationCost: number;
  canGather: boolean;
  canBuild: boolean;
  autoAggro: boolean;
  isRanged?: boolean;
  projectileSpeed?: number;
  armorShredAmount?: number;
  requiresTech?: TechId;
  dotDamagePerSec?: number;
  dotDuration?: number;
  ambushMultiplier?: number;
  canPlaceWeb?: boolean;
  webCooldown?: number;
  isHealer?: boolean;
  healAmount?: number;
  healRange?: number;
  healCooldown?: number;
  isBomber?: boolean;
  blastRadius?: number;
  blastDamage?: number;
  blastStructureMult?: number;
  damageType?: DamageType;
  structureDamageMult?: number;
  flankCritMult?: number;
  minQueenLevel?: number;
  foodUpkeepPerMin?: number;
  isHero?: boolean;
}

export interface BuildingDefinition {
  type: BuildingType;
  name: string;
  category?: BuildingCategory;
  hotkey?: string;
  description: string;
  maxHp: number;
  armor: number;
  radius: number;
  tileFootprint: number;
  cost: ResourceBundle;
  buildTime: number;
  populationBonus: number;
  storageBonus: Partial<ResourceBundle>;
  trainSpeedBonus: number;
  trainableUnits: UnitType[];
  blocksMovement: boolean;
  rotatable?: boolean;
  isHQ?: boolean;
  visionRange: number;
  workerRequirement?: number;
  maxLevel?: number;
  abilities?: string[];
  passiveTrickle?: Partial<ResourceBundle>;
  /** Optional ranged self-defense spit/turret */
  attackDamage?: number;
  attackRange?: number;
  attackCooldown?: number;
  armorShredAmount?: number;
  damageType?: DamageType;
}

export interface AIPersonality {
  targetWorkers: number;
  maxWorkers: number;
  maxSoldiers: number;
  maxScouts: number;
  firstRaidDelay: number;
  raidInterval: number;
  wave1Size: number;
  raidGrowthPerWave: number;
  maxRaidSize: number;
  maxWalls: number;
  maxTurrets?: number;
  doubleWallRing?: boolean;
  wallBuildDelay: number;
  nurseryBuildDelay: number;
  storageBuildDelay: number;
  prefersNearestEnemy: boolean;
  huntsWorkersAndAphids?: boolean;
  usesWebTraps: boolean;
  preferredTechs: TechId[];
}

export interface FactionDefinition {
  id: FactionId;
  name: string;
  shortName: string;
  description: string;
  homeBiomeId: BiomeId;
  hqSpawn: { x: number; y: number };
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
  ai: AIPersonality;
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
  onUnderAttack?: (x: number, y: number, message: string) => void;
}

export type GameSoundId =
  | 'select'
  | 'command'
  | 'hit'
  | 'acid'
  | 'build_start'
  | 'build_complete'
  | 'train_complete'
  | 'tech_complete'
  | 'deposit'
  | 'raid_alert'
  | 'under_attack'
  | 'weather'
  | 'unit_death'
  | 'victory'
  | 'defeat'
  | 'error'
  | 'web'
  | 'cleave'
  | 'warcry'
  | 'levelup';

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
  attackSpeedMult: number;
  state: UnitState;
  carryingType: ResourceType | null;
  carryingAmount: number;
  carryCapacity: number;
  biome: BiomeEffectModifiers;
  canGather: boolean;
  canBuild: boolean;
  isBurning: boolean;
  isWebbed: boolean;
  isAcidShredded: boolean;
  scoutRole?: ScoutRole;
}

export interface SelectionBuildingSnapshot {
  kind: 'building';
  id: number;
  factionId: FactionId;
  buildingType: BuildingType;
  category: BuildingCategory;
  name: string;
  level: number;
  maxLevel: number;
  operationalState: BuildingOperationalState;
  assignedWorkers: number;
  assignedGuards: number;
  hp: number;
  maxHp: number;
  armor: number;
  damageReductionPct: number;
  isConstructed: boolean;
  buildProgress: number;
  trainableUnits: UnitType[];
  queue: Array<{ unitType: UnitType; progress: number; remaining: number }>;
  trainSpeedMult: number;
  biome: BiomeEffectModifiers;
  rallySet: boolean;
  hasTurret: boolean;
  attackDamage: number;
  attackRange: number;
  canUpgrade: boolean;
  upgradeCost: ResourceBundle;
  canRepair: boolean;
  repairCost: number;
  isHQ: boolean;
  wallMask?: number;
  mountedEquipment?: WallEquipmentType | null;
  equipmentLevel?: number;
}

export interface SelectionResourceSnapshot {
  kind: 'resource';
  id: number;
  resourceType: ResourceType;
  foodSubtype?: FoodSubtype;
  name: string;
  amount: number;
  maxAmount: number;
  biomeName: string;
  state: ResourceNodeState;
  regenProgress: number; // 0..1
  regenDelayRemaining: number;
  regenRatePerSec?: number;
  nutrition?: 'energy' | 'protein';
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

export interface ColonyStatusSnapshot {
  factionId: FactionId;
  shortName: string;
  color: string;
  hqAlive: boolean;
  hqHpPct: number;
  unitCount: number;
  isPlayer: boolean;
  seenByPlayer: boolean;
  techCount: number;
}

export interface MinimapEntitySnapshot {
  x: number;
  y: number;
  kind: 'unit' | 'building' | 'resource';
  factionId?: FactionId;
  resourceType?: ResourceType;
  isHQ?: boolean;
  radius: number;
  exploredOnly?: boolean;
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

export interface UnderAttackSnapshot {
  text: string;
  x: number;
  y: number;
  remaining: number;
}

export interface MatchStats {
  elapsedSeconds: number;
  unitsTrained: number;
  buildingsBuilt: number;
  enemiesDefeated: number;
  unitsLost: number;
  queensEliminated: number;
  techsResearched: number;
  resourcesGathered: ResourceBundle;
}

export interface CommanderSnapshot {
  alive: boolean;
  hp: number;
  maxHp: number;
  respawnTimer: number;
  strikeCooldown: number;
  strikeMaxCooldown: number;
  warCryCooldown: number;
  warCryMaxCooldown: number;
  followCam: boolean;
  squadOrder: SquadOrderMode;
  selected: boolean;
  hasChitinSheen: boolean;
  biomeName: string;
  biomeShortLabel: string;
  biomeRelation: BiomeRelation;
}

export interface QueenLevelConfig {
  level: number;
  maxEggs: number;
  eggInterval: number; // seconds per egg
  foodUpkeepPerMin: number;
  upgradeCost: ResourceBundle; // cost to reach THIS level
}

export interface QueenSnapshot {
  level: number;
  maxLevel: number;
  hunger: number; // 0..100
  eggs: number;
  maxEggs: number;
  eggProgress: number; // 0..1
  eggInterval: number;
  starving: boolean; // <25% hunger
  lowProtein: boolean; // <20% protein ratio (-35% egg speed)
  foodUpkeepPerMin: number;
  canUpgrade: boolean;
  nextUpgradeCost: ResourceBundle | null;
  evolutionPath: QueenEvolutionPath | null;
  evolutionPending: boolean;
}

export interface NutritionalSnapshot {
  energyRatio: number; // 0..100
  proteinRatio: number; // 0..100
  lowProtein: boolean;
}

export interface VictoryProgressSnapshot {
  territorialHolder: FactionId | null;
  territorialSeconds: number;
  territorialRequired: number;
  territorialOutpostsNeeded: number;
  economicHolder: FactionId | null;
  economicSeconds: number;
  economicRequired: number;
  economicTarget: ResourceBundle;
}

export interface TerritorySnapshot {
  id: number;
  name: string;
  outpostType: OutpostType;
  state: TerritoryState;
  bonusLabel: string;
  x: number;
  y: number;
  ownerId: FactionId | null;
  capturingFactionId: FactionId | null;
  captureProgress: number; // 0..1
  stability: number; // 0..100
  supplyConnected: boolean;
  stance: 'defensive' | 'aggressive';
  patrolRadius: number;
  patrolCount: number;
  workerCount: number;
  assignedWorkers: number;
  availableWorkers: number;
  activeWorkers: number;
  injuredWorkers: number;
  roleCounts: OutpostRoleAllocation;
  operationalState: OutpostOperationalState;
  currentObjective: string;
  localStock: ResourceBundle;
  subtypeStock: Record<FoodSubtype, number>;
  reservedStock: ResourceBundle;
  incomingStock: ResourceBundle;
  outgoingStock: ResourceBundle;
  storageCap: ResourceBundle;
  productionPerMin: ResourceBundle;
  consumptionPerMin: ResourceBundle;
  defensiveStrength: number;
  threatLevel: 'none' | 'low' | 'medium' | 'high';
  underSiege: boolean;
  contested: boolean;
  explored: boolean;
}

export type WallPlanMode = 'single' | 'rect' | 'path';

export interface WallPlanCell {
  gx: number;
  gy: number;
  x: number;
  y: number;
  status: 'affordable' | 'unaffordable' | 'invalid';
  mask: number;
  reason?: string;
}

export interface WallPlanSummary {
  wallType: BuildingType;
  mode: WallPlanMode;
  totalCells: number;
  affordableCount: number;
  unaffordableCount: number;
  invalidCount: number;
  connectingCount: number;
  totalCost: ResourceBundle;
  shortage: ResourceBundle;
  remainingAfter: ResourceBundle;
}

export interface GameHUDState {
  ready: boolean;
  matchStatus: MatchStatus;
  victoryPath: VictoryPath | null;
  victoryWinnerId: FactionId | null;
  victoryProgress: VictoryProgressSnapshot;
  paused: boolean;
  muted: boolean;
  elapsedSeconds: number;
  fps: number;
  playerFactionId: FactionId;
  resources: ResourceBundle;
  caps: ResourceBundle;
  nutrition: NutritionalSnapshot;
  netFoodRatePerMin: number;
  foodUpkeepPerMin: number;
  foodZeroSeconds: number;
  isStarving: boolean;
  commander: CommanderSnapshot;
  queen: QueenSnapshot;
  territories: TerritorySnapshot[];
  playerTerritoryCount: number;
  population: number;
  maxPopulation: number;
  idleWorkerCount: number;
  nurseryCount: number;
  trainSpeedMult: number;
  colonies: ColonyStatusSnapshot[];
  controlGroups: Record<number, number>;
  buildMenuOpen: boolean;
  buildMode: BuildingType | null;
  buildTrapMode: TrapType | null;
  buildRotation: number;
  wallPlanMode: WallPlanMode;
  wallPlanSummary: WallPlanSummary | null;
  attackMoveMode: boolean;
  patrolMode: boolean;
  defendAreaMode: boolean;
  activeFormation: FormationType;
  workerPriority: WorkerPriority;
  strategicOverlay: StrategicOverlayMode;
  outpostBuildMode: OutpostType | null;
  supplyLinks: SupplyLinkSnapshot[];
  intelReports: ScoutIntelReport[];
  raiderCamps: RaiderCampSnapshot[];
  raiderSquads: RoamerRaiderSnapshot[];
  remainsCount: number;
  convoys: ConvoySnapshot[];
  diplomacy: DiplomacyRelationSnapshot[];
  strategicAI: StrategicFactionSnapshot[];
  sieges: SiegeSnapshot[];
  reinforcements: ReinforcementSnapshot[];
  profiler: PerformanceSnapshot;
  selectedOutpostId: number | null;
  selectedConvoyId: number | null;
  activeFormationCohesion: number;
  activeFormationLeaderHpPct: number;
  saveStatusText: string | null;
  difficulty: DifficultyId;
  trapCount: number;
  hasTrapWorkshop: boolean;
  raidAlertText: string | null;
  raidAlertTimer: number;
  underAttackAlert: UnderAttackSnapshot | null;
  weather: WeatherSnapshot;
  activeWorldEvent: ActiveWorldEventSnapshot | null;
  bossesAlive: number;
  researchedTechs: TechId[];
  spitterUnlocked: boolean;
  selection: SelectionSnapshot;
  stats: MatchStats;
  camera: CameraViewportSnapshot;
  commanderPos: WorldPoint | null;
  minimapEntities: MinimapEntitySnapshot[];
  minimapPings: MinimapPingSnapshot[];
  minimapTerrainUrl: string | null;
  minimapFogVersion: number;
  showHelp: boolean;
  showTechPanel: boolean;
  showTacticalMap: boolean;
  showEvolutionModal: boolean;
  showUnderground: boolean;
  underground: UndergroundSnapshot;
  campaign: CampaignSnapshot;
  notifications: NotificationItem[];
  settings: UserSettings;
  saveSlots: SaveSlotMeta[];
  onTitleScreen: boolean;
  showSettingsModal: boolean;
  showSaveLoadModal: boolean;
  showLoreModal: boolean;
  showNotifications: boolean;
}

export interface WorldPoint {
  x: number;
  y: number;
}

export interface GameCommandAPI {
  trainUnit: (unitType: UnitType) => void;
  cancelQueueItem: (index: number) => void;
  startBuildMode: (buildingType: BuildingType) => void;
  startTrapMode: (trapType: TrapType) => void;
  rotateBuildPreview: () => void;
  toggleBuildMenu: () => void;
  cancelBuildMode: () => void;
  setWallPlanMode: (mode: WallPlanMode) => void;
  confirmWallPlan: () => void;
  clearWallPlan: () => void;
  upgradeSelectedBuilding: () => void;
  repairSelectedBuilding: () => void;
  demolishSelectedBuilding: () => void;
  assignGuardsToSelectedPost: () => void;
  setFormation: (formation: FormationType) => void;
  setWorkerPriority: (priority: WorkerPriority) => void;
  setStrategicOverlay: (mode: StrategicOverlayMode) => void;
  startOutpostMode: (type: OutpostType) => void;
  mountWallEquipment: (equipType: WallEquipmentType) => void;
  setScoutRole: (role: ScoutRole) => void;
  updateOutpostSettings: (id: number, stance: 'defensive' | 'aggressive', patrolRadius: number) => void;
  selectOutpost: (id: number | null) => void;
  selectConvoy: (id: number | null) => void;
  assignWorkerToOutpost: (outpostId: number, delta: number) => void;
  requestOutpostReinforcement: (outpostId: number) => void;
  requestConvoyToOutpost: (outpostId: number, resourceType: ResourceType, amount: number) => void;
  saveGame: (slotId?: string) => void;
  loadGame: (slotId?: string) => void;
  deleteSaveSlot: (slotId: string) => void;
  refreshSaveSlots: () => void;
  startNewMatch: (mode: GameMode, difficulty: DifficultyId, seed?: number) => void;
  returnToMainMenu: () => void;
  makeCampaignChoice: (choiceId: string, optionId: string) => void;
  dismissLorePopup: () => void;
  updateSettings: (partial: Partial<UserSettings>) => void;
  toggleSettingsModal: () => void;
  toggleSaveLoadModal: () => void;
  toggleLoreModal: () => void;
  toggleNotifications: () => void;
  clearNotifications: () => void;
  runStressTestSpawn: (count: number) => void;
  startPatrolMode: () => void;
  startDefendAreaMode: () => void;
  retreatSelectedUnits: () => void;
  setDifficulty: (diff: DifficultyId) => void;
  toggleEntranceSealed: () => void;
  toggleTunnelBlocked: (tunnelKey: string) => void;
  assignInternalGuard: (delta: number) => void;
  toggleTacticalMap: () => void;
  commandFromTacticalMap: (worldX: number, worldY: number) => void;
  startAttackMoveMode: () => void;
  stopSelectedUnits: () => void;
  cycleIdleWorker: () => void;
  selectControlGroup: (group: number) => void;
  assignControlGroup: (group: number) => void;
  selectUnitById: (id: number) => void;
  selectAllCombatUnits: () => void;
  selectCommander: () => void;
  castCommanderStrike: () => void;
  castCommanderWarCry: () => void;
  setSquadOrder: (mode: SquadOrderMode) => void;
  toggleFollowCam: () => void;
  upgradeQueen: () => void;
  chooseQueenEvolution: (path: QueenEvolutionPath) => void;
  toggleEvolutionModal: () => void;
  toggleUnderground: () => void;
  upgradeChamber: (id: ChamberId) => void;
  jumpToSurfaceHQ: () => void;
  researchTech: (techId: TechId) => void;
  toggleTechPanel: () => void;
  jumpToUnderAttack: () => void;
  focusCameraOn: (worldX: number, worldY: number) => void;
  focusHomeHQ: () => void;
  commandFromMinimap: (worldX: number, worldY: number) => void;
  togglePause: () => void;
  toggleMute: () => void;
  toggleHelp: () => void;
  restartGame: () => void;
}
