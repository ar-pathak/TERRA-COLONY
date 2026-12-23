import {
  FOG_UPDATE_INTERVAL,
  STARTING_SOLDIERS,
  STARTING_WORKERS,
  WEB_TRAP_CONFIG,
} from '../config/constants';
import { FACTION_IDS, FACTIONS } from '../config/factions';
import type {
  BiomeEffectModifiers,
  BuildingType,
  CameraViewportSnapshot,
  ColonyStatusSnapshot,
  FactionId,
  GameEventBus,
  GameHUDState,
  MatchStatus,
  MinimapEntitySnapshot,
  MinimapPingSnapshot,
  MultiSelectionUnitGroup,
  SelectionSnapshot,
  UnitType,
} from '../types/game';
import { Building } from './entities/Building';
import { Unit } from './entities/Unit';
import { WebTrap } from './entities/WebTrap';
import { BiomeSystem } from './systems/BiomeSystem';
import { BuildingSystem } from './systems/BuildingSystem';
import { ColonyAI } from './systems/ColonyAI';
import { CombatSystem } from './systems/CombatSystem';
import { FogOfWarSystem } from './systems/FogOfWarSystem';
import { MapManager } from './systems/MapManager';
import { PathfindingSystem } from './systems/PathfindingSystem';
import { ResourceSystem } from './systems/ResourceSystem';
import { SelectionSystem } from './systems/SelectionSystem';
import { clamp, dist } from './utils/noise';

/**
 * Pure simulation coordinator for the 4-faction living world:
 * - Black Ants (Player, SW Garden Soil)
 * - Termites (AI, NE Rotting Wood & Mud)
 * - Red Fire Ants (AI, NW Dry Sand & Sunny Rocks)
 * - Shadow Spiders (AI, SE Dark Hollows + Web Traps)
 */
export class GameEngine {
  readonly playerFactionId: FactionId = 'black_ants';
  readonly aiFactionIds: FactionId[] = ['termites', 'red_fire_ants', 'spiders'];

  readonly mapManager: MapManager;
  readonly biomeSystem: BiomeSystem;
  readonly pathfinding: PathfindingSystem;
  readonly fogSystem: FogOfWarSystem;
  readonly resourceSystem: ResourceSystem;
  readonly combatSystem: CombatSystem;
  readonly buildingSystem: BuildingSystem;
  readonly selectionSystem: SelectionSystem;
  readonly aiControllers: ColonyAI[];

  units: Unit[] = [];
  buildings: Building[] = [];
  webTraps: WebTrap[] = [];

  matchStatus: MatchStatus = 'playing';
  paused = false;
  elapsedSeconds = 0;
  buildMode: BuildingType | null = null;
  attackMoveMode = false;
  raidAlertText: string | null = null;
  raidAlertTimer = 0;
  minimapPings: MinimapPingSnapshot[] = [];

  private idCounter = 1;
  private events: GameEventBus;
  private rawEvents: GameEventBus;
  private seed: number;
  private fogUpdateTimer = 0;
  private pathGridDirty = false;

  constructor(events: GameEventBus, seed = 4207) {
    this.seed = seed;
    this.rawEvents = events;
    this.events = {
      ...events,
      onRaidAlert: (message: string) => {
        this.raidAlertText = message;
        this.raidAlertTimer = 6.5;
        this.rawEvents.onRaidAlert(message);
      },
      onMinimapPing: (x: number, y: number, color: string) => {
        this.minimapPings.push({ x, y, color, age: 0, maxAge: 3.5 });
        this.rawEvents.onMinimapPing(x, y, color);
      },
    };

    const nextId = () => this.idCounter++;
    this.mapManager = new MapManager(this.seed);
    this.biomeSystem = new BiomeSystem(this.mapManager);
    this.pathfinding = new PathfindingSystem();
    this.fogSystem = new FogOfWarSystem();
    this.resourceSystem = new ResourceSystem(nextId, this.events);
    this.combatSystem = new CombatSystem(this.events, this.playerFactionId);
    this.buildingSystem = new BuildingSystem(nextId, this.events, this.resourceSystem);
    this.selectionSystem = new SelectionSystem(this.playerFactionId, this.events);
    this.aiControllers = this.aiFactionIds.map(
      (fid) => new ColonyAI(fid, this.resourceSystem, this.buildingSystem, this.events),
    );

    this.setupMatch();
  }

