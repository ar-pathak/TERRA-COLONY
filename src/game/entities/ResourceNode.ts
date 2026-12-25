import { RESOURCE_META, RESOURCE_REGEN_CONFIG } from '../../config/constants';
import { BIOME_RESOURCE_PROFILES, FOOD_SUBTYPES } from '../../config/foodEcosystem';
import type { BiomeId, FoodSubtype, ResourceNodeState, ResourceType, WeatherId } from '../../types/game';

/**
 * 4-State Resource Node lifecycle with Food Subtypes & Biome/Weather dependencies:
 * available -> depleting -> depleted (delay) -> regenerating -> available
 */
export class ResourceNode {
  readonly id: number;
  readonly resourceType: ResourceType;
  readonly foodSubtype?: FoodSubtype;
  readonly nutrition: 'energy' | 'protein';
  readonly harvestRateMult: number;
  readonly biomeId: BiomeId;
  readonly name: string;
  readonly x: number;
  readonly y: number;
  readonly radius = 24;
  readonly maxAmount: number;
  readonly isTemporary: boolean; // True for Dropped Feast & Boss Carcass (won't regenerate)

  amount: number;
  state: ResourceNodeState = 'available';
  regenDelayTimer = 0;
  readonly regenDelayMax: number;
  readonly regenRatePerSec: number;
  shakeTimer = 0;
  selected = false;

  constructor(
    id: number,
    resourceType: ResourceType,
    x: number,
    y: number,
    amount?: number,
    isTemporary = false,
    foodSubtype?: FoodSubtype,
    biomeId: BiomeId = 'neutral_grass',
  ) {
    this.id = id;
    this.resourceType = resourceType;
    this.foodSubtype = resourceType === 'food' ? foodSubtype : undefined;
    this.biomeId = biomeId;
    this.isTemporary = isTemporary;
    this.x = x;
    this.y = y;

    if (resourceType === 'food' && foodSubtype) {
      const fDef = FOOD_SUBTYPES[foodSubtype];
      this.name = fDef.name;
      this.nutrition = fDef.nutrition;
      this.harvestRateMult = fDef.harvestRateMult;
      this.maxAmount = amount ?? fDef.defaultAmount;
      this.regenDelayMax = fDef.regenDelaySeconds;
      this.regenRatePerSec = fDef.regenRatePerSec;
    } else {
      this.name = resourceType === 'material' ? BIOME_RESOURCE_PROFILES[biomeId].materialLabel : RESOURCE_META[resourceType].name;
      this.nutrition = 'energy';
      this.harvestRateMult = 1.0;
      this.maxAmount = amount ?? RESOURCE_META[resourceType].defaultAmount;
      const regenCfg = RESOURCE_REGEN_CONFIG[resourceType];
      this.regenDelayMax = regenCfg.delaySeconds;
      this.regenRatePerSec = regenCfg.ratePerSec;
    }
    this.amount = this.maxAmount;
  }

  get depleted(): boolean {
    return this.amount <= 0 || this.state === 'depleted';
  }

  get permanentlyGone(): boolean {
    return this.isTemporary && this.amount <= 0;
  }

  get regenProgress(): number {
    if (this.state === 'depleted') {
      return this.regenDelayMax > 0 ? Math.max(0, 1 - this.regenDelayTimer / this.regenDelayMax) : 1;
    }
    if (this.state === 'regenerating') {
      return this.maxAmount > 0 ? Math.min(1, this.amount / this.maxAmount) : 1;
    }
    return this.maxAmount > 0 ? Math.min(1, this.amount / this.maxAmount) : 1;
  }

  get scaleFactor(): number {
    if (this.state === 'depleted') return 0.52;
    const ratio = this.maxAmount > 0 ? this.amount / this.maxAmount : 0;
    return 0.58 + 0.42 * Math.sqrt(Math.max(0, ratio));
  }

  harvest(requested: number): number {
    if (this.amount <= 0 || this.state === 'depleted') return 0;
    const taken = Math.min(this.amount, requested);
    this.amount -= taken;
    this.shakeTimer = 0.16;

    if (this.amount <= 0) {
      this.amount = 0;
      this.state = 'depleted';
      this.regenDelayTimer = this.isTemporary ? 0 : this.regenDelayMax;
    } else if (this.state === 'available' || this.state === 'regenerating') {
      this.state = 'depleting';
    }
    return taken;
  }

  /**
   * Advances 4-state regeneration with Weather synergy:
   * - Rainstorm: Water & Food regenerate +40% faster
   * - Heatwave: Water regeneration pauses
   * Formula: R(t) = min(R_max, R_0 + r * dt)
   */
  tickRegen(dt: number, weather: WeatherId): void {
    if (this.isTemporary) return;

    const getWeatherMult = (): number => {
      if (this.resourceType === 'water') {
        if (weather === 'heatwave') return 0; // Water regen pauses in Heatwave
        const biomeMult = BIOME_RESOURCE_PROFILES[this.biomeId].waterRegenMult;
        return biomeMult * (weather === 'rain' ? RESOURCE_REGEN_CONFIG.rainRegenMult : 1.0);
      }
      if (this.resourceType === 'food' && this.foodSubtype) {
        const fDef = FOOD_SUBTYPES[this.foodSubtype];
        if (weather === 'rain') return fDef.rainRegenMult;
        if (weather === 'heatwave') return fDef.heatwaveRegenMult;
        return 1.0;
      }
      if (weather === 'rain' && this.resourceType === 'food') {
        return RESOURCE_REGEN_CONFIG.rainRegenMult;
      }
      return 1.0;
    };

    if (this.state === 'depleted') {
      const weatherMult = getWeatherMult();
      if (weatherMult <= 0) return;
      this.regenDelayTimer = Math.max(0, this.regenDelayTimer - dt * weatherMult);
      if (this.regenDelayTimer <= 0) {
        this.state = 'regenerating';
        this.amount = Math.max(1, Math.min(this.maxAmount, this.regenRatePerSec * dt));
      }
      return;
    }

    if (this.state === 'regenerating') {
      const weatherMult = getWeatherMult();
      if (weatherMult <= 0) return;
      this.amount = Math.min(this.maxAmount, this.amount + this.regenRatePerSec * weatherMult * dt);
      if (this.amount >= this.maxAmount) {
        this.amount = this.maxAmount;
        this.state = 'available';
      }
    }
  }
}
