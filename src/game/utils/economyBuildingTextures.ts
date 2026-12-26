import type Phaser from 'phaser';
import { ECONOMY_VISUAL_TYPES, economyBuildingTextureKey } from '../../config/buildingVisuals';
import { FACTION_IDS, FACTIONS } from '../../config/factions';
import type { BuildingType, FactionId } from '../../types/game';

const INK = '#150f0a';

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

/**
 * Generates crisp 112x112 hand-inked 2.5D isometric-depth sprites for all 6 Economy buildings
 * across upgrade levels 1..3 and all 4 factions. Every structure has an unmistakable silhouette,
 * lighting from NW, grounded SE shadows, distinct materials, and dedicated environmental props.
 */
export function generateEconomyBuildingTextures(scene: Phaser.Scene): void {
  for (const factionId of FACTION_IDS) {
    for (const type of ECONOMY_VISUAL_TYPES) {
      for (const lv of [1, 2, 3]) {
        const canvas = drawEconomyBuildingCanvas(factionId, type, lv);
        reg(scene, economyBuildingTextureKey(factionId, type, lv), canvas);
        // Also populate base key with Lv.1 so legacy callers stay safe
        if (lv === 1) {
          reg(scene, `bldg_${factionId}_${type}`, canvas);
        }
      }
    }
  }
}

export function drawEconomyBuildingCanvas(
  factionId: FactionId,
  buildingType: BuildingType,
  level: number,
): HTMLCanvasElement {
  const accent = FACTIONS[factionId].palette.accent;
  const size = 112;
  const { canvas, ctx } = mkCanvas(size, size);
  const cx = size / 2;
  const cy = size / 2;

  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  switch (buildingType) {
    case 'worker_den':
      drawWorkerDen(ctx, cx, cy, accent, level);
      break;
    case 'food_storage':
      drawFoodStorage(ctx, cx, cy, accent, level);
      break;
    case 'material_storage':
      drawMaterialStorage(ctx, cx, cy, accent, level);
      break;
    case 'water_collector':
      drawDewTank(ctx, cx, cy, accent, level);
      break;
    case 'resource_processor':
      drawProcessor(ctx, cx, cy, accent, level);
      break;
    case 'storage':
      drawStoragePit(ctx, cx, cy, accent, level);
      break;
    default:
      break;
  }

  return canvas;
}

/**
 * 1. WORKER DEN — Wooden A-frame worker cabin, chopping stump + iron axe,
 *    stacked cut wood logs, workbench & coiled rope.
 */
