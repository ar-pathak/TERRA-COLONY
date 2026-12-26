import { isWallBuildingType } from '../../config/fortifications';
import { MAP_TILES_X, MAP_TILES_Y, TILE_SIZE } from '../../config/constants';
import type { WorldPoint } from '../../types/game';
import type { Building } from '../entities/Building';
import { clamp } from '../utils/noise';

const DIRS: ReadonlyArray<readonly [number, number, number]> = [
  [1, 0, 1.0],
  [-1, 0, 1.0],
  [0, 1, 1.0],
  [0, -1, 1.0],
  [1, 1, 1.4142],
  [-1, 1, 1.4142],
  [1, -1, 1.4142],
  [-1, -1, 1.4142],
];

/**
 * Parameterized tile-grid A* pathfinder (supports 200x200 tiles = 6400x6400px)
 * with pooled typed-array workspace and binary min-heap for zero GC pressure.
 */
export class PathfindingSystem {
  readonly cols: number;
  readonly rows: number;
  readonly tileSize: number;

  private blocked: Uint8Array;
  gridVersion = 1;

  private gScore: Float32Array;
  private cameFrom: Int32Array;
  private visitedTag: Int32Array;
  private closedTag: Int32Array;
  private searchId = 1;

  private heapNode: Int32Array;
  private heapF: Float32Array;
  private heapSize = 0;

  constructor(cols = MAP_TILES_X, rows = MAP_TILES_Y, tileSize = TILE_SIZE) {
    this.cols = cols;
    this.rows = rows;
    this.tileSize = tileSize;
    const maxNodes = cols * rows;
    this.blocked = new Uint8Array(maxNodes);
    this.gScore = new Float32Array(maxNodes);
    this.cameFrom = new Int32Array(maxNodes);
    this.visitedTag = new Int32Array(maxNodes);
    this.closedTag = new Int32Array(maxNodes);
    this.heapNode = new Int32Array(maxNodes);
    this.heapF = new Float32Array(maxNodes);
  }

  rebuildGrid(buildings: Building[]): void {
    this.blocked.fill(0);
    for (const b of buildings) {
      if (!b.alive || !b.def.blocksMovement) continue;
      const r = b.radius + 4;
      const minTx = clamp(Math.floor((b.x - r) / this.tileSize), 0, this.cols - 1);
      const maxTx = clamp(Math.floor((b.x + r) / this.tileSize), 0, this.cols - 1);
      const minTy = clamp(Math.floor((b.y - r) / this.tileSize), 0, this.rows - 1);
      const maxTy = clamp(Math.floor((b.y + r) / this.tileSize), 0, this.rows - 1);

      for (let ty = minTy; ty <= maxTy; ty++) {
        const wy = (ty + 0.5) * this.tileSize;
        for (let tx = minTx; tx <= maxTx; tx++) {
          const wx = (tx + 0.5) * this.tileSize;
          const dx = wx - b.x;
          const dy = wy - b.y;
          const isWall = isWallBuildingType(b.buildingType);
          const isBlocked =
            isWall
              ? Math.abs(dx) <= b.radius + 6 && Math.abs(dy) <= b.radius + 6
              : dx * dx + dy * dy <= r * r;
          if (isBlocked) {
            this.blocked[ty * this.cols + tx] = 1;
          }
        }
      }
    }
    this.gridVersion += 1;
  }

  isTileBlocked(tx: number, ty: number): boolean {
    if (tx < 0 || ty < 0 || tx >= this.cols || ty >= this.rows) return true;
    return this.blocked[ty * this.cols + tx] === 1;
  }

