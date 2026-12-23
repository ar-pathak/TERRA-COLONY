import { RESOURCE_META } from '../../config/constants';
import { FACTION_IDS, FACTIONS } from '../../config/factions';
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
 * Manages resource clusters for the 4-corner living world, dynamic caps,
 * and spending/deposit transactions for all 4 factions.
 */
export class ResourceSystem {
  nodes: ResourceNode[] = [];
  private stockpiles: Record<FactionId, ResourceBundle>;
  private caps: Record<FactionId, ResourceBundle>;
  private gatheredTotals: Record<FactionId, ResourceBundle>;
  private foodZeroTimers: Record<FactionId, number> = {
    black_ants: 0,
    termites: 0,
    red_fire_ants: 0,
    spiders: 0,
  };
  private recentFoodIn: Record<FactionId, Array<{ time: number; amount: number }>> = {
    black_ants: [],
    termites: [],
    red_fire_ants: [],
    spiders: [],
  };
  private simTime = 0;
  private nextId: () => number;
  private events: GameEventBus;

  constructor(nextId: () => number, events: GameEventBus) {
    this.nextId = nextId;
    this.events = events;
    this.stockpiles = this.createInitialBundles('start');
    this.caps = this.createInitialBundles('cap');
    this.gatheredTotals = this.createInitialBundles('zero');
  }

  private createInitialBundles(mode: 'start' | 'cap' | 'zero'): Record<FactionId, ResourceBundle> {
    const out = {} as Record<FactionId, ResourceBundle>;
    for (const id of FACTION_IDS) {
      out[id] =
        mode === 'start'
          ? { ...FACTIONS[id].startingResources }
          : mode === 'cap'
            ? { ...FACTIONS[id].baseStorageCaps }
            : { food: 0, material: 0, water: 0 };
    }
    return out;
  }

  reset(): void {
    this.nodes = [];
    this.stockpiles = this.createInitialBundles('start');
    this.caps = this.createInitialBundles('cap');
    this.gatheredTotals = this.createInitialBundles('zero');
    this.simTime = 0;
    for (const id of FACTION_IDS) {
      this.foodZeroTimers[id] = 0;
      this.recentFoodIn[id] = [];
    }
  }

  tickUpkeep(dt: number, getTotalUpkeepPerMin: (fid: FactionId) => number, playerFactionId: FactionId): void {
    this.simTime += dt;
    for (const fid of FACTION_IDS) {
      // Gentle AI economy buffer so AI factions don't accidentally starve in the first 2 minutes
      const upkeepMult = fid === playerFactionId ? 1.0 : 0.4;
      const drain = (getTotalUpkeepPerMin(fid) * upkeepMult * dt) / 60;
      const s = this.stockpiles[fid];
      s.food = Math.max(0, s.food - drain);

      if (s.food <= 0.1) {
        this.foodZeroTimers[fid] += dt;
      } else {
        this.foodZeroTimers[fid] = 0;
      }

      // Prune rolling 30s food income history
      const cutoff = this.simTime - 30;
      const arr = this.recentFoodIn[fid];
      while (arr.length > 0 && arr[0].time < cutoff) {
        arr.shift();
      }
    }
  }

  getFoodZeroSeconds(factionId: FactionId): number {
    return this.foodZeroTimers[factionId];
  }

  isFoodZero(factionId: FactionId): boolean {
    return this.stockpiles[factionId].food <= 0.1;
  }

  getNetFoodRatePerMin(factionId: FactionId, totalUpkeepPerMin: number): number {
    const arr = this.recentFoodIn[factionId];
    const windowSec = Math.max(10, Math.min(30, this.simTime));
    let sum = 0;
    for (let i = 0; i < arr.length; i++) sum += arr[i].amount;
    const incomePerMin = (sum / windowSec) * 60;
    return Math.round(incomePerMin - totalUpkeepPerMin);
  }

  spawnMapResources(seed = 4207): void {
    this.nodes = [];
    const rng = new SeededRandom(seed + 1337);

    // 1. Fair guaranteed starting clusters for every corner faction
    for (const id of FACTION_IDS) {
      const hq = FACTIONS[id].hqSpawn;
      const sx = hq.x < 1600 ? 1 : -1;
      const sy = hq.y < 1600 ? 1 : -1;
      this.spawnCluster('food', hq.x + sx * 195, hq.y + sy * 40, 3, 46, RESOURCE_META.food.defaultAmount, rng);
      this.spawnCluster('material', hq.x + sx * 55, hq.y + sy * 205, 3, 48, RESOURCE_META.material.defaultAmount, rng);
      this.spawnCluster('water', hq.x - sx * 145, hq.y + sy * 125, 2, 46, RESOURCE_META.water.defaultAmount, rng);
    }

    // 2. Rich contested center meadow hoard (drives 4-way skirmishes!)
    this.spawnCluster('food', 1600, 1480, 3, 52, RESOURCE_META.food.richAmount, rng);
    this.spawnCluster('material', 1480, 1640, 3, 52, RESOURCE_META.material.richAmount, rng);
    this.spawnCluster('water', 1720, 1640, 3, 52, RESOURCE_META.water.richAmount, rng);

    // 3. Mid-lane expansion caches between adjacent colonies
    this.spawnCluster('food', 480, 1600, 3, 55, RESOURCE_META.food.richAmount, rng); // W (Player <-> Fire Ants)
    this.spawnCluster('material', 1600, 480, 3, 55, RESOURCE_META.material.richAmount, rng); // N (Fire Ants <-> Termites)
    this.spawnCluster('water', 2720, 1600, 3, 55, RESOURCE_META.water.richAmount, rng); // E (Termites <-> Spiders)
    this.spawnCluster('food', 1600, 2720, 3, 55, RESOURCE_META.food.richAmount, rng); // S (Player <-> Spiders)

    // 4. Scattered mid-biome forage nodes
    const types: ResourceType[] = ['food', 'material', 'water'];
    for (let i = 0; i < 12; i++) {
      const rx = rng.range(360, 2840);
      const ry = rng.range(360, 2840);
      const nearHQ = FACTION_IDS.some((id) => dist(rx, ry, FACTIONS[id].hqSpawn.x, FACTIONS[id].hqSpawn.y) < 320);
      if (nearHQ) continue;
      if (this.nodes.some((n) => dist(n.x, n.y, rx, ry) < 125)) continue;
      const t = types[i % types.length];
      this.nodes.push(new ResourceNode(this.nextId(), t, rx, ry, RESOURCE_META[t].defaultAmount));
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

  deposit(
    factionId: FactionId,
    type: ResourceType,
    amount: number,
    popupX: number,
    popupY: number,
    isPlayer: boolean,
  ): number {
    if (amount <= 0) return 0;
    const s = this.stockpiles[factionId];
    const c = this.caps[factionId];
    const space = Math.max(0, c[type] - s[type]);
    const added = Math.min(space, amount);
    s[type] += added;
    this.gatheredTotals[factionId][type] += added;
    if (type === 'food' && added > 0) {
      this.recentFoodIn[factionId].push({ time: this.simTime, amount: added });
    }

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
