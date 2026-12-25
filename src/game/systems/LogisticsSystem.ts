import { OUTPOST_MAX_SUPPLY_LINK_DIST } from '../../config/outposts';
import type { FactionId, SupplyLinkSnapshot } from '../../types/game';
import type { Building } from '../entities/Building';
import type { TerritoryFlag } from '../entities/TerritoryFlag';
import type { Unit } from '../entities/Unit';
import { dist } from '../utils/noise';
import type { SpatialHash } from './SpatialHash';

/**
 * Computes live Logistics & Supply Network connectivity:
 * - Connects Main HQ <-> Owned Outposts <-> Adjacent Outposts
 * - Evaluates route danger (`safe` | `risky` | `cut`) by scanning enemies along link segments
 * - Propagates BFS connectivity so cut supply lines degrade outpost stability & output
 */
export class LogisticsSystem {
  playerLinks: SupplyLinkSnapshot[] = [];
  private timer = 0.8;
  private queryBuf: Unit[] = [];

  reset(): void {
    this.playerLinks = [];
    this.timer = 0.8;
  }

  update(
    dt: number,
    playerFactionId: FactionId,
    buildings: Building[],
    flags: TerritoryFlag[],
    spatialHash: SpatialHash<Unit>,
  ): void {
    this.timer -= dt;
    if (this.timer > 0) return;
    this.timer = 1.4;

    const linksOut: SupplyLinkSnapshot[] = [];
    const byFaction = new Map<FactionId, TerritoryFlag[]>();
    for (const f of flags) {
      if (!f.ownerId) continue;
      f.supplyConnected = false;
      const arr = byFaction.get(f.ownerId) ?? [];
      arr.push(f);
      byFaction.set(f.ownerId, arr);
    }

    for (const [fid, ownFlags] of byFaction) {
      const hq = buildings.find((b) => b.alive && b.factionId === fid && b.def.isHQ);
      if (!hq) continue;

      type Node = { key: string; x: number; y: number; flag?: TerritoryFlag };
      const nodes: Node[] = [{ key: 'hq', x: hq.x, y: hq.y }];
      for (const f of ownFlags) nodes.push({ key: `f_${f.id}`, x: f.x, y: f.y, flag: f });

      const visited = new Set<string>(['hq']);
      const queue: Node[] = [nodes[0]];

      while (queue.length > 0) {
        const cur = queue.shift()!;
        for (const next of nodes) {
          if (visited.has(next.key)) continue;
          const d = dist(cur.x, cur.y, next.x, next.y);
          if (d > OUTPOST_MAX_SUPPLY_LINK_DIST) continue;

          const status = this.assessLinkDanger(fid, cur.x, cur.y, next.x, next.y, spatialHash);
          if (fid === playerFactionId) {
            linksOut.push({ fromX: cur.x, fromY: cur.y, toX: next.x, toY: next.y, status });
          }
          if (status !== 'cut') {
            visited.add(next.key);
            if (next.flag) next.flag.supplyConnected = true;
            queue.push(next);
          }
        }
      }
    }

    this.playerLinks = linksOut;
  }

  private assessLinkDanger(
    factionId: FactionId,
    ax: number,
    ay: number,
    bx: number,
    by: number,
    spatialHash: SpatialHash<Unit>,
  ): 'safe' | 'risky' | 'cut' {
    const steps = 4;
    let maxEnemies = 0;
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      const sx = ax + (bx - ax) * t;
      const sy = ay + (by - ay) * t;
      const near = spatialHash.queryRadius(sx, sy, 220, this.queryBuf);
      let count = 0;
      for (let j = 0; j < near.length; j++) {
        if (near[j].alive && near[j].factionId !== factionId && !near[j].def.canGather) count += 1;
      }
      if (count > maxEnemies) maxEnemies = count;
    }
    if (maxEnemies >= 3) return 'cut';
    if (maxEnemies >= 1) return 'risky';
    return 'safe';
  }
}
