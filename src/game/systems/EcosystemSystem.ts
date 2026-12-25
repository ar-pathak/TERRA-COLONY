import { ECOSYSTEM_CONFIG, MAP_CENTER, NUTRITION_CONFIG } from '../../config/constants';
import { FACTIONS } from '../../config/factions';
import type { FactionId, GameEventBus, WeatherId } from '../../types/game';
import { ResourceNode } from '../entities/ResourceNode';
import type { Unit } from '../entities/Unit';
import { WorldBoss } from '../entities/WorldBoss';
import { clamp, dist } from '../utils/noise';
import type { CombatSystem } from './CombatSystem';
import type { ResourceSystem } from './ResourceSystem';
import type { SpatialHash } from './SpatialHash';

export interface AphidCluster {
  id: number;
  x: number;
  y: number;
  ownerId: FactionId | null;
  trickleTimer: number;
}

/**
 * Manages the Living Ecosystem:
 * - 3 animated Aphid Colonies generating passive Honeydew (Food) trickle for controlling factions
 * - Giant Stag Beetle roaming center borderlands (940 HP, telegraphed horn-charge knockback,
 *   drops 550-Food carcass + grants killer's Commander permanent +4 Armor & +15% Max HP!)
 * - Praying Mantis spawning during Dusk/Nightfall (lethal scythe predator, lureable into enemies!)
 */
export class EcosystemSystem {
  bosses: WorldBoss[] = [];
  aphids: AphidCluster[] = [];

