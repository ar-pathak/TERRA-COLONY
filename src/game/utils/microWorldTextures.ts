import type Phaser from 'phaser';

export const BOSS_TEXTURE_KEYS = {
  stag_beetle: 'boss_stag_beetle',
  praying_mantis: 'boss_praying_mantis',
} as const;

export const LANDMARK_TEXTURE_KEYS: Record<string, string> = {
  'Fallen Apple': 'landmark_fallen_apple',
  'Ancient Log': 'landmark_ancient_log',
  'Dew Pond': 'landmark_dew_pond',
  'Sugar Spill': 'landmark_sugar_spill',
};

export const PROP_TEXTURE_KEYS = {
  bottle_cap: 'prop_bottle_cap',
  pencil: 'prop_pencil',
  autumn_leaf: 'prop_autumn_leaf',
  moss_pebble: 'prop_moss_pebble',
  twig: 'prop_twig',
  flower_patch: 'prop_flower_patch',
  mushroom_clump: 'prop_mushroom_clump',
  boulder: 'prop_boulder',
  dead_stump: 'prop_dead_stump',
  bush: 'prop_bush',
} as const;

export const FEAST_TEXTURE_KEYS = {
  ice_cream: 'feast_ice_cream',
  biscuit: 'feast_biscuit',
} as const;

