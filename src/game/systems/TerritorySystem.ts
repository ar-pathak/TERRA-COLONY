import { MAP_HEIGHT, MAP_WIDTH, TERRITORY_CONFIG } from '../../config/constants';
import { FACTIONS } from '../../config/factions';
import { OUTPOST_CATALOG, OUTPOST_MIN_SPACING } from '../../config/outposts';
import type { FactionId, GameEventBus, OutpostType, TerritorySnapshot } from '../../types/game';
import { TerritoryFlag } from '../entities/TerritoryFlag';
import type { Unit } from '../entities/Unit';
import { dist } from '../utils/noise';
import type { FogOfWarSystem } from './FogOfWarSystem';
import type { MapManager } from './MapManager';
import type { ResourceSystem } from './ResourceSystem';
import type { SpatialHash } from './SpatialHash';

/**
 * Free Territory Claiming & Dynamic Outpost System.
 * Replaces all old fixed/pre-placed outposts (`Ancient Log`, `Dew Pond`, `Mossy Hollow`, etc.).
 * Both Player and AI factions establish outposts dynamically using identical rules:
 * valid dry terrain, spacing, cost, friendly presence, and supply connectivity.
 */
export class TerritorySystem {
  flags: TerritoryFlag[] = [];
  private nextId: () => number;
  private events: GameEventBus;
  private resourceSystem: ResourceSystem;
  private queryBuf: Unit[] = [];

  constructor(nextId: () => number, events: GameEventBus, resourceSystem: ResourceSystem) {
    this.nextId = nextId;
    this.events = events;
    this.resourceSystem = resourceSystem;
  }

  reset(): void {
    this.flags = [];
  }

  /**
   * Intentionally spawns ZERO predefined/pre-owned outposts.
   * Outposts are established dynamically by player & AI colonies.
   */
  spawnTerritories(): void {
    this.flags = [];
  }

  canPlaceOutpost(
    factionId: FactionId,
    outpostType: OutpostType,
    x: number,
    y: number,
    mapManager: MapManager,
    ignoreCost = false,
  ): { valid: boolean; reason?: string } {
    const def = OUTPOST_CATALOG[outpostType];
    if (!ignoreCost && !this.resourceSystem.canAfford(factionId, def.cost)) {
      return { valid: false, reason: 'Insufficient resources' };
    }
    if (x < 280 || x > MAP_WIDTH - 280 || y < 280 || y > MAP_HEIGHT - 280) {
      return { valid: false, reason: 'Too close to world border' };
    }
    if (mapManager.isWaterAtWorld(x, y)) {
      return { valid: false, reason: 'Cannot establish outpost on water' };
    }
    for (const f of this.flags) {
      if (dist(x, y, f.x, f.y) < OUTPOST_MIN_SPACING) {
        return { valid: false, reason: 'Too close to another outpost' };
      }
    }
    for (const [fid, fDef] of Object.entries(FACTIONS)) {
      if (fid !== factionId && dist(x, y, fDef.hqSpawn.x, fDef.hqSpawn.y) < 760) {
        return { valid: false, reason: 'Inside enemy HQ influence' };
      }
    }
    return { valid: true };
  }

  placeOutpost(
    factionId: FactionId,
    outpostType: OutpostType,
    x: number,
    y: number,
    mapManager: MapManager,
    isPlayer: boolean,
  ): TerritoryFlag | null {
    const check = this.canPlaceOutpost(factionId, outpostType, x, y, mapManager);
    if (!check.valid) {
      if (isPlayer) {
        this.events.onSound('error');
        this.events.onFloatingText({
          x,
          y: y - 28,
          text: check.reason ?? 'Invalid Outpost Site',
          color: '#f87171',
          size: 13,
          vy: -22,
          duration: 1.0,
        });
      }
      return null;
    }
    const def = OUTPOST_CATALOG[outpostType];
    if (!this.resourceSystem.spend(factionId, def.cost)) return null;

    const index = this.flags.length + 1;
    const label = `${def.shortName} #${index}`;
    const flag = new TerritoryFlag(
      this.nextId(),
      label,
      `+${def.shortName}`,
      x,
      y,
      { ...def.passiveTrickle },
      outpostType,
      factionId,
    );
    flag.state = 'claiming';
    flag.captureProgress = 0.35;
    flag.capturingFactionId = factionId;
    this.flags.push(flag);

    if (isPlayer) {
      this.events.onSound('build_complete');
      this.events.onRaidAlert(`Established ${label} (${def.name})!`);
      this.events.onMinimapPing(x, y, def.color);
    }
    return flag;
  }

