import { TERRITORY_CONFIG } from '../../config/constants';
import type { FactionId, ResourceBundle } from '../../types/game';

export class TerritoryFlag {
  readonly id: number;
  readonly name: string;
  readonly bonusLabel: string;
  readonly x: number;
  readonly y: number;
  readonly radius = TERRITORY_CONFIG.dropoffRadius;
  readonly captureRadius = TERRITORY_CONFIG.captureRadius;
  readonly passiveTrickle: ResourceBundle;

  ownerId: FactionId | null = null;
  capturingFactionId: FactionId | null = null;
  captureProgress = 0; // 0..1
  contested = false;
  trickleTimer = 0;

  constructor(
    id: number,
    name: string,
    bonusLabel: string,
    x: number,
    y: number,
    passiveTrickle: ResourceBundle,
  ) {
    this.id = id;
    this.name = name;
    this.bonusLabel = bonusLabel;
    this.x = x;
    this.y = y;
    this.passiveTrickle = passiveTrickle;
  }
}
