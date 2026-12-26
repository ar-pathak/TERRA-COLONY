import { DAMAGE_TYPE_MODIFIERS } from '../../config/combatBalance';
import { isGateBuildingType, isWallBuildingType, WALL_EQUIPMENT_CATALOG } from '../../config/fortifications';
import { TILE_SIZE } from '../../config/constants';
import type { BuildingType, DifficultyId, EntryPointKind, FactionId, WorldPoint } from '../../types/game';
import type { Building } from '../entities/Building';
import type { Trap } from '../entities/Trap';
import type { Unit } from '../entities/Unit';
import type { WebTrap } from '../entities/WebTrap';
import { dist } from '../utils/noise';
import type { PathfindingSystem } from './PathfindingSystem';

export type StrategicTargetCategory = 'storage' | 'production' | 'military' | 'defence' | 'infrastructure' | 'hq';

export interface AnalyzedWall {
  id: number;
  x: number;
  y: number;
  radius: number;
  hp: number;
  maxHp: number;
  armor: number;
  buildingType: BuildingType;
  wallMask: number;
  isGate: boolean;
  isOpenGate: boolean;
  isWeak: boolean;
  equipmentDps: number;
  equipmentRange: number;
}

export interface AnalyzedDefenseStructure {
  id: number;
  x: number;
  y: number;
  radius: number;
  range: number;
  dps: number;
  isGuardPost: boolean;
}

export interface AnalyzedTrap {
  x: number;
  y: number;
  radius: number;
  dangerScore: number;
  armed: boolean;
}

export interface AnalyzedTargetBuilding {
  id: number;
  x: number;
  y: number;
  radius: number;
  hp: number;
  maxHp: number;
  buildingType: BuildingType;
  category: StrategicTargetCategory;
  baseValue: number;
  dangerAtTarget: number;
}

export interface EntryCandidate {
  kind: EntryPointKind;
  x: number;
  y: number;
  widthPx: number;
  wallIds: number[];
  trapRisk: number;
  turretDps: number;
  estimatedCost: number;
  estimatedDestroySeconds: number;
  expectedLosses: number;
}

export interface ColonyDefenseSnapshot {
  targetFactionId: FactionId;
  hqId: number;
  hqX: number;
  hqY: number;
  bounds: { minX: number; minY: number; maxX: number; maxY: number };
  version: number;
  analyzedAt: number;
  wallCount: number;
  solidWallCount: number;
  perimeterRadius: number;
  walls: AnalyzedWall[];
  defensiveStructures: AnalyzedDefenseStructure[];
  traps: AnalyzedTrap[];
  targets: AnalyzedTargetBuilding[];
  destroyedWallSpots: Array<{ x: number; y: number; radius: number; recordedAt: number }>;
  openings: EntryCandidate[];
}

export interface EntryPlanResult {
  entryPoint: WorldPoint;
  kind: EntryPointKind;
  breachWallIds: number[];
  routeWaypoints: WorldPoint[];
  totalCost: number;
  estimatedDestroySeconds: number;
  expectedLosses: number;
  defenseVersion: number;
}

interface PersonalityTargetWeights {
  storage: number;
  production: number;
  military: number;
  defence: number;
  infrastructure: number;
  hq: number;
  dangerPenalty: number;
}

const TARGET_WEIGHTS_BY_FACTION: Record<FactionId, PersonalityTargetWeights> = {
  red_fire_ants: {
    storage: 1.7,
    production: 1.5,
    military: 1.05,
    defence: 0.7,
    infrastructure: 1.15,
    hq: 1.05,
    dangerPenalty: 0.75,
  },
  termites: {
    storage: 1.0,
    production: 1.05,
    military: 1.38,
    defence: 1.45,
    infrastructure: 1.1,
    hq: 1.65,
    dangerPenalty: 0.55,
  },
  spiders: {
    storage: 1.45,
    production: 1.6,
    military: 0.9,
    defence: 0.65,
    infrastructure: 1.3,
    hq: 1.05,
    dangerPenalty: 1.4,
  },
  black_ants: {
    storage: 1.25,
    production: 1.2,
    military: 1.15,
    defence: 1.0,
    infrastructure: 1.1,
    hq: 1.4,
    dangerPenalty: 0.9,
  },
};

const COLONY_SCAN_RADIUS = 920;
const SNAPSHOT_TTL_SECONDS = 8.0;
const MAX_DESTROYED_SPOTS = 16;

