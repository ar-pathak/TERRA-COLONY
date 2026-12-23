import { WEB_TRAP_CONFIG } from '../../config/constants';
import type { FactionId } from '../../types/game';

export class WebTrap {
  readonly id: number;
  readonly factionId: FactionId;
  readonly x: number;
  readonly y: number;
  readonly radius = WEB_TRAP_CONFIG.radius;
  remainingLife: number = WEB_TRAP_CONFIG.duration;
  alive = true;

  constructor(id: number, factionId: FactionId, x: number, y: number) {
    this.id = id;
    this.factionId = factionId;
    this.x = x;
    this.y = y;
  }

  tick(dt: number): void {
    this.remainingLife -= dt;
    if (this.remainingLife <= 0) {
      this.alive = false;
    }
  }
}
