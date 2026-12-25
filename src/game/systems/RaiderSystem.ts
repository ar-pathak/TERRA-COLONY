import { MAP_HEIGHT, MAP_WIDTH, PLAYER_HQ_POS } from '../../config/constants';
import type { GameEventBus, RaiderCampSnapshot } from '../../types/game';
import type { BattlefieldRemainsSystem } from './BattlefieldRemainsSystem';
import type { ResourceSystem } from './ResourceSystem';
import { dist, SeededRandom } from '../utils/noise';

export interface RaiderCamp {
  id: number;
  x: number;
  y: number;
  foodStored: number;
  raiderCount: number;
  raidTimer: number;
  scavengeTimer: number;
}

/**
 * Independent Raider Camps & Scavengers roaming the 16384x16384 wilderness:
 * - Opportunistically raid exposed food nodes and scavenge battlefield remains
 * - Periodically send small nuisance theft waves unless cleared by player/AI armies
 */
export class RaiderSystem {
  camps: RaiderCamp[] = [];
  private nextId: () => number;
  private events: GameEventBus;
  private resourceSystem: ResourceSystem;
  private remainsSystem: BattlefieldRemainsSystem;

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
  }

  spawnCamps(seed: number): void {
    this.camps = [];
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
        raidTimer: 55 + rng.range(0, 50),
        scavengeTimer: 12 + rng.range(0, 12),
      });
    }
  }

  update(dt: number): void {
    for (const camp of this.camps) {
      camp.scavengeTimer -= dt;
      if (camp.scavengeTimer <= 0) {
        camp.scavengeTimer = 18;
        const nearRemains = this.remainsSystem.findNearest(camp.x, camp.y, 1600);
        if (nearRemains) {
          const got = this.remainsSystem.harvestAt(nearRemains.id, 30);
          camp.foodStored += got.food;
        }
      }

      camp.raidTimer -= dt;
      if (camp.raidTimer <= 0) {
        camp.raidTimer = 95;
        // Opportunistic food theft from nearby exposed nodes
        const nearNode = this.resourceSystem.findNearestNode(camp.x, camp.y, 'food');
        if (nearNode && dist(camp.x, camp.y, nearNode.x, nearNode.y) < 2200) {
          const stolen = nearNode.harvest(24);
          camp.foodStored += stolen;
          if (stolen > 0 && dist(camp.x, camp.y, PLAYER_HQ_POS.x, PLAYER_HQ_POS.y) < 3800) {
            this.events.onMinimapPing(nearNode.x, nearNode.y, '#fb7185');
          }
        }
      }
    }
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
}
