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
  WORLD_CHUNK_PX,
  WORLD_CHUNK_SIZE,
  WORLD_MAX_CACHED_CHUNKS,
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
  chunkX: number;
  chunkY: number;
  canvas: HTMLCanvasElement;
  worldX: number; // center X
  worldY: number; // center Y
  worldWidth: number;
  worldHeight: number;
  lastUsedTick: number;
}

/**
 * Scalable Chunk-Streaming World Manager (16384x16384 world px = 8x8 = 64 chunks).
 * - Generates chunks LAZILY on demand with deterministic seeded noise.
 * - Keeps at most WORLD_MAX_CACHED_CHUNKS (24) chunk canvases resident (LRU eviction).
 * - Supports 8 distinct biomes (Green Meadows, Rotten Forest, Drylands, Rocky Highlands,
 *   Dark Hollows, Wetlands, Ancient Roots, Open Wilderness) + winding rivers, ponds, & elevation.
 */
export class MapManager {
  readonly tilesX = MAP_TILES_X;
  readonly tilesY = MAP_TILES_Y;
  readonly tileSize = TILE_SIZE;
  readonly width = MAP_WIDTH;
  readonly height = MAP_HEIGHT;
  readonly chunkSize = WORLD_CHUNK_SIZE; // 2048
  readonly chunkCols = Math.ceil(MAP_WIDTH / WORLD_CHUNK_SIZE); // 8
  readonly chunkRows = Math.ceil(MAP_HEIGHT / WORLD_CHUNK_SIZE); // 8

  private seed: number;
  private chunkCache = new Map<string, TerrainChunk>();
  private useTick = 1;
  private minimapUrl: string | null = null;
  private evictedKeys: string[] = [];

  constructor(seed = 4207) {
    this.seed = seed;
  }

  getSeed(): number {
    return this.seed;
  }

  regenerate(seed?: number): void {
    this.seed = seed ?? Math.floor(Math.random() * 100000) + 1;
    this.chunkCache.clear();
    this.evictedKeys = [];
    this.minimapUrl = null;
  }

  drainEvictedKeys(): string[] {
    if (this.evictedKeys.length === 0) return [];
    const copy = this.evictedKeys;
    this.evictedKeys = [];
    return copy;
  }

  getElevationAtWorld(wx: number, wy: number): number {
    const n = fbm2D(wx * 0.00024, wy * 0.00024, this.seed + 712, 3);
    const detail = fbm2D(wx * 0.001, wy * 0.001, this.seed + 911, 2) * 0.18;
    return clamp(n * 0.85 + detail, 0, 1);
  }

  isWaterAtWorld(wx: number, wy: number): boolean {
    // Keep all 4 HQ spawn plazas strictly dry
    const hqs = [PLAYER_HQ_POS, TERMITE_HQ_POS, FIRE_ANT_HQ_POS, SPIDER_HQ_POS];
    for (const hq of hqs) {
      if (Math.hypot(wx - hq.x, wy - hq.y) < 620) return false;
    }
    // Winding river running diagonally NW-W -> Center -> SE-E
    const riverOffset = (fbm2D(wx * 0.00022, wy * 0.00022, this.seed + 409, 3) - 0.5) * 2800;
    const dRiver = Math.abs(wx - wy + riverOffset);
    if (dRiver < 115) return true;
    // Small natural shallow ponds inside Wetlands
    const pondNoise = fbm2D(wx * 0.0006, wy * 0.0006, this.seed + 887, 2);
    return this.getBiomeAtWorld(wx, wy) === 'wetlands' && pondNoise > 0.72;
  }

