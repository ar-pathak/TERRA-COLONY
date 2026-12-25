import { OUTPOST_CATALOG } from '../../config/outposts';
import type {
  FactionId,
  OutpostOperationalState,
  OutpostRole,
  OutpostRoleAllocation,
  ResourceType,
} from '../../types/game';
import type { Building } from '../entities/Building';
import type { ResourceNode } from '../entities/ResourceNode';
import type { TerritoryFlag } from '../entities/TerritoryFlag';
import type { Unit } from '../entities/Unit';
import { dist } from '../utils/noise';
import type { SpatialHash } from './SpatialHash';

export interface OutpostNeedRequest {
  outpostId: number;
  factionId: FactionId;
  resourceType: ResourceType;
  amount: number;
  urgency: number; // 0..1
}

/**
 * Outpost Autonomy System (v5.0 Priority 1):
 * Transforms each controlled TerritoryFlag into a self-managing operational base:
 * - Dynamic priority-based worker role allocation (gatherer/carrier/builder/defender/scout/repair)
 * - Node task reservation so gatherers spread cleanly instead of piling onto one node
 * - Local storage tracking, production/consumption rates, and deficit/surplus requests
 * - Legitimate-visibility patrol response (no omniscient enemy tracking)
 * - Operational state transitions (establishing -> operational / understaffed / low_supplies /
 *   under_threat / under_siege / isolated / abandoned / destroyed)
 */
export class OutpostAutonomySystem {
  private tickTimer = 0.6;
  private queryBuf: Unit[] = [];
  pendingRequests: OutpostNeedRequest[] = [];

  reset(): void {
    this.tickTimer = 0.6;
    this.pendingRequests = [];
  }

  /**
   * Computes a dynamic role split based on outpost type, local deficit, threats, and worker count.
   * For example, 20 workers on a balanced operational outpost yields ~8 gatherers, 5 carriers,
   * 3 builders, 3 defenders, 1 scout — scaling naturally down or up for any N.
   */
  computeRoleTargets(
    outpost: TerritoryFlag,
    workerCount: number,
    hasUnfinishedNearby: boolean,
    hasDamagedNearby: boolean,
    underThreat: boolean,
  ): OutpostRoleAllocation {
    if (workerCount <= 0) {
      return { gatherer: 0, carrier: 0, builder: 0, defender: 0, scout: 0, repair: 0 };
    }

    const weights: Record<OutpostRole, number> = {
      gatherer: 0.4,
      carrier: 0.25,
      builder: hasUnfinishedNearby ? 0.22 : 0.1,
      defender: underThreat ? 0.35 : 0.15,
      scout: outpost.outpostType === 'scout_outpost' ? 0.18 : 0.05,
      repair: hasDamagedNearby ? 0.16 : 0.05,
    };

    if (outpost.outpostType === 'resource_outpost' || outpost.outpostType === 'mining_outpost' || outpost.outpostType === 'water_outpost') {
      weights.gatherer += 0.15;
    } else if (outpost.outpostType === 'military_outpost' || outpost.outpostType === 'defensive_outpost') {
      weights.defender += 0.16;
    }

    const sumW = weights.gatherer + weights.carrier + weights.builder + weights.defender + weights.scout + weights.repair;
    const roles: OutpostRole[] = ['gatherer', 'carrier', 'builder', 'defender', 'scout', 'repair'];
    const alloc: OutpostRoleAllocation = { gatherer: 0, carrier: 0, builder: 0, defender: 0, scout: 0, repair: 0 };
    const fracs: Array<{ role: OutpostRole; frac: number }> = [];
    let assigned = 0;

    for (const role of roles) {
      const exact = (weights[role] / sumW) * workerCount;
      const base = Math.floor(exact);
      alloc[role] = base;
      assigned += base;
      fracs.push({ role, frac: exact - base });
    }
    fracs.sort((a, b) => b.frac - a.frac);
    let idx = 0;
    while (assigned < workerCount) {
      alloc[fracs[idx % fracs.length].role] += 1;
      assigned += 1;
      idx += 1;
    }
    return alloc;
  }