  restart(newSeed?: number): void {
    this.seed = newSeed ?? Math.floor(Math.random() * 90000) + 1000;
    this.idCounter = 1;
    this.units = [];
    this.buildings = [];
    this.webTraps = [];
    this.matchStatus = 'playing';
    this.paused = false;
    this.elapsedSeconds = 0;
    this.buildMode = null;
    this.attackMoveMode = false;
    this.raidAlertText = null;
    this.raidAlertTimer = 0;
    this.minimapPings = [];
    this.fogUpdateTimer = 0;

    this.mapManager.regenerate(this.seed);
    this.fogSystem.reset();
    this.resourceSystem.reset();
    this.combatSystem.reset();
    this.buildingSystem.reset();
    this.selectionSystem.resetAll(this.units, this.buildings, this.resourceSystem.nodes);
    for (const ai of this.aiControllers) ai.reset();

    this.setupMatch();
  }

  private setupMatch(): void {
    this.resourceSystem.spawnMapResources(this.seed);

    let playerHQ: Building | null = null;
    for (const fid of FACTION_IDS) {
      const pos = FACTIONS[fid].hqSpawn;
      const hq = new Building(this.idCounter++, fid, 'hq', pos.x, pos.y, true);
      if (fid === this.playerFactionId) {
        hq.seenByPlayer = true;
        playerHQ = hq;
      }
      this.buildings.push(hq);
      this.resourceSystem.recomputeCaps(fid, this.buildings);
      this.spawnStartingColony(fid, hq);
    }

    this.updateBiomeEffectsForBuildings();
    this.pathfinding.rebuildGrid(this.buildings);
    this.fogSystem.update(this.playerFactionId, this.units, this.buildings);

    if (playerHQ) {
      this.selectionSystem.selectedBuildingId = playerHQ.id;
      this.selectionSystem.syncFlags(this.units, this.buildings, this.resourceSystem.nodes);
    }
  }

