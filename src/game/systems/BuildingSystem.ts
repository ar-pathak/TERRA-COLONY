import { isWallBuildingType, WALL_EQUIPMENT_CATALOG } from '../../config/fortifications';
import { MAP_HEIGHT, MAP_WIDTH } from '../../config/constants';
import { FACTIONS } from '../../config/factions';
import type { BuildingType, FactionId, GameEventBus, ResourceBundle, UnitType, WallEquipmentType } from '../../types/game';
import { Building } from '../entities/Building';
import type { ResourceNode } from '../entities/ResourceNode';
import type { Unit } from '../entities/Unit';
import { dist } from '../utils/noise';
import type { ResourceSystem } from './ResourceSystem';
import type { QueenSystem } from './QueenSystem';

/**
 * Handles building placement validation, blueprint creation, construction completion,
 * population/nursery bonuses, and unit production queues.
 */
export class BuildingSystem {
  private nextId: () => number;
  private events: GameEventBus;
  private resourceSystem: ResourceSystem;
  private queenSystem: QueenSystem | null = null;
  private getExtraStorageBonus: ((fid: FactionId) => ResourceBundle) | null = null;
  private playerBuildingsBuilt = 0;
  private playerUnitsTrained = 0;

  setQueenSystem(queenSystem: QueenSystem): void {
    this.queenSystem = queenSystem;
  }

  setExtraStorageBonusProvider(fn: (fid: FactionId) => ResourceBundle): void {
    this.getExtraStorageBonus = fn;
  }

  constructor(nextId: () => number, events: GameEventBus, resourceSystem: ResourceSystem) {
    this.nextId = nextId;
    this.events = events;
    this.resourceSystem = resourceSystem;
  }

  reset(): void {
    this.playerBuildingsBuilt = 0;
    this.playerUnitsTrained = 0;
  }

  getPlayerBuildingsBuilt(): number {
    return this.playerBuildingsBuilt;
  }

  getPlayerUnitsTrained(): number {
    return this.playerUnitsTrained;
  }

  getPopulationInfo(factionId: FactionId, units: Unit[], buildings: Building[]): { used: number; max: number } {
    let used = 0;
    for (const u of units) {
      if (u.alive && u.factionId === factionId) used += u.def.populationCost;
    }
    let max = 0;
    for (const b of buildings) {
      if (b.alive && b.factionId === factionId) {
        if (b.isConstructed || b.def.isHQ) {
          max += b.def.populationBonus;
        }
        // Account for queued units reserving population slot
        used += b.queue.length;
      }
    }
    return { used, max };
  }

  getTrainSpeedMultiplier(factionId: FactionId, buildings: Building[], techTrainSpeedBonus = 0): number {
    let bonus = techTrainSpeedBonus;
    for (const b of buildings) {
      if (b.alive && b.isConstructed && b.factionId === factionId) {
        bonus += b.def.trainSpeedBonus;
      }
    }
    return 1 + bonus;
  }

  getNurseryCount(factionId: FactionId, buildings: Building[]): number {
    let count = 0;
    for (const b of buildings) {
      if (b.alive && b.isConstructed && b.factionId === factionId && b.buildingType === 'nursery') {
        count += 1;
      }
    }
    return count;
  }

  canPlaceBuilding(
    factionId: FactionId,
    buildingType: BuildingType,
    x: number,
    y: number,
    buildings: Building[],
    nodes: ResourceNode[],
    ignoreResourceCheck = false,
  ): { valid: boolean; reason?: string } {
    const def = FACTIONS[factionId].buildings[buildingType];
    if (!ignoreResourceCheck && !this.resourceSystem.canAfford(factionId, def.cost)) {
      return { valid: false, reason: 'Not enough resources' };
    }

    const pad = def.radius + 20;
    if (x < pad || x > MAP_WIDTH - pad || y < pad || y > MAP_HEIGHT - pad) {
      return { valid: false, reason: 'Out of map bounds' };
    }

    const isWallType = (t: BuildingType) => isWallBuildingType(t);

    // Check overlap with existing buildings
    for (const b of buildings) {
      if (!b.alive) continue;
      const minSpacing = b.radius + def.radius + (isWallType(buildingType) && isWallType(b.buildingType) ? 2 : 14);
      if (dist(x, y, b.x, b.y) < minSpacing) {
        return { valid: false, reason: 'Blocked by building' };
      }
    }

    // Check overlap with resource nodes
    for (const n of nodes) {
      if (n.depleted) continue;
      if (dist(x, y, n.x, n.y) < n.radius + def.radius + 12) {
        return { valid: false, reason: 'Too close to resource node' };
      }
    }

    return { valid: true };
  }

