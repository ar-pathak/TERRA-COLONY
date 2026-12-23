import {
  ENEMY_HQ_POS,
  PLAYER_HQ_POS,
  RESOURCE_META,
  STARTING_SOLDIERS,
  STARTING_WORKERS,
} from '../config/constants';
import { FACTIONS } from '../config/factions';
import type {
  BiomeEffectModifiers,
  BuildingType,
  CameraViewportSnapshot,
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
import { BiomeSystem } from './systems/BiomeSystem';
import { BuildingSystem } from './systems/BuildingSystem';
import { ColonyAI } from './systems/ColonyAI';
import { CombatSystem } from './systems/CombatSystem';
import { MapManager } from './systems/MapManager';
import { ResourceSystem } from './systems/ResourceSystem';
import { SelectionSystem } from './systems/SelectionSystem';
import { clamp, dist } from './utils/noise';

/**
 * Pure simulation coordinator decoupling all RTS gameplay logic from Phaser rendering
 * and React UI. Ready for Fog of War, Tech Trees, Weather, and additional factions.
 */
export class GameEngine {
  readonly playerFactionId: FactionId = 'black_ants';
  readonly enemyFactionId: FactionId = 'termites';

  readonly mapManager: MapManager;
  readonly biomeSystem: BiomeSystem;
  readonly resourceSystem: ResourceSystem;
  readonly combatSystem: CombatSystem;
  readonly buildingSystem: BuildingSystem;
  readonly selectionSystem: SelectionSystem;
  readonly colonyAI: ColonyAI;

  units: Unit[] = [];
  buildings: Building[] = [];

  matchStatus: MatchStatus = 'playing';
  paused = false;
  elapsedSeconds = 0;
  buildMode: BuildingType | null = null;
  raidAlertText: string | null = null;
  raidAlertTimer = 0;
  minimapPings: MinimapPingSnapshot[] = [];

  private idCounter = 1;
  private events: GameEventBus;
  private rawEvents: GameEventBus;
  private seed: number;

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
    this.resourceSystem = new ResourceSystem(nextId, this.events);
    this.combatSystem = new CombatSystem(this.events, this.playerFactionId);
    this.buildingSystem = new BuildingSystem(nextId, this.events, this.resourceSystem);
    this.selectionSystem = new SelectionSystem(this.playerFactionId, this.events);
    this.colonyAI = new ColonyAI(this.enemyFactionId, this.resourceSystem, this.buildingSystem, this.events);

    this.setupMatch();
  }

  restart(newSeed?: number): void {
    this.seed = newSeed ?? Math.floor(Math.random() * 90000) + 1000;
    this.idCounter = 1;
    this.units = [];
    this.buildings = [];
    this.matchStatus = 'playing';
    this.paused = false;
    this.elapsedSeconds = 0;
    this.buildMode = null;
    this.raidAlertText = null;
    this.raidAlertTimer = 0;
    this.minimapPings = [];

    this.mapManager.regenerate(this.seed);
    this.resourceSystem.reset();
    this.combatSystem.reset();
    this.buildingSystem.reset();
    this.selectionSystem.clear(this.units, this.buildings, this.resourceSystem.nodes);
    this.colonyAI.reset();

    this.setupMatch();
  }

  private setupMatch(): void {
    this.resourceSystem.spawnMapResources(this.seed);

    // Spawn player & enemy Queen's Chambers (HQs)
    const playerHQ = new Building(
      this.idCounter++,
      this.playerFactionId,
      'hq',
      PLAYER_HQ_POS.x,
      PLAYER_HQ_POS.y,
      true,
    );
    const enemyHQ = new Building(
      this.idCounter++,
      this.enemyFactionId,
      'hq',
      ENEMY_HQ_POS.x,
      ENEMY_HQ_POS.y,
      true,
    );
    this.buildings.push(playerHQ, enemyHQ);

    this.updateBiomeEffectsForBuildings();
    this.resourceSystem.recomputeCaps(this.playerFactionId, this.buildings);
    this.resourceSystem.recomputeCaps(this.enemyFactionId, this.buildings);

    // Spawn starting squads
    this.spawnStartingColony(this.playerFactionId, playerHQ);
    this.spawnStartingColony(this.enemyFactionId, enemyHQ);

    // Default player selection: select HQ so training buttons are immediately discoverable
    this.selectionSystem.selectedBuildingId = playerHQ.id;
    this.selectionSystem.syncFlags(this.units, this.buildings, this.resourceSystem.nodes);
  }

  private spawnStartingColony(factionId: FactionId, hq: Building): void {
    const dirToCenter = Math.atan2(1600 - hq.y, 1600 - hq.x);

    for (let i = 0; i < STARTING_WORKERS; i++) {
      const a = dirToCenter + ((i - (STARTING_WORKERS - 1) / 2) * 0.42);
      const u = this.spawnUnit(
        factionId,
        'worker',
        hq.x + Math.cos(a) * (hq.radius + 32),
        hq.y + Math.sin(a) * (hq.radius + 32),
      );
      // Have 2 player workers & all AI workers start smoothly gathering? Let's keep player workers idle-ready
      // near their base clusters (Wait: better RTS polish -> assign 2 workers on Food/Material only for AI;
      // actually assigning AI workers immediately guarantees lively economy, and player workers idle right beside clusters)
      if (factionId === this.enemyFactionId) {
        const resTypes = ['food', 'material', 'water'] as const;
        const nearest = this.resourceSystem.findNearestNode(hq.x, hq.y, resTypes[i % 3]);
        if (nearest) u.orderGather(nearest.id);
      } else {
        // Assign 1 player worker to nearest food and 1 to material? Keeping them idle is classic RTS,
        // wait: having 3 workers start gathering immediately shows off auto-gather + floating +18 numbers right away!
        const resTypes = ['food', 'material', 'water'] as const;
        if (i < 3) {
          const nearest = this.resourceSystem.findNearestNode(hq.x, hq.y, resTypes[i]);
          if (nearest) u.orderGather(nearest.id);
        }
      }
    }

    for (let i = 0; i < STARTING_SOLDIERS; i++) {
      const a = dirToCenter + (i === 0 ? -0.28 : 0.28);
      this.spawnUnit(
        factionId,
        'soldier',
        hq.x + Math.cos(a) * (hq.radius + 64),
        hq.y + Math.sin(a) * (hq.radius + 64),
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
    unit.angle = factionId === this.playerFactionId ? -Math.PI * 0.25 : Math.PI * 0.75;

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

  step(dt: number): void {
    // Always age minimap pings & alert timer nicely
    if (this.raidAlertTimer > 0) {
      this.raidAlertTimer = Math.max(0, this.raidAlertTimer - dt);
      if (this.raidAlertTimer === 0) this.raidAlertText = null;
    }
    this.minimapPings = this.minimapPings
      .map((p) => ({ ...p, age: p.age + dt }))
      .filter((p) => p.age < p.maxAge);

    if (this.paused || this.matchStatus !== 'playing') return;

    this.elapsedSeconds += dt;

    // 1. Update timers on buildings and resource nodes
    for (const b of this.buildings) {
      if (b.hurtFlashTimer > 0) b.hurtFlashTimer = Math.max(0, b.hurtFlashTimer - dt);
    }
    for (const n of this.resourceSystem.nodes) {
      if (n.shakeTimer > 0) n.shakeTimer = Math.max(0, n.shakeTimer - dt);
    }

    // 2. Update unit biome effects, HP regen, timers, and AI state machines
    for (const u of this.units) {
      if (!u.alive) continue;
      if (u.hurtFlashTimer > 0) u.hurtFlashTimer = Math.max(0, u.hurtFlashTimer - dt);
      if (u.attackCooldownTimer > 0) u.attackCooldownTimer = Math.max(0, u.attackCooldownTimer - dt);

      u.biome = this.biomeSystem.getModifiers(u.factionId, u.x, u.y);
      u.tickRegen(dt);

      this.updateUnitBehavior(u, dt);
    }

    // 3. Soft unit-to-unit & unit-to-building separation (prevents stacking, slides smoothly past walls)
    this.resolveCollisions(dt);

    // 4. Advance building training queues
    this.buildingSystem.updateQueues(
      dt,
      this.buildings,
      (factionId, unitType, x, y, rx, ry) => this.spawnUnit(factionId, unitType, x, y, rx, ry),
      this.playerFactionId,
    );

    // 5. Autonomous enemy AI
    this.colonyAI.update(dt, this.units, this.buildings, this.playerFactionId);

    // 6. Remove dead entities and depleted nodes
    const hadDeadBuilding = this.buildings.some((b) => !b.alive);
    this.units = this.units.filter((u) => u.alive);
    this.buildings = this.buildings.filter((b) => b.alive);
    this.resourceSystem.cleanupDepleted();

    if (hadDeadBuilding) {
      this.resourceSystem.recomputeCaps(this.playerFactionId, this.buildings);
      this.resourceSystem.recomputeCaps(this.enemyFactionId, this.buildings);
    }

    this.selectionSystem.syncFlags(this.units, this.buildings, this.resourceSystem.nodes);

    // 7. Win / Loss evaluation
    const playerHQ = this.buildingSystem.findHQ(this.playerFactionId, this.buildings);
    const enemyHQ = this.buildingSystem.findHQ(this.enemyFactionId, this.buildings);

    if (!enemyHQ) {
      this.matchStatus = 'victory';
      this.events.onSound('victory');
    } else if (!playerHQ) {
      this.matchStatus = 'defeat';
      this.events.onSound('defeat');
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

    // Auto-engage scanning for idle/attack-moving combat units
    if (
      u.def.autoAggro &&
      (u.state === 'idle' || (u.state === 'moving' && u.attackMove))
    ) {
      const targetUnit = this.combatSystem.findNearestEnemyUnit(u, this.units, u.def.aggroRange);
      if (targetUnit) {
        u.targetUnitId = targetUnit.id;
        u.targetEnemyBuildingId = null;
        u.state = 'chasing';
      } else if (u.attackMove) {
        const targetBldg = this.combatSystem.findNearestEnemyBuilding(u, this.buildings, u.def.aggroRange * 0.9);
        if (targetBldg) {
          u.targetEnemyBuildingId = targetBldg.id;
          u.targetUnitId = null;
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
        if (d <= 8) {
          if (u.attackMove) {
            // Arrived at attack-move destination (e.g. raid target) — look for enemy buildings
            const nearBldg = this.combatSystem.findNearestEnemyBuilding(u, this.buildings, 500);
            if (nearBldg) {
              u.orderAttackBuilding(nearBldg.id);
              return;
            }
          }
          u.moveTarget = null;
          u.attackMove = false;
          u.state = 'idle';
          return;
        }
        this.steerToward(u, u.moveTarget.x, u.moveTarget.y, dt);
        return;
      }

      case 'gathering': {
        if (!u.def.canGather) {
          u.state = 'idle';
          return;
        }
        // If already carrying full load, return to HQ / Storage
        if (u.carryingAmount >= u.def.carryCapacity && u.carryingType) {
          u.state = 'returning';
          return;
        }

        let node = u.targetResourceId !== null ? this.resourceSystem.getNodeById(u.targetResourceId) : undefined;
        if (!node) {
          // Try finding another nearby node of same type
          const fallback = this.resourceSystem.findNearestNode(u.x, u.y, u.carryingType ?? undefined);
          if (fallback && dist(u.x, u.y, fallback.x, fallback.y) < 420) {
            u.targetResourceId = fallback.id;
            node = fallback;
          } else {
            if (u.carryingAmount > 0 && u.carryingType) {
              u.state = 'returning';
            } else {
              u.state = 'idle';
              u.targetResourceId = null;
            }
            return;
          }
        }

        const d = dist(u.x, u.y, node.x, node.y);
        const harvestDist = u.radius + node.radius + 7;
        if (d > harvestDist) {
          this.steerToward(u, node.x, node.y, dt);
        } else {
          u.angle = Math.atan2(node.y - u.y, node.x - u.x);
          u.gatherAccum += u.def.gatherRate * dt;
          if (u.gatherAccum >= 1) {
            const take = Math.floor(u.gatherAccum);
            u.gatherAccum -= take;
            const space = u.def.carryCapacity - u.carryingAmount;
            const taken = node.harvest(Math.min(take, space));
            if (taken > 0) {
              u.carryingType = node.resourceType;
              u.carryingAmount += taken;
            }
            if (u.carryingAmount >= u.def.carryCapacity || node.depleted) {
              u.state = 'returning';
            }
          }
        }
        return;
      }

      case 'returning': {
        if (!u.carryingType || u.carryingAmount <= 0) {
          if (u.targetResourceId !== null) u.state = 'gathering';
          else u.state = 'idle';
          return;
        }
        const dropoff = this.buildingSystem.findNearestDropoff(u.factionId, u.x, u.y, this.buildings);
        if (!dropoff) {
          u.state = 'idle';
          return;
        }
        const d = dist(u.x, u.y, dropoff.x, dropoff.y);
        if (d > u.radius + dropoff.radius + 14) {
          this.steerToward(u, dropoff.x, dropoff.y, dt);
        } else {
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
            if (nextNode && dist(dropoff.x, dropoff.y, nextNode.x, nextNode.y) < 520) {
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
          u.state = 'idle';
          return;
        }
        const d = dist(u.x, u.y, b.x, b.y);
        if (d > u.radius + b.radius + 14) {
          this.steerToward(u, b.x, b.y, dt);
        } else {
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
        // Check unit target first
        if (u.targetUnitId !== null) {
          const target = this.units.find((it) => it.alive && it.id === u.targetUnitId);
          if (!target) {
            u.targetUnitId = null;
            u.state = u.moveTarget ? 'moving' : 'idle';
            return;
          }
          const d = dist(u.x, u.y, target.x, target.y);
          const range = u.def.attackRange + target.radius;
          if (d > range) {
            u.state = 'chasing';
            this.steerToward(u, target.x, target.y, dt);
          } else {
            u.state = 'attacking';
            u.angle = Math.atan2(target.y - u.y, target.x - u.x);
            if (u.attackCooldownTimer <= 0) {
              this.combatSystem.performUnitAttackUnit(u, target);
            }
          }
          return;
        }

        // Check building target
        if (u.targetEnemyBuildingId !== null) {
          const targetBldg = this.buildings.find((it) => it.alive && it.id === u.targetEnemyBuildingId);
          if (!targetBldg) {
            u.targetEnemyBuildingId = null;
            u.state = u.moveTarget ? 'moving' : 'idle';
            return;
          }
          // While moving toward an enemy HQ, defend if an enemy soldier engages close
          const nearbyEnemy = this.combatSystem.findNearestEnemyUnit(u, this.units, 95);
          if (nearbyEnemy && u.def.autoAggro && dist(u.x, u.y, targetBldg.x, targetBldg.y) > targetBldg.radius + 70) {
            u.targetUnitId = nearbyEnemy.id;
            u.targetEnemyBuildingId = null;
            u.state = 'chasing';
            return;
          }
          const d = dist(u.x, u.y, targetBldg.x, targetBldg.y);
          const range = u.def.attackRange + targetBldg.radius + 4;
          if (d > range) {
            u.state = 'chasing';
            this.steerToward(u, targetBldg.x, targetBldg.y, dt);
          } else {
            u.state = 'attacking';
            u.angle = Math.atan2(targetBldg.y - u.y, targetBldg.x - u.x);
            if (u.attackCooldownTimer <= 0) {
              this.combatSystem.performUnitAttackBuilding(u, targetBldg);
            }
          }
          return;
        }

        u.state = 'idle';
        return;
      }
    }
  }

  private steerToward(u: Unit, tx: number, ty: number, dt: number): void {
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

  private resolveCollisions(_dt: number): void {
    const n = this.units.length;
    // Unit vs Unit soft separation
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

    // Unit vs Buildings (walls & structures physically block & slide units!)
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
          const nx = dx / d;
          const ny = dy / d;
          u.x += nx * push;
          u.y += ny * push;
        }
      }

      // Clamp to map bounds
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

    // Assign selected player workers, or auto-assign nearest available worker!
    const selectedWorkers = this.selectionSystem
      .getSelectedPlayerUnits(this.units)
      .filter((u) => u.def.canBuild);

    if (selectedWorkers.length > 0) {
      for (const w of selectedWorkers) {
        w.orderBuild(b.id);
      }
    } else {
      const nearestWorker = this.units
        .filter((u) => u.alive && u.factionId === this.playerFactionId && u.def.canBuild)
        .sort((a, c) => dist(a.x, a.y, worldX, worldY) - dist(c.x, c.y, worldX, worldY))[0];
      if (nearestWorker) {
        nearestWorker.orderBuild(b.id);
      }
    }

    // Keep build mode active on walls if player holds shift? Simple clean exit for single build.
    this.buildMode = null;
    return b;
  }

  buildHUDSnapshot(camera: CameraViewportSnapshot, showHelp: boolean, muted: boolean): GameHUDState {
    const pop = this.buildingSystem.getPopulationInfo(this.playerFactionId, this.units, this.buildings);
    const playerHQ = this.buildingSystem.findHQ(this.playerFactionId, this.buildings);
    const enemyHQ = this.buildingSystem.findHQ(this.enemyFactionId, this.buildings);

    return {
      ready: true,
      matchStatus: this.matchStatus,
      paused: this.paused,
      muted,
      elapsedSeconds: this.elapsedSeconds,
      playerFactionId: this.playerFactionId,
      enemyFactionId: this.enemyFactionId,
      resources: { ...this.resourceSystem.getStockpile(this.playerFactionId) },
      caps: { ...this.resourceSystem.getCaps(this.playerFactionId) },
      population: pop.used,
      maxPopulation: pop.max,
      nurseryCount: this.buildingSystem.getNurseryCount(this.playerFactionId, this.buildings),
      trainSpeedMult: this.buildingSystem.getTrainSpeedMultiplier(this.playerFactionId, this.buildings),
      playerHqHpPct: playerHQ ? clamp(playerHQ.hp / playerHQ.maxHp, 0, 1) : 0,
      enemyHqHpPct: enemyHQ ? clamp(enemyHQ.hp / enemyHQ.maxHp, 0, 1) : 0,
      buildMode: this.buildMode,
      raidAlertText: this.raidAlertText,
      raidAlertTimer: this.raidAlertTimer,
      selection: this.buildSelectionSnapshot(),
      stats: {
        elapsedSeconds: this.elapsedSeconds,
        unitsTrained: this.buildingSystem.getPlayerUnitsTrained(),
        buildingsBuilt: this.buildingSystem.getPlayerBuildingsBuilt(),
        enemiesDefeated: this.combatSystem.getEnemiesDefeated(),
        unitsLost: this.combatSystem.getUnitsLost(),
        resourcesGathered: { ...this.resourceSystem.getGatheredTotals(this.playerFactionId) },
      },
      camera,
      minimapEntities: this.buildMinimapEntities(),
      minimapPings: this.minimapPings.map((p) => ({ ...p })),
      minimapTerrainUrl: this.mapManager.getMinimapTerrainDataUrl(),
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
          state: u.state,
          carryingType: u.carryingType,
          carryingAmount: u.carryingAmount,
          carryCapacity: u.def.carryCapacity,
          biome: { ...u.biome },
          canGather: u.def.canGather,
          canBuild: u.def.canBuild,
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
            name: `${RESOURCE_META[n.resourceType].name} (${RESOURCE_META[n.resourceType].subtitle})`,
            amount: Math.ceil(n.amount),
            maxAmount: n.maxAmount,
            biomeName: biome.biomeName,
          },
        };
      }
    }

    return { mode: 'none', count: 0 };
  }

  private buildMinimapEntities(): MinimapEntitySnapshot[] {
    const list: MinimapEntitySnapshot[] = [];

    for (const n of this.resourceSystem.nodes) {
      if (n.depleted) continue;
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
      list.push({
        x: b.x,
        y: b.y,
        kind: 'building',
        factionId: b.factionId,
        isHQ: Boolean(b.def.isHQ),
        radius: b.def.isHQ ? 5.5 : 3.5,
      });
    }

    for (const u of this.units) {
      if (!u.alive) continue;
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
