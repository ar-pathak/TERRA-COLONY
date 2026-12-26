import type Phaser from 'phaser';
import {
  ALL_WALL_TYPES,
  WALL_EQUIPMENT_CATALOG,
  WALL_EQUIPMENT_LIST,
  WALL_STYLES,
} from '../../config/fortifications';
import type { BuildingType, WallEquipmentType } from '../../types/game';

/**
 * Generates seamless 4-bit auto-tiling wall textures (N=1, E=2, S=4, W=8)
 * across all 9 wall tiers + 2 gates + 6 mountable defensive equipment modules.
 */
export function wallAutoTileTextureKey(buildingType: BuildingType, mask: number): string {
  return `wall_auto_${buildingType}_${mask & 15}`;
}

export function wallEquipmentTextureKey(equipType: WallEquipmentType): string {
  return `wall_equip_${equipType}`;
}

function mkCanvas(w: number, h: number) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return { canvas, ctx: canvas.getContext('2d')! };
}

function reg(scene: Phaser.Scene, key: string, canvas: HTMLCanvasElement): void {
  if (scene.textures.exists(key)) scene.textures.remove(key);
  scene.textures.addCanvas(key, canvas);
}

export function generateFortificationTextures(scene: Phaser.Scene): void {
  for (const wType of ALL_WALL_TYPES) {
    for (let mask = 0; mask < 16; mask++) {
      reg(scene, wallAutoTileTextureKey(wType, mask), drawAutoTileWall(wType, mask));
    }
  }
  for (const eq of WALL_EQUIPMENT_LIST) {
    reg(scene, wallEquipmentTextureKey(eq), drawWallEquipment(eq));
  }
}

