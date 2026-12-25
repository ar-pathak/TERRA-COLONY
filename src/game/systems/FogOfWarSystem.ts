import { MAP_TILES_X, MAP_TILES_Y, TERRITORY_CONFIG, TILE_SIZE } from '../../config/constants';
import type { FactionId, FogState } from '../../types/game';
import type { Building } from '../entities/Building';
import type { TerritoryFlag } from '../entities/TerritoryFlag';
import type { Unit } from '../entities/Unit';
import { clamp } from '../utils/noise';

/**
 * High-performance parameterized 3-State Fog of War (200x200 tiles):
 * - ZERO CPU ctx.filter blur! Uses direct ImageData + WebGL hardware LINEAR bilinear smoothing.
 * - Dirty-checked: skips putImageData & GPU texture upload completely when visibility is unchanged.
 * - Reveals around player units, buildings, AND captured Territory Outpost flags!
 */
export class FogOfWarSystem {
  readonly cols: number;
  readonly rows: number;
  readonly tileSize: number;
  readonly grid: Uint8Array;
  private prevGrid: Uint8Array;

  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private imageData: ImageData;
  private version = 1;

  constructor(cols = Math.ceil(MAP_TILES_X / 2), rows = Math.ceil(MAP_TILES_Y / 2), tileSize = TILE_SIZE * 2) {
    this.cols = cols;
    this.rows = rows;
    this.tileSize = tileSize;
    this.grid = new Uint8Array(cols * rows);
    this.prevGrid = new Uint8Array(cols * rows);

    this.canvas = document.createElement('canvas');
    this.canvas.width = cols;
    this.canvas.height = rows;
    this.ctx = this.canvas.getContext('2d')!;
    this.imageData = this.ctx.createImageData(cols, rows);
    this.flushCanvas();
  }

  reset(): void {
    this.grid.fill(0);
    this.prevGrid.fill(0);
    this.version += 1;
    this.flushCanvas();
  }

  getVersion(): number {
    return this.version;
  }

  getCanvas(): HTMLCanvasElement {
    return this.canvas;
  }

  getStateAtWorld(worldX: number, worldY: number): FogState {
    const tx = clamp(Math.floor(worldX / this.tileSize), 0, this.cols - 1);
    const ty = clamp(Math.floor(worldY / this.tileSize), 0, this.rows - 1);
    return this.grid[ty * this.cols + tx] as FogState;
  }

  isVisible(worldX: number, worldY: number): boolean {
    return this.getStateAtWorld(worldX, worldY) === 2;
  }

  isExplored(worldX: number, worldY: number): boolean {
    return this.getStateAtWorld(worldX, worldY) >= 1;
  }

  update(
    playerFactionId: FactionId,
    units: Unit[],
    buildings: Building[],
    territories: TerritoryFlag[] = [],
    techVisionMult = 1.0,
    weatherVisionMultNonScout = 1.0,
  ): void {
    const g = this.grid;
    const prev = this.prevGrid;
    prev.set(g);

    for (let i = 0; i < g.length; i++) {
      if (g[i] === 2) g[i] = 1;
    }

    for (const u of units) {
      if (!u.alive || u.factionId !== playerFactionId) continue;
      const wMult = u.unitType === 'scout' ? 1.0 : weatherVisionMultNonScout;
      this.revealCircle(u.x, u.y, u.def.visionRange * techVisionMult * wMult);
    }

    for (const b of buildings) {
      if (!b.alive || b.factionId !== playerFactionId) continue;
      this.revealCircle(b.x, b.y, b.def.visionRange * techVisionMult);
    }

    // Captured Territory Outposts grant permanent local vision radius!
    for (const t of territories) {
      if (t.ownerId === playerFactionId) {
        this.revealCircle(t.x, t.y, TERRITORY_CONFIG.visionRange);
      }
    }

    // Fast dirty-check: skip putImageData & GPU texture refresh when nothing changed!
    let dirty = false;
    for (let i = 0; i < g.length; i++) {
      if (g[i] !== prev[i]) {
        dirty = true;
        break;
      }
    }
    if (!dirty) return;

    this.version += 1;
    this.flushCanvas();
  }

  private revealCircle(worldX: number, worldY: number, radiusPx: number): void {
    const cx = worldX / this.tileSize;
    const cy = worldY / this.tileSize;
    const r = radiusPx / this.tileSize;
    const rSq = r * r;

    const minTx = clamp(Math.floor(cx - r), 0, this.cols - 1);
    const maxTx = clamp(Math.ceil(cx + r), 0, this.cols - 1);
    const minTy = clamp(Math.floor(cy - r), 0, this.rows - 1);
    const maxTy = clamp(Math.ceil(cy + r), 0, this.rows - 1);

    for (let ty = minTy; ty <= maxTy; ty++) {
      const dy = ty + 0.5 - cy;
      const dySq = dy * dy;
      const rowOffset = ty * this.cols;
      for (let tx = minTx; tx <= maxTx; tx++) {
        const dx = tx + 0.5 - cx;
        if (dx * dx + dySq <= rSq) {
          this.grid[rowOffset + tx] = 2;
        }
      }
    }
  }

  private flushCanvas(): void {
    const data = this.imageData.data;
    const g = this.grid;
    for (let i = 0; i < g.length; i++) {
      const p = i * 4;
      const s = g[i];
      if (s === 0) {
        data[p] = 14;
        data[p + 1] = 11;
        data[p + 2] = 9;
        data[p + 3] = 242;
      } else if (s === 1) {
        data[p] = 16;
        data[p + 1] = 13;
        data[p + 2] = 11;
        data[p + 3] = 132;
      } else {
        data[p] = 0;
        data[p + 1] = 0;
        data[p + 2] = 0;
        data[p + 3] = 0;
      }
    }
    this.ctx.putImageData(this.imageData, 0, 0);
  }
}
