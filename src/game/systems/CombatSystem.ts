import { isWallBuildingType } from '../../config/fortifications';
import { COMBAT_BALANCE, DAMAGE_TYPE_MODIFIERS } from '../../config/combatBalance';
import { FACTIONS } from '../../config/factions';
import type { AttackerId, DamageType, FactionId, GameEventBus } from '../../types/game';
import type { Building } from '../entities/Building';
import type { Unit } from '../entities/Unit';
import type { WorldBoss } from '../entities/WorldBoss';
import { dist } from '../utils/noise';
import type { SpatialHash } from './SpatialHash';

/**
 * Handles SpatialHash-accelerated auto-aggro scanning, biome & weather scaled damage,
 * Fire Ant burn DoT, Spider ambush burst (amplified at Nightfall!), and Acid armor shred.
 */
export class CombatSystem {
  private events: GameEventBus;
  private playerFactionId: FactionId;
  private enemiesDefeated = 0;
  private unitsLost = 0;
  private queensEliminated = 0;
  private queryBuf: Unit[] = [];
  private onUnitKilled?: (victim: Unit, attackerFactionId: AttackerId) => void;

  constructor(events: GameEventBus, playerFactionId: FactionId) {
    this.events = events;
    this.playerFactionId = playerFactionId;
  }

  setOnUnitKilled(cb: (victim: Unit, attackerFactionId: AttackerId) => void): void {
    this.onUnitKilled = cb;
  }

  reset(): void {
    this.enemiesDefeated = 0;
    this.unitsLost = 0;
    this.queensEliminated = 0;
  }

  getEnemiesDefeated(): number {
    return this.enemiesDefeated;
  }

  getUnitsLost(): number {
    return this.unitsLost;
  }

  getQueensEliminated(): number {
    return this.queensEliminated;
  }

  findNearestEnemyUnit(
    x: number,
    y: number,
    factionId: FactionId,
    spatialHash: SpatialHash<Unit>,
    maxRange: number,
  ): Unit | null {
    const candidates = spatialHash.queryRadius(x, y, maxRange, this.queryBuf);
    let best: Unit | null = null;
    let bestDist = maxRange;
    for (let i = 0; i < candidates.length; i++) {
      const other = candidates[i];
      if (!other.alive || other.factionId === factionId) continue;
      const d = dist(x, y, other.x, other.y);
      if (d < bestDist) {
        bestDist = d;
        best = other;
      }
    }
    return best;
  }

  findNearestEnemyBuilding(unit: Unit, buildings: Building[], maxRange: number): Building | null {
    let best: Building | null = null;
    let bestDist = maxRange;
    for (const b of buildings) {
      if (!b.alive || b.factionId === unit.factionId) continue;
      const d = dist(unit.x, unit.y, b.x, b.y) - b.radius;
      if (d < bestDist) {
        bestDist = d;
        best = b;
      }
    }
    return best;
  }

  findNearestWorldBoss(x: number, y: number, bosses: WorldBoss[], maxRange: number): WorldBoss | null {
    let best: WorldBoss | null = null;
    let bestDist = maxRange;
    for (const b of bosses) {
      if (!b.alive) continue;
      const d = dist(x, y, b.x, b.y) - b.radius;
      if (d < bestDist) {
        bestDist = d;
        best = b;
      }
    }
    return best;
  }

  /**
   * Smart Targeting for Exploding Bomber Ants:
   * 1. Defense Walls / Spitter Mounds inside aggro range
   * 2. Other Enemy Buildings
   * 3. Clusters of 2+ enemy units (within 95px blast radius)
   * 4. Lone enemy unit ONLY if very close (< 65px)
   */
  findBomberTarget(
    unit: Unit,
    spatialHash: SpatialHash<Unit>,
    buildings: Building[],
    maxRange: number,
  ): { unitId?: number; buildingId?: number } | null {
    let bestWallOrTurret: Building | null = null;
    let bestWallD = maxRange;
    let bestOtherBldg: Building | null = null;
    let bestOtherD = maxRange;

    for (const b of buildings) {
      if (!b.alive || b.factionId === unit.factionId) continue;
      const d = dist(unit.x, unit.y, b.x, b.y) - b.radius;
      if (d > maxRange) continue;
      if (isWallBuildingType(b.buildingType) || b.buildingType === 'spitter_mound' || b.buildingType === 'defence_tower') {
        if (d < bestWallD) {
          bestWallD = d;
          bestWallOrTurret = b;
        }
      } else if (d < bestOtherD) {
        bestOtherD = d;
        bestOtherBldg = b;
      }
    }
    if (bestWallOrTurret) return { buildingId: bestWallOrTurret.id };
    if (bestOtherBldg) return { buildingId: bestOtherBldg.id };

    const candidates = spatialHash.queryRadius(unit.x, unit.y, maxRange, this.queryBuf);
    const enemies = candidates.filter((e) => e.alive && e.factionId !== unit.factionId);
    for (let i = 0; i < enemies.length; i++) {
      const a = enemies[i];
      let clusterCount = 1;
      for (let j = 0; j < enemies.length; j++) {
        if (i !== j && dist(a.x, a.y, enemies[j].x, enemies[j].y) <= 95) {
          clusterCount += 1;
        }
      }
      if (clusterCount >= 2) return { unitId: a.id };
    }

    const veryClose = enemies.find((e) => dist(unit.x, unit.y, e.x, e.y) <= 65);
    return veryClose ? { unitId: veryClose.id } : null;
  }

