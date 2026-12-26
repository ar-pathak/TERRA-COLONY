import type Phaser from 'phaser';
import {
  ALL_WALL_TYPES,
  WALL_EQUIPMENT_CATALOG,
  WALL_EQUIPMENT_LIST,
  WALL_STYLES,
} from '../../config/fortifications';
import type { BuildingType, WallEquipmentType } from '../../types/game';

const INK = '#150f0a';

/**
 * Generates seamless 4-bit auto-tiling wall textures (N=1, E=2, S=4, W=8)
 * with UNIQUE silhouettes, geometry, and materials for ALL 9 wall tiers + 2 gates
 * + legacy 'wall' + 6 mountable defensive equipment modules.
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

function drawSpanRect(
  ctx: CanvasRenderingContext2D,
  c: number,
  half: number,
  n: boolean,
  e: boolean,
  s: boolean,
  w: boolean,
  pad: number,
  fill: string,
  round = 0,
): void {
  ctx.fillStyle = fill;
  const x0 = c - half + pad;
  const y0 = c - half + pad;
  const sz = (half - pad) * 2;
  if (round > 0) {
    ctx.beginPath();
    ctx.roundRect(x0, y0, sz, sz, round);
    ctx.fill();
  } else {
    ctx.fillRect(x0, y0, sz, sz);
  }
  if (n) ctx.fillRect(x0, 0, sz, c);
  if (s) ctx.fillRect(x0, c, sz, c);
  if (w) ctx.fillRect(0, y0, c, sz);
  if (e) ctx.fillRect(c, y0, c, sz);
}

function drawAutoTileWall(buildingType: BuildingType, mask: number): HTMLCanvasElement {
  const style = WALL_STYLES[buildingType] ?? WALL_STYLES.soil_wall;
  const size = 64;
  const { canvas, ctx } = mkCanvas(size, size);
  const c = size / 2; // 32
  const isHeavy = buildingType === 'heavy_wall';
  const half = isHeavy ? 21 : buildingType === 'soil_wall' ? 18 : 16;
  const n = (mask & 1) !== 0;
  const e = (mask & 2) !== 0;
  const s = (mask & 4) !== 0;
  const w = (mask & 8) !== 0;
  const degree = (n ? 1 : 0) + (e ? 1 : 0) + (s ? 1 : 0) + (w ? 1 : 0);
  const isCornerOrHub = degree === 0 || degree >= 3 || (n && e) || (e && s) || (s && w) || (w && n);

  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // Soft directional SE drop shadow matching global NW lighting
  ctx.fillStyle = 'rgba(10, 8, 6, 0.42)';
  ctx.fillRect(c - half + 3, c - half + 6, half * 2, half * 2);
  if (n) ctx.fillRect(c - half + 3, 0, half * 2, c + 4);
  if (s) ctx.fillRect(c - half + 3, c, half * 2, c);
  if (w) ctx.fillRect(0, c - half + 6, c + 3, half * 2);
  if (e) ctx.fillRect(c, c - half + 6, c, half * 2);

  // Dispatch unique per-wall geometry & material renderer
  switch (buildingType) {
    case 'soil_wall':
      drawSoilWall(ctx, c, half, n, e, s, w);
      break;
    case 'reinforced_soil_wall':
      drawReinforcedSoilWall(ctx, c, half, n, e, s, w, isCornerOrHub);
      break;
    case 'wooden_wall':
      drawWoodPalisadeWall(ctx, c, half, n, e, s, w);
      break;
    case 'root_wall':
      drawRootWall(ctx, c, half, n, e, s, w);
      break;
    case 'thorn_wall':
      drawThornWall(ctx, c, half, n, e, s, w);
      break;
    case 'resin_wall':
      drawResinWall(ctx, c, half, n, e, s, w, isCornerOrHub);
      break;
    case 'stone_wall':
      drawStoneWall(ctx, c, half, n, e, s, w, isCornerOrHub, false);
      break;
    case 'reinforced_stone_wall':
      drawStoneWall(ctx, c, half, n, e, s, w, isCornerOrHub, true);
      break;
    case 'heavy_wall':
      drawHeavyFortressWall(ctx, c, half, n, e, s, w, isCornerOrHub);
      break;
    case 'wall_gate':
    case 'reinforced_gate':
      drawGateFrame(ctx, c, half, n, e, s, w, buildingType === 'reinforced_gate');
      break;
    default:
      // Legacy fallback 'wall' styled as earth rampart
      drawSpanRect(ctx, c, half, n, e, s, w, 0, INK, 4);
      drawSpanRect(ctx, c, half, n, e, s, w, 2, style.inner, 3);
      ctx.save();
      ctx.translate(0, -3);
      drawSpanRect(ctx, c, half, n, e, s, w, 3, style.outer, 3);
      drawSpanRect(ctx, c, half, n, e, s, w, 6, style.rim, 2);
      ctx.restore();
      break;
  }

  return canvas;
}

/** 1. SOIL WALL — Soft rounded earthen embankment with clay strata, pebbles & moss */
function drawSoilWall(ctx: CanvasRenderingContext2D, c: number, half: number, n: boolean, e: boolean, s: boolean, w: boolean): void {
  drawSpanRect(ctx, c, half, n, e, s, w, 0, '#2a190d', 12);
  drawSpanRect(ctx, c, half, n, e, s, w, 2, '#5c3c24', 10);
  ctx.save();
  ctx.translate(0, -3);
  drawSpanRect(ctx, c, half, n, e, s, w, 4, '#8a5d3b', 9);
  drawSpanRect(ctx, c, half, n, e, s, w, 8, '#b0835e', 7);
  // Subtle rounded earth clods & pebbles
  ctx.fillStyle = '#d4b08c';
  ctx.beginPath();
  ctx.ellipse(c - 6, c - 4, 4, 2.5, 0.2, 0, Math.PI * 2);
  ctx.ellipse(c + 5, c + 3, 3.5, 2.2, -0.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#65853b';
  ctx.beginPath();
  ctx.arc(c - 9, c + 6, 2.5, 0, Math.PI * 2);
  ctx.arc(c + 8, c - 7, 2.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** 2. REINFORCED SOIL WALL — Packed earth rampart retained by timber cross-beams & stakes */
function drawReinforcedSoilWall(ctx: CanvasRenderingContext2D, c: number, half: number, n: boolean, e: boolean, s: boolean, w: boolean, isHub: boolean): void {
  drawSpanRect(ctx, c, half, n, e, s, w, 0, INK, 4);
  drawSpanRect(ctx, c, half, n, e, s, w, 2, '#4a2e19', 3);
  ctx.save();
  ctx.translate(0, -3.5);
  drawSpanRect(ctx, c, half, n, e, s, w, 3, '#7c5334', 3);
  drawSpanRect(ctx, c, half, n, e, s, w, 6, '#9c6e49', 2);

  // Diagonal timber retaining planks across body
  ctx.strokeStyle = '#5c3114';
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.moveTo(c - 10, c - 9);
  ctx.lineTo(c + 10, c + 9);
  ctx.moveTo(c - 10, c + 9);
  ctx.lineTo(c + 10, c - 9);
  ctx.stroke();

  // Horizontal wood strapping along connected arms
  ctx.strokeStyle = '#d4a373';
  ctx.lineWidth = 2.6;
  if (n || s || (!e && !w)) {
    ctx.beginPath();
    ctx.moveTo(c - 9, c - 13);
    ctx.lineTo(c + 9, c - 13);
    ctx.moveTo(c - 9, c + 13);
    ctx.lineTo(c + 9, c + 13);
    ctx.stroke();
  }
  if (e || w) {
    ctx.beginPath();
    ctx.moveTo(c - 13, c - 9);
    ctx.lineTo(c - 13, c + 9);
    ctx.moveTo(c + 13, c - 9);
    ctx.lineTo(c + 13, c + 9);
    ctx.stroke();
  }

  // Timber corner anchor stakes
  if (isHub) {
    ctx.fillStyle = '#d4a373';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.4;
    for (const [dx, dy] of [[-11, -11], [11, -11], [-11, 11], [11, 11]]) {
      ctx.beginPath();
      ctx.arc(c + dx, c + dy, 3.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }
  ctx.restore();
}

/** 3. WOOD WALL — Pointed vertical log palisade posts with rings & rope lashings */
function drawWoodPalisadeWall(ctx: CanvasRenderingContext2D, c: number, half: number, n: boolean, e: boolean, s: boolean, w: boolean): void {
  const drawLog = (x: number, y: number, r = 5.4) => {
    // Log shaft
    ctx.fillStyle = '#5c3314';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(x - r, y - r + 2, r * 2, r * 2 + 4, 3);
    ctx.fill();
    ctx.stroke();
    // Pointed sharpened top cap
    ctx.fillStyle = '#9c6230';
    ctx.beginPath();
    ctx.arc(x, y - 3, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Light wood ring + sharp tip glint
    ctx.fillStyle = '#eab676';
    ctx.beginPath();
    ctx.arc(x - 0.8, y - 3.6, r * 0.56, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fef3c7';
    ctx.beginPath();
    ctx.arc(x - 1, y - 4, 1.5, 0, Math.PI * 2);
    ctx.fill();
  };

  // Backing dark timber rail linking palisade posts seamlessly
  drawSpanRect(ctx, c, half - 4, n, e, s, w, 0, '#361e0b', 2);
  // Rope horizontal lashing strips
  ctx.strokeStyle = '#ca8a04';
  ctx.lineWidth = 2.4;
  if (e || w || (!n && !s)) {
    ctx.beginPath();
    ctx.moveTo(w ? 0 : c - 13, c);
    ctx.lineTo(e ? 64 : c + 13, c);
    ctx.stroke();
  }
  if (n || s) {
    ctx.beginPath();
    ctx.moveTo(c, n ? 0 : c - 13);
    ctx.lineTo(c, s ? 64 : c + 13);
    ctx.stroke();
  }

  // Row of pointed palisade log posts along connected directions
  if (e) { drawLog(c + 12, c); drawLog(c + 24, c); }
  if (w) { drawLog(c - 12, c); drawLog(c - 24, c); }
  if (n) { drawLog(c, c - 12); drawLog(c, c - 24); }
  if (s) { drawLog(c, c + 12); drawLog(c, c + 24); }
  if (!n && !s && !e && !w) {
    drawLog(c - 8, c - 4);
    drawLog(c + 8, c - 4);
    drawLog(c - 8, c + 6);
    drawLog(c + 8, c + 6);
  }
  drawLog(c, c, 6.2);
}

/** 4. ROOT WALL — Intertwined giant gnarled roots & emerald leaf moss */
function drawRootWall(ctx: CanvasRenderingContext2D, c: number, half: number, n: boolean, e: boolean, s: boolean, w: boolean): void {
  drawSpanRect(ctx, c, half - 1, n, e, s, w, 2, '#23160c', 8);
  const drawTendril = (x1: number, y1: number, cx1: number, cy1: number, x2: number, y2: number, thick: number, col: string) => {
    ctx.strokeStyle = INK;
    ctx.lineWidth = thick + 2.8;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.quadraticCurveTo(cx1, cy1, x2, y2);
    ctx.stroke();
    ctx.strokeStyle = col;
    ctx.lineWidth = thick;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.quadraticCurveTo(cx1, cy1, x2, y2);
    ctx.stroke();
  };

  if (n || s) {
    drawTendril(c - 6, n ? 0 : c - 12, c + 7, c, c - 5, s ? 64 : c + 12, 7.5, '#6e492e');
    drawTendril(c + 7, n ? 0 : c - 10, c - 6, c, c + 6, s ? 64 : c + 10, 5.5, '#926742');
  }
  if (e || w) {
    drawTendril(w ? 0 : c - 12, c - 5, c, c + 7, e ? 64 : c + 12, c - 4, 7.5, '#6e492e');
    drawTendril(w ? 0 : c - 10, c + 7, c, c - 6, e ? 64 : c + 10, c + 5, 5.5, '#926742');
  }
  // Knotted central root bulb + moss leaves
  drawTendril(c - 12, c - 6, c, c - 15, c + 12, c + 4, 6.2, '#7c5334');
  drawTendril(c - 10, c + 10, c + 4, c - 2, c + 11, c - 10, 5.0, '#a67b52');
  ctx.fillStyle = '#4ade80';
  ctx.strokeStyle = '#14532d';
  ctx.lineWidth = 1.2;
  for (const [lx, ly] of [[-10, -7], [9, -4], [-4, 10], [8, 9]]) {
    ctx.beginPath();
    ctx.ellipse(c + lx, c + ly, 4.2, 2.6, lx * 0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
}

/** 5. THORN WALL — Dense defensive bramble hedge bristling with hooked briar spikes */
function drawThornWall(ctx: CanvasRenderingContext2D, c: number, half: number, n: boolean, e: boolean, s: boolean, w: boolean): void {
  drawSpanRect(ctx, c, half - 1, n, e, s, w, 1, '#1a240e', 10);
  drawSpanRect(ctx, c, half - 1, n, e, s, w, 3, '#3b5220', 9);
  ctx.save();
  ctx.translate(0, -3);
  // Dense organic hedge leaf puffs
  const drawBush = (bx: number, by: number, br: number) => {
    ctx.fillStyle = '#4d6b28';
    ctx.strokeStyle = '#162109';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(bx, by, br, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#759e38';
    ctx.beginPath();
    ctx.arc(bx - 2, by - 2.5, br * 0.55, 0, Math.PI * 2);
    ctx.fill();
  };
  if (n) drawBush(c, 12, 10);
  if (s) drawBush(c, 52, 10);
  if (w) drawBush(12, c, 10);
  if (e) drawBush(52, c, 10);
  drawBush(c, c, 13);

  // Sharp lime-ivory hooked briar spikes radiating outward
  ctx.fillStyle = '#bef264';
  ctx.strokeStyle = '#1a2e05';
  ctx.lineWidth = 1.3;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const bx = c + Math.cos(a) * 10;
    const by = c + Math.sin(a) * 10;
    const tx = c + Math.cos(a + 0.14) * 21;
    const ty = c + Math.sin(a + 0.14) * 21;
    ctx.beginPath();
    ctx.moveTo(tx, ty);
    ctx.lineTo(bx + Math.cos(a + 1.4) * 3.4, by + Math.sin(a + 1.4) * 3.4);
    ctx.lineTo(bx + Math.cos(a - 1.4) * 3.4, by + Math.sin(a - 1.4) * 3.4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

/** 6. RESIN WALL — Translucent glowing hardened amber crystal barrier */
function drawResinWall(ctx: CanvasRenderingContext2D, c: number, half: number, n: boolean, e: boolean, s: boolean, w: boolean, isHub: boolean): void {
  drawSpanRect(ctx, c, half, n, e, s, w, 0, '#451a03', 6);
  drawSpanRect(ctx, c, half, n, e, s, w, 2, '#92400e', 5);
  ctx.save();
  ctx.translate(0, -4);
  drawSpanRect(ctx, c, half, n, e, s, w, 3, '#d97706', 5);
  drawSpanRect(ctx, c, half, n, e, s, w, 6, '#f59e0b', 4);
  drawSpanRect(ctx, c, half, n, e, s, w, 10, '#fcd34d', 3);

  // Glossy crystalline amber facets & trapped air bubble glints
  ctx.strokeStyle = 'rgba(255, 251, 235, 0.82)';
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  ctx.moveTo(c - 10, c - 8);
  ctx.lineTo(c + 4, c - 2);
  ctx.lineTo(c + 10, c - 9);
  ctx.moveTo(c - 6, c + 8);
  ctx.lineTo(c + 8, c + 4);
  ctx.stroke();

  ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
  ctx.beginPath();
  ctx.arc(c - 5, c - 4, 2.4, 0, Math.PI * 2);
  ctx.arc(c + 6, c + 5, 1.8, 0, Math.PI * 2);
  ctx.fill();

  if (isHub) {
    ctx.fillStyle = '#fef08a';
    ctx.strokeStyle = '#78350f';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(c, c - 9);
    ctx.lineTo(c + 8, c);
    ctx.lineTo(c, c + 9);
    ctx.lineTo(c - 8, c);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

/** 7 & 8. STONE WALL / REINFORCED STONE WALL — Ashlar masonry + iron bands */
function drawStoneWall(
  ctx: CanvasRenderingContext2D,
  c: number,
  half: number,
  n: boolean,
  e: boolean,
  s: boolean,
  w: boolean,
  isHub: boolean,
  reinforced: boolean,
): void {
  drawSpanRect(ctx, c, half, n, e, s, w, 0, INK, 1);
  drawSpanRect(ctx, c, half, n, e, s, w, 2, reinforced ? '#1e293b' : '#334155', 1);
  ctx.save();
  ctx.translate(0, reinforced ? -5 : -4);
  drawSpanRect(ctx, c, half, n, e, s, w, 2, reinforced ? '#475569' : '#64748b', 1);
  drawSpanRect(ctx, c, half, n, e, s, w, 5, reinforced ? '#64748b' : '#94a3b8', 1);
  drawSpanRect(ctx, c, half, n, e, s, w, 8, reinforced ? '#334155' : '#475569', 0);

  // Staggered medieval ashlar mortar block joints
  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(c - half + 5, c);
  ctx.lineTo(c + half - 5, c);
  ctx.moveTo(c - 5, c - half + 5);
  ctx.lineTo(c - 5, c);
  ctx.moveTo(c + 6, c);
  ctx.lineTo(c + 6, c + half - 5);
  ctx.stroke();

  // Sunlit NW top bevel
  ctx.strokeStyle = 'rgba(241, 245, 249, 0.45)';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(c - half + 5, c - half + 5);
  ctx.lineTo(c + half - 5, c - half + 5);
  ctx.moveTo(c - half + 5, c - half + 5);
  ctx.lineTo(c - half + 5, c + half - 5);
  ctx.stroke();

  // Iron reinforcing plates & corner rivets on Reinforced Stone Wall
  if (reinforced) {
    ctx.fillStyle = '#0f172a';
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 1.2;
    ctx.fillRect(c - 13, c - 4, 26, 8);
    ctx.strokeRect(c - 13, c - 4, 26, 8);
    ctx.fillStyle = '#e2e8f0';
    for (const rx of [-9, 0, 9]) {
      ctx.beginPath();
      ctx.arc(c + rx, c, 1.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Corner crenellated stone turret cap
  if (isHub) {
    ctx.fillStyle = reinforced ? '#cbd5e1' : '#e2e8f0';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.5;
    ctx.fillRect(c - 7, c - 7, 14, 14);
    ctx.strokeRect(c - 7, c - 7, 14, 14);
    ctx.fillStyle = reinforced ? '#334155' : '#64748b';
    ctx.fillRect(c - 4, c - 4, 8, 8);
  }
  ctx.restore();
}

/** 9. HEAVY WALL — Colossal wide fortress bastion with glacis skirt & gold cresting */
function drawHeavyFortressWall(ctx: CanvasRenderingContext2D, c: number, half: number, n: boolean, e: boolean, s: boolean, w: boolean, isHub: boolean): void {
  drawSpanRect(ctx, c, half, n, e, s, w, 0, '#090b10', 2);
  drawSpanRect(ctx, c, half, n, e, s, w, 2, '#1e293b', 2);
  ctx.save();
  ctx.translate(0, -6);
  drawSpanRect(ctx, c, half, n, e, s, w, 2, '#334155', 2);
  drawSpanRect(ctx, c, half, n, e, s, w, 6, '#64748b', 1);
  drawSpanRect(ctx, c, half, n, e, s, w, 10, '#0f172a', 1);

  // Heavy gold-trimmed battlement merlons
  ctx.fillStyle = '#cbd5e1';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.4;
  for (const [mx, my] of [[-13, -13], [6, -13], [-13, 6], [6, 6]]) {
    ctx.fillRect(c + mx, c + my, 7, 7);
    ctx.strokeRect(c + mx, c + my, 7, 7);
  }

  // Gold bastion keystone
  if (isHub) {
    ctx.fillStyle = '#facc15';
    ctx.strokeStyle = '#78350f';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(c, c, 7.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fef9c3';
    ctx.beginPath();
    ctx.arc(c - 1.5, c - 1.5, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/** 10 & 11. GATES — Distinct framed gatehouses (live swinging doors / portcullis animate in MainScene!) */
function drawGateFrame(
  ctx: CanvasRenderingContext2D,
  c: number,
  half: number,
  n: boolean,
  e: boolean,
  s: boolean,
  w: boolean,
  reinforced: boolean,
): void {
  const verticalSpan = (n || s) && !(e || w);
  const frameOuter = reinforced ? '#334155' : '#6c4119';
  const frameTop = reinforced ? '#94a3b8' : '#b4783e';
  const pillarCap = reinforced ? '#fbbf24' : '#d97706';

  // Stone/packed threshold roadway passing through gate opening
  ctx.fillStyle = '#29221c';
  ctx.fillRect(c - 15, c - 15, 30, 30);

  // Side connector stubs linking cleanly into neighboring walls
  if (verticalSpan) {
    ctx.fillStyle = frameOuter;
    if (n) ctx.fillRect(c - half + 2, 0, (half - 2) * 2, 16);
    if (s) ctx.fillRect(c - half + 2, 48, (half - 2) * 2, 16);
  } else {
    ctx.fillStyle = frameOuter;
    if (w) ctx.fillRect(0, c - half + 2, 16, (half - 2) * 2);
    if (e) ctx.fillRect(48, c - half + 2, 16, (half - 2) * 2);
  }

  // Twin flanking gatehouse towers/pillars
  const pillars = verticalSpan
    ? [[c, c - 16], [c, c + 16]]
    : [[c - 16, c], [c + 16, c]];
  for (const [px, py] of pillars) {
    ctx.fillStyle = frameOuter;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.roundRect(px - 8, py - 10, 16, 20, 3);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = frameTop;
    ctx.beginPath();
    ctx.roundRect(px - 7, py - 13, 14, 12, 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = pillarCap;
    ctx.beginPath();
    ctx.arc(px, py - 7, 3.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // Overhead timber/iron arch lintel
  ctx.fillStyle = reinforced ? '#1e293b' : '#4a290f';
  ctx.strokeStyle = pillarCap;
  ctx.lineWidth = 1.6;
  ctx.fillRect(c - 13, c - 20, 26, 5);
  ctx.strokeRect(c - 13, c - 20, 26, 5);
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
    ctx.strokeStyle = def.color;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(c, c, 5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(c, c, 9, -0.8, 0.8);
    ctx.stroke();
  } else {
    ctx.fillStyle = def.color;
    ctx.beginPath();
    ctx.moveTo(c + 10, c - 6);
    ctx.lineTo(c - 4, c);
    ctx.lineTo(c + 10, c + 6);
    ctx.closePath();
    ctx.fill();
  }

  return canvas;
}
