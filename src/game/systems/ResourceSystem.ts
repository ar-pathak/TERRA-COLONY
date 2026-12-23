import { ENEMY_HQ_POS, PLAYER_HQ_POS, RESOURCE_META } from '../../config/constants';
import { FACTIONS } from '../../config/factions';
import type {
  FactionId,
  GameEventBus,
  ResourceBundle,
  ResourceType,
} from '../../types/game';
import type { Building } from '../entities/Building';
import { ResourceNode } from '../entities/ResourceNode';
import { clamp, dist, SeededRandom } from '../utils/noise';

/**
 * Manages resource node generation, faction stockpiles, dynamic storage caps,
 * and spending/refund transactions.
 */
export class ResourceSystem {
  nodes: ResourceNode[] = [];
  private stockpiles: Record<FactionId, ResourceBundle>;
  private caps: Record<FactionId, ResourceBundle>;
  private gatheredTotals: Record<FactionId, ResourceBundle>;
  private nextId: () => number;
  private events: GameEventBus;

  constructor(nextId: () => number, events: GameEventBus) {
    this.nextId = nextId;
    this.events = events;
    this.stockpiles = {
      black_ants: { ...FACTIONS.black_ants.startingResources },
      termites: { ...FACTIONS.termites.startingResources },
    };
    this.caps = {
      black_ants: { ...FACTIONS.black_ants.baseStorageCaps },
      termites: { ...FACTIONS.termites.baseStorageCaps },
    };
    this.gatheredTotals = {
      black_ants: { food: 0, material: 0, water: 0 },
      termites: { food: 0, material: 0, water: 0 },
    };
  }

  reset(): void {
    this.nodes = [];
    this.stockpiles = {
      black_ants: { ...FACTIONS.black_ants.startingResources },
      termites: { ...FACTIONS.termites.startingResources },
    };
    this.caps = {
      black_ants: { ...FACTIONS.black_ants.baseStorageCaps },
      termites: { ...FACTIONS.termites.baseStorageCaps },
    };
    this.gatheredTotals = {
      black_ants: { food: 0, material: 0, water: 0 },
      termites: { food: 0, material: 0, water: 0 },
    };
  }

  spawnMapResources(seed = 4207): void {
    this.nodes = [];
    const rng = new SeededRandom(seed + 1337);

    // 1. Guaranteed balanced home clusters near Player HQ (SW)
    this.spawnCluster('food', PLAYER_HQ_POS.x + 175, PLAYER_HQ_POS.y - 65, 3, 52, RESOURCE_META.food.defaultAmount, rng);
    this.spawnCluster('material', PLAYER_HQ_POS.x + 70, PLAYER_HQ_POS.y - 200, 3, 54, RESOURCE_META.material.defaultAmount, rng);
    this.spawnCluster('water', PLAYER_HQ_POS.x - 160, PLAYER_HQ_POS.y - 130, 2, 50, RESOURCE_META.water.defaultAmount, rng);

    // 2. Guaranteed balanced home clusters near AI HQ (NE)
    this.spawnCluster('food', ENEMY_HQ_POS.x - 175, ENEMY_HQ_POS.y + 65, 3, 52, RESOURCE_META.food.defaultAmount, rng);
    this.spawnCluster('material', ENEMY_HQ_POS.x - 70, ENEMY_HQ_POS.y + 200, 3, 54, RESOURCE_META.material.defaultAmount, rng);
    this.spawnCluster('water', ENEMY_HQ_POS.x + 160, ENEMY_HQ_POS.y + 130, 2, 50, RESOURCE_META.water.defaultAmount, rng);

    // 3. Secondary expansion clusters in each biome lobe
    this.spawnCluster('food', 980, 2240, 2, 55, RESOURCE_META.food.richAmount, rng);
    this.spawnCluster('material', 1080, 2760, 2, 58, RESOURCE_META.material.richAmount, rng);
    this.spawnCluster('water', 440, 2060, 2, 52, RESOURCE_META.water.richAmount, rng);

    this.spawnCluster('food', 2220, 960, 2, 55, RESOURCE_META.food.richAmount, rng);
    this.spawnCluster('material', 2120, 440, 2, 58, RESOURCE_META.material.richAmount, rng);
    this.spawnCluster('water', 2760, 1140, 2, 52, RESOURCE_META.water.richAmount, rng);

    // 4. Rich contested neutral middle clusters (encourage skirmishes & expansion!)
    this.spawnCluster('food', 1600, 1600, 3, 68, RESOURCE_META.food.richAmount, rng);
    this.spawnCluster('material', 1320, 1280, 3, 64, RESOURCE_META.material.richAmount, rng);
    this.spawnCluster('water', 1880, 1920, 3, 64, RESOURCE_META.water.richAmount, rng);

    // Flank clusters (NW and SE)
    this.spawnCluster('food', 780, 880, 3, 64, RESOURCE_META.food.richAmount, rng);
    this.spawnCluster('water', 920, 1080, 2, 58, RESOURCE_META.water.defaultAmount, rng);
    this.spawnCluster('material', 2400, 2280, 3, 64, RESOURCE_META.material.richAmount, rng);
    this.spawnCluster('water', 2240, 2060, 2, 58, RESOURCE_META.water.defaultAmount, rng);

    // Extra scattered forage spots
    const types: ResourceType[] = ['food', 'material', 'water'];
    for (let i = 0; i < 14; i++) {
      const rx = rng.range(320, 2880);
      const ry = rng.range(320, 2880);
      if (dist(rx, ry, PLAYER_HQ_POS.x, PLAYER_HQ_POS.y) < 340) continue;
      if (dist(rx, ry, ENEMY_HQ_POS.x, ENEMY_HQ_POS.y) < 340) continue;
      const tooClose = this.nodes.some((n) => dist(n.x, n.y, rx, ry) < 120);
      if (tooClose) continue;
      const type = types[i % types.length];
      this.nodes.push(new ResourceNode(this.nextId(), type, rx, ry, RESOURCE_META[type].defaultAmount));
    }
  }

