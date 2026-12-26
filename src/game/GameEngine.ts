import { COMBAT_BALANCE, DIFFICULTY_CONFIGS, TRAP_DEFINITIONS } from '../config/combatBalance';
import {
  COMBAT_ALERT_CONFIG,
  COMMANDER_CONFIG,
  FOG_UPDATE_INTERVAL,
  MAP_CENTER,
  MAP_HEIGHT,
  MAP_WIDTH,
  NUTRITION_CONFIG,
  STARVATION_CONFIG,
  STARTING_SOLDIERS,
  STARTING_WORKERS,
  UNDER_ATTACK_COOLDOWN,
  VICTORY_CONFIG,
  WEB_TRAP_CONFIG,
} from '../config/constants';
import { FOOD_SUBTYPES } from '../config/foodEcosystem';
import { isWallBuildingType } from '../config/fortifications';
import { FACTION_IDS, FACTIONS } from '../config/factions';
import type {
  AttackerId,
  BiomeEffectModifiers,
  BuildingType,
  CameraViewportSnapshot,
  ChamberId,
  ColonyStatusSnapshot,
  CommanderSnapshot,
  DamageType,
  DifficultyId,
  FactionId,
  FormationType,
  GameEventBus,
  GameHUDState,
  MatchStatus,
  MinimapEntitySnapshot,
  MinimapPingSnapshot,
  MultiSelectionUnitGroup,
  OutpostType,
  QueenEvolutionPath,
  ScoutRole,
  SelectionSnapshot,
  SquadOrderMode,
  StrategicOverlayMode,
  TechId,
  TrapType,
  UnderAttackSnapshot,
  UnitType,
  VictoryPath,
  WallEquipmentType,
  WallPlanCell,
  WallPlanMode,
  WallPlanSummary,
  WorkerPriority,
  WorldPropDef,
} from '../types/game';
import { AcidPuddle } from './entities/AcidPuddle';
import { Building } from './entities/Building';
import { Projectile } from './entities/Projectile';
import { ResourceNode } from './entities/ResourceNode';
import { Unit } from './entities/Unit';
import { WebTrap } from './entities/WebTrap';
import type { WorldBoss } from './entities/WorldBoss';
import { BattlefieldRemainsSystem } from './systems/BattlefieldRemainsSystem';
import { BiomeSystem } from './systems/BiomeSystem';
import { BuildingSystem } from './systems/BuildingSystem';
import { CampaignSystem } from './systems/CampaignSystem';
import { ColonyAI } from './systems/ColonyAI';
import { ColonyDefenseAnalyzer } from './systems/ColonyDefenseAnalyzer';
import { CombatSystem } from './systems/CombatSystem';
import { ConvoySystem } from './systems/ConvoySystem';
import { DefenceSystem } from './systems/DefenceSystem';
import { EcosystemSystem } from './systems/EcosystemSystem';
import { FactionDiplomacySystem } from './systems/FactionDiplomacySystem';
import { FogOfWarSystem } from './systems/FogOfWarSystem';
import { FormationSystem } from './systems/FormationSystem';
import { LogisticsSystem } from './systems/LogisticsSystem';
import { MapManager } from './systems/MapManager';
import { OutpostAutonomySystem } from './systems/OutpostAutonomySystem';
import { PathfindingSystem } from './systems/PathfindingSystem';
import { PerformanceProfiler } from './systems/PerformanceProfiler';
import { QueenSystem } from './systems/QueenSystem';
import { RaiderSystem } from './systems/RaiderSystem';
import { ReinforcementSystem } from './systems/ReinforcementSystem';
import { ResourceSystem } from './systems/ResourceSystem';
import {
  DEFAULT_SETTINGS,
  deleteSaveFromStorage,
  listSaveSlots,
  loadUserSettings,
  readSaveFromStorage,
  SAVE_SCHEMA_VERSION,
  saveUserSettings,
  writeSaveToStorage,
  type SerializedSaveData,
} from './systems/SaveLoadSystem';
import type { GameMode, NotificationItem, NotificationSeverity, SaveSlotMeta, UserSettings } from '../types/game';
import { ScoutIntelSystem } from './systems/ScoutIntelSystem';
import { computeFormationOffsets, SelectionSystem } from './systems/SelectionSystem';
import { SiegeSystem } from './systems/SiegeSystem';
import { SpatialHash } from './systems/SpatialHash';
import { StrategicAIController } from './systems/StrategicAIController';
import { TechSystem } from './systems/TechSystem';
import { TerritorySystem } from './systems/TerritorySystem';
import { UndergroundSystem } from './systems/UndergroundSystem';
import { WeatherSystem } from './systems/WeatherSystem';
import {
  generatePathCells,
  generateRectPerimeterCells,
  getWallGridSpacing,
  planBulkWalls,
} from './systems/WallPlannerSystem';
import { WorldEventSystem } from './systems/WorldEventSystem';
import { WorldSimulationScheduler } from './systems/WorldSimulationScheduler';
import { TerritoryFlag } from './entities/TerritoryFlag';
import type { ResourceType } from '../types/game';
import { clamp, dist, SeededRandom } from './utils/noise';

/**
 * Pure simulation coordinator for TERRA COLONY Phase 3:
 * 4-Faction Living World, SpatialHash (160px cells), A* Pathfinding, 3-State Fog of War,
 * Dynamic Weather, Colony Tech Tree, Ranged Acid Spitters, Spitter Mounds, and Alerts.
 */
export class GameEngine {
  readonly playerFactionId: FactionId = 'black_ants';
  readonly aiFactionIds: FactionId[] = ['termites', 'red_fire_ants', 'spiders'];

  readonly mapManager: MapManager;
  readonly biomeSystem: BiomeSystem;
  readonly pathfinding: PathfindingSystem;
  readonly fogSystem: FogOfWarSystem;
  readonly spatialHash: SpatialHash<Unit>;
  readonly webHash: SpatialHash<WebTrap>;
  readonly resourceSystem: ResourceSystem;
  readonly territorySystem: TerritorySystem;
  readonly outpostAutonomySystem: OutpostAutonomySystem;
  readonly logisticsSystem: LogisticsSystem;
  readonly convoySystem: ConvoySystem;
  readonly diplomacySystem: FactionDiplomacySystem;
  readonly strategicAI: StrategicAIController;
  readonly formationSystem: FormationSystem;
  readonly reinforcementSystem: ReinforcementSystem;
  readonly siegeSystem: SiegeSystem;
  readonly scheduler: WorldSimulationScheduler;
  readonly profiler: PerformanceProfiler;
  readonly remainsSystem: BattlefieldRemainsSystem;
  readonly scoutIntelSystem: ScoutIntelSystem;
  readonly raiderSystem: RaiderSystem;
  readonly campaignSystem: CampaignSystem;
  readonly ecosystemSystem: EcosystemSystem;
  readonly worldEventSystem: WorldEventSystem;
  readonly queenSystem: QueenSystem;
  readonly undergroundSystem: UndergroundSystem;
  readonly weatherSystem: WeatherSystem;
  readonly techSystem: TechSystem;
  readonly combatSystem: CombatSystem;
  readonly defenseAnalyzer: ColonyDefenseAnalyzer;
  readonly defenceSystem: DefenceSystem;
  readonly buildingSystem: BuildingSystem;
  readonly selectionSystem: SelectionSystem;
  readonly aiControllers: ColonyAI[];

  units: Unit[] = [];
  buildings: Building[] = [];
  webTraps: WebTrap[] = [];
  acidPuddles: AcidPuddle[] = [];
  projectiles: Projectile[] = [];
  worldProps: WorldPropDef[] = [];
  chitinTrophyEarned: Record<FactionId, boolean> = {
    black_ants: false,
    termites: false,
    red_fire_ants: false,
    spiders: false,
  };

  // Playable Commander Hero state
  commanderId: number | null = null;
  commanderRespawnTimer = 0;
  commanderStrikeCooldown = 0;
  commanderWarCryCooldown = 0;
  commanderInputX = 0;
  commanderInputY = 0;
  squadOrder: SquadOrderMode = 'free';
  followCam = true;
  pendingAbilityVisuals: Array<{ kind: 'cleave' | 'warcry' | 'heal' | 'blast'; x: number; y: number; angle: number }> = [];
  private squadFollowSyncTimer = 0;
  private starveDrainAccum = 0;

  matchStatus: MatchStatus = 'playing';
  victoryPath: VictoryPath | null = null;
  victoryWinnerId: FactionId | null = null;
  private territorialHolder: FactionId | null = null;
  private territorialHoldTimer = 0;
  private economicHolder: FactionId | null = null;
  private economicHoldTimer = 0;
  paused = false;
  elapsedSeconds = 0;
  buildMenuOpen = false;
  buildMode: BuildingType | null = null;
  buildTrapMode: TrapType | null = null;
  buildRotation = 0;
  wallPlanMode: WallPlanMode = 'single';
  wallPlanCells: WallPlanCell[] = [];
  wallPlanConnectingIds: number[] = [];
  wallPlanSummary: WallPlanSummary | null = null;
  wallPathWaypoints: Array<{ x: number; y: number }> = [];
  pendingWallPops: Array<{ buildingId: number; x: number; y: number; delay: number }> = [];
  attackMoveMode = false;
  patrolMode = false;
  defendAreaMode = false;
  activeFormation: FormationType = 'line';
  workerPriority: WorkerPriority = 'balanced';
  strategicOverlay: StrategicOverlayMode = 'none';
  outpostBuildMode: OutpostType | null = null;
  selectedOutpostId: number | null = null;
  selectedConvoyId: number | null = null;
  saveStatusText: string | null = null;
  private saveStatusTimer = 0;
  private autosaveTimer = 120;
  notifications: NotificationItem[] = [];
  private notifCooldowns = new Map<string, number>();
  settings: UserSettings = { ...DEFAULT_SETTINGS };
  saveSlots: SaveSlotMeta[] = [];
  onTitleScreen = true;
  private buildingById = new Map<number, Building>();
  private unitById = new Map<number, Unit>();
  private aliveUnitIdsBuf = new Set<number>();
  private distressCooldowns = new Map<FactionId, number>();
  private queenRecallCooldowns = new Map<FactionId, number>();
  private alertBuf: Unit[] = [];
  difficulty: DifficultyId = 'normal';
  pheromoneTrails: Array<{ x: number; y: number; kind: 'food' | 'material' | 'water' | 'scout'; age: number; maxAge: number }> = [];
  private workerAutoTimer = 1.0;
  private pheromoneDropTimer = 0;
  private wildlifeRespawnTimer = 45;
  raidAlertText: string | null = null;
  raidAlertTimer = 0;
  underAttackAlert: UnderAttackSnapshot | null = null;
  minimapPings: MinimapPingSnapshot[] = [];

  // Updated by MainScene so Under Attack alerts trigger only for OFF-SCREEN hits!
  cameraView: CameraViewportSnapshot = { x: 0, y: 0, width: 1280, height: 720, zoom: 1 };

  private idCounter = 1;
  private events: GameEventBus;
  private rawEvents: GameEventBus;
  private seed: number;
  private fogUpdateTimer = 0;
  private pathGridDirty = false;
  private underAttackCooldown = 0;
  private queryBuf: Unit[] = [];
  private webBuf: WebTrap[] = [];

  constructor(events: GameEventBus, seed = 4207) {
    this.seed = seed;
    this.rawEvents = events;
    this.events = {
      ...events,
      onRaidAlert: (message: string) => {
        this.raidAlertText = message;
        this.raidAlertTimer = 6.5;
        this.pushNotification('warning', message);
        this.rawEvents.onRaidAlert(message);
      },
      onMinimapPing: (x: number, y: number, color: string) => {
        this.minimapPings.push({ x, y, color, age: 0, maxAge: 3.5 });
        this.rawEvents.onMinimapPing(x, y, color);
      },
      onUnderAttack: (x: number, y: number, message: string) => {
        this.pushNotification('danger', message, x, y);
        this.handleUnderAttack(x, y, message);
      },
    };
    this.settings = loadUserSettings();
    this.saveSlots = listSaveSlots();

    const nextId = () => this.idCounter++;
    this.mapManager = new MapManager(this.seed);
    this.biomeSystem = new BiomeSystem(this.mapManager);
    this.pathfinding = new PathfindingSystem();
    this.fogSystem = new FogOfWarSystem();
    this.spatialHash = new SpatialHash<Unit>();
    this.webHash = new SpatialHash<WebTrap>();
    this.resourceSystem = new ResourceSystem(nextId, this.events);
    this.territorySystem = new TerritorySystem(nextId, this.events, this.resourceSystem);
    this.outpostAutonomySystem = new OutpostAutonomySystem();
    this.logisticsSystem = new LogisticsSystem();
    this.remainsSystem = new BattlefieldRemainsSystem(nextId);
    this.convoySystem = new ConvoySystem(nextId, this.events, this.resourceSystem, this.remainsSystem);
    this.diplomacySystem = new FactionDiplomacySystem();
    this.strategicAI = new StrategicAIController();
    this.formationSystem = new FormationSystem(nextId);
    this.reinforcementSystem = new ReinforcementSystem(nextId, this.events);
    this.siegeSystem = new SiegeSystem(nextId, this.events);
    this.scheduler = new WorldSimulationScheduler();
    this.profiler = new PerformanceProfiler();
    this.scoutIntelSystem = new ScoutIntelSystem(nextId);
    this.raiderSystem = new RaiderSystem(nextId, this.events, this.resourceSystem, this.remainsSystem);
    this.campaignSystem = new CampaignSystem(this.events);
    this.convoySystem.setOnInterception((victim, attacker) => {
      this.diplomacySystem.recordConvoyInterception(victim, attacker);
    });
    this.siegeSystem.setOnDefensiveVictory((defender, attacker) => {
      this.diplomacySystem.recordDefensiveVictory(defender, attacker);
    });
    this.queenSystem = new QueenSystem(this.resourceSystem, this.events);
    this.undergroundSystem = new UndergroundSystem(this.resourceSystem, this.events);
    this.weatherSystem = new WeatherSystem(this.events);
    this.techSystem = new TechSystem(this.resourceSystem, this.events);
    this.combatSystem = new CombatSystem(this.events, this.playerFactionId);
    this.defenseAnalyzer = new ColonyDefenseAnalyzer();
    this.combatSystem.setOnUnitKilled((victim, attacker) => this.handleUnitKilled(victim, attacker));
    this.combatSystem.setOnUnitDamaged((victim, attacker) => this.handleUnitDamaged(victim, attacker));
    this.combatSystem.setOnBuildingDamaged((building, attacker) => this.handleBuildingDamaged(building, attacker));
    this.defenceSystem = new DefenceSystem(nextId, this.events, this.resourceSystem, this.combatSystem);
    this.defenceSystem.setOnTrapEvent((trap, triggered) => {
      if (triggered) {
        const danger = trap.damage + (trap.slowDuration > 0 ? 18 : 0) + trap.burnDps * trap.burnDuration;
        this.defenseAnalyzer.markTrapTriggered(trap.factionId, trap.x, trap.y, trap.radius + 10, danger, this.elapsedSeconds);
      } else {
        this.defenseAnalyzer.markDirty(trap.factionId);
      }
    });
    this.ecosystemSystem = new EcosystemSystem(nextId, this.events, this.resourceSystem, this.combatSystem);
    this.worldEventSystem = new WorldEventSystem(nextId, this.events, this.resourceSystem);
    this.buildingSystem = new BuildingSystem(nextId, this.events, this.resourceSystem);
    this.buildingSystem.setQueenSystem(this.queenSystem);
    this.buildingSystem.setExtraStorageBonusProvider((fid) =>
      fid === this.playerFactionId ? this.undergroundSystem.getStorageBonus() : { food: 0, material: 0, water: 0 },
    );
    this.selectionSystem = new SelectionSystem(this.playerFactionId, this.events);
    this.selectionSystem.setPathfinding(this.pathfinding);
    this.aiControllers = this.aiFactionIds.map((fid) => {
      const ai = new ColonyAI(fid, this.resourceSystem, this.buildingSystem, this.events);
      ai.setTechSystem(this.techSystem);
      ai.setTerritorySystem(this.territorySystem);
      ai.setPathfinding(this.pathfinding);
      ai.setDefenseAnalyzer(this.defenseAnalyzer);
      return ai;
    });

    this.setupMatch();
  }

  private handleUnitDamaged(victim: Unit, attackerFactionId: AttackerId): void {
    const cd = this.distressCooldowns.get(victim.factionId) ?? 0;
    if (cd > 0) return;
    this.distressCooldowns.set(victim.factionId, COMBAT_ALERT_CONFIG.distressCooldown);

    const { attackerUnit, attackerBoss } = this.findNearestAggressor(victim.x, victim.y, victim.factionId, attackerFactionId);
    this.combatSystem.triggerLocalDistressCall(
      victim.factionId,
      victim.x,
      victim.y,
      attackerUnit,
      attackerBoss,
      this.unitById,
      this.spatialHash,
      COMBAT_ALERT_CONFIG.assistRadius,
    );
  }

  private handleBuildingDamaged(building: Building, attackerFactionId: AttackerId): void {
    // 1. Global Queen Emergency Recall when any faction's HQ (Queen's Chamber) takes damage
    if (building.def.isHQ && building.alive) {
      const qCd = this.queenRecallCooldowns.get(building.factionId) ?? 0;
      if (qCd <= 0) {
        this.queenRecallCooldowns.set(building.factionId, COMBAT_ALERT_CONFIG.queenRecallCooldown);
        this.combatSystem.triggerGlobalQueenRecall(
          building.factionId,
          building.x,
          building.y,
          this.units,
          this.playerFactionId,
        );
        if (building.factionId === this.playerFactionId) {
          const msg = 'QUEEN UNDER ATTACK! Army Recalling!';
          this.underAttackAlert = { text: msg, x: building.x, y: building.y, remaining: 6.0 };
          this.underAttackCooldown = UNDER_ATTACK_COOLDOWN;
          this.events.onRaidAlert(msg);
          this.events.onSound('under_attack');
          this.events.onMinimapPing(building.x, building.y, '#ef4444');
        }
      }
      return;
    }

    // 2. Local Ally Distress Call for non-HQ structures
    if (isWallBuildingType(building.buildingType) && building.hp <= building.maxHp * 0.55) {
      this.defenseAnalyzer.markDirty(building.factionId);
    }
    const cd = this.distressCooldowns.get(building.factionId) ?? 0;
    if (cd > 0) return;
    this.distressCooldowns.set(building.factionId, COMBAT_ALERT_CONFIG.distressCooldown);

    const { attackerUnit, attackerBoss } = this.findNearestAggressor(building.x, building.y, building.factionId, attackerFactionId);
    this.combatSystem.triggerLocalDistressCall(
      building.factionId,
      building.x,
      building.y,
      attackerUnit,
      attackerBoss,
      this.unitById,
      this.spatialHash,
      COMBAT_ALERT_CONFIG.assistRadius,
    );
  }

