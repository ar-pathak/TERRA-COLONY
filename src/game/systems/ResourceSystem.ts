import { MAP_CENTER, MAP_HEIGHT, MAP_WIDTH, NUTRITION_CONFIG, RESOURCE_META } from '../../config/constants';
import { BIOME_RESOURCE_PROFILES, FOOD_SUBTYPES } from '../../config/foodEcosystem';
import { FACTION_IDS, FACTIONS } from '../../config/factions';
import type {
  BiomeId,
  FactionId,
  FoodSubtype,
  GameEventBus,
  NutritionalSnapshot,
  ResourceBundle,
  ResourceType,
  WeatherId,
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
  private foodNutrition: Record<FactionId, { energy: number; protein: number }>;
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
    this.foodNutrition = this.createInitialNutrition();
  }

  private createInitialNutrition(): Record<FactionId, { energy: number; protein: number }> {
    const out = {} as Record<FactionId, { energy: number; protein: number }>;
    for (const id of FACTION_IDS) {
      out[id] = {
        energy: NUTRITION_CONFIG.startingEnergy,
        protein: NUTRITION_CONFIG.startingProtein,
      };
    }
    return out;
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
    this.foodNutrition = this.createInitialNutrition();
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
      const before = s.food;
      s.food = Math.max(0, s.food - drain);
      this.deductNutrition(fid, before - s.food);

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

  private deductNutrition(factionId: FactionId, foodAmount: number): void {
    if (foodAmount <= 0) return;
    const n = this.foodNutrition[factionId];
    const total = n.energy + n.protein;
    if (total <= 0.001) {
      n.energy = 0;
      n.protein = 0;
      return;
    }
    const eShare = n.energy / total;
    const pShare = n.protein / total;
    n.energy = Math.max(0, n.energy - foodAmount * eShare);
    n.protein = Math.max(0, n.protein - foodAmount * pShare);
  }

  getNutritionSnapshot(factionId: FactionId): NutritionalSnapshot {
    const n = this.foodNutrition[factionId];
    const total = n.energy + n.protein;
    if (total <= 0.1) {
      return { energyRatio: 50, proteinRatio: 50, lowProtein: false };
    }
    const proteinRatio = Math.round((n.protein / total) * 100);
    const energyRatio = 100 - proteinRatio;
    return {
      energyRatio,
      proteinRatio,
      lowProtein: proteinRatio < NUTRITION_CONFIG.lowProteinThreshold,
    };
  }

  updateRegeneration(dt: number, weather: WeatherId): void {
    for (const n of this.nodes) {
      n.tickRegen(dt, weather);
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

  spawnMapResources(seed = 4207, getBiomeAt: (x: number, y: number) => BiomeId = () => 'neutral_grass'): void {
    this.nodes = [];
    const rng = new SeededRandom(seed + 1337);

    // 1. Fair starting clusters for every corner faction (player gets enough to survive early,
    //    must expand for Rich Fruit/Fungi/Insect/Highland Material pockets!)
    for (const id of FACTION_IDS) {
      const hq = FACTIONS[id].hqSpawn;
      const sx = hq.x < MAP_CENTER.x ? 1 : -1;
      const sy = hq.y < MAP_CENTER.y ? 1 : -1;
      const biome = getBiomeAt(hq.x, hq.y);
      const isPlayer = id === 'black_ants';
      const starterFoodSub: FoodSubtype =
        biome === 'rotting_wood'
          ? 'fungi'
          : biome === 'dark_hollows'
            ? 'insect'
            : biome === 'dry_sand'
              ? 'seeds'
              : 'seeds';
      const secondFoodSub: FoodSubtype =
        biome === 'rotting_wood' ? 'fruit' : biome === 'dark_hollows' ? 'fungi' : 'nectar';

      this.spawnCluster(
        'food',
        hq.x + sx * 220,
        hq.y + sy * 48,
        isPlayer ? 2 : 3,
        52,
        isPlayer ? FOOD_SUBTYPES[starterFoodSub].defaultAmount : FOOD_SUBTYPES[starterFoodSub].richAmount,
        rng,
        getBiomeAt,
        starterFoodSub,
      );
      this.spawnCluster(
        'food',
        hq.x + sx * 195,
        hq.y - sy * 150,
        isPlayer ? 1 : 2,
        44,
        FOOD_SUBTYPES[secondFoodSub].defaultAmount,
        rng,
        getBiomeAt,
        secondFoodSub,
      );
      this.spawnCluster(
        'material',
        hq.x + sx * 68,
        hq.y + sy * 225,
        isPlayer ? 2 : 3,
        54,
        isPlayer ? RESOURCE_META.material.defaultAmount : RESOURCE_META.material.richAmount,
        rng,
        getBiomeAt,
      );
      this.spawnCluster(
        'water',
        hq.x - sx * 165,
        hq.y + sy * 135,
        2,
        50,
        RESOURCE_META.water.defaultAmount,
        rng,
        getBiomeAt,
      );
    }

    // 2. Rich contested central borderlands hoard (Fruit, Fungi, Insect Prey, Materials & Dew)
    this.spawnCluster('food', MAP_CENTER.x, MAP_CENTER.y - 260, 2, 62, FOOD_SUBTYPES.fruit.richAmount, rng, getBiomeAt, 'fruit');
    this.spawnCluster('food', MAP_CENTER.x + 240, MAP_CENTER.y - 80, 2, 58, FOOD_SUBTYPES.insect.richAmount, rng, getBiomeAt, 'insect');
    this.spawnCluster('material', MAP_CENTER.x - 240, MAP_CENTER.y + 180, 3, 62, RESOURCE_META.material.richAmount, rng, getBiomeAt);
    this.spawnCluster('water', MAP_CENTER.x + 250, MAP_CENTER.y + 200, 3, 62, RESOURCE_META.water.richAmount, rng, getBiomeAt);

    // 3. Dedicated mini-clusters flanking the 8 Strategic Territory Outposts
    const territoryCoords: Array<{ x: number; y: number; t: ResourceType; sub?: FoodSubtype }> = [
      { x: 2150, y: 5710, t: 'food', sub: 'fruit' }, // Fallen Apple
      { x: 3175, y: 6680, t: 'food', sub: 'nectar' }, // Sugar Spill
      { x: 2450, y: 2610, t: 'water' }, // Dew Pond
      { x: 5730, y: 2610, t: 'material' }, // Ancient Log
      { x: 3090, y: 4096, t: 'food', sub: 'honeydew' }, // Aphid Grove
      { x: 5100, y: 4096, t: 'material' }, // Amber Basin
      { x: 5730, y: 5600, t: 'food', sub: 'fungi' }, // Mossy Hollow
    ];
    for (const tc of territoryCoords) {
      const amt = tc.t === 'food' && tc.sub ? FOOD_SUBTYPES[tc.sub].richAmount : RESOURCE_META[tc.t].richAmount;
      this.spawnCluster(tc.t, tc.x + rng.range(-55, 55), tc.y + 115, 3, 52, amt, rng, getBiomeAt, tc.sub);
    }

    // 4. Biome-driven wild resource pockets distributed across the 8192x8192 world
    for (let i = 0; i < 64; i++) {
      const rx = rng.range(420, MAP_WIDTH - 420);
      const ry = rng.range(420, MAP_HEIGHT - 420);
      const nearHQ = FACTION_IDS.some((id) => dist(rx, ry, FACTIONS[id].hqSpawn.x, FACTIONS[id].hqSpawn.y) < 480);
      if (nearHQ) continue;
      if (this.nodes.some((n) => dist(n.x, n.y, rx, ry) < 220)) continue;

      const biome = getBiomeAt(rx, ry);
      const profile = BIOME_RESOURCE_PROFILES[biome];
      const roll = rng.next();
      const t: ResourceType =
        roll < profile.resourceWeights.food
          ? 'food'
          : roll < profile.resourceWeights.food + profile.resourceWeights.material
            ? 'material'
            : 'water';

      if (t === 'food') {
        const pool = profile.foodSubtypePool;
        const sub = pool[Math.floor(rng.next() * pool.length)];
        const count = biome === 'rotting_wood' ? 2 : 1;
        this.spawnCluster('food', rx, ry, count, 48, FOOD_SUBTYPES[sub].defaultAmount, rng, getBiomeAt, sub);
      } else {
        const count = t === 'material' && biome === 'rocky_highlands' ? 2 : 1;
        this.spawnCluster(t, rx, ry, count, 48, RESOURCE_META[t].defaultAmount, rng, getBiomeAt);
      }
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
    getBiomeAt: (x: number, y: number) => BiomeId,
    foodSubtype?: FoodSubtype,
  ): void {
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 + rng.range(-0.38, 0.38);
      const r = count === 1 ? 0 : rng.range(spread * 0.55, spread);
      const nx = clamp(cx + Math.cos(angle) * r, 160, MAP_WIDTH - 160);
      const ny = clamp(cy + Math.sin(angle) * r, 160, MAP_HEIGHT - 160);
      this.nodes.push(new ResourceNode(this.nextId(), type, nx, ny, amountEach, false, foodSubtype, getBiomeAt(nx, ny)));
    }
  }

  recomputeCaps(
    factionId: FactionId,
    buildings: Building[],
    storageCapMult = 1.0,
    extraBonus: { food: number; material: number; water: number } = { food: 0, material: 0, water: 0 },
  ): void {
    const base = FACTIONS[factionId].baseStorageCaps;
    const cap: ResourceBundle = {
      food: base.food + extraBonus.food,
      material: base.material + extraBonus.material,
      water: base.water + extraBonus.water,
    };
    for (const b of buildings) {
      if (!b.alive || !b.isConstructed || b.factionId !== factionId) continue;
      cap.food += Math.round((b.def.storageBonus.food ?? 0) * storageCapMult);
      cap.material += Math.round((b.def.storageBonus.material ?? 0) * storageCapMult);
      cap.water += Math.round((b.def.storageBonus.water ?? 0) * storageCapMult);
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
    this.deductNutrition(factionId, cost.food);
    return true;
  }

  refund(factionId: FactionId, cost: ResourceBundle): void {
    const s = this.stockpiles[factionId];
    const c = this.caps[factionId];
    const foodAdded = Math.min(c.food - s.food, cost.food);
    s.food = Math.min(c.food, s.food + cost.food);
    s.material = Math.min(c.material, s.material + cost.material);
    s.water = Math.min(c.water, s.water + cost.water);
    if (foodAdded > 0) {
      this.foodNutrition[factionId].energy += foodAdded * 0.65;
      this.foodNutrition[factionId].protein += foodAdded * 0.35;
    }
  }

  deposit(
    factionId: FactionId,
    type: ResourceType,
    amount: number,
    popupX: number,
    popupY: number,
    isPlayer: boolean,
    foodCategory: 'energy' | 'protein' = 'energy',
  ): number {
    if (amount <= 0) return 0;
    const s = this.stockpiles[factionId];
    const c = this.caps[factionId];
    const space = Math.max(0, c[type] - s[type]);
    const added = Math.min(space, amount);
    s[type] += added;
    this.gatheredTotals[factionId][type] += added;
    if (type === 'food') {
      if (added > 0) {
        this.recentFoodIn[factionId].push({ time: this.simTime, amount: added });
        if (foodCategory === 'protein') {
          this.foodNutrition[factionId].protein += added;
        } else {
          this.foodNutrition[factionId].energy += added;
        }
      }
      // Protein Overflow Swap: when Food is full at cap, convert stored Energy into Protein
      // so combat kills ALWAYS reward Protein!
      const overflow = amount - added;
      if (foodCategory === 'protein' && overflow > 0) {
        const swap = Math.min(overflow, this.foodNutrition[factionId].energy);
        if (swap > 0.01) {
          this.foodNutrition[factionId].energy -= swap;
          this.foodNutrition[factionId].protein += swap;
          if (isPlayer) {
            this.events.onFloatingText({
              x: popupX,
              y: popupY - 24,
              text: `+${Math.round(swap)} Protein`,
              color: '#fda4af',
              size: 12,
              vy: -36,
              duration: 0.95,
            });
            this.events.onSound('deposit');
          }
          return added;
        }
      }
    }

    if (isPlayer) {
      const displayAdded = Math.round(added);
      if (displayAdded > 0) {
        this.events.onFloatingText({
          x: popupX,
          y: popupY - 24,
          text: foodCategory === 'protein' && type === 'food' ? `+${displayAdded} Protein` : `+${displayAdded}`,
          color: foodCategory === 'protein' && type === 'food' ? '#fda4af' : RESOURCE_META[type].lightColor,
          size: foodCategory === 'protein' && type === 'food' ? 12 : 14,
          vy: -36,
          duration: 0.95,
        });
        this.events.onSound('deposit');
      } else if (added <= 0.001) {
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
    // Only remove temporary jackpot nodes (Dropped Feast & Boss Carcass);
    // normal nodes stay on the map and cycle through depleted -> regenerating -> available!
    this.nodes = this.nodes.filter((n) => !n.permanentlyGone);
  }
}
