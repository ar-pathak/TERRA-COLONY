import { FACTIONS } from '../../config/factions';
import type {
  ConvoySnapshot,
  ConvoyStatus,
  FactionId,
  GameEventBus,
  ResourceBundle,
  ResourceType,
  WorldPoint,
} from '../../types/game';
import type { Building } from '../entities/Building';
import type { TerritoryFlag } from '../entities/TerritoryFlag';
import type { Unit } from '../entities/Unit';
import { dist } from '../utils/noise';
import type { BattlefieldRemainsSystem } from './BattlefieldRemainsSystem';
import type { OutpostNeedRequest } from './OutpostAutonomySystem';
import type { PathfindingSystem } from './PathfindingSystem';
import type { ResourceSystem } from './ResourceSystem';
import type { SpatialHash } from './SpatialHash';

export interface ActiveConvoy {
  id: number;
  factionId: FactionId;
  sourceId: number | 'hq';
  sourceName: string;
  destinationId: number | 'hq';
  destinationName: string;
  manifest: ResourceBundle;
  initialTotal: number;
  carrierIds: number[];
  escortIds: number[];
  route: WorldPoint[];
  routeIndex: number;
  x: number;
  y: number;
  destX: number;
  destY: number;
  originX: number;
  originY: number;
  status: ConvoyStatus;
  threatLevel: 'low' | 'medium' | 'high';
  routeStatus: 'safe' | 'risky' | 'cut';
  spawnedAt: number;
  settled: boolean; // anti-duplication guard: true once manifest is deposited or dropped
}

/**
 * Physical Supply Convoy System (v5.0 Priority 2):
 * - Replaces abstract mathematical resource teleports with real carrier ant convoys
 * - Reserves & withdraws actual inventory at dispatch (HQ or Outpost)
 * - Transports cargo along PathfindingSystem routes with optional combat escorts
 * - Supports interception by rival factions/raiders (drops lost cargo as remains)
 * - Guarantees zero inventory duplication via `settled` guard and exact accounting
 */
export class ConvoySystem {
  convoys: ActiveConvoy[] = [];
  private nextId: () => number;
  private events: GameEventBus;
  private resourceSystem: ResourceSystem;
  private remainsSystem: BattlefieldRemainsSystem;
  private dispatchCooldown = 2.0;
  private onInterception?: (victimFactionId: FactionId, attackerFactionId: FactionId, x: number, y: number) => void;
  private queryBuf: Unit[] = [];

  constructor(
    nextId: () => number,
    events: GameEventBus,
    resourceSystem: ResourceSystem,
    remainsSystem: BattlefieldRemainsSystem,
  ) {
    this.nextId = nextId;
    this.events = events;
    this.resourceSystem = resourceSystem;
    this.remainsSystem = remainsSystem;
  }

  setOnInterception(cb: (victim: FactionId, attacker: FactionId, x: number, y: number) => void): void {
    this.onInterception = cb;
  }

  reset(): void {
    this.convoys = [];
    this.dispatchCooldown = 2.0;
  }

  private manifestTotal(m: ResourceBundle): number {
    return Math.round(m.food + m.material + m.water);
  }