  assignWorkerToOutpost(unit: Unit, outpost: TerritoryFlag): void {
    unit.assignedOutpostId = outpost.id;
    outpost.assignedWorkerIds.add(unit.id);
  }

  releaseWorker(unit: Unit, outposts: TerritoryFlag[]): void {
    if (unit.assignedOutpostId === null) return;
    const prev = outposts.find((o) => o.id === unit.assignedOutpostId);
    if (prev) prev.assignedWorkerIds.delete(unit.id);
    unit.assignedOutpostId = null;
    unit.outpostRole = null;
  }

  update(
    dt: number,
    simTime: number,
    outposts: TerritoryFlag[],
    units: Unit[],
    buildings: Building[],
    nodes: ResourceNode[],
    spatialHash: SpatialHash<Unit>,
    canSeeEnemy: (factionId: FactionId, x: number, y: number) => boolean,
  ): void {
    this.tickTimer -= dt;
    if (this.tickTimer > 0) return;
    this.tickTimer = 1.1;

    this.pendingRequests = [];

    for (const op of outposts) {
      if (op.destroyed) {
        op.operationalState = 'destroyed';
        continue;
      }
      if (!op.ownerId) {
        op.operationalState = 'abandoned';
        op.currentObjective = 'Unclaimed site';
        continue;
      }

      // Prune dead or reassigned worker references
      for (const wid of Array.from(op.assignedWorkerIds)) {
        const u = units.find((it) => it.alive && it.id === wid && it.factionId === op.ownerId);
        if (!u) op.assignedWorkerIds.delete(wid);
      }

      // Auto-adopt nearby idle/gathering workers belonging to the outpost owner if staff < 3
      const near = spatialHash.queryRadius(op.x, op.y, op.influenceRadius + 140, this.queryBuf);
      if (op.assignedWorkerIds.size < 3) {
        for (let i = 0; i < near.length && op.assignedWorkerIds.size < 3; i++) {
          const u = near[i];
          if (
            u.alive &&
            u.factionId === op.ownerId &&
            u.def.canGather &&
            u.convoyId === null &&
            u.assignedOutpostId === null
          ) {
            this.assignWorkerToOutpost(u, op);
          }
        }
      }

      // Threat detection using legitimate visibility (never omniscient)
      const visibleEnemies: Unit[] = [];
      let ownCombatCount = 0;
      let ownCombatScore = 0;
      for (let i = 0; i < near.length; i++) {
        const u = near[i];
        if (!u.alive) continue;
        if (u.factionId === op.ownerId && !u.def.canGather) {
          ownCombatCount += 1;
          ownCombatScore += u.effectiveAttack + u.hp * 0.1;
        } else if (
          u.factionId !== op.ownerId &&
          !u.def.canGather &&
          dist(u.x, u.y, op.x, op.y) <= op.visionRange &&
          canSeeEnemy(op.ownerId, u.x, u.y)
        ) {
          visibleEnemies.push(u);
        }
      }

      op.defensiveStrength = Math.round(ownCombatScore + op.defenseBonusArmor * 15);
      op.patrolCount = ownCombatCount;
      op.threatLevel =
        visibleEnemies.length === 0
          ? 'none'
          : visibleEnemies.length <= 2
            ? 'low'
            : visibleEnemies.length <= 5
              ? 'medium'
              : 'high';

      const unfinishedNearby = buildings.find(
        (b) => b.alive && b.factionId === op.ownerId && !b.isConstructed && dist(b.x, b.y, op.x, op.y) < op.influenceRadius + 180,
      );
      const damagedNearby = buildings.find(
        (b) => b.alive && b.factionId === op.ownerId && b.isConstructed && b.hp < b.maxHp * 0.85 && dist(b.x, b.y, op.x, op.y) < op.influenceRadius + 180,
      );

      // Compute worker statistics & role allocations
      const workers: Unit[] = [];
      let active = 0;
      let injured = 0;
      for (const wid of op.assignedWorkerIds) {
        const w = units.find((it) => it.alive && it.id === wid);
        if (!w || w.convoyId !== null) continue;
        workers.push(w);
        if (w.state !== 'idle') active += 1;
        if (w.hp < w.maxHp * 0.6) injured += 1;
      }
      op.workerCount = workers.length;
      op.assignedWorkers = op.assignedWorkerIds.size;
      op.activeWorkers = active;
      op.availableWorkers = Math.max(0, workers.length - active);
      op.injuredWorkers = injured;

      const targets = this.computeRoleTargets(
        op,
        workers.length,
        Boolean(unfinishedNearby),
        Boolean(damagedNearby),
        visibleEnemies.length > 0,
      );
      op.roleCounts = { gatherer: 0, carrier: 0, builder: 0, defender: 0, scout: 0, repair: 0 };

      // Reset resource node reservation counters before fresh pass
      op.reservedNodeCounts.clear();
      const roleOrder: OutpostRole[] = ['gatherer', 'carrier', 'builder', 'defender', 'scout', 'repair'];
      let cursor = 0;
      for (const role of roleOrder) {
        for (let k = 0; k < targets[role] && cursor < workers.length; k++) {
          const w = workers[cursor++];
          w.outpostRole = role;
          op.roleCounts[role] += 1;
        }
      }

      // Execute autonomous tasks for idle assigned workers
      for (const w of workers) {
        if (w.state !== 'idle') {
          if (w.targetResourceId !== null) {
            op.reservedNodeCounts.set(w.targetResourceId, (op.reservedNodeCounts.get(w.targetResourceId) ?? 0) + 1);
          }
          continue;
        }
        if (w.outpostRole === 'builder' && unfinishedNearby) {
          w.orderBuild(unfinishedNearby.id);
        } else if (w.outpostRole === 'repair' && damagedNearby) {
          w.orderMove(damagedNearby.x, damagedNearby.y, false);
          if (dist(w.x, w.y, damagedNearby.x, damagedNearby.y) < damagedNearby.radius + 32) {
            damagedNearby.repairFull();
          }
        } else if (w.outpostRole === 'defender' && visibleEnemies.length > 0) {
          w.orderDefendArea(op.x, op.y);
        } else if (w.outpostRole === 'scout') {
          const ang = (simTime * 0.35 + w.id) % (Math.PI * 2);
          w.orderPatrol(op.x + Math.cos(ang) * op.patrolRadius, op.y + Math.sin(ang) * op.patrolRadius);
        } else if (w.outpostRole === 'gatherer' || w.outpostRole === 'carrier') {
          const chosen = this.pickBestNodeForOutpost(op, nodes);
          if (chosen) {
            w.orderGather(chosen.id);
            op.reservedNodeCounts.set(chosen.id, (op.reservedNodeCounts.get(chosen.id) ?? 0) + 1);
          }
        }
      }

      // Local patrol coordination (never omniscient: only responds to visibleEnemies)
      for (let i = 0; i < near.length; i++) {
        const u = near[i];
        if (!u.alive || u.factionId !== op.ownerId || u.def.canGather || u.convoyId !== null || u.isRaider) continue;
        if (visibleEnemies.length > 0) {
          if (u.state === 'idle' || u.state === 'patrolling' || u.state === 'defending') {
            u.orderAttackUnit(visibleEnemies[0].id);
          }
        } else if (u.state === 'idle' && dist(u.x, u.y, op.x, op.y) <= op.patrolRadius + 80) {
          const patrolAng = ((u.id * 1.7 + simTime * 0.05) % (Math.PI * 2));
          u.orderPatrol(
            op.x + Math.cos(patrolAng) * (op.patrolRadius * 0.8),
            op.y + Math.sin(patrolAng) * (op.patrolRadius * 0.8),
          );
        }
      }

      // Update rolling production/consumption metrics (30s window)
      const elapsed = Math.max(8, simTime - op.recentProduced.windowStart);
      if (elapsed >= 30) {
        op.productionPerMin = {
          food: Math.round((op.recentProduced.food / elapsed) * 60),
          material: Math.round((op.recentProduced.material / elapsed) * 60),
          water: Math.round((op.recentProduced.water / elapsed) * 60),
        };
        op.recentProduced = { food: 0, material: 0, water: 0, windowStart: simTime };
      } else {
        op.productionPerMin = {
          food: Math.round((op.recentProduced.food / elapsed) * 60),
          material: Math.round((op.recentProduced.material / elapsed) * 60),
          water: Math.round((op.recentProduced.water / elapsed) * 60),
        };
      }
      op.consumptionPerMin = {
        food: Math.round(op.workerCount * 1.4 + op.patrolCount * 1.8),
        material: damagedNearby ? 6 : 0,
        water: Math.round(op.workerCount * 0.7),
      };

      // Operational food consumption from local outpost stock
      const foodUse = (op.consumptionPerMin.food * 1.1) / 60;
      op.withdrawLocal('food', foodUse);

      // Update operational state machine
      op.operationalState = this.evaluateOperationalState(op, visibleEnemies.length);
      op.currentObjective = this.describeObjective(op, unfinishedNearby);

      // Emit real resource deficit requests for ConvoySystem when below threshold
      if (simTime - op.lastSupplyRequestTime >= 10) {
        const def = OUTPOST_CATALOG[op.outpostType];
        for (const res of ['food', 'material', 'water'] as ResourceType[]) {
          const have = op.localStock[res] + op.incomingStock[res];
          const target = Math.max(op.minStockThresholds[res], def.storageCap[res] * 0.35);
          if (have < target) {
            const need = Math.round(Math.min(110, target - have));
            if (need >= 18) {
              this.pendingRequests.push({
                outpostId: op.id,
                factionId: op.ownerId,
                resourceType: res,
                amount: need,
                urgency: Math.min(1, 1 - have / Math.max(1, target)),
              });
              op.lastSupplyRequestTime = simTime;
            }
          }
        }
      }
    }
  }

