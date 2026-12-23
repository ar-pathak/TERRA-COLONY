import { BIOMES } from '../../config/biomes';
import {
  FIRE_ANT_HQ_POS,
  MAP_HEIGHT,
  MAP_TILES_X,
  MAP_TILES_Y,
  MAP_WIDTH,
  PLAYER_HQ_POS,
  SPIDER_HQ_POS,
  TERMITE_HQ_POS,
  TILE_SIZE,
} from '../../config/constants';
import type { BiomeId } from '../../types/game';
import { clamp, fbm2D, SeededRandom } from '../utils/noise';

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const n = parseInt(clean, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/**
 * Owns the 100x100 tile map (3200x3200px) with smooth organic per-pixel
 * noise-weighted biome blending so biome borders look completely natural.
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

  private sampleBiomeWeights(wx: number, wy: number): { id: BiomeId; weights: Record<BiomeId, number> } {
    const tx = wx / this.tileSize;
    const ty = wy / this.tileSize;
    const warp = (fbm2D(tx * 0.055, ty * 0.055, this.seed, 3) - 0.5) * 14;
    const fine = (fbm2D(tx * 0.12, ty * 0.12, this.seed + 313, 2) - 0.5) * 4.5;

    const dCenter = Math.hypot(tx - 50, ty - 50) + warp * 0.42;
    const anchors: Array<{ id: BiomeId; tx: number; ty: number }> = [
      { id: 'garden_soil', tx: PLAYER_HQ_POS.x / this.tileSize, ty: PLAYER_HQ_POS.y / this.tileSize },
      { id: 'rotting_wood', tx: TERMITE_HQ_POS.x / this.tileSize, ty: TERMITE_HQ_POS.y / this.tileSize },
      { id: 'dry_sand', tx: FIRE_ANT_HQ_POS.x / this.tileSize, ty: FIRE_ANT_HQ_POS.y / this.tileSize },
      { id: 'dark_hollows', tx: SPIDER_HQ_POS.x / this.tileSize, ty: SPIDER_HQ_POS.y / this.tileSize },
    ];

    const weights: Record<BiomeId, number> = {
      garden_soil: 0,
      rotting_wood: 0,
      dry_sand: 0,
      dark_hollows: 0,
      neutral_grass: Math.max(0.001, Math.exp(-Math.max(0, dCenter - 19) * 0.19)),
    };

    let bestId: BiomeId = 'neutral_grass';
    let bestW = weights.neutral_grass;

    for (const a of anchors) {
      const d = Math.hypot(tx - a.tx, ty - a.ty) + warp * 0.45 + fine * 0.25;
      // Soft exponential falloff creates silky natural shoreline/soil blends!
      const w = Math.max(0, Math.exp(-Math.max(0, d - 28) * 0.2));
      weights[a.id] = w;
      if (w > bestW) {
        bestW = w;
        bestId = a.id;
      }
    }

    return { id: bestId, weights };
  }

  private generateBiomeGrid(): void {
    for (let ty = 0; ty < this.tilesY; ty++) {
      for (let tx = 0; tx < this.tilesX; tx++) {
        const { id } = this.sampleBiomeWeights((tx + 0.5) * this.tileSize, (ty + 0.5) * this.tileSize);
        this.biomeGrid[ty * this.tilesX + tx] = id;
      }
    }
  }

  /**
   * Renders a lush pixel-blended biome canvas (400x400 ImageData upscaled smoothly onto 1600x1600)
   * plus crisp vector micro-details (pebbles, bark striations, sand ripples, moss, spider silk).
   */
  getTerrainCanvas(): HTMLCanvasElement {
    if (this.terrainCanvas) return this.terrainCanvas;

    const scale = 0.5;
    const cw = this.width * scale; // 1600
    const ch = this.height * scale; // 1600

    const canvas = document.createElement('canvas');
    canvas.width = cw;
    canvas.height = ch;
    const ctx = canvas.getContext('2d')!;
    const rng = new SeededRandom(this.seed + 991);

    // 1. True per-pixel smooth biome color blending onto 400x400 ImageData
    const blendRes = 400;
    const blendCanvas = document.createElement('canvas');
    blendCanvas.width = blendRes;
    blendCanvas.height = blendRes;
    const bCtx = blendCanvas.getContext('2d')!;
    const imgData = bCtx.createImageData(blendRes, blendRes);
    const data = imgData.data;

    const biomeRGB: Record<BiomeId, [number, number, number]> = {
      garden_soil: hexToRgb(BIOMES.garden_soil.palette.base),
      rotting_wood: hexToRgb(BIOMES.rotting_wood.palette.base),
      dry_sand: hexToRgb(BIOMES.dry_sand.palette.base),
      dark_hollows: hexToRgb(BIOMES.dark_hollows.palette.base),
      neutral_grass: hexToRgb(BIOMES.neutral_grass.palette.base),
    };

    const biomeKeys: BiomeId[] = ['garden_soil', 'rotting_wood', 'dry_sand', 'dark_hollows', 'neutral_grass'];

    for (let py = 0; py < blendRes; py++) {
      const wy = ((py + 0.5) / blendRes) * this.height;
      for (let px = 0; px < blendRes; px++) {
        const wx = ((px + 0.5) / blendRes) * this.width;
        const { weights } = this.sampleBiomeWeights(wx, wy);

        let sumW = 0;
        let r = 0;
        let g = 0;
        let b = 0;
        for (const k of biomeKeys) {
          const w = weights[k] ** 2.2; // Crisp yet silky transition bands
          if (w <= 0.0001) continue;
          sumW += w;
          r += biomeRGB[k][0] * w;
          g += biomeRGB[k][1] * w;
          b += biomeRGB[k][2] * w;
        }
        const inv = sumW > 0 ? 1 / sumW : 1;
        // Subtle organic pixel value modulation
        const mott = (fbm2D(px * 0.045, py * 0.045, this.seed + 77, 2) - 0.5) * 20;
        const idx = (py * blendRes + px) * 4;
        data[idx] = clamp(Math.round(r * inv + mott), 0, 255);
        data[idx + 1] = clamp(Math.round(g * inv + mott), 0, 255);
        data[idx + 2] = clamp(Math.round(b * inv + mott), 0, 255);
        data[idx + 3] = 255;
      }
    }
    bCtx.putImageData(imgData, 0, 0);

    // Upscale smooth blend canvas onto main 1600x1600 terrain texture
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(blendCanvas, 0, 0, cw, ch);

    // 2. Soft dirt spokes connecting all 4 corners to the center meadow arena
    const spokes = [PLAYER_HQ_POS, TERMITE_HQ_POS, FIRE_ANT_HQ_POS, SPIDER_HQ_POS];
    ctx.save();
    ctx.lineCap = 'round';
    for (const sp of spokes) {
      ctx.strokeStyle = 'rgba(84, 65, 44, 0.16)';
      ctx.lineWidth = 38;
      ctx.beginPath();
      ctx.moveTo(sp.x * scale, sp.y * scale);
      ctx.quadraticCurveTo(
        ((sp.x + 1600) * 0.5 + (rng.next() - 0.5) * 180) * scale,
        ((sp.y + 1600) * 0.5 + (rng.next() - 0.5) * 180) * scale,
        1600 * scale,
        1600 * scale,
      );
      ctx.stroke();
    }
    ctx.restore();

    // 3. Biome micro-details (pebbles, clover, bark fibers, sand ripples, spores, silk)
    for (let i = 0; i < 4600; i++) {
      const wx = rng.range(16, this.width - 16);
      const wy = rng.range(16, this.height - 16);
      const biomeId = this.getBiomeAtWorld(wx, wy);
      const px = wx * scale;
      const py = wy * scale;

      if (biomeId === 'garden_soil') {
        if (rng.next() < 0.52) {
          ctx.fillStyle = rng.next() < 0.5 ? 'rgba(130, 102, 72, 0.42)' : 'rgba(54, 38, 25, 0.44)';
          ctx.beginPath();
          ctx.ellipse(px, py, rng.range(1.2, 3.2), rng.range(1.0, 2.2), rng.range(0, Math.PI), 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillStyle = 'rgba(112, 140, 72, 0.36)';
          ctx.fillRect(px, py, 2.2, 2.2);
          ctx.fillRect(px + 2.4, py - 1.4, 2, 2);
        }
      } else if (biomeId === 'rotting_wood') {
        if (rng.next() < 0.56) {
          ctx.strokeStyle = rng.next() < 0.5 ? 'rgba(112, 78, 62, 0.34)' : 'rgba(34, 20, 16, 0.46)';
          ctx.lineWidth = rng.range(1, 2.2);
          const angle = rng.range(-0.45, 0.45);
          const len = rng.range(5, 14);
          ctx.beginPath();
          ctx.moveTo(px, py);
          ctx.lineTo(px + Math.cos(angle) * len, py + Math.sin(angle) * len);
          ctx.stroke();
        } else {
          ctx.fillStyle = 'rgba(186, 152, 114, 0.28)';
          ctx.beginPath();
          ctx.arc(px, py, rng.range(1.2, 2.6), 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (biomeId === 'dry_sand') {
        const pick = rng.next();
        if (pick < 0.52) {
          ctx.strokeStyle = 'rgba(218, 178, 118, 0.3)';
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.arc(px, py, rng.range(6, 13), -0.4, 0.9);
          ctx.stroke();
        } else if (pick < 0.85) {
          ctx.fillStyle = rng.next() < 0.5 ? 'rgba(166, 122, 80, 0.46)' : 'rgba(110, 74, 42, 0.4)';
          ctx.beginPath();
          ctx.ellipse(px, py, rng.range(2, 4.5), rng.range(1.4, 3), rng.range(0, Math.PI), 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (biomeId === 'dark_hollows') {
        const pick = rng.next();
        if (pick < 0.52) {
          ctx.fillStyle = rng.next() < 0.5 ? 'rgba(72, 58, 92, 0.4)' : 'rgba(18, 12, 26, 0.5)';
          ctx.beginPath();
          ctx.ellipse(px, py, rng.range(2.2, 5.2), rng.range(1.6, 3.6), rng.range(0, Math.PI), 0, Math.PI * 2);
          ctx.fill();
        } else if (pick < 0.84) {
          ctx.fillStyle = 'rgba(168, 85, 247, 0.2)';
          ctx.beginPath();
          ctx.arc(px, py, rng.range(1.2, 2.4), 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.strokeStyle = 'rgba(233, 213, 255, 0.16)';
          ctx.lineWidth = 0.9;
          ctx.beginPath();
          ctx.moveTo(px, py);
          ctx.lineTo(px + rng.range(-7, 7), py + rng.range(-7, 7));
          ctx.stroke();
        }
      } else {
        if (rng.next() < 0.62) {
          ctx.strokeStyle = rng.next() < 0.5 ? 'rgba(128, 150, 82, 0.4)' : 'rgba(65, 86, 46, 0.4)';
          ctx.lineWidth = 1.1;
          ctx.beginPath();
          ctx.moveTo(px, py);
          ctx.lineTo(px + rng.range(-2, 2), py - rng.range(3, 6));
          ctx.moveTo(px + 2, py + 1);
          ctx.lineTo(px + rng.range(1, 4.5), py - rng.range(2, 5));
          ctx.stroke();
        } else {
          ctx.fillStyle = 'rgba(115, 97, 68, 0.3)';
          ctx.beginPath();
          ctx.ellipse(px, py, rng.range(2, 5), rng.range(1.5, 3.5), rng.range(0, Math.PI), 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    // Center arena ring
    ctx.strokeStyle = 'rgba(255, 240, 198, 0.11)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(1600 * scale, 1600 * scale, 145 * scale, 0, Math.PI * 2);
    ctx.stroke();

    // Soft outer vignette
    const edgeGrad = ctx.createRadialGradient(cw / 2, ch / 2, cw * 0.38, cw / 2, ch / 2, cw * 0.72);
    edgeGrad.addColorStop(0, 'rgba(0,0,0,0)');
    edgeGrad.addColorStop(1, 'rgba(14, 11, 9, 0.44)');
    ctx.fillStyle = edgeGrad;
    ctx.fillRect(0, 0, cw, ch);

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
    const img = this.getTerrainCanvas();
    ctx.drawImage(img, 0, 0, size, size);

    ctx.strokeStyle = 'rgba(0,0,0,0.45)';
    ctx.lineWidth = 2;
    ctx.strokeRect(0, 0, size, size);

    this.minimapUrl = canvas.toDataURL('image/png');
    return this.minimapUrl;
  }
}