  placeBuilding(
    factionId: FactionId,
    buildingType: BuildingType,
    x: number,
    y: number,
    buildings: Building[],
    nodes: ResourceNode[],
    isPlayer: boolean,
    rotation = 0,
  ): Building | null {
    const check = this.canPlaceBuilding(factionId, buildingType, x, y, buildings, nodes);
    if (!check.valid) {
      if (isPlayer) {
        this.events.onSound('error');
        this.events.onFloatingText({
          x,
          y: y - 28,
          text: check.reason ?? 'Cannot build here',
          color: '#f87171',
          size: 13,
          vy: -22,
          duration: 0.9,
        });
      }
      return null;
    }

    const def = FACTIONS[factionId].buildings[buildingType];
    if (!this.resourceSystem.spend(factionId, def.cost)) return null;

    const building = new Building(this.nextId(), factionId, buildingType, x, y, false, rotation);
    const hpMult = this.queenSystem?.getEvolutionModifiers(factionId).buildingHpMult ?? 1;
    if (hpMult !== 1) {
      building.applyEvolutionHpBonus(hpMult);
    }
    buildings.push(building);

    if (isPlayer) {
      this.events.onSound('build_start');
    }
    return building;
  }

  getUnitEffectiveCost(factionId: FactionId, unitType: UnitType): ResourceBundle {
    const base = FACTIONS[factionId].units[unitType].cost;
    const evo = this.queenSystem?.getEvolutionModifiers(factionId);
    const mult =
      unitType === 'medic'
        ? (evo?.medicCostMult ?? 1)
        : unitType === 'bomber'
          ? (evo?.bomberCostMult ?? 1)
          : 1;
    if (mult === 1) return { ...base };
    return {
      food: Math.round(base.food * mult),
      material: Math.round(base.material * mult),
      water: Math.round(base.water * mult),
    };
  }

  getQueenLevel(factionId: FactionId): number {
    return this.queenSystem?.getState(factionId).level ?? 1;
  }

  tryUpgradeQueen(factionId: FactionId, isPlayer: boolean): boolean {
    return this.queenSystem?.upgradeQueen(factionId, isPlayer) ?? false;
  }

  tryChooseQueenEvolution(
    factionId: FactionId,
    path: 'military' | 'economic' | 'defensive' | 'biological',
    isPlayer: boolean,
    buildings: Building[] = [],
  ): boolean {
    const ok = this.queenSystem?.chooseEvolution(factionId, path, isPlayer) ?? false;
    if (!ok || !this.queenSystem) return ok;
    const evo = this.queenSystem.getEvolutionModifiers(factionId);
    if (evo.buildingHpMult !== 1) {
      for (const b of buildings) {
        if (b.alive && b.factionId === factionId) b.applyEvolutionHpBonus(evo.buildingHpMult);
      }
    }
    if (evo.storageCapMult !== 1) {
      const extra = this.getExtraStorageBonus ? this.getExtraStorageBonus(factionId) : undefined;
      this.resourceSystem.recomputeCaps(factionId, buildings, evo.storageCapMult, extra);
    }
    return true;
  }

  onBuildingCompleted(building: Building, buildings: Building[], isPlayer: boolean): void {
    const capMult = this.queenSystem?.getEvolutionModifiers(building.factionId).storageCapMult ?? 1;
    const extra = this.getExtraStorageBonus ? this.getExtraStorageBonus(building.factionId) : undefined;
    this.resourceSystem.recomputeCaps(building.factionId, buildings, capMult, extra);
    if (isPlayer) {
      this.playerBuildingsBuilt += 1;
      this.events.onSound('build_complete');
      this.events.onFloatingText({
        x: building.x,
        y: building.y - building.radius - 10,
        text: `${building.def.name} Ready!`,
        color: '#86efac',
        size: 14,
        vy: -28,
        duration: 1.25,
      });
    }
  }