  private findNearestAggressor(
    x: number,
    y: number,
    victimFactionId: FactionId,
    attackerFactionId: AttackerId,
  ): { attackerUnit: Unit | null; attackerBoss: WorldBoss | null } {
    if (attackerFactionId === 'neutral') {
      const boss = this.combatSystem.findNearestWorldBoss(
        x,
        y,
        this.ecosystemSystem.bosses,
        COMBAT_ALERT_CONFIG.assistRadius,
      );
      return { attackerUnit: null, attackerBoss: boss };
    }

    const candidates = this.spatialHash.queryRadius(x, y, COMBAT_ALERT_CONFIG.assistRadius, this.alertBuf);
    let best: Unit | null = null;
    let bestDist: number = COMBAT_ALERT_CONFIG.assistRadius;
    for (let i = 0; i < candidates.length; i++) {
      const c = candidates[i];
      if (!c.alive || c.factionId === victimFactionId) continue;
      if (c.factionId !== attackerFactionId) continue;
      const d = dist(x, y, c.x, c.y);
      if (d < bestDist) {
        bestDist = d;
        best = c;
      }
    }
    return { attackerUnit: best, attackerBoss: null };
  }

  private handleUnderAttack(x: number, y: number, message: string): void {
    if (this.underAttackCooldown > 0) return;
    // Check if the hit happened outside the current camera viewport
    const v = this.cameraView;
    const isOffScreen = x < v.x || x > v.x + v.width || y < v.y || y > v.y + v.height;
    if (!isOffScreen) return;

    this.underAttackCooldown = UNDER_ATTACK_COOLDOWN;
    this.underAttackAlert = { text: message, x, y, remaining: 5.5 };
    this.events.onSound('under_attack');
    this.events.onMinimapPing(x, y, '#ef4444');
    this.rawEvents.onUnderAttack?.(x, y, message);
  }

  restart(newSeed?: number): void {
    this.seed = newSeed ?? Math.floor(Math.random() * 90000) + 1000;
    this.idCounter = 1;
    this.units = [];
    this.buildings = [];
    this.defenseAnalyzer.reset();
    this.webTraps = [];
    this.acidPuddles = [];
    this.projectiles = [];
    this.matchStatus = 'playing';
    this.victoryPath = null;
    this.victoryWinnerId = null;
    this.territorialHolder = null;
    this.territorialHoldTimer = 0;
    this.economicHolder = null;
    this.economicHoldTimer = 0;
    this.distressCooldowns.clear();
    this.queenRecallCooldowns.clear();
    this.paused = false;
    this.elapsedSeconds = 0;
    this.buildMenuOpen = false;
    this.buildMode = null;
    this.buildTrapMode = null;
    this.outpostBuildMode = null;
    this.wallPlanMode = 'single';
    this.clearWallPlan();
    this.pendingWallPops = [];
    this.strategicOverlay = 'none';
    this.buildRotation = 0;
    this.attackMoveMode = false;
    this.patrolMode = false;
    this.defendAreaMode = false;
    this.pheromoneTrails = [];
    this.workerAutoTimer = 1.0;
    this.pheromoneDropTimer = 0;
    this.wildlifeRespawnTimer = 45;
    this.raidAlertText = null;
    this.raidAlertTimer = 0;
    this.underAttackAlert = null;
    this.underAttackCooldown = 0;
    this.minimapPings = [];
    this.fogUpdateTimer = 0;

    this.mapManager.regenerate(this.seed);
    this.fogSystem.reset();
    this.weatherSystem.reset();
    this.techSystem.reset();
    this.resourceSystem.reset();
    this.territorySystem.reset();
    this.outpostAutonomySystem.reset();
    this.logisticsSystem.reset();
    this.convoySystem.reset();
    this.diplomacySystem.reset();
    this.strategicAI.reset();
    this.formationSystem.reset();
    this.reinforcementSystem.reset();
    this.siegeSystem.reset();
    this.scheduler.reset();
    this.remainsSystem.reset();
    this.scoutIntelSystem.reset();
    this.raiderSystem.reset();
    this.campaignSystem.reset(this.campaignSystem.gameMode);
    this.notifications = [];
    this.notifCooldowns.clear();
    this.autosaveTimer = 120;
    this.selectedOutpostId = null;
    this.selectedConvoyId = null;
    this.saveStatusText = null;
    this.saveStatusTimer = 0;
    this.ecosystemSystem.reset();
    this.worldEventSystem.reset();
    this.queenSystem.reset();
    this.undergroundSystem.reset();
    this.chitinTrophyEarned = { black_ants: false, termites: false, red_fire_ants: false, spiders: false };
    this.combatSystem.reset();
    this.defenceSystem.reset();
    this.buildingSystem.reset();
    this.selectionSystem.resetAll(this.units, this.buildings, this.resourceSystem.nodes);
    this.commanderId = null;
    this.commanderRespawnTimer = 0;
    this.commanderStrikeCooldown = 0;
    this.commanderWarCryCooldown = 0;
    this.commanderInputX = 0;
    this.commanderInputY = 0;
    this.squadOrder = 'free';
    this.followCam = true;
    this.workerPriority = 'balanced';
    this.pendingAbilityVisuals = [];
    this.starveDrainAccum = 0;
    for (const ai of this.aiControllers) {
      ai.reset();
      ai.setDifficulty(this.difficulty);
    }

    this.setupMatch();
  }

  private setupMatch(): void {
    this.resourceSystem.spawnMapResources(this.seed, (x, y) => this.biomeSystem.getBiomeAt(x, y));
    this.territorySystem.spawnTerritories();
    this.raiderSystem.spawnCamps(this.seed);
    this.ecosystemSystem.spawnEcosystem();
    this.spawnWorldProps();

    let playerHQ: Building | null = null;
    for (const fid of FACTION_IDS) {
      const pos = FACTIONS[fid].hqSpawn;
      const hq = new Building(this.idCounter++, fid, 'hq', pos.x, pos.y, true);
      if (fid === this.playerFactionId) {
        hq.seenByPlayer = true;
        playerHQ = hq;
      }
      this.buildings.push(hq);
      if (fid !== this.playerFactionId) {
        this.spawnEnemyEstablishedBase(fid, hq);
      }
      this.resourceSystem.recomputeCaps(fid, this.buildings);
      this.spawnStartingColony(fid, hq);
    }

    // Dynamic auto-tiling wall connection masks + AI initial outpost claims (NO hardcoded fixed flags!)
    this.buildingSystem.recomputeWallMasks(this.buildings);
    this.territorySystem.placeOutpost('termites', 'mining_outpost', 13900, 2600, this.mapManager, false);
    this.territorySystem.placeOutpost('red_fire_ants', 'water_outpost', 2600, 2600, this.mapManager, false);
    this.territorySystem.placeOutpost('spiders', 'scout_outpost', 13900, 13600, this.mapManager, false);

    this.updateBiomeEffectsForBuildings();
    this.pathfinding.rebuildGrid(this.buildings);
    this.spatialHash.rebuild(this.units);
    this.fogSystem.update(this.playerFactionId, this.units, this.buildings, this.territorySystem.flags, 1, 1);

    if (playerHQ) {
      this.selectionSystem.selectedBuildingId = playerHQ.id;
      this.selectionSystem.syncFlags(this.units, this.buildings, this.resourceSystem.nodes);
    }
  }

  private spawnEnemyEstablishedBase(factionId: FactionId, hq: Building): void {
    const dir = Math.atan2(MAP_CENTER.y - hq.y, MAP_CENTER.x - hq.x);
    // Established food storage depot
    const sx = hq.x + Math.cos(dir + 1.45) * 145;
    const sy = hq.y + Math.sin(dir + 1.45) * 145;
    this.buildings.push(new Building(this.idCounter++, factionId, 'storage', sx, sy, true));

    // Pre-built forward defence structure
    const defType: BuildingType = factionId === 'termites' ? 'spitter_mound' : 'barracks';
    const dx = hq.x + Math.cos(dir - 1.15) * 155;
    const dy = hq.y + Math.sin(dir - 1.15) * 155;
    this.buildings.push(new Building(this.idCounter++, factionId, defType, dx, dy, true));

    // Defensive wall arc facing the contested center
    const wallType: BuildingType =
      factionId === 'termites' ? 'stone_wall' : factionId === 'red_fire_ants' ? 'wooden_wall' : 'soil_wall';
    const wallOffsets = factionId === 'termites' ? [-0.45, 0, 0.45] : [-0.32, 0.32];
    for (const off of wallOffsets) {
      const wx = hq.x + Math.cos(dir + off) * 178;
      const wy = hq.y + Math.sin(dir + off) * 178;
      const deg = Math.round(((dir + off + Math.PI / 2) * 180) / Math.PI);
      this.buildings.push(new Building(this.idCounter++, factionId, wallType, wx, wy, true, deg));
    }
  }

  private spawnWorldProps(): void {
    this.worldProps = [];
    const rng = new SeededRandom(this.seed + 5511);

    // Signature human storytelling landmarks distributed across the 16384x16384 world
    this.worldProps.push(
      { id: this.idCounter++, kind: 'bottle_cap', x: 2460, y: 13520, angle: 0.25, scale: 1.15 },
      { id: this.idCounter++, kind: 'pencil', x: 3850, y: 12180, angle: -0.35, scale: 1.25 },
      { id: this.idCounter++, kind: 'bottle_cap', x: 7680, y: 8610, angle: -0.6, scale: 1.2 },
      { id: this.idCounter++, kind: 'pencil', x: 9540, y: 6910, angle: 0.55, scale: 1.25 },
      { id: this.idCounter++, kind: 'bottle_cap', x: 12920, y: 3180, angle: 1.1, scale: 1.1 },
    );

    for (let i = 0; i < 155; i++) {
      const px = rng.range(180, MAP_WIDTH - 180);
      const py = rng.range(180, MAP_HEIGHT - 180);
      if (FACTION_IDS.some((fid) => dist(px, py, FACTIONS[fid].hqSpawn.x, FACTIONS[fid].hqSpawn.y) < 190)) continue;
      const biome = this.biomeSystem.getBiomeAt(px, py);
      let kind: WorldPropDef['kind'] = 'autumn_leaf';
      if (biome === 'garden_soil' || biome === 'neutral_grass') {
        const pool: WorldPropDef['kind'][] = ['flower_patch', 'bush', 'flower_patch', 'autumn_leaf', 'moss_pebble'];
        kind = pool[i % pool.length];
      } else if (biome === 'rotting_wood') {
        const pool: WorldPropDef['kind'][] = ['dead_stump', 'mushroom_clump', 'autumn_leaf', 'twig'];
        kind = pool[i % pool.length];
      } else if (biome === 'rocky_highlands') {
        const pool: WorldPropDef['kind'][] = ['boulder', 'boulder', 'moss_pebble'];
        kind = pool[i % pool.length];
      } else if (biome === 'dry_sand') {
        const pool: WorldPropDef['kind'][] = ['boulder', 'twig', 'moss_pebble'];
        kind = pool[i % pool.length];
      } else {
        const pool: WorldPropDef['kind'][] = ['mushroom_clump', 'dead_stump', 'boulder', 'moss_pebble'];
        kind = pool[i % pool.length];
      }
      this.worldProps.push({
        id: this.idCounter++,
        kind,
        x: px,
        y: py,
        angle: rng.range(0, Math.PI * 2),
        scale: rng.range(0.82, 1.32),
      });
    }
  }

  grantCommanderChitinUpgrade(factionId: FactionId): void {
    this.chitinTrophyEarned[factionId] = true;
    if (factionId === this.playerFactionId) {
      const cmd = this.getCommanderUnit();
      if (cmd && !cmd.hasChitinSheen) {
        cmd.hasChitinSheen = true;
        const techMult = this.techSystem.hasTech(factionId, 'chitin_plating') ? 1.2 : 1.0;
        cmd.maxHp = Math.round(cmd.def.maxHp * techMult * 1.15);
        cmd.hp = cmd.maxHp;
      }
    }
  }

  private handleUnitKilled(victim: Unit, attackerFactionId: AttackerId): void {
    if (attackerFactionId === 'neutral' || attackerFactionId === victim.factionId) return;
    this.diplomacySystem.recordAttack(victim.factionId, attackerFactionId, 1.5);
    // Protein-rich Food harvest from hunting / combat kills!
    const proteinGain =
      victim.unitType === 'royal_guard' || victim.unitType === 'commander'
        ? NUTRITION_CONFIG.killProteinGuard
        : victim.unitType === 'soldier' || victim.unitType === 'spitter'
          ? NUTRITION_CONFIG.killProteinSoldier
          : NUTRITION_CONFIG.killProteinBase;

    this.resourceSystem.deposit(
      attackerFactionId,
      'food',
      proteinGain,
      victim.x,
      victim.y,
      attackerFactionId === this.playerFactionId,
      'protein',
    );
    // Battlefield Remains lifecycle: convert dead unit into harvestable/scavengable carcass
    this.remainsSystem.spawnRemains(
      `${FACTIONS[victim.factionId].shortName} ${victim.def.name}`,
      victim.x,
      victim.y,
      Math.round(proteinGain * 2.5),
      Math.round(proteinGain * 1.8),
    );
  }

  private spawnStartingColony(factionId: FactionId, hq: Building): void {
    const dirToCenter = Math.atan2(MAP_CENTER.y - hq.y, MAP_CENTER.x - hq.x);
    const resTypes = ['food', 'material', 'water'] as const;
    const isPlayer = factionId === this.playerFactionId;
    const workerCount = isPlayer ? STARTING_WORKERS : STARTING_WORKERS + 2;
    const soldierCount = isPlayer ? STARTING_SOLDIERS : STARTING_SOLDIERS + 2;

    for (let i = 0; i < workerCount; i++) {
      const a = dirToCenter + (i - (workerCount - 1) / 2) * 0.36;
      const u = this.spawnUnit(
        factionId,
        'worker',
        hq.x + Math.cos(a) * (hq.radius + 32),
        hq.y + Math.sin(a) * (hq.radius + 32),
      );
      if (!isPlayer) {
        const nearest = this.resourceSystem.findNearestNode(hq.x, hq.y, resTypes[i % 3]);
        if (nearest) u.orderGather(nearest.id);
      } else if (i < 3) {
        const nearest = this.resourceSystem.findNearestNode(hq.x, hq.y, resTypes[i]);
        if (nearest) u.orderGather(nearest.id);
      }
    }

    for (let i = 0; i < soldierCount; i++) {
      const a = dirToCenter + (i - (soldierCount - 1) / 2) * 0.28;
      this.spawnUnit(
        factionId,
        'soldier',
        hq.x + Math.cos(a) * (hq.radius + 68),
        hq.y + Math.sin(a) * (hq.radius + 68),
      );
    }

    if (isPlayer) {
      this.spawnUnit(
        factionId,
        'scout',
        hq.x + Math.cos(dirToCenter) * (hq.radius + 88),
        hq.y + Math.sin(dirToCenter) * (hq.radius + 88),
      );
      // Spawn Playable Commander Ant (Colony Senapati) right beside HQ!
      const cmd = this.spawnUnit(
        factionId,
        'commander',
        hq.x + Math.cos(dirToCenter - 0.1) * (hq.radius + 48),
        hq.y + Math.sin(dirToCenter - 0.1) * (hq.radius + 48),
      );
      this.commanderId = cmd.id;
    } else {
      // Stronger veteran unit & patrolling border scout for established enemy colonies!
      const vetType: UnitType =
        factionId === 'termites' ? 'tank' : factionId === 'red_fire_ants' ? 'archer' : 'assassin';
      this.spawnUnit(
        factionId,
        vetType,
        hq.x + Math.cos(dirToCenter + 0.15) * (hq.radius + 95),
        hq.y + Math.sin(dirToCenter + 0.15) * (hq.radius + 95),
      );
      const borderScout = this.spawnUnit(
        factionId,
        'scout',
        hq.x + Math.cos(dirToCenter) * 280,
        hq.y + Math.sin(dirToCenter) * 280,
      );
      borderScout.orderPatrol(hq.x + Math.cos(dirToCenter + 0.55) * 480, hq.y + Math.sin(dirToCenter + 0.55) * 480);
    }
  }

  spawnUnit(
    factionId: FactionId,
    unitType: UnitType,
    x: number,
    y: number,
    rallyX?: number,
    rallyY?: number,
  ): Unit {
    const pos = this.mapManager.clampToMap(x, y, 22);
    const unit = new Unit(this.idCounter++, factionId, unitType, pos.x, pos.y);
    const techMods = this.techSystem.getModifiers(factionId);
    if (techMods.hpMultiplier !== 1) {
      unit.maxHp = Math.round(unit.def.maxHp * techMods.hpMultiplier);
      unit.hp = unit.maxHp;
    }
    unit.biome = this.biomeSystem.getModifiers(factionId, pos.x, pos.y);
    unit.angle = Math.atan2(MAP_CENTER.y - pos.y, MAP_CENTER.x - pos.x);

    if (rallyX !== undefined && rallyY !== undefined) {
      if (unitType === 'worker') {
        const nearNode = this.resourceSystem.findNearestNode(rallyX, rallyY);
        if (nearNode && dist(nearNode.x, nearNode.y, rallyX, rallyY) < 95) {
          unit.orderGather(nearNode.id);
        } else {
          unit.orderMove(rallyX, rallyY, false);
        }
      } else {
        unit.orderMove(rallyX + (Math.random() - 0.5) * 24, rallyY + (Math.random() - 0.5) * 24, true);
      }
    }

    this.units.push(unit);
    return unit;
  }

  private tryPlaceWebTrap(unit: Unit): void {
    if (!unit.def.canPlaceWeb || unit.webPlaceCooldown > 0) return;
    const ownTraps = this.webTraps.filter((w) => w.alive && w.factionId === unit.factionId);
    if (ownTraps.length >= WEB_TRAP_CONFIG.maxTrapsPerFaction) return;
    if (ownTraps.some((w) => dist(w.x, w.y, unit.x, unit.y) < 110)) return;

    this.webTraps.push(new WebTrap(this.idCounter++, unit.factionId, unit.x, unit.y));
    const wMods = this.weatherSystem.getFactionModifiers(unit.factionId);
    unit.webPlaceCooldown = (unit.def.webCooldown ?? 15) * (wMods.webCooldownMultiplier ?? 1);
    if (this.fogSystem.isVisible(unit.x, unit.y)) {
      this.events.onSound('web');
    }
  }

  private fireProjectile(
    factionId: FactionId,
    startX: number,
    startY: number,
    targetX: number,
    targetY: number,
    targetUnitId: number | null,
    targetBuildingId: number | null,
    damage: number,
    speed: number,
    armorShred: number,
    isTurretShot: boolean,
    targetBossId: number | null = null,
    damageType: DamageType = 'acid',
    kind: 'acid' | 'arrow' = 'acid',
  ): void {
    this.projectiles.push(
      new Projectile(
        this.idCounter++,
        factionId,
        startX,
        startY,
        targetX,
        targetY,
        targetUnitId,
        targetBuildingId,
        damage,
        speed,
        armorShred,
        kind === 'arrow' ? '#fde68a' : '#a3e635',
        isTurretShot,
        targetBossId,
        damageType,
        kind,
      ),
    );
    if (this.fogSystem.isVisible(startX, startY) || factionId === this.playerFactionId) {
      this.events.onSound(kind === 'arrow' ? 'hit' : 'acid');
    }
  }

