import { isWallBuildingType } from '../../config/fortifications';
import type { Building } from '../entities/Building';
import type { Trap } from '../entities/Trap';
import type { Unit } from '../entities/Unit';
import type { WorldPoint } from '../../types/game';
import { clamp, dist } from '../utils/noise';
import type { PathfindingSystem } from './PathfindingSystem';
import type { SpatialHash } from './SpatialHash';

export interface SurroundingsReport {
  corridorWidthTiles: number;
  inNarrowPassage: boolean;
  frontBlocked: boolean;
  leftBlocked: boolean;
  rightBlocked: boolean;
  nearbyAllies: number;
  nearbyEnemies: number;
  nearbyTraps: number;
}

export interface NavigationConfig {
  wallFollowTimeoutSec: number;
  wallFollowMaxCells: number;
  stuckCheckIntervalSec: number;
  stuckMinDisplacementPx: number;
  flowFieldMinGroupSize: number;
  accelRate: number;
  decelRate: number;
  turnRateRadPerSec: number;
  separationWeight: number;
  alignmentWeight: number;
  cohesionWeight: number;
  obstacleAvoidWeight: number;
}

export const DEFAULT_NAV_CONFIG: NavigationConfig = {
  wallFollowTimeoutSec: 6.5,
  wallFollowMaxCells: 32,
  stuckCheckIntervalSec: 0.45,
  stuckMinDisplacementPx: 6,
  flowFieldMinGroupSize: 6,
  accelRate: 11.5,
  decelRate: 14.0,
  turnRateRadPerSec: 11.0,
  separationWeight: 1.55,
  alignmentWeight: 0.22,
  cohesionWeight: 0.14,
  obstacleAvoidWeight: 1.4,
};