  update(dt: number, spatialHash: SpatialHash<Unit>, playerFactionId: FactionId, simTime = 0): void {
    for (const flag of this.flags) {
      // 1. Supply-dependent trickle & stability
      if (flag.ownerId) {
        if (flag.supplyConnected) {
          flag.stability = Math.min(100, flag.stability + dt * 2.2);
        } else {
          // Cut supply line drains stability & local food
          flag.stability = Math.max(0, flag.stability - dt * 1.4);
          flag.localStock.food = Math.max(0, flag.localStock.food - dt * 0.45);
        }

        const effMult = flag.supplyConnected ? 1.0 : Math.max(0.25, flag.stability / 100);
        flag.trickleTimer += dt * effMult;
        if (flag.trickleTimer >= TERRITORY_CONFIG.trickleInterval) {
          flag.trickleTimer = 0;
          const t = flag.passiveTrickle;
          // Deposit strictly into LOCAL outpost storage; physical Convoys move surplus to HQ!
          flag.depositLocal('food', t.food, 'honeydew');
          flag.depositLocal('material', t.material);
          flag.depositLocal('water', t.water);
        }
      }

      // 2. SpatialHash presence & worker/patrol counts
      const near = spatialHash.queryRadius(flag.x, flag.y, flag.captureRadius + 60, this.queryBuf);
      const presentCombat = new Set<FactionId>();
      let ownWorkers = 0;
      let enemyCount = 0;
      let ownCombat = 0;

      for (let i = 0; i < near.length; i++) {
        const u = near[i];
        if (!u.alive) continue;
        const d = dist(u.x, u.y, flag.x, flag.y);
        if (d > flag.captureRadius + 40) continue;
        if (u.factionId === flag.ownerId && u.def.canGather) {
          ownWorkers += 1;
        } else if (u.factionId === flag.ownerId && !u.def.canGather) {
          ownCombat += 1;
        } else if (flag.ownerId && u.factionId !== flag.ownerId && !u.def.canGather) {
          enemyCount += 1;
        }
        if (!u.def.canGather && d <= flag.captureRadius) {
          presentCombat.add(u.factionId);
        }
      }
      flag.workerCount = ownWorkers;
      flag.patrolCount = ownCombat;

      if (presentCombat.size > 1) {
        flag.contested = true;
        flag.lastContestedTime = simTime;
        flag.state = enemyCount >= ownCombat ? 'under_siege' : 'contested';
        continue;
      }

      flag.contested = false;
      if (presentCombat.size === 0) {
        if (flag.ownerId) {
          flag.state = flag.stability <= 5 ? 'abandoned' : flag.captureProgress < 1 ? 'claiming' : 'controlled';
        }
        continue;
      }

      const [faction] = Array.from(presentCombat);
      if (faction === flag.ownerId) {
        if (flag.captureProgress < 1) {
          flag.captureProgress = Math.min(1, flag.captureProgress + dt / 4.5);
          flag.state = flag.captureProgress >= 1 ? 'controlled' : 'claiming';
        } else {
          flag.state = 'controlled';
        }
        flag.capturingFactionId = null;
        continue;
      }

      // Enemy faction taking control of outpost
      const rate = 1 / (TERRITORY_CONFIG.captureTime + 2.5);
      if (flag.capturingFactionId !== faction) {
        flag.capturingFactionId = faction;
        flag.captureProgress = 0;
      }
      flag.state = 'under_siege';
      flag.lastContestedTime = simTime;
      flag.captureProgress = Math.min(1, flag.captureProgress + rate * dt);

      if (flag.captureProgress >= 1) {
        const prevOwner = flag.ownerId;
        flag.ownerId = faction;
        flag.capturingFactionId = null;
        flag.state = 'controlled';
        flag.stability = 70;
        flag.trickleTimer = 0;

        if (faction === playerFactionId) {
          this.events.onSound('levelup');
          this.events.onRaidAlert(`Captured ${flag.name}!`);
          this.events.onMinimapPing(flag.x, flag.y, '#38bdf8');
        } else if (prevOwner === playerFactionId) {
          this.events.onSound('under_attack');
          this.events.onRaidAlert(`Lost ${flag.name} to ${FACTIONS[faction].name}!`);
          this.events.onMinimapPing(flag.x, flag.y, FACTIONS[faction].palette.accent);
        }
      }
    }
  }