function classifyBuilding(b: Building): { category: StrategicTargetCategory; value: number } {
  if (b.def.isHQ) return { category: 'hq', value: 165 };
  switch (b.buildingType) {
    case 'storage':
    case 'food_storage':
    case 'material_storage':
      return { category: 'storage', value: 125 };
    case 'water_collector':
    case 'resource_processor':
    case 'worker_den':
    case 'nursery':
      return { category: 'production', value: 118 };
    case 'barracks':
    case 'archer_nest':
    case 'heavy_den':
    case 'scout_post':
    case 'healing_chamber':
    case 'research_chamber':
    case 'evolution_chamber':
    case 'trap_workshop':
      return { category: 'military', value: 112 };
    case 'spitter_mound':
    case 'defence_tower':
    case 'guard_post':
      return { category: 'defence', value: 105 };
    default:
      return { category: 'infrastructure', value: 92 };
  }
}

/**
 * Event-driven Colony Defense Analyzer & Minimum Wall-Breach Planner.
 * Caches bounded local colony layouts (walls, gates, openings, turrets, traps, targets)
 * and recomputes ONLY when invalidated by structural/trap/gate events or TTL expiration.
 */
export class ColonyDefenseAnalyzer {
  private dirtyVersions = new Map<FactionId, number>();
  private cache = new Map<FactionId, ColonyDefenseSnapshot>();
  private destroyedWallSpots = new Map<FactionId, Array<{ x: number; y: number; radius: number; recordedAt: number }>>();
  private knownTrapPositions = new Map<FactionId, Array<{ x: number; y: number; radius: number; dangerScore: number; seenAt: number }>>();

  reset(): void {
    this.dirtyVersions.clear();
    this.cache.clear();
    this.destroyedWallSpots.clear();
    this.knownTrapPositions.clear();
  }

  getVersion(factionId: FactionId): number {
    return this.dirtyVersions.get(factionId) ?? 1;
  }

  markDirty(factionId: FactionId): void {
    this.dirtyVersions.set(factionId, this.getVersion(factionId) + 1);
  }

  recordWallDestroyed(factionId: FactionId, x: number, y: number, radius: number, simTime: number): void {
    let spots = this.destroyedWallSpots.get(factionId);
    if (!spots) {
      spots = [];
      this.destroyedWallSpots.set(factionId, spots);
    }
    if (!spots.some((s) => dist(s.x, s.y, x, y) < 28)) {
      spots.push({ x, y, radius, recordedAt: simTime });
      if (spots.length > MAX_DESTROYED_SPOTS) spots.shift();
    }
    this.markDirty(factionId);
  }

  markBreachTraversable(factionId: FactionId, x: number, y: number, radius: number, simTime: number): void {
    this.recordWallDestroyed(factionId, x, y, radius, simTime);
  }

  markTrapTriggered(factionId: FactionId, x: number, y: number, radius: number, dangerScore: number, simTime: number): void {
    let list = this.knownTrapPositions.get(factionId);
    if (!list) {
      list = [];
      this.knownTrapPositions.set(factionId, list);
    }
    const existing = list.find((t) => dist(t.x, t.y, x, y) < 26);
    if (existing) {
      existing.seenAt = simTime;
      existing.dangerScore = Math.max(existing.dangerScore, dangerScore);
    } else {
      list.push({ x, y, radius, dangerScore, seenAt: simTime });
      if (list.length > 24) list.shift();
    }
    this.markDirty(factionId);
  }

