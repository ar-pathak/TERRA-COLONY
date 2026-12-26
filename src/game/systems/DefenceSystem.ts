import { COMBAT_BALANCE, TRAP_DEFINITIONS } from '../../config/combatBalance';
import { isWallBuildingType, WALL_EQUIPMENT_CATALOG } from '../../config/fortifications';
import type { FactionId, GameEventBus, TrapType } from '../../types/game';
import type { Building } from '../entities/Building';
import { Trap } from '../entities/Trap';
import type { Unit } from '../entities/Unit';
import { dist } from '../utils/noise';
import type { CombatSystem } from './CombatSystem';
import type { ResourceSystem } from './ResourceSystem';
import type { SpatialHash } from './SpatialHash';

/**
 * Manages layered colony defence:
 * - Buildable surface Traps (Spike, Slowdown, Damage) with friendly/hostile SpatialHash checks & cooldowns
 * - Guard Post local armor aura (+2 ARM) & defender assignment
 * - Healing Chamber passive aura (+10 HP / 2s)
 * - Water Collector & Resource Processor passive economic trickles
 */
export class DefenceSystem {
  traps: Trap[] = [];
  private nextId: () => number;
  private events: GameEventBus;
  private resourceSystem: ResourceSystem;
  private combatSystem: CombatSystem;
  private queryBuf: Unit[] = [];
  private onTrapEvent?: (trap: Trap, triggered: boolean) => void;

  setOnTrapEvent(cb: (trap: Trap, triggered: boolean) => void): void {
    this.onTrapEvent = cb;
  }

  constructor(
    nextId: () => number,
    events: GameEventBus,
    resourceSystem: ResourceSystem,
    combatSystem: CombatSystem,
  ) {
    this.nextId = nextId;
    this.events = events;
    this.resourceSystem = resourceSystem;
    this.combatSystem = combatSystem;
  }

  reset(): void {
    this.traps = [];
  }

  placeTrap(factionId: FactionId, trapType: TrapType, x: number, y: number, isPlayer: boolean): Trap | null {
    const def = TRAP_DEFINITIONS[trapType];
    if (this.traps.some((t) => t.alive && t.factionId === factionId && dist(t.x, t.y, x, y) < 42)) {
      if (isPlayer) {
        this.events.onSound('error');
        this.events.onFloatingText({ x, y: y - 16, text: 'Trap too close!', color: '#f87171', size: 12, vy: -20, duration: 0.85 });
      }
      return null;
    }
    if (!this.resourceSystem.spend(factionId, def.cost)) {
      if (isPlayer) this.events.onSound('error');
      return null;
    }

    const trap = new Trap(this.nextId(), factionId, trapType, x, y);
    this.traps.push(trap);
    this.onTrapEvent?.(trap, false);
    if (isPlayer) {
      this.events.onSound('build_complete');
      this.events.onFloatingText({ x, y: y - 18, text: `${def.name} Armed`, color: '#fde047', size: 12, vy: -24, duration: 0.9 });
    }
    return trap;
  }

  hasTrapWorkshop(factionId: FactionId, buildings: Building[]): boolean {
    return buildings.some((b) => b.alive && b.isConstructed && b.factionId === factionId && b.buildingType === 'trap_workshop');
  }