  private pickBestNodeForOutpost(op: TerritoryFlag, nodes: ResourceNode[]): ResourceNode | null {
    const preferred: ResourceType =
      op.localStock.food < op.minStockThresholds.food
        ? 'food'
        : op.localStock.material < op.minStockThresholds.material
          ? 'material'
          : op.localStock.water < op.minStockThresholds.water
            ? 'water'
            : op.outpostType === 'mining_outpost'
              ? 'material'
              : op.outpostType === 'water_outpost'
                ? 'water'
                : 'food';

    let best: ResourceNode | null = null;
    let bestScore = -Infinity;
    for (const n of nodes) {
      if (n.permanentlyGone || n.state === 'depleted' || n.amount < 5) continue;
      const d = dist(op.x, op.y, n.x, n.y);
      if (d > op.influenceRadius + 460) continue;
      const assignedHere = op.reservedNodeCounts.get(n.id) ?? 0;
      if (assignedHere >= 3) continue; // spread workers across distinct nodes!
      const typeBonus = n.resourceType === preferred ? 260 : 0;
      const qtyBonus = (n.amount / Math.max(1, n.maxAmount)) * 80;
      const penalty = assignedHere * 110;
      const score = typeBonus + qtyBonus - d * 0.45 - penalty;
      if (score > bestScore) {
        bestScore = score;
        best = n;
      }
    }
    return best;
  }

