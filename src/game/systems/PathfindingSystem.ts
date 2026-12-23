import { MAP_TILES_X, MAP_TILES_Y, TILE_SIZE } from '../../config/constants';
import type { WorldPoint } from '../../types/game';
import type { Building } from '../entities/Building';
import { clamp } from '../utils/noise';

const MAX_NODES = MAP_TILES_X * MAP_TILES_Y;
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
 * Lightweight tile-grid A* pathfinder (100x100 tiles) with a pooled typed-array
 * workspace and binary min-heap so pathing across 4 active factions stays silky-fast.
 */
export class PathfindingSystem {
  readonly cols = MAP_TILES_X;
  readonly rows = MAP_TILES_Y;
  readonly tileSize = TILE_SIZE;

  /** 0 = walkable, 1 = blocked by building/wall */
  private blocked = new Uint8Array(MAX_NODES);
  gridVersion = 1;

  // Reusable typed-array A* scratch buffers (zero GC pressure per call)
  private gScore = new Float32Array(MAX_NODES);
  private cameFrom = new Int32Array(MAX_NODES);
  private visitedTag = new Int32Array(MAX_NODES);
  private closedTag = new Int32Array(MAX_NODES);
  private searchId = 1;

  // Simple reusable binary heap arrays
  private heapNode = new Int32Array(MAX_NODES);
  private heapF = new Float32Array(MAX_NODES);
  private heapSize = 0;

  rebuildGrid(buildings: Building[]): void {
    this.blocked.fill(0);
    for (const b of buildings) {
      if (!b.alive || !b.def.blocksMovement) continue;
      // Add subtle clearance so units steer around footprints cleanly instead of hugging edges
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
          // Use square footprint for Defense Walls so tight wall lines seal seamlessly
          const isBlocked =
            b.buildingType === 'wall'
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

  findPath(startX: number, startY: number, goalX: number, goalY: number, maxIterations = 950): WorldPoint[] {
    // Fast path: if straight line is completely clear, skip A* entirely!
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

        // Prevent cutting corners through tight diagonal wall pairs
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

    // Reconstruct path from bestNode back to start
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

    if (raw.length === 0) {
      return [{ x: goalX, y: goalY }];
    }

    // Replace final point with exact target if walkable
    if (!this.isTileBlocked(goalRawX, goalRawY) && bestNode === goalIdx) {
      raw[raw.length - 1] = { x: goalX, y: goalY };
    }

    // Light greedy waypoint smoothing (every few points, skip intermediates if line clear)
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

  /** Octile heuristic for 8-direction tile grid */
  private heuristic(ax: number, ay: number, bx: number, by: number): number {
    const dx = Math.abs(bx - ax);
    const dy = Math.abs(by - ay);
    return Math.max(dx, dy) + 0.4142 * Math.min(dx, dy);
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
