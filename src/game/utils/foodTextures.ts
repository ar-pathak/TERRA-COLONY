import type Phaser from 'phaser';
import type { FoodSubtype } from '../../types/game';
import { FOOD_SUBTYPE_LIST } from '../../config/foodEcosystem';

export function foodTextureKey(subtype: FoodSubtype): string {
  return `food_sub_${subtype}`;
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

/**
 * Generates crisp, inked, pixel-consistent procedural textures for all 6 Food subtypes:
 * seeds, nectar, honeydew, insect, fruit, fungi — plus extra biome environment props.
 */
export function generateFoodAndBiomeTextures(scene: Phaser.Scene): void {
  for (const subtype of FOOD_SUBTYPE_LIST) {
    reg(scene, foodTextureKey(subtype), drawFoodSubtypeCanvas(subtype));
  }
  reg(scene, 'prop_flower_patch', drawFlowerPatchCanvas());
  reg(scene, 'prop_mushroom_clump', drawMushroomClumpCanvas());
  reg(scene, 'prop_boulder', drawBoulderCanvas());
  reg(scene, 'prop_dead_stump', drawDeadStumpCanvas());
  reg(scene, 'prop_bush', drawBushCanvas());
}

function drawShadow(ctx: CanvasRenderingContext2D, cx: number, cy: number, rx: number, ry: number): void {
  ctx.fillStyle = 'rgba(10, 8, 6, 0.34)';
  ctx.beginPath();
  ctx.ellipse(cx + 2, cy + 5, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawFoodSubtypeCanvas(subtype: FoodSubtype): HTMLCanvasElement {
  const size = 68;
  const { canvas, ctx } = mkCanvas(size, size);
  const cx = size / 2;
  const cy = size / 2;

  drawShadow(ctx, cx, cy, 23, 18);

  if (subtype === 'seeds') {
    // Cluster of plump golden grass seeds resting on a dark leaf bed
    ctx.fillStyle = '#3b5727';
    ctx.strokeStyle = '#1a2811';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(cx, cy + 2, 22, 16, 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    const seeds = [
      { x: -9, y: -3, rot: -0.4, c: '#d97706' },
      { x: 2, y: -8, rot: 0.3, c: '#eab308' },
      { x: 10, y: 1, rot: 0.9, c: '#facc15' },
      { x: -4, y: 8, rot: -0.7, c: '#ca8a04' },
      { x: 5, y: 8, rot: 0.2, c: '#fde047' },
      { x: 0, y: 0, rot: -0.1, c: '#f59e0b' },
    ];
    for (const s of seeds) {
      ctx.save();
      ctx.translate(cx + s.x, cy + s.y);
      ctx.rotate(s.rot);
      ctx.fillStyle = s.c;
      ctx.strokeStyle = '#422006';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(0, 0, 7.5, 4.4, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,252,220,0.55)';
      ctx.fillRect(-3, -2, 4, 1.5);
      ctx.restore();
    }
    return canvas;
  }

  if (subtype === 'nectar') {
    // Blooming meadow flower with glistening golden nectar pool at the center
    const petals = 6;
    for (let i = 0; i < petals; i++) {
      const a = (i / petals) * Math.PI * 2 - 0.2;
      ctx.save();
      ctx.translate(cx + Math.cos(a) * 14, cy + Math.sin(a) * 14);
      ctx.rotate(a);
      ctx.fillStyle = i % 2 === 0 ? '#f472b6' : '#fb7185';
      ctx.strokeStyle = '#4c0519';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.ellipse(0, 0, 10.5, 7, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
    const grad = ctx.createRadialGradient(cx - 2, cy - 3, 2, cx, cy, 12);
    grad.addColorStop(0, '#fef9c3');
    grad.addColorStop(0.55, '#facc15');
    grad.addColorStop(1, '#d97706');
    ctx.fillStyle = grad;
    ctx.strokeStyle = '#713f12';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, 11.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    ctx.beginPath();
    ctx.ellipse(cx - 4, cy - 4, 3.2, 2, -0.5, 0, Math.PI * 2);
    ctx.fill();
    return canvas;
  }

  if (subtype === 'honeydew') {
    // Lush green leaf topped with shimmering lime honeydew droplets
    ctx.fillStyle = '#15803d';
    ctx.strokeStyle = '#052e16';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.ellipse(cx, cy + 2, 23, 16, -0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    const drops = [
      { x: -8, y: 1, r: 8.5 },
      { x: 7, y: -4, r: 9.5 },
      { x: 4, y: 9, r: 7 },
    ];
    for (const d of drops) {
      const grad = ctx.createRadialGradient(cx + d.x - 2, cy + d.y - 3, 1, cx + d.x, cy + d.y, d.r);
      grad.addColorStop(0, '#f7fee7');
      grad.addColorStop(0.5, '#a3e635');
      grad.addColorStop(1, '#4d7c0f');
      ctx.fillStyle = grad;
      ctx.strokeStyle = '#1a2e05';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(cx + d.x, cy + d.y, d.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    return canvas;
  }

  if (subtype === 'insect') {
    // Protein-rich beetle grub / fallen prey carcass
    ctx.fillStyle = '#7f1d1d';
    ctx.strokeStyle = '#1c0a0a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(cx, cy + 2, 20, 14, -0.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Segmented pale-pink meat ribs
    ctx.fillStyle = '#fda4af';
    ctx.strokeStyle = '#881337';
    ctx.lineWidth = 1.6;
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath();
      ctx.ellipse(cx + i * 6.5, cy + (i % 2) * 1.5, 5.2, 8.5 - Math.abs(i), 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    // Tiny chitin legs sticking out
    ctx.strokeStyle = '#1c1917';
    ctx.lineWidth = 2;
    for (const lx of [-10, 0, 10]) {
      ctx.beginPath();
      ctx.moveTo(cx + lx, cy + 7);
      ctx.lineTo(cx + lx + 3, cy + 16);
      ctx.moveTo(cx + lx, cy - 7);
      ctx.lineTo(cx + lx - 2, cy - 15);
      ctx.stroke();
    }
    return canvas;
  }

  if (subtype === 'fruit') {
    // Plump fallen berry / orchard fruit with green leaf & shiny highlight
    ctx.fillStyle = '#ea580c';
    ctx.strokeStyle = '#431407';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(cx, cy + 3, 18.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fb923c';
    ctx.beginPath();
    ctx.arc(cx - 5, cy - 2, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.65)';
    ctx.beginPath();
    ctx.ellipse(cx - 8, cy - 6, 4.5, 2.5, -0.5, 0, Math.PI * 2);
    ctx.fill();
    // Leaf + stem
    ctx.fillStyle = '#22c55e';
    ctx.strokeStyle = '#14532d';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(cx + 8, cy - 16, 9, 4.8, -0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#451a03';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(cx, cy - 12);
    ctx.lineTo(cx + 2, cy - 21);
    ctx.stroke();
    return canvas;
  }

  // fungi — clustered glowing forest mushrooms
  const caps = [
    { x: -10, y: 5, r: 9.5, c: '#a855f7' },
    { x: 10, y: 3, r: 10, c: '#9333ea' },
    { x: 0, y: -7, r: 12.5, c: '#c084fc' },
  ];
  for (const m of caps) {
    ctx.fillStyle = m.c;
    ctx.strokeStyle = '#2e1065';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx + m.x, cy + m.y, m.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#f3e8ff';
    ctx.beginPath();
    ctx.arc(cx + m.x - m.r * 0.3, cy + m.y - m.r * 0.28, m.r * 0.22, 0, Math.PI * 2);
    ctx.arc(cx + m.x + m.r * 0.28, cy + m.y + m.r * 0.12, m.r * 0.16, 0, Math.PI * 2);
    ctx.fill();
  }
  return canvas;
}

function drawFlowerPatchCanvas(): HTMLCanvasElement {
  const { canvas, ctx } = mkCanvas(48, 48);
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.beginPath();
  ctx.ellipse(25, 28, 17, 13, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#3f6212';
  ctx.beginPath();
  ctx.ellipse(24, 26, 15, 12, 0.2, 0, Math.PI * 2);
  ctx.fill();
  const blooms = [
    { x: 17, y: 20, c: '#fef08a' },
    { x: 30, y: 22, c: '#f9a8d4' },
    { x: 23, y: 31, c: '#fde68a' },
  ];
  for (const b of blooms) {
    ctx.fillStyle = b.c;
    ctx.strokeStyle = '#365314';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(b.x, b.y, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ca8a04';
    ctx.beginPath();
    ctx.arc(b.x, b.y, 1.8, 0, Math.PI * 2);
    ctx.fill();
  }
  return canvas;
}

function drawMushroomClumpCanvas(): HTMLCanvasElement {
  const { canvas, ctx } = mkCanvas(44, 44);
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath();
  ctx.ellipse(23, 27, 15, 10, 0, 0, Math.PI * 2);
  ctx.fill();
  for (const [x, y, r, c] of [
    [16, 24, 6.5, '#b45309'],
    [28, 25, 5.5, '#92400e'],
    [22, 16, 7.5, '#d97706'],
  ] as const) {
    ctx.fillStyle = c;
    ctx.strokeStyle = '#29150b';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fef3c7';
    ctx.fillRect(x - 2, y - 2, 2, 2);
  }
  return canvas;
}

function drawBoulderCanvas(): HTMLCanvasElement {
  const { canvas, ctx } = mkCanvas(58, 52);
  ctx.fillStyle = 'rgba(0,0,0,0.34)';
  ctx.beginPath();
  ctx.ellipse(31, 31, 22, 16, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#64748b';
  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(10, 28);
  ctx.lineTo(18, 12);
  ctx.lineTo(38, 10);
  ctx.lineTo(49, 25);
  ctx.lineTo(42, 40);
  ctx.lineTo(18, 41);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#94a3b8';
  ctx.beginPath();
  ctx.moveTo(19, 14);
  ctx.lineTo(36, 13);
  ctx.lineTo(34, 24);
  ctx.lineTo(15, 25);
  ctx.closePath();
  ctx.fill();
  return canvas;
}

function drawDeadStumpCanvas(): HTMLCanvasElement {
  const { canvas, ctx } = mkCanvas(56, 56);
  ctx.fillStyle = 'rgba(0,0,0,0.36)';
  ctx.beginPath();
  ctx.ellipse(30, 32, 21, 16, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#5c3a21';
  ctx.strokeStyle = '#241409';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(28, 28, 18, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#8b5e3c';
  ctx.beginPath();
  ctx.arc(28, 27, 13, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#5c3a21';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(28, 27, 8, 0, Math.PI * 2);
  ctx.arc(28, 27, 3.5, 0, Math.PI * 2);
  ctx.stroke();
  return canvas;
}

function drawBushCanvas(): HTMLCanvasElement {
  const { canvas, ctx } = mkCanvas(56, 52);
  ctx.fillStyle = 'rgba(0,0,0,0.32)';
  ctx.beginPath();
  ctx.ellipse(30, 30, 22, 16, 0, 0, Math.PI * 2);
  ctx.fill();
  for (const [x, y, r, c] of [
    [18, 27, 12, '#2d5a27'],
    [38, 27, 12, '#2d5a27'],
    [28, 20, 14, '#3a7230'],
    [24, 31, 11, '#34662c'],
  ] as const) {
    ctx.fillStyle = c;
    ctx.strokeStyle = '#152e12';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  ctx.fillStyle = '#4ade80';
  ctx.fillRect(23, 15, 3, 2);
  ctx.fillRect(32, 19, 2.5, 2);
  return canvas;
}
