import type Phaser from 'phaser';
import { FACTION_IDS, FACTIONS } from '../../config/factions';
import type { BuildingType, FactionId, ResourceType, UnitType } from '../../types/game';
import {
  drawExtendedBuildingCanvas,
  drawExtendedUnitCanvas,
  EXTENDED_BUILDING_TYPES,
  EXTENDED_UNIT_TYPES,
  generateExtendedTextures,
} from './extendedTextures';
import { generateEconomyBuildingTextures } from './economyBuildingTextures';
import { generateFortificationTextures } from './fortificationTextures';

export const WEB_TRAP_TEXTURE_KEY = 'hazard_web_trap';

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
 * Generates crisp, visually distinct top-down procedural textures for all 4 factions,
 * buildings, resource nodes, and translucent Spider Web Traps.
 */
export function generateAllGameTextures(scene: Phaser.Scene): void {
  const unitTypes: UnitType[] = ['worker', 'soldier', 'scout', 'spitter', 'royal_guard', 'medic', 'bomber', 'commander', ...EXTENDED_UNIT_TYPES];
  const buildingTypes: BuildingType[] = ['hq', 'nursery', 'storage', 'wall', 'spitter_mound', ...EXTENDED_BUILDING_TYPES];
  const resourceTypes: ResourceType[] = ['food', 'material', 'water'];

  for (const factionId of FACTION_IDS) {
    for (const unitType of unitTypes) {
      const isExtUnit = EXTENDED_UNIT_TYPES.includes(unitType);
      const drawFn = isExtUnit
        ? drawExtendedUnitCanvas
        : factionId === 'spiders'
          ? drawSpiderCanvas
          : drawInsectCanvas;
      registerCanvasTexture(scene, unitTextureKey(factionId, unitType, 0), drawFn(factionId, unitType, 0));
      registerCanvasTexture(scene, unitTextureKey(factionId, unitType, 1), drawFn(factionId, unitType, 1));
    }
    for (const buildingType of buildingTypes) {
      const isExtBldg = EXTENDED_BUILDING_TYPES.includes(buildingType);
      registerCanvasTexture(
        scene,
        buildingTextureKey(factionId, buildingType),
        isExtBldg ? drawExtendedBuildingCanvas(factionId, buildingType) : drawBuildingCanvas(factionId, buildingType),
      );
    }
  }

  for (const resourceType of resourceTypes) {
    registerCanvasTexture(scene, resourceTextureKey(resourceType), drawResourceCanvas(resourceType));
  }

  registerCanvasTexture(scene, WEB_TRAP_TEXTURE_KEY, drawWebTrapCanvas());
  generateExtendedTextures(scene);
  generateFortificationTextures(scene);
  generateEconomyBuildingTextures(scene);
}

/**
 * Articulated 8-legged top-down Spider sprite facing RIGHT (+X).
 */
