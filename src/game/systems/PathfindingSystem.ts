import { isWallBuildingType } from '../../config/fortifications';
import { MAP_TILES_X, MAP_TILES_Y, TILE_SIZE } from '../../config/constants';
import type { TileClassification, WorldPoint } from '../../types/game';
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

  // Bounded local Flow-Field cache for groups sharing a destination (LRU cap: 6)
  private flowCache = new Map<
    string,
    {
      gridVersion: number;
      minTx: number;
      minTy: number;
      cols: number;
      rows: number;
      distField: Int16Array;
      lastUsed: number;
    }
  >();
  private flowUseSeq = 1;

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
    this.flowCache.clear();
  }

  classifyTile(tx: number, ty: number, isDestructible?: (tx: number, ty: number) => boolean): TileClassification {
    if (tx < 0 || ty < 0 || tx >= this.cols || ty >= this.rows) return 'blocked';
    if (this.blocked[ty * this.cols + tx] === 1) {
      return isDestructible?.(tx, ty) ? 'destructible' : 'blocked';
    }
    return 'walkable';
  }

  /**
   * Measures clear walkable corridor width in tiles around (tx, ty) along the axis
   * perpendicular to (dirX, dirY) (returns 0..5). Used for narrow gate & formation compression.
   */
  measureCorridorWidth(tx: number, ty: number, dirX = 1, dirY = 0): number {
    if (this.isTileBlocked(tx, ty)) return 0;
    const len = Math.hypot(dirX, dirY) || 1;
    const px = -dirY / len;
    const py = dirX / len;
    let width = 1;
    for (const sign of [-1, 1]) {
      for (let step = 1; step <= 2; step++) {
        const sx = Math.round(tx + px * sign * step);
        const sy = Math.round(ty + py * sign * step);
        if (this.isTileBlocked(sx, sy)) break;
        width += 1;
      }
    }
    return width;
  }

  /**
   * Cached bounded local BFS Flow-Field direction for large groups sharing a destination.
   * Reuses one distance field across all squad units heading to the same tile (LRU cap 6).
   */
  getFlowDirection(worldX: number, worldY: number, goalX: number, goalY: number, halfSpanTiles = 22): WorldPoint | null {
    const gTx = clamp(Math.floor(goalX / this.tileSize), 0, this.cols - 1);
    const gTy = clamp(Math.floor(goalY / this.tileSize), 0, this.rows - 1);
    const uTx = clamp(Math.floor(worldX / this.tileSize), 0, this.cols - 1);
    const uTy = clamp(Math.floor(worldY / this.tileSize), 0, this.rows - 1);

    if (Math.abs(uTx - gTx) > halfSpanTiles || Math.abs(uTy - gTy) > halfSpanTiles) return null;

    const key = `${gTx},${gTy}`;
    let field = this.flowCache.get(key);
    if (!field || field.gridVersion !== this.gridVersion) {
      const minTx = clamp(gTx - halfSpanTiles, 0, this.cols - 1);
      const minTy = clamp(gTy - halfSpanTiles, 0, this.rows - 1);
      const maxTx = clamp(gTx + halfSpanTiles, 0, this.cols - 1);
      const maxTy = clamp(gTy + halfSpanTiles, 0, this.rows - 1);
      const fCols = maxTx - minTx + 1;
      const fRows = maxTy - minTy + 1;
      const distField = new Int16Array(fCols * fRows);
      distField.fill(-1);

      const walkGoal = this.findNearestWalkableTile(gTx, gTy, 4);
      const localGx = clamp(walkGoal.tx - minTx, 0, fCols - 1);
      const localGy = clamp(walkGoal.ty - minTy, 0, fRows - 1);
      const startLi = localGy * fCols + localGx;
      distField[startLi] = 0;

      const queue: number[] = [startLi];
      let head = 0;
      while (head < queue.length) {
        const cur = queue[head++];
        const lx = cur % fCols;
        const ly = Math.floor(cur / fCols);
        const curD = distField[cur];
        for (let k = 0; k < 4; k++) {
          const [dx, dy] = DIRS[k];
          const nx = lx + dx;
          const ny = ly + dy;
          if (nx < 0 || ny < 0 || nx >= fCols || ny >= fRows) continue;
          const ni = ny * fCols + nx;
          if (distField[ni] !== -1) continue;
          if (this.isTileBlocked(minTx + nx, minTy + ny)) continue;
          distField[ni] = curD + 1;
          queue.push(ni);
        }
      }

      if (this.flowCache.size >= 6) {
        let oldestKey = '';
        let oldestSeq = Infinity;
        for (const [k, v] of this.flowCache) {
          if (v.lastUsed < oldestSeq) {
            oldestSeq = v.lastUsed;
            oldestKey = k;
          }
        }
        if (oldestKey) this.flowCache.delete(oldestKey);
      }

      field = { gridVersion: this.gridVersion, minTx, minTy, cols: fCols, rows: fRows, distField, lastUsed: this.flowUseSeq++ };
      this.flowCache.set(key, field);
    } else {
      field.lastUsed = this.flowUseSeq++;
    }

    const lx = uTx - field.minTx;
    const ly = uTy - field.minTy;
    if (lx < 0 || ly < 0 || lx >= field.cols || ly >= field.rows) return null;
    const curD = field.distField[ly * field.cols + lx];
    if (curD <= 0) return null;

    let bestDx = 0;
    let bestDy = 0;
    let bestD = curD;
    for (const [dx, dy] of DIRS) {
      const nx = lx + dx;
      const ny = ly + dy;
      if (nx < 0 || ny < 0 || nx >= field.cols || ny >= field.rows) continue;
      if (dx !== 0 && dy !== 0) {
        if (this.isTileBlocked(field.minTx + lx + dx, field.minTy + ly) || this.isTileBlocked(field.minTx + lx, field.minTy + ly + dy)) {
          continue;
        }
      }
      const nd = field.distField[ny * field.cols + nx];
      if (nd >= 0 && nd < bestD) {
        bestD = nd;
        bestDx = dx;
        bestDy = dy;
      }
    }
    if (bestDx === 0 && bestDy === 0) return null;
    const l = Math.hypot(bestDx, bestDy) || 1;
    return { x: bestDx / l, y: bestDy / l };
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
    return this.findPathDetailed(startX, startY, goalX, goalY, maxIterations).path;
  }

  /**
   * Like findPath(), but explicitly tells callers whether `goal` is genuinely reachable
   * or whether the search hit a complete enclosure (preventing blind wall-pushing).
   */
  findPathDetailed(
    startX: number,
    startY: number,
    goalX: number,
    goalY: number,
    maxIterations = 1200,
  ): { path: WorldPoint[]; reachedGoal: boolean } {
    if (this.isLineClear(startX, startY, goalX, goalY)) {
      return { path: [{ x: goalX, y: goalY }], reachedGoal: true };
    }

    const startRawX = clamp(Math.floor(startX / this.tileSize), 0, this.cols - 1);
    const startRawY = clamp(Math.floor(startY / this.tileSize), 0, this.rows - 1);
    const goalRawX = clamp(Math.floor(goalX / this.tileSize), 0, this.cols - 1);
    const goalRawY = clamp(Math.floor(goalY / this.tileSize), 0, this.rows - 1);

    const start = this.findNearestWalkableTile(startRawX, startRawY, 5);
    const goal = this.isTileBlocked(goalRawX, goalRawY)
      ? this.findNearestWalkableTile(goalRawX, goalRawY, 6)
      : { tx: goalRawX, ty: goalRawY };

    if (start.tx === goal.tx && start.ty === goal.ty) {
      return { path: [{ x: goalX, y: goalY }], reachedGoal: !this.isTileBlocked(goalRawX, goalRawY) };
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

    if (raw.length === 0) return { path: [], reachedGoal };
    if (!this.isTileBlocked(goalRawX, goalRawY) && reachedGoal) {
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
    return { path: smoothed, reachedGoal };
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
