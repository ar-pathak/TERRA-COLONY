import type { FactionId, GameEventBus, ReinforcementSnapshot } from '../../types/game';
import type { Building } from '../entities/Building';
import type { TerritoryFlag } from '../entities/TerritoryFlag';
import type { Unit } from '../entities/Unit';
import { dist } from '../utils/noise';

export interface ActiveReinforcement {
  id: number;
  factionId: FactionId;
  targetOutpostId: number | null;
  targetX: number;
  targetY: number;
  unitIds: number[];
  status: 'dispatching' | 'moving' | 'arrived' | 'aborted';
  dispatchedAt: number;
}

/**
 * Physical Reinforcement Dispatch System (v5.0 Priority 4):
 * Pulls real reserve military units from HQ or safe outposts and marches them
 * physically to besieged or threatened outposts.
 */
export class ReinforcementSystem {
  dispatches: ActiveReinforcement[] = [];
  private nextId: () => number;
  private events: GameEventBus;
  private autoCheckTimer = 3.5;

  constructor(nextId: () => number, events: GameEventBus) {
    this.nextId = nextId;
    this.events = events;
  }

  reset(): void {
    this.dispatches = [];
    this.autoCheckTimer = 3.5;
  }

  dispatchToOutpost(
    factionId: FactionId,
    outpost: TerritoryFlag,
    units: Unit[],
    buildings: Building[],
    simTime: number,
    maxUnits = 4,
    isPlayer = false,
  ): ActiveReinforcement | null {
    // Avoid duplicating active dispatches to the same outpost
    if (this.dispatches.some((d) => d.status === 'moving' && d.factionId === factionId && d.targetOutpostId === outpost.id)) {
      return null;
    }
    const hq = buildings.find((b) => b.alive && b.factionId === factionId && b.def.isHQ);
    const originX = hq?.x ?? outpost.x;
    const originY = hq?.y ?? outpost.y;

    const pool = units
      .filter(
        (u) =>
          u.alive &&
          u.factionId === factionId &&
          !u.def.canGather &&
          u.unitType !== 'commander' &&
          u.convoyId === null &&
          u.reinforcementId === null &&
          !u.isRetreating &&
          dist(u.x, u.y, outpost.x, outpost.y) > outpost.influenceRadius * 0.7 &&
          (u.state === 'idle' || u.state === 'patrolling' || u.state === 'defending'),
      )
      .sort((a, b) => dist(a.x, a.y, originX, originY) - dist(b.x, b.y, originX, originY))
      .slice(0, maxUnits);

    if (pool.length === 0) return null;

    const id = this.nextId();
    for (let i = 0; i < pool.length; i++) {
      const u = pool[i];
      u.reinforcementId = id;
      const a = (i / pool.length) * Math.PI * 2;
      u.orderMove(outpost.x + Math.cos(a) * 48, outpost.y + Math.sin(a) * 48, true);
    }

    const rec: ActiveReinforcement = {
      id,
      factionId,
      targetOutpostId: outpost.id,
      targetX: outpost.x,
      targetY: outpost.y,
      unitIds: pool.map((u) => u.id),
      status: 'moving',
      dispatchedAt: simTime,
    };
    this.dispatches.push(rec);
    if (isPlayer) {
      this.events.onRaidAlert(`Dispatched ${pool.length} reinforcements to ${outpost.name}!`);
      this.events.onMinimapPing(outpost.x, outpost.y, '#38bdf8');
    }
    return rec;
  }

  update(
    dt: number,
    simTime: number,
    outposts: TerritoryFlag[],
    units: Unit[],
    buildings: Building[],
    playerFactionId: FactionId,
  ): void {
    this.autoCheckTimer -= dt;
    if (this.autoCheckTimer <= 0) {
      this.autoCheckTimer = 5.0;
      for (const op of outposts) {
        if (!op.ownerId || op.destroyed || (!op.underSiege && op.threatLevel !== 'high')) continue;
        // AI colonies automatically dispatch reinforcements to besieged outposts!
        if (op.ownerId !== playerFactionId) {
          this.dispatchToOutpost(op.ownerId, op, units, buildings, simTime, 3, false);
        }
      }
    }

    for (const d of this.dispatches) {
      if (d.status !== 'moving') continue;
      const alive = d.unitIds
        .map((id) => units.find((u) => u.alive && u.id === id))
        .filter((u): u is Unit => Boolean(u));
      if (alive.length === 0) {
        d.status = 'aborted';
        continue;
      }
      const arrived = alive.filter((u) => dist(u.x, u.y, d.targetX, d.targetY) <= 210);
      if (arrived.length >= Math.ceil(alive.length * 0.6)) {
        d.status = 'arrived';
        for (const u of alive) {
          u.reinforcementId = null;
          u.morale = Math.min(100, u.morale + 15);
          if (u.state === 'idle' || u.state === 'moving') u.orderDefendArea(d.targetX, d.targetY);
        }
      }
    }

    this.dispatches = this.dispatches.filter((d) => d.status === 'moving' || simTime - d.dispatchedAt < 40);
  }

  getSnapshots(): ReinforcementSnapshot[] {
    return this.dispatches
      .filter((d) => d.status === 'moving')
      .map((d) => ({
        id: d.id,
        factionId: d.factionId,
        targetOutpostId: d.targetOutpostId,
        targetX: d.targetX,
        targetY: d.targetY,
        unitCount: d.unitIds.length,
        status: d.status,
      }));
  }
}