  applyDirectDamageToUnit(
    attackerFactionId: AttackerId,
    rawAttack: number,
    target: Unit,
    isVisibleToPlayer: boolean,
    colorOverride?: string,
    armorShred = 0,
    isAmbush = false,
    burnDps = 0,
    burnDuration = 0,
    damageType: DamageType = 'melee',
  ): void {
    if (!target.alive) return;
    if (armorShred > 0) target.applyAcidShred(armorShred, 4.0);
    const mod = DAMAGE_TYPE_MODIFIERS[damageType];
    const effectiveRaw = Math.max(COMBAT_BALANCE.minDamage, rawAttack * mod.vsUnit);
    const dmg = target.applyDamage(effectiveRaw);

    if (burnDps > 0 && burnDuration > 0 && target.alive) {
      target.applyBurn(burnDps, burnDuration);
    }

    if (target.factionId === this.playerFactionId) {
      this.events.onUnderAttack?.(target.x, target.y, 'Colony Under Attack!');
    }

    if (isVisibleToPlayer || attackerFactionId === this.playerFactionId || target.factionId === this.playerFactionId) {
      const attackerColor = attackerFactionId === 'neutral' ? '#f59e0b' : FACTIONS[attackerFactionId].palette.highlight;
      const hitColor = colorOverride ?? (isAmbush ? '#e879f9' : target.biome.damageReduction > 0 ? '#fde68a' : attackerColor);
      this.events.onHitEffect({ x: target.x, y: target.y, color: hitColor, radius: isAmbush ? 13 : 10 });
      this.events.onFloatingText({
        x: target.x + (Math.random() - 0.5) * 10,
        y: target.y - target.radius - 6,
        text: isAmbush ? `-${dmg}!` : `-${dmg}`,
        color: target.factionId === this.playerFactionId ? '#fca5a5' : isAmbush ? '#f0abfc' : armorShred > 0 ? '#bef264' : '#fef08a',
        size: isAmbush || dmg >= 18 ? 14 : 12,
        vy: -32,
        duration: 0.7,
      });
      this.events.onSound('hit');
    }

    if (!target.alive) {
      if (isVisibleToPlayer || target.factionId === this.playerFactionId) {
        this.events.onSound('unit_death');
      }
      if (target.factionId === this.playerFactionId) {
        this.unitsLost += 1;
      } else if (attackerFactionId === this.playerFactionId) {
        this.enemiesDefeated += 1;
      }
      this.onUnitKilled?.(target, attackerFactionId);
    }
  }

  performUnitAttackBoss(
    attacker: Unit,
    boss: WorldBoss,
    isVisibleToPlayer: boolean,
  ): void {
    if (!attacker.alive || !boss.alive) return;
    attacker.attackCooldownTimer = attacker.effectiveAttackCooldown;
    attacker.angle = Math.atan2(boss.y - attacker.y, boss.x - attacker.x);
    const shred = attacker.effectiveArmorShred;
    if (shred > 0) boss.applyAcidShred(shred, 5.0);
    const dmg = boss.applyDamage(attacker.effectiveAttack, attacker.factionId);
    if (isVisibleToPlayer || attacker.factionId === this.playerFactionId) {
      this.events.onHitEffect({ x: boss.x, y: boss.y, color: shred > 0 ? '#a3e635' : '#fde047', radius: 13 });
      this.events.onFloatingText({
        x: boss.x + (Math.random() - 0.5) * 14,
        y: boss.y - boss.radius - 8,
        text: shred > 0 ? `-${dmg} (Shred)` : `-${dmg}`,
        color: shred > 0 ? '#bef264' : '#fde047',
        size: 13,
        vy: -34,
        duration: 0.72,
      });
      this.events.onSound('hit');
    }
  }