  createConvoy(
    factionId: FactionId,
    source: { id: number | 'hq'; name: string; x: number; y: number; flag?: TerritoryFlag },
    dest: { id: number | 'hq'; name: string; x: number; y: number; flag?: TerritoryFlag },
    requested: ResourceBundle,
    units: Unit[],
    pathfinding: PathfindingSystem | null,
    simTime: number,
    isPlayer: boolean,
  ): ActiveConvoy | null {
    const reqTotal = this.manifestTotal(requested);
    if (reqTotal <= 0) return null;

    // Limit concurrent convoys per faction to prevent carrier exhaustion
    const activeCount = this.convoys.filter(
      (c) => !c.settled && c.factionId === factionId && c.destinationId === dest.id,
    ).length;
    if (activeCount >= 2) return null;

    // Find real physical carrier worker(s) belonging to this faction
    const carrierPool = units
      .filter(
        (u) =>
          u.alive &&
          u.factionId === factionId &&
          u.def.canGather &&
          u.convoyId === null &&
          u.state !== 'building' &&
          !u.isRetreating,
      )
      .sort((a, b) => {
        const aScore = (a.state === 'idle' ? -400 : 0) + dist(a.x, a.y, source.x, source.y);
        const bScore = (b.state === 'idle' ? -400 : 0) + dist(b.x, b.y, source.x, source.y);
        return aScore - bScore;
      });

    if (carrierPool.length === 0) return null;
    const carrierCount = reqTotal >= 80 && carrierPool.length >= 2 ? 2 : 1;
    const carriers = carrierPool.slice(0, carrierCount);

    // Reserve and withdraw ACTUAL inventory from source (never fabricate resources!)
    const withdrawn: ResourceBundle = { food: 0, material: 0, water: 0 };
    if (source.flag) {
      if (!source.flag.reserve(requested)) return null;
      const got = source.flag.releaseAndWithdrawReserved(requested);
      withdrawn.food = got.food;
      withdrawn.material = got.material;
      withdrawn.water = got.water;
      source.flag.outgoingStock.food += got.food;
      source.flag.outgoingStock.material += got.material;
      source.flag.outgoingStock.water += got.water;
    } else {
      const stock = this.resourceSystem.getStockpile(factionId);
      const clamped: ResourceBundle = {
        food: Math.min(Math.floor(stock.food), requested.food),
        material: Math.min(Math.floor(stock.material), requested.material),
        water: Math.min(Math.floor(stock.water), requested.water),
      };
      if (this.manifestTotal(clamped) < 12) return null;
      if (!this.resourceSystem.spend(factionId, clamped)) return null;
      withdrawn.food = clamped.food;
      withdrawn.material = clamped.material;
      withdrawn.water = clamped.water;
    }

    const total = this.manifestTotal(withdrawn);
    if (total <= 0) return null;

    if (dest.flag) {
      dest.flag.incomingStock.food += withdrawn.food;
      dest.flag.incomingStock.material += withdrawn.material;
      dest.flag.incomingStock.water += withdrawn.water;
    }

    // Assign up to 1 nearby combat unit as escort if available & idle/defending
    const escorts = units
      .filter(
        (u) =>
          u.alive &&
          u.factionId === factionId &&
          !u.def.canGather &&
          u.unitType !== 'commander' &&
          u.convoyId === null &&
          (u.state === 'idle' || u.state === 'patrolling') &&
          dist(u.x, u.y, source.x, source.y) < 550,
      )
      .slice(0, 1);

    const route = pathfinding
      ? pathfinding.findPath(source.x, source.y, dest.x, dest.y, 1800)
      : [{ x: dest.x, y: dest.y }];

    const id = this.nextId();
    for (const c of carriers) {
      c.convoyId = id;
      c.clearOrders();
      c.orderMove(dest.x, dest.y, false);
      c.path = route.slice();
      c.pathIndex = 0;
      c.carryingType = withdrawn.food >= withdrawn.material && withdrawn.food >= withdrawn.water
        ? 'food'
        : withdrawn.material >= withdrawn.water
          ? 'material'
          : 'water';
      c.carryingAmount = Math.round(total / carriers.length);
    }
    for (const e of escorts) {
      e.convoyId = id;
      e.orderMove(dest.x, dest.y, true);
    }

    const convoy: ActiveConvoy = {
      id,
      factionId,
      sourceId: source.id,
      sourceName: source.name,
      destinationId: dest.id,
      destinationName: dest.name,
      manifest: withdrawn,
      initialTotal: total,
      carrierIds: carriers.map((c) => c.id),
      escortIds: escorts.map((e) => e.id),
      route,
      routeIndex: 0,
      x: carriers[0].x,
      y: carriers[0].y,
      destX: dest.x,
      destY: dest.y,
      originX: source.x,
      originY: source.y,
      status: 'en_route',
      threatLevel: 'low',
      routeStatus: 'safe',
      spawnedAt: simTime,
      settled: false,
    };
    this.convoys.push(convoy);

    if (isPlayer) {
      this.events.onRaidAlert(`Convoy #${id}: ${source.name} → ${dest.name} (${total} cargo)`);
    }
    return convoy;
  }