  queueUnit(
    building: Building,
    unitType: UnitType,
    units: Unit[],
    buildings: Building[],
    isPlayer: boolean,
  ): boolean {
    if (!building.canTrain(unitType)) {
      if (isPlayer) this.events.onSound('error');
      return false;
    }
    const pop = this.getPopulationInfo(building.factionId, units, buildings);
    if (pop.used >= pop.max) {
      if (isPlayer) {
        this.events.onSound('error');
        this.events.onFloatingText({
          x: building.x,
          y: building.y - building.radius - 12,
          text: 'Pop Cap Full (Build Nursery)',
          color: '#fb923c',
          size: 12,
          vy: -24,
          duration: 1.1,
        });
      }
      return false;
    }
    if (this.queenSystem && this.queenSystem.getState(building.factionId).eggs <= 0) {
      if (isPlayer) {
        this.events.onSound('error');
        this.events.onFloatingText({
          x: building.x,
          y: building.y - building.radius - 12,
          text: 'No Eggs! Wait for Queen',
          color: '#fde68a',
          size: 12,
          vy: -24,
          duration: 1.1,
        });
      }
      return false;
    }
    const cost = this.getUnitEffectiveCost(building.factionId, unitType);
    if (!this.resourceSystem.spend(building.factionId, cost)) {
      if (isPlayer) {
        this.events.onSound('error');
        this.events.onFloatingText({
          x: building.x,
          y: building.y - building.radius - 12,
          text: 'Insufficient Resources',
          color: '#f87171',
          size: 12,
          vy: -22,
          duration: 0.9,
        });
      }
      return false;
    }

    if (this.queenSystem) {
      this.queenSystem.consumeEgg(building.factionId);
    }

    const ok = building.enqueueUnit(unitType);
    if (ok && isPlayer) {
      this.events.onSound('select');
    } else if (!ok) {
      this.resourceSystem.refund(building.factionId, cost);
      this.queenSystem?.refundEgg(building.factionId);
    }
    return ok;
  }

  cancelQueueItem(building: Building, index: number): boolean {
    if (index < 0 || index >= building.queue.length) return false;
    const [removed] = building.queue.splice(index, 1);
    const cost = this.getUnitEffectiveCost(building.factionId, removed.unitType);
    this.resourceSystem.refund(building.factionId, cost);
    this.queenSystem?.refundEgg(building.factionId);
    return true;
  }

  updateQueues(
    dt: number,
    buildings: Building[],
    spawnUnit: (factionId: FactionId, unitType: UnitType, x: number, y: number, rallyX: number, rallyY: number) => Unit,
    playerFactionId: FactionId,
    getTechTrainBonus: (factionId: FactionId) => number,
  ): void {
    const trainMultCache = new Map<FactionId, number>();

    for (const b of buildings) {
      if (!b.alive || !b.isConstructed || b.queue.length === 0) continue;

      let mult = trainMultCache.get(b.factionId);
      if (mult === undefined) {
        mult = this.getTrainSpeedMultiplier(b.factionId, buildings, getTechTrainBonus(b.factionId));
        trainMultCache.set(b.factionId, mult);
      }

      const item = b.queue[0];
      item.elapsed += dt * mult;
      if (item.elapsed >= item.duration) {
        b.queue.shift();
        const angle = Math.atan2(b.rallyPoint.y - b.y, b.rallyPoint.x - b.x) + (Math.random() - 0.5) * 0.45;
        const spawnX = b.x + Math.cos(angle) * (b.radius + 18);
        const spawnY = b.y + Math.sin(angle) * (b.radius + 18);
        spawnUnit(b.factionId, item.unitType, spawnX, spawnY, b.rallyPoint.x, b.rallyPoint.y);

        if (b.factionId === playerFactionId) {
          this.playerUnitsTrained += 1;
          this.events.onSound('train_complete');
        }
      }
    }
  }

  upgradeBuilding(building: Building, buildings: Building[], isPlayer: boolean): boolean {
    if (!building.alive || !building.isConstructed || building.level >= building.maxLevel) return false;
    const cost = building.upgradeCost;
    if (!this.resourceSystem.spend(building.factionId, cost)) {
      if (isPlayer) this.events.onSound('error');
      return false;
    }
    building.upgrade();
    this.onBuildingCompleted(building, buildings, false);
    if (isPlayer) {
      this.events.onSound('levelup');
      this.events.onFloatingText({
        x: building.x,
        y: building.y - building.radius - 12,
        text: `${building.def.name} Lv.${building.level}!`,
        color: '#fde047',
        size: 13,
        vy: -28,
        duration: 1.1,
      });
    }
    return true;
  }