  getSnapshot(
    targetFactionId: FactionId,
    buildings: Building[],
    units: Unit[],
    traps: Trap[],
    webTraps: WebTrap[],
    simTime: number,
  ): ColonyDefenseSnapshot | null {
    const version = this.getVersion(targetFactionId);
    const cached = this.cache.get(targetFactionId);
    if (cached && cached.version === version && simTime - cached.analyzedAt < SNAPSHOT_TTL_SECONDS) {
      return cached;
    }

    const hq = buildings.find((b) => b.alive && b.factionId === targetFactionId && b.def.isHQ);
    if (!hq) {
      this.cache.delete(targetFactionId);
      return null;
    }

    let minX = hq.x - 220;
    let maxX = hq.x + 220;
    let minY = hq.y - 220;
    let maxY = hq.y + 220;

    const walls: AnalyzedWall[] = [];
    const defensiveStructures: AnalyzedDefenseStructure[] = [];
    const targets: AnalyzedTargetBuilding[] = [];
    let solidWallCount = 0;
    let maxWallRadiusFromHQ = 180;

    const defenderUnits = units.filter((u) => u.alive && u.factionId === targetFactionId);

    for (let i = 0; i < buildings.length; i++) {
      const b = buildings[i];
      if (!b.alive || b.factionId !== targetFactionId) continue;
      const dHQ = dist(b.x, b.y, hq.x, hq.y);
      if (dHQ > COLONY_SCAN_RADIUS) continue;

      if (b.x - 220 < minX) minX = b.x - 220;
      if (b.x + 220 > maxX) maxX = b.x + 220;
      if (b.y - 220 < minY) minY = b.y - 220;
      if (b.y + 220 > maxY) maxY = b.y + 220;

      if (isWallBuildingType(b.buildingType)) {
        const isGate = isGateBuildingType(b.buildingType);
        const isOpenGate =
          isGate &&
          defenderUnits.some((u) => dist(u.x, u.y, b.x, b.y) <= 62);
        const eq = b.mountedEquipment ? WALL_EQUIPMENT_CATALOG[b.mountedEquipment] : null;
        const eqDps = eq && eq.damage > 0 ? eq.damage / Math.max(0.4, eq.cooldown) : 0;
        const isWeak =
          !b.isConstructed ||
          b.hp <= b.maxHp * 0.55 ||
          b.buildingType === 'soil_wall' ||
          b.buildingType === 'wooden_wall';

        walls.push({
          id: b.id,
          x: b.x,
          y: b.y,
          radius: b.radius,
          hp: b.hp,
          maxHp: b.maxHp,
          armor: b.effectiveArmor,
          buildingType: b.buildingType,
          wallMask: b.wallMask,
          isGate,
          isOpenGate,
          isWeak,
          equipmentDps: eqDps,
          equipmentRange: eq?.range ?? 0,
        });
        if (!isGate && b.def.blocksMovement) {
          solidWallCount += 1;
          if (dHQ + b.radius > maxWallRadiusFromHQ) maxWallRadiusFromHQ = dHQ + b.radius;
        }
        if (eqDps > 0 && eq) {
          defensiveStructures.push({
            id: b.id,
            x: b.x,
            y: b.y,
            radius: b.radius,
            range: eq.range,
            dps: eqDps,
            isGuardPost: false,
          });
        }
        continue;
      }

      const { category, value } = classifyBuilding(b);
      if (
        b.def.attackDamage &&
        b.def.attackRange &&
        b.def.attackCooldown &&
        b.isConstructed
      ) {
        defensiveStructures.push({
          id: b.id,
          x: b.x,
          y: b.y,
          radius: b.radius,
          range: b.def.attackRange,
          dps: b.def.attackDamage / Math.max(0.35, b.def.attackCooldown),
          isGuardPost: false,
        });
      } else if (b.buildingType === 'guard_post' && b.isConstructed) {
        defensiveStructures.push({
          id: b.id,
          x: b.x,
          y: b.y,
          radius: b.radius,
          range: 190,
          dps: 4,
          isGuardPost: true,
        });
      }

      targets.push({
        id: b.id,
        x: b.x,
        y: b.y,
        radius: b.radius,
        hp: b.hp,
        maxHp: b.maxHp,
        buildingType: b.buildingType,
        category,
        baseValue: value,
        dangerAtTarget: 0,
      });
    }

    // Collect traps + remembered triggered traps + enemy Web Traps inside bounds
    const analyzedTraps: AnalyzedTrap[] = [];
    for (const t of traps) {
      if (!t.alive || t.factionId !== targetFactionId) continue;
      if (t.x < minX || t.x > maxX || t.y < minY || t.y > maxY) continue;
      analyzedTraps.push({
        x: t.x,
        y: t.y,
        radius: t.radius + 10,
        dangerScore: t.damage + (t.slowDuration > 0 ? 18 : 0) + t.burnDps * t.burnDuration,
        armed: t.isArmed,
      });
    }
    const rememberedTraps = this.knownTrapPositions.get(targetFactionId);
    if (rememberedTraps) {
      const aliveRemembered = rememberedTraps.filter((rt) => simTime - rt.seenAt < 90);
      this.knownTrapPositions.set(targetFactionId, aliveRemembered);
      for (const rt of aliveRemembered) {
        if (!analyzedTraps.some((at) => dist(at.x, at.y, rt.x, rt.y) < 28)) {
          analyzedTraps.push({ x: rt.x, y: rt.y, radius: rt.radius, dangerScore: rt.dangerScore, armed: true });
        }
      }
    }
    for (const wt of webTraps) {
      if (!wt.alive || wt.factionId !== targetFactionId) continue;
      if (wt.x < minX || wt.x > maxX || wt.y < minY || wt.y > maxY) continue;
      analyzedTraps.push({ x: wt.x, y: wt.y, radius: wt.radius, dangerScore: 22, armed: true });
    }

    // Precompute defensive danger at each strategic target
    for (const tgt of targets) {
      tgt.dangerAtTarget = this.estimateDefenseDpsAt(tgt.x, tgt.y, defensiveStructures) * 1.4 + this.estimateTrapRiskAt(tgt.x, tgt.y, analyzedTraps) * 0.6;
    }

    // Filter out destroyed-wall spots that were rebuilt over by a solid wall
    const rawDestroyed = this.destroyedWallSpots.get(targetFactionId) ?? [];
    const activeDestroyed = rawDestroyed.filter(
      (sp) =>
        simTime - sp.recordedAt < 180 &&
        !walls.some((w) => !w.isGate && dist(w.x, w.y, sp.x, sp.y) < w.radius + 14),
    );
    this.destroyedWallSpots.set(targetFactionId, activeDestroyed);

    const snapshot: ColonyDefenseSnapshot = {
      targetFactionId,
      hqId: hq.id,
      hqX: hq.x,
      hqY: hq.y,
      bounds: { minX, minY, maxX, maxY },
      version,
      analyzedAt: simTime,
      wallCount: walls.length,
      solidWallCount,
      perimeterRadius: maxWallRadiusFromHQ,
      walls,
      defensiveStructures,
      traps: analyzedTraps,
      targets,
      destroyedWallSpots: activeDestroyed,
      openings: [],
    };

    snapshot.openings = this.detectPerimeterOpenings(snapshot);
    this.cache.set(targetFactionId, snapshot);
    return snapshot;
  }

