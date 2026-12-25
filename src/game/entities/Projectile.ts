import type { DamageType, FactionId } from '../../types/game';

/**
 * Ranged projectile fired by Acid Spitters, Spitter Mounds, and Queen's Chambers.
 */
export class Projectile {
  readonly id: number;
  readonly factionId: FactionId;
  x: number;
  y: number;
  readonly targetUnitId: number | null;
  readonly targetBuildingId: number | null;
  readonly targetBossId: number | null;
  lastTargetX: number;
  lastTargetY: number;
  readonly speed: number;
  readonly damage: number;
  readonly armorShred: number;
  readonly color: string;
  // Keep exact reference to projectile isTurretShot
  readonly isTurretShot: boolean;
  readonly damageType: DamageType;
  readonly kind: 'acid' | 'arrow';
  alive = true;

  constructor(
    id: number,
    factionId: FactionId,
    startX: number,
    startY: number,
    targetX: number,
    targetY: number,
    targetUnitId: number | null,
    targetBuildingId: number | null,
    damage: number,
    speed = 360,
    armorShred = 2,
    color = '#84cc16',
    isTurretShot = false,
    targetBossId: number | null = null,
    damageType: DamageType = 'acid',
    kind: 'acid' | 'arrow' = 'acid',
  ) {
    this.id = id;
    this.factionId = factionId;
    this.x = startX;
    this.y = startY;
    this.lastTargetX = targetX;
    this.lastTargetY = targetY;
    this.targetUnitId = targetUnitId;
    this.targetBuildingId = targetBuildingId;
    this.targetBossId = targetBossId;
    this.damage = damage;
    this.speed = speed;
    this.armorShred = armorShred;
    this.color = color;
    this.isTurretShot = isTurretShot;
    this.damageType = damageType;
    this.kind = kind;
  }
}
