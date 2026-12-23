import type Phaser from 'phaser';
import type { BuildingType, FactionId, ResourceType, UnitType } from '../../types/game';
import { FACTIONS } from '../../config/factions';

export function unitTextureKey(factionId: FactionId, unitType: UnitType, frame: 0 | 1): string {
  return `unit_${factionId}_${unitType}_${frame}`;
}

export function buildingTextureKey(factionId: FactionId, buildingType: BuildingType): string {
  return `bldg_${factionId}_${buildingType}`;
}

export function resourceTextureKey(resourceType: ResourceType): string {
  return `res_${resourceType}`;
}

function makeCanvas(width: number, height: number): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  return { canvas, ctx };
}

function registerCanvasTexture(scene: Phaser.Scene, key: string, canvas: HTMLCanvasElement): void {
  if (scene.textures.exists(key)) {
    scene.textures.remove(key);
  }
  scene.textures.addCanvas(key, canvas);
}

/**
 * Generates crisp, visually distinct top-down procedural textures for all units,
 * buildings, and resource nodes (zero external image URLs).
 */
export function generateAllGameTextures(scene: Phaser.Scene): void {
  const factions: FactionId[] = ['black_ants', 'termites'];
  const unitTypes: UnitType[] = ['worker', 'soldier', 'scout'];
  const buildingTypes: BuildingType[] = ['hq', 'nursery', 'storage', 'wall'];
  const resourceTypes: ResourceType[] = ['food', 'material', 'water'];

  for (const factionId of factions) {
    for (const unitType of unitTypes) {
      registerCanvasTexture(scene, unitTextureKey(factionId, unitType, 0), drawUnitCanvas(factionId, unitType, 0));
      registerCanvasTexture(scene, unitTextureKey(factionId, unitType, 1), drawUnitCanvas(factionId, unitType, 1));
    }
    for (const buildingType of buildingTypes) {
      registerCanvasTexture(scene, buildingTextureKey(factionId, buildingType), drawBuildingCanvas(factionId, buildingType));
    }
  }

  for (const resourceType of resourceTypes) {
    registerCanvasTexture(scene, resourceTextureKey(resourceType), drawResourceCanvas(resourceType));
  }
}

/**
 * Units face RIGHT (+X) so Phaser rotation = movement angle works cleanly.
 */