  private estimateDefenseDpsAt(x: number, y: number, structures: AnalyzedDefenseStructure[]): number {
    let sum = 0;
    for (let i = 0; i < structures.length; i++) {
      const s = structures[i];
      if (dist(x, y, s.x, s.y) <= s.range + 18) {
        sum += s.dps;
      }
    }
    return sum;
  }

  private estimateTrapRiskAt(x: number, y: number, traps: AnalyzedTrap[]): number {
    let risk = 0;
    for (let i = 0; i < traps.length; i++) {
      const t = traps[i];
      const d = dist(x, y, t.x, t.y);
      if (d <= t.radius + 24) {
        risk += t.armed ? t.dangerScore : t.dangerScore * 0.35;
      }
    }
    return risk;
  }

  /**
   * Estimates the clear lateral passage width around a candidate opening point
   * by checking nearest blocking solid walls to the left/right of the radial axis.
   */
  private measurePassageWidth(x: number, y: number, hqX: number, hqY: number, walls: AnalyzedWall[]): number {
    const dx = hqX - x;
    const dy = hqY - y;
    const len = Math.hypot(dx, dy) || 1;
    const tx = -dy / len;
    const ty = dx / len;
    let leftClear = 120;
    let rightClear = 120;

    for (const w of walls) {
      if (w.isGate) continue;
      const wx = w.x - x;
      const wy = w.y - y;
      const forward = (wx * dx + wy * dy) / len;
      if (Math.abs(forward) > 54) continue;
      const lateral = wx * tx + wy * ty;
      const gap = Math.abs(lateral) - w.radius;
      if (lateral < 0 && gap < leftClear) leftClear = gap;
      if (lateral >= 0 && gap < rightClear) rightClear = gap;
    }
    return Math.max(0, leftClear) + Math.max(0, rightClear);
  }

