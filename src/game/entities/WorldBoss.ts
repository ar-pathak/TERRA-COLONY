import { ECOSYSTEM_CONFIG } from '../../config/constants';
import type { FactionId, WorldBossType } from '../../types/game';

/**
 * Neutral roaming World Boss entity (Giant Stag Beetle or Nightfall Praying Mantis).
 */
export class WorldBoss {
  readonly id: number;
  readonly bossType: WorldBossType;
  readonly name: string;
  x: number;
  y: number;
  angle = 0;
  hp: number;
  maxHp: number;
  readonly armor: number;
  readonly attack: number;
  readonly speed: number;
  readonly radius: number;
  readonly aggroRange: number;

  patrolTargetX: number;
  patrolTargetY: number;
  attackCooldown = 0;
  chargeCooldown = 6;
  chargeTelegraphTimer = 0;
  chargeTargetAngle = 0;
  hurtFlashTimer = 0;
  animTimer = 0;
  lastAttackerFactionId: FactionId | null = null;
  alive = true;

  constructor(id: number, bossType: WorldBossType, x: number, y: number) {
    this.id = id;
    this.bossType = bossType;
    this.x = x;
    this.y = y;
    this.patrolTargetX = x;
    this.patrolTargetY = y;

    if (bossType === 'stag_beetle') {
      const cfg = ECOSYSTEM_CONFIG.stagBeetle;
      this.name = 'Giant Stag Beetle';
      this.maxHp = cfg.maxHp;
      this.hp = cfg.maxHp;
      this.armor = cfg.armor;
      this.attack = cfg.attack;
      this.speed = cfg.speed;
      this.radius = cfg.radius;
      this.aggroRange = cfg.aggroRange;
    } else {
      const cfg = ECOSYSTEM_CONFIG.prayingMantis;
      this.name = 'Nightfall Mantis';
      this.maxHp = cfg.maxHp;
      this.hp = cfg.maxHp;
      this.armor = cfg.armor;
      this.attack = cfg.attack;
      this.speed = cfg.speed;
      this.radius = cfg.radius;
      this.aggroRange = cfg.aggroRange;
    }
  }

  applyDamage(rawAttack: number, attackerFactionId: FactionId): number {
    const finalDmg = Math.max(2, Math.round(rawAttack - this.armor));
    this.hp = Math.max(0, this.hp - finalDmg);
    this.hurtFlashTimer = 0.14;
    this.lastAttackerFactionId = attackerFactionId;
    if (this.hp <= 0) this.alive = false;
    return finalDmg;
  }
}
