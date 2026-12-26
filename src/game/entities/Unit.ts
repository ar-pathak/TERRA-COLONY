import { COMMANDER_CONFIG, WEB_TRAP_CONFIG } from '../../config/constants';
import { FACTIONS } from '../../config/factions';
import type {
  BiomeEffectModifiers,
  FactionId,
  OutpostRole,
  ResourceType,
  ScoutRole,
  SimTier,
  UnitDefinition,
  UnitNavStatus,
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
  patrolOrigin: WorldPoint | null = null;
  patrolTarget: WorldPoint | null = null;
  defendPos: WorldPoint | null = null;
  assignedGuardPostId: number | null = null;
  targetResourceId: number | null = null;
  targetBuildingId: number | null = null;
  targetUnitId: number | null = null;
  targetEnemyBuildingId: number | null = null;
  targetBossId: number | null = null;
  isRetreating = false;
  holdPosition = false; // True when player explicitly issues Hold (H); prevents distress chase
  manualOrderTimer = 0; // Fresh manual player order grace window (blocks auto-rally override)
  queenRecallActive = false; // True while responding to a Global Queen Emergency Recall
  guardPostArmorBonus = 0;
  scoutRole: ScoutRole = 'recon';
  assignedOutpostId: number | null = null;
  outpostRole: OutpostRole | null = null;
  convoyId: number | null = null;
  formationId: number | null = null;
  reinforcementId: number | null = null;
  morale = 100; // 0..100 combat confidence
  flankBonusTimer = 0;
  simTier: SimTier = 1;

  // Cached A* pathfinding state
  path: WorldPoint[] = [];
  pathIndex = 0;
  pathGoalX = 0;
  pathGoalY = 0;
  pathGridVersion = -1;
  pathRecalcCooldown = 0;

  // Ant-like navigation, wall-following, stuck recovery & velocity smoothing state
  navStatus: UnitNavStatus = 'ok';
  wallFollowSide: -1 | 1 = 1;
  wallFollowTime = 0;
  wallFollowFlips = 0;
  wallFollowGoalX = 0;
  wallFollowGoalY = 0;
  visitedWallCells: number[] = []; // bounded ring buffer (max 32 quantized tile indices)
  blockedGridVersion = -1;
  stuckCheckTimer = 0;
  stuckAnchorX = 0;
  stuckAnchorY = 0;
  stuckStrikes = 0;
  desiredDirX = 0;
  desiredDirY = 0;
  isMovingThisTick = false;

  // Gathering state
  carryingType: ResourceType | null = null;
  carryingAmount = 0;
  gatherAccum = 0;

  // Combat & status effects
  attackCooldownTimer = 0;
  healCooldownTimer = 0;
  barricadeHitCooldown = 0;
  hasDetonated = false;
  hurtFlashTimer = 0;
  burnTimer = 0;
  burnDps = 0;
  private burnAccum = 0;
  webSlowTimer = 0;
  webPlaceCooldown = 4;
  acidShredTimer = 0;
  acidShredAmount = 0;
  rallyTimer = 0; // Commander War Cry buff
  moraleAttackSpeedMult = 1; // 0.90 when player Commander is dead
  starvingPenalty = false; // True when colony food === 0 for >10s
  directControlled = false; // True when moved by WASD this frame
  hasChitinSheen = false; // Permanent Stag Beetle Boss trophy upgrade (+4 Armor, +15% Max HP)

  // Dynamic multipliers pushed from WeatherSystem + TechSystem
  weatherSpeedMult = 1;
  weatherAttackMult = 1;
  weatherDamageReduction = 0;
  weatherRegenBonus = 0;
  techSpeedMult = 1;
  techGatherMult = 1;
  techArmorBonus = 0;
  techAttackMult = 1;
  techSpitterRangeMult = 1;
  techSpitterExtraShred = 0;
  evolutionDamageMult = 1;
  evolutionGatherMult = 1;
  evolutionBomberDamageMult = 1;
  evolutionHealMult = 1;

  // Biome buff/debuff cache (updated by BiomeSystem)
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
    this.webPlaceCooldown = 3 + (id % 5);
  }

  get radius(): number {
    return this.def.radius;
  }

  get effectiveSpeed(): number {
    const webMult = this.webSlowTimer > 0 ? WEB_TRAP_CONFIG.slowFactor : 1;
    const rallyMult = this.rallyTimer > 0 ? COMMANDER_CONFIG.warCrySpeedMult : 1;
    const moraleSpd = this.morale < 30 ? 1.08 : 1.0; // slight urgency when fleeing
    return this.def.speed * this.biome.speedMultiplier * this.weatherSpeedMult * this.techSpeedMult * rallyMult * webMult * moraleSpd;
  }

  get effectiveAttack(): number {
    const starveMult = this.starvingPenalty ? 0.85 : 1;
    const moraleDmg = this.morale >= 80 ? 1.08 : this.morale < 35 ? 0.82 : 1.0;
    const combatEvo = this.unitType !== 'worker' && this.unitType !== 'medic' ? this.evolutionDamageMult : 1;
    return Math.round(this.def.attack * this.biome.attackMultiplier * this.weatherAttackMult * this.techAttackMult * combatEvo * starveMult * moraleDmg * 10) / 10;
  }

  get effectiveArmor(): number {
    const trophy = this.hasChitinSheen ? 4 : 0;
    return Math.max(
      0,
      this.def.armor +
        this.techArmorBonus +
        this.guardPostArmorBonus +
        trophy -
        (this.acidShredTimer > 0 ? this.acidShredAmount : 0),
    );
  }

  get effectiveAttackCooldown(): number {
    const rallyAspd = this.rallyTimer > 0 ? COMMANDER_CONFIG.warCryAttackSpeedMult : 1;
    return this.def.attackCooldown / Math.max(0.4, this.biome.attackSpeedMultiplier * rallyAspd * this.moraleAttackSpeedMult);
  }

  get effectiveAttackRange(): number {
    return this.def.attackRange * (this.unitType === 'spitter' ? this.techSpitterRangeMult : 1);
  }

  get effectiveArmorShred(): number {
    return (this.def.armorShredAmount ?? 0) + (this.unitType === 'spitter' ? this.techSpitterExtraShred : 0);
  }

  get damageReductionPct(): number {
    const combined = 1 - (1 - this.biome.damageReduction) * (1 - this.weatherDamageReduction);
    return Math.round(combined * 100);
  }

  clearPath(): void {
    this.path = [];
    this.pathIndex = 0;
    this.navStatus = 'ok';
    this.wallFollowTime = 0;
    this.wallFollowFlips = 0;
    this.visitedWallCells.length = 0;
    this.stuckStrikes = 0;
    this.stuckCheckTimer = 0;
    this.stuckAnchorX = this.x;
    this.stuckAnchorY = this.y;
    this.blockedGridVersion = -1;
  }

  stopVelocity(): void {
    this.vx = 0;
    this.vy = 0;
    this.isMovingThisTick = false;
  }

  clearOrders(): void {
    this.moveTarget = null;
    this.attackMove = false;
    this.patrolOrigin = null;
    this.patrolTarget = null;
    this.defendPos = null;
    this.isRetreating = false;
    this.holdPosition = false;
    this.queenRecallActive = false;
    this.targetResourceId = null;
    this.targetBuildingId = null;
    this.targetUnitId = null;
    this.targetEnemyBuildingId = null;
    this.targetBossId = null;
    this.clearPath();
    this.stopVelocity();
    this.state = 'idle';
  }

  orderHold(): void {
    this.clearOrders();
    this.holdPosition = true;
    this.state = 'idle';
  }

  markManualOrder(duration = 2.5): void {
    this.manualOrderTimer = Math.max(this.manualOrderTimer, duration);
    this.queenRecallActive = false;
  }

  orderPatrol(toX: number, toY: number): void {
    this.clearOrders();
    this.patrolOrigin = { x: this.x, y: this.y };
    this.patrolTarget = { x: toX, y: toY };
    this.moveTarget = { x: toX, y: toY };
    this.state = 'patrolling';
  }

  orderDefendArea(x: number, y: number, guardPostId: number | null = null): void {
    this.clearOrders();
    this.defendPos = { x, y };
    this.assignedGuardPostId = guardPostId;
    this.moveTarget = { x, y };
    this.state = 'defending';
  }

  orderRetreat(safeX: number, safeY: number): void {
    this.clearOrders();
    this.isRetreating = true;
    this.moveTarget = { x: safeX, y: safeY };
    this.state = 'retreating';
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

  orderAttackBoss(bossId: number): void {
    this.clearOrders();
    this.targetBossId = bossId;
    this.state = 'chasing';
  }

  applyDamage(rawAttack: number): number {
    const afterArmor = Math.max(2, rawAttack - this.effectiveArmor);
    const totalDR = 1 - (1 - this.biome.damageReduction) * (1 - this.weatherDamageReduction);
    const finalDmg = Math.max(1, Math.round(afterArmor * (1 - totalDR)));
    this.hp = Math.max(0, this.hp - finalDmg);
    this.hurtFlashTimer = 0.14;
    if (this.hp <= 0) {
      this.alive = false;
    }
    return finalDmg;
  }

  applyAcidShred(amount: number, duration = 4.0): void {
    this.acidShredAmount = Math.max(this.acidShredAmount, amount);
    this.acidShredTimer = Math.max(this.acidShredTimer, duration);
  }

  applyBurn(dps: number, duration: number): void {
    this.burnDps = Math.max(this.burnDps, dps);
    this.burnTimer = Math.max(this.burnTimer, duration);
  }

  applyWebSlow(duration: number): void {
    this.webSlowTimer = Math.max(this.webSlowTimer, duration);
  }

  tickStatusEffects(dt: number): number {
    if (!this.alive) return 0;

    if (this.webSlowTimer > 0) {
      this.webSlowTimer = Math.max(0, this.webSlowTimer - dt);
    }
    if (this.acidShredTimer > 0) {
      this.acidShredTimer = Math.max(0, this.acidShredTimer - dt);
      if (this.acidShredTimer === 0) this.acidShredAmount = 0;
    }
    if (this.rallyTimer > 0) {
      this.rallyTimer = Math.max(0, this.rallyTimer - dt);
    }
    if (this.webPlaceCooldown > 0) {
      this.webPlaceCooldown = Math.max(0, this.webPlaceCooldown - dt);
    }
    if (this.pathRecalcCooldown > 0) {
      this.pathRecalcCooldown = Math.max(0, this.pathRecalcCooldown - dt);
    }
    if (this.manualOrderTimer > 0) {
      this.manualOrderTimer = Math.max(0, this.manualOrderTimer - dt);
    }

    // Venom/burn DoT damage (bypasses flat armor)
    let burnDealt = 0;
    if (this.burnTimer > 0) {
      this.burnTimer = Math.max(0, this.burnTimer - dt);
      this.burnAccum += this.burnDps * dt;
      if (this.burnAccum >= 1) {
        const dmg = Math.floor(this.burnAccum);
        this.burnAccum -= dmg;
        this.hp = Math.max(0, this.hp - dmg);
        this.hurtFlashTimer = 0.09;
        burnDealt = dmg;
        if (this.hp <= 0) this.alive = false;
      }
      if (this.burnTimer === 0) {
        this.burnDps = 0;
        this.burnAccum = 0;
      }
    }

    // Home biome + Weather HP regen
    const regenRate = this.biome.hpRegenPerSecond + this.weatherRegenBonus;
    if (this.alive && regenRate > 0 && this.hp < this.maxHp) {
      this.regenBuffer += regenRate * dt;
      if (this.regenBuffer >= 1) {
        const heal = Math.floor(this.regenBuffer);
        this.regenBuffer -= heal;
        this.hp = Math.min(this.maxHp, this.hp + heal);
      }
    } else {
      this.regenBuffer = 0;
    }

    return burnDealt;
  }
}