  private detectPerimeterOpenings(snapshot: ColonyDefenseSnapshot): EntryCandidate[] {
    const entries: EntryCandidate[] = [];
    const { hqX, hqY, walls, defensiveStructures, traps, destroyedWallSpots, perimeterRadius } = snapshot;

    // 1. Open gates (highest structured entry point)
    for (const w of walls) {
      if (!w.isGate) continue;
      const widthPx = Math.max(30, w.radius * 2 + 6);
      const trapRisk = this.estimateTrapRiskAt(w.x, w.y, traps);
      const turretDps = this.estimateDefenseDpsAt(w.x, w.y, defensiveStructures);
      entries.push({
        kind: 'open_gate',
        x: w.x,
        y: w.y,
        widthPx: w.isOpenGate ? widthPx + 14 : widthPx,
        wallIds: w.isOpenGate ? [] : [w.id],
        trapRisk,
        turretDps,
        estimatedCost: (w.isOpenGate ? 1.5 : 8.5) + trapRisk * 0.4 + turretDps * 0.5,
        estimatedDestroySeconds: 0,
        expectedLosses: 0,
      });
    }

    // 2. Remembered destroyed wall breaches
    for (const sp of destroyedWallSpots) {
      const widthPx = this.measurePassageWidth(sp.x, sp.y, hqX, hqY, walls);
      if (widthPx < 22) continue;
      const trapRisk = this.estimateTrapRiskAt(sp.x, sp.y, traps);
      const turretDps = this.estimateDefenseDpsAt(sp.x, sp.y, defensiveStructures);
      entries.push({
        kind: 'destroyed_wall',
        x: sp.x,
        y: sp.y,
        widthPx,
        wallIds: [],
        trapRisk,
        turretDps,
        estimatedCost: 4.5 + trapRisk * 0.5 + turretDps * 0.6,
        estimatedDestroySeconds: 0,
        expectedLosses: 0,
      });
    }

    // 3. Natural radial openings in the wall perimeter (24 corridors)
    if (snapshot.solidWallCount > 0) {
      const solidWalls = walls.filter((w) => !w.isGate);
      const sampleCount = 24;
      const ringR = Math.max(120, perimeterRadius + 24);
      for (let i = 0; i < sampleCount; i++) {
        const angle = (i / sampleCount) * Math.PI * 2;
        const ax = hqX + Math.cos(angle) * ringR;
        const ay = hqY + Math.sin(angle) * ringR;
        const bx = hqX + Math.cos(angle) * 68;
        const by = hqY + Math.sin(angle) * 68;

        // Check if corridor from perimeter outside toward HQ hits any solid wall
        let blocked = false;
        let hitDist = 0;
        const steps = 8;
        for (let s = 0; s <= steps; s++) {
          const t = s / steps;
          const sx = ax + (bx - ax) * t;
          const sy = ay + (by - ay) * t;
          for (const w of solidWalls) {
            if (dist(sx, sy, w.x, w.y) <= w.radius + 14) {
              blocked = true;
              hitDist = dist(hqX, hqY, sx, sy);
              break;
            }
          }
          if (blocked) break;
        }
        if (blocked && hitDist > 0) continue;

        const mx = hqX + Math.cos(angle) * (perimeterRadius * 0.92);
        const my = hqY + Math.sin(angle) * (perimeterRadius * 0.92);
        const widthPx = this.measurePassageWidth(mx, my, hqX, hqY, walls);
        if (widthPx < 24) continue;
        const trapRisk = this.estimateTrapRiskAt(mx, my, traps);
        const turretDps = this.estimateDefenseDpsAt(mx, my, defensiveStructures);
        entries.push({
          kind: 'opening',
          x: mx,
          y: my,
          widthPx,
          wallIds: [],
          trapRisk,
          turretDps,
          estimatedCost: 1.0 + trapRisk * 0.45 + turretDps * 0.45,
          estimatedDestroySeconds: 0,
          expectedLosses: 0,
        });
      }
    }

    entries.sort((a, b) => a.estimatedCost - b.estimatedCost);
    return entries;
  }

  /**
   * Computes squad combat stats against walls using existing unit definitions and damage modifiers.
   */
  private summarizeSquadVsWalls(squad: Unit[]): {
    dpsVsWall: number;
    maxRadius: number;
    requiredWidth: number;
    avgHp: number;
    count: number;
  } {
    let dpsVsWall = 0;
    let maxRadius = 11;
    let hpSum = 0;
    for (const u of squad) {
      if (!u.alive) continue;
      if (u.radius > maxRadius) maxRadius = u.radius;
      hpSum += Math.max(1, u.hp);
      if (u.unitType === 'medic') continue;
      if (u.def.isBomber) {
        dpsVsWall += 38; // One-shot burst amortized across breach evaluation
        continue;
      }
      const mod = DAMAGE_TYPE_MODIFIERS[u.def.damageType ?? 'melee'];
      const rawPerHit = u.effectiveAttack * mod.vsWall;
      dpsVsWall += Math.max(2, rawPerHit) / Math.max(0.4, u.effectiveAttackCooldown);
    }
    const count = Math.max(1, squad.length);
    return {
      dpsVsWall: Math.max(6, dpsVsWall),
      maxRadius,
      requiredWidth: Math.max(28, maxRadius * 2.45),
      avgHp: hpSum / count,
      count,
    };
  }

