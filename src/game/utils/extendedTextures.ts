import type Phaser from 'phaser';
import { FACTIONS } from '../../config/factions';
import type { BuildingType, FactionId, TrapType, UnitType } from '../../types/game';

export const EXTENDED_BUILDING_TYPES: BuildingType[] = [
  'worker_den',
  'food_storage',
  'material_storage',
  'water_collector',
  'resource_processor',
  'barracks',
  'archer_nest',
  'heavy_den',
  'scout_post',
  'healing_chamber',
  'research_chamber',
  'evolution_chamber',
  'defence_tower',
  'guard_post',
  'trap_workshop',
  'soil_wall',
  'wooden_wall',
  'stone_wall',
  'main_entrance',
  'tunnel_entrance',
  'underground_chamber',
];

export const EXTENDED_UNIT_TYPES: UnitType[] = ['archer', 'tank', 'assassin', 'siege_beetle'];

export function trapTextureKey(trapType: TrapType, active = false): string {
  return active ? `surface_trap_${trapType}_active` : `surface_trap_${trapType}`;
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

export function generateExtendedTextures(scene: Phaser.Scene): void {
  for (const trap of ['spike_trap', 'slow_trap', 'damage_trap'] as TrapType[]) {
    reg(scene, trapTextureKey(trap, false), drawTrapCanvas(trap, false));
    reg(scene, trapTextureKey(trap, true), drawTrapCanvas(trap, true));
  }
}

export function drawExtendedUnitCanvas(factionId: FactionId, unitType: UnitType, frame: 0 | 1): HTMLCanvasElement {
  const faction = FACTIONS[factionId];
  const isSiege = unitType === 'siege_beetle';
  const isTank = unitType === 'tank';
  const isAssassin = unitType === 'assassin';
  const size = isSiege ? 64 : isTank ? 54 : 44;
  const { canvas, ctx } = mkCanvas(size, size);
  const cx = size / 2;
  const cy = size / 2;
  const swing = frame === 0 ? 1 : -1;

  ctx.save();
  ctx.translate(cx, cy);

  // Shadow
  ctx.fillStyle = 'rgba(0,0,0,0.42)';
  ctx.beginPath();
  ctx.ellipse(-1, 3, isSiege ? 20 : isTank ? 16 : 12, isSiege ? 13 : isTank ? 10 : 7, 0, 0, Math.PI * 2);
  ctx.fill();

  // Legs
  ctx.strokeStyle = '#110d0a';
  ctx.lineWidth = isSiege ? 3.2 : isTank ? 2.6 : 1.9;
  ctx.lineCap = 'round';
  for (const lx of [5, -1, -7]) {
    const sw = (lx === -1 ? -swing : swing) * 3.5;
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(lx, s * 4);
      ctx.lineTo(lx + sw * 0.6, s * (isSiege ? 16 : isTank ? 13 : 10));
      ctx.lineTo(lx + sw, s * (isSiege ? 21 : isTank ? 16 : 12));
      ctx.stroke();
    }
  }

  if (isSiege) {
    // Heavy armored battering beetle with huge front ram horn
    ctx.fillStyle = '#3b2416';
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(-5, 0, 17, 13, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Ridge seam
    ctx.strokeStyle = '#140c09';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-20, 0);
    ctx.lineTo(10, 0);
    ctx.stroke();
    // Huge battering horn
    ctx.fillStyle = '#92400e';
    ctx.strokeStyle = '#fde68a';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(10, -5);
    ctx.lineTo(27, -2);
    ctx.lineTo(27, 2);
    ctx.lineTo(10, 5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (isTank) {
    // Thick shield-plated carapace
    ctx.fillStyle = faction.palette.secondary;
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.ellipse(-8, 0, 8.5, 6.8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#475569';
    ctx.strokeStyle = faction.palette.accent;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.roundRect(-2, -6.5, 11, 13, 4);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = faction.palette.head;
    ctx.beginPath();
    ctx.ellipse(10, 0, 5.5, 5.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (isAssassin) {
    // Sleek crimson-black blade ant
    ctx.fillStyle = '#18181b';
    ctx.strokeStyle = '#f43f5e';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(-9, 0, 6.2, 3.6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#27272a';
    ctx.beginPath();
    ctx.ellipse(0, 0, 5, 3, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Twin scythe blades
    ctx.fillStyle = '#fb7185';
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(8, s * 2);
      ctx.lineTo(18, s * 4.5);
      ctx.lineTo(11, s * 0.5);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = '#3f3f46';
    ctx.beginPath();
    ctx.ellipse(7.5, 0, 4, 3.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else {
    // Archer Ant with emerald-teal thorn bow spine
    ctx.fillStyle = faction.palette.secondary;
    ctx.strokeStyle = '#2dd4bf';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.ellipse(-8, 0, 6.4, 4.6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = faction.palette.primary;
    ctx.beginPath();
    ctx.ellipse(0, 0, 4.5, 3.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Thorn shooter bow
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(8, 0, 7.5, -1.1, 1.1);
    ctx.stroke();
    ctx.fillStyle = '#fef9c3';
    ctx.fillRect(10, -0.8, 8, 1.6);
  }

  ctx.restore();
  return canvas;
}

export function drawExtendedBuildingCanvas(factionId: FactionId, buildingType: BuildingType): HTMLCanvasElement {
  const faction = FACTIONS[factionId];
  const isWall = buildingType === 'soil_wall' || buildingType === 'wooden_wall' || buildingType === 'stone_wall';

  if (isWall) {
    const { canvas, ctx } = mkCanvas(56, 56);
    const palette =
      buildingType === 'soil_wall'
        ? { outer: '#7c5338', inner: '#4a301e', rim: '#a17453' }
        : buildingType === 'wooden_wall'
          ? { outer: '#92400e', inner: '#451a03', rim: '#d97706' }
          : { outer: '#64748b', inner: '#334155', rim: '#e2e8f0' };
    ctx.fillStyle = 'rgba(0,0,0,0.42)';
    ctx.beginPath();
    ctx.roundRect(7, 9, 42, 40, 7);
    ctx.fill();
    ctx.fillStyle = palette.outer;
    ctx.strokeStyle = palette.rim;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.roundRect(8, 8, 40, 40, 7);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = palette.inner;
    ctx.beginPath();
    ctx.roundRect(14, 14, 28, 28, 5);
    ctx.fill();
    return canvas;
  }

  const size = buildingType === 'heavy_den' ? 100 : 84;
  const { canvas, ctx } = mkCanvas(size, size);
  const cx = size / 2;
  const cy = size / 2;
  const r = size * 0.37;

  const badgeColors: Record<string, string> = {
    worker_den: '#facc15',
    food_storage: '#eab308',
    material_storage: '#b47b4e',
    water_collector: '#38bdf8',
    resource_processor: '#fb923c',
    barracks: '#ef4444',
    archer_nest: '#2dd4bf',
    heavy_den: '#94a3b8',
    scout_post: '#60a5fa',
    healing_chamber: '#4ade80',
    research_chamber: '#a3e635',
    evolution_chamber: '#c084fc',
    defence_tower: '#fde047',
    guard_post: '#f59e0b',
    trap_workshop: '#fb7185',
    main_entrance: '#fbbf24',
    tunnel_entrance: '#d97706',
    underground_chamber: '#a78bfa',
  };
  const accent = badgeColors[buildingType] ?? faction.palette.accent;

  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  ctx.beginPath();
  ctx.arc(cx, cy + 4, r + 3, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#3b2c20';
  ctx.strokeStyle = accent;
  ctx.lineWidth = 3;
  ctx.beginPath();
  if (buildingType === 'defence_tower' || buildingType === 'research_chamber' || buildingType === 'guard_post') {
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 - Math.PI / 6;
      const px = cx + Math.cos(a) * r;
      const py = cy + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  } else {
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
  }
  ctx.fill();
  ctx.stroke();

  // Inner emblem detail
  ctx.fillStyle = '#1b1410';
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.62, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = accent;
  if (buildingType === 'healing_chamber') {
    ctx.fillRect(cx - 4, cy - 11, 8, 22);
    ctx.fillRect(cx - 11, cy - 4, 22, 8);
  } else if (buildingType === 'main_entrance' || buildingType === 'tunnel_entrance' || buildingType === 'underground_chamber') {
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.36, Math.PI, 0);
    ctx.stroke();
    ctx.fillStyle = '#0c0806';
    ctx.fillRect(cx - r * 0.35, cy, r * 0.7, r * 0.35);
  } else if (buildingType === 'defence_tower') {
    ctx.beginPath();
    ctx.arc(cx, cy, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#111';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + 15, cy);
    ctx.stroke();
  } else if (buildingType === 'barracks') {
    ctx.strokeStyle = accent;
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - 10, cy + 10);
    ctx.lineTo(cx + 10, cy - 10);
    ctx.moveTo(cx + 10, cy + 10);
    ctx.lineTo(cx - 10, cy - 10);
    ctx.stroke();
  } else if (buildingType === 'archer_nest') {
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(cx - 2, cy, 9, -1.2, 1.2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx - 10, cy);
    ctx.lineTo(cx + 12, cy);
    ctx.stroke();
  } else if (buildingType === 'heavy_den' || buildingType === 'guard_post') {
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.moveTo(cx, cy - 11);
    ctx.lineTo(cx + 10, cy - 5);
    ctx.lineTo(cx + 8, cy + 6);
    ctx.lineTo(cx, cy + 12);
    ctx.lineTo(cx - 8, cy + 6);
    ctx.lineTo(cx - 10, cy - 5);
    ctx.closePath();
    ctx.fill();
  } else {
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.3, 0, Math.PI * 2);
    ctx.fill();
  }
  return canvas;
}

function drawTrapCanvas(trapType: TrapType, active: boolean): HTMLCanvasElement {
  const { canvas, ctx } = mkCanvas(72, 72);
  const cx = 36;
  const cy = 36;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  if (trapType === 'spike_trap') {
    // Dark bolted iron pressure plate grate
    ctx.fillStyle = 'rgba(10, 8, 6, 0.45)';
    ctx.beginPath();
    ctx.roundRect(cx - 24, cy - 20, 48, 46, 8);
    ctx.fill();
    ctx.fillStyle = '#27272a';
    ctx.strokeStyle = active ? '#fde047' : '#f97316';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.roundRect(cx - 23, cy - 23, 46, 46, 7);
    ctx.fill();
    ctx.stroke();

    // Inner steel grate bars
    ctx.strokeStyle = '#52525b';
    ctx.lineWidth = 2;
    ctx.strokeRect(cx - 17, cy - 17, 34, 34);
    ctx.fillStyle = '#0f1014';
    ctx.fillRect(cx - 16, cy - 16, 32, 32);

    // 4 Corner rivets
    ctx.fillStyle = '#a1a1aa';
    for (const [rx, ry] of [[-19, -19], [19, -19], [-19, 19], [19, 19]]) {
      ctx.beginPath();
      ctx.arc(cx + rx, cy + ry, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Retractable spike holes -> extended steel blades when active!
    const slots = [[-9, -8], [9, -8], [0, 0], [-9, 8], [9, 8]];
    for (const [dx, dy] of slots) {
      if (active) {
        ctx.fillStyle = '#cbd5e1';
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(cx + dx, cy + dy - 16);
        ctx.lineTo(cx + dx - 5.5, cy + dy + 5);
        ctx.lineTo(cx + dx + 5.5, cy + dy + 5);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#f8fafc';
        ctx.beginPath();
        ctx.moveTo(cx + dx, cy + dy - 15);
        ctx.lineTo(cx + dx - 1.5, cy + dy + 3);
        ctx.lineTo(cx + dx + 1.5, cy + dy + 3);
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.fillStyle = '#09090b';
        ctx.beginPath();
        ctx.arc(cx + dx, cy + dy, 4.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#d4d4d8';
        ctx.beginPath();
        ctx.arc(cx + dx, cy + dy, 1.9, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    return canvas;
  }

  if (trapType === 'slow_trap') {
    // Sticky glistening pool with unmistakable perimeter warning pegs & dashed boundary
    const poolGrad = ctx.createRadialGradient(cx - 4, cy - 4, 4, cx, cy, 28);
    poolGrad.addColorStop(0, active ? '#e0f2fe' : '#bae6fd');
    poolGrad.addColorStop(0.55, 'rgba(56, 189, 248, 0.72)');
    poolGrad.addColorStop(1, 'rgba(3, 105, 161, 0.35)');
    ctx.fillStyle = poolGrad;
    ctx.beginPath();
    ctx.arc(cx, cy, active ? 29 : 25, 0, Math.PI * 2);
    ctx.fill();

    // Dashed sticky boundary rim + corner pegs
    ctx.strokeStyle = '#7dd3fc';
    ctx.lineWidth = 2.2;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.arc(cx, cy, 25, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // Sticky web/tar strands stretching outward when sprung
    ctx.strokeStyle = 'rgba(224, 242, 254, 0.85)';
    ctx.lineWidth = active ? 2.6 : 1.8;
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + (active ? 0.2 : 0);
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * 6, cy + Math.sin(a) * 6);
      ctx.quadraticCurveTo(
        cx + Math.cos(a + 0.35) * 14,
        cy + Math.sin(a + 0.35) * 14,
        cx + Math.cos(a) * (active ? 27 : 20),
        cy + Math.sin(a) * (active ? 27 : 20),
      );
      ctx.stroke();
    }

    // Specular viscous bubble glints
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.beginPath();
    ctx.arc(cx - 8, cy - 6, 3.6, 0, Math.PI * 2);
    ctx.arc(cx + 9, cy + 5, 2.8, 0, Math.PI * 2);
    ctx.fill();
    return canvas;
  }

  // Damage Trap — Hexagonal caustic hazard pressure plate with glowing vents
  ctx.fillStyle = 'rgba(10, 8, 6, 0.48)';
  ctx.beginPath();
  ctx.arc(cx, cy + 3, 25, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#261f16';
  ctx.strokeStyle = active ? '#fde047' : '#84cc16';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 - Math.PI / 6;
    const px = cx + Math.cos(a) * 24;
    const py = cy + Math.sin(a) * 24;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Hazard radiating caustic core
  const acidGrad = ctx.createRadialGradient(cx, cy, 2, cx, cy, active ? 22 : 16);
  acidGrad.addColorStop(0, active ? '#fef9c3' : '#ecfccb');
  acidGrad.addColorStop(0.55, active ? '#f97316' : '#84cc16');
  acidGrad.addColorStop(1, '#365314');
  ctx.fillStyle = acidGrad;
  ctx.beginPath();
  ctx.arc(cx, cy, active ? 20 : 14, 0, Math.PI * 2);
  ctx.fill();

  // Nozzle vents
  ctx.fillStyle = '#1a2e05';
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    ctx.beginPath();
    ctx.arc(cx + Math.cos(a) * 16, cy + Math.sin(a) * 16, 2.8, 0, Math.PI * 2);
    ctx.fill();
  }
  return canvas;
}
