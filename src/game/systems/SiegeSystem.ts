import type { FactionId, GameEventBus, SiegeSnapshot } from '../../types/game';
import type { TerritoryFlag } from '../entities/TerritoryFlag';
import type { Unit } from '../entities/Unit';
import { dist } from '../utils/noise';
import type { SpatialHash } from './SpatialHash';

export interface ActiveSiege {
  id: number;
  outpostId: number;
  outpostName: string;
  attackerFactionId: FactionId;
  defenderFactionId: FactionId;
  x: number;
  y: number;
  status: 'forming' | 'active' | 'breached' | 'relieved' | 'withdrawn';
  supplyCut: boolean;
  elapsedSeconds: number;
  intensity: number; // enemy attacker count
}

/**
 * Siege Warfare System (v5.0 Priority 4):
 * Tracks sustained assaults on outposts, applies operational supply-starvation penalties,
 * and broadcasts siege status to UI, Strategic AI, and ReinforcementSystem.
 */
export class SiegeSystem {
  sieges: ActiveSiege[] = [];
  private nextId: () => number;
  private events: GameEventBus;
  private scanTimer = 1.4;
  private queryBuf: Unit[] = [];
  private onDefensiveVictory?: (defender: FactionId, attacker: FactionId) => void;

  constructor(nextId: () => number, events: GameEventBus) {
    this.nextId = nextId;
    this.events = events;
  }

  setOnDefensiveVictory(cb: (defender: FactionId, attacker: FactionId) => void): void {
    this.onDefensiveVictory = cb;
  }

  reset(): void {
    this.sieges = [];
    this.scanTimer = 1.4;
  }

  update(
    dt: number,
    outposts: TerritoryFlag[],
    spatialHash: SpatialHash<Unit>,
    playerFactionId: FactionId,
  ): void {
    this.scanTimer -= dt;
    if (this.scanTimer > 0) {
      for (const s of this.sieges) {
        if (s.status === 'active' || s.status === 'forming') s.elapsedSeconds += dt;
      }
      return;
    }
    this.scanTimer = 1.4;

    for (const op of outposts) {
      if (!op.ownerId || op.destroyed) {
        op.underSiege = false;
        continue;
      }

      const near = spatialHash.queryRadius(op.x, op.y, op.influenceRadius * 0.85, this.queryBuf);
      const attackerCounts = new Map<FactionId, number>();
      let defenders = 0;
      for (let i = 0; i < near.length; i++) {
        const u = near[i];
        if (!u.alive || u.def.canGather) continue;
        if (u.factionId === op.ownerId) {
          defenders += 1;
        } else if (dist(u.x, u.y, op.x, op.y) <= op.influenceRadius * 0.72) {
          attackerCounts.set(u.factionId, (attackerCounts.get(u.factionId) ?? 0) + 1);
        }
      }

      let primaryAttacker: FactionId | null = null;
      let maxAttackers = 0;
      for (const [fid, cnt] of attackerCounts) {
        if (cnt > maxAttackers) {
          maxAttackers = cnt;
          primaryAttacker = fid;
        }
      }

      const existing = this.sieges.find(
        (s) => s.outpostId === op.id && (s.status === 'forming' || s.status === 'active'),
      );

      if (primaryAttacker && maxAttackers >= 2) {
        op.underSiege = true;
        // Operational penalty: besieged & supply-cut outposts lose stability faster
        const stabDrain = op.supplyConnected ? 0.9 : 2.6;
        op.stability = Math.max(0, op.stability - stabDrain * 1.4);

        if (!existing) {
          const siege: ActiveSiege = {
            id: this.nextId(),
            outpostId: op.id,
            outpostName: op.name,
            attackerFactionId: primaryAttacker,
            defenderFactionId: op.ownerId,
            x: op.x,
            y: op.y,
            status: maxAttackers >= 3 ? 'active' : 'forming',
            supplyCut: !op.supplyConnected,
            elapsedSeconds: 0,
            intensity: maxAttackers,
          };
          this.sieges.push(siege);
          if (op.ownerId === playerFactionId) {
            this.events.onRaidAlert(`${op.name} is UNDER SIEGE!`);
            this.events.onMinimapPing(op.x, op.y, '#ef4444');
          }
        } else {
          existing.intensity = maxAttackers;
          existing.supplyCut = !op.supplyConnected;
          existing.status = maxAttackers >= 3 ? 'active' : 'forming';
          existing.elapsedSeconds += 1.4;
        }
      } else {
        op.underSiege = false;
        if (existing) {
          if (op.ownerId !== existing.defenderFactionId) {
            existing.status = 'breached';
          } else if (defenders > 0) {
            existing.status = 'relieved';
            this.onDefensiveVictory?.(existing.defenderFactionId, existing.attackerFactionId);
          } else {
            existing.status = 'withdrawn';
          }
        }
      }
    }

    this.sieges = this.sieges.filter((s) => s.status === 'forming' || s.status === 'active' || s.elapsedSeconds < 90).slice(-24);
  }

  getSnapshots(): SiegeSnapshot[] {
    return this.sieges
      .filter((s) => s.status === 'forming' || s.status === 'active')
      .map((s) => ({ ...s }));
  }
}