function drawAutoTileWall(buildingType: BuildingType, mask: number): HTMLCanvasElement {
  const style = WALL_STYLES[buildingType] ?? WALL_STYLES.soil_wall;
  const size = 64;
  const { canvas, ctx } = mkCanvas(size, size);
  const c = size / 2; // 32
  const half = 16;
  const n = (mask & 1) !== 0;
  const e = (mask & 2) !== 0;
  const s = (mask & 4) !== 0;
  const w = (mask & 8) !== 0;

  // Grounded 2.5D drop shadow beneath wall body + connected arms
  ctx.fillStyle = 'rgba(10, 8, 6, 0.42)';
  ctx.fillRect(c - half + 3, c - half + 6, half * 2, half * 2);
  if (n) ctx.fillRect(c - half + 3, 2, half * 2, c);
  if (s) ctx.fillRect(c - half + 3, c, half * 2, c + 4);
  if (w) ctx.fillRect(2, c - half + 6, c, half * 2);
  if (e) ctx.fillRect(c, c - half + 6, c + 2, half * 2);

  // Dark outer ink casing + masonry body
  const drawSpan = (pad: number, fill: string) => {
    ctx.fillStyle = fill;
    ctx.fillRect(c - half + pad, c - half + pad, (half - pad) * 2, (half - pad) * 2);
    if (n) ctx.fillRect(c - half + pad, 0, (half - pad) * 2, c);
    if (s) ctx.fillRect(c - half + pad, c, (half - pad) * 2, c);
    if (w) ctx.fillRect(0, c - half + pad, c, (half - pad) * 2);
    if (e) ctx.fillRect(c, c - half + pad, c, (half - pad) * 2);
  };

  // Base face (2.5D thickness skirt)
  drawSpan(0, '#18110c');
  drawSpan(2, style.inner);

  // Raised parapet top with sunlit NW rim & subtle 2.5D masonry mortar seams
  ctx.save();
  ctx.translate(0, -Math.min(5, style.heightPx * 0.45));
  drawSpan(2, style.outer);
  drawSpan(6, style.rim);
  drawSpan(9, style.inner);

  // Subtle sunlit top-left bevel sheen & dark SE masonry seams
  ctx.strokeStyle = 'rgba(255, 248, 225, 0.28)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(c - half + 4, c - half + 4);
  ctx.lineTo(c + half - 5, c - half + 4);
  ctx.moveTo(c - half + 4, c - half + 4);
  ctx.lineTo(c - half + 4, c + half - 5);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(18, 12, 8, 0.42)';
  ctx.lineWidth = 1.0;
  ctx.beginPath();
  ctx.moveTo(c - half + 6, c);
  ctx.lineTo(c + half - 6, c);
  ctx.moveTo(c, c - half + 6);
  ctx.lineTo(c, c + half - 6);
  ctx.stroke();

  // Corner battlements/buttresses on hubs or end caps
  const degree = (n ? 1 : 0) + (e ? 1 : 0) + (s ? 1 : 0) + (w ? 1 : 0);
  if (degree === 0 || degree >= 3 || (n && e) || (e && s) || (s && w) || (w && n)) {
    ctx.fillStyle = style.accent;
    ctx.strokeStyle = '#18110c';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(c, c, 7.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = 'rgba(255, 250, 230, 0.36)';
    ctx.beginPath();
    ctx.arc(c - 1.8, c - 1.8, 3.0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Thorn spikes for Thorn Walls
  if (style.hasThorns) {
    ctx.fillStyle = '#bef264';
    ctx.strokeStyle = '#1a2e05';
    ctx.lineWidth = 1.4;
    for (const [dx, dy] of [
      [-10, -10],
      [10, -10],
      [-10, 10],
      [10, 10],
    ]) {
      ctx.beginPath();
      ctx.moveTo(c + dx, c + dy - 6);
      ctx.lineTo(c + dx - 3, c + dy + 2);
      ctx.lineTo(c + dx + 3, c + dy + 2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  }

  // Glossy amber resin veins for Resin-Reinforced Walls
  if (style.isResin) {
    ctx.strokeStyle = 'rgba(254, 240, 138, 0.72)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(c - 8, c - 3);
    ctx.lineTo(c + 2, c + 4);
    ctx.lineTo(c + 9, c - 5);
    ctx.stroke();
  }

  // Friendly Gate Archway bars
  if (style.isGate) {
    ctx.fillStyle = '#110b06';
    ctx.fillRect(c - 10, c - 8, 20, 16);
    ctx.strokeStyle = style.accent;
    ctx.lineWidth = 2.2;
    for (let x = -6; x <= 6; x += 6) {
      ctx.beginPath();
      ctx.moveTo(c + x, c - 8);
      ctx.lineTo(c + x, c + 8);
      ctx.stroke();
    }
  }

  ctx.restore();
  return canvas;
}

function drawWallEquipment(equipType: WallEquipmentType): HTMLCanvasElement {
  const def = WALL_EQUIPMENT_CATALOG[equipType];
  const { canvas, ctx } = mkCanvas(44, 44);
  const c = 22;

  ctx.fillStyle = 'rgba(15, 11, 8, 0.72)';
  ctx.strokeStyle = def.color;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(c, c, 12, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = def.color;
  if (equipType === 'thorn_launcher') {
    ctx.beginPath();
    ctx.moveTo(c + 12, c);
    ctx.lineTo(c - 6, c - 6);
    ctx.lineTo(c - 3, c);
    ctx.lineTo(c - 6, c + 6);
    ctx.closePath();
    ctx.fill();
  } else if (equipType === 'resin_sprayer') {
    ctx.beginPath();
    ctx.arc(c, c, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fef08a';
    ctx.fillRect(c + 4, c - 2, 9, 4);
  } else if (equipType === 'stone_dropper') {
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(c - 6, c - 6, 12, 12);
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 1.6;
    ctx.strokeRect(c - 6, c - 6, 12, 12);
  } else if (equipType === 'spitter_platform') {
    ctx.beginPath();
    ctx.arc(c, c, 6.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f7fee7';
    ctx.beginPath();
    ctx.arc(c - 2, c - 2, 2.2, 0, Math.PI * 2);
    ctx.fill();
  } else if (equipType === 'pheromone_alarm') {
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(c, c, 4.5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(c, c, 8.5, 0, Math.PI * 2);
    ctx.stroke();
  } else {
    // mandible_guard
    ctx.strokeStyle = '#fca5a5';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(c - 5, c - 6);
    ctx.lineTo(c + 8, c - 2);
    ctx.moveTo(c - 5, c + 6);
    ctx.lineTo(c + 8, c + 2);
    ctx.stroke();
  }
  return canvas;
}
