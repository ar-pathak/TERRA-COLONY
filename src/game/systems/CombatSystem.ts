import { FACTIONS } from '../../config/factions';
import type { FactionId, GameEventBus } from '../../types/game';
import type { Building } from '../entities/Building';
import type { Unit } from '../entities/Unit';
import { dist } from '../utils/noise';

/**
 * Handles auto-aggro target scanning, pursuit, melee attacks modified by biome buffs,
 * hit effects, floating damage numbers, and casualty accounting.
 */
export class CombatSystem {
  private events: GameEventBus;
  private playerFactionId: FactionId;
  private enemiesDefeated = 0;
  private unitsLost = 0;

  constructor(events: GameEventBus, playerFactionId: FactionId) {
    this.events = events;
    this.playerFactionId = playerFactionId;
  }

  reset(): void {
    this.enemiesDefeated = 0;
    this.unitsLost = 0;
  }

  getEnemiesDefeated(): number {
    return this.enemiesDefeated;
  }

  getUnitsLost(): number {
    return this.unitsLost;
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

  performUnitAttackUnit(attacker: Unit, target: Unit): void {
    if (!attacker.alive || !target.alive) return;
    const rawAttack = attacker.effectiveAttack;
    const dmg = target.applyDamage(rawAttack);
    attacker.attackCooldownTimer = attacker.def.attackCooldown;
    attacker.angle = Math.atan2(target.y - attacker.y, target.x - attacker.x);

    const hitColor = target.biome.damageReduction > 0 ? '#fde68a' : FACTIONS[attacker.factionId].palette.highlight;
    this.events.onHitEffect({ x: target.x, y: target.y, color: hitColor, radius: 10 });
    this.events.onFloatingText({
      x: target.x + (Math.random() - 0.5) * 10,
      y: target.y - target.radius - 6,
      text: `-${dmg}`,
      color: target.factionId === this.playerFactionId ? '#fca5a5' : '#fef08a',
      size: dmg >= 14 ? 14 : 12,
      vy: -32,
      duration: 0.7,
    });
    this.events.onSound('hit');

    if (!target.alive) {
      this.events.onSound('unit_death');
      if (target.factionId === this.playerFactionId) {
        this.unitsLost += 1;
      } else {
        this.enemiesDefeated += 1;
      }
    }
  }

  performUnitAttackBuilding(attacker: Unit, target: Building): void {
    if (!attacker.alive || !target.alive) return;
    const rawAttack = attacker.effectiveAttack;
    const dmg = target.applyDamage(rawAttack);
    attacker.attackCooldownTimer = attacker.def.attackCooldown;
    attacker.angle = Math.atan2(target.y - attacker.y, target.x - attacker.x);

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

    if (!target.alive) {
      this.events.onHitEffect({ x: target.x, y: target.y, color: '#fb923c', radius: target.radius });
      this.events.onSound('unit_death');
    }
  }
}
