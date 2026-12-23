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

/**
 * Owns the 100x100 tile map (3200x3200px), 4-corner organic biome regions +
 * contested neutral center meadow, painterly terrain canvas cache, and minimap URL.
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
    const anchors: Array<{ id: BiomeId; tx: number; ty: number }> = [
      { id: 'garden_soil', tx: PLAYER_HQ_POS.x / this.tileSize, ty: PLAYER_HQ_POS.y / this.tileSize },
      { id: 'rotting_wood', tx: TERMITE_HQ_POS.x / this.tileSize, ty: TERMITE_HQ_POS.y / this.tileSize },
      { id: 'dry_sand', tx: FIRE_ANT_HQ_POS.x / this.tileSize, ty: FIRE_ANT_HQ_POS.y / this.tileSize },
      { id: 'dark_hollows', tx: SPIDER_HQ_POS.x / this.tileSize, ty: SPIDER_HQ_POS.y / this.tileSize },
    ];

    const centerX = this.tilesX * 0.5;
    const centerY = this.tilesY * 0.5;

    for (let ty = 0; ty < this.tilesY; ty++) {
      for (let tx = 0; tx < this.tilesX; tx++) {
        const warp = (fbm2D(tx * 0.06, ty * 0.06, this.seed, 4) - 0.5) * 14;
        const fine = (fbm2D(tx * 0.14, ty * 0.14, this.seed + 313, 2) - 0.5) * 5;
        const distToCenter = Math.hypot(tx - centerX, ty - centerY) + warp * 0.45;

        // Open contested neutral meadow in the center & cross-lanes
        if (distToCenter < 22) {
          this.biomeGrid[ty * this.tilesX + tx] = 'neutral_grass';
          continue;
        }

        let best: BiomeId = 'neutral_grass';
        let bestDist = Infinity;
        for (const a of anchors) {
          const d = Math.hypot(tx - a.tx, ty - a.ty) + warp * 0.48 + fine * 0.3;
          if (d < bestDist) {
            bestDist = d;
            best = a.id;
          }
        }

        // Keep wide neutral dirt/grass borders between opposing corner territories
        if (bestDist > 37) {
          best = 'neutral_grass';
        }
        this.biomeGrid[ty * this.tilesX + tx] = best;
      }
    }
  }

  getTerrainCanvas(): HTMLCanvasElement {
    if (this.terrainCanvas) return this.terrainCanvas;

    const scale = 0.5; // 1600x1600 scaled 2x -> silky & fast
    const cw = this.width * scale;
    const ch = this.height * scale;
    const tilePx = this.tileSize * scale;

    const canvas = document.createElement('canvas');
    canvas.width = cw;
    canvas.height = ch;
    const ctx = canvas.getContext('2d')!;
    const rng = new SeededRandom(this.seed + 991);

    // Base fill
    for (let ty = 0; ty < this.tilesY; ty++) {
      for (let tx = 0; tx < this.tilesX; tx++) {
        const biomeId = this.getBiomeAtTile(tx, ty);
        ctx.fillStyle = BIOMES[biomeId].palette.base;
        ctx.fillRect(tx * tilePx, ty * tilePx, tilePx + 0.8, tilePx + 0.8);
      }
    }

    // Soft feathered biome-border blending (eliminates blocky corners & dark scallops)
    for (let ty = 0; ty < this.tilesY; ty++) {
      for (let tx = 0; tx < this.tilesX; tx++) {
        const biomeId = this.getBiomeAtTile(tx, ty);
        const rightId = tx < this.tilesX - 1 ? this.getBiomeAtTile(tx + 1, ty) : biomeId;
        const downId = ty < this.tilesY - 1 ? this.getBiomeAtTile(tx, ty + 1) : biomeId;
        if (rightId !== biomeId || downId !== biomeId) {
          const cx = (tx + 0.5) * tilePx;
          const cy = (ty + 0.5) * tilePx;
          const rad = tilePx * 2.1;
          const grad = ctx.createRadialGradient(cx, cy, tilePx * 0.25, cx, cy, rad);
          grad.addColorStop(0, BIOMES[biomeId].palette.mid);
          grad.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.globalAlpha = 0.55;
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(cx, cy, rad, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
    ctx.globalAlpha = 1;

    // Painterly organic mottling across all 4 biomes
    for (let i = 0; i < 720; i++) {
      const wx = rng.range(0, this.width);
      const wy = rng.range(0, this.height);
      const def = BIOMES[this.getBiomeAtWorld(wx, wy)];
      const px = wx * scale;
      const py = wy * scale;
      const r = rng.range(26, 86);
      const grad = ctx.createRadialGradient(px, py, r * 0.1, px, py, r);
      grad.addColorStop(0, rng.next() < 0.52 ? def.palette.mid : def.palette.dark);
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.globalAlpha = 0.28;
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Subtle dirt spokes linking all 4 corners to the contested center arena
    const spokes = [PLAYER_HQ_POS, TERMITE_HQ_POS, FIRE_ANT_HQ_POS, SPIDER_HQ_POS];
    ctx.save();
    ctx.lineCap = 'round';
    for (const sp of spokes) {
      ctx.strokeStyle = 'rgba(84, 65, 44, 0.18)';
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

    // Rich biome-specific micro details
    for (let i = 0; i < 4600; i++) {
      const wx = rng.range(16, this.width - 16);
      const wy = rng.range(16, this.height - 16);
      const biomeId = this.getBiomeAtWorld(wx, wy);
      const px = wx * scale;
      const py = wy * scale;

      if (biomeId === 'garden_soil') {
        const pick = rng.next();
        if (pick < 0.52) {
          ctx.fillStyle = rng.next() < 0.5 ? 'rgba(130, 102, 72, 0.42)' : 'rgba(54, 38, 25, 0.46)';
          ctx.beginPath();
          ctx.ellipse(px, py, rng.range(1.2, 3.2), rng.range(1.0, 2.2), rng.range(0, Math.PI), 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillStyle = 'rgba(112, 140, 72, 0.36)';
          ctx.fillRect(px, py, 2.2, 2.2);
          ctx.fillRect(px + 2.4, py - 1.4, 2, 2);
        }
      } else if (biomeId === 'rotting_wood') {
        const pick = rng.next();
        if (pick < 0.56) {
          ctx.strokeStyle = rng.next() < 0.5 ? 'rgba(112, 78, 62, 0.34)' : 'rgba(34, 20, 16, 0.48)';
          ctx.lineWidth = rng.range(1, 2.2);
          const angle = rng.range(-0.45, 0.45);
          const len = rng.range(5, 14);
          ctx.beginPath();
          ctx.moveTo(px, py);
          ctx.lineTo(px + Math.cos(angle) * len, py + Math.sin(angle) * len);
          ctx.stroke();
        } else {
          ctx.fillStyle = 'rgba(186, 152, 114, 0.3)';
          ctx.beginPath();
          ctx.arc(px, py, rng.range(1.2, 2.6), 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (biomeId === 'dry_sand') {
        const pick = rng.next();
        if (pick < 0.55) {
          // Wind-blown sand ripple
          ctx.strokeStyle = 'rgba(218, 178, 118, 0.32)';
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.arc(px, py, rng.range(6, 13), -0.4, 0.9);
          ctx.stroke();
        } else if (pick < 0.85) {
          // Sun-baked shale pebble
          ctx.fillStyle = rng.next() < 0.5 ? 'rgba(166, 122, 80, 0.48)' : 'rgba(110, 74, 42, 0.42)';
          ctx.beginPath();
          ctx.ellipse(px, py, rng.range(2, 4.5), rng.range(1.4, 3), rng.range(0, Math.PI), 0, Math.PI * 2);
          ctx.fill();
        } else {
          // Dry tuft
          ctx.fillStyle = 'rgba(212, 162, 82, 0.35)';
          ctx.fillRect(px, py, 2.5, 1.5);
        }
      } else if (biomeId === 'dark_hollows') {
        const pick = rng.next();
        if (pick < 0.5) {
          // Damp stone / dark leaf shadow
          ctx.fillStyle = rng.next() < 0.5 ? 'rgba(72, 58, 92, 0.42)' : 'rgba(18, 12, 26, 0.55)';
          ctx.beginPath();
          ctx.ellipse(px, py, rng.range(2.2, 5.2), rng.range(1.6, 3.6), rng.range(0, Math.PI), 0, Math.PI * 2);
          ctx.fill();
        } else if (pick < 0.82) {
          // Subtle bioluminescent spore / moss fleck
          ctx.fillStyle = 'rgba(168, 85, 247, 0.2)';
          ctx.beginPath();
          ctx.arc(px, py, rng.range(1.2, 2.4), 0, Math.PI * 2);
          ctx.fill();
        } else {
          // Stray silk thread
          ctx.strokeStyle = 'rgba(233, 213, 255, 0.16)';
          ctx.lineWidth = 0.9;
          ctx.beginPath();
          ctx.moveTo(px, py);
          ctx.lineTo(px + rng.range(-7, 7), py + rng.range(-7, 7));
          ctx.stroke();
        }
      } else {
        const pick = rng.next();
        if (pick < 0.62) {
          ctx.strokeStyle = rng.next() < 0.5 ? 'rgba(128, 150, 82, 0.42)' : 'rgba(65, 86, 46, 0.42)';
          ctx.lineWidth = 1.1;
          ctx.beginPath();
          ctx.moveTo(px, py);
          ctx.lineTo(px + rng.range(-2, 2), py - rng.range(3, 6));
          ctx.moveTo(px + 2, py + 1);
          ctx.lineTo(px + rng.range(1, 4.5), py - rng.range(2, 5));
          ctx.stroke();
        } else {
          ctx.fillStyle = 'rgba(115, 97, 68, 0.34)';
          ctx.beginPath();
          ctx.ellipse(px, py, rng.range(2, 5), rng.range(1.5, 3.5), rng.range(0, Math.PI), 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    // Center arena subtle ring marking
    ctx.strokeStyle = 'rgba(255, 240, 198, 0.1)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(1600 * scale, 1600 * scale, 145 * scale, 0, Math.PI * 2);
    ctx.stroke();

    // Soft outer vignette
    const edgeGrad = ctx.createRadialGradient(cw / 2, ch / 2, cw * 0.38, cw / 2, ch / 2, cw * 0.72);
    edgeGrad.addColorStop(0, 'rgba(0,0,0,0)');
    edgeGrad.addColorStop(1, 'rgba(14, 11, 9, 0.45)');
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

    for (let py = 0; py < size; py++) {
      const ty = Math.floor((py / size) * this.tilesY);
      for (let px = 0; px < size; px++) {
        const tx = Math.floor((px / size) * this.tilesX);
        const biomeId = this.getBiomeAtTile(tx, ty);
        ctx.fillStyle = BIOMES[biomeId].minimapColor;
        ctx.fillRect(px, py, 1, 1);
      }
    }

    ctx.strokeStyle = 'rgba(0,0,0,0.45)';
    ctx.lineWidth = 2;
    ctx.strokeRect(0, 0, size, size);

    this.minimapUrl = canvas.toDataURL('image/png');
    return this.minimapUrl;
  }
}