  private spawnStartingColony(factionId: FactionId, hq: Building): void {
    const dirToCenter = Math.atan2(1600 - hq.y, 1600 - hq.x);
    const resTypes = ['food', 'material', 'water'] as const;

    for (let i = 0; i < STARTING_WORKERS; i++) {
      const a = dirToCenter + (i - (STARTING_WORKERS - 1) / 2) * 0.42;
      const u = this.spawnUnit(
        factionId,
        'worker',
        hq.x + Math.cos(a) * (hq.radius + 32),
        hq.y + Math.sin(a) * (hq.radius + 32),
      );
      if (factionId !== this.playerFactionId) {
        const nearest = this.resourceSystem.findNearestNode(hq.x, hq.y, resTypes[i % 3]);
        if (nearest) u.orderGather(nearest.id);
      } else if (i < 3) {
        // 3 player workers start gathering; 2 stay idle so Tab Idle Worker button works immediately!
        const nearest = this.resourceSystem.findNearestNode(hq.x, hq.y, resTypes[i]);
        if (nearest) u.orderGather(nearest.id);
      }
    }

    for (let i = 0; i < STARTING_SOLDIERS; i++) {
      const a = dirToCenter + (i === 0 ? -0.32 : 0.32);
      this.spawnUnit(
        factionId,
        'soldier',
        hq.x + Math.cos(a) * (hq.radius + 64),
        hq.y + Math.sin(a) * (hq.radius + 64),
      );
    }

    // Give Black Ants 1 starting Scout so players can immediately test Fog of War exploration!
    if (factionId === this.playerFactionId) {
      this.spawnUnit(
        factionId,
        'scout',
        hq.x + Math.cos(dirToCenter) * (hq.radius + 88),
        hq.y + Math.sin(dirToCenter) * (hq.radius + 88),
      );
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
    unit.biome = this.biomeSystem.getModifiers(factionId, pos.x, pos.y);
    unit.angle = Math.atan2(1600 - pos.y, 1600 - pos.x);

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
    unit.webPlaceCooldown = unit.def.webCooldown ?? 15;
    if (this.fogSystem.isVisible(unit.x, unit.y)) {
      this.events.onSound('web');
    }
  }

  step(dt: number): void {
    if (this.raidAlertTimer > 0) {
      this.raidAlertTimer = Math.max(0, this.raidAlertTimer - dt);
      if (this.raidAlertTimer === 0) this.raidAlertText = null;
    }
    this.minimapPings = this.minimapPings
      .map((p) => ({ ...p, age: p.age + dt }))
      .filter((p) => p.age < p.maxAge);

    if (this.paused || this.matchStatus !== 'playing') return;

    this.elapsedSeconds += dt;

    if (this.pathGridDirty) {
      this.pathfinding.rebuildGrid(this.buildings);
      this.pathGridDirty = false;
    }

    // 1. Timers on buildings, nodes, and Spider Web Traps
    for (const b of this.buildings) {
      if (b.hurtFlashTimer > 0) b.hurtFlashTimer = Math.max(0, b.hurtFlashTimer - dt);
    }
    for (const n of this.resourceSystem.nodes) {
      if (n.shakeTimer > 0) n.shakeTimer = Math.max(0, n.shakeTimer - dt);
    }
    for (const w of this.webTraps) {
      w.tick(dt);
    }

    // 2. Unit biome effects, DoT/web/regen, Web Trap triggers, and AI state machine
    for (const u of this.units) {
      if (!u.alive) continue;
      if (u.hurtFlashTimer > 0) u.hurtFlashTimer = Math.max(0, u.hurtFlashTimer - dt);
      if (u.attackCooldownTimer > 0) u.attackCooldownTimer = Math.max(0, u.attackCooldownTimer - dt);

      u.biome = this.biomeSystem.getModifiers(u.factionId, u.x, u.y);
      const burnDmg = u.tickStatusEffects(dt);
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
      if (!u.alive) continue;

      // Check Web Trap slow trigger
      for (const trap of this.webTraps) {
        if (!trap.alive || trap.factionId === u.factionId) continue;
        if (dist(u.x, u.y, trap.x, trap.y) <= trap.radius) {
          u.applyWebSlow(WEB_TRAP_CONFIG.slowDuration);
        }
      }

      this.updateUnitBehavior(u, dt);
    }

    // 3. Soft unit separation & building push-out
    this.resolveCollisions();

    // 4. Advance training queues
    this.buildingSystem.updateQueues(
      dt,
      this.buildings,
      (factionId, unitType, x, y, rx, ry) => this.spawnUnit(factionId, unitType, x, y, rx, ry),
      this.playerFactionId,
    );

    // 5. Autonomous AI controllers for all 3 rival factions
    for (const ai of this.aiControllers) {
      ai.update(dt, this.units, this.buildings, this.playerFactionId, (u) => this.tryPlaceWebTrap(u));
    }

    // 6. Cleanup dead entities & rebuild path grid if any building fell
    const hadDeadBuilding = this.buildings.some((b) => !b.alive);
    this.units = this.units.filter((u) => u.alive);
    this.buildings = this.buildings.filter((b) => b.alive);
    this.webTraps = this.webTraps.filter((w) => w.alive);
    this.resourceSystem.cleanupDepleted();

    if (hadDeadBuilding) {
      for (const fid of FACTION_IDS) {
        this.resourceSystem.recomputeCaps(fid, this.buildings);
      }
      this.pathGridDirty = true;
    }

    // 7. Throttled 3-State Fog of War update (~7 Hz)
    this.fogUpdateTimer -= dt;
    if (this.fogUpdateTimer <= 0) {
      this.fogUpdateTimer = FOG_UPDATE_INTERVAL;
      this.fogSystem.update(this.playerFactionId, this.units, this.buildings);
      for (const b of this.buildings) {
        if (b.factionId !== this.playerFactionId && this.fogSystem.isVisible(b.x, b.y)) {
          b.seenByPlayer = true;
          b.lastKnownHpPct = clamp(b.hp / b.maxHp, 0, 1);
        }
      }
    }

    this.selectionSystem.syncFlags(this.units, this.buildings, this.resourceSystem.nodes);

    // 8. Win / Loss evaluation (Victory = all 3 enemy Queens eliminated!)
    const playerHQ = this.buildingSystem.findHQ(this.playerFactionId, this.buildings);
    const enemyHQsAlive = this.aiFactionIds.filter((fid) =>
      Boolean(this.buildingSystem.findHQ(fid, this.buildings)),
    ).length;

    if (!playerHQ) {
      this.matchStatus = 'defeat';
      this.events.onSound('defeat');
    } else if (enemyHQsAlive === 0) {
      this.matchStatus = 'victory';
      this.events.onSound('victory');
    }
  }

  private updateBiomeEffectsForBuildings(): void {
    for (const b of this.buildings) {
      b.biome = this.biomeSystem.getModifiers(b.factionId, b.x, b.y);
    }
  }

  private updateUnitBehavior(u: Unit, dt: number): void {
    u.vx = 0;
    u.vy = 0;

    if (u.def.autoAggro && (u.state === 'idle' || (u.state === 'moving' && u.attackMove))) {
      const targetUnit = this.combatSystem.findNearestEnemyUnit(u, this.units, u.def.aggroRange);
      if (targetUnit) {
        u.targetUnitId = targetUnit.id;
        u.targetEnemyBuildingId = null;
        u.clearPath();
        u.state = 'chasing';
      } else if (u.attackMove) {
        const targetBldg = this.combatSystem.findNearestEnemyBuilding(u, this.buildings, u.def.aggroRange * 0.9);
        if (targetBldg) {
          u.targetEnemyBuildingId = targetBldg.id;
          u.targetUnitId = null;
          u.clearPath();
          u.state = 'chasing';
        }
      }
    }

    switch (u.state) {
      case 'idle':
        return;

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
          u.gatherAccum += u.def.gatherRate * dt;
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
        const dropoff = this.buildingSystem.findNearestDropoff(u.factionId, u.x, u.y, this.buildings);
        if (!dropoff) {
          u.state = 'idle';
          return;
        }
        const d = dist(u.x, u.y, dropoff.x, dropoff.y);
        if (d > u.radius + dropoff.radius + 14) {
          this.followPathToward(u, dropoff.x, dropoff.y, dt);
        } else {
          u.clearPath();
          this.resourceSystem.deposit(
            u.factionId,
            u.carryingType,
            u.carryingAmount,
            dropoff.x + (Math.random() - 0.5) * 20,
            dropoff.y - dropoff.radius * 0.4,
            u.factionId === this.playerFactionId,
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
          const done = b.advanceConstruction(dt, u.def.buildRate);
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
        if (u.targetUnitId !== null) {
          const target = this.units.find((it) => it.alive && it.id === u.targetUnitId);
          if (!target) {
            u.targetUnitId = null;
            u.clearPath();
            u.state = u.moveTarget ? 'moving' : 'idle';
            return;
          }
          const d = dist(u.x, u.y, target.x, target.y);
          const range = u.def.attackRange + target.radius;
          if (d > range) {
            u.state = 'chasing';
            this.followPathToward(u, target.x, target.y, dt);
          } else {
            u.clearPath();
            u.state = 'attacking';
            u.angle = Math.atan2(target.y - u.y, target.x - u.x);
            if (u.attackCooldownTimer <= 0) {
              this.combatSystem.performUnitAttackUnit(u, target, this.fogSystem.isVisible(target.x, target.y));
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
          const nearbyEnemy = this.combatSystem.findNearestEnemyUnit(u, this.units, 95);
          if (nearbyEnemy && u.def.autoAggro && dist(u.x, u.y, targetBldg.x, targetBldg.y) > targetBldg.radius + 70) {
            u.targetUnitId = nearbyEnemy.id;
            u.targetEnemyBuildingId = null;
            u.clearPath();
            u.state = 'chasing';
            return;
          }
          const d = dist(u.x, u.y, targetBldg.x, targetBldg.y);
          const range = u.def.attackRange + targetBldg.radius + 4;
          if (d > range) {
            u.state = 'chasing';
            this.followPathToward(u, targetBldg.x, targetBldg.y, dt);
          } else {
            u.clearPath();
            u.state = 'attacking';
            u.angle = Math.atan2(targetBldg.y - u.y, targetBldg.x - u.x);
            if (u.attackCooldownTimer <= 0) {
              this.combatSystem.performUnitAttackBuilding(u, targetBldg, this.fogSystem.isVisible(targetBldg.x, targetBldg.y));
            }
          }
          return;
        }

        u.state = 'idle';
      }
    }
  }

  /**
   * Cached A* waypoint following around Defense Walls & structures.
   */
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
    const nx = dx / d;
    const ny = dy / d;
    u.vx = nx * speed;
    u.vy = ny * speed;
    u.x += u.vx * dt;
    u.y += u.vy * dt;
    u.angle = Math.atan2(ny, nx);
    u.animTimer += dt * (speed / 16);
  }

  private resolveCollisions(): void {
    const n = this.units.length;
    for (let i = 0; i < n; i++) {
      const a = this.units[i];
      if (!a.alive) continue;
      for (let j = i + 1; j < n; j++) {
        const b = this.units[j];
        if (!b.alive) continue;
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
    }

    for (const u of this.units) {
      if (!u.alive) continue;
      for (const b of this.buildings) {
        if (!b.alive || !b.def.blocksMovement) continue;
        const dx = u.x - b.x;
        const dy = u.y - b.y;
        const minDist = u.radius + b.radius;
        const dSq = dx * dx + dy * dy;
        if (dSq < minDist * minDist) {
          const d = Math.sqrt(dSq) || 0.001;
          const push = minDist - d;
          u.x += (dx / d) * push;
          u.y += (dy / d) * push;
        }
      }
      const clamped = this.mapManager.clampToMap(u.x, u.y, u.radius + 10);
      u.x = clamped.x;
      u.y = clamped.y;
    }
  }

  // ---- Commands exposed to Scene / HUD ----

  trainUnitFromSelection(unitType: UnitType): boolean {
    if (this.selectionSystem.selectedBuildingId === null) return false;
    const b = this.buildings.find((it) => it.alive && it.id === this.selectionSystem.selectedBuildingId);
    if (!b || b.factionId !== this.playerFactionId) return false;
    return this.buildingSystem.queueUnit(b, unitType, this.units, this.buildings, true);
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
    );
    if (!b) return null;

    this.pathGridDirty = true;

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

    this.buildMode = null;
    return b;
  }

  buildHUDSnapshot(camera: CameraViewportSnapshot, showHelp: boolean, muted: boolean): GameHUDState {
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
      };
    });

    return {
      ready: true,
      matchStatus: this.matchStatus,
      paused: this.paused,
      muted,
      elapsedSeconds: this.elapsedSeconds,
      playerFactionId: this.playerFactionId,
      resources: { ...this.resourceSystem.getStockpile(this.playerFactionId) },
      caps: { ...this.resourceSystem.getCaps(this.playerFactionId) },
      population: pop.used,
      maxPopulation: pop.max,
      idleWorkerCount,
      nurseryCount: this.buildingSystem.getNurseryCount(this.playerFactionId, this.buildings),
      trainSpeedMult: this.buildingSystem.getTrainSpeedMultiplier(this.playerFactionId, this.buildings),
      colonies,
      controlGroups: this.selectionSystem.getControlGroupCounts(),
      buildMode: this.buildMode,
      attackMoveMode: this.attackMoveMode,
      raidAlertText: this.raidAlertText,
      raidAlertTimer: this.raidAlertTimer,
      selection: this.buildSelectionSnapshot(),
      stats: {
        elapsedSeconds: this.elapsedSeconds,
        unitsTrained: this.buildingSystem.getPlayerUnitsTrained(),
        buildingsBuilt: this.buildingSystem.getPlayerBuildingsBuilt(),
        enemiesDefeated: this.combatSystem.getEnemiesDefeated(),
        unitsLost: this.combatSystem.getUnitsLost(),
        queensEliminated: this.combatSystem.getQueensEliminated(),
        resourcesGathered: { ...this.resourceSystem.getGatheredTotals(this.playerFactionId) },
      },
      camera,
      minimapEntities: this.buildMinimapEntities(),
      minimapPings: this.minimapPings.map((p) => ({ ...p })),
      minimapTerrainUrl: this.mapManager.getMinimapTerrainDataUrl(),
      minimapFogVersion: this.fogSystem.getVersion(),
      showHelp,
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
          armor: u.def.armor,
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
        return {
          mode: 'building',
          count: 1,
          building: {
            kind: 'building',
            id: b.id,
            factionId: b.factionId,
            buildingType: b.buildingType,
            name: b.def.name,
            hp: Math.ceil(b.hp),
            maxHp: b.maxHp,
            armor: b.def.armor,
            damageReductionPct: b.damageReductionPct,
            isConstructed: b.isConstructed,
            buildProgress: b.buildProgress,
            trainableUnits: b.def.trainableUnits,
            queue: b.queue.map((q) => ({
              unitType: q.unitType,
              progress: clamp(q.elapsed / q.duration, 0, 1),
              remaining: Math.max(0, q.duration - q.elapsed),
            })),
            trainSpeedMult: this.buildingSystem.getTrainSpeedMultiplier(b.factionId, this.buildings),
            biome: { ...b.biome },
            rallySet: true,
          },
        };
      }
    }

