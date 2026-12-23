import { RESOURCE_META, RESOURCE_REGEN_CONFIG } from '../../config/constants';
import type { ResourceNodeState, ResourceType, WeatherId } from '../../types/game';

/**
 * 4-State Resource Node lifecycle:
 * available -> depleting -> depleted (delay) -> regenerating -> available
 */
export class ResourceNode {
  readonly id: number;
  readonly resourceType: ResourceType;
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
  ) {
    this.id = id;
    this.resourceType = resourceType;
    this.name = RESOURCE_META[resourceType].name;
    this.x = x;
    this.y = y;
    this.maxAmount = amount ?? RESOURCE_META[resourceType].defaultAmount;
    this.amount = this.maxAmount;
    this.isTemporary = isTemporary;
    const regenCfg = RESOURCE_REGEN_CONFIG[resourceType];
    this.regenDelayMax = regenCfg.delaySeconds;
    this.regenRatePerSec = regenCfg.ratePerSec;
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

    if (this.state === 'depleted') {
      if (this.resourceType === 'water' && weather === 'heatwave') return;
      const weatherMult =
        weather === 'rain' && (this.resourceType === 'water' || this.resourceType === 'food')
          ? RESOURCE_REGEN_CONFIG.rainRegenMult
          : 1.0;
      this.regenDelayTimer = Math.max(0, this.regenDelayTimer - dt * weatherMult);
      if (this.regenDelayTimer <= 0) {
        this.state = 'regenerating';
        this.amount = Math.max(1, Math.min(this.maxAmount, this.regenRatePerSec * dt));
      }
      return;
    }

    if (this.state === 'regenerating') {
      if (this.resourceType === 'water' && weather === 'heatwave') return;
      const weatherMult =
        weather === 'rain' && (this.resourceType === 'water' || this.resourceType === 'food')
          ? RESOURCE_REGEN_CONFIG.rainRegenMult
          : 1.0;
      this.amount = Math.min(this.maxAmount, this.amount + this.regenRatePerSec * weatherMult * dt);
      if (this.amount >= this.maxAmount) {
        this.amount = this.maxAmount;
        this.state = 'available';
      }
    }
  }
}