  private sampleBiomeWeights(wx: number, wy: number): { id: BiomeId; weights: Record<BiomeId, number> } {
    const warp = (fbm2D(wx * 0.0002, wy * 0.0002, this.seed, 3) - 0.5) * 1650;
    const fine = (fbm2D(wx * 0.00065, wy * 0.00065, this.seed + 313, 2) - 0.5) * 520;
    const dCenter = Math.hypot(wx - MAP_CENTER.x, wy - MAP_CENTER.y) + warp * 0.35;

    const anchors: Array<{ id: BiomeId; x: number; y: number; radius: number }> = [
      { id: 'garden_soil', x: PLAYER_HQ_POS.x, y: PLAYER_HQ_POS.y, radius: 4200 },
      { id: 'rotting_wood', x: TERMITE_HQ_POS.x, y: TERMITE_HQ_POS.y, radius: 4400 },
      { id: 'dry_sand', x: FIRE_ANT_HQ_POS.x, y: FIRE_ANT_HQ_POS.y, radius: 4200 },
      { id: 'dark_hollows', x: SPIDER_HQ_POS.x, y: SPIDER_HQ_POS.y, radius: 4200 },
      // Rocky Highlands ridges (North-center, East-mid, West-mid)
      { id: 'rocky_highlands', x: 8192, y: 2400, radius: 2200 },
      { id: 'rocky_highlands', x: 13800, y: 8192, radius: 2100 },
      { id: 'rocky_highlands', x: 2600, y: 8192, radius: 1850 },
      // Wetlands (around winding river & southern basin)
      { id: 'wetlands', x: 8192, y: 13600, radius: 2300 },
      { id: 'wetlands', x: 5200, y: 5200, radius: 1750 },
      // Ancient Roots (protective grove corridors flanking center)
      { id: 'ancient_roots', x: 11200, y: 5600, radius: 1950 },
      { id: 'ancient_roots', x: 5200, y: 10900, radius: 1950 },
    ];

    const weights: Record<BiomeId, number> = {
      garden_soil: 0,
      rotting_wood: 0,
      dry_sand: 0,
      rocky_highlands: 0,
      dark_hollows: 0,
      wetlands: 0,
      ancient_roots: 0,
      neutral_grass: Math.max(0.001, Math.exp(-Math.max(0, dCenter - 2600) * 0.00055)),
    };

    let bestId: BiomeId = 'neutral_grass';
    let bestW = weights.neutral_grass;

    for (const a of anchors) {
      const d = Math.hypot(wx - a.x, wy - a.y) + warp * 0.45 + fine * 0.25;
      const w = Math.max(0, Math.exp(-Math.max(0, d - a.radius) * 0.00062));
      if (w > weights[a.id]) weights[a.id] = w;
      if (weights[a.id] > bestW) {
        bestW = weights[a.id];
        bestId = a.id;
      }
    }

    return { id: bestId, weights };
  }

  getBiomeAtWorld(worldX: number, worldY: number): BiomeId {
    return this.sampleBiomeWeights(clamp(worldX, 0, this.width), clamp(worldY, 0, this.height)).id;
  }

  getBiomeAtTile(tx: number, ty: number): BiomeId {
    return this.getBiomeAtWorld((tx + 0.5) * this.tileSize, (ty + 0.5) * this.tileSize);
  }

  clampToMap(x: number, y: number, padding = 20): { x: number; y: number } {
    return {
      x: clamp(x, padding, this.width - padding),
      y: clamp(y, padding, this.height - padding),
    };
  }

  getVisibleChunks(viewX: number, viewY: number, viewW: number, viewH: number): TerrainChunk[] {
    const pad = this.chunkSize * 0.5;
    const minCx = clamp(Math.floor((viewX - pad) / this.chunkSize), 0, this.chunkCols - 1);
    const maxCx = clamp(Math.floor((viewX + viewW + pad) / this.chunkSize), 0, this.chunkCols - 1);
    const minCy = clamp(Math.floor((viewY - pad) / this.chunkSize), 0, this.chunkRows - 1);
    const maxCy = clamp(Math.floor((viewY + viewH + pad) / this.chunkSize), 0, this.chunkRows - 1);

    const out: TerrainChunk[] = [];
    for (let cy = minCy; cy <= maxCy; cy++) {
      for (let cx = minCx; cx <= maxCx; cx++) {
        out.push(this.getOrBuildChunk(cx, cy));
      }
    }
    return out;
  }

  getCachedChunkCount(): number {
    return this.chunkCache.size;
  }

