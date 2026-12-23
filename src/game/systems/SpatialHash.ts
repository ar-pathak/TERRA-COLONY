import { MAP_HEIGHT, MAP_WIDTH, SPATIAL_HASH_CELL_SIZE } from '../../config/constants';
import { clamp } from '../utils/noise';

export interface SpatialEntity {
  id: number;
  x: number;
  y: number;
  alive: boolean;
}

/**
 * Uniform Spatial Hash Grid (160px cells) replacing O(N^2) separation,
 * aggro scanning, turret targeting, and Web Trap checks.
 */
export class SpatialHash<T extends SpatialEntity> {
  readonly cellSize: number;
  readonly cols: number;
  readonly rows: number;
  private buckets: T[][];

  constructor(cellSize = SPATIAL_HASH_CELL_SIZE) {
    this.cellSize = cellSize;
    this.cols = Math.ceil(MAP_WIDTH / cellSize);
    this.rows = Math.ceil(MAP_HEIGHT / cellSize);
    this.buckets = new Array<T[]>(this.cols * this.rows);
    for (let i = 0; i < this.buckets.length; i++) {
      this.buckets[i] = [];
    }
  }

  clear(): void {
    for (let i = 0; i < this.buckets.length; i++) {
      this.buckets[i].length = 0;
    }
  }

  rebuild(entities: T[]): void {
    this.clear();
    for (let i = 0; i < entities.length; i++) {
      const e = entities[i];
      if (!e.alive) continue;
      const cx = clamp(Math.floor(e.x / this.cellSize), 0, this.cols - 1);
      const cy = clamp(Math.floor(e.y / this.cellSize), 0, this.rows - 1);
      this.buckets[cy * this.cols + cx].push(e);
    }
  }

  queryRadius(x: number, y: number, radius: number, out: T[] = []): T[] {
    out.length = 0;
    const minCx = clamp(Math.floor((x - radius) / this.cellSize), 0, this.cols - 1);
    const maxCx = clamp(Math.floor((x + radius) / this.cellSize), 0, this.cols - 1);
    const minCy = clamp(Math.floor((y - radius) / this.cellSize), 0, this.rows - 1);
    const maxCy = clamp(Math.floor((y + radius) / this.cellSize), 0, this.rows - 1);

    for (let cy = minCy; cy <= maxCy; cy++) {
      const rowOffset = cy * this.cols;
      for (let cx = minCx; cx <= maxCx; cx++) {
        const bucket = this.buckets[rowOffset + cx];
        for (let i = 0; i < bucket.length; i++) {
          out.push(bucket[i]);
        }
      }
    }
    return out;
  }
}
