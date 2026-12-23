import { RESOURCE_META } from '../../config/constants';
import type { ResourceType } from '../../types/game';

export class ResourceNode {
  readonly id: number;
  readonly resourceType: ResourceType;
  readonly name: string;
  readonly x: number;
  readonly y: number;
  readonly radius = 24;
  readonly maxAmount: number;
  amount: number;
  shakeTimer = 0;
  selected = false;

  constructor(id: number, resourceType: ResourceType, x: number, y: number, amount?: number) {
    this.id = id;
    this.resourceType = resourceType;
    this.name = RESOURCE_META[resourceType].name;
    this.x = x;
    this.y = y;
    this.maxAmount = amount ?? RESOURCE_META[resourceType].defaultAmount;
    this.amount = this.maxAmount;
  }

  get depleted(): boolean {
    return this.amount <= 0;
  }

  get scaleFactor(): number {
    const ratio = this.maxAmount > 0 ? this.amount / this.maxAmount : 0;
    return 0.62 + 0.38 * Math.sqrt(Math.max(0, ratio));
  }

  harvest(requested: number): number {
    if (this.amount <= 0) return 0;
    const taken = Math.min(this.amount, requested);
    this.amount -= taken;
    this.shakeTimer = 0.16;
    return taken;
  }
}
