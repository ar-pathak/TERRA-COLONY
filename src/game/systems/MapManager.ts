import { BIOMES } from '../../config/biomes';
import {
  ENEMY_HQ_POS,
  MAP_HEIGHT,
  MAP_TILES_X,
  MAP_TILES_Y,
  MAP_WIDTH,
  PLAYER_HQ_POS,
  TILE_SIZE,
} from '../../config/constants';
import type { BiomeId } from '../../types/game';
import { clamp, fbm2D, SeededRandom } from '../utils/noise';

/**
 * Owns the 100x100 tile map (3200x3200px), biome layout, terrain rendering cache,
 * and walkable/blocking metadata. Structured so future Fog of War and new biomes
 * can layer cleanly on top.
 */
export class MapManager {
  readonly tilesX = MAP_TILES_X;
  readonly tilesY = MAP_TILES_Y;
  readonly tileSize = TILE_SIZE;
  readonly width = MAP_WIDTH;
  readonly height = MAP_HEIGHT;

  private biomeGrid: BiomeId[] = new Array<BiomeId>(MAP_TILES_X * MAP_TILES_Y);
  private seed: number;
  private terrainCanvas: HTMLCanvasElement | null = null;
  private minimapUrl: string | null = null;

  constructor(seed = 4207) {
    this.seed = seed;
    this.generateBiomeGrid();
  }

  regenerate(seed?: number): void {
    this.seed = seed ?? Math.floor(Math.random() * 100000) + 1;
    this.terrainCanvas = null;
    this.minimapUrl = null;
    this.generateBiomeGrid();
  }

  getBiomeAtTile(tx: number, ty: number): BiomeId {
    const cx = clamp(tx, 0, this.tilesX - 1);
    const cy = clamp(ty, 0, this.tilesY - 1);
    return this.biomeGrid[cy * this.tilesX + cx];
  }

  getBiomeAtWorld(worldX: number, worldY: number): BiomeId {
    const tx = Math.floor(worldX / this.tileSize);
    const ty = Math.floor(worldY / this.tileSize);
    return this.getBiomeAtTile(tx, ty);
  }

  clampToMap(x: number, y: number, padding = 20): { x: number; y: number } {
    return {
      x: clamp(x, padding, this.width - padding),
      y: clamp(y, padding, this.height - padding),
    };
  }

  private generateBiomeGrid(): void {
    const playerTileX = PLAYER_HQ_POS.x / this.tileSize;
    const playerTileY = PLAYER_HQ_POS.y / this.tileSize;
    const enemyTileX = ENEMY_HQ_POS.x / this.tileSize;
    const enemyTileY = ENEMY_HQ_POS.y / this.tileSize;

    for (let ty = 0; ty < this.tilesY; ty++) {
      for (let tx = 0; tx < this.tilesX; tx++) {
        // Organic edge warping using fBM noise
        const warp = (fbm2D(tx * 0.055, ty * 0.055, this.seed, 4) - 0.5) * 18;
        const fine = (fbm2D(tx * 0.12, ty * 0.12, this.seed + 313, 3) - 0.5) * 7;

        const dPlayer = Math.hypot(tx - playerTileX, ty - playerTileY) + warp * 0.65 + fine * 0.35;
        const dEnemy = Math.hypot(tx - enemyTileX, ty - enemyTileY) + warp * 0.65 - fine * 0.35;

        // Also allow subtle extended SW / NE home turf lobes
        const diag = (tx + (this.tilesY - ty)) / (this.tilesX + this.tilesY); // 0 = SW, 1 = NE
        const diagWarped = diag + (fbm2D(tx * 0.04, ty * 0.04, this.seed + 701, 3) - 0.5) * 0.16;

        let biome: BiomeId = 'neutral_grass';
        if (dPlayer < 31 || diagWarped < 0.28) {
          biome = 'garden_soil';
        } else if (dEnemy < 31 || diagWarped > 0.72) {
          biome = 'rotting_wood';
        }
        this.biomeGrid[ty * this.tilesX + tx] = biome;
      }
    }
  }