  update(
    dt: number,
    simTime: number,
    requests: OutpostNeedRequest[],
    buildings: Building[],
    outposts: TerritoryFlag[],
    units: Unit[],
    spatialHash: SpatialHash<Unit>,
    pathfinding: PathfindingSystem | null,
    playerFactionId: FactionId,
    getRouteStatus: (ax: number, ay: number, bx: number, by: number, fid: FactionId) => 'safe' | 'risky' | 'cut',
  ): void {
    // 1. Fulfill outpost deficit requests & HQ surplus pulls periodically
    this.dispatchCooldown -= dt;
    if (this.dispatchCooldown <= 0) {
      this.dispatchCooldown = 2.6;
      const sorted = [...requests].sort((a, b) => b.urgency - a.urgency);
      for (const req of sorted.slice(0, 4)) {
        const destFlag = outposts.find((o) => o.id === req.outpostId && o.ownerId === req.factionId && !o.destroyed);
        if (!destFlag) continue;
        const hq = buildings.find((b) => b.alive && b.factionId === req.factionId && b.def.isHQ);
        const surplusOutpost = outposts.find(
          (o) =>
            o.id !== destFlag.id &&
            o.ownerId === req.factionId &&
            !o.destroyed &&
            o.supplyConnected &&
            o.getAvailable(req.resourceType) >= req.amount + 45,
        );
        const bundle: ResourceBundle = { food: 0, material: 0, water: 0 };
        bundle[req.resourceType] = req.amount;
        if (surplusOutpost) {
          this.createConvoy(
            req.factionId,
            { id: surplusOutpost.id, name: surplusOutpost.name, x: surplusOutpost.x, y: surplusOutpost.y, flag: surplusOutpost },
            { id: destFlag.id, name: destFlag.name, x: destFlag.x, y: destFlag.y, flag: destFlag },
            bundle,
            units,
            pathfinding,
            simTime,
            req.factionId === playerFactionId,
          );
        } else if (hq) {
          this.createConvoy(
            req.factionId,
            { id: 'hq', name: `${FACTIONS[req.factionId].shortName} HQ`, x: hq.x, y: hq.y },
            { id: destFlag.id, name: destFlag.name, x: destFlag.x, y: destFlag.y, flag: destFlag },
            bundle,
            units,
            pathfinding,
            simTime,
            req.factionId === playerFactionId,
          );
        }
      }

      // Also dispatch surplus Outpost -> HQ cargo convoys when an outpost exceeds 70% cap!
      for (const op of outposts) {
        if (!op.ownerId || op.destroyed || !op.supplyConnected) continue;
        const hq = buildings.find((b) => b.alive && b.factionId === op.ownerId && b.def.isHQ);
        if (!hq) continue;
        const surplus: ResourceBundle = { food: 0, material: 0, water: 0 };
        for (const r of ['food', 'material', 'water'] as ResourceType[]) {
          const threshold = Math.max(op.minStockThresholds[r] + 35, op.storageCap[r] * 0.55);
          const avail = op.getAvailable(r);
          if (avail > threshold) {
            surplus[r] = Math.min(80, Math.floor(avail - op.minStockThresholds[r]));
          }
        }
        if (this.manifestTotal(surplus) >= 35) {
          this.createConvoy(
            op.ownerId,
            { id: op.id, name: op.name, x: op.x, y: op.y, flag: op },
            { id: 'hq', name: `${FACTIONS[op.ownerId].shortName} HQ`, x: hq.x, y: hq.y },
            surplus,
            units,
            pathfinding,
            simTime,
            op.ownerId === playerFactionId,
          );
        }
      }
    }

    // 2. Advance active convoys, check interceptions, deliveries, and returns
    for (const convoy of this.convoys) {
      if (convoy.settled) continue;

      const aliveCarriers = convoy.carrierIds
        .map((id) => units.find((u) => u.alive && u.id === id))
        .filter((u): u is Unit => Boolean(u));
      const aliveEscorts = convoy.escortIds
        .map((id) => units.find((u) => u.alive && u.id === id))
        .filter((u): u is Unit => Boolean(u));

      // All carriers dead -> convoy destroyed, drop remaining cargo as salvageable remains
      if (aliveCarriers.length === 0) {
        this.dropManifestAsRemains(convoy);
        this.clearReservations(convoy, outposts);
        convoy.status = 'destroyed';
        convoy.settled = true;
        this.releaseUnits(aliveEscorts);
        if (convoy.factionId === playerFactionId) {
          this.events.onRaidAlert(`Convoy #${convoy.id} destroyed! Cargo dropped.`);
          this.events.onMinimapPing(convoy.x, convoy.y, '#ef4444');
        }
        continue;
      }

      // Track live carrier centroid
      let cx = 0;
      let cy = 0;
      for (const c of aliveCarriers) {
        cx += c.x;
        cy += c.y;
      }
      convoy.x = cx / aliveCarriers.length;
      convoy.y = cy / aliveCarriers.length;

      // Update escorts to stay near carriers
      for (const e of aliveEscorts) {
        if (e.state === 'idle' || (e.state === 'moving' && dist(e.x, e.y, convoy.x, convoy.y) > 120)) {
          e.orderMove(convoy.x + 18, convoy.y + 18, true);
        }
      }

      // Scan nearby legitimate enemy attackers along carrier positions
      const near = spatialHash.queryRadius(convoy.x, convoy.y, 260, this.queryBuf);
      let enemyCount = 0;
      let sampleEnemyFaction: FactionId | null = null;
      for (let i = 0; i < near.length; i++) {
        const u = near[i];
        if (u.alive && u.factionId !== convoy.factionId && !u.def.canGather) {
          enemyCount += 1;
          sampleEnemyFaction = u.factionId;
        }
      }
      convoy.threatLevel = enemyCount >= 3 ? 'high' : enemyCount >= 1 ? 'medium' : 'low';
      convoy.routeStatus = getRouteStatus(convoy.x, convoy.y, convoy.destX, convoy.destY, convoy.factionId);

      // Interception triggered when attackers engage carriers
      if (enemyCount > 0 && sampleEnemyFaction) {
        if (convoy.status === 'en_route') {
          convoy.status = 'intercepted';
          this.onInterception?.(convoy.factionId, sampleEnemyFaction, convoy.x, convoy.y);
          if (convoy.factionId === playerFactionId) {
            this.events.onUnderAttack?.(convoy.x, convoy.y, `Convoy #${convoy.id} Intercepted!`);
          }
        }
        // If unescorted and heavily outnumbered, retreat to origin
        if (aliveEscorts.length === 0 && enemyCount >= 2 && convoy.status !== 'returning') {
          convoy.status = 'returning';
          for (const c of aliveCarriers) {
            c.orderMove(convoy.originX, convoy.originY, false);
          }
        }
      } else if (convoy.status === 'intercepted') {
        convoy.status = 'en_route';
      }

      // Keep carriers marching toward active goal if they momentarily went idle
      const goalX = convoy.status === 'returning' ? convoy.originX : convoy.destX;
      const goalY = convoy.status === 'returning' ? convoy.originY : convoy.destY;
      for (const c of aliveCarriers) {
        if (c.state === 'idle' && dist(c.x, c.y, goalX, goalY) > 76) {
          c.orderMove(goalX, goalY, false);
        }
      }

      // Arrival check (either delivered to destination or returned safely to source)
      if (dist(convoy.x, convoy.y, goalX, goalY) <= 95) {
        this.clearReservations(convoy, outposts);
        const carrierSurvivalRatio = aliveCarriers.length / Math.max(1, convoy.carrierIds.length);
        const delivered: ResourceBundle = {
          food: Math.round(convoy.manifest.food * carrierSurvivalRatio),
          material: Math.round(convoy.manifest.material * carrierSurvivalRatio),
          water: Math.round(convoy.manifest.water * carrierSurvivalRatio),
        };
        const lostFood = convoy.manifest.food - delivered.food;
        if (lostFood > 2) {
          this.remainsSystem.spawnRemains('Lost Convoy Cargo', convoy.x, convoy.y, lostFood, Math.round(lostFood * 0.3));
        }

        const targetId = convoy.status === 'returning' ? convoy.sourceId : convoy.destinationId;
        if (targetId === 'hq') {
          if (delivered.food > 0) this.resourceSystem.deposit(convoy.factionId, 'food', delivered.food, convoy.x, convoy.y, convoy.factionId === playerFactionId);
          if (delivered.material > 0) this.resourceSystem.deposit(convoy.factionId, 'material', delivered.material, convoy.x, convoy.y, convoy.factionId === playerFactionId);
          if (delivered.water > 0) this.resourceSystem.deposit(convoy.factionId, 'water', delivered.water, convoy.x, convoy.y, convoy.factionId === playerFactionId);
        } else {
          const flag = outposts.find((o) => o.id === targetId && !o.destroyed);
          if (flag) {
            if (delivered.food > 0) flag.depositLocal('food', delivered.food);
            if (delivered.material > 0) flag.depositLocal('material', delivered.material);
            if (delivered.water > 0) flag.depositLocal('water', delivered.water);
          }
        }

        convoy.status = convoy.status === 'returning' ? 'evading' : 'delivered';
        convoy.settled = true;
        this.releaseUnits([...aliveCarriers, ...aliveEscorts]);
      }
    }

    // Prune settled convoys older than 6s (keeps HUD briefly readable)
    this.convoys = this.convoys.filter((c) => !c.settled || simTime - c.spawnedAt < 45);
    if (this.convoys.length > 36) {
      this.convoys = this.convoys.filter((c) => !c.settled).slice(-24);
    }
  }