function makeCanvas(w: number, h: number) {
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
 * Generates crisp hand-inked 2.5D textures (Hollow Knight / Don't Starve inspired)
 * for World Bosses, Outpost Landmarks, storytelling Props, and Dropped Feast jackpots.
 */
export function generateMicroWorldTextures(scene: Phaser.Scene): void {
  reg(scene, BOSS_TEXTURE_KEYS.stag_beetle, drawStagBeetle());
  reg(scene, BOSS_TEXTURE_KEYS.praying_mantis, drawPrayingMantis());
  reg(scene, LANDMARK_TEXTURE_KEYS['Fallen Apple'], drawFallenApple());
  reg(scene, LANDMARK_TEXTURE_KEYS['Ancient Log'], drawAncientLog());
  reg(scene, LANDMARK_TEXTURE_KEYS['Dew Pond'], drawDewPond());
  reg(scene, LANDMARK_TEXTURE_KEYS['Sugar Spill'], drawSugarSpill());
  reg(scene, PROP_TEXTURE_KEYS.bottle_cap, drawBottleCap());
  reg(scene, PROP_TEXTURE_KEYS.pencil, drawSnappedPencil());
  reg(scene, PROP_TEXTURE_KEYS.autumn_leaf, drawAutumnLeaf());
  reg(scene, PROP_TEXTURE_KEYS.moss_pebble, drawMossPebble());
  reg(scene, PROP_TEXTURE_KEYS.twig, drawTwig());
  reg(scene, FEAST_TEXTURE_KEYS.ice_cream, drawIceCream());
  reg(scene, FEAST_TEXTURE_KEYS.biscuit, drawBiscuit());
}

function drawStagBeetle(): HTMLCanvasElement {
  const { canvas, ctx } = makeCanvas(120, 100);
  ctx.save();
  ctx.translate(58, 50);

  // Heavy inked legs
  ctx.strokeStyle = '#140e0b';
  ctx.lineWidth = 4.6;
  ctx.lineCap = 'round';
  for (const side of [-1, 1]) {
    for (const [lx, sx, sy] of [[8, 22, 24], [-4, -4, 30], [-18, -26, 26]]) {
      ctx.beginPath();
      ctx.moveTo(lx, side * 12);
      ctx.lineTo(sx, side * sy);
      ctx.lineTo(sx + 6, side * (sy + 12));
      ctx.stroke();
    }
  }

  // Dramatic curved antler mandibles
  ctx.fillStyle = '#5c2614';
  ctx.strokeStyle = '#120b08';
  ctx.lineWidth = 2.8;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(20, side * 9);
    ctx.quadraticCurveTo(44, side * 24, 56, side * 7);
    ctx.lineTo(48, side * 4);
    ctx.quadraticCurveTo(38, side * 16, 22, side * 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // Wing-case shell (elytra)
  const shellGrad = ctx.createRadialGradient(-10, -8, 4, -8, 0, 30);
  shellGrad.addColorStop(0, '#7c341d');
  shellGrad.addColorStop(0.6, '#3d190f');
  shellGrad.addColorStop(1, '#1d0c08');
  ctx.fillStyle = shellGrad;
  ctx.strokeStyle = '#120b08';
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.ellipse(-10, 0, 26, 20, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Wing seam & amber rim highlight
  ctx.strokeStyle = '#140c09';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(-36, 0);
  ctx.lineTo(14, 0);
  ctx.stroke();
  ctx.fillStyle = 'rgba(253, 186, 116, 0.34)';
  ctx.beginPath();
  ctx.ellipse(-16, -9, 13, 4.5, -0.15, 0, Math.PI * 2);
  ctx.fill();

  // Pronotum / head shield
  ctx.fillStyle = '#2d140c';
  ctx.strokeStyle = '#120b08';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.ellipse(15, 0, 12, 16, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Glowing amber boss eyes
  ctx.fillStyle = '#fbbf24';
  ctx.beginPath();
  ctx.arc(22, -9, 2.5, 0, Math.PI * 2);
  ctx.arc(22, 9, 2.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
  return canvas;
}

function drawPrayingMantis(): HTMLCanvasElement {
  const { canvas, ctx } = makeCanvas(112, 96);
  ctx.save();
  ctx.translate(54, 48);

  // Long thin walking legs
  ctx.strokeStyle = '#122114';
  ctx.lineWidth = 3.2;
  ctx.lineCap = 'round';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(-6, side * 6);
    ctx.lineTo(-14, side * 24);
    ctx.lineTo(-26, side * 34);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-14, side * 6);
    ctx.lineTo(-26, side * 20);
    ctx.lineTo(-40, side * 26);
    ctx.stroke();
  }

  // Lethal scythe raptorial forelegs
  ctx.fillStyle = '#4ade80';
  ctx.strokeStyle = '#0d1a0f';
  ctx.lineWidth = 2.6;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(14, side * 6);
    ctx.lineTo(36, side * 22);
    ctx.lineTo(48, side * 6);
    ctx.lineTo(34, side * 12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // Abdomen
  ctx.fillStyle = '#166534';
  ctx.strokeStyle = '#0d1a0f';
  ctx.lineWidth = 2.8;
  ctx.beginPath();
  ctx.ellipse(-20, 0, 20, 10, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Elongated thorax
  ctx.fillStyle = '#22c55e';
  ctx.beginPath();
  ctx.roundRect(-2, -5.5, 24, 11, 5);
  ctx.fill();
  ctx.stroke();

  // Triangular head
  ctx.fillStyle = '#4ade80';
  ctx.beginPath();
  ctx.moveTo(28, 0);
  ctx.lineTo(18, -10);
  ctx.lineTo(18, 10);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Glowing crimson eyes
  ctx.fillStyle = '#f87171';
  ctx.beginPath();
  ctx.arc(21, -7, 2.6, 0, Math.PI * 2);
  ctx.arc(21, 7, 2.6, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
  return canvas;
}

function drawFallenApple(): HTMLCanvasElement {
  const { canvas, ctx } = makeCanvas(96, 96);
  ctx.save();
  ctx.translate(48, 48);

  // Juicy crimson apple body
  const grad = ctx.createRadialGradient(-8, -8, 4, 0, 0, 34);
  grad.addColorStop(0, '#f87171');
  grad.addColorStop(0.55, '#dc2626');
  grad.addColorStop(1, '#7f1d1d');
  ctx.fillStyle = grad;
  ctx.strokeStyle = '#1c0f0c';
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.arc(-4, 2, 28, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Bitten cream flesh crescent
  ctx.fillStyle = '#fef3c7';
  ctx.strokeStyle = '#78350f';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(20, 6, 15, Math.PI * 0.5, Math.PI * 1.5);
  ctx.quadraticCurveTo(10, 6, 20, 21);
  ctx.fill();
  ctx.stroke();

  // Specular shine
  ctx.fillStyle = 'rgba(255,255,255,0.45)';
  ctx.beginPath();
  ctx.ellipse(-14, -10, 7, 4, -0.5, 0, Math.PI * 2);
  ctx.fill();

  // Stem & bright green leaf
  ctx.strokeStyle = '#451a03';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-4, -18);
  ctx.quadraticCurveTo(-2, -32, 6, -34);
  ctx.stroke();
  ctx.fillStyle = '#4ade80';
  ctx.strokeStyle = '#14532d';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(10, -25, 11, 5.5, -0.45, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.restore();
  return canvas;
}

function drawAncientLog(): HTMLCanvasElement {
  const { canvas, ctx } = makeCanvas(116, 72);
  ctx.save();
  ctx.translate(58, 36);
  ctx.rotate(-0.18);

  ctx.fillStyle = '#5a3a26';
  ctx.strokeStyle = '#1a110c';
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.roundRect(-48, -19, 96, 38, 12);
  ctx.fill();
  ctx.stroke();

  // Hollow dark end opening
  ctx.fillStyle = '#21150e';
  ctx.beginPath();
  ctx.ellipse(42, 0, 8, 15, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Bark striations
  ctx.strokeStyle = '#331f13';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-36, -8);
  ctx.lineTo(18, -10);
  ctx.moveTo(-40, 6);
  ctx.lineTo(24, 4);
  ctx.stroke();

  // Lush moss blanket
  ctx.fillStyle = '#4d7c0f';
  ctx.strokeStyle = '#1a2e05';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.ellipse(-18, -14, 18, 9, 0.1, 0, Math.PI * 2);
  ctx.ellipse(8, 13, 14, 8, -0.15, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.restore();
  return canvas;
}

function drawDewPond(): HTMLCanvasElement {
  const { canvas, ctx } = makeCanvas(108, 88);
  ctx.save();
  ctx.translate(54, 44);

  // Mud rim
  ctx.fillStyle = '#453626';
  ctx.strokeStyle = '#1a140e';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.ellipse(0, 0, 44, 34, 0.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Shimmering crystalline pool
  const grad = ctx.createRadialGradient(-10, -8, 4, 0, 0, 38);
  grad.addColorStop(0, '#e0f2fe');
  grad.addColorStop(0.45, '#38bdf8');
  grad.addColorStop(1, '#0369a1');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.ellipse(0, 0, 38, 28, 0.1, 0, Math.PI * 2);
  ctx.fill();

  // Lily pad
  ctx.fillStyle = '#4d7c0f';
  ctx.strokeStyle = '#14532d';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(14, -4);
  ctx.arc(14, -4, 11, 0.4, Math.PI * 2 - 0.3);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Ripple arcs
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(-10, 6, 12, -0.4, 1.4);
  ctx.stroke();

  ctx.restore();
  return canvas;
}

function drawSugarSpill(): HTMLCanvasElement {
  const { canvas, ctx } = makeCanvas(96, 86);
  ctx.save();
  ctx.translate(48, 43);

  const lumps = [
    [-10, 4, 15, '#fef9c3'],
    [12, 2, 13, '#ffffff'],
    [0, -10, 12, '#fef08a'],
    [0, 10, 11, '#f5f5f4'],
  ] as const;

  for (const [x, y, r, col] of lumps) {
    ctx.fillStyle = col;
    ctx.strokeStyle = '#57534e';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(x - r * 0.7, y - r * 0.7, r * 1.4, r * 1.4, 4);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
  return canvas;
}

function drawBottleCap(): HTMLCanvasElement {
  const { canvas, ctx } = makeCanvas(56, 56);
  ctx.save();
  ctx.translate(28, 28);

  // Scalloped vintage rusted tin cap
  ctx.fillStyle = '#991b1b';
  ctx.strokeStyle = '#1c120e';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  const teeth = 16;
  for (let i = 0; i < teeth * 2; i++) {
    const a = (i / (teeth * 2)) * Math.PI * 2;
    const r = i % 2 === 0 ? 22 : 18.5;
    if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#b91c1c';
  ctx.strokeStyle = '#f5f5f4';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(0, 0, 14, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Subtle rust fleck
  ctx.fillStyle = 'rgba(120, 53, 15, 0.55)';
  ctx.beginPath();
  ctx.arc(6, 5, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  return canvas;
}

function drawSnappedPencil(): HTMLCanvasElement {
  const { canvas, ctx } = makeCanvas(128, 36);
  ctx.save();
  ctx.translate(64, 18);

  // Pink eraser + silver ferrule
  ctx.fillStyle = '#f472b6';
  ctx.strokeStyle = '#1a120d';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.roundRect(-54, -8, 16, 16, 3);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#cbd5e1';
  ctx.fillRect(-40, -8, 10, 16);
  ctx.strokeRect(-40, -8, 10, 16);

  // Yellow wooden body
  ctx.fillStyle = '#facc15';
  ctx.fillRect(-30, -8, 66, 16);
  ctx.strokeRect(-30, -8, 66, 16);
  ctx.strokeStyle = '#ca8a04';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(-30, -2.5);
  ctx.lineTo(36, -2.5);
  ctx.moveTo(-30, 2.5);
  ctx.lineTo(36, 2.5);
  ctx.stroke();

  // Sharpened wood tip + graphite lead
  ctx.fillStyle = '#fed7aa';
  ctx.strokeStyle = '#1a120d';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(36, -8);
  ctx.lineTo(58, 0);
  ctx.lineTo(36, 8);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#1f2937';
  ctx.beginPath();
  ctx.moveTo(50, -3);
  ctx.lineTo(58, 0);
  ctx.lineTo(50, 3);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  return canvas;
}

function drawAutumnLeaf(): HTMLCanvasElement {
  const { canvas, ctx } = makeCanvas(56, 44);
  ctx.save();
  ctx.translate(28, 22);
  ctx.fillStyle = '#c2410c';
  ctx.strokeStyle = '#29120a';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(-22, 2);
  ctx.quadraticCurveTo(0, -18, 22, -2);
  ctx.quadraticCurveTo(2, 18, -22, 2);
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = '#fed7aa';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(-18, 1);
  ctx.lineTo(18, -1);
  ctx.stroke();
  ctx.restore();
  return canvas;
}

function drawMossPebble(): HTMLCanvasElement {
  const { canvas, ctx } = makeCanvas(48, 42);
  ctx.save();
  ctx.translate(24, 21);
  ctx.fillStyle = '#78716c';
  ctx.strokeStyle = '#1c1917';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.ellipse(0, 0, 17, 13, -0.15, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#4d7c0f';
  ctx.beginPath();
  ctx.ellipse(-6, -5, 9, 5, -0.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  return canvas;
}

function drawTwig(): HTMLCanvasElement {
  const { canvas, ctx } = makeCanvas(64, 30);
  ctx.save();
  ctx.translate(32, 15);
  ctx.strokeStyle = '#1c120b';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-26, 4);
  ctx.lineTo(24, -4);
  ctx.moveTo(4, -1);
  ctx.lineTo(16, -11);
  ctx.stroke();
  ctx.strokeStyle = '#785032';
  ctx.lineWidth = 2.6;
  ctx.stroke();
  ctx.restore();
  return canvas;
}

function drawIceCream(): HTMLCanvasElement {
  const { canvas, ctx } = makeCanvas(92, 92);
  ctx.save();
  ctx.translate(46, 46);
  // Melted cream puddle
  ctx.fillStyle = 'rgba(254, 243, 199, 0.85)';
  ctx.strokeStyle = '#78350f';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(0, 6, 36, 26, 0.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  // Pink scoop + waffle cone
  ctx.fillStyle = '#f9a8d4';
  ctx.strokeStyle = '#4c0519';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(-8, -2, 18, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#d97706';
  ctx.beginPath();
  ctx.moveTo(2, -10);
  ctx.lineTo(32, -24);
  ctx.lineTo(18, 12);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
  return canvas;
}

function drawBiscuit(): HTMLCanvasElement {
  const { canvas, ctx } = makeCanvas(92, 92);
  ctx.save();
  ctx.translate(46, 46);
  ctx.fillStyle = '#d97706';
  ctx.strokeStyle = '#451a03';
  ctx.lineWidth = 2.8;
  ctx.beginPath();
  ctx.arc(-4, 2, 28, 0.2, Math.PI * 1.85);
  ctx.lineTo(-4, 2);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Crumbs & holes
  ctx.fillStyle = '#78350f';
  for (const [x, y] of [[-12, -8], [4, -10], [-8, 10], [8, 6]]) {
    ctx.beginPath();
    ctx.arc(x, y, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#f59e0b';
  ctx.beginPath();
  ctx.arc(24, 14, 7, 0, Math.PI * 2);
  ctx.arc(20, -14, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  return canvas;
}
