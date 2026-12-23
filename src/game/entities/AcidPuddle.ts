import type { FactionId } from '../../types/game';

/**
 * Brief 3-second lingering acid puddle left behind when an Exploding Bomber Ant detonates.
 * Shreds enemy armor (-2 ARM) inside its radius.
 */
export class AcidPuddle {
  readonly id: number;
  readonly factionId: FactionId;
  readonly x: number;
  readonly y: number;
  readonly radius = 68;
  readonly maxDuration = 3.0;
  remaining: number;
  readonly armorShred = 2;

  constructor(id: number, factionId: FactionId, x: number, y: number) {
    this.id = id;
    this.factionId = factionId;
    this.x = x;
    this.y = y;
    this.remaining = this.maxDuration;
  }

  get alive(): boolean {
    return this.remaining > 0;
  }

  tick(dt: number): void {
    this.remaining = Math.max(0, this.remaining - dt);
  }
}