  step(dt: number): void {
    if (this.raidAlertTimer > 0) {
      this.raidAlertTimer = Math.max(0, this.raidAlertTimer - dt);
      if (this.raidAlertTimer === 0) this.raidAlertText = null;
    }
    if (this.underAttackCooldown > 0) {
      this.underAttackCooldown = Math.max(0, this.underAttackCooldown - dt);
    }
    if (this.underAttackAlert) {
      this.underAttackAlert.remaining -= dt;
      if (this.underAttackAlert.remaining <= 0) this.underAttackAlert = null;
    }
    if (this.saveStatusTimer > 0) {
      this.saveStatusTimer = Math.max(0, this.saveStatusTimer - dt);
      if (this.saveStatusTimer === 0) this.saveStatusText = null;
    }
    // In-place compaction avoids per-frame array allocation / GC churn
    let wp = 0;
    for (let i = 0; i < this.minimapPings.length; i++) {
      const p = this.minimapPings[i];
      p.age += dt;
      if (p.age < p.maxAge) this.minimapPings[wp++] = p;
    }
    this.minimapPings.length = wp;

    if (this.paused || this.onTitleScreen || this.matchStatus !== 'playing') return;

    this.autosaveTimer -= dt;
    if (this.autosaveTimer <= 0) {
      this.autosaveTimer = 120;
      this.saveGame('autosave');
    }

    const updateT0 = performance.now();
    this.elapsedSeconds += dt;
    this.weatherSystem.update(dt);

    // Tick Queen upkeep + Colony unit Food upkeep & Starvation
    this.resourceSystem.tickUpkeep(
      dt,
      (fid) => this.getTotalFoodUpkeepPerMin(fid),
      this.playerFactionId,
    );
    this.resourceSystem.updateRegeneration(dt, this.weatherSystem.current);
    this.queenSystem.update(
      dt,
      this.playerFactionId,
      (fid) => this.resourceSystem.isFoodZero(fid),
      (fid) => this.resourceSystem.getNutritionSnapshot(fid).proteinRatio,
      () => this.undergroundSystem.getBonusEggCap(),
      () => this.undergroundSystem.getEggSpeedMult(),
    );
    const pHQ = this.buildingSystem.findHQ(this.playerFactionId, this.buildings);
    this.undergroundSystem.update(
      dt,
      this.playerFactionId,
      this.weatherSystem.current,
      Boolean(this.worldEventSystem.floodLane),
      pHQ?.x ?? 780,
      pHQ?.y ?? MAP_HEIGHT - 960,
    );

    const playerStarving = this.resourceSystem.getFoodZeroSeconds(this.playerFactionId) >= STARVATION_CONFIG.graceSeconds;
    if (playerStarving) {
      this.starveDrainAccum += STARVATION_CONFIG.hpDrainPerSec * dt;
    } else {
      this.starveDrainAccum = 0;
    }
    const starveDrainTick = this.starveDrainAccum >= 1 ? Math.floor(this.starveDrainAccum) : 0;
    if (starveDrainTick > 0) this.starveDrainAccum -= starveDrainTick;

    // Commander cooldowns & 30s respawn
    if (this.commanderStrikeCooldown > 0) this.commanderStrikeCooldown = Math.max(0, this.commanderStrikeCooldown - dt);
    if (this.commanderWarCryCooldown > 0) this.commanderWarCryCooldown = Math.max(0, this.commanderWarCryCooldown - dt);
    for (const [fid, val] of this.distressCooldowns) {
      if (val <= dt) this.distressCooldowns.delete(fid);
      else this.distressCooldowns.set(fid, val - dt);
    }
    for (const [fid, val] of this.queenRecallCooldowns) {
      if (val <= dt) this.queenRecallCooldowns.delete(fid);
      else this.queenRecallCooldowns.set(fid, val - dt);
    }

    const commander = this.getCommanderUnit();
    const commanderAlive = Boolean(commander);
    if (!commanderAlive && this.matchStatus === 'playing') {
      if (this.commanderRespawnTimer <= 0) {
        const respawnMult = this.queenSystem.getEvolutionModifiers(this.playerFactionId).commanderRespawnMult;
        this.commanderRespawnTimer = Math.round(COMMANDER_CONFIG.respawnTime * respawnMult);
        this.events.onRaidAlert(`Commander fallen! Respawning at Queen in ${this.commanderRespawnTimer}s.`);
      } else {
        this.commanderRespawnTimer = Math.max(0, this.commanderRespawnTimer - dt);
        if (this.commanderRespawnTimer <= 0) {
          const hq = this.buildingSystem.findHQ(this.playerFactionId, this.buildings);
          if (hq) {
            const spawned = this.spawnUnit(this.playerFactionId, 'commander', hq.x + 48, hq.y - 48);
            if (this.chitinTrophyEarned[this.playerFactionId]) {
              spawned.hasChitinSheen = true;
              spawned.maxHp = Math.round(spawned.maxHp * 1.15);
              spawned.hp = spawned.maxHp;
            }
            this.commanderId = spawned.id;
            this.events.onSound('levelup');
            this.events.onRaidAlert('Commander Respawned at Queen\'s Chamber!');
          }
        }
      }
    }

    if (this.pathGridDirty) {
      this.pathfinding.rebuildGrid(this.buildings);
      this.pathGridDirty = false;
    }

    // Rebuild uniform Spatial Hash Grids (160px cells) once per tick!
    this.spatialHash.rebuild(this.units);
    this.webHash.rebuild(this.webTraps);

    // Update Strategic Territory Capture Outposts, Autonomy, Logistics, Convoys, Diplomacy,
    // Strategic AI, Formations, Reinforcements, Sieges, Remains, Scouts, Raiders, Ecosystem, and World Events
    this.territorySystem.update(dt, this.spatialHash, this.playerFactionId, this.elapsedSeconds);
    this.logisticsSystem.update(dt, this.playerFactionId, this.buildings, this.territorySystem.flags, this.spatialHash);
    this.outpostAutonomySystem.update(
      dt,
      this.elapsedSeconds,
      this.territorySystem.flags,
      this.units,
      this.buildings,
      this.resourceSystem.nodes,
      this.spatialHash,
      (fid, x, y) => fid !== this.playerFactionId || this.fogSystem.isVisible(x, y),
    );
    this.convoySystem.update(
      dt,
      this.elapsedSeconds,
      this.outpostAutonomySystem.pendingRequests,
      this.buildings,
      this.territorySystem.flags,
      this.units,
      this.spatialHash,
      this.pathfinding,
      this.playerFactionId,
      (ax, ay, bx, by, fid) => this.logisticsSystem.assessLinkDanger(fid, ax, ay, bx, by, this.spatialHash),
    );
    this.diplomacySystem.update(dt, this.elapsedSeconds);
    const aiT0 = performance.now();
    this.strategicAI.update(
      dt,
      this.elapsedSeconds,
      this.aiFactionIds,
      this.units,
      this.buildings,
      this.resourceSystem.nodes,
      this.territorySystem.flags,
      this.mapManager,
      this.territorySystem,
      this.resourceSystem,
      this.diplomacySystem,
    );
    this.formationSystem.update(dt, this.units, this.pathfinding);
    this.reinforcementSystem.update(dt, this.elapsedSeconds, this.territorySystem.flags, this.units, this.buildings, this.playerFactionId);
    this.siegeSystem.update(dt, this.territorySystem.flags, this.spatialHash, this.playerFactionId);
    this.profiler.recordAI(performance.now() - aiT0);
    this.remainsSystem.update(dt, this.weatherSystem.current);
    this.raiderSystem.update(dt, this.spatialHash);
    this.campaignSystem.update(dt, this.playerFactionId, this.units, {
      buildingsBuilt: this.buildingSystem.getPlayerBuildingsBuilt(),
      playerOutposts: this.territorySystem.getOwnedCount(this.playerFactionId),
      queenLevel: this.queenSystem.getState(this.playerFactionId).level,
      enemiesDefeated: this.combatSystem.getEnemiesDefeated(),
      undergroundUpgrades: this.undergroundSystem.getTotalUpgradesCount(),
      victoryAchieved: false,
    });
    this.scoutIntelSystem.update(
      dt,
      this.elapsedSeconds,
      this.playerFactionId,
      this.units,
      this.buildings,
      this.territorySystem.flags,
      this.raiderSystem.getSnapshots(),
    );
    this.ecosystemSystem.update(
      dt,
      this.weatherSystem.current,
      this.spatialHash,
      this.playerFactionId,
      (x, y) => this.fogSystem.isVisible(x, y),
      (fid) => this.grantCommanderChitinUpgrade(fid),
      (fid) => this.queenSystem.getEvolutionModifiers(fid).aphidTrickleMult,
    );
    this.worldEventSystem.update(
      dt,
      this.weatherSystem.current,
      this.units,
      (x, y) => this.fogSystem.isVisible(x, y),
    );
    this.defenceSystem.update(
      dt,
      this.buildings,
      this.units,
      this.spatialHash,
      this.playerFactionId,
      (x, y) => this.fogSystem.isVisible(x, y),
    );

    // Build O(1) lookup maps instead of O(U*B) linear scans per frame
    this.buildingById.clear();
    this.unitById.clear();
    for (let i = 0; i < this.buildings.length; i++) {
      const b = this.buildings[i];
      if (!b.alive) continue;
      this.buildingById.set(b.id, b);
      if (!b.isConstructed) b.assignedWorkerIds.clear();
    }
    for (let i = 0; i < this.units.length; i++) {
      const u = this.units[i];
      if (u.alive) this.unitById.set(u.id, u);
      if (u.alive && u.state === 'building' && u.targetBuildingId !== null) {
        const tb = this.buildingById.get(u.targetBuildingId);
        if (tb && !tb.isConstructed) tb.assignedWorkerIds.add(u.id);
      }
    }

    // 1. Timers on nodes & traps
    for (const n of this.resourceSystem.nodes) {
      if (n.shakeTimer > 0) n.shakeTimer = Math.max(0, n.shakeTimer - dt);
    }
    for (const w of this.webTraps) {
      w.tick(dt);
    }
    for (const ap of this.acidPuddles) {
      ap.tick(dt);
    }

    // 2. Building timers & Active Defense Turrets (Spitter Mound + HQ self-defense spit!)
    const techCachePre = new Map<FactionId, ReturnType<TechSystem['getModifiers']>>();
    for (const fid of FACTION_IDS) {
      techCachePre.set(fid, this.techSystem.getModifiers(fid));
    }
    for (const b of this.buildings) {
      if (!b.alive) continue;
      if (b.hurtFlashTimer > 0) b.hurtFlashTimer = Math.max(0, b.hurtFlashTimer - dt);
      if (b.attackCooldownTimer > 0) b.attackCooldownTimer = Math.max(0, b.attackCooldownTimer - dt);

      if (b.isConstructed && b.def.attackDamage && b.def.attackRange && b.attackCooldownTimer <= 0) {
        const evo = this.queenSystem.getEvolutionModifiers(b.factionId);
        const turretMult = techCachePre.get(b.factionId)?.turretDamageMult ?? 1;
        const isMound = b.buildingType === 'spitter_mound';
        const isTower = b.buildingType === 'defence_tower';
        const isHQ = Boolean(b.def.isHQ);
        const lvMult = 1 + (b.level - 1) * 0.2;
        const dmg = Math.round(
          b.def.attackDamage * lvMult * (isMound || isTower ? turretMult * evo.turretDamageMult : 1),
        );
        const effRange = b.def.attackRange * (isMound || isTower ? evo.turretRangeMult : 1);
        const effCooldown = (b.def.attackCooldown ?? 1.25) * (isHQ && evo.hqDoubleSpit ? 0.8 : 1);
        const projKind: 'acid' | 'arrow' = isTower ? 'arrow' : 'acid';
        const dmgType: DamageType = b.def.damageType ?? 'acid';
        const target = this.combatSystem.findNearestEnemyUnit(
          b.x,
          b.y,
          b.factionId,
          this.spatialHash,
          effRange,
        );
        if (target) {
          this.fireProjectile(
            b.factionId,
            b.x,
            b.y,
            target.x,
            target.y,
            target.id,
            null,
            dmg,
            isTower ? 460 : 390,
            b.def.armorShredAmount ?? 0,
            true,
            null,
            dmgType,
            projKind,
          );
          if (isHQ && evo.hqDoubleSpit) {
            this.fireProjectile(
              b.factionId,
              b.x + 12,
              b.y - 10,
              target.x,
              target.y,
              target.id,
              null,
              Math.round(dmg * 0.7),
              410,
              1,
              true,
              null,
              dmgType,
              projKind,
            );
          }
          b.attackCooldownTimer = effCooldown;
        } else {
          const bossTarget = this.combatSystem.findNearestWorldBoss(
            b.x,
            b.y,
            this.ecosystemSystem.bosses,
            effRange,
          );
          if (bossTarget) {
            this.fireProjectile(
              b.factionId,
              b.x,
              b.y,
              bossTarget.x,
              bossTarget.y,
              null,
              null,
              dmg,
              isTower ? 460 : 390,
              b.def.armorShredAmount ?? 0,
              true,
              bossTarget.id,
              dmgType,
              projKind,
            );
            b.attackCooldownTimer = effCooldown;
          }
        }
      }
    }

    // 3. Unit modifiers (Biome + Weather + Tech), status ticks, Web Traps, and AI
    const weatherCache = new Map<FactionId, ReturnType<WeatherSystem['getFactionModifiers']>>();
    const techCache = techCachePre;
    for (const fid of FACTION_IDS) {
      weatherCache.set(fid, this.weatherSystem.getFactionModifiers(fid));
    }

    this.scheduler.beginTick();
    const combatT0 = performance.now();
    for (const u of this.units) {
      if (!u.alive) {
        if (u.def.isBomber && !u.hasDetonated) this.detonateBomber(u);
        continue;
      }

      const stepDt = this.scheduler.shouldStepUnit(u, dt, this.cameraView, this.playerFactionId);
      if (stepDt === null) continue;

      // Apply lingering Acid Puddle armor shred (-2 ARM) to enemy units inside
      for (const ap of this.acidPuddles) {
        if (!ap.alive || ap.factionId === u.factionId) continue;
        if (dist(u.x, u.y, ap.x, ap.y) <= ap.radius) {
          u.applyAcidShred(ap.armorShred, 1.5);
        }
      }

      // Honeypot Medic auto-heal & status cleanse (Fire Burn + Web Slow)
      if (u.def.isHealer && u.healCooldownTimer <= 0) {
        this.performMedicHeal(u);
      }
      if (u.hurtFlashTimer > 0) u.hurtFlashTimer = Math.max(0, u.hurtFlashTimer - stepDt);
      if (u.attackCooldownTimer > 0) u.attackCooldownTimer = Math.max(0, u.attackCooldownTimer - stepDt);
      if (u.barricadeHitCooldown > 0) u.barricadeHitCooldown = Math.max(0, u.barricadeHitCooldown - stepDt);
      if (u.flankBonusTimer > 0) u.flankBonusTimer = Math.max(0, u.flankBonusTimer - stepDt);

      const wm = weatherCache.get(u.factionId)!;
      const tm = techCache.get(u.factionId)!;
      const evo = this.queenSystem.getEvolutionModifiers(u.factionId);
      u.biome = this.biomeSystem.getModifiers(u.factionId, u.x, u.y);
      u.weatherSpeedMult = wm.speedMultiplier ?? 1;
      u.weatherAttackMult = wm.attackMultiplier ?? 1;
      u.weatherDamageReduction = wm.damageReduction ?? 0;
      u.weatherRegenBonus = wm.hpRegenPerSecond ?? 0;
      u.techSpeedMult = tm.moveSpeedMultiplier;
      u.techGatherMult =
        tm.gatherSpeedMultiplier *
        evo.workerGatherMult *
        (u.factionId === this.playerFactionId && playerStarving ? STARVATION_CONFIG.gatherPenaltyMult : 1);
      u.techArmorBonus = tm.armorBonus;
      u.techAttackMult = u.unitType === 'soldier' ? tm.soldierAttackMultiplier : 1;
      u.techSpitterRangeMult = tm.spitterRangeMult;
      u.techSpitterExtraShred = tm.spitterExtraShred;
      u.evolutionDamageMult = evo.combatDamageMult;
      u.evolutionGatherMult = evo.workerGatherMult;
      u.evolutionBomberDamageMult = evo.bomberDamageMult;
      u.evolutionHealMult = evo.medicHealMult;
      u.starvingPenalty = u.factionId === this.playerFactionId && playerStarving;
      if (u.healCooldownTimer > 0) u.healCooldownTimer = Math.max(0, u.healCooldownTimer - stepDt);
      u.moraleAttackSpeedMult = u.factionId === this.playerFactionId && !commanderAlive ? COMMANDER_CONFIG.deadMoraleAttackSpeedMult : 1;

      if (starveDrainTick > 0 && u.factionId === this.playerFactionId && u.unitType !== 'worker' && u.unitType !== 'commander' && u.hp > 1) {
        u.hp = Math.max(1, u.hp - starveDrainTick);
      }

      // Direct WASD Commander steering
      if (commander && u.id === commander.id && (this.commanderInputX !== 0 || this.commanderInputY !== 0)) {
        const len = Math.hypot(this.commanderInputX, this.commanderInputY) || 1;
        const nx = this.commanderInputX / len;
        const ny = this.commanderInputY / len;
        const spd = u.effectiveSpeed;
        u.clearOrders();
        u.directControlled = true;
        u.vx = nx * spd;
        u.vy = ny * spd;
        u.x += u.vx * stepDt;
        u.y += u.vy * stepDt;
        u.angle = Math.atan2(ny, nx);
        u.animTimer += stepDt * (spd / 16);
      } else {
        u.directControlled = false;
      }

      const burnDmg = u.tickStatusEffects(stepDt);
      if (burnDmg > 0 && this.fogSystem.isVisible(u.x, u.y)) {
        this.events.onFloatingText({
          x: u.x,
          y: u.y - u.radius - 4,
          text: `-${burnDmg}`,
          color: '#fb923c',
          size: 11,
          vy: -24,
          duration: 0.55,
        });
      }
      if (!u.alive) {
        if (u.def.isBomber && !u.hasDetonated) this.detonateBomber(u);
        continue;
      }

      // SpatialHash-accelerated Web Trap check
      const nearTraps = this.webHash.queryRadius(u.x, u.y, WEB_TRAP_CONFIG.radius + u.radius, this.webBuf);
      for (let i = 0; i < nearTraps.length; i++) {
        const trap = nearTraps[i];
        if (!trap.alive || trap.factionId === u.factionId) continue;
        if (dist(u.x, u.y, trap.x, trap.y) <= trap.radius) {
          u.applyWebSlow(WEB_TRAP_CONFIG.slowDuration);
        }
      }

      if (!u.directControlled) {
        this.updateUnitBehavior(u, stepDt, wm.ambushMultiplierBonus ?? 0, wm.burnDurationMultiplier ?? 1);
      }
    }
    this.profiler.recordCombat(performance.now() - combatT0);

    // Periodic formation sync when Squad Order is 'follow'
    if (commander && this.squadOrder === 'follow') {
      this.squadFollowSyncTimer -= dt;
      if (this.squadFollowSyncTimer <= 0) {
        this.squadFollowSyncTimer = 0.65;
        this.syncSquadFollow(commander);
      }
    }

    // 4. Advance Acid Projectiles
    this.updateProjectiles(dt);

    // 5. SpatialHash-accelerated soft separation & building push-out
    this.resolveCollisions();

    // 6. Advance training queues (with Fast Hatching tech bonus)
    this.buildingSystem.updateQueues(
      dt,
      this.buildings,
      (factionId, unitType, x, y, rx, ry) => this.spawnUnit(factionId, unitType, x, y, rx, ry),
      this.playerFactionId,
      (fid) => techCache.get(fid)?.trainSpeedBonus ?? 0,
    );

    // 7. Autonomous Situational AI controllers for all 3 rival factions
    for (const ai of this.aiControllers) {
      ai.update(
        dt,
        this.units,
        this.buildings,
        this.playerFactionId,
        (u) => this.tryPlaceWebTrap(u),
        this.ecosystemSystem.bosses,
        this.defenceSystem.traps,
        this.webTraps,
      );
    }

    // 8. Check dead bombers & cleanup dead entities
    for (const u of this.units) {
      if (!u.alive && u.def.isBomber && !u.hasDetonated) {
        this.detonateBomber(u);
      }
    }
    const hadDeadBuilding = this.buildings.some((b) => !b.alive);
    if (hadDeadBuilding) {
      for (const b of this.buildings) {
        if (b.alive) continue;
        if (isWallBuildingType(b.buildingType)) {
          this.defenseAnalyzer.recordWallDestroyed(b.factionId, b.x, b.y, b.radius, this.elapsedSeconds);
        } else {
          this.defenseAnalyzer.markDirty(b.factionId);
        }
      }
    }
    this.units = this.units.filter((u) => u.alive);
    this.aliveUnitIdsBuf.clear();
    for (let i = 0; i < this.units.length; i++) this.aliveUnitIdsBuf.add(this.units[i].id);
    this.scheduler.pruneDeadUnits(this.aliveUnitIdsBuf);
    this.buildings = this.buildings.filter((b) => b.alive);
    this.webTraps = this.webTraps.filter((w) => w.alive);
    this.acidPuddles = this.acidPuddles.filter((ap) => ap.alive);
    this.projectiles = this.projectiles.filter((p) => p.alive);
    this.resourceSystem.cleanupDepleted();

    // Update pheromone trail breadcrumbs (in-place compaction — zero GC churn!)
    this.pheromoneDropTimer += dt;
    if (this.pheromoneDropTimer >= 0.42) {
      this.pheromoneDropTimer = 0;
      for (const u of this.units) {
        if (!u.alive || u.factionId !== this.playerFactionId) continue;
        if (u.state === 'returning' && u.carryingType) {
          this.pheromoneTrails.push({ x: u.x, y: u.y, kind: u.carryingType, age: 0, maxAge: 14 });
        } else if (u.unitType === 'scout' && (Math.abs(u.vx) > 2 || Math.abs(u.vy) > 2)) {
          this.pheromoneTrails.push({ x: u.x, y: u.y, kind: 'scout', age: 0, maxAge: 10 });
        }
      }
      if (this.pheromoneTrails.length > 220) {
        this.pheromoneTrails.splice(0, this.pheromoneTrails.length - 220);
      }
    }
    let pw = 0;
    for (let i = 0; i < this.pheromoneTrails.length; i++) {
      const pt = this.pheromoneTrails[i];
      pt.age += dt;
      if (pt.age < pt.maxAge) this.pheromoneTrails[pw++] = pt;
    }
    this.pheromoneTrails.length = pw;

    // Autonomous player worker priority assignment (every 1.6s)
    this.workerAutoTimer -= dt;
    if (this.workerAutoTimer <= 0) {
      this.workerAutoTimer = 1.6;
      this.runAutonomousWorkerPriorities();
    }

    // Wildlife Insect prey natural recovery across biomes
    this.wildlifeRespawnTimer -= dt;
    if (this.wildlifeRespawnTimer <= 0) {
      this.wildlifeRespawnTimer = 55;
      const insectCount = this.resourceSystem.nodes.filter((n) => n.foodSubtype === 'insect').length;
      if (insectCount < 10) {
        const rx = 600 + Math.random() * (MAP_WIDTH - 1200);
        const ry = 600 + Math.random() * (MAP_HEIGHT - 1200);
        const biome = this.biomeSystem.getBiomeAt(rx, ry);
        this.resourceSystem.nodes.push(
          new ResourceNode(
            this.idCounter++,
            'food',
            rx,
            ry,
            FOOD_SUBTYPES.insect.defaultAmount,
            false,
            'insect',
            biome,
          ),
        );
      }
    }

    if (hadDeadBuilding) {
      for (const fid of FACTION_IDS) {
        const capMult = this.queenSystem.getEvolutionModifiers(fid).storageCapMult;
        const extra = fid === this.playerFactionId ? this.undergroundSystem.getStorageBonus() : undefined;
        this.resourceSystem.recomputeCaps(fid, this.buildings, capMult, extra);
      }
      this.pathGridDirty = true;
      this.buildingSystem.recomputeWallMasks(this.buildings);
    }

    // 9. Throttled 3-State Fog of War update (incorporates Nightfall & Keen Antennae!)
    this.fogUpdateTimer -= dt;
    if (this.fogUpdateTimer <= 0) {
      this.fogUpdateTimer = FOG_UPDATE_INTERVAL;
      const pTech = techCache.get(this.playerFactionId)!;
      this.fogSystem.update(
        this.playerFactionId,
        this.units,
        this.buildings,
        this.territorySystem.flags,
        pTech.visionMultiplier,
        this.weatherSystem.getVisionMultiplier(false),
      );
      for (const b of this.buildings) {
        if (b.factionId !== this.playerFactionId && this.fogSystem.isVisible(b.x, b.y)) {
          b.seenByPlayer = true;
          b.lastKnownHpPct = clamp(b.hp / b.maxHp, 0, 1);
        }
      }
    }

    this.selectionSystem.syncFlags(this.units, this.buildings, this.resourceSystem.nodes);

    // 10. Multiple Victory Conditions Evaluation + Campaign Ending resolution
    this.evaluateVictoryConditions(dt);
    this.profiler.recordUpdate(performance.now() - updateT0);
  }