  update(
    dt: number,
    buildings: Building[],
    units: Unit[],
    spatialHash: SpatialHash<Unit>,
    playerFactionId: FactionId,
    isVisibleToPlayer: (x: number, y: number) => boolean,
  ): void {
    // 1. Update Traps & trigger against HOSTILE units only
    const workshopBonusByFaction = new Map<FactionId, number>();
    for (const b of buildings) {
      if (b.alive && b.isConstructed && b.buildingType === 'trap_workshop') {
        workshopBonusByFaction.set(b.factionId, 1.25 + (b.level - 1) * 0.15);
      }
    }

    for (const trap of this.traps) {
      if (!trap.alive) continue;
      trap.tick(dt, workshopBonusByFaction.get(trap.factionId) ?? 1.0);
      if (!trap.isArmed) continue;

      const near = spatialHash.queryRadius(trap.x, trap.y, trap.radius + 14, this.queryBuf);
      const enemies = near.filter(
        (u) => u.alive && u.factionId !== trap.factionId && dist(u.x, u.y, trap.x, trap.y) <= trap.radius + u.radius * 0.5,
      );
      if (enemies.length === 0) continue;

      trap.trigger();
      this.onTrapEvent?.(trap, true);
      const vis = trap.factionId === playerFactionId || isVisibleToPlayer(trap.x, trap.y);
      for (const e of enemies) {
        if (trap.damage > 0) {
          this.combatSystem.applyDirectDamageToUnit(
            trap.factionId,
            trap.damage,
            e,
            vis,
            trap.trapType === 'damage_trap' ? '#a3e635' : trap.trapType === 'slow_trap' ? '#38bdf8' : '#fb923c',
            trap.armorShred,
            false,
            trap.burnDps,
            trap.burnDuration,
            trap.damageType,
          );
        }
        if (trap.slowDuration > 0 && e.alive) {
          e.applyWebSlow(trap.slowDuration);
        }
      }
      if (vis) {
        this.events.onHitEffect({
          x: trap.x,
          y: trap.y,
          color: trap.trapType === 'damage_trap' ? '#84cc16' : trap.trapType === 'slow_trap' ? '#38bdf8' : '#f97316',
          radius: 22,
        });
      }
    }

    // 2. Clear & apply Guard Post Armor Aura (+2 ARM)
    for (const u of units) {
      u.guardPostArmorBonus = 0;
    }

    // 3. Building Auras & Passive Economy Trickles
    for (const b of buildings) {
      if (!b.alive || !b.isConstructed) continue;

      if (b.buildingType === 'guard_post') {
        const allies = spatialHash.queryRadius(b.x, b.y, COMBAT_BALANCE.guardPostAuraRadius, this.queryBuf);
        for (let i = 0; i < allies.length; i++) {
          const a = allies[i];
          if (a.alive && a.factionId === b.factionId) {
            a.guardPostArmorBonus = Math.max(a.guardPostArmorBonus, COMBAT_BALANCE.guardPostArmorBonus + (b.level - 1));
          }
        }
      }

      if (b.buildingType === 'healing_chamber') {
        b.passiveTimer += dt;
        if (b.passiveTimer >= COMBAT_BALANCE.healingChamberInterval) {
          b.passiveTimer = 0;
          const allies = spatialHash.queryRadius(b.x, b.y, COMBAT_BALANCE.healingChamberRadius, this.queryBuf);
          let healedAny = false;
          for (let i = 0; i < allies.length; i++) {
            const a = allies[i];
            if (!a.alive || a.factionId !== b.factionId || a.hp >= a.maxHp) continue;
            const amount = COMBAT_BALANCE.healingChamberAmount + (b.level - 1) * 4;
            a.hp = Math.min(a.maxHp, a.hp + amount);
            a.burnTimer = 0;
            a.webSlowTimer = 0;
            healedAny = true;
          }
          if (healedAny && b.factionId === playerFactionId) {
            this.events.onHitEffect({ x: b.x, y: b.y, color: '#4ade80', radius: 34 });
          }
        }
      }

      if (b.def.passiveTrickle) {
        b.passiveTimer += dt;
        if (b.passiveTimer >= 10.0) {
          b.passiveTimer -= 10.0;
          const isPlayer = b.factionId === playerFactionId;
          const lvMult = 1 + (b.level - 1) * 0.45;
          const t = b.def.passiveTrickle;
          if (t.food) this.resourceSystem.deposit(b.factionId, 'food', (t.food / 6) * lvMult, b.x - 10, b.y - 20, isPlayer);
          if (t.material) this.resourceSystem.deposit(b.factionId, 'material', (t.material / 6) * lvMult, b.x, b.y - 26, isPlayer);
          if (t.water) this.resourceSystem.deposit(b.factionId, 'water', (t.water / 6) * lvMult, b.x + 10, b.y - 20, isPlayer);
        }
      }

      // 4. Mounted Wall Equipment (Thorn Launcher, Resin Sprayer, Stone Dropper, Spitter Platform, Pheromone Alarm, Mandible Guard)
      if (isWallBuildingType(b.buildingType) && b.mountedEquipment) {
        if (b.equipmentCooldown > 0) b.equipmentCooldown = Math.max(0, b.equipmentCooldown - dt);
        if (b.equipmentCooldown <= 0) {
          const eq = WALL_EQUIPMENT_CATALOG[b.mountedEquipment];
          const near = spatialHash.queryRadius(b.x, b.y, eq.range, this.queryBuf);
          const enemy = near.find((u) => u.alive && u.factionId !== b.factionId && dist(b.x, b.y, u.x, u.y) <= eq.range);
          if (enemy) {
            b.equipmentCooldown = eq.cooldown;
            const vis = b.factionId === playerFactionId || isVisibleToPlayer(b.x, b.y);
            if (b.mountedEquipment === 'pheromone_alarm') {
              const allies = spatialHash.queryRadius(b.x, b.y, eq.alarmRadius ?? 420, this.queryBuf);
              for (const a of allies) {
                if (a.alive && a.factionId === b.factionId) a.rallyTimer = Math.max(a.rallyTimer, 5.0);
              }
              if (b.factionId === playerFactionId) {
                this.events.onUnderAttack?.(b.x, b.y, 'Pheromone Alarm Triggered!');
              }
            } else if (eq.aoeRadius) {
              for (const v of near) {
                if (v.alive && v.factionId !== b.factionId && dist(enemy.x, enemy.y, v.x, v.y) <= eq.aoeRadius) {
                  this.combatSystem.applyDirectDamageToUnit(b.factionId, eq.damage, v, vis, eq.color, eq.armorShred ?? 0, false, 0, 0, eq.damageType);
                }
              }
            } else {
              this.combatSystem.applyDirectDamageToUnit(b.factionId, eq.damage, enemy, vis, eq.color, eq.armorShred ?? 0, false, 0, 0, eq.damageType);
              if (eq.slowDuration && enemy.alive) enemy.applyWebSlow(eq.slowDuration);
            }
          }
        }
      }
    }
  }
}