  private spawnCluster(
    type: ResourceType,
    cx: number,
    cy: number,
    count: number,
    spread: number,
    amountEach: number,
    rng: SeededRandom,
  ): void {
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 + rng.range(-0.35, 0.35);
      const r = count === 1 ? 0 : rng.range(spread * 0.55, spread);
      const nx = clamp(cx + Math.cos(angle) * r, 96, 3104);
      const ny = clamp(cy + Math.sin(angle) * r, 96, 3104);
      this.nodes.push(new ResourceNode(this.nextId(), type, nx, ny, amountEach));
    }
  }

  recomputeCaps(factionId: FactionId, buildings: Building[]): void {
    const base = FACTIONS[factionId].baseStorageCaps;
    const cap: ResourceBundle = {
      food: base.food,
      material: base.material,
      water: base.water,
    };

    for (const b of buildings) {
      if (!b.alive || !b.isConstructed || b.factionId !== factionId) continue;
      cap.food += b.def.storageBonus.food ?? 0;
      cap.material += b.def.storageBonus.material ?? 0;
      cap.water += b.def.storageBonus.water ?? 0;
    }

    this.caps[factionId] = cap;
    // Ensure stockpile never exceeds newly lowered cap (e.g. if Storage Pit destroyed)
    this.stockpiles[factionId].food = Math.min(this.stockpiles[factionId].food, cap.food);
    this.stockpiles[factionId].material = Math.min(this.stockpiles[factionId].material, cap.material);
    this.stockpiles[factionId].water = Math.min(this.stockpiles[factionId].water, cap.water);
  }

  getStockpile(factionId: FactionId): ResourceBundle {
    return this.stockpiles[factionId];
  }

  getCaps(factionId: FactionId): ResourceBundle {
    return this.caps[factionId];
  }

  getGatheredTotals(factionId: FactionId): ResourceBundle {
    return this.gatheredTotals[factionId];
  }

  canAfford(factionId: FactionId, cost: ResourceBundle): boolean {
    const s = this.stockpiles[factionId];
    return s.food >= cost.food && s.material >= cost.material && s.water >= cost.water;
  }

  spend(factionId: FactionId, cost: ResourceBundle): boolean {
    if (!this.canAfford(factionId, cost)) return false;
    const s = this.stockpiles[factionId];
    s.food -= cost.food;
    s.material -= cost.material;
    s.water -= cost.water;
    return true;
  }

  refund(factionId: FactionId, cost: ResourceBundle): void {
    const s = this.stockpiles[factionId];
    const c = this.caps[factionId];
    s.food = Math.min(c.food, s.food + cost.food);
    s.material = Math.min(c.material, s.material + cost.material);
    s.water = Math.min(c.water, s.water + cost.water);
  }

  deposit(factionId: FactionId, type: ResourceType, amount: number, popupX: number, popupY: number, isPlayer: boolean): number {
    if (amount <= 0) return 0;
    const s = this.stockpiles[factionId];
    const c = this.caps[factionId];
    const space = Math.max(0, c[type] - s[type]);
    const added = Math.min(space, amount);
    s[type] += added;
    this.gatheredTotals[factionId][type] += added;

    if (isPlayer) {
      if (added > 0) {
        this.events.onFloatingText({
          x: popupX,
          y: popupY - 24,
          text: `+${added}`,
          color: RESOURCE_META[type].lightColor,
          size: 14,
          vy: -36,
          duration: 0.95,
        });
        this.events.onSound('deposit');
      } else {
        this.events.onFloatingText({
          x: popupX,
          y: popupY - 24,
          text: `${RESOURCE_META[type].name} Full`,
          color: '#fb923c',
          size: 11,
          vy: -24,
          duration: 0.85,
        });
      }
    }
    return added;
  }

  getNodeById(id: number): ResourceNode | undefined {
    return this.nodes.find((n) => n.id === id && !n.depleted);
  }

  findNearestNode(x: number, y: number, type?: ResourceType): ResourceNode | null {
    let best: ResourceNode | null = null;
    let bestD = Infinity;
    for (const n of this.nodes) {
      if (n.depleted) continue;
      if (type && n.resourceType !== type) continue;
      const d = dist(x, y, n.x, n.y);
      if (d < bestD) {
        bestD = d;
        best = n;
      }
    }
    return best;
  }

  cleanupDepleted(): void {
    this.nodes = this.nodes.filter((n) => !n.depleted);
  }
}