  /**
   * Builds a rich cached terrain canvas (1px per 2 world px = 1600x1600 scaled 2x,
   * or full 3200x3200? 1600x1600 is super crisp, fast to generate in ~60ms, and gentle on GPU memory).
   */
  getTerrainCanvas(): HTMLCanvasElement {
    if (this.terrainCanvas) return this.terrainCanvas;

    const scale = 0.5; // 1600x1600 texture scaled up 2x in Phaser with linear filtering -> lush & fast
    const cw = this.width * scale;
    const ch = this.height * scale;
    const tilePx = this.tileSize * scale; // 16px per tile

    const canvas = document.createElement('canvas');
    canvas.width = cw;
    canvas.height = ch;
    const ctx = canvas.getContext('2d')!;
    const rng = new SeededRandom(this.seed + 991);

    // Base fill per tile using biome base color
    for (let ty = 0; ty < this.tilesY; ty++) {
      for (let tx = 0; tx < this.tilesX; tx++) {
        const biomeId = this.getBiomeAtTile(tx, ty);
        const def = BIOMES[biomeId];
        ctx.fillStyle = def.palette.base;
        ctx.fillRect(tx * tilePx, ty * tilePx, tilePx + 0.6, tilePx + 0.6);

        // Soft organic border blending between adjacent biomes
        const rightDiff = tx < this.tilesX - 1 && this.getBiomeAtTile(tx + 1, ty) !== biomeId;
        const downDiff = ty < this.tilesY - 1 && this.getBiomeAtTile(tx, ty + 1) !== biomeId;
        if (rightDiff || downDiff) {
          ctx.fillStyle = 'rgba(28, 22, 16, 0.22)';
          ctx.beginPath();
          ctx.arc(tx * tilePx + tilePx * 0.5, ty * tilePx + tilePx * 0.5, tilePx * 0.85, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    // Soft painterly organic terrain mottling (eliminates blocky tile shading)
    for (let i = 0; i < 620; i++) {
      const wx = rng.range(0, this.width);
      const wy = rng.range(0, this.height);
      const biomeId = this.getBiomeAtWorld(wx, wy);
      const def = BIOMES[biomeId];
      const px = wx * scale;
      const py = wy * scale;
      const r = rng.range(26, 86);
      const patchCol = rng.next() < 0.52 ? def.palette.mid : def.palette.dark;

      const grad = ctx.createRadialGradient(px, py, r * 0.1, px, py, r);
      grad.addColorStop(0, patchCol);
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.globalAlpha = 0.28;
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Subtle dirt road/trail meandering between SW Garden Soil and NE Rotting Wood
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const drawTrail = (color: string, width: number, offset: number) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.beginPath();
      const steps = 28;
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const bx = PLAYER_HQ_POS.x + (ENEMY_HQ_POS.x - PLAYER_HQ_POS.x) * t;
        const by = PLAYER_HQ_POS.y + (ENEMY_HQ_POS.y - PLAYER_HQ_POS.y) * t;
        const wave = Math.sin(t * Math.PI * 3 + this.seed * 0.1) * 140 * Math.sin(t * Math.PI);
        const px = (bx + wave + offset) * scale;
        const py = (by + wave * 0.65 - offset * 0.5) * scale;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    };
    drawTrail('rgba(82, 62, 42, 0.22)', 46, 0);
    drawTrail('rgba(116, 92, 64, 0.16)', 24, 6);
    ctx.restore();

    // Rich micro-details per biome (pebbles, blades of grass, bark fibers, moss patches)
    for (let i = 0; i < 4200; i++) {
      const wx = rng.range(16, this.width - 16);
      const wy = rng.range(16, this.height - 16);
      const biomeId = this.getBiomeAtWorld(wx, wy);
      const px = wx * scale;
      const py = wy * scale;

      if (biomeId === 'garden_soil') {
        const pick = rng.next();
        if (pick < 0.5) {
          // Warm loam pebble
          ctx.fillStyle = rng.next() < 0.5 ? 'rgba(130, 102, 72, 0.42)' : 'rgba(54, 38, 25, 0.46)';
          ctx.beginPath();
          ctx.ellipse(px, py, rng.range(1.2, 3.2), rng.range(1.0, 2.2), rng.range(0, Math.PI), 0, Math.PI * 2);
          ctx.fill();
        } else if (pick < 0.86) {
          // Soft leaf litter speck
          ctx.fillStyle = 'rgba(112, 134, 72, 0.28)';
          ctx.beginPath();
          ctx.ellipse(px, py, rng.range(2, 4.2), rng.range(1, 2), rng.range(0, Math.PI), 0, Math.PI * 2);
          ctx.fill();
        } else {
          // Tiny clover tuft
          ctx.fillStyle = 'rgba(104, 140, 68, 0.42)';
          ctx.fillRect(px, py, 2, 2);
          ctx.fillRect(px + 2.2, py - 1.5, 2, 2);
        }
      } else if (biomeId === 'rotting_wood') {
        const pick = rng.next();
        if (pick < 0.52) {
          // Decaying bark striation
          ctx.strokeStyle = rng.next() < 0.5 ? 'rgba(110, 76, 60, 0.34)' : 'rgba(36, 22, 17, 0.48)';
          ctx.lineWidth = rng.range(1, 2.2);
          const angle = rng.range(-0.45, 0.45);
          const len = rng.range(5, 14);
          ctx.beginPath();
          ctx.moveTo(px, py);
          ctx.lineTo(px + Math.cos(angle) * len, py + Math.sin(angle) * len);
          ctx.stroke();
        } else if (pick < 0.84) {
          // Mud puddle ripple / damp spot
          ctx.fillStyle = 'rgba(42, 30, 24, 0.35)';
          ctx.beginPath();
          ctx.ellipse(px, py, rng.range(2.5, 6), rng.range(1.6, 4), rng.range(0, Math.PI), 0, Math.PI * 2);
          ctx.fill();
        } else {
          // Pale shelf-fungus fleck
          ctx.fillStyle = 'rgba(186, 152, 114, 0.32)';
          ctx.beginPath();
          ctx.arc(px, py, rng.range(1.2, 2.5), 0, Math.PI * 2);
          ctx.fill();
        }
      } else {
        const pick = rng.next();
        if (pick < 0.62) {
          // Subtle grass blade clusters
          ctx.strokeStyle = rng.next() < 0.5 ? 'rgba(128, 150, 82, 0.42)' : 'rgba(65, 86, 46, 0.42)';
          ctx.lineWidth = 1.1;
          ctx.beginPath();
          ctx.moveTo(px, py);
          ctx.lineTo(px + rng.range(-2, 2), py - rng.range(3, 6));
          ctx.moveTo(px + 2, py + 1);
          ctx.lineTo(px + rng.range(1, 4.5), py - rng.range(2, 5));
          ctx.stroke();
        } else {
          // Small dirt patch / pebble
          ctx.fillStyle = 'rgba(115, 97, 68, 0.34)';
          ctx.beginPath();
          ctx.ellipse(px, py, rng.range(2, 5), rng.range(1.5, 3.5), rng.range(0, Math.PI), 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    // Subtle organic contour ring around map edges so bounds feel natural
    const edgeGrad = ctx.createRadialGradient(cw / 2, ch / 2, cw * 0.38, cw / 2, ch / 2, cw * 0.72);
    edgeGrad.addColorStop(0, 'rgba(0,0,0,0)');
    edgeGrad.addColorStop(1, 'rgba(16, 12, 9, 0.42)');
    ctx.fillStyle = edgeGrad;
    ctx.fillRect(0, 0, cw, ch);

    // Subtle faint grid hint (barely visible for tactical distance judgment)
    ctx.strokeStyle = 'rgba(255, 245, 220, 0.025)';
    ctx.lineWidth = 1;
    const step = tilePx * 4;
    for (let x = 0; x <= cw; x += step) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, ch);
      ctx.stroke();
    }
    for (let y = 0; y <= ch; y += step) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(cw, y);
      ctx.stroke();
    }

    // Biome border label stamps (subtle diegetic ground markings? No, keep map clean — biome badges live on HUD!)
    this.terrainCanvas = canvas;
    return canvas;
  }

  getMinimapTerrainDataUrl(): string {
    if (this.minimapUrl) return this.minimapUrl;

    const size = 180;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;

    for (let py = 0; py < size; py++) {
      const ty = Math.floor((py / size) * this.tilesY);
      for (let px = 0; px < size; px++) {
        const tx = Math.floor((px / size) * this.tilesX);
        const biomeId = this.getBiomeAtTile(tx, ty);
        ctx.fillStyle = BIOMES[biomeId].minimapColor;
        ctx.fillRect(px, py, 1, 1);
      }
    }

    // Soft vignette border
    ctx.strokeStyle = 'rgba(0,0,0,0.45)';
    ctx.lineWidth = 2;
    ctx.strokeRect(0, 0, size, size);

    this.minimapUrl = canvas.toDataURL('image/png');
    return this.minimapUrl;
  }
}