  /**
   * Computes directional flanking multiplier using real attack angle vs target's facing vector:
   * - Rear attack (within ~65° of back): +35% damage (1.35x)
   * - Side flank (within ~65°-120°): +20% damage (1.20x)
   * - Front hit: 1.0x
   */
  computeFlankMultiplier(attackerX: number, attackerY: number, target: Unit): { mult: number; isFlank: boolean } {
    const toAttackerX = attackerX - target.x;
    const toAttackerY = attackerY - target.y;
    const len = Math.hypot(toAttackerX, toAttackerY) || 1;
    const fwdX = Math.cos(target.angle);
    const fwdY = Math.sin(target.angle);
    const dot = (toAttackerX / len) * fwdX + (toAttackerY / len) * fwdY;
    if (dot < -0.42) return { mult: 1.35, isFlank: true }; // rear flank
    if (dot < 0.25) return { mult: 1.2, isFlank: true }; // side flank
    return { mult: 1.0, isFlank: false };
  }

  performUnitAttackUnit(
    attacker: Unit,
    target: Unit,
    isVisibleToPlayer: boolean,
    ambushBonus = 0,
    burnDurationMult = 1.0,
  ): void {
    if (!attacker.alive || !target.alive) return;
    let rawAttack = attacker.effectiveAttack;

    let isAmbush = false;
    const dirFlank = this.computeFlankMultiplier(attacker.x, attacker.y, target);
    const ambushBase = attacker.def.flankCritMult ?? attacker.def.ambushMultiplier;
    if (dirFlank.isFlank) {
      rawAttack *= dirFlank.mult + ambushBonus * 0.5;
      isAmbush = true;
      target.morale = Math.max(15, target.morale - 3.5);
      target.flankBonusTimer = 0.8;
    } else if (ambushBase && target.hp / target.maxHp >= 0.8) {
      rawAttack *= ambushBase + ambushBonus;
      isAmbush = true;
    }

    // Combat confidence boost/drop on heavy strikes
    if (attacker.hp > attacker.maxHp * 0.5) attacker.morale = Math.min(100, attacker.morale + 0.8);
    if (target.hp < target.maxHp * 0.35) target.morale = Math.max(10, target.morale - 4);

    attacker.attackCooldownTimer = attacker.effectiveAttackCooldown;
    attacker.angle = Math.atan2(target.y - attacker.y, target.x - attacker.x);

    const burnDps = attacker.def.dotDamagePerSec ?? 0;
    const burnDur = (attacker.def.dotDuration ?? 0) * burnDurationMult;
    const hitColor = isAmbush ? '#e879f9' : burnDps > 0 ? '#fb923c' : undefined;

    this.applyDirectDamageToUnit(
      attacker.factionId,
      rawAttack,
      target,
      isVisibleToPlayer,
      hitColor,
      attacker.def.armorShredAmount ?? 0,
      isAmbush,
      burnDps,
      burnDur,
      attacker.def.damageType ?? 'melee',
    );
  }

  performUnitAttackBuilding(
    attackerFactionId: FactionId,
    rawAttack: number,
    target: Building,
    isVisibleToPlayer: boolean,
    color = '#fbbf24',
    damageType: DamageType = 'melee',
  ): void {
    if (!target.alive) return;
    const mod = DAMAGE_TYPE_MODIFIERS[damageType];
    const isWall = isWallBuildingType(target.buildingType);
    const scaledAttack = Math.max(COMBAT_BALANCE.minDamage, rawAttack * (isWall ? mod.vsWall : mod.vsStructure));
    const dmg = target.applyDamage(scaledAttack);

    if (target.factionId === this.playerFactionId) {
      this.events.onUnderAttack?.(target.x, target.y, `${target.def.name} Under Attack!`);
    }

    if (isVisibleToPlayer || attackerFactionId === this.playerFactionId || target.factionId === this.playerFactionId) {
      this.events.onHitEffect({ x: target.x + (Math.random() - 0.5) * 18, y: target.y + (Math.random() - 0.5) * 18, color, radius: 12 });
      this.events.onFloatingText({
        x: target.x + (Math.random() - 0.5) * 26,
        y: target.y - target.radius * 0.5,
        text: `-${dmg}`,
        color: target.factionId === this.playerFactionId ? '#f87171' : '#fde047',
        size: 13,
        vy: -28,
        duration: 0.72,
      });
      this.events.onSound('hit');
    }

    if (!target.alive) {
      if (target.def.isHQ && target.factionId !== this.playerFactionId) {
        this.queensEliminated += 1;
        this.events.onRaidAlert(`${FACTIONS[target.factionId].name} Queen has fallen!`);
        this.events.onMinimapPing(target.x, target.y, '#fbbf24');
      }
      if (isVisibleToPlayer || target.factionId === this.playerFactionId || attackerFactionId === this.playerFactionId) {
        this.events.onHitEffect({ x: target.x, y: target.y, color: '#fb923c', radius: target.radius });
        this.events.onSound('unit_death');
      }
    }
  }
}
