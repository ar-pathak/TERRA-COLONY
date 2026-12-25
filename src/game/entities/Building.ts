import { COMBAT_BALANCE } from '../../config/combatBalance';
import { getBuildingUpgradeCost } from '../../config/buildings';
import { MAP_CENTER, MAX_BUILD_QUEUE } from '../../config/constants';
import { FACTIONS } from '../../config/factions';
import type {
  BiomeEffectModifiers,
  BuildingDefinition,
  BuildingOperationalState,
  BuildingType,
  FactionId,
  ResourceBundle,
  UnitType,
  WallEquipmentType,
  WorldPoint,
} from '../../types/game';

export interface ProductionItem {
  unitType: UnitType;
  elapsed: number;
  duration: number;
}

export class Building {
  readonly id: number;
  readonly factionId: FactionId;
  readonly buildingType: BuildingType;
  readonly def: BuildingDefinition;

  x: number;
  y: number;
  rotation = 0; // 0, 90, 180, 270
  level = 1;
  hp: number;
  maxHp: number;
  isConstructed: boolean;
  buildProgress: number;
  assignedWorkerIds = new Set<number>();
  assignedGuardIds = new Set<number>();
  passiveTimer = 0;
  queue: ProductionItem[] = [];
  rallyPoint: WorldPoint;
  hurtFlashTimer = 0;
  attackCooldownTimer = 0;
  selected = false;
  alive = true;
  extraArmor = 0;
  wallMask = 0;
  mountedEquipment: WallEquipmentType | null = null;
  equipmentLevel = 1;
  equipmentCooldown = 0;

  /** Player Fog of War memory tracking */
  seenByPlayer = false;
  lastKnownHpPct = 1;

  biome: BiomeEffectModifiers = {
    speedMultiplier: 1,
    damageReduction: 0,
    attackMultiplier: 1,
    attackSpeedMultiplier: 1,
    hpRegenPerSecond: 0,
    label: 'Neutral',
    shortLabel: 'Neutral',
    relation: 'neutral',
    biomeId: 'neutral_grass',
    biomeName: 'Meadow Grass & Dirt',
  };

  constructor(
    id: number,
    factionId: FactionId,
    buildingType: BuildingType,
    x: number,
    y: number,
    preConstructed = false,
    rotation = 0,
  ) {
    this.id = id;
    this.factionId = factionId;
    this.buildingType = buildingType;
    this.def = FACTIONS[factionId].buildings[buildingType];
    this.x = x;
    this.y = y;
    this.rotation = rotation;
    this.maxHp = this.def.maxHp;
    this.isConstructed = preConstructed;
    this.buildProgress = preConstructed ? 1 : 0.08;
    this.hp = preConstructed ? this.maxHp : Math.max(25, Math.round(this.maxHp * 0.12));

    const dx = MAP_CENTER.x - x;
    const dy = MAP_CENTER.y - y;
    const len = Math.hypot(dx, dy) || 1;
    this.rallyPoint = {
      x: x + (dx / len) * (this.def.radius + 54),
      y: y + (dy / len) * (this.def.radius + 54),
    };
  }

  get radius(): number {
    return this.def.radius;
  }

  get maxLevel(): number {
    return this.def.maxLevel ?? 3;
  }

  get operationalState(): BuildingOperationalState {
    if (!this.alive) return 'destroyed';
    if (!this.isConstructed) {
      return this.assignedWorkerIds.size === 0 && this.buildProgress <= 0.1 ? 'blueprint' : 'constructing';
    }
    if (this.hp < this.maxHp * 0.55) return 'damaged';
    return 'operational';
  }

  get effectiveArmor(): number {
    return this.def.armor + this.extraArmor + (this.level - 1) * 2;
  }

  get upgradeCost(): ResourceBundle {
    return getBuildingUpgradeCost(this.def, this.level);
  }

  get repairCost(): number {
    const missing = Math.max(0, this.maxHp - this.hp);
    return missing > 0 ? Math.max(5, Math.ceil(missing * COMBAT_BALANCE.repairMaterialPerHp)) : 0;
  }

  upgrade(): boolean {
    if (!this.alive || !this.isConstructed || this.level >= this.maxLevel) return false;
    this.level += 1;
    const oldMax = this.maxHp;
    this.maxHp = Math.round(this.maxHp * 1.28);
    this.hp = Math.min(this.maxHp, this.hp + (this.maxHp - oldMax));
    return true;
  }

  repairFull(): void {
    this.hp = this.maxHp;
  }

  get damageReductionPct(): number {
    return Math.round(this.biome.damageReduction * 100);
  }

  canTrain(unitType: UnitType): boolean {
    return (
      this.alive &&
      this.isConstructed &&
      this.def.trainableUnits.includes(unitType) &&
      this.queue.length < MAX_BUILD_QUEUE
    );
  }

  enqueueUnit(unitType: UnitType): boolean {
    if (!this.canTrain(unitType)) return false;
    const unitDef = FACTIONS[this.factionId].units[unitType];
    this.queue.push({
      unitType,
      elapsed: 0,
      duration: unitDef.trainTime,
    });
    return true;
  }

  advanceConstruction(dt: number, buildRate: number, workerRankIndex = 0): boolean {
    if (this.isConstructed || !this.alive) return false;
    // Diminishing returns for multiple workers constructing simultaneously
    const dimMult = 1 / (1 + COMBAT_BALANCE.workerDiminishingBase * Math.max(0, workerRankIndex));
    const deltaProgress = (dt * buildRate * dimMult) / Math.max(1, this.def.buildTime);
    this.buildProgress = Math.min(1, this.buildProgress + deltaProgress);
    const hpGain = this.maxHp * deltaProgress * 0.88;
    this.hp = Math.min(this.maxHp, this.hp + hpGain);

    if (this.buildProgress >= 1) {
      this.isConstructed = true;
      this.buildProgress = 1;
      this.hp = Math.max(this.hp, this.maxHp);
      this.assignedWorkerIds.clear();
      return true;
    }
    return false;
  }

  applyEvolutionHpBonus(mult: number): void {
    const levelMult = 1.28 ** (this.level - 1);
    const newMax = Math.round(this.def.maxHp * mult * levelMult);
    const delta = newMax - this.maxHp;
    this.maxHp = newMax;
    if (delta > 0) this.hp = Math.min(this.maxHp, this.hp + delta);
    else this.hp = Math.min(this.maxHp, this.hp);
  }

  applyDamage(rawAttack: number): number {
    const afterArmor = Math.max(2, rawAttack - this.effectiveArmor);
    const finalDmg = Math.max(1, Math.round(afterArmor * (1 - this.biome.damageReduction)));
    this.hp = Math.max(0, this.hp - finalDmg);
    this.hurtFlashTimer = 0.14;
    if (this.hp <= 0) {
      this.alive = false;
    }
    return finalDmg;
  }
}