  private beetleRespawnTimer = 0;
  private mantisSpawnedThisNight = false;
  private nextId: () => number;
  private events: GameEventBus;
  private resourceSystem: ResourceSystem;
  private combatSystem: CombatSystem;
  private queryBuf: Unit[] = [];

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
    this.bosses = [];
    this.aphids = [];
    this.beetleRespawnTimer = 0;
    this.mantisSpawnedThisNight = false;
  }

  spawnEcosystem(): void {
    this.bosses = [];
    this.aphids = [
      { id: this.nextId(), x: 6400, y: 7900, ownerId: null, trickleTimer: 0 }, // Inside western Ancient Roots
      { id: this.nextId(), x: 4600, y: 12100, ownerId: null, trickleTimer: 0 }, // Near SW Green Meadows
      { id: this.nextId(), x: 10900, y: 10200, ownerId: null, trickleTimer: 0 }, // Near SE/Center route
      { id: this.nextId(), x: 12200, y: 4200, ownerId: null, trickleTimer: 0 }, // Inside NE Rotten Forest
    ];
    // Spawn Giant Stag Beetle roaming center borderlands
    this.bosses.push(new WorldBoss(this.nextId(), 'stag_beetle', MAP_CENTER.x + 220, MAP_CENTER.y - 180));
  }

  update(
    dt: number,
    weather: WeatherId,
    spatialHash: SpatialHash<Unit>,
    playerFactionId: FactionId,
    isVisibleToPlayer: (x: number, y: number) => boolean,
    grantCommanderChitinUpgrade: (factionId: FactionId) => void,
    getAphidTrickleMult?: (factionId: FactionId) => number,
  ): void {
    // 1. Update Aphid Colonies (passive Honeydew Food trickle, boosted +50% by Biological Queen!)
    for (const ac of this.aphids) {
      const near = spatialHash.queryRadius(ac.x, ac.y, 130, this.queryBuf);
      const present = new Set<FactionId>();
      for (let i = 0; i < near.length; i++) {
        const u = near[i];
        if (!u.alive) continue;
        if (dist(u.x, u.y, ac.x, ac.y) <= 125) present.add(u.factionId);
      }
      if (present.size === 1) {
        const [f] = Array.from(present);
        ac.ownerId = f;
      }

      if (ac.ownerId) {
        ac.trickleTimer += dt;
        if (ac.trickleTimer >= ECOSYSTEM_CONFIG.aphidTrickleInterval) {
          ac.trickleTimer = 0;
          const mult = getAphidTrickleMult ? getAphidTrickleMult(ac.ownerId) : 1;
          this.resourceSystem.deposit(
            ac.ownerId,
            'food',
            Math.round(ECOSYSTEM_CONFIG.aphidFoodAmount * mult),
            ac.x,
            ac.y - 18,
            ac.ownerId === playerFactionId,
          );
        }
      }
    }

    // 2. Spawn / retreat Nightfall Praying Mantis
    if (weather === 'night') {
      if (!this.mantisSpawnedThisNight && !this.bosses.some((b) => b.alive && b.bossType === 'praying_mantis')) {
        this.mantisSpawnedThisNight = true;
        const m = new WorldBoss(this.nextId(), 'praying_mantis', MAP_CENTER.x - 360, MAP_CENTER.y + 340);
        this.bosses.push(m);
        this.events.onRaidAlert('Nightfall Predator: Praying Mantis prowls the center!');
        this.events.onMinimapPing(m.x, m.y, '#4ade80');
      }
    } else {
      this.mantisSpawnedThisNight = false;
      for (const b of this.bosses) {
        if (b.alive && b.bossType === 'praying_mantis') {
          b.alive = false;
        }
      }
    }

    // 3. Respawn Stag Beetle slowly if defeated
    if (!this.bosses.some((b) => b.alive && b.bossType === 'stag_beetle')) {
      this.beetleRespawnTimer += dt;
      if (this.beetleRespawnTimer >= ECOSYSTEM_CONFIG.stagBeetle.respawnDelay) {
        this.beetleRespawnTimer = 0;
        const b = new WorldBoss(this.nextId(), 'stag_beetle', MAP_CENTER.x, MAP_CENTER.y);
        this.bosses.push(b);
        this.events.onRaidAlert('A Giant Stag Beetle has emerged in the Borderlands!');
        this.events.onMinimapPing(b.x, b.y, '#f59e0b');
      }
    }

    // 4. Tick each living World Boss AI
    for (const boss of this.bosses) {
      if (!boss.alive) {
        if (boss.bossType === 'stag_beetle') {
          this.handleStagBeetleDefeat(boss, playerFactionId, grantCommanderChitinUpgrade);
        }
        continue;
      }

      if (boss.hurtFlashTimer > 0) boss.hurtFlashTimer = Math.max(0, boss.hurtFlashTimer - dt);
      if (boss.attackCooldown > 0) boss.attackCooldown = Math.max(0, boss.attackCooldown - dt);
      if (boss.chargeCooldown > 0) boss.chargeCooldown = Math.max(0, boss.chargeCooldown - dt);
      boss.tickStatusEffects(dt);

      const vis = isVisibleToPlayer(boss.x, boss.y);

      // Telegraphed Stag Beetle horn charge!
      if (boss.chargeTelegraphTimer > 0) {
        boss.chargeTelegraphTimer = Math.max(0, boss.chargeTelegraphTimer - dt);
        if (boss.chargeTelegraphTimer === 0) {
          this.executeHornCharge(boss, spatialHash, vis);
        }
        continue;
      }

      // Scan nearest unit from ANY faction
      const nearUnits = spatialHash.queryRadius(boss.x, boss.y, boss.aggroRange, this.queryBuf);
      let target: Unit | null = null;
      let bestD = boss.aggroRange;
      for (let i = 0; i < nearUnits.length; i++) {
        const u = nearUnits[i];
        if (!u.alive) continue;
        const d = dist(boss.x, boss.y, u.x, u.y);
        if (d < bestD) {
          bestD = d;
          target = u;
        }
      }

      if (target) {
        const dx = target.x - boss.x;
        const dy = target.y - boss.y;
        const d = Math.hypot(dx, dy) || 1;
        boss.angle = Math.atan2(dy, dx);

        if (boss.bossType === 'stag_beetle' && boss.chargeCooldown <= 0 && d < 140 && d > 36) {
          boss.chargeCooldown = ECOSYSTEM_CONFIG.stagBeetle.chargeCooldown;
          boss.chargeTelegraphTimer = 0.7; // Clear visual windup!
          boss.chargeTargetAngle = boss.angle;
          continue;
        }

        if (d > boss.radius + target.radius + 10) {
          boss.x += (dx / d) * boss.speed * dt;
          boss.y += (dy / d) * boss.speed * dt;
          boss.animTimer += dt * 4.5;
        } else if (boss.attackCooldown <= 0) {
          boss.attackCooldown = boss.bossType === 'praying_mantis' ? 0.95 : 1.3;
          this.combatSystem.applyDirectDamageToUnit(
            'neutral',
            boss.attack,
            target,
            vis,
            boss.bossType === 'praying_mantis' ? '#4ade80' : '#f59e0b',
          );
        }
      } else {
        // Gentle patrol around center borderlands
        const dx = boss.patrolTargetX - boss.x;
        const dy = boss.patrolTargetY - boss.y;
        const d = Math.hypot(dx, dy);
        if (d < 24) {
          const a = Math.random() * Math.PI * 2;
          const r = 180 + Math.random() * 480;
          boss.patrolTargetX = clamp(MAP_CENTER.x + Math.cos(a) * r, 2400, 14000);
          boss.patrolTargetY = clamp(MAP_CENTER.y + Math.sin(a) * r, 2400, 14000);
        } else {
          boss.angle = Math.atan2(dy, dx);
          boss.x += (dx / d) * (boss.speed * 0.55) * dt;
          boss.y += (dy / d) * (boss.speed * 0.55) * dt;
          boss.animTimer += dt * 2.8;
        }
      }
    }

    this.bosses = this.bosses.filter((b) => b.alive);
  }

  private executeHornCharge(boss: WorldBoss, spatialHash: SpatialHash<Unit>, vis: boolean): void {
    const dirX = Math.cos(boss.chargeTargetAngle);
    const dirY = Math.sin(boss.chargeTargetAngle);
    boss.x = clamp(boss.x + dirX * 92, 320, 16060);
    boss.y = clamp(boss.y + dirY * 92, 320, 16060);

    const victims = spatialHash.queryRadius(boss.x, boss.y, 92, this.queryBuf);
    for (let i = 0; i < victims.length; i++) {
      const v = victims[i];
      if (!v.alive) continue;
      this.combatSystem.applyDirectDamageToUnit('neutral', boss.attack * 1.35, v, vis, '#fbbf24');
      v.x += dirX * ECOSYSTEM_CONFIG.stagBeetle.chargeKnockback;
      v.y += dirY * ECOSYSTEM_CONFIG.stagBeetle.chargeKnockback;
    }
    if (vis) {
      this.events.onHitEffect({ x: boss.x, y: boss.y, color: '#f59e0b', radius: 36 });
      this.events.onSound('cleave');
    }
  }

  private handleStagBeetleDefeat(
    boss: WorldBoss,
    playerFactionId: FactionId,
    grantCommanderChitinUpgrade: (factionId: FactionId) => void,
  ): void {
    // Drop rich temporary 550-Food Carcass ResourceNode + immediate Protein bounty!
    this.resourceSystem.nodes.push(
      new ResourceNode(this.nextId(), 'food', boss.x, boss.y, ECOSYSTEM_CONFIG.stagBeetle.foodCarcassAmount, true),
    );
    const killer = boss.lastAttackerFactionId ?? playerFactionId;
    this.resourceSystem.deposit(
      killer,
      'food',
      NUTRITION_CONFIG.bossKillProtein,
      boss.x,
      boss.y - 20,
      killer === playerFactionId,
      'protein',
    );
    grantCommanderChitinUpgrade(killer);
    const killerName = FACTIONS[killer].name;
    this.events.onRaidAlert(`${killerName} slew the Giant Stag Beetle! (+550 Food & Chitin Upgrade)`);
    this.events.onMinimapPing(boss.x, boss.y, '#facc15');
    this.events.onSound('levelup');
  }
}
