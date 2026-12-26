import { MAP_HEIGHT, MAP_WIDTH, PLAYER_HQ_POS } from '../../config/constants';
import type { GameEventBus, RaiderCampSnapshot, RoamerRaiderSnapshot } from '../../types/game';
import type { Unit } from '../entities/Unit';
import { dist, SeededRandom } from '../utils/noise';
import type { BattlefieldRemainsSystem } from './BattlefieldRemainsSystem';
import type { ResourceSystem } from './ResourceSystem';
import type { SpatialHash } from './SpatialHash';

export interface RaiderCamp {
  id: number;
  x: number;
  y: number;
  foodStored: number;
  raiderCount: number;
  raidTimer: number;
  scavengeTimer: number;
}

export interface RoamerRaider {
  id: number;
  campId: number;
  x: number;
  y: number;
  targetX: number;
  targetY: number;
  hp: number;
  maxHp: number;
  carryingFood: number;
  returning: boolean;
  alive: boolean;
}

/**
 * Independent Raider Camps & Physical Roaming Scavengers (final transform):
 * - Spawns visible rust-crimson scavenger squads that physically march to food nodes / remains
 * - Steals real resources, fights nearby defenders, drops carried loot into remains when killed
 */
export class RaiderSystem {
  camps: RaiderCamp[] = [];
  squads: RoamerRaider[] = [];
  private nextId: () => number;
  private events: GameEventBus;
  private resourceSystem: ResourceSystem;
  private remainsSystem: BattlefieldRemainsSystem;
  private queryBuf: Unit[] = [];

  constructor(
    nextId: () => number,
    events: GameEventBus,
    resourceSystem: ResourceSystem,
    remainsSystem: BattlefieldRemainsSystem,
  ) {
    this.nextId = nextId;
    this.events = events;
    this.resourceSystem = resourceSystem;
    this.remainsSystem = remainsSystem;
  }

  reset(): void {
    this.camps = [];
    this.squads = [];
  }

  spawnCamps(seed: number): void {
    this.camps = [];
    this.squads = [];
    const rng = new SeededRandom(seed + 8821);
    let attempts = 0;
    while (this.camps.length < 5 && attempts < 80) {
      attempts += 1;
      const x = rng.range(1800, MAP_WIDTH - 1800);
      const y = rng.range(1800, MAP_HEIGHT - 1800);
      if (dist(x, y, PLAYER_HQ_POS.x, PLAYER_HQ_POS.y) < 2800) continue;
      if (this.camps.some((c) => dist(c.x, c.y, x, y) < 2600)) continue;
      this.camps.push({
        id: this.nextId(),
        x,
        y,
        foodStored: 80 + Math.round(rng.range(0, 90)),
        raiderCount: rng.int(2, 4),
        raidTimer: 32 + rng.range(0, 35),
        scavengeTimer: 12 + rng.range(0, 10),
      });
    }
  }

  update(dt: number, spatialHash?: SpatialHash<Unit>): void {
    for (const camp of this.camps) {
      camp.scavengeTimer -= dt;
      if (camp.scavengeTimer <= 0) {
        camp.scavengeTimer = 20;
        const nearRemains = this.remainsSystem.findNearest(camp.x, camp.y, 1600);
        if (nearRemains) {
          this.spawnSquad(camp, nearRemains.x, nearRemains.y);
        }
      }

      camp.raidTimer -= dt;
      if (camp.raidTimer <= 0) {
        camp.raidTimer = 68;
        const nearNode = this.resourceSystem.findNearestNode(camp.x, camp.y, 'food');
        if (nearNode && dist(camp.x, camp.y, nearNode.x, nearNode.y) < 2600) {
          this.spawnSquad(camp, nearNode.x, nearNode.y);
          if (dist(camp.x, camp.y, PLAYER_HQ_POS.x, PLAYER_HQ_POS.y) < 4200) {
            this.events.onMinimapPing(nearNode.x, nearNode.y, '#fb7185');
          }
        }
      }
    }

    // Move & resolve physical roaming raider squads
    for (const r of this.squads) {
      if (!r.alive) continue;
      const camp = this.camps.find((c) => c.id === r.campId);
      if (!camp) {
        r.alive = false;
        continue;
      }

      const gx = r.returning ? camp.x : r.targetX;
      const gy = r.returning ? camp.y : r.targetY;
      const d = dist(r.x, r.y, gx, gy);
      const speed = r.returning ? 62 : 76;

      if (d > 24) {
        r.x += ((gx - r.x) / d) * speed * dt;
        r.y += ((gy - r.y) / d) * speed * dt;
      } else if (!r.returning) {
        // Harvest real food from nearby remains or food node at target
        const rem = this.remainsSystem.findNearest(r.x, r.y, 120);
        if (rem) {
          r.carryingFood += this.remainsSystem.harvestAt(rem.id, 30).food;
        } else {
          const node = this.resourceSystem.findNearestNode(r.x, r.y, 'food');
          if (node && dist(node.x, node.y, r.x, r.y) < 120) {
            r.carryingFood += node.harvest(24);
          }
        }
        r.returning = true;
      } else {
        camp.foodStored += r.carryingFood;
        r.alive = false;
        continue;
      }

      // Take damage if intercepted by defending colony combat units
      if (spatialHash) {
        const near = spatialHash.queryRadius(r.x, r.y, 95, this.queryBuf);
        for (let i = 0; i < near.length; i++) {
          const u = near[i];
          if (u.alive && !u.def.canGather) {
            r.hp -= Math.max(4, u.effectiveAttack * 0.45) * dt * 2.2;
            if (r.hp <= 0) {
              r.alive = false;
              const drop = Math.max(12, Math.round(r.carryingFood + 14));
              this.remainsSystem.spawnRemains('Defeated Raider Pack', r.x, r.y, drop, Math.round(drop * 0.5));
              break;
            }
          }
        }
      }
    }

    this.squads = this.squads.filter((s) => s.alive);
  }

  private spawnSquad(camp: RaiderCamp, targetX: number, targetY: number): void {
    const activeForCamp = this.squads.filter((s) => s.alive && s.campId === camp.id).length;
    if (activeForCamp >= 2 || this.squads.length >= 12) return;
    this.squads.push({
      id: this.nextId(),
      campId: camp.id,
      x: camp.x,
      y: camp.y,
      targetX,
      targetY,
      hp: 95,
      maxHp: 95,
      carryingFood: 0,
      returning: false,
      alive: true,
    });
  }

  getSnapshots(): RaiderCampSnapshot[] {
    return this.camps.map((c) => ({
      id: c.id,
      x: c.x,
      y: c.y,
      foodStored: Math.round(c.foodStored),
      raiderCount: c.raiderCount,
    }));
  }

  getSquadSnapshots(): RoamerRaiderSnapshot[] {
    return this.squads
      .filter((s) => s.alive)
      .map((s) => ({
        id: s.id,
        campId: s.campId,
        x: Math.round(s.x),
        y: Math.round(s.y),
        hp: Math.ceil(s.hp),
        maxHp: s.maxHp,
        carryingFood: Math.round(s.carryingFood),
        returning: s.returning,
      }));
  }
}