  repairBuilding(building: Building, isPlayer: boolean): boolean {
    if (!building.alive || !building.isConstructed || building.hp >= building.maxHp) return false;
    const matCost = building.repairCost;
    if (!this.resourceSystem.spend(building.factionId, { food: 0, material: matCost, water: 0 })) {
      if (isPlayer) this.events.onSound('error');
      return false;
    }
    building.repairFull();
    if (isPlayer) {
      this.events.onSound('build_complete');
      this.events.onFloatingText({
        x: building.x,
        y: building.y - building.radius - 10,
        text: 'Repaired!',
        color: '#86efac',
        size: 12,
        vy: -24,
        duration: 0.9,
      });
    }
    return true;
  }

  /**
   * Computes seamless 4-bit cardinal neighbor auto-tiling bitmasks (N=1, E=2, S=4, W=8)
   * across all walls & gates belonging to each faction so walls join seamlessly.
   */
  recomputeWallMasks(buildings: Building[]): void {
    const walls = buildings.filter((b) => b.alive && isWallBuildingType(b.buildingType));
    for (const w of walls) {
      let mask = 0;
      for (const other of walls) {
        if (other.id === w.id || other.factionId !== w.factionId) continue;
        const dx = other.x - w.x;
        const dy = other.y - w.y;
        const d = Math.hypot(dx, dy);
        if (d > w.radius + other.radius + 38) continue;
        if (Math.abs(dy) >= Math.abs(dx)) {
          if (dy < 0) mask |= 1; // North
          else mask |= 4; // South
        } else {
          if (dx > 0) mask |= 2; // East
          else mask |= 8; // West
        }
      }
      w.wallMask = mask;
    }
  }

  mountWallEquipment(building: Building, equipType: WallEquipmentType, isPlayer: boolean): boolean {
    if (!building.alive || !building.isConstructed || !isWallBuildingType(building.buildingType)) return false;
    const def = WALL_EQUIPMENT_CATALOG[equipType];
    if (!this.resourceSystem.spend(building.factionId, def.cost)) {
      if (isPlayer) this.events.onSound('error');
      return false;
    }
    building.mountedEquipment = equipType;
    building.equipmentLevel = 1;
    building.equipmentCooldown = 0;
    if (isPlayer) {
      this.events.onSound('build_complete');
      this.events.onFloatingText({
        x: building.x,
        y: building.y - building.radius - 10,
        text: `${def.shortName} Mounted!`,
        color: def.color,
        size: 12,
        vy: -24,
        duration: 1.0,
      });
    }
    return true;
  }

  demolishBuilding(building: Building, isPlayer: boolean): boolean {
    if (!building.alive || building.def.isHQ) return false;
    building.alive = false;
    const refund = {
      food: Math.round(building.def.cost.food * 0.5),
      material: Math.round(building.def.cost.material * 0.5),
      water: Math.round(building.def.cost.water * 0.5),
    };
    this.resourceSystem.refund(building.factionId, refund);
    if (isPlayer) {
      this.events.onSound('command');
      this.events.onFloatingText({
        x: building.x,
        y: building.y - 12,
        text: `Demolished (+${refund.material}M)`,
        color: '#fdba74',
        size: 12,
        vy: -24,
        duration: 1.0,
      });
    }
    return true;
  }

  findNearestDropoff(factionId: FactionId, x: number, y: number, buildings: Building[]): Building | null {
    let best: Building | null = null;
    let bestD = Infinity;
    for (const b of buildings) {
      if (!b.alive || !b.isConstructed || b.factionId !== factionId) continue;
      const isDropoff =
        b.buildingType === 'hq' ||
        b.buildingType === 'storage' ||
        b.buildingType === 'food_storage' ||
        b.buildingType === 'material_storage' ||
        b.buildingType === 'resource_processor' ||
        b.buildingType === 'main_entrance' ||
        b.buildingType === 'tunnel_entrance';
      if (!isDropoff) continue;
      const d = dist(x, y, b.x, b.y) - b.radius;
      if (d < bestD) {
        bestD = d;
        best = b;
      }
    }
    return best;
  }

  findHQ(factionId: FactionId, buildings: Building[]): Building | null {
    return buildings.find((b) => b.alive && b.factionId === factionId && b.def.isHQ) ?? null;
  }
}