  private clearReservations(convoy: ActiveConvoy, outposts: TerritoryFlag[]): void {
    if (typeof convoy.sourceId === 'number') {
      const src = outposts.find((o) => o.id === convoy.sourceId);
      if (src) {
        src.outgoingStock.food = Math.max(0, src.outgoingStock.food - convoy.manifest.food);
        src.outgoingStock.material = Math.max(0, src.outgoingStock.material - convoy.manifest.material);
        src.outgoingStock.water = Math.max(0, src.outgoingStock.water - convoy.manifest.water);
      }
    }
    if (typeof convoy.destinationId === 'number') {
      const dst = outposts.find((o) => o.id === convoy.destinationId);
      if (dst) {
        dst.incomingStock.food = Math.max(0, dst.incomingStock.food - convoy.manifest.food);
        dst.incomingStock.material = Math.max(0, dst.incomingStock.material - convoy.manifest.material);
        dst.incomingStock.water = Math.max(0, dst.incomingStock.water - convoy.manifest.water);
      }
    }
  }

  private dropManifestAsRemains(convoy: ActiveConvoy): void {
    const total = Math.max(10, Math.round(convoy.manifest.food + convoy.manifest.material * 0.4));
    this.remainsSystem.spawnRemains(
      `${FACTIONS[convoy.factionId].shortName} Convoy Wreck`,
      convoy.x,
      convoy.y,
      total,
      Math.round(convoy.manifest.food * 0.2),
    );
  }

  private releaseUnits(units: Unit[]): void {
    for (const u of units) {
      u.convoyId = null;
      u.carryingAmount = 0;
      u.carryingType = null;
      if (u.state === 'moving') u.state = 'idle';
    }
  }

  getSnapshots(): ConvoySnapshot[] {
    return this.convoys
      .filter((c) => !c.settled)
      .map((c) => ({
        id: c.id,
        factionId: c.factionId,
        sourceId: c.sourceId,
        sourceName: c.sourceName,
        destinationId: c.destinationId,
        destinationName: c.destinationName,
        manifest: {
          food: Math.round(c.manifest.food),
          material: Math.round(c.manifest.material),
          water: Math.round(c.manifest.water),
        },
        totalQuantity: this.manifestTotal(c.manifest),
        carrierCount: c.carrierIds.length,
        escortCount: c.escortIds.length,
        x: c.x,
        y: c.y,
        destX: c.destX,
        destY: c.destY,
        threatLevel: c.threatLevel,
        status: c.status,
        routeStatus: c.routeStatus,
      }));
  }
}
