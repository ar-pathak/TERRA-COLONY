import { MAP_CENTER, MAP_HEIGHT, MAP_WIDTH } from '../../config/constants';
import { FACTION_IDS, FACTIONS } from '../../config/factions';
import { OUTPOST_CATALOG, OUTPOST_MAX_SUPPLY_LINK_DIST } from '../../config/outposts';
import type {
  FactionId,
  OutpostType,
  StrategicFactionSnapshot,
  StrategicObjective,
} from '../../types/game';
import type { Building } from '../entities/Building';
import type { ResourceNode } from '../entities/ResourceNode';
import type { TerritoryFlag } from '../entities/TerritoryFlag';
import type { Unit } from '../entities/Unit';
import { dist } from '../utils/noise';
import type { FactionDiplomacySystem } from './FactionDiplomacySystem';
import type { MapManager } from './MapManager';
import type { ResourceSystem } from './ResourceSystem';
import type { TerritorySystem } from './TerritorySystem';

export interface CandidateExpansionSite {
  x: number;
  y: number;
  score: number;
  recommendedType: OutpostType;
  discoveredAt: number;
}

interface FactionStrategicMemory {
  objective: StrategicObjective;
  lastDecisionTime: number;
  nextExpandAttempt: number;
  discoveredSites: CandidateExpansionSite[];
}

/**
 * Strategic AI Controller (v5.0 Priority 3):
 * Utility-based strategic planner shared across all AI rival colonies:
 * - Scout-driven territory discovery (no omniscient site scanning!)
 * - Autonomous multi-outpost construction following exact player rules (`canPlaceOutpost`/`placeOutpost`)
 * - Evaluates resource density, distance to HQ, supply connectivity, threats, and diplomacy
 * - Maintains objective memory & cooldowns to eliminate jittery task thrashing
 */
export class StrategicAIController {
  private memory = new Map<FactionId, FactionStrategicMemory>();
  private tickTimer = 2.0;

  constructor() {
    this.reset();
  }

  reset(): void {
    this.memory.clear();
    this.tickTimer = 2.0;
    for (const fid of FACTION_IDS) {
      this.memory.set(fid, {
        objective: 'resource_expansion',
        lastDecisionTime: -999,
        nextExpandAttempt: fid === 'red_fire_ants' ? 68 : fid === 'termites' ? 82 : 95,
        discoveredSites: [],
      });
    }
  }

  getObjective(factionId: FactionId): StrategicObjective {
    return this.memory.get(factionId)?.objective ?? 'resource_expansion';
  }