  private finalizeMatch(
    status: 'victory' | 'defeat',
    path: VictoryPath,
    winnerId: FactionId | null,
  ): void {
    this.matchStatus = status;
    this.victoryPath = path;
    this.victoryWinnerId = winnerId;
    if (status === 'victory' && this.campaignSystem.gameMode === 'campaign' && !this.campaignSystem.completed) {
      this.campaignSystem.completed = true;
      this.campaignSystem.endingId = this.campaignSystem.resolveEnding();
    }
    this.events.onSound(status === 'victory' ? 'victory' : 'defeat');
  }

  private evaluateVictoryConditions(_dt: number): void {
    const playerHQ = this.buildingSystem.findHQ(this.playerFactionId, this.buildings);
    if (!playerHQ) {
      this.finalizeMatch('defeat', 'military', null);
      return;
    }

    // Strict Queen-Only Victory: Destroy ALL enemy Queen's Chambers.
    // Outposts, Queen Lv.5, and Economy provide strategic advantages only.
    const enemyHQsAlive = this.aiFactionIds.filter((fid) =>
      Boolean(this.buildingSystem.findHQ(fid, this.buildings)),
    ).length;
    if (enemyHQsAlive === 0) {
      this.finalizeMatch('victory', 'military', this.playerFactionId);
      return;
    }

    this.territorialHolder = null;
    this.territorialHoldTimer = 0;
    this.economicHolder = null;
    this.economicHoldTimer = 0;
  }

  private updateProjectiles(dt: number): void {
    for (const p of this.projectiles) {
      if (!p.alive) continue;

      let targetUnit: Unit | undefined;
      let targetBldg: Building | undefined;
      let targetBoss = undefined;
      if (p.targetUnitId !== null) {
        targetUnit = this.units.find((u) => u.alive && u.id === p.targetUnitId);
        if (targetUnit) {
          p.lastTargetX = targetUnit.x;
          p.lastTargetY = targetUnit.y;
        }
      } else if (p.targetBuildingId !== null) {
        targetBldg = this.buildings.find((b) => b.alive && b.id === p.targetBuildingId);
        if (targetBldg) {
          p.lastTargetX = targetBldg.x;
          p.lastTargetY = targetBldg.y;
        }
      } else if (p.targetBossId !== null) {
        targetBoss = this.ecosystemSystem.bosses.find((b) => b.alive && b.id === p.targetBossId);
        if (targetBoss) {
          p.lastTargetX = targetBoss.x;
          p.lastTargetY = targetBoss.y;
        }
      }

      const dx = p.lastTargetX - p.x;
      const dy = p.lastTargetY - p.y;
      const d = Math.hypot(dx, dy);
      const stepDist = p.speed * dt;

      if (d <= Math.max(12, stepDist)) {
        p.alive = false;
        const vis = this.fogSystem.isVisible(p.lastTargetX, p.lastTargetY);
        if (targetUnit && targetUnit.alive) {
          this.combatSystem.applyDirectDamageToUnit(
            p.factionId,
            p.damage,
            targetUnit,
            vis,
            p.color,
            p.armorShred,
            false,
            0,
            0,
            p.damageType,
          );
        } else if (targetBldg && targetBldg.alive) {
          const bldgDmg =
            targetBldg.def.isHQ && targetBldg.factionId === this.playerFactionId && this.undergroundSystem.isEntranceSealed()
              ? p.damage * 0.5
              : p.damage;
          this.combatSystem.performUnitAttackBuilding(
            p.factionId,
            bldgDmg,
            targetBldg,
            vis,
            p.color,
            p.damageType,
          );
        } else if (targetBoss && targetBoss.alive) {
          if (p.armorShred > 0) targetBoss.applyAcidShred(p.armorShred, 5.0);
          const dmg = targetBoss.applyDamage(p.damage, p.factionId);
          if (vis || p.factionId === this.playerFactionId) {
            this.events.onHitEffect({ x: targetBoss.x, y: targetBoss.y, color: p.color, radius: 12 });
            this.events.onFloatingText({
              x: targetBoss.x + (Math.random() - 0.5) * 14,
              y: targetBoss.y - targetBoss.radius - 8,
              text: p.armorShred > 0 ? `-${dmg} (Shred)` : `-${dmg}`,
              color: '#bef264',
              size: 13,
              vy: -34,
              duration: 0.72,
            });
          }
        } else if (vis) {
          this.events.onHitEffect({ x: p.lastTargetX, y: p.lastTargetY, color: p.color, radius: 9 });
        }
      } else {
        p.x += (dx / d) * stepDist;
        p.y += (dy / d) * stepDist;
      }
    }
  }

  private updateBiomeEffectsForBuildings(): void {
    for (const b of this.buildings) {
      b.biome = this.biomeSystem.getModifiers(b.factionId, b.x, b.y);
    }
  }

