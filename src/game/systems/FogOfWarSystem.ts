import { MAP_TILES_X, MAP_TILES_Y, TILE_SIZE } from '../../config/constants';
import type { FactionId, FogState } from '../../types/game';
import type { Building } from '../entities/Building';
import type { Unit } from '../entities/Unit';
import { clamp } from '../utils/noise';

/**
 * 3-State Fog of War system for the player faction:
 * - 0: unexplored (opaque dark shroud)
 * - 1: explored   (dimmed memory fog — static terrain & last-known structures visible)
 * - 2: visible    (clear active sight — live enemy units, traps & combat visible)
 */
export class FogOfWarSystem {
  readonly cols = MAP_TILES_X;
  readonly rows = MAP_TILES_Y;
  readonly tileSize = TILE_SIZE;
  readonly grid = new Uint8Array(MAP_TILES_X * MAP_TILES_Y);

  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private maskCanvas: HTMLCanvasElement;
  private maskCtx: CanvasRenderingContext2D;
  private imageData: ImageData;
  private version = 1;

  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.width = this.cols * 2;
    this.canvas.height = this.rows * 2;
    this.ctx = this.canvas.getContext('2d')!;

    this.maskCanvas = document.createElement('canvas');
    this.maskCanvas.width = this.cols;
    this.maskCanvas.height = this.rows;
    this.maskCtx = this.maskCanvas.getContext('2d')!;
    this.imageData = this.maskCtx.createImageData(this.cols, this.rows);
    this.flushCanvas();
  }

  reset(): void {
    this.grid.fill(0);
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
    techVisionMult = 1.0,
    weatherVisionMultNonScout = 1.0,
  ): void {
    const g = this.grid;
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
    this.maskCtx.putImageData(this.imageData, 0, 0);
    // Upscale with gentle blur for soft, natural Fog of War edges (zero hard checkerboard)
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    this.ctx.save();
    this.ctx.imageSmoothingEnabled = true;
    this.ctx.filter = 'blur(1.4px)';
    this.ctx.drawImage(this.maskCanvas, 0, 0, this.canvas.width, this.canvas.height);
    this.ctx.restore();
  }
}