  update(
    dt: number,
    simTime: number,
    aiFactionIds: FactionId[],
    units: Unit[],
    buildings: Building[],
    nodes: ResourceNode[],
    outposts: TerritoryFlag[],
    mapManager: MapManager,
    territorySystem: TerritorySystem,
    resourceSystem: ResourceSystem,
    diplomacy: FactionDiplomacySystem,
  ): void {
    this.tickTimer -= dt;
    if (this.tickTimer > 0) return;
    this.tickTimer = 3.2;

    for (const fid of aiFactionIds) {
      const hq = buildings.find((b) => b.alive && b.factionId === fid && b.def.isHQ);
      if (!hq) continue;
      const mem = this.memory.get(fid)!;
      const ownUnits = units.filter((u) => u.alive && u.factionId === fid);
      const ownOutposts = outposts.filter((o) => o.ownerId === fid && !o.destroyed);
      const stock = resourceSystem.getStockpile(fid);

      // 1. Scout-driven territory discovery: record candidate sites around own scouts & frontier units
      this.discoverSites(mem, ownUnits, hq, nodes, outposts, mapManager, simTime);

      // 2. Utility-based Strategic Objective evaluation (minimum 18s cooldown between flips)
      if (simTime - mem.lastDecisionTime >= 18) {
        const ownCombat = ownUnits.filter((u) => !u.def.canGather).length;
        const cutOutposts = ownOutposts.filter((o) => !o.supplyConnected).length;
        const besieged = ownOutposts.some((o) => o.underSiege);
        const primaryRival = diplomacy.getPrimaryRival(fid);
        const highHostility = primaryRival ? diplomacy.getHostility(fid, primaryRival) >= 82 : false;

        const utilities: Array<[StrategicObjective, number]> = [
          ['supply_protection', cutOutposts > 0 || besieged ? 92 : 12],
          ['resource_expansion', stock.food < 180 || stock.material < 160 ? 80 : ownOutposts.length < 3 ? 65 : 28],
          ['defensive_expansion', fid === 'termites' && ownOutposts.length >= 1 ? 66 : 30],
          ['military_expansion', ownCombat >= 7 ? 68 : 34],
          ['scouting_expansion', mem.discoveredSites.length < 2 ? 70 : 18],
          ['territory_denial', ownOutposts.length >= 2 && highHostility ? 64 : 25],
          ['border_pressure', fid === 'red_fire_ants' && ownCombat >= 5 ? 76 : 32],
        ];
        utilities.sort((a, b) => b[1] - a[1]);
        mem.objective = utilities[0][0];
        mem.lastDecisionTime = simTime;
      }

      // 3. Autonomous multi-outpost expansion (uses EXACT SAME rules & costs as Player!)
      const maxOutposts = fid === 'termites' ? 4 : fid === 'red_fire_ants' ? 4 : 3;
      if (simTime >= mem.nextExpandAttempt && ownOutposts.length < maxOutposts) {
        const bestSite = mem.discoveredSites
          .filter((s) => territorySystem.canPlaceOutpost(fid, s.recommendedType, s.x, s.y, mapManager, true).valid)
          .sort((a, b) => b.score - a.score)[0];

        if (bestSite) {
          const def = OUTPOST_CATALOG[bestSite.recommendedType];
          const canPay = resourceSystem.canAfford(fid, def.cost);
          if (canPay) {
            const flag = territorySystem.placeOutpost(fid, bestSite.recommendedType, bestSite.x, bestSite.y, mapManager, false);
            if (flag) {
              mem.discoveredSites = mem.discoveredSites.filter((s) => dist(s.x, s.y, flag.x, flag.y) > 450);
              mem.nextExpandAttempt = simTime + 85;
              // Dispatch nearby worker & guard to actually staff & build the outpost!
              const w = ownUnits.find((u) => u.def.canGather && u.convoyId === null && u.state !== 'building');
              if (w) {
                w.assignedOutpostId = flag.id;
                flag.assignedWorkerIds.add(w.id);
                w.orderMove(flag.x, flag.y, false);
              }
              const escort = ownUnits.find((u) => !u.def.canGather && !u.isRaider && u.state === 'idle');
              if (escort) escort.orderMove(flag.x + 28, flag.y, true);
            } else {
              mem.nextExpandAttempt = simTime + 25;
            }
          } else {
            mem.nextExpandAttempt = simTime + 20;
          }
        } else {
          // Send a scout outward toward center/unclaimed regions to discover valid sites
          const scout = ownUnits.find((u) => u.unitType === 'scout' && u.state === 'idle');
          if (scout) {
            const ang = Math.atan2(MAP_CENTER.y - hq.y, MAP_CENTER.x - hq.x) + (Math.random() - 0.5) * 1.4;
            const d = 1400 + Math.random() * 2400;
            scout.orderMove(
              Math.max(400, Math.min(MAP_WIDTH - 400, hq.x + Math.cos(ang) * d)),
              Math.max(400, Math.min(MAP_HEIGHT - 400, hq.y + Math.sin(ang) * d)),
              false,
            );
          }
          mem.nextExpandAttempt = simTime + 24;
        }
      }
    }
  }