  private updateUnitBehavior(u: Unit, dt: number, ambushBonus: number, burnDurationMult: number): void {
    u.vx = 0;
    u.vy = 0;

    if (
      u.def.autoAggro &&
      (u.state === 'idle' ||
        u.state === 'searching' ||
        u.state === 'patrolling' ||
        u.state === 'defending' ||
        (u.state === 'moving' && u.attackMove))
    ) {
      // Smart targeting for Exploding Bomber Ants: prioritize Walls/Turrets/Buildings & clusters of 2+ enemies
      if (u.def.isBomber) {
        const smart = this.combatSystem.findBomberTarget(u, this.spatialHash, this.buildings, u.def.aggroRange);
        if (smart?.buildingId !== undefined) {
          u.targetEnemyBuildingId = smart.buildingId;
          u.targetUnitId = null;
          u.targetBossId = null;
          u.clearPath();
          u.state = 'chasing';
        } else if (smart?.unitId !== undefined) {
          u.targetUnitId = smart.unitId;
          u.targetEnemyBuildingId = null;
          u.targetBossId = null;
          u.clearPath();
          u.state = 'chasing';
        }
      } else {
        const scanRange = u.holdPosition ? u.effectiveAttackRange + 16 : u.def.aggroRange;
        const targetUnit = this.combatSystem.findNearestEnemyUnit(
          u.x,
          u.y,
          u.factionId,
          this.spatialHash,
          scanRange,
        );
        if (targetUnit && (!u.holdPosition || dist(u.x, u.y, targetUnit.x, targetUnit.y) <= u.effectiveAttackRange + targetUnit.radius)) {
          u.targetUnitId = targetUnit.id;
          u.targetEnemyBuildingId = null;
          u.targetBossId = null;
          u.clearPath();
          u.state = 'chasing';
        } else if (!u.holdPosition) {
          const targetBoss = this.combatSystem.findNearestWorldBoss(
            u.x,
            u.y,
            this.ecosystemSystem.bosses,
            u.def.aggroRange * 0.95,
          );
          if (targetBoss) {
            u.targetBossId = targetBoss.id;
            u.targetUnitId = null;
            u.targetEnemyBuildingId = null;
            u.clearPath();
            u.state = 'chasing';
          } else if (u.attackMove) {
            const targetBldg = this.combatSystem.findNearestEnemyBuilding(u, this.buildings, u.def.aggroRange * 0.9);
            if (targetBldg) {
              u.targetEnemyBuildingId = targetBldg.id;
              u.targetUnitId = null;
              u.targetBossId = null;
              u.clearPath();
              u.state = 'chasing';
            }
          }
        }
      }
    }

    switch (u.state) {
      case 'idle':
      case 'searching':
      case 'following':
        return;

      case 'patrolling': {
        if (!u.patrolTarget || !u.patrolOrigin) {
          u.state = 'idle';
          return;
        }
        const d = dist(u.x, u.y, u.patrolTarget.x, u.patrolTarget.y);
        if (d <= 18) {
          const prev = u.patrolOrigin;
          u.patrolOrigin = u.patrolTarget;
          u.patrolTarget = prev;
          u.clearPath();
          return;
        }
        this.followPathToward(u, u.patrolTarget.x, u.patrolTarget.y, dt);
        return;
      }

      case 'defending': {
        if (!u.defendPos) {
          u.state = 'idle';
          return;
        }
        const d = dist(u.x, u.y, u.defendPos.x, u.defendPos.y);
        if (d > 22) {
          this.followPathToward(u, u.defendPos.x, u.defendPos.y, dt);
        } else {
          u.clearPath();
        }
        return;
      }

      case 'retreating': {
        const healBldg = this.buildings.find(
          (b) => b.alive && b.isConstructed && b.factionId === u.factionId && b.buildingType === 'healing_chamber',
        );
        const hq = this.buildingSystem.findHQ(u.factionId, this.buildings);
        const goal = u.moveTarget ?? (healBldg ? { x: healBldg.x, y: healBldg.y } : hq ? { x: hq.x, y: hq.y } : null);
        if (!goal) {
          u.isRetreating = false;
          u.state = 'idle';
          return;
        }
        const d = dist(u.x, u.y, goal.x, goal.y);
        if (u.hp >= u.maxHp * 0.65 || (d <= 44 && !this.combatSystem.findNearestEnemyUnit(u.x, u.y, u.factionId, this.spatialHash, 140))) {
          u.isRetreating = false;
          u.moveTarget = null;
          u.clearPath();
          u.state = u.defendPos ? 'defending' : 'idle';
          return;
        }
        if (d > 28) {
          this.followPathToward(u, goal.x, goal.y, dt);
        }
        return;
      }

      case 'moving': {
        if (!u.moveTarget) {
          u.state = 'idle';
          return;
        }
        const d = dist(u.x, u.y, u.moveTarget.x, u.moveTarget.y);
        if (d <= 12) {
          if (u.attackMove) {
            const nearBldg = this.combatSystem.findNearestEnemyBuilding(u, this.buildings, 500);
            if (nearBldg) {
              u.orderAttackBuilding(nearBldg.id);
              return;
            }
          }
          u.moveTarget = null;
          u.attackMove = false;
          u.clearPath();
          if (u.queenRecallActive) {
            const ownHQ = this.buildingSystem.findHQ(u.factionId, this.buildings);
            const nearThreat = ownHQ
              ? this.combatSystem.findNearestEnemyUnit(ownHQ.x, ownHQ.y, u.factionId, this.spatialHash, 340)
              : null;
            if (!nearThreat) u.queenRecallActive = false;
          }
          u.state = 'idle';
          return;
        }
        this.followPathToward(u, u.moveTarget.x, u.moveTarget.y, dt);
        return;
      }

      case 'gathering': {
        if (!u.def.canGather) {
          u.state = 'idle';
          return;
        }
        if (u.carryingAmount >= u.def.carryCapacity && u.carryingType) {
          u.clearPath();
          u.state = 'returning';
          return;
        }
        let node = u.targetResourceId !== null ? this.resourceSystem.getNodeById(u.targetResourceId) : undefined;
        if (!node) {
          const fallback = this.resourceSystem.findNearestNode(u.x, u.y, u.carryingType ?? undefined);
          if (fallback && dist(u.x, u.y, fallback.x, fallback.y) < 420) {
            u.targetResourceId = fallback.id;
            u.clearPath();
            node = fallback;
          } else {
            if (u.carryingAmount > 0 && u.carryingType) u.state = 'returning';
            else {
              u.state = 'idle';
              u.targetResourceId = null;
            }
            return;
          }
        }

        const d = dist(u.x, u.y, node.x, node.y);
        if (d > u.radius + node.radius + 7) {
          this.followPathToward(u, node.x, node.y, dt);
        } else {
          u.clearPath();
          u.angle = Math.atan2(node.y - u.y, node.x - u.x);
          u.gatherAccum += u.def.gatherRate * u.techGatherMult * node.harvestRateMult * dt;
          if (u.gatherAccum >= 1) {
            const take = Math.floor(u.gatherAccum);
            u.gatherAccum -= take;
            const taken = node.harvest(Math.min(take, u.def.carryCapacity - u.carryingAmount));
            if (taken > 0) {
              u.carryingType = node.resourceType;
              u.carryingAmount += taken;
            }
            if (u.carryingAmount >= u.def.carryCapacity || node.depleted) {
              u.clearPath();
              u.state = 'returning';
            }
          }
        }
        return;
      }

      case 'returning': {
        if (!u.carryingType || u.carryingAmount <= 0) {
          u.state = u.targetResourceId !== null ? 'gathering' : 'idle';
          return;
        }
        const eligibleBuildings =
          u.factionId === this.playerFactionId && this.undergroundSystem.isEntranceSealed()
            ? this.buildings.filter((b) => !(b.def.isHQ && b.factionId === this.playerFactionId))
            : this.buildings;
        const bldgDrop = this.buildingSystem.findNearestDropoff(u.factionId, u.x, u.y, eligibleBuildings);
        const flagDrop = this.territorySystem.findNearestOwnedDropoff(u.factionId, u.x, u.y);
        let dropoff: { x: number; y: number; radius: number } | null = bldgDrop;
        if (flagDrop) {
          const dFlag = dist(u.x, u.y, flagDrop.x, flagDrop.y) - flagDrop.radius;
          const dBldg = bldgDrop ? dist(u.x, u.y, bldgDrop.x, bldgDrop.y) - bldgDrop.radius : Infinity;
          if (dFlag < dBldg) dropoff = flagDrop;
        }
        if (!dropoff) {
          u.state = 'idle';
          return;
        }
        const d = dist(u.x, u.y, dropoff.x, dropoff.y);
        if (d > u.radius + dropoff.radius + 14) {
          this.followPathToward(u, dropoff.x, dropoff.y, dt);
        } else {
          u.clearPath();
          const srcNode = u.targetResourceId !== null ? this.resourceSystem.nodes.find((n) => n.id === u.targetResourceId) : undefined;
          const foodCat = srcNode?.nutrition ?? 'energy';
          this.resourceSystem.deposit(
            u.factionId,
            u.carryingType,
            u.carryingAmount,
            dropoff.x + (Math.random() - 0.5) * 20,
            dropoff.y - dropoff.radius * 0.4,
            u.factionId === this.playerFactionId,
            foodCat,
          );
          u.carryingAmount = 0;
          u.gatherAccum = 0;
          if (u.targetResourceId !== null && this.resourceSystem.getNodeById(u.targetResourceId)) {
            u.state = 'gathering';
          } else {
            const nextNode = this.resourceSystem.findNearestNode(dropoff.x, dropoff.y, u.carryingType);
            if (nextNode && dist(dropoff.x, dropoff.y, nextNode.x, nextNode.y) < 540) {
              u.targetResourceId = nextNode.id;
              u.state = 'gathering';
            } else {
              u.carryingType = null;
              u.state = 'idle';
            }
          }
        }
        return;
      }

      case 'building': {
        const b = this.buildings.find((it) => it.alive && it.id === u.targetBuildingId);
        if (!b || b.isConstructed || b.factionId !== u.factionId) {
          u.targetBuildingId = null;
          u.clearPath();
          u.state = 'idle';
          return;
        }
        const d = dist(u.x, u.y, b.x, b.y);
        if (d > u.radius + b.radius + 15) {
          this.followPathToward(u, b.x, b.y, dt);
        } else {
          u.clearPath();
          u.angle = Math.atan2(b.y - u.y, b.x - u.x);
          const rankIdx = Math.max(0, Array.from(b.assignedWorkerIds).indexOf(u.id));
          const done = b.advanceConstruction(dt, u.def.buildRate, rankIdx);
          if (done) {
            b.biome = this.biomeSystem.getModifiers(b.factionId, b.x, b.y);
            this.buildingSystem.onBuildingCompleted(b, this.buildings, b.factionId === this.playerFactionId);
            u.targetBuildingId = null;
            u.state = 'idle';
          }
        }
        return;
      }

      case 'chasing':
      case 'attacking': {
        // Defence leash: return to assigned defensive post instead of chasing infinitely
        if (u.defendPos && dist(u.x, u.y, u.defendPos.x, u.defendPos.y) > COMBAT_BALANCE.defendLeashRadius) {
          u.targetUnitId = null;
          u.targetBossId = null;
          u.targetEnemyBuildingId = null;
          u.clearPath();
          u.state = 'defending';
          return;
        }
        if (u.targetUnitId !== null) {
          const target = this.units.find((it) => it.alive && it.id === u.targetUnitId);
          if (!target) {
            u.targetUnitId = null;
            u.clearPath();
            u.state = u.defendPos ? 'defending' : u.patrolTarget ? 'patrolling' : u.moveTarget ? 'moving' : 'idle';
            return;
          }
          const d = dist(u.x, u.y, target.x, target.y);
          const range = u.effectiveAttackRange + target.radius;
          if (d > range) {
            if (u.holdPosition) {
              u.targetUnitId = null;
              u.clearPath();
              u.state = 'idle';
              return;
            }
            u.state = 'chasing';
            this.followPathToward(u, target.x, target.y, dt);
          } else {
            u.clearPath();
            u.state = 'attacking';
            u.angle = Math.atan2(target.y - u.y, target.x - u.x);
            if (u.attackCooldownTimer <= 0) {
              if (u.def.isBomber && !u.hasDetonated) {
                this.detonateBomber(u);
              } else if (u.def.isRanged) {
                const kind: 'acid' | 'arrow' = u.unitType === 'archer' ? 'arrow' : 'acid';
                this.fireProjectile(
                  u.factionId,
                  u.x,
                  u.y,
                  target.x,
                  target.y,
                  target.id,
                  null,
                  u.effectiveAttack,
                  u.def.projectileSpeed ?? 360,
                  u.effectiveArmorShred,
                  false,
                  null,
                  u.def.damageType ?? 'acid',
                  kind,
                );
                u.attackCooldownTimer = u.effectiveAttackCooldown;
              } else {
                this.combatSystem.performUnitAttackUnit(
                  u,
                  target,
                  this.fogSystem.isVisible(target.x, target.y),
                  ambushBonus,
                  burnDurationMult,
                );
              }
            }
          }
          return;
        }

        if (u.targetBossId !== null) {
          const boss = this.ecosystemSystem.bosses.find((b) => b.alive && b.id === u.targetBossId);
          if (!boss) {
            u.targetBossId = null;
            u.clearPath();
            u.state = u.moveTarget ? 'moving' : 'idle';
            return;
          }
          const d = dist(u.x, u.y, boss.x, boss.y);
          const range = u.effectiveAttackRange + boss.radius + 4;
          if (d > range) {
            u.state = 'chasing';
            this.followPathToward(u, boss.x, boss.y, dt);
          } else {
            u.clearPath();
            u.state = 'attacking';
            u.angle = Math.atan2(boss.y - u.y, boss.x - u.x);
            if (u.attackCooldownTimer <= 0) {
              if (u.def.isBomber && !u.hasDetonated) {
                this.detonateBomber(u);
              } else if (u.def.isRanged) {
                const kind: 'acid' | 'arrow' = u.unitType === 'archer' ? 'arrow' : 'acid';
                this.fireProjectile(
                  u.factionId,
                  u.x,
                  u.y,
                  boss.x,
                  boss.y,
                  null,
                  null,
                  u.effectiveAttack,
                  u.def.projectileSpeed ?? 360,
                  u.effectiveArmorShred,
                  false,
                  boss.id,
                  u.def.damageType ?? 'acid',
                  kind,
                );
                u.attackCooldownTimer = u.effectiveAttackCooldown;
              } else {
                this.combatSystem.performUnitAttackBoss(u, boss, this.fogSystem.isVisible(boss.x, boss.y));
              }
            }
          }
          return;
        }

        if (u.targetEnemyBuildingId !== null) {
          const targetBldg = this.buildings.find((it) => it.alive && it.id === u.targetEnemyBuildingId);
          if (!targetBldg) {
            u.targetEnemyBuildingId = null;
            u.clearPath();
            u.state = u.moveTarget ? 'moving' : 'idle';
            return;
          }
          const nearbyEnemy = this.combatSystem.findNearestEnemyUnit(
            u.x,
            u.y,
            u.factionId,
            this.spatialHash,
            95,
          );
          if (nearbyEnemy && u.def.autoAggro && dist(u.x, u.y, targetBldg.x, targetBldg.y) > targetBldg.radius + 70) {
            u.targetUnitId = nearbyEnemy.id;
            u.targetEnemyBuildingId = null;
            u.clearPath();
            u.state = 'chasing';
            return;
          }
          const d = dist(u.x, u.y, targetBldg.x, targetBldg.y);
          const range = u.effectiveAttackRange + targetBldg.radius + 4;
          if (d > range) {
            u.state = 'chasing';
            this.followPathToward(u, targetBldg.x, targetBldg.y, dt);
          } else {
            u.clearPath();
            u.state = 'attacking';
            u.angle = Math.atan2(targetBldg.y - u.y, targetBldg.x - u.x);
            if (u.attackCooldownTimer <= 0) {
              if (u.def.isBomber && !u.hasDetonated) {
                this.detonateBomber(u);
              } else if (u.def.isRanged) {
                const kind: 'acid' | 'arrow' = u.unitType === 'archer' ? 'arrow' : 'acid';
                this.fireProjectile(
                  u.factionId,
                  u.x,
                  u.y,
                  targetBldg.x,
                  targetBldg.y,
                  null,
                  targetBldg.id,
                  u.effectiveAttack,
                  u.def.projectileSpeed ?? 360,
                  0,
                  false,
                  null,
                  u.def.damageType ?? 'acid',
                  kind,
                );
                u.attackCooldownTimer = u.effectiveAttackCooldown;
              } else {
                const sealedMult =
                  targetBldg.def.isHQ &&
                  targetBldg.factionId === this.playerFactionId &&
                  this.undergroundSystem.isEntranceSealed()
                    ? 0.5
                    : 1.0;
                this.combatSystem.performUnitAttackBuilding(
                  u.factionId,
                  u.effectiveAttack * sealedMult,
                  targetBldg,
                  this.fogSystem.isVisible(targetBldg.x, targetBldg.y),
                  '#fbbf24',
                  u.def.damageType ?? 'melee',
                );
                // Surface Entrance Breach alert & Underground Tunnel Barricade contact spikes!
                if (targetBldg.def.isHQ && targetBldg.factionId === this.playerFactionId) {
                  this.undergroundSystem.notifySurfaceHQBreached();
                  const spikeDmg = this.undergroundSystem.getBarricadeSpikeDamage();
                  if (spikeDmg > 0 && u.barricadeHitCooldown <= 0 && u.alive) {
                    u.barricadeHitCooldown = 0.8;
                    u.applyWebSlow(this.undergroundSystem.getBarricadeSlowDuration());
                    this.combatSystem.applyDirectDamageToUnit(
                      this.playerFactionId,
                      spikeDmg,
                      u,
                      true,
                      '#fb923c',
                    );
                  }
                }
                u.attackCooldownTimer = u.effectiveAttackCooldown;
              }
            }
          }
          return;
        }

        u.state = 'idle';
      }
    }
  }

  private followPathToward(u: Unit, goalX: number, goalY: number, dt: number): void {
    const goalMoved = dist(goalX, goalY, u.pathGoalX, u.pathGoalY) > 42;
    const gridStale = u.pathGridVersion !== this.pathfinding.gridVersion;
    const needNewPath =
      u.path.length === 0 ||
      u.pathIndex >= u.path.length ||
      ((goalMoved || gridStale) && u.pathRecalcCooldown <= 0);

    if (needNewPath) {
      u.path = this.pathfinding.findPath(u.x, u.y, goalX, goalY);
      u.pathIndex = 0;
      u.pathGoalX = goalX;
      u.pathGoalY = goalY;
      u.pathGridVersion = this.pathfinding.gridVersion;
      u.pathRecalcCooldown = 0.45;
    }

    const wp = u.path[u.pathIndex] ?? { x: goalX, y: goalY };
    const d = dist(u.x, u.y, wp.x, wp.y);
    if (d <= 14 && u.pathIndex < u.path.length - 1) {
      u.pathIndex += 1;
      const nextWp = u.path[u.pathIndex];
      this.steerStep(u, nextWp.x, nextWp.y, dt);
    } else {
      this.steerStep(u, wp.x, wp.y, dt);
    }
  }

  private steerStep(u: Unit, tx: number, ty: number, dt: number): void {
    const dx = tx - u.x;
    const dy = ty - u.y;
    const d = Math.hypot(dx, dy);
    if (d < 0.001) return;
    const speed = u.effectiveSpeed;
    u.vx = (dx / d) * speed;
    u.vy = (dy / d) * speed;
    u.x += u.vx * dt;
    u.y += u.vy * dt;
    u.angle = Math.atan2(dy, dx);
    u.animTimer += dt * (speed / 16);
  }

  /**
   * SpatialHash-accelerated local unit separation (O(N) average instead of O(N^2))
   * + physical building boundary push-out.
   */
  private resolveCollisions(): void {
    for (let i = 0; i < this.units.length; i++) {
      const a = this.units[i];
      if (!a.alive) continue;

      const neighbors = this.spatialHash.queryRadius(a.x, a.y, a.radius + 20, this.queryBuf);
      for (let j = 0; j < neighbors.length; j++) {
        const b = neighbors[j];
        if (!b.alive || b.id <= a.id) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const minDist = a.radius + b.radius + 2;
        const dSq = dx * dx + dy * dy;
        if (dSq > 0.0001 && dSq < minDist * minDist) {
          const d = Math.sqrt(dSq);
          const overlap = (minDist - d) * 0.5;
          const nx = dx / d;
          const ny = dy / d;
          a.x -= nx * overlap;
          a.y -= ny * overlap;
          b.x += nx * overlap;
          b.y += ny * overlap;
        }
      }

      for (const b of this.buildings) {
        if (!b.alive || !b.def.blocksMovement) continue;
        const dx = a.x - b.x;
        const dy = a.y - b.y;
        const minDist = a.radius + b.radius;
        const dSq = dx * dx + dy * dy;
        if (dSq < minDist * minDist) {
          const d = Math.sqrt(dSq) || 0.001;
          const push = minDist - d;
          a.x += (dx / d) * push;
          a.y += (dy / d) * push;
        }
      }

      const clamped = this.mapManager.clampToMap(a.x, a.y, a.radius + 10);
      a.x = clamped.x;
      a.y = clamped.y;
    }
  }

  // ---- Commands ----

  trainUnitFromSelection(unitType: UnitType): boolean {
    if (this.selectionSystem.selectedBuildingId === null) return false;
    const b = this.buildings.find((it) => it.alive && it.id === this.selectionSystem.selectedBuildingId);
    if (!b || b.factionId !== this.playerFactionId) return false;

    const uDef = FACTIONS[this.playerFactionId].units[unitType];
    const qLevel = this.queenSystem.getState(this.playerFactionId).level;

    if ((unitType === 'spitter' || unitType === 'medic' || unitType === 'bomber') && qLevel < 2) {
      this.events.onSound('error');
      this.events.onFloatingText({
        x: b.x,
        y: b.y - b.radius - 12,
        text: 'Requires Queen Level 2 (L)',
        color: '#a3e635',
        size: 12,
        vy: -22,
        duration: 1.1,
      });
      return false;
    }

    if (uDef.minQueenLevel && unitType === 'royal_guard' && qLevel < uDef.minQueenLevel) {
      this.events.onSound('error');
      this.events.onFloatingText({
        x: b.x,
        y: b.y - b.radius - 12,
        text: `Requires Queen Level ${uDef.minQueenLevel} (L)`,
        color: '#fde047',
        size: 12,
        vy: -22,
        duration: 1.1,
      });
      return false;
    }

    return this.buildingSystem.queueUnit(b, unitType, this.units, this.buildings, true);
  }

  getCommanderUnit(): Unit | null {
    if (this.commanderId === null) return null;
    return this.units.find((u) => u.alive && u.id === this.commanderId) ?? null;
  }

  getTotalFoodUpkeepPerMin(factionId: FactionId): number {
    let total = this.queenSystem.getUpkeepPerMin(factionId);
    for (const u of this.units) {
      if (!u.alive || u.factionId !== factionId) continue;
      total += u.def.foodUpkeepPerMin ?? 0;
    }
    const nestMult = factionId === this.playerFactionId ? this.undergroundSystem.getUpkeepMult() : 1.0;
    const diffMult = factionId === this.playerFactionId ? 1.0 : DIFFICULTY_CONFIGS[this.difficulty].aiUpkeepMult;
    return total * nestMult * diffMult;
  }

  castCommanderStrike(): boolean {
    const cmd = this.getCommanderUnit();
    if (!cmd || this.commanderStrikeCooldown > 0 || this.matchStatus !== 'playing') return false;

    this.commanderStrikeCooldown = COMMANDER_CONFIG.strikeCooldown;
    this.pendingAbilityVisuals.push({ kind: 'cleave', x: cmd.x, y: cmd.y, angle: cmd.angle });
    this.events.onSound('cleave');

    const burstDmg = cmd.effectiveAttack * COMMANDER_CONFIG.strikeDamageMult;
    const range = COMMANDER_CONFIG.strikeConeRange;
    const near = this.spatialHash.queryRadius(cmd.x, cmd.y, range + 16, this.queryBuf);
    let hits = 0;

    for (let i = 0; i < near.length; i++) {
      const target = near[i];
      if (!target.alive || target.factionId === this.playerFactionId) continue;
      const dx = target.x - cmd.x;
      const dy = target.y - cmd.y;
      const d = Math.hypot(dx, dy);
      if (d > range + target.radius) continue;
      // Front ~130 degree cone check
      const angDiff = Math.abs(Math.atan2(Math.sin(Math.atan2(dy, dx) - cmd.angle), Math.cos(Math.atan2(dy, dx) - cmd.angle)));
      if (angDiff <= 1.15 || d < 34) {
        this.combatSystem.applyDirectDamageToUnit(cmd.factionId, burstDmg, target, true, '#facc15', 0, true);
        if (target.alive && d > 0.1) {
          target.x += (dx / d) * COMMANDER_CONFIG.strikeKnockback;
          target.y += (dy / d) * COMMANDER_CONFIG.strikeKnockback;
        }
        hits += 1;
      }
    }

    // Also allow Heavy Mandible Strike to smash World Bosses!
    for (const boss of this.ecosystemSystem.bosses) {
      if (!boss.alive) continue;
      if (dist(cmd.x, cmd.y, boss.x, boss.y) <= range + boss.radius + 10) {
        const dmg = boss.applyDamage(burstDmg, cmd.factionId);
        this.events.onFloatingText({ x: boss.x, y: boss.y - boss.radius - 10, text: `-${dmg}!`, color: '#fde047', size: 15, vy: -36, duration: 0.8 });
        hits += 1;
      }
    }

    if (hits > 0) {
      this.events.onFloatingText({
        x: cmd.x,
        y: cmd.y - cmd.radius - 16,
        text: `CLEAVE x${hits}!`,
        color: '#fde047',
        size: 14,
        vy: -38,
        duration: 0.9,
      });
    }
    return true;
  }

  castCommanderWarCry(): boolean {
    const cmd = this.getCommanderUnit();
    if (!cmd || this.commanderWarCryCooldown > 0 || this.matchStatus !== 'playing') return false;

    this.commanderWarCryCooldown = COMMANDER_CONFIG.warCryCooldown;
    this.pendingAbilityVisuals.push({ kind: 'warcry', x: cmd.x, y: cmd.y, angle: 0 });
    this.events.onSound('warcry');

    const near = this.spatialHash.queryRadius(cmd.x, cmd.y, COMMANDER_CONFIG.warCryRadius, this.queryBuf);
    let buffed = 0;
    for (let i = 0; i < near.length; i++) {
      const ally = near[i];
      if (!ally.alive || ally.factionId !== this.playerFactionId) continue;
      if (dist(cmd.x, cmd.y, ally.x, ally.y) <= COMMANDER_CONFIG.warCryRadius) {
        ally.rallyTimer = COMMANDER_CONFIG.warCryDuration;
        buffed += 1;
      }
    }
    this.events.onFloatingText({
      x: cmd.x,
      y: cmd.y - cmd.radius - 18,
      text: `WAR CRY! (${buffed})`,
      color: '#fde047',
      size: 14,
      vy: -34,
      duration: 1.0,
    });
    return true;
  }

