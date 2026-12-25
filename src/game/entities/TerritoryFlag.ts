import { TERRITORY_CONFIG } from '../../config/constants';
import { OUTPOST_CATALOG } from '../../config/outposts';
import type { FactionId, OutpostType, ResourceBundle, TerritoryState } from '../../types/game';

/**
 * Dynamic Territory Outpost entity:
 * - Built freely by BOTH Player and AI factions (replaces hardcoded fixed flags)
 * - Tracks local inventory, stability, supply connectivity, state machine,
 *   patrol customization, and worker assignments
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
  readonly visionRange: number;
  readonly passiveTrickle: ResourceBundle;
  readonly storageCap: ResourceBundle;
  readonly defenseBonusArmor: number;

  ownerId: FactionId | null = null;
  capturingFactionId: FactionId | null = null;
  captureProgress = 0; // 0..1
  state: TerritoryState = 'unclaimed';
  stability = 100; // 0..100
  supplyConnected = true;
  stance: 'defensive' | 'aggressive' = 'defensive';
  patrolRadius: number;
  patrolCount = 2;
  workerCount = 0;
  localStock: ResourceBundle = { food: 40, material: 30, water: 25 };
  contested = false;
  lastContestedTime = 0;
  trickleTimer = 0;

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
    this.captureRadius = def.influenceRadius * 0.4;
    this.visionRange = def.visionRange;
    this.passiveTrickle = passiveTrickle;
    this.storageCap = { ...def.storageCap };
    this.defenseBonusArmor = def.defenseBonusArmor;
    this.patrolRadius = def.defaultPatrolRadius;
    this.ownerId = initialOwner;
    this.captureProgress = initialOwner ? 1 : 0;
    this.state = initialOwner ? 'controlled' : 'unclaimed';
  }
}