    if (this.selectionSystem.selectedResourceId !== null) {
      const n = this.resourceSystem.nodes.find((it) => !it.depleted && it.id === this.selectionSystem.selectedResourceId);
      if (n) {
        const biome = this.biomeSystem.getModifiers(this.playerFactionId, n.x, n.y);
        return {
          mode: 'resource',
          count: 1,
          resource: {
            kind: 'resource',
            id: n.id,
            resourceType: n.resourceType,
            name: `${n.name}`,
            amount: Math.ceil(n.amount),
            maxAmount: n.maxAmount,
            biomeName: biome.biomeName,
          },
        };
      }
    }

    return { mode: 'none', count: 0 };
  }

  /**
   * Fog-filtered minimap entities:
   * - Resources shown when explored
   * - Enemy buildings shown when explored/seen
   * - Enemy units shown ONLY when inside active visible Fog tiles!
   */
  private buildMinimapEntities(): MinimapEntitySnapshot[] {
    const list: MinimapEntitySnapshot[] = [];

    for (const n of this.resourceSystem.nodes) {
      if (n.depleted || !this.fogSystem.isExplored(n.x, n.y)) continue;
      list.push({
        x: n.x,
        y: n.y,
        kind: 'resource',
        resourceType: n.resourceType,
        radius: 2,
      });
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
      list.push({
        x: u.x,
        y: u.y,
        kind: 'unit',
        factionId: u.factionId,
        radius: 2.2,
      });
    }

    return list;
  }
}