  setSquadOrder(mode: SquadOrderMode): void {
    this.squadOrder = mode;
    const cmd = this.getCommanderUnit();
    if (!cmd) return;

    const allies = this.units.filter(
      (u) =>
        u.alive &&
        u.factionId === this.playerFactionId &&
        u.unitType !== 'worker' &&
        u.unitType !== 'commander' &&
        (u.selected || dist(u.x, u.y, cmd.x, cmd.y) <= COMMANDER_CONFIG.squadRadius),
    );

    if (mode === 'follow') {
      this.syncSquadFollow(cmd);
      this.events.onFloatingText({ x: cmd.x, y: cmd.y - 26, text: 'SQUAD: FOLLOW', color: '#93c5fd', size: 12, vy: -26, duration: 0.85 });
    } else if (mode === 'hold') {
      for (const a of allies) {
        a.orderHold();
        a.markManualOrder();
      }
      this.events.onFloatingText({ x: cmd.x, y: cmd.y - 26, text: 'SQUAD: HOLD', color: '#fde68a', size: 12, vy: -26, duration: 0.85 });
    } else if (mode === 'charge') {
      const nearEnemy = this.combatSystem.findNearestEnemyUnit(cmd.x, cmd.y, this.playerFactionId, this.spatialHash, 900);
      const nearBoss = this.combatSystem.findNearestWorldBoss(cmd.x, cmd.y, this.ecosystemSystem.bosses, 900);
      const target = nearEnemy
        ? { x: nearEnemy.x, y: nearEnemy.y }
        : nearBoss
          ? { x: nearBoss.x, y: nearBoss.y }
          : this.buildings.find((b) => b.alive && b.factionId !== this.playerFactionId && b.def.isHQ) ?? { x: MAP_CENTER.x, y: MAP_CENTER.y };
      const offsets = computeFormationOffsets(allies.length, 30);
      allies.forEach((a, idx) => {
        a.orderMove(target.x + offsets[idx].x, target.y + offsets[idx].y, true);
        a.markManualOrder();
      });
      this.events.onFloatingText({ x: cmd.x, y: cmd.y - 26, text: 'SQUAD: CHARGE!', color: '#fca5a5', size: 12, vy: -26, duration: 0.85 });
    }
    this.events.onSound('command');
  }

  private syncSquadFollow(cmd: Unit): void {
    const followers = this.units.filter(
      (u) =>
        u.alive &&
        u.factionId === this.playerFactionId &&
        u.unitType !== 'worker' &&
        u.unitType !== 'commander' &&
        !u.queenRecallActive &&
        !u.holdPosition &&
        u.state !== 'attacking' &&
        (u.selected || dist(u.x, u.y, cmd.x, cmd.y) <= COMMANDER_CONFIG.squadRadius + 140),
    );
    const offsets = computeFormationOffsets(followers.length, 32);
    followers.forEach((u, idx) => {
      const tx = cmd.x + offsets[idx].x;
      const ty = cmd.y + offsets[idx].y;
      if (dist(u.x, u.y, tx, ty) > 42) {
        u.orderMove(tx, ty, true);
      }
    });
  }

  private performMedicHeal(medic: Unit): void {
    const range = medic.def.healRange ?? 160;
    const near = this.spatialHash.queryRadius(medic.x, medic.y, range, this.queryBuf);
    let target: Unit | null = null;
    let lowestPct = 1.0;

    for (let i = 0; i < near.length; i++) {
      const ally = near[i];
      if (!ally.alive || ally.factionId !== medic.factionId || ally.id === medic.id) continue;
      if (dist(medic.x, medic.y, ally.x, ally.y) > range) continue;
      const pct = ally.hp / Math.max(1, ally.maxHp);
      const needsCleanse = ally.burnTimer > 0 || ally.webSlowTimer > 0;
      if (pct < lowestPct || (needsCleanse && pct <= lowestPct)) {
        lowestPct = pct;
        target = ally;
      }
    }

    if (!target) return;
    medic.healCooldownTimer = medic.def.healCooldown ?? 1.4;
    const heal = Math.round((medic.def.healAmount ?? 14) * medic.evolutionHealMult);
    const healed = Math.min(target.maxHp - target.hp, heal);
    target.hp = Math.min(target.maxHp, target.hp + heal);
    const cleansed = target.burnTimer > 0 || target.webSlowTimer > 0;
    target.burnTimer = 0;
    target.burnDps = 0;
    target.webSlowTimer = 0;

    if (this.fogSystem.isVisible(target.x, target.y) || medic.factionId === this.playerFactionId) {
      this.pendingAbilityVisuals.push({ kind: 'heal', x: target.x, y: target.y, angle: 0 });
      this.events.onFloatingText({
        x: target.x,
        y: target.y - target.radius - 10,
        text: cleansed ? `+${Math.max(0, Math.round(healed))} ✦` : `+${Math.round(healed)}`,
        color: '#86efac',
        size: 12,
        vy: -28,
        duration: 0.72,
      });
    }
  }

  private detonateBomber(bomber: Unit): void {
    bomber.hasDetonated = true;
    bomber.alive = false;
    const radius = bomber.def.blastRadius ?? 95;
    const baseDmg = (bomber.def.blastDamage ?? 65) * bomber.evolutionBomberDamageMult;
    const structDmg = baseDmg * (bomber.def.blastStructureMult ?? 2.2);
    const vis = this.fogSystem.isVisible(bomber.x, bomber.y) || bomber.factionId === this.playerFactionId;

    this.acidPuddles.push(new AcidPuddle(this.idCounter++, bomber.factionId, bomber.x, bomber.y));
    this.pendingAbilityVisuals.push({ kind: 'blast', x: bomber.x, y: bomber.y, angle: 0 });
    if (vis) {
      this.events.onHitEffect({ x: bomber.x, y: bomber.y, color: '#a3e635', radius: 34 });
      this.events.onSound('cleave');
    }

    const nearUnits = this.spatialHash.queryRadius(bomber.x, bomber.y, radius + 16, this.queryBuf);
    for (let i = 0; i < nearUnits.length; i++) {
      const target = nearUnits[i];
      if (!target.alive || target.factionId === bomber.factionId) continue;
      if (dist(bomber.x, bomber.y, target.x, target.y) <= radius + target.radius) {
        this.combatSystem.applyDirectDamageToUnit(bomber.factionId, baseDmg, target, vis, '#a3e635', 2);
      }
    }

    for (const b of this.buildings) {
      if (!b.alive || b.factionId === bomber.factionId) continue;
      if (dist(bomber.x, bomber.y, b.x, b.y) <= radius + b.radius) {
        this.combatSystem.performUnitAttackBuilding(bomber.factionId, structDmg, b, vis, '#a3e635');
      }
    }

    for (const boss of this.ecosystemSystem.bosses) {
      if (!boss.alive) continue;
      if (dist(bomber.x, bomber.y, boss.x, boss.y) <= radius + boss.radius) {
        boss.applyAcidShred(2, 5.0);
        const dmg = boss.applyDamage(baseDmg, bomber.factionId);
        if (vis) {
          this.events.onFloatingText({
            x: boss.x,
            y: boss.y - boss.radius - 10,
            text: `-${dmg}!`,
            color: '#bef264',
            size: 14,
            vy: -36,
            duration: 0.78,
          });
        }
      }
    }
  }

  upgradePlayerQueen(): boolean {
    return this.queenSystem.upgradeQueen(this.playerFactionId, true);
  }

  choosePlayerQueenEvolution(path: QueenEvolutionPath): boolean {
    const ok = this.queenSystem.chooseEvolution(this.playerFactionId, path, true);
    if (!ok) return false;
    const evo = this.queenSystem.getEvolutionModifiers(this.playerFactionId);
    // Apply Defensive Queen +30% Building/Wall Max HP retroactively
    if (evo.buildingHpMult !== 1) {
      for (const b of this.buildings) {
        if (b.alive && b.factionId === this.playerFactionId) {
          b.applyEvolutionHpBonus(evo.buildingHpMult);
        }
      }
    }
    // Apply Economic Queen +25% Storage Pit capacity retroactively
    if (evo.storageCapMult !== 1) {
      this.resourceSystem.recomputeCaps(
        this.playerFactionId,
        this.buildings,
        evo.storageCapMult,
        this.undergroundSystem.getStorageBonus(),
      );
    }
    return true;
  }

  upgradePlayerChamber(id: ChamberId): boolean {
    const ok = this.undergroundSystem.upgradeChamber(id, this.playerFactionId);
    if (!ok) return false;
    const hq = this.buildingSystem.findHQ(this.playerFactionId, this.buildings);
    if (hq && id === 'royal_chamber') {
      const evoHp = this.queenSystem.getEvolutionModifiers(this.playerFactionId).buildingHpMult;
      hq.applyEvolutionHpBonus(evoHp * this.undergroundSystem.getHQBonusHpMult());
      hq.extraArmor = this.undergroundSystem.getHQArmorBonus();
    }
    if (id === 'granary_cistern') {
      const evoCap = this.queenSystem.getEvolutionModifiers(this.playerFactionId).storageCapMult;
      this.resourceSystem.recomputeCaps(
        this.playerFactionId,
        this.buildings,
        evoCap,
        this.undergroundSystem.getStorageBonus(),
      );
    }
    return true;
  }

  researchPlayerTech(techId: TechId): boolean {
    return this.techSystem.research(this.playerFactionId, techId, this.units, true);
  }

  cancelQueueItem(index: number): boolean {
    if (this.selectionSystem.selectedBuildingId === null) return false;
    const b = this.buildings.find((it) => it.alive && it.id === this.selectionSystem.selectedBuildingId);
    if (!b || b.factionId !== this.playerFactionId) return false;
    return this.buildingSystem.cancelQueueItem(b, index);
  }

  placePlayerBuilding(buildingType: BuildingType, worldX: number, worldY: number): Building | null {
    const b = this.buildingSystem.placeBuilding(
      this.playerFactionId,
      buildingType,
      worldX,
      worldY,
      this.buildings,
      this.resourceSystem.nodes,
      true,
      this.buildRotation,
    );
    if (!b) return null;

    this.pathGridDirty = true;
    this.defenseAnalyzer.markDirty(this.playerFactionId);
    this.buildingSystem.recomputeWallMasks(this.buildings);

    const selectedWorkers = this.selectionSystem
      .getSelectedPlayerUnits(this.units)
      .filter((u) => u.def.canBuild);

    if (selectedWorkers.length > 0) {
      for (const w of selectedWorkers) w.orderBuild(b.id);
    } else {
      const playerWorkers = this.units.filter((u) => u.alive && u.factionId === this.playerFactionId && u.def.canBuild);
      const idleWorkers = playerWorkers.filter((u) => u.state === 'idle');
      const pool = idleWorkers.length > 0 ? idleWorkers : playerWorkers;
      const chosen = pool.sort((a, c) => dist(a.x, a.y, worldX, worldY) - dist(c.x, c.y, worldX, worldY))[0];
      if (chosen) chosen.orderBuild(b.id);
    }

    this.buildMenuOpen = false;
    this.buildMode = null;
    this.buildTrapMode = null;
    this.outpostBuildMode = null;
    this.wallPlanMode = 'single';
    this.clearWallPlan();
    this.pendingWallPops = [];
    this.strategicOverlay = 'none';
    return b;
  }

  placePlayerTrap(trapType: TrapType, worldX: number, worldY: number): boolean {
    const trap = this.defenceSystem.placeTrap(this.playerFactionId, trapType, worldX, worldY, true);
    if (!trap) return false;
    if (!this.resourceSystem.canAfford(this.playerFactionId, TRAP_DEFINITIONS[trapType].cost)) {
      this.buildTrapMode = null;
    }
    return true;
  }

  setWallPlanMode(mode: WallPlanMode): void {
    this.wallPlanMode = mode;
    this.clearWallPlan();
    this.events.onSound('select');
  }

  clearWallPlan(): void {
    this.wallPlanCells = [];
    this.wallPlanConnectingIds = [];
    this.wallPlanSummary = null;
    this.wallPathWaypoints = [];
  }

  private evaluatePlannedCells(
    rawCells: Array<{ gx: number; gy: number; x: number; y: number }>,
    mode: WallPlanMode,
  ): void {
    if (!this.buildMode || !isWallBuildingType(this.buildMode)) {
      this.clearWallPlan();
      return;
    }
    const wallType = this.buildMode;
    const stock = this.resourceSystem.getStockpile(this.playerFactionId);
    const result = planBulkWalls(
      this.playerFactionId,
      wallType,
      rawCells,
      this.buildings,
      this.resourceSystem.nodes,
      stock,
      (x, y) =>
        this.buildingSystem.canPlaceBuilding(
          this.playerFactionId,
          wallType,
          x,
          y,
          this.buildings,
          this.resourceSystem.nodes,
          true,
        ),
    );
    result.summary.mode = mode;
    this.wallPlanCells = result.cells;
    this.wallPlanConnectingIds = result.connectingWallIds;
    this.wallPlanSummary = result.summary;
  }

  updateWallRectPlan(x1: number, y1: number, x2: number, y2: number): void {
    if (!this.buildMode || !isWallBuildingType(this.buildMode)) return;
    const spacing = getWallGridSpacing(this.playerFactionId, this.buildMode);
    const cells = generateRectPerimeterCells(x1, y1, x2, y2, spacing);
    this.evaluatePlannedCells(cells, 'rect');
  }

  addWallPathWaypoint(x: number, y: number): void {
    if (!this.buildMode || !isWallBuildingType(this.buildMode)) return;
    this.wallPathWaypoints.push({ x, y });
    const spacing = getWallGridSpacing(this.playerFactionId, this.buildMode);
    const cells = generatePathCells(this.wallPathWaypoints, spacing);
    this.evaluatePlannedCells(cells, 'path');
    this.events.onSound('select');
  }

  previewWallPathCursor(x: number, y: number): void {
    if (!this.buildMode || !isWallBuildingType(this.buildMode) || this.wallPathWaypoints.length === 0) return;
    const spacing = getWallGridSpacing(this.playerFactionId, this.buildMode);
    const cells = generatePathCells([...this.wallPathWaypoints, { x, y }], spacing);
    this.evaluatePlannedCells(cells, 'path');
  }

  confirmWallPlan(): number {
    if (!this.buildMode || !isWallBuildingType(this.buildMode) || this.wallPlanCells.length === 0) return 0;
    const wallType = this.buildMode;
    let built = 0;
    const created: Building[] = [];

    for (let i = 0; i < this.wallPlanCells.length; i++) {
      const cell = this.wallPlanCells[i];
      if (cell.status !== 'affordable') continue;
      const placed = this.buildingSystem.placeBuilding(
        this.playerFactionId,
        wallType,
        cell.x,
        cell.y,
        this.buildings,
        this.resourceSystem.nodes,
        false,
        this.buildRotation,
      );
      if (placed) {
        created.push(placed);
        this.pendingWallPops.push({
          buildingId: placed.id,
          x: placed.x,
          y: placed.y,
          delay: Math.min(1.6, built * 0.055),
        });
        built += 1;
      }
    }

    if (built > 0) {
      this.pathGridDirty = true;
      this.defenseAnalyzer.markDirty(this.playerFactionId);
      this.buildingSystem.recomputeWallMasks(this.buildings);
      this.events.onSound('build_start');

      // Dispatch nearby idle/available workers to start constructing the wall perimeter
      const playerWorkers = this.units.filter(
        (u) => u.alive && u.factionId === this.playerFactionId && u.def.canBuild,
      );
      const idleWorkers = playerWorkers.filter((u) => u.state === 'idle');
      const pool = idleWorkers.length > 0 ? idleWorkers : playerWorkers;
      for (let i = 0; i < Math.min(pool.length, created.length); i++) {
        pool[i].orderBuild(created[i].id);
      }

      this.events.onFloatingText({
        x: created[0].x,
        y: created[0].y - 30,
        text: `Built ${built} ${FACTIONS[this.playerFactionId].buildings[wallType].name}${built > 1 ? 's' : ''}`,
        color: '#86efac',
        size: 13,
        vy: -28,
        duration: 1.15,
      });
    } else {
      this.events.onSound('error');
    }

    this.clearWallPlan();
    return built;
  }

  rotateBuildPreview(): void {
    this.buildRotation = (this.buildRotation + 90) % 360;
    this.events.onSound('select');
  }

  upgradeSelectedBuilding(): boolean {
    if (this.selectionSystem.selectedBuildingId === null) return false;
    const b = this.buildings.find((it) => it.alive && it.id === this.selectionSystem.selectedBuildingId);
    if (!b || b.factionId !== this.playerFactionId) return false;
    return this.buildingSystem.upgradeBuilding(b, this.buildings, true);
  }

  repairSelectedBuilding(): boolean {
    if (this.selectionSystem.selectedBuildingId === null) return false;
    const b = this.buildings.find((it) => it.alive && it.id === this.selectionSystem.selectedBuildingId);
    if (!b || b.factionId !== this.playerFactionId) return false;
    return this.buildingSystem.repairBuilding(b, true);
  }

  demolishSelectedBuilding(): boolean {
    if (this.selectionSystem.selectedBuildingId === null) return false;
    const b = this.buildings.find((it) => it.alive && it.id === this.selectionSystem.selectedBuildingId);
    if (!b || b.factionId !== this.playerFactionId) return false;
    const ok = this.buildingSystem.demolishBuilding(b, true);
    if (ok) {
      this.pathGridDirty = true;
      this.defenseAnalyzer.markDirty(this.playerFactionId);
      this.buildingSystem.recomputeWallMasks(this.buildings);
      this.selectionSystem.selectedBuildingId = null;
      this.selectionSystem.syncFlags(this.units, this.buildings, this.resourceSystem.nodes);
    }
    return ok;
  }

  assignGuardsToSelectedPost(): boolean {
    if (this.selectionSystem.selectedBuildingId === null) return false;
    const post = this.buildings.find((it) => it.alive && it.id === this.selectionSystem.selectedBuildingId);
    if (!post || post.factionId !== this.playerFactionId || post.buildingType !== 'guard_post') return false;
    const guards = this.units
      .filter((u) => u.alive && u.factionId === this.playerFactionId && u.unitType !== 'worker' && u.unitType !== 'commander')
      .sort((a, b) => dist(a.x, a.y, post.x, post.y) - dist(b.x, b.y, post.x, post.y))
      .slice(0, 3);
    post.assignedGuardIds.clear();
    guards.forEach((g, idx) => {
      const ang = (idx / Math.max(1, guards.length)) * Math.PI * 2;
      g.orderDefendArea(post.x + Math.cos(ang) * 42, post.y + Math.sin(ang) * 42, post.id);
      post.assignedGuardIds.add(g.id);
    });
    this.events.onSound('command');
    this.events.onFloatingText({
      x: post.x,
      y: post.y - post.radius - 12,
      text: `${guards.length} Guards Assigned`,
      color: '#93c5fd',
      size: 12,
      vy: -24,
      duration: 0.9,
    });
    return guards.length > 0;
  }