  private evaluateOperationalState(op: TerritoryFlag, visibleEnemyCount: number): OutpostOperationalState {
    if (op.destroyed) return 'destroyed';
    if (!op.ownerId) return 'abandoned';
    if (op.captureProgress < 1) return 'establishing';
    if (op.underSiege) return 'under_siege';
    if (!op.supplyConnected && op.stability < 65) return 'isolated';
    if (visibleEnemyCount > 0) return 'under_threat';
    if (op.localStock.food < 16 || op.localStock.water < 12) return 'low_supplies';
    if (op.workerCount === 0 && op.patrolCount === 0) return 'understaffed';
    return 'operational';
  }

  private describeObjective(op: TerritoryFlag, unfinished?: Building): string {
    switch (op.operationalState) {
      case 'under_siege':
        return 'Holding under siege — reinforcements needed';
      case 'under_threat':
        return 'Patrols engaging intruders';
      case 'isolated':
        return 'Supply line cut — conserve local stock';
      case 'low_supplies':
        return 'Awaiting supply convoy';
      case 'establishing':
        return 'Securing perimeter & claiming ground';
      case 'understaffed':
        return 'Needs assigned workers/garrison';
      default:
        return unfinished ? `Constructing ${unfinished.def.name}` : 'Gathering & maintaining local supply';
    }
  }
}
