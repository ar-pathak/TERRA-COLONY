import { MAP_CENTER } from '../../config/constants';
import { DIFFICULTY_CONFIGS, RAID_TYPE_LABELS } from '../../config/combatBalance';
import { FACTIONS } from '../../config/factions';
import type { DifficultyId, FactionId, GameEventBus, QueenEvolutionPath, RaidType, ResourceType } from '../../types/game';
import type { Building } from '../entities/Building';
import type { Unit } from '../entities/Unit';
import type { WorldBoss } from '../entities/WorldBoss';
import { dist } from '../utils/noise';
import type { BuildingSystem } from './BuildingSystem';
import type { ResourceSystem } from './ResourceSystem';
import { computeFormationOffsets } from './SelectionSystem';
import type { TechSystem } from './TechSystem';
import type { TerritorySystem } from './TerritorySystem';

/**
 * Situational Strategic Colony AI for Termites, Red Fire Ants, and Spiders.
 * Adapts to low food, base threats, stalled raids against Defense Walls,
 * injured World Bosses, weak rival colonies, and Queen Lv.2/Lv.3 unit rosters.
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
  private wallEncountered = false;
  private wallThreatMemoryTimer = 0;
  private difficulty: DifficultyId = 'normal';
  private knownPlayerBuildings = new Map<number, { x: number; y: number; isResource: boolean; isEntrance: boolean }>();

  setDifficulty(difficulty: DifficultyId): void {
    this.difficulty = difficulty;
  }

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
    this.wallEncountered = false;
    this.wallThreatMemoryTimer = 0;
    this.knownPlayerBuildings.clear();
  }

  update(
    dt: number,
    units: Unit[],
    buildings: Building[],
    playerFactionId: FactionId,
    tryPlaceWebTrap: (unit: Unit) => void,
    bosses: WorldBoss[] = [],
  ): void {
    this.elapsed += dt;
    this.decisionTimer -= dt;
    this.raidTimer -= dt;
    this.defenseCooldown = Math.max(0, this.defenseCooldown - dt);
    if (this.wallThreatMemoryTimer > 0) {
      this.wallThreatMemoryTimer = Math.max(0, this.wallThreatMemoryTimer - dt);
      if (this.wallThreatMemoryTimer === 0) this.wallEncountered = false;
    }

    if (this.decisionTimer > 0) return;
    this.decisionTimer = 1.6;

    const hq = this.buildingSystem.findHQ(this.factionId, buildings);
    if (!hq) return;

    const ai = FACTIONS[this.factionId].ai;
    const stock = this.resourceSystem.getStockpile(this.factionId);
    const lowFood = stock.food < 45;
    const underHeavyThreat =
      hq.hp < hq.maxHp * 0.78 ||
      units.some((u) => u.alive && u.factionId !== this.factionId && dist(u.x, u.y, hq.x, hq.y) < 480);

    const ownUnits = units.filter((u) => u.alive && u.factionId === this.factionId);
    const ownBuildings = buildings.filter((b) => b.alive && b.factionId === this.factionId);
    const workers = ownUnits.filter((u) => u.unitType === 'worker');
    const soldiers = ownUnits.filter((u) => u.unitType === 'soldier');
    const archers = ownUnits.filter((u) => u.unitType === 'archer');
    const tanks = ownUnits.filter((u) => u.unitType === 'tank');
    const assassins = ownUnits.filter((u) => u.unitType === 'assassin');
    const siege = ownUnits.filter((u) => u.unitType === 'siege_beetle');
    const spitters = ownUnits.filter((u) => u.unitType === 'spitter');
    const guards = ownUnits.filter((u) => u.unitType === 'royal_guard');
    const medics = ownUnits.filter((u) => u.unitType === 'medic');
    const bombers = ownUnits.filter((u) => u.unitType === 'bomber');
    const scouts = ownUnits.filter((u) => u.unitType === 'scout');
    const combatUnits = [...soldiers, ...archers, ...tanks, ...assassins, ...siege, ...spitters, ...guards, ...bombers, ...medics, ...scouts];

    // Non-omniscient scouting memory: record ONLY player buildings seen by own units!
    for (const u of ownUnits) {
      for (const b of buildings) {
        if (!b.alive || b.factionId !== playerFactionId) continue;
        if (dist(u.x, u.y, b.x, b.y) <= u.def.visionRange + 40) {
          this.knownPlayerBuildings.set(b.id, {
            x: b.x,
            y: b.y,
            isResource:
              b.buildingType === 'storage' ||
              b.buildingType === 'food_storage' ||
              b.buildingType === 'material_storage' ||
              b.buildingType === 'water_collector' ||
              b.buildingType === 'resource_processor',
            isEntrance:
              b.buildingType === 'hq' ||
              b.buildingType === 'main_entrance' ||
              b.buildingType === 'tunnel_entrance',
          });
        }
      }
    }
    // Prune destroyed remembered buildings
    for (const id of Array.from(this.knownPlayerBuildings.keys())) {
      if (!buildings.some((b) => b.alive && b.id === id)) this.knownPlayerBuildings.delete(id);
    }

    // Retreat critically damaged non-bomber AI raiders back toward HQ!
    for (const u of combatUnits) {
      if (u.unitType === 'bomber' || u.isRetreating) continue;
      if (u.hp < u.maxHp * 0.2 && dist(u.x, u.y, hq.x, hq.y) > 220) {
        u.isRaider = false;
        u.orderRetreat(hq.x, hq.y);
      }
    }

    // Detect if any raiding unit is stalled attacking an enemy Defense Wall (anti-wall adaptation!)
    for (const u of combatUnits) {
      if (u.targetEnemyBuildingId !== null) {
        const tb = buildings.find((b) => b.alive && b.id === u.targetEnemyBuildingId);
        if (
          tb &&
          (tb.buildingType === 'wall' ||
            tb.buildingType === 'soil_wall' ||
            tb.buildingType === 'wooden_wall' ||
            tb.buildingType === 'stone_wall')
        ) {
          this.wallEncountered = true;
          this.wallThreatMemoryTimer = 95;
          break;
        }
      }
    }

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

    // 3. Defend HQ (recall raiders within 1400px when under heavy threat!)
    this.manageDefense(combatUnits, units, hq, underHeavyThreat);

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

    // 5b. Keep AI Queen upgraded slowly in mid/late game & pick faction-fitting Evolution Path
    if (this.elapsed >= 100 && Math.random() < 0.1) {
      this.buildingSystem.tryUpgradeQueen(this.factionId, false);
    }
    const qLevel = this.buildingSystem.getQueenLevel(this.factionId);
    if (qLevel >= 2) {
      const evoByFaction: Record<FactionId, QueenEvolutionPath> = {
        black_ants: 'economic',
        termites: 'defensive',
        red_fire_ants: 'military',
        spiders: 'biological',
      };
      this.buildingSystem.tryChooseQueenEvolution(this.factionId, evoByFaction[this.factionId], false, buildings);
    }

    // 6. Situational unit production (late-game roster + low-food worker boost + anti-wall Bombers/Spitters)
    this.manageProduction(
      ownBuildings,
      units,
      buildings,
      qLevel,
      lowFood,
      workers.length,
      soldiers.length,
      scouts.length,
      spitters.length,
      guards.length,
      medics.length,
      bombers.length,
    );

    // 7. Situational Raiding / Opportunistic Objectives
    if (this.raidTimer <= 0 && !underHeavyThreat) {
      if (lowFood) {
        // Pause offensive HQ raids during famine — capture nearest Food/Aphid outpost instead!
        this.launchFoodOutpostCapture(combatUnits, hq);
      } else {
        this.launchRaid(combatUnits, units, buildings, bosses, playerFactionId);
      }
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

  private manageDefense(combatUnits: Unit[], allUnits: Unit[], hq: Building, recallFar = false): void {
    const threatRange = recallFar ? 500 : 420;
    const threats = allUnits.filter(
      (u) => u.alive && u.factionId !== this.factionId && dist(u.x, u.y, hq.x, hq.y) < threatRange,
    );
    if (threats.length === 0 || this.defenseCooldown > 0) return;

    const primary = threats[0];
    const maxRecall = recallFar ? 1400 : 760;
    const defenders = combatUnits.filter(
      (u) => u.unitType !== 'medic' && (!u.isRaider || dist(u.x, u.y, hq.x, hq.y) < maxRecall),
    );
    for (const d of defenders) {
      d.isRaider = false;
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

    const toCenterAngle = Math.atan2(MAP_CENTER.y - hq.y, MAP_CENTER.x - hq.x);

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
    qLevel: number,
    lowFood: boolean,
    workerCount: number,
    soldierCount: number,
    scoutCount: number,
    spitterCount: number,
    guardCount: number,
    medicCount: number,
    bomberCount: number,
  ): void {
    const ai = FACTIONS[this.factionId].ai;
    const producers = ownBuildings.filter((b) => b.isConstructed && b.def.trainableUnits.length > 0);
    const bomberCap = this.wallEncountered ? 3 : 2;
    const desiredWorkers = lowFood ? ai.maxWorkers + 1 : ai.targetWorkers;

    for (const b of producers) {
      if (b.queue.length >= 2) continue;

      if (workerCount < desiredWorkers) {
        if (this.buildingSystem.queueUnit(b, 'worker', allUnits, allBuildings, false)) {
          workerCount += 1;
          continue;
        }
      }
      // Anti-wall adaptation: prioritize Bombers & Acid Spitters when stalled by Defense Walls
      if (qLevel >= 2 && this.wallEncountered && bomberCount < bomberCap) {
        if (this.buildingSystem.queueUnit(b, 'bomber', allUnits, allBuildings, false)) {
          bomberCount += 1;
          continue;
        }
      }
      if (qLevel >= 2 && this.wallEncountered && Math.random() < 0.32) {
        if (this.buildingSystem.queueUnit(b, 'siege_beetle', allUnits, allBuildings, false)) {
          continue;
        }
      }
      if (Math.random() < 0.25 && soldierCount >= 2) {
        if (this.buildingSystem.queueUnit(b, 'archer', allUnits, allBuildings, false)) {
          continue;
        }
      }
      if (qLevel >= 2 && Math.random() < 0.2) {
        if (this.buildingSystem.queueUnit(b, 'assassin', allUnits, allBuildings, false)) {
          continue;
        }
      }
      if (qLevel >= 2 && Math.random() < 0.22) {
        if (this.buildingSystem.queueUnit(b, 'tank', allUnits, allBuildings, false)) {
          continue;
        }
      }
      if (qLevel >= 2 && spitterCount < 3 && Math.random() < (this.wallEncountered ? 0.55 : 0.35)) {
        if (this.buildingSystem.queueUnit(b, 'spitter', allUnits, allBuildings, false)) {
          spitterCount += 1;
          continue;
        }
      }
      if (qLevel >= 3 && guardCount < 2 && Math.random() < 0.3) {
        if (this.buildingSystem.queueUnit(b, 'royal_guard', allUnits, allBuildings, false)) {
          guardCount += 1;
          continue;
        }
      }
      if (qLevel >= 2 && medicCount < 2 && soldierCount >= 3 && Math.random() < 0.28) {
        if (this.buildingSystem.queueUnit(b, 'medic', allUnits, allBuildings, false)) {
          medicCount += 1;
          continue;
        }
      }
      if (qLevel >= 2 && bomberCount < 1 && Math.random() < 0.24) {
        if (this.buildingSystem.queueUnit(b, 'bomber', allUnits, allBuildings, false)) {
          bomberCount += 1;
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

  private launchFoodOutpostCapture(combatUnits: Unit[], ownHQ: Building): void {
    const foodFlag = this.territorySystem?.flags
      .filter((f) => f.ownerId !== this.factionId && (f.passiveTrickle.food > 0 || f.name === 'Aphid Grove'))
      .sort((a, b) => dist(ownHQ.x, ownHQ.y, a.x, a.y) - dist(ownHQ.x, ownHQ.y, b.x, b.y))[0];
    if (!foodFlag) {
      this.raidTimer = 14;
      return;
    }
    const available = combatUnits.filter((u) => !u.isRaider || u.state === 'idle').slice(0, 4);
    if (available.length === 0) {
      this.raidTimer = 12;
      return;
    }
    const offsets = computeFormationOffsets(available.length, 30);
    available.forEach((u, i) => {
      u.isRaider = true;
      u.orderMove(foodFlag.x + offsets[i].x, foodFlag.y + offsets[i].y, true);
    });
    this.raidTimer = 26;
  }

  private launchRaid(
    combatUnits: Unit[],
    allUnits: Unit[],
    buildings: Building[],
    bosses: WorldBoss[],
    playerFactionId: FactionId,
  ): void {
    const ai = FACTIONS[this.factionId].ai;
    const ownHQ = this.buildingSystem.findHQ(this.factionId, buildings);
    if (!ownHQ) return;

    const rivalHQs = buildings.filter((b) => b.alive && b.def.isHQ && b.factionId !== this.factionId);
    if (rivalHQs.length === 0) return;

    const diff = DIFFICULTY_CONFIGS[this.difficulty];
    const exactSquadCap = Math.min(
      Math.round(ai.maxRaidSize * diff.raidSizeMult),
      Math.round((ai.wave1Size + this.raidWave * ai.raidGrowthPerWave) * diff.raidSizeMult),
    );
    const available = combatUnits.filter((u) => !u.isRaider || u.state === 'idle');

    if (available.length < Math.min(3, exactSquadCap)) {
      this.raidTimer = 10;
      return;
    }

    // Choose one of the 5 Strategic Raid Types based on wave, wall knowledge & scouting!
    const knownList = Array.from(this.knownPlayerBuildings.values());
    const knownResource = knownList.find((k) => k.isResource);
    const knownEntrance = knownList.find((k) => k.isEntrance);
    const raidPool: RaidType[] = this.wallEncountered
      ? ['siege_attack', 'heavy_assault', 'underground_invasion']
      : this.raidWave <= 1
        ? ['worker_raid', 'small_invasion']
        : ['worker_raid', 'small_invasion', 'heavy_assault', 'siege_attack', 'underground_invasion'];
    const chosenRaidType = raidPool[Math.floor(Math.random() * raidPool.length)];

    const squad = available.slice(0, exactSquadCap);
    let targetX = MAP_CENTER.x;
    let targetY = MAP_CENTER.y;
    let targetIsPlayer = false;

    // Opportunistic Boss snipe: if Giant Stag Beetle is wounded (<50% HP), rush to steal Trophy + Protein!
    const woundedBoss = bosses.find((b) => b.alive && b.bossType === 'stag_beetle' && b.hp < b.maxHp * 0.5);
    const unownedFlags = this.territorySystem
      ? this.territorySystem.flags
          .filter((f) => f.ownerId !== this.factionId)
          .sort((a, b) => dist(ownHQ.x, ownHQ.y, a.x, a.y) - dist(ownHQ.x, ownHQ.y, b.x, b.y))
      : [];

    // Check for weak rival colony (low unit count <= 4)
    const weakRivalHQ = rivalHQs.find((hq) => {
      const count = allUnits.filter((u) => u.alive && u.factionId === hq.factionId).length;
      return count <= 4;
    });

    const roll = Math.random();
    if (woundedBoss) {
      const offsets = computeFormationOffsets(squad.length, 30);
      squad.forEach((unit, idx) => {
        unit.isRaider = true;
        if (unit.unitType === 'medic') {
          unit.orderMove(woundedBoss.x + offsets[idx].x, woundedBoss.y + offsets[idx].y, false);
        } else {
          unit.orderAttackBoss(woundedBoss.id);
        }
      });
      this.raidWave += 1;
      this.raidTimer = Math.max(36, (ai.raidInterval - this.raidWave * 1.5) * diff.aiRaidIntervalMult);
      return;
    } else if (chosenRaidType === 'worker_raid' && knownResource) {
      targetX = knownResource.x;
      targetY = knownResource.y;
      targetIsPlayer = true;
    } else if (chosenRaidType === 'underground_invasion' && knownEntrance) {
      targetX = knownEntrance.x;
      targetY = knownEntrance.y;
      targetIsPlayer = true;
    } else if (weakRivalHQ && roll < 0.6) {
      targetX = weakRivalHQ.x;
      targetY = weakRivalHQ.y;
      targetIsPlayer = weakRivalHQ.factionId === playerFactionId;
    } else if (ai.huntsWorkersAndAphids && this.territorySystem && roll < 0.45) {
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
      targetX = MAP_CENTER.x + (Math.random() - 0.5) * 320;
      targetY = MAP_CENTER.y + (Math.random() - 0.5) * 320;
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
      unit.orderMove(targetX + offsets[idx].x, targetY + offsets[idx].y, unit.unitType !== 'medic');
    });

    this.raidWave += 1;
    this.raidTimer = Math.max(36, (ai.raidInterval - this.raidWave * 1.5) * diff.aiRaidIntervalMult);

    if (targetIsPlayer) {
      this.events.onRaidAlert(
        `${FACTIONS[this.factionId].name} ${RAID_TYPE_LABELS[chosenRaidType]} incoming! (Wave ${this.raidWave})`,
      );
      this.events.onSound('raid_alert');
      this.events.onMinimapPing(squad[0].x, squad[0].y, FACTIONS[this.factionId].palette.accent);
    }
  }
}
