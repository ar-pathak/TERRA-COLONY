import { FACTIONS } from '../../config/factions';
import type { FactionId, GameEventBus, ResourceType } from '../../types/game';
import type { Building } from '../entities/Building';
import type { Unit } from '../entities/Unit';
import { dist } from '../utils/noise';
import type { BuildingSystem } from './BuildingSystem';
import type { ResourceSystem } from './ResourceSystem';
import { computeFormationOffsets } from './SelectionSystem';
import type { TechSystem } from './TechSystem';
import type { TerritorySystem } from './TerritorySystem';

/**
 * Personality-driven autonomous Colony AI for Termites, Red Fire Ants, and Spiders.
 * Supports true 4-faction free-for-all warfare (AI vs. AI and AI vs. Player)
 * with strictly paced Wave 1 raids (3-4 units at ~76-90s).
 */
export class ColonyAI {
  readonly factionId: FactionId;
  private resourceSystem: ResourceSystem;
  private buildingSystem: BuildingSystem;
  private events: GameEventBus;

  private decisionTimer = 1.2;
  private raidTimer: number;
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
    this.raidTimer = FACTIONS[factionId].ai.firstRaidDelay;
  }

  private techSystem: TechSystem | null = null;
  private territorySystem: TerritorySystem | null = null;
  private nextTechAttempt = 65;

  setTechSystem(techSystem: TechSystem): void {
    this.techSystem = techSystem;
  }

  setTerritorySystem(territorySystem: TerritorySystem): void {
    this.territorySystem = territorySystem;
  }

  reset(): void {
    this.decisionTimer = 1.0 + Math.random() * 0.8;
    this.raidTimer = FACTIONS[this.factionId].ai.firstRaidDelay;
    this.raidWave = 0;
    this.elapsed = 0;
    this.defenseCooldown = 0;
    this.nextTechAttempt = 65;
  }

  update(
    dt: number,
    units: Unit[],
    buildings: Building[],
    playerFactionId: FactionId,
    tryPlaceWebTrap: (unit: Unit) => void,
  ): void {
    this.elapsed += dt;
    this.decisionTimer -= dt;
    this.raidTimer -= dt;
    this.defenseCooldown = Math.max(0, this.defenseCooldown - dt);

    if (this.decisionTimer > 0) return;
    this.decisionTimer = 1.6;

    const hq = this.buildingSystem.findHQ(this.factionId, buildings);
    if (!hq) return;

    const ai = FACTIONS[this.factionId].ai;
    const ownUnits = units.filter((u) => u.alive && u.factionId === this.factionId);
    const ownBuildings = buildings.filter((b) => b.alive && b.factionId === this.factionId);
    const workers = ownUnits.filter((u) => u.unitType === 'worker');
    const soldiers = ownUnits.filter((u) => u.unitType === 'soldier');
    const scouts = ownUnits.filter((u) => u.unitType === 'scout');

    // 1. Workers gather balanced resources or construct blueprints
    this.manageWorkers(workers, ownBuildings, hq);

    // 2. Spiders occasionally spin Web Traps on approaches / near prey
    if (ai.usesWebTraps) {
      for (const u of [...soldiers, ...scouts]) {
        if (u.webPlaceCooldown <= 0 && (u.state === 'attacking' || u.state === 'chasing' || dist(u.x, u.y, hq.x, hq.y) < 380)) {
          tryPlaceWebTrap(u);
        }
      }
    }

    // 3. Defend HQ against ANY rival faction threat
    this.manageDefense(soldiers, scouts, units, hq);

    // 4. Distinct Queen Personalities for Construction (Termite double wall rings + Spitter Mounds!)
    this.manageConstruction(workers, ownBuildings, buildings, hq);

    // 5. Research 1–2 faction-appropriate techs over time
    if (this.techSystem && this.elapsed >= this.nextTechAttempt) {
      const preferred = ai.preferredTechs;
      for (const tid of preferred) {
        if (this.techSystem.research(this.factionId, tid, units, false)) {
          this.nextTechAttempt = this.elapsed + 75;
          break;
        }
      }
    }

    // 5b. Keep AI Queen upgraded slowly in mid/late game
    if (this.elapsed >= 120 && Math.random() < 0.08) {
      this.buildingSystem['queenSystem']?.upgradeQueen(this.factionId, false);
    }

    // 6. Train colony units up to personality caps
    this.manageProduction(ownBuildings, units, buildings, workers.length, soldiers.length, scouts.length);

    // 6. Launch strictly paced raiding squads toward rival colonies (or contested center!)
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
      let targetNode = null;
      for (const rType of priorityOrder) {
        const candidate = this.resourceSystem.findNearestNode(hq.x, hq.y, rType);
        if (candidate && dist(hq.x, hq.y, candidate.x, candidate.y) < 1100) {
          targetNode = candidate;
          break;
        }
      }
      if (!targetNode) targetNode = this.resourceSystem.findNearestNode(w.x, w.y);
      if (targetNode) w.orderGather(targetNode.id);
    }
  }

  private manageDefense(soldiers: Unit[], scouts: Unit[], allUnits: Unit[], hq: Building): void {
    const threats = allUnits.filter(
      (u) => u.alive && u.factionId !== this.factionId && dist(u.x, u.y, hq.x, hq.y) < 420,
    );
    if (threats.length === 0 || this.defenseCooldown > 0) return;

    const primary = threats[0];
    const defenders = [...soldiers, ...scouts].filter(
      (u) => !u.isRaider || dist(u.x, u.y, hq.x, hq.y) < 760,
    );
    for (const d of defenders) {
      d.orderAttackUnit(primary.id);
    }
    this.defenseCooldown = 2.6;
  }

  private manageConstruction(workers: Unit[], ownBuildings: Building[], allBuildings: Building[], hq: Building): void {
    if (ownBuildings.some((b) => !b.isConstructed) || workers.length === 0) return;

    const ai = FACTIONS[this.factionId].ai;
    const nurseries = ownBuildings.filter((b) => b.buildingType === 'nursery').length;
    const storages = ownBuildings.filter((b) => b.buildingType === 'storage').length;
    const walls = ownBuildings.filter((b) => b.buildingType === 'wall').length;
    const turrets = ownBuildings.filter((b) => b.buildingType === 'spitter_mound').length;

    const toCenterAngle = Math.atan2(3200 - hq.y, 3200 - hq.x);

    if (nurseries === 0 && this.elapsed >= ai.nurseryBuildDelay) {
      const placed = this.tryPlaceNearHQ(hq, 'nursery', allBuildings, toCenterAngle + 1.35, 130);
      if (placed) {
        workers[0].orderBuild(placed.id);
        return;
      }
    }

    // Termites & fortified AIs build Spitter Mounds behind their walls
    if (ai.maxTurrets && turrets < ai.maxTurrets && this.elapsed >= 52) {
      const turretAngle = toCenterAngle + (turrets % 2 === 0 ? -0.35 : 0.35);
      const placed = this.tryPlaceNearHQ(hq, 'spitter_mound', allBuildings, turretAngle, 128, 0.35);
      if (placed) {
        workers[0].orderBuild(placed.id);
        return;
      }
    }

    if (walls < ai.maxWalls && this.elapsed >= ai.wallBuildDelay) {
      const spreadAngles = [-0.54, -0.18, 0.18, 0.54];
      const ringRadius = ai.doubleWallRing && walls >= 4 ? 225 : 158;
      const angle = toCenterAngle + spreadAngles[walls % spreadAngles.length];
      const placed = this.tryPlaceNearHQ(hq, 'wall', allBuildings, angle, ringRadius, 0.22);
      if (placed) {
        workers[0].orderBuild(placed.id);
        return;
      }
    }

    if (storages === 0 && this.elapsed >= ai.storageBuildDelay) {
      const placed = this.tryPlaceNearHQ(hq, 'storage', allBuildings, toCenterAngle - 1.35, 135);
      if (placed) {
        workers[0].orderBuild(placed.id);
        return;
      }
    }
  }

  private tryPlaceNearHQ(
    hq: Building,
    buildingType: 'nursery' | 'storage' | 'wall' | 'spitter_mound',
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
    const ai = FACTIONS[this.factionId].ai;
    const producers = ownBuildings.filter((b) => b.isConstructed && b.def.trainableUnits.length > 0);
    for (const b of producers) {
      if (b.queue.length >= 2) continue;

      if (workerCount < ai.targetWorkers) {
        if (this.buildingSystem.queueUnit(b, 'worker', allUnits, allBuildings, false)) {
          workerCount += 1;
          continue;
        }
      }
      if (scoutCount < ai.maxScouts && Math.random() < 0.28) {
        if (this.buildingSystem.queueUnit(b, 'scout', allUnits, allBuildings, false)) {
          scoutCount += 1;
          continue;
        }
      }
      if (soldierCount < ai.maxSoldiers) {
        if (this.buildingSystem.queueUnit(b, 'soldier', allUnits, allBuildings, false)) {
          soldierCount += 1;
          continue;
        }
      }
      if (workerCount < ai.maxWorkers && Math.random() < 0.25) {
        this.buildingSystem.queueUnit(b, 'worker', allUnits, allBuildings, false);
      }
    }
  }

  private launchRaid(
    soldiers: Unit[],
    scouts: Unit[],
    buildings: Building[],
    playerFactionId: FactionId,
  ): void {
    const ai = FACTIONS[this.factionId].ai;
    const ownHQ = this.buildingSystem.findHQ(this.factionId, buildings);
    if (!ownHQ) return;

    const rivalHQs = buildings.filter((b) => b.alive && b.def.isHQ && b.factionId !== this.factionId);
    if (rivalHQs.length === 0) return;

    // Strictly cap Wave 1 raid size to 3–4 units, scaling gradually per wave!
    const exactSquadCap = Math.min(ai.maxRaidSize, ai.wave1Size + this.raidWave * ai.raidGrowthPerWave);
    const available = [...soldiers, ...scouts].filter((u) => !u.isRaider || u.state === 'idle');

    if (available.length < Math.min(3, exactSquadCap)) {
      this.raidTimer = 10;
      return;
    }

    const squad = available.slice(0, exactSquadCap);

    // Choose target: on Wave 1-2 strongly favor fighting over the contested center OR nearest AI rival,
    // creating organic AI vs AI battles right away while also threatening the player fairly!
    let targetX = 3200;
    let targetY = 3200;
    let targetIsPlayer = false;

    // Strongly prioritize contesting neutral/rival Territory Outposts in early/mid waves!
    const unownedFlags = this.territorySystem
      ? this.territorySystem.flags
          .filter((f) => f.ownerId !== this.factionId)
          .sort((a, b) => dist(ownHQ.x, ownHQ.y, a.x, a.y) - dist(ownHQ.x, ownHQ.y, b.x, b.y))
      : [];

    const roll = Math.random();
    if (ai.huntsWorkersAndAphids && this.territorySystem && roll < 0.45) {
      // Spider Matriarch / Fire Ant raiders hunt Aphid Grove & unguarded outposts!
      const aphidFlag = this.territorySystem.flags.find((f) => f.name === 'Aphid Grove' && f.ownerId !== this.factionId);
      if (aphidFlag) {
        targetX = aphidFlag.x;
        targetY = aphidFlag.y;
      }
    } else if (unownedFlags.length > 0 && (this.raidWave < 2 || roll < 0.55)) {
      const targetFlag = unownedFlags[0];
      targetX = targetFlag.x;
      targetY = targetFlag.y;
    } else if (this.raidWave === 0 && roll < 0.72) {
      targetX = 3200 + (Math.random() - 0.5) * 260;
      targetY = 3200 + (Math.random() - 0.5) * 260;
    } else {
      const sorted = [...rivalHQs].sort((a, b) => dist(ownHQ.x, ownHQ.y, a.x, a.y) - dist(ownHQ.x, ownHQ.y, b.x, b.y));
      const pick = sorted[Math.random() < 0.65 ? 0 : Math.min(sorted.length - 1, 1)];
      targetX = pick.x;
      targetY = pick.y;
      targetIsPlayer = pick.factionId === playerFactionId;
    }

    const offsets = computeFormationOffsets(squad.length, 32);
    squad.forEach((unit, idx) => {
      unit.isRaider = true;
      unit.orderMove(targetX + offsets[idx].x, targetY + offsets[idx].y, true);
    });

    this.raidWave += 1;
    this.raidTimer = Math.max(38, ai.raidInterval - this.raidWave * 1.5);

    if (targetIsPlayer) {
      this.events.onRaidAlert(`${FACTIONS[this.factionId].name} raid heading your way! (Wave ${this.raidWave})`);
      this.events.onSound('raid_alert');
      this.events.onMinimapPing(squad[0].x, squad[0].y, FACTIONS[this.factionId].palette.accent);
    }
  }
}
