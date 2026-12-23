import { AI_CONFIG, PLAYER_HQ_POS } from '../../config/constants';
import type { FactionId, GameEventBus, ResourceType } from '../../types/game';
import type { Building } from '../entities/Building';
import type { Unit } from '../entities/Unit';
import { dist } from '../utils/noise';
import type { BuildingSystem } from './BuildingSystem';
import type { ResourceSystem } from './ResourceSystem';
import { computeFormationOffsets } from './SelectionSystem';

/**
 * Autonomous Termite Colony AI.
 * - Keeps idle workers gathering balanced resources.
 * - Builds Nursery, Storage Pit, and Defense Walls facing the player colony.
 * - Trains Workers, Soldiers, and occasional Scouts.
 * - Defends its colony immediately when attacked.
 * - Launches escalating periodic raiding squads toward the player's HQ.
 */
export class ColonyAI {
  readonly factionId: FactionId;
  private resourceSystem: ResourceSystem;
  private buildingSystem: BuildingSystem;
  private events: GameEventBus;

  private decisionTimer = 1.0;
  private raidTimer: number = AI_CONFIG.firstRaidDelay;
  private raidWave = 0;
  private elapsed = 0;
  private defenseCooldown = 0;

  constructor(
    factionId: FactionId,
    resourceSystem: ResourceSystem,
    buildingSystem: BuildingSystem,
    events: GameEventBus,
  ) {
    this.factionId = factionId;
    this.resourceSystem = resourceSystem;
    this.buildingSystem = buildingSystem;
    this.events = events;
  }

  reset(): void {
    this.decisionTimer = 1.0;
    this.raidTimer = AI_CONFIG.firstRaidDelay;
    this.raidWave = 0;
    this.elapsed = 0;
    this.defenseCooldown = 0;
  }

  update(dt: number, units: Unit[], buildings: Building[], playerFactionId: FactionId): void {
    this.elapsed += dt;
    this.decisionTimer -= dt;
    this.raidTimer -= dt;
    this.defenseCooldown = Math.max(0, this.defenseCooldown - dt);

    if (this.decisionTimer > 0) return;
    this.decisionTimer = AI_CONFIG.decisionInterval;

    const hq = this.buildingSystem.findHQ(this.factionId, buildings);
    if (!hq) return;

    const ownUnits = units.filter((u) => u.alive && u.factionId === this.factionId);
    const ownBuildings = buildings.filter((b) => b.alive && b.factionId === this.factionId);
    const workers = ownUnits.filter((u) => u.unitType === 'worker');
    const soldiers = ownUnits.filter((u) => u.unitType === 'soldier');
    const scouts = ownUnits.filter((u) => u.unitType === 'scout');

    // 1. Keep workers gathering or building unfinished structures
    this.manageWorkers(workers, ownBuildings, hq);

    // 2. Defend colony if player units are near AI HQ
    this.manageDefense(soldiers, scouts, units, hq, playerFactionId);

    // 3. Construct base upgrades & defense walls facing player
    this.manageConstruction(workers, ownBuildings, buildings, hq);

    // 4. Train units from HQ and Nurseries
    this.manageProduction(ownBuildings, units, buildings, workers.length, soldiers.length, scouts.length);

    // 5. Launch periodic raiding squads
    if (this.raidTimer <= 0) {
      this.launchRaid(soldiers, scouts, buildings, playerFactionId);
    }
  }

  private manageWorkers(workers: Unit[], ownBuildings: Building[], hq: Building): void {
    const unfinished = ownBuildings.find((b) => !b.isConstructed);
    if (unfinished) {
      const assigned = workers.filter((w) => w.state === 'building' && w.targetBuildingId === unfinished.id);
      if (assigned.length < 2) {
        const helper = workers.find((w) => w.state === 'idle' || w.state === 'gathering');
        if (helper) helper.orderBuild(unfinished.id);
      }
    }

    const stock = this.resourceSystem.getStockpile(this.factionId);
    const priorityOrder: ResourceType[] = (['food', 'material', 'water'] as ResourceType[]).sort(
      (a, b) => stock[a] - stock[b],
    );

    for (const w of workers) {
      if (w.state !== 'idle') continue;
      // Pick the resource type we have the least of
      let targetNode = null;
      for (const rType of priorityOrder) {
        const candidate = this.resourceSystem.findNearestNode(hq.x, hq.y, rType);
        if (candidate && dist(hq.x, hq.y, candidate.x, candidate.y) < 1100) {
          targetNode = candidate;
          break;
        }
      }
      if (!targetNode) {
        targetNode = this.resourceSystem.findNearestNode(w.x, w.y);
      }
      if (targetNode) {
        w.orderGather(targetNode.id);
      }
    }
  }

  private manageDefense(
    soldiers: Unit[],
    scouts: Unit[],
    allUnits: Unit[],
    hq: Building,
    playerFactionId: FactionId,
  ): void {
    const threats = allUnits.filter(
      (u) =>
        u.alive &&
        u.factionId === playerFactionId &&
        dist(u.x, u.y, hq.x, hq.y) < AI_CONFIG.defenseRadius,
    );
    if (threats.length === 0 || this.defenseCooldown > 0) return;

    const primary = threats[0];
    const defenders = [...soldiers, ...scouts].filter(
      (u) => dist(u.x, u.y, hq.x, hq.y) < 950 || !u.isRaider,
    );
    for (const d of defenders) {
      d.orderAttackUnit(primary.id);
    }
    this.defenseCooldown = 2.5;
  }