  /**
   * Selects the optimal entry plan using strict priority:
   * 1) Accessible openings wide enough for the attacking units
   * 2) Open gates
   * 3) Previously destroyed wall breaches
   * 4) Minimum wall breach route (weighted tactical A* + turret/trap/destruction cost)
   */
  selectEntryPlan(
    snapshot: ColonyDefenseSnapshot,
    squad: Unit[],
    pathfinding: PathfindingSystem | null,
    _difficulty: DifficultyId = 'normal',
  ): EntryPlanResult {
    const startX = squad.reduce((s, u) => s + u.x, 0) / Math.max(1, squad.length);
    const startY = squad.reduce((s, u) => s + u.y, 0) / Math.max(1, squad.length);
    const squadStats = this.summarizeSquadVsWalls(squad);

    // No walls at all -> direct tactical approach to HQ!
    if (snapshot.solidWallCount === 0) {
      return {
        entryPoint: { x: snapshot.hqX, y: snapshot.hqY },
        kind: 'opening',
        breachWallIds: [],
        routeWaypoints: pathfinding
          ? pathfinding.findPath(startX, startY, snapshot.hqX, snapshot.hqY, 900)
          : [{ x: snapshot.hqX, y: snapshot.hqY }],
        totalCost: dist(startX, startY, snapshot.hqX, snapshot.hqY) / TILE_SIZE,
        estimatedDestroySeconds: 0,
        expectedLosses: 0,
        defenseVersion: snapshot.version,
      };
    }

    // Clamp approach origin to bounded local analysis window when attacking from afar
    const bMinX = Math.min(snapshot.bounds.minX, startX - 96);
    const bMaxX = Math.max(snapshot.bounds.maxX, startX + 96);
    const bMinY = Math.min(snapshot.bounds.minY, startY - 96);
    const bMaxY = Math.max(snapshot.bounds.maxY, startY + 96);
    const localDist = dist(startX, startY, snapshot.hqX, snapshot.hqY);
    const approachX = localDist > 850 ? snapshot.hqX + ((startX - snapshot.hqX) / localDist) * 700 : startX;
    const approachY = localDist > 850 ? snapshot.hqY + ((startY - snapshot.hqY) / localDist) * 700 : startY;

    // 1–3. Score existing traversable openings, open gates, and destroyed wall breaches
    let bestFreeEntry: EntryPlanResult | null = null;
    const priorityOrder: Record<EntryPointKind, number> = {
      opening: 0,
      open_gate: 1.5,
      destroyed_wall: 2.5,
      breach: 12,
    };

    for (const c of snapshot.openings) {
      if (c.widthPx < squadStats.requiredWidth) continue; // Reject slits too narrow for unit formation
      const walkTiles = dist(approachX, approachY, c.x, c.y) / TILE_SIZE + dist(c.x, c.y, snapshot.hqX, snapshot.hqY) / TILE_SIZE;
      const riskPenalty = c.trapRisk * 0.65 + c.turretDps * 0.9;
      const closedGatePenalty = c.wallIds.length > 0 ? 10 : 0;
      const score = walkTiles + priorityOrder[c.kind] + closedGatePenalty + riskPenalty;

      if (!bestFreeEntry || score < bestFreeEntry.totalCost) {
        bestFreeEntry = {
          entryPoint: { x: c.x, y: c.y },
          kind: c.kind,
          breachWallIds: c.wallIds,
          routeWaypoints: [{ x: c.x, y: c.y }, { x: snapshot.hqX, y: snapshot.hqY }],
          totalCost: score,
          estimatedDestroySeconds: 0,
          expectedLosses: (c.trapRisk * 0.6 + c.turretDps * 3) / Math.max(20, squadStats.avgHp),
          defenseVersion: snapshot.version,
        };
      }
    }

    // 4. Evaluate weighted Tactical A* route through bounded colony window (supports breaching minimum walls!)
    const solidWalls = snapshot.walls.filter((w) => !w.isGate);
    const tileToWall = new Map<string, { wall: AnalyzedWall; distSq: number }>();
    for (const w of solidWalls) {
      const r = w.radius + 6;
      const minTx = Math.floor((w.x - r) / TILE_SIZE);
      const maxTx = Math.floor((w.x + r) / TILE_SIZE);
      const minTy = Math.floor((w.y - r) / TILE_SIZE);
      const maxTy = Math.floor((w.y + r) / TILE_SIZE);
      for (let ty = minTy; ty <= maxTy; ty++) {
        const wy = (ty + 0.5) * TILE_SIZE;
        for (let tx = minTx; tx <= maxTx; tx++) {
          const wx = (tx + 0.5) * TILE_SIZE;
          const dSq = (wx - w.x) ** 2 + (wy - w.y) ** 2;
          const key = `${tx},${ty}`;
          const prev = tileToWall.get(key);
          if (!prev || dSq < prev.distSq - 16 || (Math.abs(dSq - prev.distSq) <= 16 && w.hp < prev.wall.hp)) {
            tileToWall.set(key, { wall: w, distSq: dSq });
          }
        }
      }
    }

    let bestBreach: EntryPlanResult | null = null;
    if (pathfinding && solidWalls.length > 0) {
      const tac = pathfinding.findTacticalPath(approachX, approachY, snapshot.hqX, snapshot.hqY, {
        maxIterations: 4200,
        bounds: {
          minTx: Math.floor(Math.min(bMinX, approachX - 128) / TILE_SIZE),
          minTy: Math.floor(Math.min(bMinY, approachY - 128) / TILE_SIZE),
          maxTx: Math.floor(Math.max(bMaxX, approachX + 128) / TILE_SIZE),
          maxTy: Math.floor(Math.max(bMaxY, approachY + 128) / TILE_SIZE),
        },
        destructibleCostAt: (tx, ty) => {
          const entry = tileToWall.get(`${tx},${ty}`);
          if (!entry) return Infinity; // Non-wall obstacle (e.g. solid HQ/building) stays impassable
          const w = entry.wall;
          const effectiveHp = w.hp * (1 + w.armor * 0.06);
          const destroySec = effectiveHp / squadStats.dpsVsWall;
          const turretDps = this.estimateDefenseDpsAt(w.x, w.y, snapshot.defensiveStructures);
          const trapRisk = this.estimateTrapRiskAt(w.x, w.y, snapshot.traps);
          return 12 + destroySec * 4.5 + turretDps * 1.1 + trapRisk * 0.6;
        },
        penaltyAt: (tx, ty) => {
          const wx = (tx + 0.5) * TILE_SIZE;
          const wy = (ty + 0.5) * TILE_SIZE;
          return (
            this.estimateTrapRiskAt(wx, wy, snapshot.traps) * 0.25 +
            this.estimateDefenseDpsAt(wx, wy, snapshot.defensiveStructures) * 0.16
          );
        },
      });

      const breachIds: number[] = [];
      for (const ct of tac.crossedWallTiles) {
        const entry = tileToWall.get(`${ct.tx},${ct.ty}`);
        const w = entry?.wall;
        if (w && !breachIds.includes(w.id)) breachIds.push(w.id);
      }

      if (breachIds.length === 0 && tac.reachedGoal) {
        // Weighted A* found a completely open path around walls!
        const entryPt = tac.path[Math.floor(tac.path.length * 0.6)] ?? { x: snapshot.hqX, y: snapshot.hqY };
        return {
          entryPoint: entryPt,
          kind: 'opening',
          breachWallIds: [],
          routeWaypoints: tac.path,
          totalCost: tac.totalCost,
          estimatedDestroySeconds: 0,
          expectedLosses: 0,
          defenseVersion: snapshot.version,
        };
      }

      if (breachIds.length > 0) {
        const primaryWall = solidWalls.find((w) => w.id === breachIds[0])!;
        // Include at most 1 weakest adjacent wall ONLY if unit formation width strictly exceeds single-wall gap
        const selectedWallIds = [primaryWall.id];
        if (squadStats.requiredWidth > primaryWall.radius * 2 + 16 && breachIds.length === 1) {
          const adj = solidWalls
            .filter((w) => w.id !== primaryWall.id && dist(w.x, w.y, primaryWall.x, primaryWall.y) <= primaryWall.radius + w.radius + 32)
            .sort((a, b) => a.hp * (1 + a.armor * 0.05) - b.hp * (1 + b.armor * 0.05))[0];
          if (adj) selectedWallIds.push(adj.id);
        } else if (breachIds.length > 1) {
          selectedWallIds.push(breachIds[1]);
        }

        const totalHp = selectedWallIds.reduce((sum, id) => {
          const w = solidWalls.find((it) => it.id === id);
          return sum + (w ? w.hp * (1 + w.armor * 0.06) : 0);
        }, 0);
        const destroySec = totalHp / squadStats.dpsVsWall;
        const turretDps = this.estimateDefenseDpsAt(primaryWall.x, primaryWall.y, snapshot.defensiveStructures);
        const trapRisk = this.estimateTrapRiskAt(primaryWall.x, primaryWall.y, snapshot.traps);
        const expectedLosses = (turretDps * destroySec + trapRisk * 0.8) / Math.max(20, squadStats.avgHp);

        bestBreach = {
          entryPoint: { x: primaryWall.x, y: primaryWall.y },
          kind: 'breach',
          breachWallIds: selectedWallIds,
          routeWaypoints: tac.path,
          totalCost: tac.totalCost + expectedLosses * 6,
          estimatedDestroySeconds: destroySec,
          expectedLosses,
          defenseVersion: snapshot.version,
        };
      }
    }

    // Direct fallback breach scan (if pathfinding wasn't passed, e.g. lightweight unit tests)
    if (!bestBreach && solidWalls.length > 0) {
      for (const w of solidWalls) {
        const destroySec = (w.hp * (1 + w.armor * 0.06)) / squadStats.dpsVsWall;
        const turretDps = this.estimateDefenseDpsAt(w.x, w.y, snapshot.defensiveStructures);
        const trapRisk = this.estimateTrapRiskAt(w.x, w.y, snapshot.traps);
        const walkTiles = dist(approachX, approachY, w.x, w.y) / TILE_SIZE;
        const expectedLosses = (turretDps * destroySec + trapRisk * 0.8) / Math.max(20, squadStats.avgHp);
        const cost = walkTiles + destroySec * 4.0 + trapRisk * 0.65 + expectedLosses * 10;

        if (!bestBreach || cost < bestBreach.totalCost) {
          const selectedIds = [w.id];
          if (squadStats.requiredWidth > w.radius * 2 + 16) {
            const adj = solidWalls
              .filter((o) => o.id !== w.id && dist(o.x, o.y, w.x, w.y) <= w.radius + o.radius + 32)
              .sort((a, b) => a.hp - b.hp)[0];
            if (adj) selectedIds.push(adj.id);
          }
          bestBreach = {
            entryPoint: { x: w.x, y: w.y },
            kind: 'breach',
            breachWallIds: selectedIds,
            routeWaypoints: [{ x: w.x, y: w.y }, { x: snapshot.hqX, y: snapshot.hqY }],
            totalCost: cost,
            estimatedDestroySeconds: destroySec,
            expectedLosses,
            defenseVersion: snapshot.version,
          };
        }
      }
    }

    // Strictly prefer accessible openings over wall destruction unless opening is dramatically worse (> 28 cost penalty)
    if (bestFreeEntry && (!bestBreach || bestFreeEntry.totalCost <= bestBreach.totalCost + 28)) {
      return bestFreeEntry;
    }
    if (bestBreach) return bestBreach;
    return {
      entryPoint: { x: snapshot.hqX, y: snapshot.hqY },
      kind: 'opening',
      breachWallIds: [],
      routeWaypoints: [{ x: snapshot.hqX, y: snapshot.hqY }],
      totalCost: 0,
      estimatedDestroySeconds: 0,
      expectedLosses: 0,
      defenseVersion: snapshot.version,
    };
  }

  /**
   * Selects the highest-value strategic target inside the colony after entry,
   * tailored by faction personality, difficulty, remaining squad strength, and defensive danger.
   */
  selectStrategicTarget(
    snapshot: ColonyDefenseSnapshot,
    fromX: number,
    fromY: number,
    attackerFaction: FactionId,
    difficulty: DifficultyId,
    squadStrengthRatio: number,
  ): AnalyzedTargetBuilding | null {
    if (snapshot.targets.length === 0) return null;
    const weights = TARGET_WEIGHTS_BY_FACTION[attackerFaction];
    const diffMult = difficulty === 'hard' ? 1.15 : difficulty === 'easy' ? 0.85 : 1.0;

    let best: AnalyzedTargetBuilding | null = null;
    let bestScore = -Infinity;
    for (const t of snapshot.targets) {
      const d = dist(fromX, fromY, t.x, t.y);
      const catW = weights[t.category] * diffMult;
      const dangerScale = squadStrengthRatio < 0.6 ? weights.dangerPenalty * 1.45 : weights.dangerPenalty;
      const score = t.baseValue * catW - d * 0.085 - t.dangerAtTarget * dangerScale;
      if (score > bestScore) {
        bestScore = score;
        best = t;
      }
    }
    return best;
  }
}