function drawWorkerDen(ctx: CanvasRenderingContext2D, cx: number, cy: number, accent: string, level: number): void {
  // Ground dirt apron & shadow
  ctx.fillStyle = 'rgba(72, 52, 32, 0.45)';
  ctx.beginPath();
  ctx.ellipse(cx, cy + 8, 44, 34, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(12, 8, 5, 0.44)';
  ctx.beginPath();
  ctx.roundRect(cx - 28, cy - 16, 62, 46, 8);
  ctx.fill();

  // Back side lean-to tool shed on Lv.2+
  if (level >= 2) {
    ctx.fillStyle = '#5c371c';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.2;
    ctx.fillRect(cx + 16, cy - 14, 22, 24);
    ctx.strokeRect(cx + 16, cy - 14, 22, 24);
    ctx.fillStyle = '#73533a';
    ctx.fillRect(cx + 15, cy - 17, 25, 11);
    ctx.strokeRect(cx + 15, cy - 17, 25, 11);
  }

  // Front stone step & timber cabin base walls
  ctx.fillStyle = '#7c6f64';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  ctx.fillRect(cx - 10, cy + 16, 20, 8);
  ctx.strokeRect(cx - 10, cy + 16, 20, 8);

  ctx.fillStyle = '#7a4a27';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.6;
  ctx.fillRect(cx - 26, cy - 2, 50, 22);
  ctx.strokeRect(cx - 26, cy - 2, 50, 22);

  // Horizontal log plank lines on front wall
  ctx.strokeStyle = '#472812';
  ctx.lineWidth = 1.2;
  for (let y = cy + 3; y <= cy + 15; y += 4.5) {
    ctx.beginPath();
    ctx.moveTo(cx - 25, y);
    ctx.lineTo(cx + 23, y);
    ctx.stroke();
  }

  // Warm wooden doorway with inner glow
  ctx.fillStyle = '#241409';
  ctx.strokeStyle = '#c4925e';
  ctx.lineWidth = 1.8;
  ctx.fillRect(cx - 7, cy + 4, 14, 15);
  ctx.strokeRect(cx - 7, cy + 4, 14, 15);
  ctx.fillStyle = 'rgba(251, 191, 36, 0.55)';
  ctx.fillRect(cx - 4, cy + 7, 8, 9);

  // Pitched A-frame overhanging shingle roof (NW sunlit, SE shaded)
  ctx.fillStyle = '#9c5f32';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.8;
  ctx.beginPath();
  ctx.moveTo(cx - 32, cy - 2);
  ctx.lineTo(cx - 1, cy - 28);
  ctx.lineTo(cx + 31, cy - 2);
  ctx.lineTo(cx + 28, cy + 4);
  ctx.lineTo(cx - 1, cy - 20);
  ctx.lineTo(cx - 29, cy + 4);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // NW sunlit roof plane
  ctx.fillStyle = '#b97744';
  ctx.beginPath();
  ctx.moveTo(cx - 30, cy - 2);
  ctx.lineTo(cx - 1, cy - 26);
  ctx.lineTo(cx - 1, cy - 20);
  ctx.lineTo(cx - 27, cy + 2);
  ctx.closePath();
  ctx.fill();

  // Roof ridge beam & faction accent banner
  ctx.strokeStyle = level >= 3 ? '#facc15' : accent;
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.moveTo(cx - 16, cy - 16);
  ctx.lineTo(cx + 14, cy - 16);
  ctx.stroke();

  // Wood shingle lines
  ctx.strokeStyle = 'rgba(40, 22, 10, 0.45)';
  ctx.lineWidth = 1;
  for (let i = -2; i <= 2; i++) {
    ctx.beginPath();
    ctx.moveTo(cx + i * 10, cy - 12);
    ctx.lineTo(cx + i * 10, cy - 3);
    ctx.stroke();
  }

  // Dormer window on Lv.3
  if (level >= 3) {
    ctx.fillStyle = '#fde047';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.8;
    ctx.fillRect(cx - 5, cy - 14, 10, 8);
    ctx.strokeRect(cx - 5, cy - 14, 10, 8);
  }

  // Prop Left: Chopping stump + angled iron axe embedded in wood!
  ctx.fillStyle = '#6b4226';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(cx - 34, cy + 16, 8, 6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#d4a373';
  ctx.beginPath();
  ctx.ellipse(cx - 34, cy + 14, 6.2, 4.2, 0, 0, Math.PI * 2);
  ctx.fill();
  // Axe handle + steel blade
  ctx.strokeStyle = '#92400e';
  ctx.lineWidth = 2.8;
  ctx.beginPath();
  ctx.moveTo(cx - 33, cy + 13);
  ctx.lineTo(cx - 24, cy + 2);
  ctx.stroke();
  ctx.fillStyle = '#cbd5e1';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(cx - 35, cy + 14);
  ctx.lineTo(cx - 31, cy + 11);
  ctx.lineTo(cx - 30, cy + 16);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Prop Right: Stacked timber logs pile
  const logCount = level >= 2 ? 4 : 3;
  for (let i = 0; i < logCount; i++) {
    const lx = cx + 24 + (i % 2) * 8;
    const ly = cy + 18 - Math.floor(i / 2) * 6;
    ctx.fillStyle = '#78492a';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.5;
    ctx.fillRect(lx - 4, ly - 3, 14, 6);
    ctx.strokeRect(lx - 4, ly - 3, 14, 6);
    ctx.fillStyle = '#e0b084';
    ctx.beginPath();
    ctx.arc(lx - 3, ly, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Front-left small coiled rope prop
  ctx.strokeStyle = '#eab308';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.arc(cx - 19, cy + 24, 4.2, 0, Math.PI * 2);
  ctx.stroke();
}

/**
 * 2. FOOD STORAGE — Distinctive domed golden granary on raised timber deck,
 *    grain sacks, wheat bundles, and banded oak food barrels.
 */
function drawFoodStorage(ctx: CanvasRenderingContext2D, cx: number, cy: number, accent: string, level: number): void {
  // Ground shadow & warm straw plaza
  ctx.fillStyle = 'rgba(130, 92, 24, 0.36)';
  ctx.beginPath();
  ctx.ellipse(cx, cy + 8, 42, 33, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(12, 8, 5, 0.44)';
  ctx.beginPath();
  ctx.ellipse(cx + 5, cy + 10, 32, 24, 0, 0, Math.PI * 2);
  ctx.fill();

  // Raised wooden granary deck platform
  ctx.fillStyle = '#6f4518';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.roundRect(cx - 32, cy - 10, 64, 38, 10);
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = '#472a0d';
  ctx.lineWidth = 1.1;
  for (let x = cx - 22; x <= cx + 22; x += 11) {
    ctx.beginPath();
    ctx.moveTo(x, cy - 9);
    ctx.lineTo(x, cy + 27);
    ctx.stroke();
  }

  // Secondary twin silo on Lv.2+
  if (level >= 2) {
    drawGranarySilo(ctx, cx + 20, cy - 10, 17, 22, '#ca8a04', '#fde047', level >= 3);
  }

  // Primary tall rounded grain silo cylinder & golden thatch dome
  drawGranarySilo(ctx, cx - (level >= 2 ? 7 : 0), cy - 4, 23, 30, '#eab308', '#fef08a', level >= 3);

  // Small faction banner tag on silo rim
  ctx.fillStyle = accent;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.4;
  ctx.fillRect(cx - (level >= 2 ? 18 : 11), cy - 14, 10, 5);
  ctx.strokeRect(cx - (level >= 2 ? 18 : 11), cy - 14, 10, 5);

  // Prop Bottom-Left: Burlap Grain Sacks
  const sacks = [
    { x: cx - 26, y: cy + 18 },
    { x: cx - 18, y: cy + 22 },
  ];
  for (const s of sacks) {
    ctx.fillStyle = '#d6b57c';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.7;
    ctx.beginPath();
    ctx.ellipse(s.x, s.y, 7.2, 5.6, -0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#92400e';
    ctx.fillRect(s.x - 1.5, s.y - 6, 3, 2.5);
  }

  // Prop Bottom-Right: Banded Oak Food Barrels
  for (const [bx, by] of [[cx + 22, cy + 16], [cx + 31, cy + 20]]) {
    ctx.fillStyle = '#854d0e';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(bx, by, 6, 7.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(bx - 5, by - 2);
    ctx.lineTo(bx + 5, by - 2);
    ctx.moveTo(bx - 5, by + 2.5);
    ctx.lineTo(bx + 5, by + 2.5);
    ctx.stroke();
  }

  // Golden Wheat Bundle prop along front rim
  ctx.strokeStyle = '#facc15';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(cx - 8, cy + 26);
  ctx.lineTo(cx + 8, cy + 21);
  ctx.moveTo(cx - 6, cy + 28);
  ctx.lineTo(cx + 10, cy + 24);
  ctx.stroke();
  ctx.strokeStyle = '#92400e';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(cx, cy + 22);
  ctx.lineTo(cx + 2, cy + 28);
  ctx.stroke();
}

function drawGranarySilo(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  h: number,
  midCol: string,
  topCol: string,
  brassBand: boolean,
): void {
  // Cylinder wall
  const bodyGrad = ctx.createLinearGradient(x - r, y, x + r, y);
  bodyGrad.addColorStop(0, '#fef08a');
  bodyGrad.addColorStop(0.35, midCol);
  bodyGrad.addColorStop(1, '#713f12');
  ctx.fillStyle = bodyGrad;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.roundRect(x - r, y - h * 0.45, r * 2, h * 0.9, 6);
  ctx.fill();
  ctx.stroke();

  // Horizontal wooden hoops
  ctx.strokeStyle = brassBand ? '#facc15' : '#451a03';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(x - r + 2, y + 3);
  ctx.lineTo(x + r - 2, y + 3);
  ctx.moveTo(x - r + 2, y - 5);
  ctx.lineTo(x + r - 2, y - 5);
  ctx.stroke();

  // Conical rounded golden thatch roof dome
  const roofGrad = ctx.createRadialGradient(x - r * 0.25, y - h * 0.72, 2, x, y - h * 0.55, r + 4);
  roofGrad.addColorStop(0, topCol);
  roofGrad.addColorStop(0.65, midCol);
  roofGrad.addColorStop(1, '#78350f');
  ctx.fillStyle = roofGrad;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.ellipse(x, y - h * 0.48, r + 3, r * 0.68, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Peak cap
  ctx.fillStyle = '#fef9c3';
  ctx.beginPath();
  ctx.arc(x, y - h * 0.54, 4.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
}

/**
 * 3. MATERIAL STORE — Large multi-bay slate warehouse with wide open loading dock,
 *    wooden crates, stone cobble piles, chained timber logs, and crane mast.
 */
function drawMaterialStorage(ctx: CanvasRenderingContext2D, cx: number, cy: number, accent: string, level: number): void {
  // Wide stone apron & loading bay shadow
  ctx.fillStyle = 'rgba(71, 85, 105, 0.42)';
  ctx.beginPath();
  ctx.roundRect(cx - 46, cy - 28, 92, 66, 8);
  ctx.fill();
  ctx.fillStyle = 'rgba(10, 10, 12, 0.44)';
  ctx.fillRect(cx - 38, cy - 16, 82, 46);

  // Main wide rectangular warehouse hull
  ctx.fillStyle = '#5c4028';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.6;
  ctx.fillRect(cx - 40, cy - 10, 76, 30);
  ctx.strokeRect(cx - 40, cy - 10, 76, 30);

  // Wide open dark double loading bay doorway
  ctx.fillStyle = '#18130e';
  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 2;
  ctx.fillRect(cx - 16, cy + 4, 28, 16);
  ctx.strokeRect(cx - 16, cy + 4, 28, 16);
  // Ramp planks
  ctx.fillStyle = '#a47e52';
  ctx.fillRect(cx - 12, cy + 20, 20, 8);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.4;
  ctx.strokeRect(cx - 12, cy + 20, 20, 8);

  // Multi-bay corrugated slate warehouse roof (distinct flat-ridged silhouette!)
  ctx.fillStyle = '#475569';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.8;
  ctx.fillRect(cx - 42, cy - 30, 80, 26);
  ctx.strokeRect(cx - 42, cy - 30, 80, 26);

  // Sunlit upper ridge & bay seams
  ctx.fillStyle = '#64748b';
  ctx.fillRect(cx - 41, cy - 29, 78, 11);
  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 2;
  for (let x = cx - 22; x <= cx + 22; x += 20) {
    ctx.beginPath();
    ctx.moveTo(x, cy - 29);
    ctx.lineTo(x, cy - 5);
    ctx.stroke();
  }
  ctx.strokeStyle = level >= 3 ? '#facc15' : accent;
  ctx.lineWidth = 2.8;
  ctx.beginPath();
  ctx.moveTo(cx - 41, cy - 17);
  ctx.lineTo(cx + 37, cy - 17);
  ctx.stroke();

  // Prop Left: Stacked gray stone cobble pile
  const stones = [
    [cx - 34, cy + 22, 11, 7],
    [cx - 24, cy + 24, 9, 6],
    [cx - 30, cy + 16, 8, 6],
  ];
  for (const [sx, sy, sw, sh] of stones) {
    ctx.fillStyle = '#94a3b8';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.5;
    ctx.fillRect(sx, sy, sw, sh);
    ctx.strokeRect(sx, sy, sw, sh);
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(sx + 1, sy + 1, sw - 3, 2);
  }

  // Prop Right: Banded shipping wood crates
  const crateCount = level >= 2 ? 3 : 2;
  for (let i = 0; i < crateCount; i++) {
    const bx = cx + 16 + (i % 2) * 14;
    const by = cy + 16 - Math.floor(i / 2) * 11;
    ctx.fillStyle = '#b0824f';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.6;
    ctx.fillRect(bx, by, 13, 12);
    ctx.strokeRect(bx, by, 13, 12);
    ctx.strokeStyle = '#5c3b1e';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(bx, by);
    ctx.lineTo(bx + 13, by + 12);
    ctx.stroke();
  }

  // Front-right chained timber logs
  ctx.fillStyle = '#78492a';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.4;
  ctx.fillRect(cx - 44, cy + 2, 14, 6);
  ctx.strokeRect(cx - 44, cy + 2, 14, 6);

  // Lv.2+ Crane Mast base (live animated boom swings in MainScene!)
  if (level >= 2) {
    ctx.fillStyle = '#334155';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx + 32, cy - 22, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
}

/**
 * 4. DEW TANK (Water Collector) — Tall elevated cylindrical glass-and-blue water
 *    reservoir on 4 sturdy legs with radial channels, copper pipes & splash basin.
 */
function drawDewTank(ctx: CanvasRenderingContext2D, cx: number, cy: number, accent: string, level: number): void {
  // Lower stone splash basin ring
  ctx.fillStyle = 'rgba(12, 8, 5, 0.42)';
  ctx.beginPath();
  ctx.ellipse(cx + 7, cy + 12, 34, 24, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#475569';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.ellipse(cx, cy + 16, 30, 18, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Blue pool water inside ground basin
  const poolGrad = ctx.createRadialGradient(cx - 5, cy + 13, 3, cx, cy + 16, 24);
  poolGrad.addColorStop(0, '#bae6fd');
  poolGrad.addColorStop(0.55, '#0ea5e9');
  poolGrad.addColorStop(1, '#0c4a6e');
  ctx.fillStyle = poolGrad;
  ctx.beginPath();
  ctx.ellipse(cx, cy + 16, 23, 13, 0, 0, Math.PI * 2);
  ctx.fill();

  // Visible intake copper/blue pipes connecting channels to ground basin
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 6.5;
  ctx.beginPath();
  ctx.moveTo(cx - 26, cy + 2);
  ctx.lineTo(cx - 12, cy + 16);
  ctx.moveTo(cx + 26, cy + 2);
  ctx.lineTo(cx + 12, cy + 16);
  ctx.stroke();
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 1.6;
  ctx.stroke();

  // 4 elevated sturdy timber/steel stilt legs supporting the overhead tank
  ctx.strokeStyle = '#451a03';
  ctx.lineWidth = 4.6;
  for (const lx of [-18, -8, 8, 18]) {
    ctx.beginPath();
    ctx.moveTo(cx + lx, cy - 4);
    ctx.lineTo(cx + lx * 1.15, cy + 16);
    ctx.stroke();
  }
  // Cross-bracing strut
  ctx.strokeStyle = '#92400e';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(cx - 19, cy + 5);
  ctx.lineTo(cx + 19, cy + 11);
  ctx.stroke();

  // Secondary side cistern on Lv.2+
  if (level >= 2) {
    ctx.fillStyle = '#0284c7';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(cx + 22, cy - 16, 16, 22, 6);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#bae6fd';
    ctx.beginPath();
    ctx.ellipse(cx + 30, cy - 15, 7, 4, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Elevated primary cylindrical water reservoir tank (distinct tall blue tower!)
  const tankGrad = ctx.createLinearGradient(cx - 22, cy - 14, cx + 22, cy - 14);
  tankGrad.addColorStop(0, '#7dd3fc');
  tankGrad.addColorStop(0.45, '#0284c7');
  tankGrad.addColorStop(1, '#0c4a6e');
  ctx.fillStyle = tankGrad;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.roundRect(cx - 22, cy - 30, 44, 30, 8);
  ctx.fill();
  ctx.stroke();

  // Copper/brass reinforcing bands
  ctx.strokeStyle = level >= 3 ? '#facc15' : '#b45309';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(cx - 21, cy - 20);
  ctx.lineTo(cx + 21, cy - 20);
  ctx.moveTo(cx - 21, cy - 9);
  ctx.lineTo(cx + 21, cy - 9);
  ctx.stroke();

  // Open top glowing dew dish / flared collection funnel
  ctx.fillStyle = '#e0f2fe';
  ctx.strokeStyle = level >= 3 ? '#facc15' : '#0369a1';
  ctx.lineWidth = 2.8;
  ctx.beginPath();
  ctx.ellipse(cx, cy - 30, 23, 12, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#0ea5e9';
  ctx.beginPath();
  ctx.ellipse(cx, cy - 30, 18, 8.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.68)';
  ctx.beginPath();
  ctx.ellipse(cx - 6, cy - 33, 8, 3, -0.2, 0, Math.PI * 2);
  ctx.fill();

  // Faction color collar tag
  ctx.fillStyle = accent;
  ctx.fillRect(cx - 4, cy - 16, 8, 4);
}

/**
 * 5. PROCESSOR — Industrial brick-and-iron workshop with tall smokestack chimney,
 *    input hopper, copper steam pipes, furnace glow & gear mount (gears spin live in MainScene!).
 */
function drawProcessor(ctx: CanvasRenderingContext2D, cx: number, cy: number, accent: string, level: number): void {
  // Ground shadow & soot yard
  ctx.fillStyle = 'rgba(38, 30, 24, 0.5)';
  ctx.beginPath();
  ctx.ellipse(cx, cy + 8, 44, 34, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(10, 8, 6, 0.48)';
  ctx.fillRect(cx - 32, cy - 12, 72, 42);

  // Brick/iron main foundry hall
  ctx.fillStyle = '#7c2d12';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.6;
  ctx.fillRect(cx - 36, cy - 14, 58, 36);
  ctx.strokeRect(cx - 36, cy - 14, 58, 36);

  // Iron bolted roof deck
  ctx.fillStyle = '#374151';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.6;
  ctx.fillRect(cx - 38, cy - 22, 62, 14);
  ctx.strokeRect(cx - 38, cy - 22, 62, 14);

  // Copper steam pipe manifold connecting hopper to chimney
  ctx.strokeStyle = '#d97706';
  ctx.lineWidth = 5.5;
  ctx.beginPath();
  ctx.moveTo(cx - 26, cy + 10);
  ctx.lineTo(cx - 26, cy - 24);
  ctx.lineTo(cx + 18, cy - 24);
  ctx.stroke();
  ctx.strokeStyle = '#fef3c7';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(cx - 27, cy + 8);
  ctx.lineTo(cx - 27, cy - 25);
  ctx.lineTo(cx + 16, cy - 25);
  ctx.stroke();

  // Glowing furnace doorway slit
  ctx.fillStyle = '#1f120b';
  ctx.fillRect(cx - 20, cy + 6, 20, 14);
  ctx.fillStyle = '#f97316';
  ctx.fillRect(cx - 17, cy + 10, 14, 7);
  ctx.fillStyle = '#fde047';
  ctx.fillRect(cx - 14, cy + 12, 8, 4);

  // Gear deck pedestal on right side (animated rotating brass gears render here in MainScene!)
  ctx.fillStyle = '#1f2937';
  ctx.strokeStyle = '#6b7280';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx + 16, cy + 8, 17, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Static backing gear teeth
  ctx.fillStyle = '#b45309';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(cx + 16, cy + 8, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Tall primary cylindrical smokestack chimney (iconic silhouette!)
  const chimX = cx + 22;
  const chimGrad = ctx.createLinearGradient(chimX - 9, cy, chimX + 9, cy);
  chimGrad.addColorStop(0, '#9ca3af');
  chimGrad.addColorStop(0.5, '#4b5563');
  chimGrad.addColorStop(1, '#111827');
  ctx.fillStyle = chimGrad;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.4;
  ctx.fillRect(chimX - 9, cy - 42, 18, 30);
  ctx.strokeRect(chimX - 9, cy - 42, 18, 30);
  ctx.fillStyle = '#1f2937';
  ctx.beginPath();
  ctx.ellipse(chimX, cy - 42, 10, 4.8, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Twin smokestack on Lv.3!
  if (level >= 3) {
    ctx.fillStyle = chimGrad;
    ctx.fillRect(chimX - 28, cy - 38, 14, 22);
    ctx.strokeRect(chimX - 28, cy - 38, 14, 22);
    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    ctx.ellipse(chimX - 21, cy - 38, 8, 3.8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // Side accent nameplate
  ctx.fillStyle = level >= 2 ? '#fb923c' : accent;
  ctx.fillRect(cx - 32, cy - 19, 14, 5);
}

/**
 * 6. STORAGE PIT — Deep excavated underground vault with mossy stone rim,
 *    arched entrance stairs, heavy wooden support beams & 3 recessed resource bays.
 */
function drawStoragePit(ctx: CanvasRenderingContext2D, cx: number, cy: number, accent: string, level: number): void {
  // Excavated dirt berm mound surrounding the sunken pit
  ctx.fillStyle = 'rgba(72, 48, 28, 0.56)';
  ctx.beginPath();
  ctx.ellipse(cx, cy + 4, 42, 34, 0, 0, Math.PI * 2);
  ctx.fill();

  // Outer cut-stone retaining collar (earthy brown & mossy stone)
  ctx.fillStyle = '#6b5340';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.roundRect(cx - 34, cy - 28, 68, 56, 14);
  ctx.fill();
  ctx.stroke();

  // Stone block seams around pit rim
  ctx.strokeStyle = '#2d1e14';
  ctx.lineWidth = 1.6;
  for (let x = cx - 18; x <= cx + 18; x += 18) {
    ctx.beginPath();
    ctx.moveTo(x, cy - 28);
    ctx.lineTo(x, cy - 20);
    ctx.moveTo(x, cy + 20);
    ctx.lineTo(x, cy + 28);
    ctx.stroke();
  }

  // Deep dark excavated pit interior (looks visibly SUNKEN underground!)
  const pitGrad = ctx.createRadialGradient(cx, cy + 2, 4, cx, cy, 32);
  pitGrad.addColorStop(0, '#090604');
  pitGrad.addColorStop(0.65, '#1e140d');
  pitGrad.addColorStop(1, '#3b2819');
  ctx.fillStyle = pitGrad;
  ctx.strokeStyle = '#120b07';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(cx - 26, cy - 19, 52, 38, 10);
  ctx.fill();
  ctx.stroke();

  // 3 distinct recessed underground storage compartments filled with colony stores
  // Bay 1: Golden Grain / Food
  ctx.fillStyle = '#eab308';
  ctx.beginPath();
  ctx.arc(cx - 14, cy - 7, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fef08a';
  ctx.beginPath();
  ctx.arc(cx - 16, cy - 9, 2.8, 0, Math.PI * 2);
  ctx.fill();

  // Bay 2: Timber / Material planks
  ctx.fillStyle = '#a47148';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.2;
  ctx.fillRect(cx + 3, cy - 12, 16, 5.5);
  ctx.strokeRect(cx + 3, cy - 12, 16, 5.5);
  ctx.fillRect(cx + 5, cy - 5, 14, 5);
  ctx.strokeRect(cx + 5, cy - 5, 14, 5);

  // Bay 3: Dew Water jars / pool
  ctx.fillStyle = '#0ea5e9';
  ctx.beginPath();
  ctx.ellipse(cx + 12, cy + 9, 8, 5.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#bae6fd';
  ctx.beginPath();
  ctx.ellipse(cx + 10, cy + 7, 3.5, 2, 0, 0, Math.PI * 2);
  ctx.fill();

  // Descending stone staircase entering pit from south-west
  for (let i = 0; i < 4; i++) {
    const shade = 120 - i * 20;
    ctx.fillStyle = `rgb(${shade}, ${shade - 14}, ${shade - 26})`;
    ctx.fillRect(cx - 21 + i * 2, cy + 16 - i * 4, 18 - i * 2, 4);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1;
    ctx.strokeRect(cx - 21 + i * 2, cy + 16 - i * 4, 18 - i * 2, 4);
  }

  // Heavy wooden overhead support cross-beams & arch frame
  ctx.strokeStyle = level >= 3 ? '#d97706' : '#78492a';
  ctx.lineWidth = 4.6;
  ctx.beginPath();
  ctx.moveTo(cx - 30, cy - 22);
  ctx.lineTo(cx - 30, cy + 20);
  ctx.moveTo(cx + 30, cy - 22);
  ctx.lineTo(cx + 30, cy + 20);
  ctx.stroke();
  ctx.strokeStyle = '#9c6644';
  ctx.lineWidth = 3.8;
  ctx.beginPath();
  ctx.moveTo(cx - 32, cy - 21);
  ctx.lineTo(cx + 32, cy - 21);
  ctx.stroke();
  if (level >= 2) {
    ctx.strokeStyle = level >= 3 ? '#facc15' : '#94a3b8';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(cx - 12, cy - 21);
    ctx.lineTo(cx + 12, cy - 21);
    ctx.stroke();
  }

  // Small faction emblem plaque on north lintel
  ctx.fillStyle = accent;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.4;
  ctx.fillRect(cx - 6, cy - 25, 12, 6);
  ctx.strokeRect(cx - 6, cy - 25, 12, 6);
}
