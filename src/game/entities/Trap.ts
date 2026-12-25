import { TRAP_DEFINITIONS } from '../../config/combatBalance';
import type { DamageType, FactionId, TrapType } from '../../types/game';

/**
 * Surface defensive trap entity (Spike, Slowdown, Damage).
 * Distinguishes friendly vs. hostile units and supports armed/cooldown states.
 */
export class Trap {
  readonly id: number;
  readonly factionId: FactionId;
  readonly trapType: TrapType;
  readonly name: string;
  readonly x: number;
  readonly y: number;
  readonly radius: number;
  readonly damage: number;
  readonly damageType: DamageType;
  readonly slowDuration: number;
  readonly armorShred: number;
  readonly burnDps: number;
  readonly burnDuration: number;
  readonly maxCooldown: number;
  cooldownTimer = 0;
  lastTriggeredTimer = 0;
  alive = true;

  constructor(id: number, factionId: FactionId, trapType: TrapType, x: number, y: number) {
    const def = TRAP_DEFINITIONS[trapType];
    this.id = id;
    this.factionId = factionId;
    this.trapType = trapType;
    this.name = def.name;
    this.x = x;
    this.y = y;
    this.radius = def.triggerRadius;
    this.damage = def.damage;
    this.damageType = def.damageType;
    this.slowDuration = def.slowDuration;
    this.armorShred = def.armorShred;
    this.burnDps = def.burnDps;
    this.burnDuration = def.burnDuration;
    this.maxCooldown = def.cooldown;
  }

  get isArmed(): boolean {
    return this.alive && this.cooldownTimer <= 0;
  }

  tick(dt: number, rearmSpeedMult = 1.0): void {
    if (this.cooldownTimer > 0) {
      this.cooldownTimer = Math.max(0, this.cooldownTimer - dt * rearmSpeedMult);
    }
    if (this.lastTriggeredTimer > 0) {
      this.lastTriggeredTimer = Math.max(0, this.lastTriggeredTimer - dt);
    }
  }

  trigger(): void {
    this.cooldownTimer = this.maxCooldown;
    this.lastTriggeredTimer = 0.45;
  }
}
