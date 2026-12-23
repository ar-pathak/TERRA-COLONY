import { FACTIONS } from '../../config/factions';
import type {
  BiomeEffectModifiers,
  FactionId,
  ResourceType,
  UnitDefinition,
  UnitState,
  UnitType,
  WorldPoint,
} from '../../types/game';

export class Unit {
  readonly id: number;
  readonly factionId: FactionId;
  readonly unitType: UnitType;
  readonly def: UnitDefinition;

  x: number;
  y: number;
  vx = 0;
  vy = 0;
  angle = 0;
  hp: number;
  maxHp: number;
  state: UnitState = 'idle';

  // Movement & orders
  moveTarget: WorldPoint | null = null;
  attackMove = false;
  targetResourceId: number | null = null;
  targetBuildingId: number | null = null;
  targetUnitId: number | null = null;
  targetEnemyBuildingId: number | null = null;

  // Gathering state
  carryingType: ResourceType | null = null;
  carryingAmount = 0;
  gatherAccum = 0;

  // Combat state
  attackCooldownTimer = 0;
  hurtFlashTimer = 0;

  // Biome buff/debuff cache (updated by BiomeSystem)
  biome: BiomeEffectModifiers = {
    speedMultiplier: 1,
    damageReduction: 0,
    attackMultiplier: 1,
    hpRegenPerSecond: 0,
    label: 'Neutral',
    shortLabel: 'Neutral',
    relation: 'neutral',
    biomeId: 'neutral_grass',
    biomeName: 'Meadow Grass & Dirt',
  };

  // Visual / animation metadata
  animTimer = 0;
  selected = false;
  isRaider = false;
  alive = true;
  private regenBuffer = 0;

  constructor(id: number, factionId: FactionId, unitType: UnitType, x: number, y: number) {
    this.id = id;
    this.factionId = factionId;
    this.unitType = unitType;
    this.def = FACTIONS[factionId].units[unitType];
    this.x = x;
    this.y = y;
    this.hp = this.def.maxHp;
    this.maxHp = this.def.maxHp;
    this.animTimer = (id * 0.37) % 1;
  }

  get radius(): number {
    return this.def.radius;
  }

  get effectiveSpeed(): number {
    return this.def.speed * this.biome.speedMultiplier;
  }

  get effectiveAttack(): number {
    return Math.round(this.def.attack * this.biome.attackMultiplier * 10) / 10;
  }

  get damageReductionPct(): number {
    return Math.round(this.biome.damageReduction * 100);
  }

  clearOrders(): void {
    this.moveTarget = null;
    this.attackMove = false;
    this.targetResourceId = null;
    this.targetBuildingId = null;
    this.targetUnitId = null;
    this.targetEnemyBuildingId = null;
    this.state = 'idle';
  }

  orderMove(x: number, y: number, attackMove = false): void {
    this.clearOrders();
    this.moveTarget = { x, y };
    this.attackMove = attackMove;
    this.state = 'moving';
  }

  orderGather(resourceId: number): void {
    if (!this.def.canGather) return;
    this.clearOrders();
    this.targetResourceId = resourceId;
    this.state = 'gathering';
  }

  orderBuild(buildingId: number): void {
    if (!this.def.canBuild) return;
    this.clearOrders();
    this.targetBuildingId = buildingId;
    this.state = 'building';
  }

  orderAttackUnit(unitId: number): void {
    this.clearOrders();
    this.targetUnitId = unitId;
    this.state = 'chasing';
  }

  orderAttackBuilding(buildingId: number): void {
    this.clearOrders();
    this.targetEnemyBuildingId = buildingId;
    this.state = 'chasing';
  }

  applyDamage(rawAttack: number): number {
    const afterArmor = Math.max(2, rawAttack - this.def.armor);
    const finalDmg = Math.max(1, Math.round(afterArmor * (1 - this.biome.damageReduction)));
    this.hp = Math.max(0, this.hp - finalDmg);
    this.hurtFlashTimer = 0.14;
    if (this.hp <= 0) {
      this.alive = false;
    }
    return finalDmg;
  }

  tickRegen(dt: number): void {
    if (!this.alive || this.biome.hpRegenPerSecond <= 0 || this.hp >= this.maxHp) {
      this.regenBuffer = 0;
      return;
    }
    this.regenBuffer += this.biome.hpRegenPerSecond * dt;
    if (this.regenBuffer >= 1) {
      const heal = Math.floor(this.regenBuffer);
      this.regenBuffer -= heal;
      this.hp = Math.min(this.maxHp, this.hp + heal);
    }
  }
}