  private getOrBuildChunk(cx: number, cy: number): TerrainChunk {
    const key = `terra_c_${this.seed}_${cx}_${cy}`;
    const existing = this.chunkCache.get(key);
    if (existing) {
      existing.lastUsedTick = ++this.useTick;
      return existing;
    }

    // Evict LRU chunk if cache exceeds memory budget
    if (this.chunkCache.size >= WORLD_MAX_CACHED_CHUNKS) {
      let oldestKey: string | null = null;
      let oldestTick = Infinity;
      for (const [k, ch] of this.chunkCache) {
        if (ch.lastUsedTick < oldestTick) {
          oldestTick = ch.lastUsedTick;
          oldestKey = k;
        }
      }
      if (oldestKey) {
        this.chunkCache.delete(oldestKey);
        this.evictedKeys.push(oldestKey);
      }
    }

    const chunk = this.buildChunkCanvas(cx, cy, key);
    this.chunkCache.set(key, chunk);
    return chunk;
  }

  private buildChunkCanvas(cx: number, cy: number, key: string): TerrainChunk {
    const ox = cx * this.chunkSize;
    const oy = cy * this.chunkSize;
    const chunkPx = WORLD_CHUNK_PX; // 512
    const blendRes = 128; // smooth domain-warped pixel blend upscaled 4x

    const canvas = document.createElement('canvas');
    canvas.width = chunkPx;
    canvas.height = chunkPx;
    const ctx = canvas.getContext('2d')!;
    const scale = chunkPx / this.chunkSize;
    const rng = new SeededRandom(this.seed + cx * 7919 + cy * 3571);

    const biomeKeys = Object.keys(BIOMES) as BiomeId[];
    const biomeRGB = {} as Record<BiomeId, [number, number, number]>;
    for (const k of biomeKeys) biomeRGB[k] = hexToRgb(BIOMES[k].palette.base);

    const bCanvas = document.createElement('canvas');
    bCanvas.width = blendRes;
    bCanvas.height = blendRes;
    const bCtx = bCanvas.getContext('2d')!;
    const imgData = bCtx.createImageData(blendRes, blendRes);
    const data = imgData.data;

    for (let py = 0; py < blendRes; py++) {
      const wy = oy + (py / (blendRes - 1)) * this.chunkSize;
      for (let px = 0; px < blendRes; px++) {
        const wx = ox + (px / (blendRes - 1)) * this.chunkSize;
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
        const elev = this.getElevationAtWorld(wx, wy);
        // Directional 2.5D NW relief hillshading from finite-difference height gradient
        const gradX = this.getElevationAtWorld(wx + 48, wy) - this.getElevationAtWorld(wx - 48, wy);
        const gradY = this.getElevationAtWorld(wx, wy + 48) - this.getElevationAtWorld(wx, wy - 48);
        const hillShade = clamp((-gradX * 0.72 - gradY * 0.72) * 210, -24, 24);
        const contour = Math.sin(elev * Math.PI * 10) * 3.5;
        const shade = (elev - 0.5) * 34 + hillShade + contour;
        const mott = (fbm2D(wx * 0.0022, wy * 0.0022, this.seed + 77, 2) - 0.5) * 22;

        let rr = r * inv + mott + shade;
        let gg = g * inv + mott + shade;
        let bb = b * inv + mott + shade;

        // Subtle warm organic pathways radiating across major HQ approach lanes
        const pathWave = Math.sin((wx + wy) * 0.0012 + fbm2D(wx * 0.00035, wy * 0.00035, this.seed + 521, 2) * 4.5);
        if (Math.abs(wx + wy - 16384 + pathWave * 950) < 76) {
          rr = rr * 0.78 + 148 * 0.22;
          gg = gg * 0.78 + 122 * 0.22;
          bb = bb * 0.78 + 86 * 0.22;
        }

        // Rivers & shallow Wetland ponds with damp sandy banks, turquoise shallows & foam edge
        if (this.isWaterAtWorld(wx, wy)) {
          const edge =
            !this.isWaterAtWorld(wx - 34, wy) ||
            !this.isWaterAtWorld(wx + 34, wy) ||
            !this.isWaterAtWorld(wx, wy - 34) ||
            !this.isWaterAtWorld(wx, wy + 34);
          if (edge) {
            // Shallow turquoise shoreline with soft foam highlight
            rr = 112 + elev * 20;
            gg = 178 + elev * 26;
            bb = 196 + elev * 22;
          } else {
            // Deep cerulean-teal river core
            rr = 28 + elev * 22;
            gg = 88 + elev * 34;
            bb = 128 + elev * 32;
          }
        } else {
          const nearBank =
            this.isWaterAtWorld(wx - 46, wy) ||
            this.isWaterAtWorld(wx + 46, wy) ||
            this.isWaterAtWorld(wx, wy - 46) ||
            this.isWaterAtWorld(wx, wy + 46);
          if (nearBank) {
            // Damp warm sandy-mud riverbank transition (2.5D depth collar)
            rr = rr * 0.55 + 142 * 0.45;
            gg = gg * 0.55 + 114 * 0.45;
            bb = bb * 0.55 + 78 * 0.45;
          }
        }

        const di = (py * blendRes + px) * 4;
        data[di] = clamp(Math.round(rr), 0, 255);
        data[di + 1] = clamp(Math.round(gg), 0, 255);
        data[di + 2] = clamp(Math.round(bb), 0, 255);
        data[di + 3] = 255;
      }
    }
    bCtx.putImageData(imgData, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(bCanvas, 0, 0, chunkPx, chunkPx);

    // Rich 2.5D biome-specific environmental surface details inside chunk (with subtle AO shadows)
    for (let i = 0; i < 760; i++) {
      const wx = ox + rng.range(8, this.chunkSize - 8);
      const wy = oy + rng.range(8, this.chunkSize - 8);
      if (this.isWaterAtWorld(wx, wy)) {
        // Layered water ripple shimmer
        ctx.strokeStyle = i % 3 === 0 ? 'rgba(224, 242, 254, 0.36)' : 'rgba(125, 211, 252, 0.24)';
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.arc((wx - ox) * scale, (wy - oy) * scale, rng.range(2.5, 6.5), 0.15, Math.PI - 0.15);
        ctx.stroke();
        continue;
      }
      const biomeId = this.getBiomeAtWorld(wx, wy);
      const px = (wx - ox) * scale;
      const py = (wy - oy) * scale;

      if (biomeId === 'garden_soil' || biomeId === 'neutral_grass') {
        const rv = rng.next();
        if (rv < 0.44) {
          // Grounded multi-blade grass tuft + tiny AO base
          ctx.fillStyle = 'rgba(22, 32, 14, 0.28)';
          ctx.fillRect(px - 2, py, 5, 2);
          ctx.strokeStyle = rng.next() < 0.5 ? 'rgba(134, 172, 74, 0.56)' : 'rgba(58, 82, 34, 0.52)';
          ctx.lineWidth = 1.1;
          ctx.beginPath();
          ctx.moveTo(px - 1, py + 1);
          ctx.lineTo(px - 3, py - rng.range(3, 5.5));
          ctx.moveTo(px + 1, py + 1);
          ctx.lineTo(px + 2.5, py - rng.range(2.8, 5));
          ctx.stroke();
        } else if (rv < 0.62) {
          // Tiny wildflower cluster
          ctx.fillStyle = rng.next() < 0.5 ? 'rgba(254, 240, 138, 0.72)' : 'rgba(249, 168, 212, 0.62)';
          ctx.fillRect(Math.round(px), Math.round(py), 2, 2);
          ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
          ctx.fillRect(Math.round(px + 2), Math.round(py - 1), 1.5, 1.5);
        } else if (rv < 0.74) {
          // 2.5D pebble with NW highlight & SE shadow
          ctx.fillStyle = 'rgba(20, 16, 12, 0.34)';
          ctx.beginPath();
          ctx.ellipse(px + 1.2, py + 1.2, 2.8, 2.0, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = 'rgba(148, 158, 132, 0.6)';
          ctx.beginPath();
          ctx.ellipse(px, py, 2.6, 1.8, 0, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (biomeId === 'rotting_wood') {
        if (rng.next() < 0.75) {
          ctx.strokeStyle = rng.next() < 0.5 ? 'rgba(116, 80, 62, 0.44)' : 'rgba(34, 20, 16, 0.52)';
          ctx.lineWidth = 1.6;
          const a = rng.range(-0.6, 0.6);
          ctx.beginPath();
          ctx.moveTo(px, py);
          ctx.lineTo(px + Math.cos(a) * rng.range(5, 12), py + Math.sin(a) * rng.range(5, 12));
          ctx.stroke();
        } else {
          // Amber fallen leaf fleck
          ctx.fillStyle = 'rgba(180, 102, 48, 0.42)';
          ctx.beginPath();
          ctx.ellipse(px, py, 3, 1.6, rng.range(0, Math.PI), 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (biomeId === 'rocky_highlands') {
        // 2.5D beveled highland stone fragment
        const rw = Math.round(rng.range(2.5, 6));
        const rh = Math.round(rng.range(2, 4.5));
        ctx.fillStyle = 'rgba(18, 22, 28, 0.42)';
        ctx.fillRect(Math.round(px + 1), Math.round(py + 1.5), rw, rh);
        ctx.fillStyle = rng.next() < 0.5 ? 'rgba(148, 163, 184, 0.56)' : 'rgba(71, 85, 105, 0.58)';
        ctx.fillRect(Math.round(px), Math.round(py), rw, rh);
        ctx.fillStyle = 'rgba(226, 232, 240, 0.35)';
        ctx.fillRect(Math.round(px), Math.round(py), Math.max(1, rw - 1), 1);
      } else if (biomeId === 'wetlands') {
        ctx.fillStyle = rng.next() < 0.55 ? 'rgba(56, 189, 248, 0.2)' : 'rgba(74, 222, 128, 0.34)';
        ctx.beginPath();
        ctx.ellipse(px, py, rng.range(2.5, 5.8), rng.range(1.4, 3.2), 0, 0, Math.PI * 2);
        ctx.fill();
      } else if (biomeId === 'ancient_roots') {
        ctx.strokeStyle = 'rgba(28, 18, 12, 0.38)';
        ctx.lineWidth = 3.2;
        const a = rng.range(0, Math.PI);
        const len = rng.range(7, 18);
        ctx.beginPath();
        ctx.moveTo(px + 1, py + 1.5);
        ctx.lineTo(px + 1 + Math.cos(a) * len, py + 1.5 + Math.sin(a) * len);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(136, 98, 62, 0.52)';
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(px + Math.cos(a) * len, py + Math.sin(a) * len);
        ctx.stroke();
      } else if (biomeId === 'dark_hollows') {
        ctx.fillStyle = rng.next() < 0.38 ? 'rgba(192, 132, 252, 0.3)' : 'rgba(18, 12, 26, 0.5)';
        ctx.beginPath();
        ctx.arc(px, py, rng.range(1.2, 2.8), 0, Math.PI * 2);
        ctx.fill();
      } else {
        // dry_sand ripple ridges
        ctx.strokeStyle = 'rgba(218, 178, 118, 0.38)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(px, py, rng.range(3.5, 9), -0.4, 0.9);
        ctx.stroke();
      }
    }

    return {
      key,
      chunkX: cx,
      chunkY: cy,
      canvas,
      worldX: ox + this.chunkSize / 2,
      worldY: oy + this.chunkSize / 2,
      worldWidth: this.chunkSize,
      worldHeight: this.chunkSize,
      lastUsedTick: ++this.useTick,
    };
  }

  getMinimapTerrainDataUrl(): string {
    if (this.minimapUrl) return this.minimapUrl;

    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    const imgData = ctx.createImageData(size, size);
    const data = imgData.data;

    const biomeRGB = {} as Record<BiomeId, [number, number, number]>;
    for (const k of Object.keys(BIOMES) as BiomeId[]) {
      biomeRGB[k] = hexToRgb(BIOMES[k].minimapColor);
    }

    for (let py = 0; py < size; py++) {
      const wy = (py / (size - 1)) * this.height;
      for (let px = 0; px < size; px++) {
        const wx = (px / (size - 1)) * this.width;
        const di = (py * size + px) * 4;
        if (this.isWaterAtWorld(wx, wy)) {
          data[di] = 42;
          data[di + 1] = 112;
          data[di + 2] = 152;
        } else {
          const b = biomeRGB[this.getBiomeAtWorld(wx, wy)];
          const e = (this.getElevationAtWorld(wx, wy) - 0.5) * 24;
          data[di] = clamp(Math.round(b[0] + e), 0, 255);
          data[di + 1] = clamp(Math.round(b[1] + e), 0, 255);
          data[di + 2] = clamp(Math.round(b[2] + e), 0, 255);
        }
        data[di + 3] = 255;
      }
    }
    ctx.putImageData(imgData, 0, 0);
    this.minimapUrl = canvas.toDataURL('image/png');
    return this.minimapUrl;
  }
}