  setFormation(formation: FormationType): void {
    this.activeFormation = formation;
    this.selectionSystem.activeFormation = formation;
    const selected = this.selectionSystem.getSelectedPlayerUnits(this.units);
    if (selected.length >= 2) {
      this.formationSystem.createOrUpdateGroup(this.playerFactionId, selected, formation, selected[0].angle);
    }
    this.events.onSound('select');
  }

  selectOutpost(id: number | null): void {
    this.selectedOutpostId = id;
    if (id !== null) this.selectedConvoyId = null;
  }

  selectConvoy(id: number | null): void {
    this.selectedConvoyId = id;
    if (id !== null) this.selectedOutpostId = null;
  }

  assignWorkerToOutpost(outpostId: number, delta: number): void {
    const op = this.territorySystem.flags.find((f) => f.id === outpostId && f.ownerId === this.playerFactionId);
    if (!op) return;
    if (delta > 0) {
      const candidate = this.units
        .filter((u) => u.alive && u.factionId === this.playerFactionId && u.def.canGather && u.assignedOutpostId === null && u.convoyId === null)
        .sort((a, b) => dist(a.x, a.y, op.x, op.y) - dist(b.x, b.y, op.x, op.y))[0];
      if (candidate) {
        this.outpostAutonomySystem.assignWorkerToOutpost(candidate, op);
        candidate.orderMove(op.x + (Math.random() - 0.5) * 40, op.y + (Math.random() - 0.5) * 40, false);
        this.events.onSound('command');
      }
    } else if (delta < 0) {
      const wid = Array.from(op.assignedWorkerIds)[0];
      if (wid !== undefined) {
        const w = this.units.find((u) => u.alive && u.id === wid);
        if (w) this.outpostAutonomySystem.releaseWorker(w, this.territorySystem.flags);
        else op.assignedWorkerIds.delete(wid);
        this.events.onSound('select');
      }
    }
  }

  requestOutpostReinforcement(outpostId: number): void {
    const op = this.territorySystem.flags.find((f) => f.id === outpostId && f.ownerId === this.playerFactionId);
    if (!op) return;
    this.reinforcementSystem.dispatchToOutpost(this.playerFactionId, op, this.units, this.buildings, this.elapsedSeconds, 4, true);
  }

  requestConvoyToOutpost(outpostId: number, resourceType: ResourceType, amount: number): void {
    const op = this.territorySystem.flags.find((f) => f.id === outpostId && f.ownerId === this.playerFactionId);
    const hq = this.buildingSystem.findHQ(this.playerFactionId, this.buildings);
    if (!op || !hq) return;
    const bundle = { food: 0, material: 0, water: 0 };
    bundle[resourceType] = amount;
    this.convoySystem.createConvoy(
      this.playerFactionId,
      { id: 'hq', name: `${FACTIONS[this.playerFactionId].shortName} HQ`, x: hq.x, y: hq.y },
      { id: op.id, name: op.name, x: op.x, y: op.y, flag: op },
      bundle,
      this.units,
      this.pathfinding,
      this.elapsedSeconds,
      true,
    );
  }

  pushNotification(severity: NotificationSeverity, text: string, x?: number, y?: number): void {
    const prev = this.notifCooldowns.get(text) ?? -999;
    if (this.elapsedSeconds - prev < 5) return;
    this.notifCooldowns.set(text, this.elapsedSeconds);
    this.notifications.unshift({
      id: this.idCounter++,
      severity,
      text,
      timestamp: this.elapsedSeconds,
      x,
      y,
    });
    if (this.notifications.length > 36) this.notifications.length = 36;
  }

  clearNotifications(): void {
    this.notifications = [];
  }

  updateSettings(partial: Partial<UserSettings>): void {
    this.settings = { ...this.settings, ...partial };
    saveUserSettings(this.settings);
  }

  refreshSaveSlots(): void {
    this.saveSlots = listSaveSlots();
  }

  deleteSaveSlot(slotId: string): void {
    deleteSaveFromStorage(slotId);
    this.saveSlots = listSaveSlots();
    this.saveStatusText = `Deleted ${slotId}`;
    this.saveStatusTimer = 2.5;
  }

  startNewMatch(mode: GameMode, difficulty: DifficultyId, seed?: number): void {
    this.difficulty = difficulty;
    this.campaignSystem.gameMode = mode;
    this.onTitleScreen = false;
    this.restart(seed);
    this.pushNotification('story', `${mode === 'campaign' ? 'Campaign Started: The First Nest' : 'Sandbox Match Started'}`);
  }

  returnToMainMenu(): void {
    this.onTitleScreen = true;
    this.paused = true;
    this.saveSlots = listSaveSlots();
  }

  makeCampaignChoice(choiceId: string, optionId: string): void {
    const hq = this.buildingSystem.findHQ(this.playerFactionId, this.buildings);
    this.campaignSystem.applyChoice(
      choiceId,
      optionId,
      this.playerFactionId,
      this.resourceSystem,
      this.diplomacySystem,
      hq?.x ?? 1640,
      hq?.y ?? 14744,
      this.elapsedSeconds,
    );
  }

  serializeGame(): SerializedSaveData {
    const stockpiles = {} as Record<FactionId, { food: number; material: number; water: number }>;
    for (const fid of FACTION_IDS) stockpiles[fid] = { ...this.resourceSystem.getStockpile(fid) };
    return {
      schemaVersion: SAVE_SCHEMA_VERSION,
      savedAt: new Date().toISOString(),
      seed: this.seed,
      gameMode: this.campaignSystem.gameMode,
      elapsedSeconds: this.elapsedSeconds,
      difficulty: this.difficulty,
      workerPriority: this.workerPriority,
      activeFormation: this.activeFormation,
      idCounter: this.idCounter,
      stockpiles,
      units: this.units
        .filter((u) => u.alive)
        .map((u) => ({
          id: u.id,
          factionId: u.factionId,
          unitType: u.unitType,
          x: u.x,
          y: u.y,
          hp: u.hp,
          maxHp: u.maxHp,
          angle: u.angle,
          state: u.state,
          morale: u.morale,
          scoutRole: u.scoutRole,
          assignedOutpostId: u.assignedOutpostId,
          convoyId: u.convoyId,
          formationId: u.formationId,
          carryingType: u.carryingType,
          carryingAmount: u.carryingAmount,
          targetResourceId: u.targetResourceId,
        })),
      buildings: this.buildings
        .filter((b) => b.alive)
        .map((b) => ({
          id: b.id,
          factionId: b.factionId,
          buildingType: b.buildingType,
          x: b.x,
          y: b.y,
          hp: b.hp,
          maxHp: b.maxHp,
          level: b.level,
          rotation: b.rotation,
          isConstructed: b.isConstructed,
          buildProgress: b.buildProgress,
          mountedEquipment: b.mountedEquipment,
          equipmentLevel: b.equipmentLevel,
        })),
      outposts: this.territorySystem.flags.map((f) => ({
        id: f.id,
        name: f.name,
        outpostType: f.outpostType,
        bonusLabel: f.bonusLabel,
        x: f.x,
        y: f.y,
        ownerId: f.ownerId,
        state: f.state,
        operationalState: f.operationalState,
        captureProgress: f.captureProgress,
        stability: f.stability,
        supplyConnected: f.supplyConnected,
        stance: f.stance,
        patrolRadius: f.patrolRadius,
        localStock: {
          food: f.localStock.food,
          material: f.localStock.material,
          water: f.localStock.water,
          subtypes: { ...f.localStock.subtypes },
        },
        assignedWorkerIds: Array.from(f.assignedWorkerIds),
        passiveTrickle: { ...f.passiveTrickle },
      })),
      convoys: this.convoySystem.convoys.filter((c) => !c.settled).map((c) => ({ ...c, manifest: { ...c.manifest }, carrierIds: [...c.carrierIds], escortIds: [...c.escortIds], route: [...c.route] })),
      formations: this.formationSystem.groups.map((g) => ({ ...g, memberIds: [...g.memberIds] })),
      sieges: this.siegeSystem.sieges.map((s) => ({ ...s })),
      diplomacy: this.diplomacySystem.serialize(),
      remains: this.remainsSystem.remains.filter((r) => r.alive).map((r) => ({ ...r })),
      queenStates: this.queenSystem.serialize(),
      researchedTechs: this.techSystem.serialize(),
      underground: this.undergroundSystem.serialize(),
      weather: { current: this.weatherSystem.current },
      resourceStates: this.resourceSystem.nodes.map((n) => ({
        id: n.id,
        amount: n.amount,
        state: n.state,
        regenDelayTimer: n.regenDelayTimer,
      })),
      campaign: this.campaignSystem.serialize(),
    };
  }

  saveGame(slotId = 'slot_1'): boolean {
    const ok = writeSaveToStorage(this.serializeGame(), slotId);
    this.saveSlots = listSaveSlots();
    this.saveStatusText = ok ? `Saved (${slotId})` : 'Save Failed';
    this.saveStatusTimer = 3.5;
    if (slotId !== 'autosave') this.events.onSound(ok ? 'build_complete' : 'error');
    return ok;
  }

  loadGame(dataOverride?: SerializedSaveData, slotId = 'slot_1'): boolean {
    const data = dataOverride ?? readSaveFromStorage(slotId);
    if (!data) {
      this.saveStatusText = 'No Save Found';
      this.saveStatusTimer = 3.0;
      this.events.onSound('error');
      return false;
    }
    this.onTitleScreen = false;
    this.paused = false;
    this.seed = data.seed;
    this.idCounter = Math.max(this.idCounter, data.idCounter);
    this.elapsedSeconds = data.elapsedSeconds;
    this.difficulty = data.difficulty;
    this.workerPriority = data.workerPriority;
    this.activeFormation = data.activeFormation;
    this.mapManager.regenerate(this.seed);
    this.resourceSystem.spawnMapResources(this.seed, (x, y) => this.biomeSystem.getBiomeAt(x, y));

    if (data.resourceStates) {
      const nodeMap = new Map(this.resourceSystem.nodes.map((n) => [n.id, n]));
      for (const rs of data.resourceStates) {
        const node = nodeMap.get(rs.id);
        if (node) {
          node.amount = rs.amount;
          node.state = rs.state;
          node.regenDelayTimer = rs.regenDelayTimer;
        }
      }
    }

    if (data.queenStates) this.queenSystem.deserialize(data.queenStates);
    if (data.researchedTechs) this.techSystem.deserialize(data.researchedTechs);
    if (data.underground) this.undergroundSystem.deserialize(data.underground);
    if (data.weather) this.weatherSystem.setWeather(data.weather.current);
    if (data.campaign) this.campaignSystem.deserialize(data.campaign);
    else this.campaignSystem.gameMode = data.gameMode ?? 'sandbox';

    for (const fid of FACTION_IDS) {
      const targetStock = data.stockpiles[fid];
      if (!targetStock) continue;
      const s = this.resourceSystem.getStockpile(fid);
      s.food = targetStock.food;
      s.material = targetStock.material;
      s.water = targetStock.water;
    }

    this.buildings = data.buildings.map((sb) => {
      const b = new Building(sb.id, sb.factionId, sb.buildingType, sb.x, sb.y, sb.isConstructed, sb.rotation);
      b.maxHp = sb.maxHp;
      b.hp = Math.min(sb.maxHp, sb.hp);
      b.level = sb.level;
      b.buildProgress = sb.buildProgress;
      b.mountedEquipment = sb.mountedEquipment;
      b.equipmentLevel = sb.equipmentLevel;
      return b;
    });
    this.buildingSystem.recomputeWallMasks(this.buildings);
    this.pathfinding.rebuildGrid(this.buildings);

    this.units = data.units.map((su) => {
      const u = new Unit(su.id, su.factionId, su.unitType, su.x, su.y);
      u.maxHp = su.maxHp;
      u.hp = Math.min(su.maxHp, su.hp);
      u.angle = su.angle;
      u.state = su.state;
      u.morale = su.morale;
      u.scoutRole = su.scoutRole;
      u.assignedOutpostId = su.assignedOutpostId;
      u.convoyId = su.convoyId;
      u.formationId = su.formationId;
      u.carryingType = su.carryingType;
      u.carryingAmount = su.carryingAmount;
      u.targetResourceId = su.targetResourceId;
      u.biome = this.biomeSystem.getModifiers(u.factionId, u.x, u.y);
      return u;
    });
    const cmd = this.units.find((u) => u.factionId === this.playerFactionId && u.unitType === 'commander');
    this.commanderId = cmd?.id ?? null;

    this.territorySystem.flags = data.outposts.map((so) => {
      const f = new TerritoryFlag(so.id, so.name, so.bonusLabel, so.x, so.y, { ...so.passiveTrickle }, so.outpostType, so.ownerId);
      f.state = so.state;
      f.operationalState = so.operationalState;
      f.captureProgress = so.captureProgress;
      f.stability = so.stability;
      f.supplyConnected = so.supplyConnected;
      f.stance = so.stance;
      f.patrolRadius = so.patrolRadius;
      f.localStock = {
        food: so.localStock.food,
        material: so.localStock.material,
        water: so.localStock.water,
        subtypes: { ...so.localStock.subtypes },
      };
      f.assignedWorkerIds = new Set(so.assignedWorkerIds);
      return f;
    });

    this.convoySystem.convoys = data.convoys.map((c) => ({ ...c, manifest: { ...c.manifest } }));
    this.formationSystem.groups = data.formations.map((g) => ({ ...g }));
    this.siegeSystem.sieges = data.sieges.map((s) => ({ ...s }));
    this.diplomacySystem.deserialize(data.diplomacy);
    this.remainsSystem.remains = data.remains.map((r) => ({ ...r, alive: true }));

    this.saveStatusText = 'Game Loaded';
    this.saveStatusTimer = 3.5;
    this.events.onSound('levelup');
    return true;
  }

  runStressTestSpawn(targetCount: number): void {
    const hq = this.buildingSystem.findHQ(this.playerFactionId, this.buildings);
    if (!hq) return;
    const toSpawn = Math.max(0, targetCount - this.units.length);
    for (let i = 0; i < toSpawn; i++) {
      const fid = FACTION_IDS[i % FACTION_IDS.length];
      const fhq = this.buildingSystem.findHQ(fid, this.buildings) ?? hq;
      const a = (i / Math.max(1, toSpawn)) * Math.PI * 2;
      const r = 180 + (i % 6) * 48;
      this.spawnUnit(fid, i % 3 === 0 ? 'worker' : 'soldier', fhq.x + Math.cos(a) * r, fhq.y + Math.sin(a) * r);
    }
    this.events.onRaidAlert(`Stress test: ${this.units.length} total active units`);
  }

  setWorkerPriority(priority: WorkerPriority): void {
    this.workerPriority = priority;
    this.workerAutoTimer = 0.05; // Immediately apply on next simulation tick
    this.events.onSound('select');
  }

  setStrategicOverlay(mode: StrategicOverlayMode): void {
    this.strategicOverlay = mode;
    this.events.onSound('select');
  }

  placePlayerOutpost(outpostType: OutpostType, worldX: number, worldY: number): boolean {
    const flag = this.territorySystem.placeOutpost(this.playerFactionId, outpostType, worldX, worldY, this.mapManager, true);
    if (!flag) return false;
    this.outpostBuildMode = null;
    this.buildMenuOpen = false;
    return true;
  }

  mountEquipmentOnSelectedWall(equipType: WallEquipmentType): boolean {
    if (this.selectionSystem.selectedBuildingId === null) return false;
    const b = this.buildings.find((it) => it.alive && it.id === this.selectionSystem.selectedBuildingId);
    if (!b || b.factionId !== this.playerFactionId) return false;
    return this.buildingSystem.mountWallEquipment(b, equipType, true);
  }

  setSelectedScoutRole(role: ScoutRole): void {
    const selected = this.selectionSystem.getSelectedPlayerUnits(this.units);
    for (const u of selected) {
      if (u.unitType === 'scout') u.scoutRole = role;
    }
    this.events.onSound('select');
  }

  updateOutpostSettings(id: number, stance: 'defensive' | 'aggressive', patrolRadius: number): void {
    this.territorySystem.updateOutpostSettings(id, stance, patrolRadius);
    this.events.onSound('select');
  }

  private runAutonomousWorkerPriorities(): void {
    const idleWorkers = this.units.filter(
      (u) => u.alive && u.factionId === this.playerFactionId && u.def.canGather && u.state === 'idle',
    );
    if (idleWorkers.length === 0) return;

    const hq = this.buildingSystem.findHQ(this.playerFactionId, this.buildings);
    const unfinished = this.buildings.find(
      (b) => b.alive && b.factionId === this.playerFactionId && !b.isConstructed,
    );
    const stock = this.resourceSystem.getStockpile(this.playerFactionId);
    const caps = this.resourceSystem.getCaps(this.playerFactionId);

    for (const w of idleWorkers) {
      if (this.workerPriority === 'defend' && hq) {
        if (dist(w.x, w.y, hq.x, hq.y) > 180) w.orderDefendArea(hq.x + (Math.random() - 0.5) * 90, hq.y + (Math.random() - 0.5) * 90);
        continue;
      }
      if (this.workerPriority === 'explore') {
        const ang = Math.random() * Math.PI * 2;
        const tx = clamp(w.x + Math.cos(ang) * 480, 200, MAP_WIDTH - 200);
        const ty = clamp(w.y + Math.sin(ang) * 480, 200, MAP_HEIGHT - 200);
        w.orderMove(tx, ty, false);
        continue;
      }
      if ((this.workerPriority === 'construct' || this.workerPriority === 'balanced') && unfinished) {
        if (unfinished.assignedWorkerIds.size < 3) {
          w.orderBuild(unfinished.id);
          continue;
        }
      }

      let preferredType: 'food' | 'material' | 'water' | undefined;
      if (this.workerPriority === 'food' || this.workerPriority === 'material' || this.workerPriority === 'water') {
        preferredType = this.workerPriority;
      } else {
        // Balanced: choose resource with lowest stockpile fill ratio
        const ratios: Array<['food' | 'material' | 'water', number]> = [
          ['food', stock.food / Math.max(1, caps.food)],
          ['material', stock.material / Math.max(1, caps.material)],
          ['water', stock.water / Math.max(1, caps.water)],
        ];
        ratios.sort((a, b) => a[1] - b[1]);
        preferredType = ratios[0][0];
      }

      const node = this.resourceSystem.findNearestNode(w.x, w.y, preferredType) ?? this.resourceSystem.findNearestNode(w.x, w.y);
      if (node) w.orderGather(node.id);
    }
  }

  setDifficulty(diff: DifficultyId): void {
    this.difficulty = diff;
    for (const ai of this.aiControllers) ai.setDifficulty(diff);
    this.events.onSound('select');
    this.events.onRaidAlert(`Difficulty: ${DIFFICULTY_CONFIGS[diff].label}`);
  }

  toggleEntranceSealed(): void {
    this.undergroundSystem.toggleEntranceSealed();
  }

  toggleTunnelBlocked(tunnelKey: string): void {
    this.undergroundSystem.toggleTunnelBlocked(tunnelKey);
  }

  assignInternalGuard(delta: number): void {
    this.undergroundSystem.adjustInternalGuards(delta);
  }