function drawUnitCanvas(factionId: FactionId, unitType: UnitType, frame: 0 | 1): HTMLCanvasElement {
  const size = unitType === 'soldier' ? 48 : 40;
  const { canvas, ctx } = makeCanvas(size, size);
  const cx = size / 2;
  const cy = size / 2;
  const faction = FACTIONS[factionId];
  const isAnt = factionId === 'black_ants';

  ctx.save();
  ctx.translate(cx, cy);

  // Soft ground contact shadow
  ctx.fillStyle = 'rgba(0, 0, 0, 0.34)';
  ctx.beginPath();
  ctx.ellipse(-1, 3, unitType === 'soldier' ? 14 : 11, unitType === 'soldier' ? 8 : 6.5, 0, 0, Math.PI * 2);
  ctx.fill();

  const legSwing = frame === 0 ? 1 : -1;
  const legColor = isAnt ? '#12151c' : '#8c6943';

  // Draw 6 articulated insect legs
  ctx.strokeStyle = legColor;
  ctx.lineWidth = unitType === 'soldier' ? 2.2 : 1.7;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const legSets = [
    { x: 4, spread: unitType === 'scout' ? 10 : 8.5, sweep: 4 * legSwing },
    { x: -1, spread: unitType === 'soldier' ? 12 : 10, sweep: -3.5 * legSwing },
    { x: -6, spread: unitType === 'scout' ? 11.5 : 10, sweep: 4.5 * legSwing },
  ];

  for (const leg of legSets) {
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(leg.x, side * 2.5);
      ctx.lineTo(leg.x + leg.sweep * 0.55, side * (leg.spread * 0.72));
      ctx.lineTo(leg.x + leg.sweep + (leg.x < 0 ? -3 : 2.5), side * leg.spread);
      ctx.stroke();
    }
  }

  // Antennae
  ctx.strokeStyle = isAnt ? '#4a5a78' : '#a17a4d';
  ctx.lineWidth = 1.4;
  const headX = unitType === 'soldier' ? 9.5 : unitType === 'scout' ? 10 : 8;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(headX + 2, side * 2.2);
    ctx.quadraticCurveTo(headX + 8, side * 5.2, headX + 11, side * (unitType === 'scout' ? 8.5 : 6.8));
    ctx.stroke();
  }

  // Mandibles
  if (unitType === 'soldier') {
    ctx.fillStyle = isAnt ? '#93c5fd' : '#571f0e';
    ctx.strokeStyle = isAnt ? '#1e293b' : '#301007';
    ctx.lineWidth = 1;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(headX + 3, side * 3.5);
      ctx.quadraticCurveTo(headX + 12, side * 6.5, headX + 14.5, side * 1.4);
      ctx.quadraticCurveTo(headX + 10, side * 2.8, headX + 4, side * 1.2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  } else {
    ctx.strokeStyle = isAnt ? '#64748b' : '#7c3f1c';
    ctx.lineWidth = 1.6;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(headX + 2, side * 2);
      ctx.lineTo(headX + 6.2, side * 1.1);
      ctx.stroke();
    }
  }

  // Body segments: Gaster / Abdomen (rear), Thorax (middle), Head (front)
  const gasterRx = unitType === 'scout' ? 6.2 : unitType === 'soldier' ? 7.4 : 6.6;
  const gasterRy = unitType === 'scout' ? 4.2 : unitType === 'soldier' ? 5.6 : 5.0;
  const gasterX = unitType === 'scout' ? -10 : -8.5;

  // Outline glow ring for high-contrast readability over any terrain
  const outlineColor = isAnt ? 'rgba(147, 197, 253, 0.45)' : 'rgba(255, 224, 170, 0.45)';

  // Abdomen / Gaster
  ctx.fillStyle = faction.palette.secondary;
  ctx.strokeStyle = outlineColor;
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.ellipse(gasterX, 0, gasterRx, gasterRy, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Segment bands on abdomen
  ctx.strokeStyle = isAnt ? 'rgba(147, 197, 253, 0.25)' : 'rgba(120, 72, 35, 0.48)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(gasterX - 1.5, -gasterRy + 1.2);
  ctx.lineTo(gasterX - 1.5, gasterRy - 1.2);
  ctx.moveTo(gasterX + 2.2, -gasterRy + 1.4);
  ctx.lineTo(gasterX + 2.2, gasterRy - 1.4);
  ctx.stroke();

  // Thorax
  const thoraxRx = unitType === 'soldier' ? 5.5 : unitType === 'scout' ? 5.2 : 4.2;
  const thoraxRy = unitType === 'soldier' ? 4.1 : unitType === 'scout' ? 2.8 : 3.1;
  ctx.fillStyle = faction.palette.primary;
  ctx.strokeStyle = outlineColor;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.ellipse(0.5, 0, thoraxRx, thoraxRy, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Soldier armored shoulder ridge / role mark
  if (unitType === 'soldier') {
    ctx.fillStyle = isAnt ? '#3b82f6' : '#dc2626';
    ctx.beginPath();
    ctx.ellipse(-0.5, 0, 2.2, 2.9, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (unitType === 'scout') {
    ctx.fillStyle = isAnt ? '#38bdf8' : '#f59e0b';
    ctx.beginPath();
    ctx.moveTo(2.5, 0);
    ctx.lineTo(-2.5, -2);
    ctx.lineTo(-2.5, 2);
    ctx.closePath();
    ctx.fill();
  }

  // Head
  const headRx = unitType === 'soldier' ? 6.2 : unitType === 'scout' ? 4.1 : 4.5;
  const headRy = unitType === 'soldier' ? 5.5 : unitType === 'scout' ? 3.2 : 3.8;
  ctx.fillStyle = faction.palette.head;
  ctx.strokeStyle = outlineColor;
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.ellipse(headX, 0, headRx, headRy, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Specular carapace shine
  ctx.fillStyle = isAnt ? 'rgba(219, 234, 254, 0.35)' : 'rgba(255, 245, 220, 0.32)';
  ctx.beginPath();
  ctx.ellipse(gasterX - 1.5, -gasterRy * 0.42, gasterRx * 0.45, 1.35, -0.15, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(headX - 1, -headRy * 0.38, headRx * 0.42, 1.2, -0.1, 0, Math.PI * 2);
  ctx.fill();

  // Eyes
  ctx.fillStyle = isAnt ? '#e0f2fe' : '#1f120b';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(headX + (unitType === 'soldier' ? 2.5 : 1.8), side * (headRy * 0.58), unitType === 'scout' ? 1.3 : 1.0, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
  return canvas;
}

function drawBuildingCanvas(factionId: FactionId, buildingType: BuildingType): HTMLCanvasElement {
  const isAnt = factionId === 'black_ants';
  const faction = FACTIONS[factionId];

  if (buildingType === 'hq') {
    const size = 128;
    const { canvas, ctx } = makeCanvas(size, size);
    const cx = size / 2;
    const cy = size / 2;

    // Ground dirt halo / shadow
    const shadowGrad = ctx.createRadialGradient(cx, cy + 5, 28, cx, cy + 5, 60);
    shadowGrad.addColorStop(0, 'rgba(0,0,0,0.48)');
    shadowGrad.addColorStop(0.72, 'rgba(0,0,0,0.22)');
    shadowGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = shadowGrad;
    ctx.beginPath();
    ctx.arc(cx, cy + 5, 60, 0, Math.PI * 2);
    ctx.fill();

    // Outer mound rim (layered terraced soil / termite mud castle)
    const outerGrad = ctx.createRadialGradient(cx - 12, cy - 12, 10, cx, cy, 52);
    if (isAnt) {
      outerGrad.addColorStop(0, '#856547');
      outerGrad.addColorStop(0.58, '#5a412c');
      outerGrad.addColorStop(1, '#322417');
    } else {
      outerGrad.addColorStop(0, '#966b52');
      outerGrad.addColorStop(0.55, '#614132');
      outerGrad.addColorStop(1, '#342119');
    }
    ctx.fillStyle = outerGrad;
    ctx.beginPath();
    ctx.arc(cx, cy, 51, 0, Math.PI * 2);
    ctx.fill();

    // Subtle organic mound ridges
    ctx.strokeStyle = faction.palette.accent;
    ctx.globalAlpha = 0.55;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cx, cy, 48, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;

    // Buttress ridges around mound
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + (isAnt ? 0.2 : 0);
      ctx.strokeStyle = isAnt ? '#3b2b1c' : '#432b20';
      ctx.lineWidth = isAnt ? 4 : 6;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * 26, cy + Math.sin(a) * 26);
      ctx.lineTo(cx + Math.cos(a) * 46, cy + Math.sin(a) * 46);
      ctx.stroke();
    }

    // Inner sunken chamber bowl
    const innerGrad = ctx.createRadialGradient(cx, cy + 4, 4, cx, cy, 29);
    innerGrad.addColorStop(0, '#120d0a');
    innerGrad.addColorStop(0.65, '#241a13');
    innerGrad.addColorStop(1, isAnt ? '#5b422d' : '#6f4c3b');
    ctx.fillStyle = innerGrad;
    ctx.beginPath();
    ctx.arc(cx, cy, 28, 0, Math.PI * 2);
    ctx.fill();

    // Tiny pearlescent eggs around chamber rim
    ctx.fillStyle = isAnt ? '#e2e8f0' : '#fef3c7';
    for (let i = 0; i < 5; i++) {
      const ea = 0.4 + i * 0.45;
      ctx.beginPath();
      ctx.ellipse(cx + Math.cos(ea) * 19, cy + Math.sin(ea) * 19, 3.2, 2.2, ea + 0.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Stylized Queen inside the chamber crown
    ctx.save();
    ctx.translate(cx, cy - 1);
    ctx.rotate(-Math.PI * 0.28);
    // Queen abdomen (larger & regal)
    ctx.fillStyle = isAnt ? '#1e293b' : '#d6b482';
    ctx.strokeStyle = faction.palette.highlight;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.ellipse(-9, 0, 12, 8.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Queen thorax
    ctx.fillStyle = faction.palette.primary;
    ctx.beginPath();
    ctx.ellipse(4, 0, 6.2, 5.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Queen crown crest
    ctx.fillStyle = isAnt ? '#60a5fa' : '#f59e0b';
    ctx.beginPath();
    ctx.ellipse(12, 0, 4.5, 4.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Subtle faction corner pips
    ctx.fillStyle = faction.palette.accent;
    for (let i = 0; i < 4; i++) {
      const pa = i * Math.PI * 0.5 + Math.PI * 0.25;
      ctx.beginPath();
      ctx.arc(cx + Math.cos(pa) * 42, cy + Math.sin(pa) * 42, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }

    return canvas;
  }

  if (buildingType === 'nursery') {
    const size = 92;
    const { canvas, ctx } = makeCanvas(size, size);
    const cx = size / 2;
    const cy = size / 2;

    ctx.fillStyle = 'rgba(0,0,0,0.38)';
    ctx.beginPath();
    ctx.arc(cx, cy + 4, 37, 0, Math.PI * 2);
    ctx.fill();

    // Outer organic ring
    ctx.fillStyle = isAnt ? '#5b4531' : '#654534';
    ctx.strokeStyle = faction.palette.accent;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(cx, cy, 34, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Three warm brood pods
    const pods = [
      { x: -11, y: -9, r: 12 },
      { x: 12, y: -7, r: 11.5 },
      { x: 0, y: 12, r: 13 },
    ];
    for (const p of pods) {
      ctx.fillStyle = '#251c15';
      ctx.beginPath();
      ctx.arc(cx + p.x, cy + p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
      // Larvae/eggs inside
      ctx.fillStyle = isAnt ? '#dbeafe' : '#fef08a';
      ctx.beginPath();
      ctx.ellipse(cx + p.x - 3, cy + p.y - 1, 4.2, 2.8, 0.4, 0, Math.PI * 2);
      ctx.ellipse(cx + p.x + 3.5, cy + p.y + 2, 3.8, 2.6, -0.3, 0, Math.PI * 2);
      ctx.fill();
    }

    return canvas;
  }

  if (buildingType === 'storage') {
    const size = 88;
    const { canvas, ctx } = makeCanvas(size, size);
    const cx = size / 2;
    const cy = size / 2;

    ctx.fillStyle = 'rgba(0,0,0,0.36)';
    ctx.beginPath();
    ctx.arc(cx, cy + 4, 34, 0, Math.PI * 2);
    ctx.fill();

    // Raised octagonal rim
    ctx.fillStyle = isAnt ? '#5a4635' : '#644637';
    ctx.strokeStyle = faction.palette.accent;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
      const px = cx + Math.cos(a) * 32;
      const py = cy + Math.sin(a) * 32;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Sunken pit center
    ctx.fillStyle = '#241a13';
    ctx.beginPath();
    ctx.arc(cx, cy, 22, 0, Math.PI * 2);
    ctx.fill();

    // Stored supplies: food crumbs, wood chips, water dew
    ctx.fillStyle = '#eab308';
    ctx.beginPath();
    ctx.arc(cx - 8, cy - 5, 6.2, 0, Math.PI * 2);
    ctx.arc(cx - 2, cy - 9, 4.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#b47b4e';
    ctx.fillRect(cx + 2, cy - 8, 11, 5);
    ctx.fillRect(cx + 4, cy - 1, 9, 4.5);

    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.arc(cx - 2, cy + 9, 6.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#bae6fd';
    ctx.beginPath();
    ctx.arc(cx - 4, cy + 7, 2.2, 0, Math.PI * 2);
    ctx.fill();

    return canvas;
  }

  // Defense Wall
  const size = 64;
  const { canvas, ctx } = makeCanvas(size, size);
  const cx = size / 2;
  const cy = size / 2;

  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  ctx.beginPath();
  ctx.roundRect(cx - 25, cy - 22, 50, 48, 10);
  ctx.fill();

  // Fortified mud/bark block
  ctx.fillStyle = isAnt ? '#6b553f' : '#734d39';
  ctx.strokeStyle = isAnt ? '#93c5fd' : '#f87171';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.roundRect(cx - 24, cy - 24, 48, 48, 9);
  ctx.fill();
  ctx.stroke();

  // Inner battlement bevel & pebbles
  ctx.fillStyle = isAnt ? '#4a3a2a' : '#4d3225';
  ctx.beginPath();
  ctx.roundRect(cx - 17, cy - 17, 34, 34, 6);
  ctx.fill();

  // Fortified spikes / bark ribs
  ctx.fillStyle = isAnt ? '#8f7559' : '#9c6e53';
  for (const dx of [-12, 0, 12]) {
    for (const dy of [-12, 12]) {
      ctx.beginPath();
      ctx.arc(cx + dx, cy + dy, 3.8, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.fillStyle = faction.palette.accent;
  ctx.beginPath();
  ctx.arc(cx, cy, 4.5, 0, Math.PI * 2);
  ctx.fill();

  return canvas;
}

function drawResourceCanvas(resourceType: ResourceType): HTMLCanvasElement {
  const size = 68;
  const { canvas, ctx } = makeCanvas(size, size);
  const cx = size / 2;
  const cy = size / 2;

  // Soft ground shadow
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath();
  ctx.ellipse(cx, cy + 5, 24, 19, 0, 0, Math.PI * 2);
  ctx.fill();

  if (resourceType === 'food') {
    // Leaf coaster under golden crumbs & amber nectar
    ctx.fillStyle = '#3f5f2e';
    ctx.beginPath();
    ctx.ellipse(cx, cy + 2, 22, 17, 0.25, 0, Math.PI * 2);
    ctx.fill();

    const crumbs = [
      { x: -8, y: 2, r: 9.5, c: '#d97706' },
      { x: 9, y: -2, r: 10.5, c: '#eab308' },
      { x: 0, y: 9, r: 8.5, c: '#f59e0b' },
      { x: -4, y: -9, r: 7.5, c: '#facc15' },
      { x: 8, y: 9, r: 5.5, c: '#fde047' },
    ];
    for (const cr of crumbs) {
      ctx.fillStyle = cr.c;
      ctx.beginPath();
      ctx.arc(cx + cr.x, cy + cr.y, cr.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 250, 210, 0.55)';
      ctx.beginPath();
      ctx.arc(cx + cr.x - cr.r * 0.3, cy + cr.y - cr.r * 0.3, cr.r * 0.28, 0, Math.PI * 2);
      ctx.fill();
    }
    return canvas;
  }

  if (resourceType === 'material') {
    // Mud base mound
    ctx.fillStyle = '#5c402c';
    ctx.beginPath();
    ctx.ellipse(cx, cy + 3, 22, 18, 0, 0, Math.PI * 2);
    ctx.fill();

    // Stacked bark logs / twigs
    const logs = [
      { x: -16, y: -8, w: 30, h: 9, rot: -0.35, c: '#8f5f3c' },
      { x: -14, y: 4, w: 31, h: 9.5, rot: 0.28, c: '#a67249' },
      { x: -9, y: -3, w: 26, h: 8.5, rot: -0.1, c: '#c28d5f' },
    ];
    for (const lg of logs) {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(lg.rot);
      ctx.fillStyle = lg.c;
      ctx.strokeStyle = '#3b2618';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.roundRect(lg.x, lg.y, lg.w, lg.h, 3.5);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // Small mud pebbles
    ctx.fillStyle = '#78553b';
    ctx.beginPath();
    ctx.arc(cx - 11, cy + 12, 5.5, 0, Math.PI * 2);
    ctx.arc(cx + 12, cy + 11, 4.8, 0, Math.PI * 2);
    ctx.fill();

    return canvas;
  }

  // Water: glistening dew drops on a mossy leaf pad
  ctx.fillStyle = '#2d5c45';
  ctx.strokeStyle = '#1d3d2e';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.ellipse(cx, cy + 2, 22, 17, -0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  const drops = [
    { x: -5, y: 0, r: 12 },
    { x: 10, y: 4, r: 8.5 },
    { x: 5, y: -10, r: 7.5 },
  ];
  for (const d of drops) {
    const grad = ctx.createRadialGradient(cx + d.x - d.r * 0.3, cy + d.y - d.r * 0.35, 1, cx + d.x, cy + d.y, d.r);
    grad.addColorStop(0, '#e0f2fe');
    grad.addColorStop(0.45, '#38bdf8');
    grad.addColorStop(1, '#0369a1');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx + d.x, cy + d.y, d.r, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'rgba(255,255,255,0.82)';
    ctx.beginPath();
    ctx.ellipse(cx + d.x - d.r * 0.32, cy + d.y - d.r * 0.32, d.r * 0.25, d.r * 0.16, -0.6, 0, Math.PI * 2);
    ctx.fill();
  }

  return canvas;
}