  private manageConstruction(workers: Unit[], ownBuildings: Building[], allBuildings: Building[], hq: Building): void {
    if (ownBuildings.some((b) => !b.isConstructed)) return; // One construction at a time
    if (workers.length === 0) return;

    const nurseries = ownBuildings.filter((b) => b.buildingType === 'nursery').length;
    const storages = ownBuildings.filter((b) => b.buildingType === 'storage').length;
    const walls = ownBuildings.filter((b) => b.buildingType === 'wall').length;

    const toPlayerAngle = Math.atan2(PLAYER_HQ_POS.y - hq.y, PLAYER_HQ_POS.x - hq.x);

    // Priority 1: Build a Nursery
    if (nurseries === 0 && this.elapsed >= AI_CONFIG.nurseryBuildDelay) {
      const placed = this.tryPlaceNearHQ(hq, 'nursery', allBuildings, toPlayerAngle + 1.35, 130);
      if (placed) {
        workers[0].orderBuild(placed.id);
        return;
      }
    }

    // Priority 2: Build Defense Walls in a tight arc facing the player colony
    if (walls < AI_CONFIG.maxWalls && this.elapsed >= AI_CONFIG.wallBuildDelay) {
      const spreadAngles = [-0.46, -0.16, 0.16, 0.46];
      const angle = toPlayerAngle + spreadAngles[walls % spreadAngles.length];
      const placed = this.tryPlaceNearHQ(hq, 'wall', allBuildings, angle, AI_CONFIG.wallBuildDistance, 0.18);
      if (placed) {
        workers[0].orderBuild(placed.id);
        return;
      }
    }

    // Priority 3: Build a Storage Pit
    if (storages === 0 && this.elapsed >= AI_CONFIG.storageBuildDelay) {
      const placed = this.tryPlaceNearHQ(hq, 'storage', allBuildings, toPlayerAngle - 1.35, 135);
      if (placed) {
        workers[0].orderBuild(placed.id);
        return;
      }
    }
  }

  private tryPlaceNearHQ(
    hq: Building,
    buildingType: 'nursery' | 'storage' | 'wall',
    buildings: Building[],
    baseAngle: number,
    baseRadius: number,
    maxAngleOffset = 1.05,
  ): Building | null {
    const offsets = [0, 0.2, -0.2, 0.45, -0.45, 0.75, -0.75, 1.05, -1.05].filter(
      (o) => Math.abs(o) <= maxAngleOffset + 0.01,
    );
    for (const off of offsets) {
      const x = hq.x + Math.cos(baseAngle + off) * baseRadius;
      const y = hq.y + Math.sin(baseAngle + off) * baseRadius;
      const placed = this.buildingSystem.placeBuilding(
        this.factionId,
        buildingType,
        x,
        y,
        buildings,
        this.resourceSystem.nodes,
        false,
      );
      if (placed) return placed;
    }
    return null;
  }

  private manageProduction(
    ownBuildings: Building[],
    allUnits: Unit[],
    allBuildings: Building[],
    workerCount: number,
    soldierCount: number,
    scoutCount: number,
  ): void {
    const producers = ownBuildings.filter((b) => b.isConstructed && b.def.trainableUnits.length > 0);
    for (const b of producers) {
      if (b.queue.length >= 2) continue;

      if (workerCount < AI_CONFIG.targetWorkers) {
        if (this.buildingSystem.queueUnit(b, 'worker', allUnits, allBuildings, false)) {
          workerCount += 1;
          continue;
        }
      }
      if (scoutCount < AI_CONFIG.maxScouts && Math.random() < 0.25) {
        if (this.buildingSystem.queueUnit(b, 'scout', allUnits, allBuildings, false)) {
          scoutCount += 1;
          continue;
        }
      }
      if (soldierCount < AI_CONFIG.maxSoldiers) {
        if (this.buildingSystem.queueUnit(b, 'soldier', allUnits, allBuildings, false)) {
          soldierCount += 1;
          continue;
        }
      }
      if (workerCount < AI_CONFIG.maxWorkers && Math.random() < 0.3) {
        this.buildingSystem.queueUnit(b, 'worker', allUnits, allBuildings, false);
      }
    }
  }

  private launchRaid(soldiers: Unit[], scouts: Unit[], buildings: Building[], playerFactionId: FactionId): void {
    const playerHQ = this.buildingSystem.findHQ(playerFactionId, buildings);
    if (!playerHQ) return;

    const minSquad = Math.min(8, AI_CONFIG.baseRaidSize + Math.floor(this.raidWave / 2));
    const available = [...soldiers, ...scouts].filter((u) => !u.isRaider || u.state === 'idle');

    if (available.length < minSquad) {
      // Wait a bit longer to gather a meaningful raid force
      this.raidTimer = 10;
      return;
    }

    // Send most of available combat force, leave 1-2 behind if possible
    const sendCount = available.length >= minSquad + 2 ? available.length - 1 : available.length;
    const squad = available.slice(0, sendCount);
    const offsets = computeFormationOffsets(squad.length, 32);

    squad.forEach((unit, idx) => {
      unit.isRaider = true;
      unit.orderMove(playerHQ.x + offsets[idx].x, playerHQ.y + offsets[idx].y, true);
    });

    this.raidWave += 1;
    this.raidTimer = Math.max(30, AI_CONFIG.raidInterval - this.raidWave * 2);

    this.events.onRaidAlert(`Termite Raid Wave ${this.raidWave} incoming!`);
    this.events.onSound('raid_alert');
    this.events.onMinimapPing(squad[0].x, squad[0].y, '#ef4444');
  }
}