  updateOutpostSettings(id: number, stance: 'defensive' | 'aggressive', patrolRadius: number): void {
    const f = this.flags.find((it) => it.id === id);
    if (!f) return;
    f.stance = stance;
    f.patrolRadius = Math.max(120, Math.min(520, patrolRadius));
  }

  findNearestOwnedDropoff(factionId: FactionId, x: number, y: number): TerritoryFlag | null {
    let best: TerritoryFlag | null = null;
    let bestD = Infinity;
    for (const f of this.flags) {
      if (f.ownerId !== factionId) continue;
      const d = dist(x, y, f.x, f.y) - f.radius;
      if (d < bestD) {
        bestD = d;
        best = f;
      }
    }
    return best;
  }

  getOwnedCount(factionId: FactionId): number {
    let count = 0;
    for (const f of this.flags) if (f.ownerId === factionId) count += 1;
    return count;
  }

  getSnapshots(fog: FogOfWarSystem, playerFactionId: FactionId): TerritorySnapshot[] {
    return this.flags.map((f) => ({
      id: f.id,
      name: f.name,
      outpostType: f.outpostType,
      state: f.state,
      bonusLabel: f.bonusLabel,
      x: f.x,
      y: f.y,
      ownerId: f.ownerId,
      capturingFactionId: f.capturingFactionId,
      captureProgress: f.captureProgress,
      stability: Math.round(f.stability),
      supplyConnected: f.supplyConnected,
      stance: f.stance,
      patrolRadius: f.patrolRadius,
      patrolCount: f.patrolCount,
      workerCount: f.workerCount,
      assignedWorkers: f.assignedWorkers,
      availableWorkers: f.availableWorkers,
      activeWorkers: f.activeWorkers,
      injuredWorkers: f.injuredWorkers,
      roleCounts: { ...f.roleCounts },
      operationalState: f.operationalState,
      currentObjective: f.currentObjective,
      localStock: {
        food: Math.round(f.localStock.food),
        material: Math.round(f.localStock.material),
        water: Math.round(f.localStock.water),
      },
      subtypeStock: { ...f.localStock.subtypes },
      reservedStock: {
        food: Math.round(f.reservedStock.food),
        material: Math.round(f.reservedStock.material),
        water: Math.round(f.reservedStock.water),
      },
      incomingStock: {
        food: Math.round(f.incomingStock.food),
        material: Math.round(f.incomingStock.material),
        water: Math.round(f.incomingStock.water),
      },
      outgoingStock: {
        food: Math.round(f.outgoingStock.food),
        material: Math.round(f.outgoingStock.material),
        water: Math.round(f.outgoingStock.water),
      },
      storageCap: { ...f.storageCap },
      productionPerMin: { ...f.productionPerMin },
      consumptionPerMin: { ...f.consumptionPerMin },
      defensiveStrength: f.defensiveStrength,
      threatLevel: f.threatLevel,
      underSiege: f.underSiege,
      contested: f.contested,
      explored: f.ownerId === playerFactionId || fog.isExplored(f.x, f.y),
    }));
  }
}