function wrapAngleDiff(target: number, current: number): number {
  let diff = target - current;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

/**
 * Intelligent Unit Navigation & Ant-Like Movement System.
 * Extends the existing PathfindingSystem & SpatialHash (zero duplicate pathfinder!):
 * - Cached local Flow-Field navigation for groups >= 6 sharing a destination
 * - Ant-like left/right/alternating wall-boundary following with visited-cell loop guard
 * - Safe 'blocked_waiting' state when enclosed; event-driven wake-up on gridVersion changes
 * - Boids separation/alignment/cohesion + obstacle-avoidance feelers + smooth accel/turn
 * - Narrow gate/corridor sequential passage queuing
 * - Exact AABB push-out for square walls (matching PathfindingSystem footprints)
 * - Stuck detection & recovery without oscillation
 */
export class UnitNavigationSystem {
  readonly config: NavigationConfig;
  private goalCounts = new Map<string, number>();
  private passageCounts = new Map<number, Unit[]>();
  private queryBuf: Unit[] = [];

  constructor(config: Partial<NavigationConfig> = {}) {
    this.config = { ...DEFAULT_NAV_CONFIG, ...config };
  }

  /**
   * Rebuilds lightweight per-tick destination group counts (for Flow-Field opt-in)
   * and narrow-passage occupancy buckets (for gate sequential queuing).
   */
  beginTick(units: Unit[], pathfinding: PathfindingSystem): void {
    this.goalCounts.clear();
    this.passageCounts.clear();
    const ts = pathfinding.tileSize;
    for (let i = 0; i < units.length; i++) {
      const u = units[i];
      if (!u.alive) continue;
      if (u.moveTarget && u.state === 'moving') {
        const key = `${Math.floor(u.moveTarget.x / ts)},${Math.floor(u.moveTarget.y / ts)}`;
        this.goalCounts.set(key, (this.goalCounts.get(key) ?? 0) + 1);
      }
      const tx = Math.floor(u.x / ts);
      const ty = Math.floor(u.y / ts);
      if (pathfinding.measureCorridorWidth(tx, ty, Math.cos(u.angle), Math.sin(u.angle)) <= 3) {
        const cellIdx = ty * pathfinding.cols + tx;
        let bucket = this.passageCounts.get(cellIdx);
        if (!bucket) {
          bucket = [];
          this.passageCounts.set(cellIdx, bucket);
        }
        bucket.push(u);
      }
    }
  }

  sampleSurroundings(
    u: Unit,
    pathfinding: PathfindingSystem,
    traps: Trap[],
    spatialHash: SpatialHash<Unit>,
  ): SurroundingsReport {
    const ts = pathfinding.tileSize;
    const fwdX = Math.cos(u.angle);
    const fwdY = Math.sin(u.angle);
    const leftX = -fwdY;
    const leftY = fwdX;
    const probeD = u.radius + 18;
    const tx = Math.floor(u.x / ts);
    const ty = Math.floor(u.y / ts);
    const corridorWidthTiles = pathfinding.measureCorridorWidth(tx, ty, fwdX, fwdY);

    const neighbors = spatialHash.queryRadius(u.x, u.y, 92, this.queryBuf);
    let nearbyAllies = 0;
    let nearbyEnemies = 0;
    for (let i = 0; i < neighbors.length; i++) {
      const n = neighbors[i];
      if (!n.alive || n.id === u.id) continue;
      if (n.factionId === u.factionId) nearbyAllies += 1;
      else nearbyEnemies += 1;
    }

    let nearbyTraps = 0;
    for (let i = 0; i < traps.length; i++) {
      const t = traps[i];
      if (t.alive && t.factionId !== u.factionId && dist(u.x, u.y, t.x, t.y) <= t.radius + 54) {
        nearbyTraps += 1;
      }
    }

    return {
      corridorWidthTiles,
      inNarrowPassage: corridorWidthTiles <= 3,
      frontBlocked: pathfinding.isTileBlocked(Math.floor((u.x + fwdX * probeD) / ts), Math.floor((u.y + fwdY * probeD) / ts)),
      leftBlocked: pathfinding.isTileBlocked(Math.floor((u.x + leftX * probeD) / ts), Math.floor((u.y + leftY * probeD) / ts)),
      rightBlocked: pathfinding.isTileBlocked(Math.floor((u.x - leftX * probeD) / ts), Math.floor((u.y - leftY * probeD) / ts)),
      nearbyAllies,
      nearbyEnemies,
      nearbyTraps,
    };
  }

  /**
   * Computes desired movement direction `(dx, dy)` using Flow-Field (large groups),
   * A* pathfinding, ant-like wall-boundary exploration, stuck recovery, or safe waiting.
   */
  computeDesiredDirection(
    u: Unit,
    goalX: number,
    goalY: number,
    dt: number,
    pathfinding: PathfindingSystem,
  ): { dirX: number; dirY: number; blocked: boolean } {
    const goalMoved = dist(goalX, goalY, u.pathGoalX, u.pathGoalY) > 42;
    const gridChanged = u.pathGridVersion !== pathfinding.gridVersion;

    // Wake up cleanly from safe waiting ONLY when environment changed or goal changed
    if (u.navStatus === 'blocked_waiting') {
      if (u.blockedGridVersion === pathfinding.gridVersion && !goalMoved) {
        u.stopVelocity();
        return { dirX: 0, dirY: 0, blocked: true };
      }
      u.navStatus = 'ok';
      u.wallFollowFlips = 0;
      u.wallFollowTime = 0;
      u.visitedWallCells.length = 0;
      u.stuckStrikes = 0;
      u.pathGridVersion = -1;
    }

    // Active ant-like wall-following exploration mode
    if (u.navStatus === 'wall_following') {
      if (goalMoved) {
        u.navStatus = 'ok';
        u.wallFollowFlips = 0;
        u.wallFollowTime = 0;
        u.visitedWallCells.length = 0;
      } else {
        // Periodically re-check if an opening/gate became reachable
        if (u.pathRecalcCooldown <= 0 || gridChanged) {
          const recheck = pathfinding.findPathDetailed(u.x, u.y, goalX, goalY, 1100);
          u.pathRecalcCooldown = 0.55;
          u.pathGridVersion = pathfinding.gridVersion;
          if (recheck.reachedGoal && recheck.path.length > 0) {
            u.path = recheck.path;
            u.pathIndex = 0;
            u.pathGoalX = goalX;
            u.pathGoalY = goalY;
            u.navStatus = 'ok';
            u.wallFollowTime = 0;
            u.wallFollowFlips = 0;
            u.visitedWallCells.length = 0;
          } else {
            return this.stepWallFollow(u, goalX, goalY, dt, pathfinding);
          }
        } else {
          return this.stepWallFollow(u, goalX, goalY, dt, pathfinding);
        }
      }
    }

    // Flow-Field optimization for large groups sharing the same destination tile
    const ts = pathfinding.tileSize;
    const goalKey = `${Math.floor(goalX / ts)},${Math.floor(goalY / ts)}`;
    const groupSize = this.goalCounts.get(goalKey) ?? 1;
    if (groupSize >= this.config.flowFieldMinGroupSize && !pathfinding.isLineClear(u.x, u.y, goalX, goalY)) {
      const flow = pathfinding.getFlowDirection(u.x, u.y, goalX, goalY, 22);
      if (flow) {
        u.pathGoalX = goalX;
        u.pathGoalY = goalY;
        u.pathGridVersion = pathfinding.gridVersion;
        return this.checkStuckOrReturn(u, flow.x, flow.y, goalX, goalY, dt, pathfinding);
      }
    }

    // Standard cached A* pathfinding with enclosure awareness
    const needNewPath =
      u.path.length === 0 ||
      u.pathIndex >= u.path.length ||
      ((goalMoved || gridChanged) && u.pathRecalcCooldown <= 0);

    if (needNewPath) {
      const res = pathfinding.findPathDetailed(u.x, u.y, goalX, goalY);
      u.pathGoalX = goalX;
      u.pathGoalY = goalY;
      u.pathGridVersion = pathfinding.gridVersion;
      u.pathRecalcCooldown = 0.45;

      if (!res.reachedGoal) {
        // Complete wall enclosure detected -> switch to ant-like wall-boundary exploration!
        u.path = [];
        u.pathIndex = 0;
        u.navStatus = 'wall_following';
        u.wallFollowGoalX = goalX;
        u.wallFollowGoalY = goalY;
        u.wallFollowTime = 0;
        u.wallFollowFlips = 0;
        u.wallFollowSide = u.id % 2 === 0 ? 1 : -1;
        u.visitedWallCells.length = 0;
        return this.stepWallFollow(u, goalX, goalY, dt, pathfinding);
      }

      u.path = res.path;
      u.pathIndex = 0;
    }

    if (u.path.length === 0) {
      u.stopVelocity();
      return { dirX: 0, dirY: 0, blocked: true };
    }

    const wp = u.path[u.pathIndex];
    const dWp = dist(u.x, u.y, wp.x, wp.y);
    if (dWp <= 14 && u.pathIndex < u.path.length - 1) {
      u.pathIndex += 1;
    }
    const activeWp = u.path[u.pathIndex];
    const dx = activeWp.x - u.x;
    const dy = activeWp.y - u.y;
    const len = Math.hypot(dx, dy) || 1;
    return this.checkStuckOrReturn(u, dx / len, dy / len, goalX, goalY, dt, pathfinding);
  }

  /**
   * Ant-like wall-boundary exploration following the tangent of the blocking wall.
   * Tracks visited tile cells to detect loops/dead-ends, flips left<->right once,
   * then settles into safe 'blocked_waiting' instead of pushing or wandering forever.
   */
  private stepWallFollow(
    u: Unit,
    goalX: number,
    goalY: number,
    dt: number,
    pathfinding: PathfindingSystem,
  ): { dirX: number; dirY: number; blocked: boolean } {
    u.wallFollowTime += dt;
    const ts = pathfinding.tileSize;
    const cellIdx = Math.floor(u.y / ts) * pathfinding.cols + Math.floor(u.x / ts);

    // Count recent revisits to detect circling around a closed enclosure
    let revisits = 0;
    for (let i = 0; i < u.visitedWallCells.length; i++) {
      if (u.visitedWallCells[i] === cellIdx) revisits += 1;
    }
    if (u.visitedWallCells[u.visitedWallCells.length - 1] !== cellIdx) {
      u.visitedWallCells.push(cellIdx);
      if (u.visitedWallCells.length > this.config.wallFollowMaxCells) {
        u.visitedWallCells.shift();
      }
    }

    if (u.wallFollowTime >= this.config.wallFollowTimeoutSec || revisits >= 3) {
      if (u.wallFollowFlips < 1) {
        u.wallFollowFlips += 1;
        u.wallFollowSide = (u.wallFollowSide * -1) as -1 | 1;
        u.wallFollowTime = 0;
        u.visitedWallCells.length = 0;
      } else {
        u.navStatus = 'blocked_waiting';
        u.blockedGridVersion = pathfinding.gridVersion;
        u.stopVelocity();
        return { dirX: 0, dirY: 0, blocked: true };
      }
    }

    // Determine obstacle normal by sampling 8 compass directions toward the goal/nearest wall
    const toGoalAngle = Math.atan2(goalY - u.y, goalX - u.x);
    let wallNx = 0;
    let wallNy = 0;
    const probeDist = u.radius + 22;
    let foundWall = false;
    for (let k = 0; k < 8; k++) {
      const a = toGoalAngle + (k * Math.PI) / 4;
      const px = u.x + Math.cos(a) * probeDist;
      const py = u.y + Math.sin(a) * probeDist;
      if (pathfinding.isTileBlocked(Math.floor(px / ts), Math.floor(py / ts))) {
        wallNx += Math.cos(a);
        wallNy += Math.sin(a);
        foundWall = true;
      }
    }

    if (!foundWall) {
      // No wall right beside us yet — advance cautiously toward goal until meeting boundary
      const gx = Math.cos(toGoalAngle);
      const gy = Math.sin(toGoalAngle);
      return { dirX: gx, dirY: gy, blocked: false };
    }

    const nLen = Math.hypot(wallNx, wallNy) || 1;
    wallNx /= nLen;
    wallNy /= nLen;

    // Tangent along wall boundary (left or right side) + slight gentle outward clearance
    const tanX = -wallNy * u.wallFollowSide;
    const tanY = wallNx * u.wallFollowSide;
    let dirX = tanX - wallNx * 0.28;
    let dirY = tanY - wallNy * 0.28;

    // If tangent ahead hits a concave corner, flip exploration direction cleanly
    const aheadX = u.x + dirX * (u.radius + 18);
    const aheadY = u.y + dirY * (u.radius + 18);
    if (pathfinding.isTileBlocked(Math.floor(aheadX / ts), Math.floor(aheadY / ts))) {
      u.wallFollowSide = (u.wallFollowSide * -1) as -1 | 1;
      u.wallFollowFlips += 1;
      if (u.wallFollowFlips > 2) {
        u.navStatus = 'blocked_waiting';
        u.blockedGridVersion = pathfinding.gridVersion;
        u.stopVelocity();
        return { dirX: 0, dirY: 0, blocked: true };
      }
      dirX = -tanX - wallNx * 0.35;
      dirY = -tanY - wallNy * 0.35;
    }

    const dLen = Math.hypot(dirX, dirY) || 1;
    return { dirX: dirX / dLen, dirY: dirY / dLen, blocked: false };
  }

  private checkStuckOrReturn(
    u: Unit,
    dirX: number,
    dirY: number,
    goalX: number,
    goalY: number,
    dt: number,
    pathfinding: PathfindingSystem,
  ): { dirX: number; dirY: number; blocked: boolean } {
    u.stuckCheckTimer += dt;
    if (u.stuckCheckTimer >= this.config.stuckCheckIntervalSec) {
      const moved = dist(u.x, u.y, u.stuckAnchorX, u.stuckAnchorY);
      u.stuckAnchorX = u.x;
      u.stuckAnchorY = u.y;
      u.stuckCheckTimer = 0;

      if (moved < this.config.stuckMinDisplacementPx && dist(u.x, u.y, goalX, goalY) > 22) {
        u.stuckStrikes += 1;
        if (u.stuckStrikes === 1) {
          // Strike 1: local lateral nudge + re-run A*
          u.path = [];
          u.pathRecalcCooldown = 0;
          const side = u.id % 2 === 0 ? 1 : -1;
          return { dirX: -dirY * side, dirY: dirX * side, blocked: false };
        }
        if (u.stuckStrikes === 2) {
          // Strike 2: alternate wall-boundary exploration
          u.navStatus = 'wall_following';
          u.wallFollowGoalX = goalX;
          u.wallFollowGoalY = goalY;
          u.wallFollowTime = 0;
          u.wallFollowSide = (u.wallFollowSide * -1) as -1 | 1;
          u.visitedWallCells.length = 0;
          return this.stepWallFollow(u, goalX, goalY, dt, pathfinding);
        }
        // Strike 3+: enter safe waiting state (stops oscillation completely!)
        u.navStatus = 'blocked_waiting';
        u.blockedGridVersion = pathfinding.gridVersion;
        u.stopVelocity();
        return { dirX: 0, dirY: 0, blocked: true };
      }
      u.stuckStrikes = 0;
    }
    return { dirX, dirY, blocked: false };
  }

  /**
   * Applies local Boids steering (separation, alignment, cohesion), obstacle-avoidance
   * feelers, narrow-gate sequential queuing, velocity accel/decel smoothing, and turn clamping.
   */
  applySteeringAndSmooth(
    u: Unit,
    desiredDirX: number,
    desiredDirY: number,
    dt: number,
    pathfinding: PathfindingSystem,
    spatialHash: SpatialHash<Unit>,
  ): void {
    const ts = pathfinding.tileSize;
    const baseSpeed = u.effectiveSpeed;
    const curTx = Math.floor(u.x / ts);
    const curTy = Math.floor(u.y / ts);
    const inNarrow = pathfinding.measureCorridorWidth(curTx, curTy, desiredDirX, desiredDirY) <= 3;

    let sepX = 0;
    let sepY = 0;
    let aliX = 0;
    let aliY = 0;
    let cohX = 0;
    let cohY = 0;
    let flockCount = 0;
    let queueYield = 1.0;

    const neighbors = spatialHash.queryRadius(u.x, u.y, 76, this.queryBuf);
    for (let i = 0; i < neighbors.length; i++) {
      const other = neighbors[i];
      if (!other.alive || other.id === u.id) continue;
      const dx = u.x - other.x;
      const dy = u.y - other.y;
      const d = Math.hypot(dx, dy) || 0.001;
      const sepRange = u.radius + other.radius + 9;
      if (d < sepRange) {
        const push = (sepRange - d) / sepRange;
        sepX += (dx / d) * push * 1.4;
        sepY += (dy / d) * push * 1.4;
      }

      if (other.factionId === u.factionId && d <= 72 && !inNarrow && (Math.abs(other.vx) > 4 || Math.abs(other.vy) > 4)) {
        const spd = Math.hypot(other.vx, other.vy) || 1;
        aliX += other.vx / spd;
        aliY += other.vy / spd;
        cohX += other.x;
        cohY += other.y;
        flockCount += 1;
      }

      // Narrow gate sequential queuing: yield slightly behind an ally occupying the chokepoint ahead
      if (inNarrow && other.factionId === u.factionId && d < u.radius + other.radius + 16) {
        const dotAhead = ((-dx) * desiredDirX + (-dy) * desiredDirY) / d;
        if (dotAhead > 0.65 && other.id < u.id) {
          queueYield = 0.35;
        }
      }
    }
    if (queueYield < 1 && u.navStatus === 'ok') {
      u.navStatus = 'queuing';
    } else if (u.navStatus === 'queuing' && queueYield === 1) {
      u.navStatus = 'ok';
    }

    if (flockCount > 0) {
      aliX /= flockCount;
      aliY /= flockCount;
      cohX = (cohX / flockCount - u.x) / 72;
      cohY = (cohY / flockCount - u.y) / 72;
    }

    // Obstacle avoidance feelers (ahead + ±32°) so units curve smoothly past corners
    let avoidX = 0;
    let avoidY = 0;
    const baseAngle = Math.atan2(desiredDirY, desiredDirX);
    const feelerD = u.radius + 18;
    const f0Blocked = pathfinding.isTileBlocked(
      Math.floor((u.x + Math.cos(baseAngle) * feelerD) / ts),
      Math.floor((u.y + Math.sin(baseAngle) * feelerD) / ts),
    );
    const fLBlocked = pathfinding.isTileBlocked(
      Math.floor((u.x + Math.cos(baseAngle - 0.56) * feelerD) / ts),
      Math.floor((u.y + Math.sin(baseAngle - 0.56) * feelerD) / ts),
    );
    const fRBlocked = pathfinding.isTileBlocked(
      Math.floor((u.x + Math.cos(baseAngle + 0.56) * feelerD) / ts),
      Math.floor((u.y + Math.sin(baseAngle + 0.56) * feelerD) / ts),
    );
    if (f0Blocked || fLBlocked || fRBlocked) {
      const steerSign = fLBlocked && !fRBlocked ? 1 : fRBlocked && !fLBlocked ? -1 : u.wallFollowSide;
      avoidX = Math.cos(baseAngle + steerSign * 1.15);
      avoidY = Math.sin(baseAngle + steerSign * 1.15);
    }

    let steerX =
      desiredDirX +
      sepX * this.config.separationWeight +
      aliX * this.config.alignmentWeight +
      cohX * this.config.cohesionWeight +
      avoidX * this.config.obstacleAvoidWeight;
    let steerY =
      desiredDirY +
      sepY * this.config.separationWeight +
      aliY * this.config.alignmentWeight +
      cohY * this.config.cohesionWeight +
      avoidY * this.config.obstacleAvoidWeight;

    const sLen = Math.hypot(steerX, steerY) || 1;
    steerX /= sLen;
    steerY /= sLen;

    const targetVx = steerX * baseSpeed * queueYield;
    const targetVy = steerY * baseSpeed * queueYield;
    const blend = Math.min(1, dt * this.config.accelRate);
    u.vx += (targetVx - u.vx) * blend;
    u.vy += (targetVy - u.vy) * blend;

    const nextX = u.x + u.vx * dt;
    const nextY = u.y + u.vy * dt;
    const nextTx = Math.floor(nextX / ts);
    const nextTy = Math.floor(nextY / ts);

    // Guard against ever walking intentionally into a blocked tile (try X-slide / Y-slide cleanly)
    if (!pathfinding.isTileBlocked(nextTx, nextTy)) {
      u.x = nextX;
      u.y = nextY;
    } else if (!pathfinding.isTileBlocked(nextTx, Math.floor(u.y / ts))) {
      u.x = nextX;
      u.vy = 0;
    } else if (!pathfinding.isTileBlocked(Math.floor(u.x / ts), nextTy)) {
      u.y = nextY;
      u.vx = 0;
    } else {
      u.vx *= 0.2;
      u.vy *= 0.2;
    }

    const curSpeed = Math.hypot(u.vx, u.vy);
    if (curSpeed > 2) {
      const targetAngle = Math.atan2(u.vy, u.vx);
      const diff = wrapAngleDiff(targetAngle, u.angle);
      const maxTurn = this.config.turnRateRadPerSec * dt;
      u.angle += clamp(diff, -maxTurn, maxTurn);
      u.animTimer += dt * (curSpeed / 16);
      u.isMovingThisTick = true;
    } else {
      u.stopVelocity();
    }
  }

  /**
   * Smoothly decelerates stationary units to exact zero velocity (prevents sliding/walking in place).
   */
  dampToStop(u: Unit, dt: number): void {
    if (Math.abs(u.vx) < 2 && Math.abs(u.vy) < 2) {
      u.stopVelocity();
      return;
    }
    const factor = Math.max(0, 1 - dt * this.config.decelRate);
    u.vx *= factor;
    u.vy *= factor;
    if (Math.hypot(u.vx, u.vy) < 2.5) {
      u.stopVelocity();
    }
  }

  /**
   * Resolves physical unit vs building overlap using exact AABB push-out for square walls
   * (matching PathfindingSystem.rebuildGrid's square wall footprint!) and radial push-out otherwise.
   */
  resolveUnitBuildingPush(u: Unit, b: Building): void {
    if (!b.alive || !b.def.blocksMovement) return;
    if (isWallBuildingType(b.buildingType)) {
      const half = b.radius + 2;
      const closestX = clamp(u.x, b.x - half, b.x + half);
      const closestY = clamp(u.y, b.y - half, b.y + half);
      const dx = u.x - closestX;
      const dy = u.y - closestY;
      const dSq = dx * dx + dy * dy;
      if (dSq >= u.radius * u.radius) return;
      if (dSq > 0.0001) {
        const d = Math.sqrt(dSq);
        const push = u.radius - d;
        u.x += (dx / d) * push;
        u.y += (dy / d) * push;
      } else {
        // Center fell right inside box — push out nearest face
        const penL = Math.abs(u.x - (b.x - half));
        const penR = Math.abs(b.x + half - u.x);
        const penT = Math.abs(u.y - (b.y - half));
        const penB = Math.abs(b.y + half - u.y);
        const minPen = Math.min(penL, penR, penT, penB);
        if (minPen === penL) u.x = b.x - half - u.radius;
        else if (minPen === penR) u.x = b.x + half + u.radius;
        else if (minPen === penT) u.y = b.y - half - u.radius;
        else u.y = b.y + half + u.radius;
      }
      return;
    }

    const dx = u.x - b.x;
    const dy = u.y - b.y;
    const minDist = u.radius + b.radius;
    const dSq = dx * dx + dy * dy;
    if (dSq < minDist * minDist) {
      const d = Math.sqrt(dSq) || 0.001;
      const push = minDist - d;
      u.x += (dx / d) * push;
      u.y += (dy / d) * push;
    }
  }

  /**
   * Computes a gentle formation target adjustment ensuring units never overlap a blocked slot.
   */
  resolveOpenSlot(point: WorldPoint, pathfinding: PathfindingSystem): WorldPoint {
    const ts = pathfinding.tileSize;
    const tx = Math.floor(point.x / ts);
    const ty = Math.floor(point.y / ts);
    if (!pathfinding.isTileBlocked(tx, ty)) return point;
    for (let r = 1; r <= 3; r++) {
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]]) {
        const ntx = tx + dx * r;
        const nty = ty + dy * r;
        if (!pathfinding.isTileBlocked(ntx, nty)) {
          return { x: (ntx + 0.5) * ts, y: (nty + 0.5) * ts };
        }
      }
    }
    return point;
  }
}
