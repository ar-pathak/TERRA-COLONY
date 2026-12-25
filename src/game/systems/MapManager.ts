import { BIOMES } from '../../config/biomes';
import {
  FIRE_ANT_HQ_POS,
  MAP_CENTER,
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

export interface TerrainChunk {
  key: string;
  canvas: HTMLCanvasElement;
  worldX: number; // center X
  worldY: number; // center Y
  worldWidth: number;
  worldHeight: number;
}

/**
 * Manages the 8192x8192 (256x256 tiles) pixel-blended world terrain across
 * 4 seamless quadrant chunk textures (each 1024x1024 covering 4096x4096 world px)
 * so WebGL never hits GPU max-texture-size limits on laptops or mobile.
 */
export class MapManager {
  readonly tilesX = MAP_TILES_X;
  readonly tilesY = MAP_TILES_Y;
  readonly tileSize = TILE_SIZE;
  readonly width = MAP_WIDTH;
  readonly height = MAP_HEIGHT;

  private biomeGrid: BiomeId[] = new Array<BiomeId>(MAP_TILES_X * MAP_TILES_Y);
  private seed: number;
  private chunks: TerrainChunk[] | null = null;
  private minimapUrl: string | null = null;

  constructor(seed = 4207) {
    this.seed = seed;
    this.generateBiomeGrid();
  }

  regenerate(seed?: number): void {
    this.seed = seed ?? Math.floor(Math.random() * 100000) + 1;
    this.chunks = null;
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
    const warp = (fbm2D(tx * 0.026, ty * 0.026, this.seed, 3) - 0.5) * 34;
    const fine = (fbm2D(tx * 0.068, ty * 0.068, this.seed + 313, 2) - 0.5) * 11;
    const midTx = this.tilesX / 2; // 128
    const midTy = this.tilesY / 2; // 128

    const dCenter = Math.hypot(tx - midTx, ty - midTy) + warp * 0.45;
    const anchors: Array<{ id: BiomeId; tx: number; ty: number; radius: number }> = [
      { id: 'garden_soil', tx: PLAYER_HQ_POS.x / this.tileSize, ty: PLAYER_HQ_POS.y / this.tileSize, radius: 74 },
      { id: 'rotting_wood', tx: TERMITE_HQ_POS.x / this.tileSize, ty: TERMITE_HQ_POS.y / this.tileSize, radius: 76 },
      { id: 'dry_sand', tx: FIRE_ANT_HQ_POS.x / this.tileSize, ty: FIRE_ANT_HQ_POS.y / this.tileSize, radius: 74 },
      { id: 'dark_hollows', tx: SPIDER_HQ_POS.x / this.tileSize, ty: SPIDER_HQ_POS.y / this.tileSize, radius: 74 },
      // 5th major biome: Rocky Highlands (mineral-rich northern & eastern-mid highland ridges)
      { id: 'rocky_highlands', tx: 128, ty: 44, radius: 42 },
      { id: 'rocky_highlands', tx: 210, ty: 128, radius: 38 },
      { id: 'rocky_highlands', tx: 46, ty: 130, radius: 32 },
    ];

    const weights: Record<BiomeId, number> = {
      garden_soil: 0,
      rotting_wood: 0,
      dry_sand: 0,
      rocky_highlands: 0,
      dark_hollows: 0,
      neutral_grass: Math.max(0.001, Math.exp(-Math.max(0, dCenter - 52) * 0.095)),
    };

    let bestId: BiomeId = 'neutral_grass';
    let bestW = weights.neutral_grass;

    for (const a of anchors) {
      const d = Math.hypot(tx - a.tx, ty - a.ty) + warp * 0.45 + fine * 0.28;
      const w = Math.max(0, Math.exp(-Math.max(0, d - a.radius) * 0.1));
      if (w > weights[a.id]) weights[a.id] = w;
      if (weights[a.id] > bestW) {
        bestW = weights[a.id];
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

  getTerrainChunks(): TerrainChunk[] {
    if (this.chunks) return this.chunks;

    const halfW = this.width / 2; // 3200
    const halfH = this.height / 2; // 3200
    const chunkPx = 1024;
    const blendRes = 256; // 256x256 smooth pixel blend per quadrant upscaled to 1024x1024

    const biomeRGB: Record<BiomeId, [number, number, number]> = {
      garden_soil: hexToRgb(BIOMES.garden_soil.palette.base),
      rotting_wood: hexToRgb(BIOMES.rotting_wood.palette.base),
      dry_sand: hexToRgb(BIOMES.dry_sand.palette.base),
      rocky_highlands: hexToRgb(BIOMES.rocky_highlands.palette.base),
      dark_hollows: hexToRgb(BIOMES.dark_hollows.palette.base),
      neutral_grass: hexToRgb(BIOMES.neutral_grass.palette.base),
    };
    const biomeKeys: BiomeId[] = ['garden_soil', 'rotting_wood', 'dry_sand', 'rocky_highlands', 'dark_hollows', 'neutral_grass'];

    const quadrants = [
      { idx: 0, ox: 0, oy: 0 },
      { idx: 1, ox: halfW, oy: 0 },
      { idx: 2, ox: 0, oy: halfH },
      { idx: 3, ox: halfW, oy: halfH },
    ];

    this.chunks = quadrants.map((q) => {
      const canvas = document.createElement('canvas');
      canvas.width = chunkPx;
      canvas.height = chunkPx;
      const ctx = canvas.getContext('2d')!;
      const scale = chunkPx / halfW;
      const rng = new SeededRandom(this.seed + 991 + q.idx * 733);

      // 1. Seamless per-pixel biome blending (continuous world coords across quadrant edges!)
      const bCanvas = document.createElement('canvas');
      bCanvas.width = blendRes;
      bCanvas.height = blendRes;
      const bCtx = bCanvas.getContext('2d')!;
      const imgData = bCtx.createImageData(blendRes, blendRes);
      const data = imgData.data;

      for (let py = 0; py < blendRes; py++) {
        const wy = q.oy + (py / (blendRes - 1)) * halfH;
        for (let px = 0; px < blendRes; px++) {
          const wx = q.ox + (px / (blendRes - 1)) * halfW;
          const { weights } = this.sampleBiomeWeights(wx, wy);

          let sumW = 0;
          let r = 0;
          let g = 0;
          let b = 0;
          for (const k of biomeKeys) {
            const w = weights[k] ** 2.2;
            if (w <= 0.0001) continue;
            sumW += w;
            r += biomeRGB[k][0] * w;
            g += biomeRGB[k][1] * w;
            b += biomeRGB[k][2] * w;
          }
          const inv = sumW > 0 ? 1 / sumW : 1;
          const mott = (fbm2D(wx * 0.006, wy * 0.006, this.seed + 77, 2) - 0.5) * 22;
          const di = (py * blendRes + px) * 4;
          data[di] = clamp(Math.round(r * inv + mott), 0, 255);
          data[di + 1] = clamp(Math.round(g * inv + mott), 0, 255);
          data[di + 2] = clamp(Math.round(b * inv + mott), 0, 255);
          data[di + 3] = 255;
        }
      }
      bCtx.putImageData(imgData, 0, 0);
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(bCanvas, 0, 0, chunkPx, chunkPx);

      // 2. Dirt road spoke connecting each corner HQ to the center Contested Borderlands
      const cornerPos = [FIRE_ANT_HQ_POS, TERMITE_HQ_POS, PLAYER_HQ_POS, SPIDER_HQ_POS][q.idx];
      ctx.save();
      ctx.lineCap = 'round';
      ctx.strokeStyle = 'rgba(84, 65, 44, 0.16)';
      ctx.lineWidth = 28;
      ctx.beginPath();
      ctx.moveTo((cornerPos.x - q.ox) * scale, (cornerPos.y - q.oy) * scale);
      ctx.lineTo((MAP_CENTER.x - q.ox) * scale, (MAP_CENTER.y - q.oy) * scale);
      ctx.stroke();
      ctx.restore();

      // 3. Biome-specific micro details inside this chunk
      for (let i = 0; i < 1900; i++) {
        const wx = q.ox + rng.range(12, halfW - 12);
        const wy = q.oy + rng.range(12, halfH - 12);
        const biomeId = this.getBiomeAtWorld(wx, wy);
        const px = (wx - q.ox) * scale;
        const py = (wy - q.oy) * scale;

        if (biomeId === 'garden_soil') {
          const rVal = rng.next();
          if (rVal < 0.45) {
            ctx.strokeStyle = rng.next() < 0.5 ? 'rgba(134, 172, 74, 0.45)' : 'rgba(66, 92, 38, 0.48)';
            ctx.lineWidth = 1.0;
            ctx.beginPath();
            ctx.moveTo(px, py);
            ctx.lineTo(px + rng.range(-1.8, 1.8), py - rng.range(3, 5.5));
            ctx.stroke();
          } else if (rVal < 0.62) {
            // Tiny wild meadow flower dots
            ctx.fillStyle = rng.next() < 0.5 ? 'rgba(254, 240, 138, 0.68)' : 'rgba(249, 168, 212, 0.56)';
            ctx.fillRect(Math.round(px), Math.round(py), 2, 2);
          } else {
            ctx.fillStyle = 'rgba(72, 54, 34, 0.32)';
            ctx.fillRect(Math.round(px), Math.round(py), 2, 2);
          }
        } else if (biomeId === 'rotting_wood') {
          if (rng.next() < 0.54) {
            ctx.strokeStyle = rng.next() < 0.5 ? 'rgba(112, 78, 62, 0.36)' : 'rgba(34, 20, 16, 0.46)';
            ctx.lineWidth = rng.range(0.9, 1.8);
            const a = rng.range(-0.55, 0.55);
            const len = rng.range(4, 11);
            ctx.beginPath();
            ctx.moveTo(px, py);
            ctx.lineTo(px + Math.cos(a) * len, py + Math.sin(a) * len);
            ctx.stroke();
          } else {
            // Fallen leaf & pale fungus specks
            ctx.fillStyle = rng.next() < 0.65 ? 'rgba(180, 92, 42, 0.34)' : 'rgba(216, 180, 254, 0.32)';
            ctx.beginPath();
            ctx.arc(px, py, rng.range(1.1, 2.2), 0, Math.PI * 2);
            ctx.fill();
          }
        } else if (biomeId === 'rocky_highlands') {
          if (rng.next() < 0.6) {
            // Crisp angular stone / clay flecks
            ctx.fillStyle = rng.next() < 0.5 ? 'rgba(148, 163, 184, 0.42)' : 'rgba(51, 65, 85, 0.5)';
            ctx.fillRect(Math.round(px), Math.round(py), Math.round(rng.range(2, 5)), Math.round(rng.range(1.5, 4)));
          } else {
            // Mineral & clay veins
            ctx.fillStyle = rng.next() < 0.5 ? 'rgba(194, 132, 86, 0.34)' : 'rgba(226, 232, 240, 0.28)';
            ctx.fillRect(Math.round(px), Math.round(py), 2, 2);
          }
        } else if (biomeId === 'dry_sand') {
          if (rng.next() < 0.54) {
            ctx.strokeStyle = 'rgba(218, 178, 118, 0.28)';
            ctx.lineWidth = 1.0;
            ctx.beginPath();
            ctx.arc(px, py, rng.range(4, 10), -0.4, 0.9);
            ctx.stroke();
          } else {
            ctx.fillStyle = 'rgba(156, 112, 70, 0.4)';
            ctx.beginPath();
            ctx.ellipse(px, py, rng.range(1.5, 3.2), rng.range(1, 2.2), rng.range(0, Math.PI), 0, Math.PI * 2);
            ctx.fill();
          }
        } else if (biomeId === 'dark_hollows') {
          if (rng.next() < 0.55) {
            ctx.fillStyle = rng.next() < 0.5 ? 'rgba(72, 58, 92, 0.38)' : 'rgba(18, 12, 26, 0.46)';
            ctx.beginPath();
            ctx.ellipse(px, py, rng.range(1.8, 4), rng.range(1.2, 2.8), rng.range(0, Math.PI), 0, Math.PI * 2);
            ctx.fill();
          } else {
            ctx.fillStyle = 'rgba(168, 85, 247, 0.2)';
            ctx.beginPath();
            ctx.arc(px, py, rng.range(0.9, 1.9), 0, Math.PI * 2);
            ctx.fill();
          }
        } else {
          if (rng.next() < 0.62) {
            ctx.strokeStyle = rng.next() < 0.5 ? 'rgba(128, 150, 82, 0.38)' : 'rgba(65, 86, 46, 0.38)';
            ctx.lineWidth = 0.9;
            ctx.beginPath();
            ctx.moveTo(px, py);
            ctx.lineTo(px + rng.range(-1.6, 1.6), py - rng.range(2.5, 5));
            ctx.stroke();
          } else {
            ctx.fillStyle = 'rgba(115, 97, 68, 0.26)';
            ctx.beginPath();
            ctx.ellipse(px, py, rng.range(1.6, 3.8), rng.range(1.1, 2.6), rng.range(0, Math.PI), 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }

      // Faint arena circle centered on MAP_CENTER (4096, 4096)
      const cx = (MAP_CENTER.x - q.ox) * scale;
      const cy = (MAP_CENTER.y - q.oy) * scale;
      ctx.strokeStyle = 'rgba(255, 240, 198, 0.14)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(cx, cy, 240 * scale, 0, Math.PI * 2);
      ctx.stroke();

      return {
        key: `terra_chunk_${q.idx}`,
        canvas,
        worldX: q.ox + halfW / 2,
        worldY: q.oy + halfH / 2,
        worldWidth: halfW,
        worldHeight: halfH,
      };
    });

    return this.chunks;
  }

  getMinimapTerrainDataUrl(): string {
    if (this.minimapUrl) return this.minimapUrl;

    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    const chunks = this.getTerrainChunks();
    const half = size / 2;

    ctx.drawImage(chunks[0].canvas, 0, 0, half, half);
    ctx.drawImage(chunks[1].canvas, half, 0, half, half);
    ctx.drawImage(chunks[2].canvas, 0, half, half, half);
    ctx.drawImage(chunks[3].canvas, half, half, half, half);

    this.minimapUrl = canvas.toDataURL('image/png');
    return this.minimapUrl;
  }
}