  isLineClear(ax: number, ay: number, bx: number, by: number): boolean {
    const dist = Math.hypot(bx - ax, by - ay);
    const steps = Math.max(1, Math.ceil(dist / (this.tileSize * 0.5)));
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      const tx = Math.floor((ax + (bx - ax) * t) / this.tileSize);
      const ty = Math.floor((ay + (by - ay) * t) / this.tileSize);
      if (this.isTileBlocked(tx, ty)) return false;
    }
    return true;
  }

  private findNearestWalkableTile(tx: number, ty: number, maxRadius = 6): { tx: number; ty: number } {
    const cx = clamp(tx, 0, this.cols - 1);
    const cy = clamp(ty, 0, this.rows - 1);
    if (!this.isTileBlocked(cx, cy)) return { tx: cx, ty: cy };

    for (let r = 1; r <= maxRadius; r++) {
      let bestTx = cx;
      let bestTy = cy;
      let bestD = Infinity;
      for (let dy = -r; dy <= r; dy++) {
        for (let dx = -r; dx <= r; dx++) {
          if (Math.abs(dx) !== r && Math.abs(dy) !== r) continue;
          const ntx = cx + dx;
          const nty = cy + dy;
          if (this.isTileBlocked(ntx, nty)) continue;
          const d = dx * dx + dy * dy;
          if (d < bestD) {
            bestD = d;
            bestTx = ntx;
            bestTy = nty;
          }
        }
      }
      if (bestD < Infinity) return { tx: bestTx, ty: bestTy };
    }
    return { tx: cx, ty: cy };
  }

  findPath(startX: number, startY: number, goalX: number, goalY: number, maxIterations = 1200): WorldPoint[] {
    if (this.isLineClear(startX, startY, goalX, goalY)) {
      return [{ x: goalX, y: goalY }];
    }

    const startRawX = clamp(Math.floor(startX / this.tileSize), 0, this.cols - 1);
    const startRawY = clamp(Math.floor(startY / this.tileSize), 0, this.rows - 1);
    const goalRawX = clamp(Math.floor(goalX / this.tileSize), 0, this.cols - 1);
    const goalRawY = clamp(Math.floor(goalY / this.tileSize), 0, this.rows - 1);

    const start = this.findNearestWalkableTile(startRawX, startRawY, 5);
    const goal = this.findNearestWalkableTile(goalRawX, goalRawY, 6);

    if (start.tx === goal.tx && start.ty === goal.ty) {
      return [{ x: goalX, y: goalY }];
    }

    const tag = ++this.searchId;
    if (tag >= 0x7fffffff) {
      this.visitedTag.fill(0);
      this.closedTag.fill(0);
      this.searchId = 1;
    }

    const startIdx = start.ty * this.cols + start.tx;
    const goalIdx = goal.ty * this.cols + goal.tx;

    this.heapSize = 0;
    this.visitedTag[startIdx] = this.searchId;
    this.gScore[startIdx] = 0;
    this.cameFrom[startIdx] = -1;
    this.heapPush(startIdx, this.heuristic(start.tx, start.ty, goal.tx, goal.ty));

    let bestNode = startIdx;
    let bestH = this.heuristic(start.tx, start.ty, goal.tx, goal.ty);
    let iterations = 0;

    while (this.heapSize > 0 && iterations < maxIterations) {
      iterations += 1;
      const current = this.heapPop();
      if (this.closedTag[current] === this.searchId) continue;
      this.closedTag[current] = this.searchId;

      if (current === goalIdx) {
        bestNode = current;
        break;
      }

      const cx = current % this.cols;
      const cy = Math.floor(current / this.cols);
      const curG = this.gScore[current];

      for (const [dx, dy, cost] of DIRS) {
        const nx = cx + dx;
        const ny = cy + dy;
        if (this.isTileBlocked(nx, ny)) continue;
        if (dx !== 0 && dy !== 0) {
          if (this.isTileBlocked(cx + dx, cy) || this.isTileBlocked(cx, cy + dy)) continue;
        }

        const nIdx = ny * this.cols + nx;
        if (this.closedTag[nIdx] === this.searchId) continue;

        const tentativeG = curG + cost;
        if (this.visitedTag[nIdx] !== this.searchId || tentativeG < this.gScore[nIdx]) {
          this.visitedTag[nIdx] = this.searchId;
          this.gScore[nIdx] = tentativeG;
          this.cameFrom[nIdx] = current;
          const h = this.heuristic(nx, ny, goal.tx, goal.ty);
          if (h < bestH) {
            bestH = h;
            bestNode = nIdx;
          }
          this.heapPush(nIdx, tentativeG + h);
        }
      }
    }

    const raw: WorldPoint[] = [];
    let cur = bestNode;
    while (cur !== -1 && cur !== startIdx) {
      const tx = cur % this.cols;
      const ty = Math.floor(cur / this.cols);
      raw.push({
        x: (tx + 0.5) * this.tileSize,
        y: (ty + 0.5) * this.tileSize,
      });
      cur = this.cameFrom[cur];
    }
    raw.reverse();

    if (raw.length === 0) return [{ x: goalX, y: goalY }];
    if (!this.isTileBlocked(goalRawX, goalRawY) && bestNode === goalIdx) {
      raw[raw.length - 1] = { x: goalX, y: goalY };
    }

    const smoothed: WorldPoint[] = [];
    let anchorX = startX;
    let anchorY = startY;
    let idx = 0;
    while (idx < raw.length) {
      let furthest = idx;
      const limit = Math.min(raw.length - 1, idx + 8);
      for (let j = limit; j > idx; j--) {
        if (this.isLineClear(anchorX, anchorY, raw[j].x, raw[j].y)) {
          furthest = j;
          break;
        }
      }
      smoothed.push(raw[furthest]);
      anchorX = raw[furthest].x;
      anchorY = raw[furthest].y;
      idx = furthest + 1;
    }
    return smoothed;
  }

  private heuristic(ax: number, ay: number, bx: number, by: number): number {
    const dx = Math.abs(bx - ax);
    const dy = Math.abs(by - ay);
    return Math.max(dx, dy) + 0.4142 * Math.min(dx, dy);
  }

  /**
   * Weighted Tactical A* extending the pooled workspace + binary min-heap.
   * Supports bounded colony search regions, destructible wall traversal costs,
   * and per-tile danger penalties (traps, turret exposure, terrain difficulty).
   */
  findTacticalPath(
    startX: number,
    startY: number,
    goalX: number,
    goalY: number,
    options: {
      maxIterations?: number;
      bounds?: { minTx: number; minTy: number; maxTx: number; maxTy: number };
      destructibleCostAt?: (tx: number, ty: number) => number;
      penaltyAt?: (tx: number, ty: number) => number;
      passableBlockedTile?: (tx: number, ty: number) => boolean;
    } = {},
  ): {
    path: WorldPoint[];
    crossedWallTiles: Array<{ tx: number; ty: number }>;
    totalCost: number;
    reachedGoal: boolean;
  } {
    const maxIterations = options.maxIterations ?? 2400;
    const minTx = options.bounds ? clamp(options.bounds.minTx, 0, this.cols - 1) : 0;
    const minTy = options.bounds ? clamp(options.bounds.minTy, 0, this.rows - 1) : 0;
    const maxTx = options.bounds ? clamp(options.bounds.maxTx, minTx, this.cols - 1) : this.cols - 1;
    const maxTy = options.bounds ? clamp(options.bounds.maxTy, minTy, this.rows - 1) : this.rows - 1;

    const startTx = clamp(Math.floor(startX / this.tileSize), minTx, maxTx);
    const startTy = clamp(Math.floor(startY / this.tileSize), minTy, maxTy);
    const goalTx = clamp(Math.floor(goalX / this.tileSize), minTx, maxTx);
    const goalTy = clamp(Math.floor(goalY / this.tileSize), minTy, maxTy);

    const start = this.isTileBlocked(startTx, startTy) ? this.findNearestWalkableTile(startTx, startTy, 5) : { tx: startTx, ty: startTy };
    const goal = this.isTileBlocked(goalTx, goalTy) ? this.findNearestWalkableTile(goalTx, goalTy, 5) : { tx: goalTx, ty: goalTy };

    if (start.tx === goal.tx && start.ty === goal.ty) {
      return { path: [{ x: goalX, y: goalY }], crossedWallTiles: [], totalCost: 0, reachedGoal: true };
    }

    const tag = ++this.searchId;
    if (tag >= 0x7fffffff) {
      this.visitedTag.fill(0);
      this.closedTag.fill(0);
      this.searchId = 1;
    }

    const startIdx = start.ty * this.cols + start.tx;
    const goalIdx = goal.ty * this.cols + goal.tx;

    this.heapSize = 0;
    this.visitedTag[startIdx] = this.searchId;
    this.gScore[startIdx] = 0;
    this.cameFrom[startIdx] = -1;
    this.heapPush(startIdx, this.heuristic(start.tx, start.ty, goal.tx, goal.ty));

    let bestNode = startIdx;
    let bestH = this.heuristic(start.tx, start.ty, goal.tx, goal.ty);
    let reachedGoal = false;
    let iterations = 0;

    while (this.heapSize > 0 && iterations < maxIterations) {
      iterations += 1;
      const current = this.heapPop();
      if (this.closedTag[current] === this.searchId) continue;
      this.closedTag[current] = this.searchId;

      if (current === goalIdx) {
        bestNode = current;
        reachedGoal = true;
        break;
      }

      const cx = current % this.cols;
      const cy = Math.floor(current / this.cols);
      const curG = this.gScore[current];

      for (const [dx, dy, baseStep] of DIRS) {
        const nx = cx + dx;
        const ny = cy + dy;
        if (nx < minTx || ny < minTy || nx > maxTx || ny > maxTy) continue;

        const isHardBlocked = this.blocked[ny * this.cols + nx] === 1;
        let stepExtra = 0;
        if (isHardBlocked) {
          if (options.passableBlockedTile?.(nx, ny)) {
            stepExtra = 0;
          } else if (options.destructibleCostAt) {
            const wallCost = options.destructibleCostAt(nx, ny);
            if (!Number.isFinite(wallCost) || wallCost < 0) continue;
            stepExtra = wallCost;
          } else {
            continue;
          }
        }

        // Disallow diagonal corner-cutting across solid blocked tiles
        if (dx !== 0 && dy !== 0 && !isHardBlocked) {
          const adjA = this.isTileBlocked(cx + dx, cy);
          const adjB = this.isTileBlocked(cx, cy + dy);
          if (adjA && adjB) continue;
          if (adjA || adjB) {
            // Only forbid cutting past impassable blocks if no breach cost allows it
            if (!options.destructibleCostAt && !options.passableBlockedTile) continue;
          }
        }

        const nIdx = ny * this.cols + nx;
        if (this.closedTag[nIdx] === this.searchId) continue;

        const penalty = options.penaltyAt ? Math.max(0, options.penaltyAt(nx, ny)) : 0;
        const tentativeG = curG + baseStep + stepExtra + penalty;
        if (this.visitedTag[nIdx] !== this.searchId || tentativeG < this.gScore[nIdx]) {
          this.visitedTag[nIdx] = this.searchId;
          this.gScore[nIdx] = tentativeG;
          this.cameFrom[nIdx] = current;
          const h = this.heuristic(nx, ny, goal.tx, goal.ty);
          if (h < bestH) {
            bestH = h;
            bestNode = nIdx;
          }
          this.heapPush(nIdx, tentativeG + h);
        }
      }
    }

    const revTiles: Array<{ tx: number; ty: number }> = [];
    let cur = bestNode;
    while (cur !== -1 && cur !== startIdx) {
      revTiles.push({ tx: cur % this.cols, ty: Math.floor(cur / this.cols) });
      cur = this.cameFrom[cur];
    }
    revTiles.reverse();

    const crossedWallTiles: Array<{ tx: number; ty: number }> = [];
    const path: WorldPoint[] = [];
    for (let i = 0; i < revTiles.length; i++) {
      const t = revTiles[i];
      if (this.blocked[t.ty * this.cols + t.tx] === 1 && !options.passableBlockedTile?.(t.tx, t.ty)) {
        crossedWallTiles.push(t);
      }
      // Subsample every 2nd non-critical tile to keep waypoint lists compact
      if (i === 0 || i === revTiles.length - 1 || i % 2 === 0 || this.blocked[t.ty * this.cols + t.tx] === 1) {
        path.push({
          x: (t.tx + 0.5) * this.tileSize,
          y: (t.ty + 0.5) * this.tileSize,
        });
      }
    }
    if (reachedGoal && path.length > 0) {
      path[path.length - 1] = { x: goalX, y: goalY };
    }
    return {
      path: path.length > 0 ? path : [{ x: goalX, y: goalY }],
      crossedWallTiles,
      totalCost: this.gScore[bestNode] ?? Infinity,
      reachedGoal,
    };
  }

  private heapPush(node: number, f: number): void {
    let i = this.heapSize++;
    this.heapNode[i] = node;
    this.heapF[i] = f;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (this.heapF[parent] <= this.heapF[i]) break;
      const tn = this.heapNode[parent];
      const tf = this.heapF[parent];
      this.heapNode[parent] = this.heapNode[i];
      this.heapF[parent] = this.heapF[i];
      this.heapNode[i] = tn;
      this.heapF[i] = tf;
      i = parent;
    }
  }

  private heapPop(): number {
    const root = this.heapNode[0];
    this.heapSize -= 1;
    if (this.heapSize > 0) {
      this.heapNode[0] = this.heapNode[this.heapSize];
      this.heapF[0] = this.heapF[this.heapSize];
      let i = 0;
      while (true) {
        const left = (i << 1) + 1;
        const right = left + 1;
        let smallest = i;
        if (left < this.heapSize && this.heapF[left] < this.heapF[smallest]) smallest = left;
        if (right < this.heapSize && this.heapF[right] < this.heapF[smallest]) smallest = right;
        if (smallest === i) break;
        const tn = this.heapNode[i];
        const tf = this.heapF[i];
        this.heapNode[i] = this.heapNode[smallest];
        this.heapF[i] = this.heapF[smallest];
        this.heapNode[smallest] = tn;
        this.heapF[smallest] = tf;
        i = smallest;
      }
    }
    return root;
  }
}
