import { TERRITORY_CONFIG } from '../../config/constants';
import { OUTPOST_CATALOG } from '../../config/outposts';
import type {
  FactionId,
  FoodSubtype,
  OutpostInventory,
  OutpostOperationalState,
  OutpostRoleAllocation,
  OutpostType,
  ResourceBundle,
  TerritoryState,
} from '../../types/game';

const EMPTY_SUBTYPES = (): Record<FoodSubtype, number> => ({
  seeds: 0,
  nectar: 0,
  honeydew: 0,
  insect: 0,
  fruit: 0,
  fungi: 0,
});

/**
 * Dynamic Territory Outpost entity (v5.0 Autonomous Operational Base):
 * - Built freely by BOTH Player and AI factions under identical rules
 * - Tracks per-subtype inventory, reserved/incoming/outgoing accounting,
 *   priority worker role rosters, operational states, patrols, and siege status
 */
export class TerritoryFlag {
  readonly id: number;
  readonly name: string;
  readonly outpostType: OutpostType;
  readonly bonusLabel: string;
  readonly x: number;
  readonly y: number;
  readonly radius = TERRITORY_CONFIG.dropoffRadius;
  readonly captureRadius: number;
  readonly influenceRadius: number;
  readonly visionRange: number;
  readonly passiveTrickle: ResourceBundle;
  readonly storageCap: ResourceBundle;
  readonly defenseBonusArmor: number;

  ownerId: FactionId | null = null;
  capturingFactionId: FactionId | null = null;
  captureProgress = 0; // 0..1
  state: TerritoryState = 'unclaimed';
  operationalState: OutpostOperationalState = 'establishing';
  stability = 100; // 0..100
  supplyConnected = true;
  stance: 'defensive' | 'aggressive' = 'defensive';
  patrolRadius: number;
  patrolCount = 2;
  workerCount = 0;
  assignedWorkers = 0;
  assignedWorkerIds = new Set<number>();
  availableWorkers = 0;
  activeWorkers = 0;
  injuredWorkers = 0;
  roleCounts: OutpostRoleAllocation = {
    gatherer: 0,
    carrier: 0,
    builder: 0,
    defender: 0,
    scout: 0,
    repair: 0,
  };
  currentObjective = 'Establishing perimeter';
  localStock: OutpostInventory = {
    food: 45,
    material: 35,
    water: 25,
    subtypes: { ...EMPTY_SUBTYPES(), seeds: 45 },
  };
  reservedStock: ResourceBundle = { food: 0, material: 0, water: 0 };
  incomingStock: ResourceBundle = { food: 0, material: 0, water: 0 };
  outgoingStock: ResourceBundle = { food: 0, material: 0, water: 0 };
  minStockThresholds: ResourceBundle = { food: 45, material: 40, water: 30 };
  productionPerMin: ResourceBundle = { food: 0, material: 0, water: 0 };
  consumptionPerMin: ResourceBundle = { food: 4, material: 0, water: 2 };
  defensiveStrength = 0;
  threatLevel: 'none' | 'low' | 'medium' | 'high' = 'none';
  underSiege = false;
  destroyed = false;
  lastSupplyRequestTime = 0;
  contested = false;
  lastContestedTime = 0;
  trickleTimer = 0;
  localHp = 650;
  maxLocalHp = 650;
  /** Resource nodes temporarily reserved by this outpost's workers to prevent over-stacking */
  reservedNodeCounts = new Map<number, number>();
  /** Rolling 30s production samples */
  recentProduced = { food: 0, material: 0, water: 0, windowStart: 0 };

  constructor(
    id: number,
    name: string,
    bonusLabel: string,
    x: number,
    y: number,
    passiveTrickle: ResourceBundle,
    outpostType: OutpostType = 'forward_nest',
    initialOwner: FactionId | null = null,
  ) {
    const def = OUTPOST_CATALOG[outpostType];
    this.id = id;
    this.name = name;
    this.outpostType = outpostType;
    this.bonusLabel = bonusLabel;
    this.x = x;
    this.y = y;
    this.influenceRadius = def.influenceRadius;
    this.captureRadius = def.influenceRadius * 0.4;
    this.visionRange = def.visionRange;
    this.passiveTrickle = passiveTrickle;
    this.storageCap = { ...def.storageCap };
    this.defenseBonusArmor = def.defenseBonusArmor;
    this.patrolRadius = def.defaultPatrolRadius;
    this.ownerId = initialOwner;
    this.captureProgress = initialOwner ? 1 : 0;
    this.state = initialOwner ? 'controlled' : 'unclaimed';
    this.operationalState = initialOwner ? 'establishing' : 'abandoned';
  }

  depositLocal(
    resourceType: 'food' | 'material' | 'water',
    amount: number,
    subtype?: FoodSubtype,
  ): number {
    if (amount <= 0) return 0;
    const cap = this.storageCap[resourceType];
    const space = Math.max(0, cap - this.localStock[resourceType]);
    const accepted = Math.min(space, amount);
    if (accepted <= 0) return 0;
    this.localStock[resourceType] += accepted;
    if (resourceType === 'food') {
      const sub: FoodSubtype = subtype ?? 'seeds';
      this.localStock.subtypes[sub] = (this.localStock.subtypes[sub] ?? 0) + accepted;
    }
    this.recentProduced[resourceType] += accepted;
    return accepted;
  }

  withdrawLocal(resourceType: 'food' | 'material' | 'water', amount: number): number {
    if (amount <= 0) return 0;
    const avail = Math.max(0, this.localStock[resourceType] - this.reservedStock[resourceType]);
    const taken = Math.min(avail, amount);
    if (taken <= 0) return 0;
    this.localStock[resourceType] -= taken;
    if (resourceType === 'food') {
      this.deductSubtypes(taken);
    }
    return taken;
  }

  getAvailable(resourceType: 'food' | 'material' | 'water'): number {
    return Math.max(0, this.localStock[resourceType] - this.reservedStock[resourceType]);
  }

  reserve(bundle: ResourceBundle): boolean {
    if (
      this.getAvailable('food') < bundle.food ||
      this.getAvailable('material') < bundle.material ||
      this.getAvailable('water') < bundle.water
    ) {
      return false;
    }
    this.reservedStock.food += bundle.food;
    this.reservedStock.material += bundle.material;
    this.reservedStock.water += bundle.water;
    return true;
  }

  releaseAndWithdrawReserved(bundle: ResourceBundle): ResourceBundle {
    const out: ResourceBundle = { food: 0, material: 0, water: 0 };
    for (const k of ['food', 'material', 'water'] as const) {
      const rel = Math.min(this.reservedStock[k], bundle[k]);
      this.reservedStock[k] -= rel;
      const take = Math.min(this.localStock[k], rel);
      this.localStock[k] -= take;
      if (k === 'food' && take > 0) this.deductSubtypes(take);
      out[k] = take;
    }
    return out;
  }

  private deductSubtypes(amount: number): void {
    let remaining = amount;
    for (const key of Object.keys(this.localStock.subtypes) as FoodSubtype[]) {
      if (remaining <= 0) break;
      const have = this.localStock.subtypes[key];
      const take = Math.min(have, remaining);
      this.localStock.subtypes[key] -= take;
      remaining -= take;
    }
  }
}