  private discoverSites(
    mem: FactionStrategicMemory,
    ownUnits: Unit[],
    hq: Building,
    nodes: ResourceNode[],
    outposts: TerritoryFlag[],
    mapManager: MapManager,
    simTime: number,
  ): void {
    const scouts = ownUnits.filter((u) => u.unitType === 'scout' || dist(u.x, u.y, hq.x, hq.y) > 900);
    for (const u of scouts.slice(0, 6)) {
      if (mem.discoveredSites.length >= 10) break;
      const dHQ = dist(u.x, u.y, hq.x, hq.y);
      if (dHQ < 950 || dHQ > OUTPOST_MAX_SUPPLY_LINK_DIST * 0.96) continue;
      if (mapManager.isWaterAtWorld(u.x, u.y)) continue;
      if (mem.discoveredSites.some((s) => dist(s.x, s.y, u.x, u.y) < 750)) continue;
      if (outposts.some((o) => dist(o.x, o.y, u.x, u.y) < 700)) continue;

      // Evaluate local resource richness & pick best outpost specialty
      let foodAmt = 0;
      let matAmt = 0;
      let watAmt = 0;
      for (const n of nodes) {
        if (n.permanentlyGone || n.state === 'depleted') continue;
        if (dist(n.x, n.y, u.x, u.y) <= 560) {
          if (n.resourceType === 'food') foodAmt += n.amount;
          else if (n.resourceType === 'material') matAmt += n.amount;
          else watAmt += n.amount;
        }
      }
      const totalRes = foodAmt + matAmt + watAmt;
      if (totalRes < 180) continue;

      const recommendedType: OutpostType =
        mem.objective === 'defensive_expansion'
          ? 'defensive_outpost'
          : mem.objective === 'military_expansion' || mem.objective === 'border_pressure'
            ? 'military_outpost'
            : mem.objective === 'scouting_expansion'
              ? 'scout_outpost'
              : matAmt >= foodAmt && matAmt >= watAmt
                ? 'mining_outpost'
                : watAmt >= foodAmt
                  ? 'water_outpost'
                  : 'resource_outpost';

      const score = totalRes * 0.15 + (FACTIONS[u.factionId].ai.prefersNearestEnemy ? 20 : 10) - dHQ * 0.01;
      mem.discoveredSites.push({ x: Math.round(u.x), y: Math.round(u.y), score, recommendedType, discoveredAt: simTime });
    }
    // Prune stale discovered sites older than 4 minutes
    mem.discoveredSites = mem.discoveredSites.filter((s) => simTime - s.discoveredAt < 240);
  }

  getSnapshots(
    aiFactionIds: FactionId[],
    outposts: TerritoryFlag[],
    units: Unit[],
    activeConvoyCountByFaction: (fid: FactionId) => number,
    activeSiegeCountByFaction: (fid: FactionId) => number,
  ): StrategicFactionSnapshot[] {
    return aiFactionIds.map((fid) => {
      const mem = this.memory.get(fid);
      return {
        factionId: fid,
        objective: mem?.objective ?? 'resource_expansion',
        outpostCount: outposts.filter((o) => o.ownerId === fid && !o.destroyed).length,
        knownSites: mem?.discoveredSites.length ?? 0,
        activeConvoys: activeConvoyCountByFaction(fid),
        activeSieges: activeSiegeCountByFaction(fid),
        militaryStrength: units.filter((u) => u.alive && u.factionId === fid && !u.def.canGather).length,
      };
    });
  }

  serialize(): Array<{ factionId: FactionId; mem: FactionStrategicMemory }> {
    return Array.from(this.memory.entries()).map(([factionId, mem]) => ({
      factionId,
      mem: { ...mem, discoveredSites: mem.discoveredSites.map((s) => ({ ...s })) },
    }));
  }

  deserialize(items: Array<{ factionId: FactionId; mem: FactionStrategicMemory }>): void {
    this.memory.clear();
    for (const it of items) {
      this.memory.set(it.factionId, { ...it.mem, discoveredSites: it.mem.discoveredSites.map((s) => ({ ...s })) });
    }
  }
}