  isWebTrapVisibleToPlayer(trap: WebTrap): boolean {
    if (trap.factionId === this.playerFactionId) return true;
    if (this.fogSystem.isVisible(trap.x, trap.y)) return true;
    // Keen Antennae reveals hidden enemy webs farther from player units!
    if (this.techSystem.hasTech(this.playerFactionId, 'keen_antennae')) {
      const near = this.spatialHash.queryRadius(trap.x, trap.y, 340, this.queryBuf);
      return near.some((u) => u.alive && u.factionId === this.playerFactionId);
    }
    return false;
  }

  buildHUDSnapshot(
    camera: CameraViewportSnapshot,
    showHelp: boolean,
    showTechPanel: boolean,
    showTacticalMap: boolean,
    muted: boolean,
    fps: number,
  ): GameHUDState {
    const pTech = this.techSystem.getModifiers(this.playerFactionId);
    const pop = this.buildingSystem.getPopulationInfo(this.playerFactionId, this.units, this.buildings);
    const idleWorkerCount = this.units.filter(
      (u) => u.alive && u.factionId === this.playerFactionId && u.unitType === 'worker' && u.state === 'idle',
    ).length;

    const colonies: ColonyStatusSnapshot[] = FACTION_IDS.map((fid) => {
      const hq = this.buildingSystem.findHQ(fid, this.buildings);
      const unitCount = this.units.filter((u) => u.alive && u.factionId === fid).length;
      const isPlayer = fid === this.playerFactionId;
      return {
        factionId: fid,
        shortName: FACTIONS[fid].shortName,
        color: FACTIONS[fid].palette.accent,
        hqAlive: Boolean(hq),
        hqHpPct: hq
          ? isPlayer || this.fogSystem.isVisible(hq.x, hq.y)
            ? clamp(hq.hp / hq.maxHp, 0, 1)
            : hq.seenByPlayer
              ? hq.lastKnownHpPct
              : 1
          : 0,
        unitCount,
        isPlayer,
        seenByPlayer: isPlayer || Boolean(hq?.seenByPlayer),
        techCount: this.techSystem.getResearchedCount(fid),
      };
    });

    const cmdUnit = this.getCommanderUnit();
    const commanderSnapshot: CommanderSnapshot = {
      alive: Boolean(cmdUnit),
      hp: cmdUnit ? Math.ceil(cmdUnit.hp) : 0,
      maxHp: cmdUnit ? cmdUnit.maxHp : FACTIONS[this.playerFactionId].units.commander.maxHp,
      respawnTimer: this.commanderRespawnTimer,
      strikeCooldown: this.commanderStrikeCooldown,
      strikeMaxCooldown: COMMANDER_CONFIG.strikeCooldown,
      warCryCooldown: this.commanderWarCryCooldown,
      warCryMaxCooldown: COMMANDER_CONFIG.warCryCooldown,
      followCam: this.followCam,
      squadOrder: this.squadOrder,
      selected: Boolean(cmdUnit?.selected),
      hasChitinSheen: this.chitinTrophyEarned[this.playerFactionId],
      biomeName: cmdUnit ? cmdUnit.biome.biomeName : 'Respawning',
      biomeShortLabel: cmdUnit ? cmdUnit.biome.shortLabel : 'Offline',
      biomeRelation: cmdUnit ? cmdUnit.biome.relation : 'neutral',
    };

    const nutritionSnapshot = this.resourceSystem.getNutritionSnapshot(this.playerFactionId);
    const queenSnapshot = this.queenSystem.getSnapshot(
      this.playerFactionId,
      nutritionSnapshot.lowProtein,
      this.undergroundSystem.getBonusEggCap(),
      this.undergroundSystem.getEggSpeedMult(),
    );
    const totalUpkeep = Math.round(this.getTotalFoodUpkeepPerMin(this.playerFactionId));
    const netFoodRate = this.resourceSystem.getNetFoodRatePerMin(this.playerFactionId, totalUpkeep);
    const foodZeroSec = this.resourceSystem.getFoodZeroSeconds(this.playerFactionId);

    return {
      ready: true,
      matchStatus: this.matchStatus,
      victoryPath: this.victoryPath,
      victoryWinnerId: this.victoryWinnerId,
      victoryProgress: {
        territorialHolder: this.territorialHolder,
        territorialSeconds: this.territorialHoldTimer,
        territorialRequired: VICTORY_CONFIG.territorialHoldSeconds,
        territorialOutpostsNeeded: VICTORY_CONFIG.territorialOutposts,
        economicHolder: this.economicHolder,
        economicSeconds: this.economicHoldTimer,
        economicRequired: VICTORY_CONFIG.economicHoldSeconds,
        economicTarget: {
          food: VICTORY_CONFIG.economicFood,
          material: VICTORY_CONFIG.economicMaterial,
          water: VICTORY_CONFIG.economicWater,
        },
      },
      paused: this.paused,
      muted,
      elapsedSeconds: this.elapsedSeconds,
      fps: Math.round(fps),
      playerFactionId: this.playerFactionId,
      resources: { ...this.resourceSystem.getStockpile(this.playerFactionId) },
      caps: { ...this.resourceSystem.getCaps(this.playerFactionId) },
      nutrition: nutritionSnapshot,
      netFoodRatePerMin: netFoodRate,
      foodUpkeepPerMin: totalUpkeep,
      foodZeroSeconds: foodZeroSec,
      isStarving: foodZeroSec >= STARVATION_CONFIG.graceSeconds || queenSnapshot.starving,
      commander: commanderSnapshot,
      queen: queenSnapshot,
      territories: this.territorySystem.getSnapshots(this.fogSystem, this.playerFactionId),
      playerTerritoryCount: this.territorySystem.getOwnedCount(this.playerFactionId),
      population: pop.used,
      maxPopulation: pop.max,
      idleWorkerCount,
      nurseryCount: this.buildingSystem.getNurseryCount(this.playerFactionId, this.buildings),
      trainSpeedMult: this.buildingSystem.getTrainSpeedMultiplier(
        this.playerFactionId,
        this.buildings,
        pTech.trainSpeedBonus,
      ),
      colonies,
      controlGroups: this.selectionSystem.getControlGroupCounts(),
      buildMenuOpen: this.buildMenuOpen,
      buildMode: this.buildMode,
      buildTrapMode: this.buildTrapMode,
      buildRotation: this.buildRotation,
      wallPlanMode: this.wallPlanMode,
      wallPlanSummary: this.wallPlanSummary ? { ...this.wallPlanSummary } : null,
      attackMoveMode: this.attackMoveMode,
      patrolMode: this.patrolMode,
      defendAreaMode: this.defendAreaMode,
      activeFormation: this.activeFormation,
      workerPriority: this.workerPriority,
      strategicOverlay: this.strategicOverlay,
      outpostBuildMode: this.outpostBuildMode,
      supplyLinks: this.logisticsSystem.playerLinks,
      intelReports: this.scoutIntelSystem.reports,
      raiderCamps: this.raiderSystem.getSnapshots(),
      raiderSquads: this.raiderSystem.getSquadSnapshots(),
      remainsCount: this.remainsSystem.remains.length,
      convoys: this.convoySystem.getSnapshots(),
      diplomacy: this.diplomacySystem.getSnapshots(this.playerFactionId),
      strategicAI: this.strategicAI.getSnapshots(
        this.aiFactionIds,
        this.territorySystem.flags,
        this.units,
        (fid) => this.convoySystem.convoys.filter((c) => !c.settled && c.factionId === fid).length,
        (fid) => this.siegeSystem.sieges.filter((s) => (s.status === 'active' || s.status === 'forming') && s.attackerFactionId === fid).length,
      ),
      sieges: this.siegeSystem.getSnapshots(),
      reinforcements: this.reinforcementSystem.getSnapshots(),
      profiler: this.profiler.getSnapshot({
        activeUnits: this.units.length,
        simActiveCount: this.scheduler.activeCount,
        simReducedCount: this.scheduler.reducedCount,
        simAbstractCount: this.scheduler.abstractCount,
        cachedChunks: this.mapManager.getCachedChunkCount(),
        convoyCount: this.convoySystem.convoys.filter((c) => !c.settled).length,
        remainsCount: this.remainsSystem.remains.length,
      }),
      selectedOutpostId: this.selectedOutpostId,
      selectedConvoyId: this.selectedConvoyId,
      activeFormationCohesion: this.formationSystem.getPlayerGroupStats(this.units).cohesion,
      activeFormationLeaderHpPct: this.formationSystem.getPlayerGroupStats(this.units).leaderHpPct,
      saveStatusText: this.saveStatusText,
      difficulty: this.difficulty,
      trapCount: this.defenceSystem.traps.filter((t) => t.alive && t.factionId === this.playerFactionId).length,
      hasTrapWorkshop: this.defenceSystem.hasTrapWorkshop(this.playerFactionId, this.buildings),
      raidAlertText: this.raidAlertText,
      raidAlertTimer: this.raidAlertTimer,
      underAttackAlert: this.underAttackAlert ? { ...this.underAttackAlert } : null,
      weather: this.weatherSystem.getSnapshot(this.playerFactionId),
      activeWorldEvent: this.worldEventSystem.activeEvent ? { ...this.worldEventSystem.activeEvent } : null,
      bossesAlive: this.ecosystemSystem.bosses.filter((b) => b.alive).length,
      researchedTechs: this.techSystem.getResearchedList(this.playerFactionId),
      spitterUnlocked: queenSnapshot.level >= 2,
      selection: this.buildSelectionSnapshot(),
      stats: {
        elapsedSeconds: this.elapsedSeconds,
        unitsTrained: this.buildingSystem.getPlayerUnitsTrained(),
        buildingsBuilt: this.buildingSystem.getPlayerBuildingsBuilt(),
        enemiesDefeated: this.combatSystem.getEnemiesDefeated(),
        unitsLost: this.combatSystem.getUnitsLost(),
        queensEliminated: this.combatSystem.getQueensEliminated(),
        techsResearched: this.techSystem.getResearchedCount(this.playerFactionId),
        resourcesGathered: { ...this.resourceSystem.getGatheredTotals(this.playerFactionId) },
      },
      camera,
      commanderPos: cmdUnit ? { x: cmdUnit.x, y: cmdUnit.y } : null,
      minimapEntities: this.buildMinimapEntities(),
      minimapPings: this.minimapPings.map((p) => ({ ...p })),
      minimapTerrainUrl: this.mapManager.getMinimapTerrainDataUrl(),
      minimapFogVersion: this.fogSystem.getVersion(),
      showHelp,
      showTechPanel,
      showTacticalMap,
      showEvolutionModal: false,
      showUnderground: false,
      underground: this.undergroundSystem.getSnapshot(this.playerFactionId, this.weatherSystem.current),
      campaign: this.campaignSystem.getSnapshot(),
      notifications: this.notifications,
      settings: { ...this.settings },
      saveSlots: this.saveSlots,
      onTitleScreen: this.onTitleScreen,
      showSettingsModal: false,
      showSaveLoadModal: false,
      showLoreModal: false,
      showNotifications: false,
    };
  }

  private buildSelectionSnapshot(): SelectionSnapshot {
    const unitIds = Array.from(this.selectionSystem.selectedUnitIds);
    const selectedUnits = unitIds
      .map((id) => this.units.find((u) => u.alive && u.id === id))
      .filter((u): u is Unit => Boolean(u));

    if (selectedUnits.length === 1) {
      const u = selectedUnits[0];
      return {
        mode: 'unit',
        count: 1,
        unit: {
          kind: 'unit',
          id: u.id,
          factionId: u.factionId,
          unitType: u.unitType,
          name: `${FACTIONS[u.factionId].shortName} ${u.def.name}`,
          hp: Math.ceil(u.hp),
          maxHp: u.maxHp,
          attack: u.def.attack,
          effectiveAttack: u.effectiveAttack,
          speed: u.def.speed,
          effectiveSpeed: Math.round(u.effectiveSpeed),
          armor: u.effectiveArmor,
          damageReductionPct: u.damageReductionPct,
          attackSpeedMult: u.biome.attackSpeedMultiplier,
          state: u.state,
          carryingType: u.carryingType,
          carryingAmount: u.carryingAmount,
          carryCapacity: u.def.carryCapacity,
          biome: { ...u.biome },
          canGather: u.def.canGather,
          canBuild: u.def.canBuild,
          isBurning: u.burnTimer > 0,
          isWebbed: u.webSlowTimer > 0,
          isAcidShredded: u.acidShredTimer > 0,
          scoutRole: u.unitType === 'scout' ? u.scoutRole : undefined,
        },
      };
    }

    if (selectedUnits.length > 1) {
      const groupMap = new Map<UnitType, { count: number; hpPctSum: number }>();
      let hpPctSum = 0;
      let homeCount = 0;
      let enemyCount = 0;
      let sampleHomeBiome: BiomeEffectModifiers | null = null;
      let sampleEnemyBiome: BiomeEffectModifiers | null = null;

      for (const u of selectedUnits) {
        const pct = u.hp / u.maxHp;
        hpPctSum += pct;
        const entry = groupMap.get(u.unitType) ?? { count: 0, hpPctSum: 0 };
        entry.count += 1;
        entry.hpPctSum += pct;
        groupMap.set(u.unitType, entry);

        if (u.biome.relation === 'home') {
          homeCount += 1;
          sampleHomeBiome = u.biome;
        } else if (u.biome.relation === 'enemy') {
          enemyCount += 1;
          sampleEnemyBiome = u.biome;
        }
      }

      const groups: MultiSelectionUnitGroup[] = Array.from(groupMap.entries()).map(([unitType, info]) => ({
        unitType,
        name: FACTIONS[this.playerFactionId].units[unitType].name,
        count: info.count,
        avgHpPct: info.hpPctSum / info.count,
      }));

      const dominantBiome =
        homeCount >= enemyCount && sampleHomeBiome && homeCount > 0
          ? sampleHomeBiome
          : sampleEnemyBiome && enemyCount > 0
            ? sampleEnemyBiome
            : selectedUnits[0].biome;

      return {
        mode: 'multi_units',
        count: selectedUnits.length,
        multiUnits: {
          total: selectedUnits.length,
          groups,
          dominantBiome: { ...dominantBiome },
          avgHpPct: hpPctSum / selectedUnits.length,
          units: selectedUnits.slice(0, 18).map((u) => ({
            id: u.id,
            unitType: u.unitType,
            hpPct: u.hp / u.maxHp,
            biomeRelation: u.biome.relation,
          })),
        },
      };
    }

    if (this.selectionSystem.selectedBuildingId !== null) {
      const b = this.buildings.find((it) => it.alive && it.id === this.selectionSystem.selectedBuildingId);
      if (b) {
        const techTrain = this.techSystem.getModifiers(b.factionId).trainSpeedBonus;
        return {
          mode: 'building',
          count: 1,
          building: {
            kind: 'building',
            id: b.id,
            factionId: b.factionId,
            buildingType: b.buildingType,
            category: b.def.category ?? 'infrastructure',
            name: b.def.name,
            level: b.level,
            maxLevel: b.maxLevel,
            operationalState: b.operationalState,
            assignedWorkers: b.assignedWorkerIds.size,
            assignedGuards: b.assignedGuardIds.size,
            hp: Math.ceil(b.hp),
            maxHp: b.maxHp,
            armor: b.effectiveArmor,
            damageReductionPct: b.damageReductionPct,
            isConstructed: b.isConstructed,
            buildProgress: b.buildProgress,
            trainableUnits: b.def.trainableUnits,
            queue: b.queue.map((q) => ({
              unitType: q.unitType,
              progress: clamp(q.elapsed / q.duration, 0, 1),
              remaining: Math.max(0, q.duration - q.elapsed),
            })),
            trainSpeedMult: this.buildingSystem.getTrainSpeedMultiplier(b.factionId, this.buildings, techTrain),
            biome: { ...b.biome },
            rallySet: true,
            hasTurret: Boolean(b.def.attackDamage),
            attackDamage: b.def.attackDamage ? Math.round(b.def.attackDamage * (1 + (b.level - 1) * 0.2)) : 0,
            attackRange: b.def.attackRange ?? 0,
            canUpgrade:
              b.factionId === this.playerFactionId &&
              b.isConstructed &&
              b.level < b.maxLevel &&
              this.resourceSystem.canAfford(this.playerFactionId, b.upgradeCost),
            upgradeCost: b.upgradeCost,
            canRepair:
              b.factionId === this.playerFactionId &&
              b.isConstructed &&
              b.hp < b.maxHp &&
              this.resourceSystem.canAfford(this.playerFactionId, { food: 0, material: b.repairCost, water: 0 }),
            repairCost: b.repairCost,
            isHQ: Boolean(b.def.isHQ),
            wallMask: isWallBuildingType(b.buildingType) ? b.wallMask : undefined,
            mountedEquipment: isWallBuildingType(b.buildingType) ? b.mountedEquipment : undefined,
            equipmentLevel: isWallBuildingType(b.buildingType) ? b.equipmentLevel : undefined,
          },
        };
      }
    }

    if (this.selectionSystem.selectedResourceId !== null) {
      const n = this.resourceSystem.nodes.find((it) => !it.permanentlyGone && it.id === this.selectionSystem.selectedResourceId);
      if (n) {
        const biome = this.biomeSystem.getModifiers(this.playerFactionId, n.x, n.y);
        return {
          mode: 'resource',
          count: 1,
          resource: {
            kind: 'resource',
            id: n.id,
            resourceType: n.resourceType,
            foodSubtype: n.foodSubtype,
            name: n.name,
            amount: Math.ceil(n.amount),
            maxAmount: n.maxAmount,
            biomeName: biome.biomeName,
            state: n.state,
            regenProgress: n.regenProgress,
            regenDelayRemaining: Math.ceil(n.regenDelayTimer),
            regenRatePerSec: n.regenRatePerSec,
            nutrition: n.nutrition,
          },
        };
      }
    }

    return { mode: 'none', count: 0 };
  }

  private buildMinimapEntities(): MinimapEntitySnapshot[] {
    const list: MinimapEntitySnapshot[] = [];

    for (const n of this.resourceSystem.nodes) {
      if (n.permanentlyGone || !this.fogSystem.isExplored(n.x, n.y)) continue;
      list.push({ x: n.x, y: n.y, kind: 'resource', resourceType: n.resourceType, radius: 2 });
    }

    for (const b of this.buildings) {
      if (!b.alive) continue;
      const isPlayer = b.factionId === this.playerFactionId;
      if (!isPlayer && !b.seenByPlayer && !this.fogSystem.isExplored(b.x, b.y)) continue;
      list.push({
        x: b.x,
        y: b.y,
        kind: 'building',
        factionId: b.factionId,
        isHQ: Boolean(b.def.isHQ),
        radius: b.def.isHQ ? 5.5 : 3.5,
        exploredOnly: !isPlayer && !this.fogSystem.isVisible(b.x, b.y),
      });
    }

    for (const u of this.units) {
      if (!u.alive) continue;
      if (u.factionId !== this.playerFactionId && !this.fogSystem.isVisible(u.x, u.y)) continue;
      list.push({ x: u.x, y: u.y, kind: 'unit', factionId: u.factionId, radius: 2.2 });
    }

    return list;
  }
}