function drawSpiderCanvas(factionId: FactionId, unitType: UnitType, frame: 0 | 1): HTMLCanvasElement {
  const size = unitType === 'soldier' ? 56 : 44;
  const { canvas, ctx } = makeCanvas(size, size);
  const cx = size / 2;
  const cy = size / 2;
  const faction = FACTIONS[factionId];
  const scale = unitType === 'soldier' ? 1.24 : unitType === 'scout' ? 0.94 : 0.88;
  const swing = frame === 0 ? 1 : -1;

  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);

  // Soft shadow
  ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
  ctx.beginPath();
  ctx.ellipse(-1, 3, 14, 11, 0, 0, Math.PI * 2);
  ctx.fill();

  // 8 articulated arachnid legs (4 per side)
  const legDefs = [
    { rootX: 5, rootY: 3, kneeX: 11, kneeY: 11, tipX: 17, tipY: 9 + swing * 2.2 },
    { rootX: 2, rootY: 4, kneeX: 5, kneeY: 14, tipX: 9, tipY: 17 - swing * 2.0 },
    { rootX: -1, rootY: 4, kneeX: -3, kneeY: 15, tipX: -6, tipY: 17 + swing * 2.2 },
    { rootX: -4, rootY: 3, kneeX: -10, kneeY: 12, tipX: -16, tipY: 10 - swing * 2.2 },
  ];

  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const side of [-1, 1]) {
    for (const l of legDefs) {
      ctx.strokeStyle = '#0e0a14';
      ctx.lineWidth = unitType === 'soldier' ? 3.2 : 2.5;
      ctx.beginPath();
      ctx.moveTo(l.rootX, side * l.rootY);
      ctx.lineTo(l.kneeX, side * l.kneeY);
      ctx.lineTo(l.tipX, side * l.tipY);
      ctx.stroke();

      ctx.strokeStyle = '#6d528f';
      ctx.lineWidth = 1.0;
      ctx.beginPath();
      ctx.moveTo(l.rootX, side * l.rootY);
      ctx.lineTo(l.kneeX, side * l.kneeY);
      ctx.stroke();
    }
  }

  // Chelicerae / Fangs
  ctx.fillStyle = unitType === 'soldier' ? '#e879f9' : '#c084fc';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(8, side * 2.4);
    ctx.lineTo(14.5, side * 1.4);
    ctx.lineTo(9.5, side * 4.4);
    ctx.closePath();
    ctx.fill();
  }

  // Large bulbous abdomen (rear)
  ctx.fillStyle = faction.palette.secondary;
  ctx.strokeStyle = 'rgba(216, 180, 254, 0.58)';
  ctx.lineWidth = 1.25;
  ctx.beginPath();
  ctx.ellipse(-7.5, 0, 8.8, 7.6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Striking hourglass / venom marking on abdomen
  ctx.fillStyle = unitType === 'soldier' ? '#d946ef' : '#a855f7';
  ctx.beginPath();
  ctx.moveTo(-4, 0);
  ctx.lineTo(-8, -3.2);
  ctx.lineTo(-10.5, 0);
  ctx.lineTo(-8, 3.2);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.28)';
  ctx.beginPath();
  ctx.ellipse(-8.5, -3.2, 3.2, 1.5, -0.3, 0, Math.PI * 2);
  ctx.fill();

  // Cephalothorax (front)
  ctx.fillStyle = faction.palette.head;
  ctx.strokeStyle = 'rgba(216, 180, 254, 0.55)';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.ellipse(4.5, 0, 6.2, 5.2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Cluster of glowing violet eyes
  ctx.fillStyle = '#f5d0fe';
  ctx.beginPath();
  ctx.arc(8.2, -2.0, 1.2, 0, Math.PI * 2);
  ctx.arc(8.2, 2.0, 1.2, 0, Math.PI * 2);
  ctx.arc(6.8, -3.2, 0.75, 0, Math.PI * 2);
  ctx.arc(6.8, 3.2, 0.75, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
  return canvas;
}

/**
 * Ant & Termite top-down sprite facing RIGHT (+X).
 */
function drawInsectCanvas(factionId: FactionId, unitType: UnitType, frame: 0 | 1): HTMLCanvasElement {
  const isHero = unitType === 'commander';
  const isGuard = unitType === 'royal_guard';
  const isHeavy = unitType === 'soldier' || isHero || isGuard;
  const size = isHero ? 64 : isGuard ? 54 : unitType === 'soldier' ? 48 : 40;
  const { canvas, ctx } = makeCanvas(size, size);
  const cx = size / 2;
  const cy = size / 2;
  const faction = FACTIONS[factionId];
  const isAnt = factionId === 'black_ants';
  const isFire = factionId === 'red_fire_ants';

  ctx.save();
  ctx.translate(cx, cy);
  if (isHero) ctx.scale(1.32, 1.32);
  else if (isGuard) ctx.scale(1.14, 1.14);

  // Ground shadow
  ctx.fillStyle = 'rgba(0, 0, 0, 0.36)';
  ctx.beginPath();
  ctx.ellipse(-1, 3, isHeavy ? 14 : 11, isHeavy ? 8 : 6.5, 0, 0, Math.PI * 2);
  ctx.fill();

  const legSwing = frame === 0 ? 1 : -1;
  const legColor = isHero ? '#4a3514' : isAnt ? '#12151c' : isFire ? '#4f0c0c' : '#8c6943';

  // 6 articulated insect legs
  ctx.strokeStyle = legColor;
  ctx.lineWidth = isHeavy ? 2.2 : 1.7;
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
  ctx.strokeStyle = isAnt ? '#4a5a78' : isFire ? '#f97316' : '#a17a4d';
  ctx.lineWidth = 1.4;
  const headX = unitType === 'soldier' ? 9.5 : unitType === 'scout' ? 10 : 8;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(headX + 2, side * 2.2);
    ctx.quadraticCurveTo(headX + 8, side * 5.2, headX + 11, side * (unitType === 'scout' ? 8.5 : 6.8));
    ctx.stroke();
  }

  // Mandibles
  if (isHeavy) {
    ctx.fillStyle = isHero ? '#facc15' : isGuard ? '#d97706' : isAnt ? '#93c5fd' : isFire ? '#fdba74' : '#571f0e';
    ctx.strokeStyle = isHero ? '#78350f' : isAnt ? '#1e293b' : isFire ? '#7c2d12' : '#301007';
    ctx.lineWidth = 1;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(headX + 3, side * 3.5);
      ctx.quadraticCurveTo(headX + 12, side * 6.5, headX + (isHero ? 16 : 14.5), side * 1.4);
      ctx.quadraticCurveTo(headX + 10, side * 2.8, headX + 4, side * 1.2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  } else {
    ctx.strokeStyle = isAnt ? '#64748b' : isFire ? '#fb923c' : '#7c3f1c';
    ctx.lineWidth = 1.6;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(headX + 2, side * 2);
      ctx.lineTo(headX + 6.2, side * 1.1);
      ctx.stroke();
    }
  }

  const gasterRx = unitType === 'scout' ? 6.2 : unitType === 'soldier' ? 7.4 : 6.6;
  const gasterRy = unitType === 'scout' ? 4.2 : unitType === 'soldier' ? 5.6 : 5.0;
  const gasterX = unitType === 'scout' ? -10 : -8.5;

  const outlineColor = isHero
    ? '#fde047'
    : isGuard
      ? '#f59e0b'
      : isAnt
        ? 'rgba(147, 197, 253, 0.5)'
        : isFire
          ? 'rgba(253, 186, 116, 0.58)'
          : 'rgba(255, 224, 170, 0.45)';

  // Abdomen / Gaster: Acid Spitter (lime sac), Honeypot Medic (amber nectar), Bomber Ant (lime-orange volatile sac)
  const isMedic = unitType === 'medic';
  const isBomber = unitType === 'bomber';
  ctx.fillStyle =
    unitType === 'spitter'
      ? '#4d7c0f'
      : isMedic
        ? '#d97706'
        : isBomber
          ? '#ea580c'
          : faction.palette.secondary;
  ctx.strokeStyle =
    unitType === 'spitter'
      ? '#bef264'
      : isMedic
        ? '#fef08a'
        : isBomber
          ? '#a3e635'
          : outlineColor;
  ctx.lineWidth = unitType === 'spitter' || isMedic || isBomber ? 1.8 : 1.1;
  ctx.beginPath();
  ctx.ellipse(
    gasterX,
    0,
    isMedic ? 8.6 : isBomber ? 8.2 : unitType === 'spitter' ? 7.6 : gasterRx,
    isMedic ? 7.4 : isBomber ? 6.8 : unitType === 'spitter' ? 6.1 : gasterRy,
    0,
    0,
    Math.PI * 2,
  );
  ctx.fill();
  ctx.stroke();

  if (unitType === 'spitter') {
    ctx.fillStyle = '#a3e635';
    ctx.beginPath();
    ctx.ellipse(gasterX - 0.5, 0, 4.1, 3.0, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (isMedic) {
    // Luminous golden-amber translucent honeypot nectar glow + tiny heal cross
    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    ctx.ellipse(gasterX - 0.5, 0, 5.2, 4.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fefce8';
    ctx.fillRect(gasterX - 1.2, -3.2, 2.4, 6.4);
    ctx.fillRect(gasterX - 3.2, -1.2, 6.4, 2.4);
  } else if (isBomber) {
    // Volatile lime-orange pulsing acid core + hazard flecks
    ctx.fillStyle = '#a3e635';
    ctx.beginPath();
    ctx.ellipse(gasterX - 0.4, 0, 4.8, 3.8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f97316';
    ctx.beginPath();
    ctx.arc(gasterX - 2.6, -2.1, 1.5, 0, Math.PI * 2);
    ctx.arc(gasterX + 2.0, 2.2, 1.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Segment bands
  ctx.strokeStyle = isAnt ? 'rgba(147, 197, 253, 0.25)' : isFire ? 'rgba(251, 146, 60, 0.45)' : 'rgba(120, 72, 35, 0.48)';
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

  if (isHero) {
    // Gleaming royal Senapati golden crest on thorax
    ctx.fillStyle = '#facc15';
    ctx.strokeStyle = '#78350f';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(4, 0);
    ctx.lineTo(-2.5, -3.5);
    ctx.lineTo(-1, 0);
    ctx.lineTo(-2.5, 3.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (isGuard) {
    ctx.fillStyle = '#d97706';
    ctx.strokeStyle = '#fde68a';
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    ctx.ellipse(0, 0, 3.2, 3.6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (unitType === 'soldier') {
    ctx.fillStyle = isAnt ? '#3b82f6' : isFire ? '#f97316' : '#dc2626';
    ctx.beginPath();
    ctx.ellipse(-0.5, 0, 2.2, 2.9, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (unitType === 'scout') {
    ctx.fillStyle = isAnt ? '#38bdf8' : isFire ? '#fde047' : '#f59e0b';
    ctx.beginPath();
    ctx.moveTo(2.5, 0);
    ctx.lineTo(-2.5, -2);
    ctx.lineTo(-2.5, 2);
    ctx.closePath();
    ctx.fill();
  } else if (unitType === 'spitter') {
    ctx.fillStyle = '#84cc16';
    ctx.beginPath();
    ctx.arc(0.5, 0, 2.3, 0, Math.PI * 2);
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

  // Carapace specular highlight
  ctx.fillStyle = isAnt ? 'rgba(219, 234, 254, 0.35)' : isFire ? 'rgba(254, 215, 170, 0.38)' : 'rgba(255, 245, 220, 0.32)';
  ctx.beginPath();
  ctx.ellipse(gasterX - 1.5, -gasterRy * 0.42, gasterRx * 0.45, 1.35, -0.15, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(headX - 1, -headRy * 0.38, headRx * 0.42, 1.2, -0.1, 0, Math.PI * 2);
  ctx.fill();

  // Eyes
  ctx.fillStyle = isAnt ? '#e0f2fe' : isFire ? '#fef08a' : '#1f120b';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(headX + (unitType === 'soldier' ? 2.5 : 1.8), side * (headRy * 0.58), unitType === 'scout' ? 1.3 : 1.0, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
  return canvas;
}

function drawBuildingCanvas(factionId: FactionId, buildingType: BuildingType): HTMLCanvasElement {
  const faction = FACTIONS[factionId];
  const rimColors = {
    black_ants: { outer: '#856547', mid: '#5a412c', dark: '#322417', buttress: '#3b2b1c' },
    termites: { outer: '#966b52', mid: '#614132', dark: '#342119', buttress: '#432b20' },
    red_fire_ants: { outer: '#a86442', mid: '#6e3422', dark: '#3b1911', buttress: '#4d2217' },
    spiders: { outer: '#594770', mid: '#342845', dark: '#191324', buttress: '#261d33' },
  }[factionId];

  if (buildingType === 'hq') {
    const size = 128;
    const { canvas, ctx } = makeCanvas(size, size);
    const cx = size / 2;
    const cy = size / 2;

    const shadowGrad = ctx.createRadialGradient(cx, cy + 5, 28, cx, cy + 5, 60);
    shadowGrad.addColorStop(0, 'rgba(0,0,0,0.48)');
    shadowGrad.addColorStop(0.72, 'rgba(0,0,0,0.22)');
    shadowGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = shadowGrad;
    ctx.beginPath();
    ctx.arc(cx, cy + 5, 60, 0, Math.PI * 2);
    ctx.fill();

    const outerGrad = ctx.createRadialGradient(cx - 12, cy - 12, 10, cx, cy, 52);
    outerGrad.addColorStop(0, rimColors.outer);
    outerGrad.addColorStop(0.58, rimColors.mid);
    outerGrad.addColorStop(1, rimColors.dark);
    ctx.fillStyle = outerGrad;
    ctx.beginPath();
    ctx.arc(cx, cy, 51, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = faction.palette.accent;
    ctx.globalAlpha = 0.72;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cx, cy, 48, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;

    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      ctx.strokeStyle = rimColors.buttress;
      ctx.lineWidth = factionId === 'termites' ? 6 : 4;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * 26, cy + Math.sin(a) * 26);
      ctx.lineTo(cx + Math.cos(a) * 46, cy + Math.sin(a) * 46);
      ctx.stroke();
    }

    // Silk radial spokes on Spider Brood Hollow
    if (factionId === 'spiders') {
      ctx.strokeStyle = 'rgba(233, 213, 255, 0.25)';
      ctx.lineWidth = 1.2;
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + Math.cos(a) * 46, cy + Math.sin(a) * 46);
        ctx.stroke();
      }
    }

    const innerGrad = ctx.createRadialGradient(cx, cy + 4, 4, cx, cy, 29);
    innerGrad.addColorStop(0, '#100b0c');
    innerGrad.addColorStop(0.65, '#21171a');
    innerGrad.addColorStop(1, rimColors.mid);
    ctx.fillStyle = innerGrad;
    ctx.beginPath();
    ctx.arc(cx, cy, 28, 0, Math.PI * 2);
    ctx.fill();

    // Eggs
    ctx.fillStyle = factionId === 'spiders' ? '#f3e8ff' : factionId === 'termites' ? '#fef3c7' : '#e2e8f0';
    for (let i = 0; i < 5; i++) {
      const ea = 0.4 + i * 0.45;
      ctx.beginPath();
      ctx.ellipse(cx + Math.cos(ea) * 19, cy + Math.sin(ea) * 19, 3.2, 2.2, ea + 0.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Queen silhouette
    ctx.save();
    ctx.translate(cx, cy - 1);
    ctx.rotate(-Math.PI * 0.28);
    ctx.fillStyle = faction.palette.primary;
    ctx.strokeStyle = faction.palette.highlight;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.ellipse(-9, 0, 12, 8.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = faction.palette.head;
    ctx.beginPath();
    ctx.ellipse(4, 0, 6.2, 5.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = faction.palette.accent;
    ctx.beginPath();
    ctx.ellipse(12, 0, 4.5, 4.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.fillStyle = faction.palette.accent;
    for (let i = 0; i < 4; i++) {
      const pa = i * Math.PI * 0.5 + Math.PI * 0.25;
      ctx.beginPath();
      ctx.arc(cx + Math.cos(pa) * 42, cy + Math.sin(pa) * 42, 3.6, 0, Math.PI * 2);
      ctx.fill();
    }
    return canvas;
  }

  if (buildingType === 'nursery') {
    const size = 90;
    const { canvas, ctx } = makeCanvas(size, size);
    const cx = size / 2;
    const cy = size / 2;

    ctx.fillStyle = 'rgba(0,0,0,0.38)';
    ctx.beginPath();
    ctx.arc(cx, cy + 4, 35, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = rimColors.mid;
    ctx.strokeStyle = faction.palette.accent;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(cx, cy, 32, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    const pods = [
      { x: -10, y: -8, r: 11 },
      { x: 11, y: -6, r: 10.5 },
      { x: 0, y: 11, r: 12 },
    ];
    for (const p of pods) {
      ctx.fillStyle = '#1f171a';
      ctx.beginPath();
      ctx.arc(cx + p.x, cy + p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = factionId === 'spiders' ? '#e9d5ff' : factionId === 'red_fire_ants' ? '#fed7aa' : factionId === 'termites' ? '#fef08a' : '#dbeafe';
      ctx.beginPath();
      ctx.ellipse(cx + p.x - 2.5, cy + p.y - 1, 3.8, 2.5, 0.4, 0, Math.PI * 2);
      ctx.ellipse(cx + p.x + 3.2, cy + p.y + 2, 3.4, 2.3, -0.3, 0, Math.PI * 2);
      ctx.fill();
    }
    return canvas;
  }

  if (buildingType === 'storage') {
    const size = 86;
    const { canvas, ctx } = makeCanvas(size, size);
    const cx = size / 2;
    const cy = size / 2;

    ctx.fillStyle = 'rgba(0,0,0,0.36)';
    ctx.beginPath();
    ctx.arc(cx, cy + 4, 33, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = rimColors.mid;
    ctx.strokeStyle = faction.palette.accent;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
      const px = cx + Math.cos(a) * 31;
      const py = cy + Math.sin(a) * 31;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#201715';
    ctx.beginPath();
    ctx.arc(cx, cy, 21, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#eab308';
    ctx.beginPath();
    ctx.arc(cx - 7, cy - 5, 5.8, 0, Math.PI * 2);
    ctx.arc(cx - 2, cy - 8, 3.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#b47b4e';
    ctx.fillRect(cx + 2, cy - 7, 10, 4.5);
    ctx.fillRect(cx + 4, cy - 1, 8.5, 4);
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.arc(cx - 2, cy + 8, 6, 0, Math.PI * 2);
    ctx.fill();
    return canvas;
  }

  if (buildingType === 'spitter_mound') {
    const size = 76;
    const { canvas, ctx } = makeCanvas(size, size);
    const cx = size / 2;
    const cy = size / 2;

    // Ground shadow
    ctx.fillStyle = 'rgba(0,0,0,0.42)';
    ctx.beginPath();
    ctx.arc(cx, cy + 4, 30, 0, Math.PI * 2);
    ctx.fill();

    // Armored mound base
    const grad = ctx.createRadialGradient(cx - 6, cy - 6, 4, cx, cy, 29);
    grad.addColorStop(0, rimColors.outer);
    grad.addColorStop(0.65, rimColors.mid);
    grad.addColorStop(1, rimColors.dark);
    ctx.fillStyle = grad;
    ctx.strokeStyle = '#84cc16';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(cx, cy, 27, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Buttress spikes
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      ctx.strokeStyle = rimColors.dark;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * 14, cy + Math.sin(a) * 14);
      ctx.lineTo(cx + Math.cos(a) * 26, cy + Math.sin(a) * 26);
      ctx.stroke();
    }

    // Bubbling acid turret crater
    const acidGrad = ctx.createRadialGradient(cx - 2, cy - 2, 2, cx, cy, 13);
    acidGrad.addColorStop(0, '#ecfccb');
    acidGrad.addColorStop(0.45, '#84cc16');
    acidGrad.addColorStop(1, '#365314');
    ctx.fillStyle = acidGrad;
    ctx.beginPath();
    ctx.arc(cx, cy, 13, 0, Math.PI * 2);
    ctx.fill();

    // Bubble highlights
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    ctx.beginPath();
    ctx.arc(cx - 4, cy - 4, 2.6, 0, Math.PI * 2);
    ctx.arc(cx + 4, cy + 3, 1.8, 0, Math.PI * 2);
    ctx.fill();
    return canvas;
  }

  // Defense Wall
  const size = 56;
  const { canvas, ctx } = makeCanvas(size, size);
  const cx = size / 2;
  const cy = size / 2;

  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  ctx.beginPath();
  ctx.roundRect(cx - 21, cy - 19, 42, 41, 8);
  ctx.fill();

  ctx.fillStyle = rimColors.outer;
  ctx.strokeStyle = faction.palette.accent;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.roundRect(cx - 20, cy - 20, 40, 40, 7);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = rimColors.dark;
  ctx.beginPath();
  ctx.roundRect(cx - 14, cy - 14, 28, 28, 5);
  ctx.fill();

  ctx.fillStyle = rimColors.mid;
  for (const dx of [-10, 0, 10]) {
    for (const dy of [-10, 10]) {
      ctx.beginPath();
      ctx.arc(cx + dx, cy + dy, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.fillStyle = faction.palette.accent;
  ctx.beginPath();
  ctx.arc(cx, cy, 4, 0, Math.PI * 2);
  ctx.fill();
  return canvas;
}

function drawWebTrapCanvas(): HTMLCanvasElement {
  const size = 84;
  const { canvas, ctx } = makeCanvas(size, size);
  const cx = size / 2;
  const cy = size / 2;

  // Soft translucent silk glow
  const grad = ctx.createRadialGradient(cx, cy, 4, cx, cy, 38);
  grad.addColorStop(0, 'rgba(233, 213, 255, 0.28)');
  grad.addColorStop(0.7, 'rgba(192, 132, 252, 0.14)');
  grad.addColorStop(1, 'rgba(192, 132, 252, 0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(cx, cy, 38, 0, Math.PI * 2);
  ctx.fill();

  // Radial anchor spokes
  const spokes = 8;
  ctx.strokeStyle = 'rgba(243, 232, 255, 0.62)';
  ctx.lineWidth = 1.1;
  for (let i = 0; i < spokes; i++) {
    const a = (i / spokes) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(a) * 36, cy + Math.sin(a) * 36);
    ctx.stroke();
  }

  // Concentric curved orb-web rings
  for (const r of [11, 21, 31]) {
    ctx.strokeStyle = 'rgba(243, 232, 255, 0.5)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = 0; i <= spokes; i++) {
      const a0 = ((i % spokes) / spokes) * Math.PI * 2;
      const a1 = (((i + 1) % spokes) / spokes) * Math.PI * 2;
      const midA = (a0 + a1) * 0.5 + (a1 < a0 ? Math.PI : 0);
      const x0 = cx + Math.cos(a0) * r;
      const y0 = cy + Math.sin(a0) * r;
      const x1 = cx + Math.cos(a1) * r;
      const y1 = cy + Math.sin(a1) * r;
      const mx = cx + Math.cos(midA) * (r * 0.82);
      const my = cy + Math.sin(midA) * (r * 0.82);
      if (i === 0) ctx.moveTo(x0, y0);
      ctx.quadraticCurveTo(mx, my, x1, y1);
    }
    ctx.stroke();
  }

  // Tiny shimmering dew anchor dots
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  for (let i = 0; i < spokes; i++) {
    const a = (i / spokes) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(cx + Math.cos(a) * 31, cy + Math.sin(a) * 31, 1.5, 0, Math.PI * 2);
    ctx.fill();
  }

  return canvas;
}

function drawResourceCanvas(resourceType: ResourceType): HTMLCanvasElement {
  const size = 68;
  const { canvas, ctx } = makeCanvas(size, size);
  const cx = size / 2;
  const cy = size / 2;

  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath();
  ctx.ellipse(cx, cy + 5, 24, 19, 0, 0, Math.PI * 2);
  ctx.fill();

  if (resourceType === 'food') {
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
    ctx.fillStyle = '#5c402c';
    ctx.beginPath();
    ctx.ellipse(cx, cy + 3, 22, 18, 0, 0, Math.PI * 2);
    ctx.fill();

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

    ctx.fillStyle = '#78553b';
    ctx.beginPath();
    ctx.arc(cx - 11, cy + 12, 5.5, 0, Math.PI * 2);
    ctx.arc(cx + 12, cy + 11, 4.8, 0, Math.PI * 2);
    ctx.fill();
    return canvas;
  }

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
