import { TERRITORY_CONFIG } from '../../config/constants';
import { FACTIONS } from '../../config/factions';
import type { FactionId, GameEventBus, ResourceBundle, ResourceType, TerritorySnapshot } from '../../types/game';
import { TerritoryFlag } from '../entities/TerritoryFlag';
import type { Unit } from '../entities/Unit';
import { dist } from '../utils/noise';
import type { FogOfWarSystem } from './FogOfWarSystem';
import type { ResourceSystem } from './ResourceSystem';
import type { SpatialHash } from './SpatialHash';

export interface TerritoryBlueprint {
  name: string;
  bonusLabel: string;
  x: number;
  y: number;
  primaryResource: ResourceType;
  passiveTrickle: ResourceBundle;
}

export const TERRITORY_BLUEPRINTS: TerritoryBlueprint[] = [
  {
    name: 'Fallen Apple',
    bonusLabel: '+Food',
    x: 2150,
    y: 5710,
    primaryResource: 'food',
    passiveTrickle: { food: 11, material: 0, water: 2 },
  },
  {
    name: 'Sugar Spill',
    bonusLabel: '+Food',
    x: 3175,
    y: 6680,
    primaryResource: 'food',
    passiveTrickle: { food: 13, material: 0, water: 0 },
  },
  {
    name: 'Dew Pond',
    bonusLabel: '+Water',
    x: 2450,
    y: 2610,
    primaryResource: 'water',
    passiveTrickle: { food: 0, material: 2, water: 12 },
  },
  {
    name: 'Ancient Log',
    bonusLabel: '+Material',
    x: 5730,
    y: 2610,
    primaryResource: 'material',
    passiveTrickle: { food: 0, material: 14, water: 0 },
  },
  {
    name: 'Aphid Grove',
    bonusLabel: '+Honeydew',
    x: 3090,
    y: 4096,
    primaryResource: 'food',
    passiveTrickle: { food: 15, material: 0, water: 4 },
  },
  {
    name: 'Sunlit Ridge',
    bonusLabel: '+All',
    x: 4096,
    y: 4096,
    primaryResource: 'food',
    passiveTrickle: { food: 10, material: 10, water: 10 },
  },
  {
    name: 'Amber Basin',
    bonusLabel: '+Food/Mat',
    x: 5100,
    y: 4096,
    primaryResource: 'material',
    passiveTrickle: { food: 8, material: 11, water: 0 },
  },
  {
    name: 'Mossy Hollow',
    bonusLabel: '+Water/Mat',
    x: 5730,
    y: 5600,
    primaryResource: 'water',
    passiveTrickle: { food: 2, material: 8, water: 10 },
  },
];

/**
 * Manages the 8 Strategic Territory Capture Outposts across the 8192x8192 world:
 * - Uncontested capture in ~6s with radial progress ring
 * - Acts as a local resource drop-off outpost so Workers don't walk 3000px back to HQ
 * - Passive resource trickle & permanent vision radius around player-owned flags
 */
export class TerritorySystem {
  flags: TerritoryFlag[] = [];
  private nextId: () => number;
  private events: GameEventBus;
  private resourceSystem: ResourceSystem;
  private queryBuf: Unit[] = [];

  constructor(nextId: () => number, events: GameEventBus, resourceSystem: ResourceSystem) {
    this.nextId = nextId;
    this.events = events;
    this.resourceSystem = resourceSystem;
  }

  reset(): void {
    this.flags = [];
  }

  spawnTerritories(): void {
    this.flags = [];
    for (const bp of TERRITORY_BLUEPRINTS) {
      this.flags.push(new TerritoryFlag(this.nextId(), bp.name, bp.bonusLabel, bp.x, bp.y, { ...bp.passiveTrickle }));
    }
  }

