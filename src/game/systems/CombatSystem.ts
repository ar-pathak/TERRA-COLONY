import { FACTIONS } from '../../config/factions';
import type { FactionId, GameEventBus } from '../../types/game';
import type { Building } from '../entities/Building';
import type { Unit } from '../entities/Unit';
import { dist } from '../utils/noise';

/**
 * Handles auto-aggro scanning, biome-scaled attack speed & damage,
 * Red Fire Ant burn/venom DoT, Spider ambush burst, and Fog-aware popups.
 */
export class CombatSystem {
  private events: GameEventBus;
  private playerFactionId: FactionId;
  private enemiesDefeated = 0;
  private unitsLost = 0;
  private queensEliminated = 0;

  constructor(events: GameEventBus, playerFactionId: FactionId) {
    this.events = events;
    this.playerFactionId = playerFactionId;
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

  findNearestEnemyUnit(unit: Unit, units: Unit[], maxRange: number): Unit | null {
    let best: Unit | null = null;
    let bestDist = maxRange;
    for (const other of units) {
      if (!other.alive || other.factionId === unit.factionId) continue;
      const d = dist(unit.x, unit.y, other.x, other.y);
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

  performUnitAttackUnit(attacker: Unit, target: Unit, isVisibleToPlayer: boolean): void {
    if (!attacker.alive || !target.alive) return;
    let rawAttack = attacker.effectiveAttack;

    // Spider ambush bonus against healthy prey (>75% HP)
    let isAmbush = false;
    if (attacker.def.ambushMultiplier && target.hp / target.maxHp >= 0.75) {
      rawAttack *= attacker.def.ambushMultiplier;
      isAmbush = true;
    }

    const dmg = target.applyDamage(rawAttack);
    attacker.attackCooldownTimer = attacker.effectiveAttackCooldown;
    attacker.angle = Math.atan2(target.y - attacker.y, target.x - attacker.x);

    // Red Fire Ant venom/burn DoT
    if (attacker.def.dotDamagePerSec && attacker.def.dotDuration && target.alive) {
      target.applyBurn(attacker.def.dotDamagePerSec, attacker.def.dotDuration);
    }

    if (isVisibleToPlayer || attacker.factionId === this.playerFactionId || target.factionId === this.playerFactionId) {
      const hitColor = isAmbush
        ? '#e879f9'
        : attacker.def.dotDamagePerSec
          ? '#fb923c'
          : target.biome.damageReduction > 0
            ? '#fde68a'
            : FACTIONS[attacker.factionId].palette.highlight;

      this.events.onHitEffect({ x: target.x, y: target.y, color: hitColor, radius: isAmbush ? 13 : 10 });
      this.events.onFloatingText({
        x: target.x + (Math.random() - 0.5) * 10,
        y: target.y - target.radius - 6,
        text: isAmbush ? `-${dmg}!` : `-${dmg}`,
        color: target.factionId === this.playerFactionId ? '#fca5a5' : isAmbush ? '#f0abfc' : '#fef08a',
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
      } else if (attacker.factionId === this.playerFactionId) {
        this.enemiesDefeated += 1;
      }
    }
  }

  performUnitAttackBuilding(attacker: Unit, target: Building, isVisibleToPlayer: boolean): void {
    if (!attacker.alive || !target.alive) return;
    const rawAttack = attacker.effectiveAttack;
    const dmg = target.applyDamage(rawAttack);
    attacker.attackCooldownTimer = attacker.effectiveAttackCooldown;
    attacker.angle = Math.atan2(target.y - attacker.y, target.x - attacker.x);

    if (isVisibleToPlayer || attacker.factionId === this.playerFactionId || target.factionId === this.playerFactionId) {
      const px = attacker.x + Math.cos(attacker.angle) * (attacker.radius + 6);
      const py = attacker.y + Math.sin(attacker.angle) * (attacker.radius + 6);
      this.events.onHitEffect({ x: px, y: py, color: '#fbbf24', radius: 12 });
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
      if (isVisibleToPlayer || target.factionId === this.playerFactionId || attacker.factionId === this.playerFactionId) {
        this.events.onHitEffect({ x: target.x, y: target.y, color: '#fb923c', radius: target.radius });
        this.events.onSound('unit_death');
      }
    }
  }
}