  update(dt: number, spatialHash: SpatialHash<Unit>, playerFactionId: FactionId): void {
    for (const flag of this.flags) {
      // 1. Passive resource trickle when owned
      if (flag.ownerId) {
        flag.trickleTimer += dt;
        if (flag.trickleTimer >= TERRITORY_CONFIG.trickleInterval) {
          flag.trickleTimer = 0;
          const t = flag.passiveTrickle;
          const isPlayer = flag.ownerId === playerFactionId;
          if (t.food > 0) this.resourceSystem.deposit(flag.ownerId, 'food', t.food, flag.x - 12, flag.y - 24, isPlayer);
          if (t.material > 0) this.resourceSystem.deposit(flag.ownerId, 'material', t.material, flag.x + 12, flag.y - 24, isPlayer);
          if (t.water > 0) this.resourceSystem.deposit(flag.ownerId, 'water', t.water, flag.x, flag.y - 34, isPlayer);
        }
      }

      // 2. SpatialHash capture presence check (combat units & Commander only!)
      const near = spatialHash.queryRadius(flag.x, flag.y, flag.captureRadius, this.queryBuf);
      const present = new Set<FactionId>();
      for (let i = 0; i < near.length; i++) {
        const u = near[i];
        if (!u.alive || u.unitType === 'worker') continue;
        if (dist(u.x, u.y, flag.x, flag.y) <= flag.captureRadius) {
          present.add(u.factionId);
        }
      }

      if (present.size > 1) {
        flag.contested = true;
        continue;
      }

      flag.contested = false;
      if (present.size === 0) {
        // Slowly decay partial capture progress if abandoned
        if (flag.capturingFactionId && flag.capturingFactionId !== flag.ownerId && flag.captureProgress > 0) {
          flag.captureProgress = Math.max(0, flag.captureProgress - dt * 0.08);
          if (flag.captureProgress === 0) flag.capturingFactionId = null;
        }
        continue;
      }

      const [faction] = Array.from(present);
      if (faction === flag.ownerId) {
        flag.capturingFactionId = null;
        flag.captureProgress = 1;
        continue;
      }

      // Advance capture progress toward claiming this Territory Outpost!
      const rate = 1 / TERRITORY_CONFIG.captureTime;
      if (flag.capturingFactionId !== faction) {
        flag.capturingFactionId = faction;
        flag.captureProgress = 0;
      }
      flag.captureProgress = Math.min(1, flag.captureProgress + rate * dt);

      if (flag.captureProgress >= 1) {
        const prevOwner = flag.ownerId;
        flag.ownerId = faction;
        flag.capturingFactionId = null;
        flag.trickleTimer = 0;

        if (faction === playerFactionId) {
          this.events.onSound('levelup');
          this.events.onRaidAlert(`Captured ${flag.name}! (${flag.bonusLabel} Outpost)`);
          this.events.onMinimapPing(flag.x, flag.y, '#38bdf8');
        } else if (prevOwner === playerFactionId) {
          this.events.onSound('under_attack');
          this.events.onRaidAlert(`Lost ${flag.name} to ${FACTIONS[faction].name}!`);
          this.events.onMinimapPing(flag.x, flag.y, FACTIONS[faction].palette.accent);
        }
      }
    }
  }

  findNearestOwnedDropoff(factionId: FactionId, x: number, y: number): TerritoryFlag | null {
    let best: TerritoryFlag | null = null;
    let bestD = Infinity;
    for (const f of this.flags) {
      if (f.ownerId !== factionId) continue;
      const d = dist(x, y, f.x, f.y) - f.radius;
      if (d < bestD) {
        bestD = d;
        best = f;
      }
    }
    return best;
  }

  getOwnedCount(factionId: FactionId): number {
    let count = 0;
    for (const f of this.flags) if (f.ownerId === factionId) count += 1;
    return count;
  }

  getSnapshots(fog: FogOfWarSystem, playerFactionId: FactionId): TerritorySnapshot[] {
    return this.flags.map((f) => ({
      id: f.id,
      name: f.name,
      bonusLabel: f.bonusLabel,
      x: f.x,
      y: f.y,
      ownerId: f.ownerId,
      capturingFactionId: f.capturingFactionId,
      captureProgress: f.captureProgress,
      contested: f.contested,
      explored: f.ownerId === playerFactionId || fog.isExplored(f.x, f.y),
    }));
  }
}
