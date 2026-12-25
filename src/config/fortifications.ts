import type { BuildingType, DamageType, ResourceBundle, WallEquipmentType } from '../types/game';

/**
 * Modular Wall & Fortification definitions:
 * - 9 wall tiers + 2 gates (friendly passthrough, enemy blocking)
 * - Auto-tiling 4-bit cardinal neighbor bitmask: N=1, E=2, S=4, W=8
 * - 6 mountable defensive equipment modules attachable to compatible walls/gates
 */
export const ALL_WALL_TYPES: BuildingType[] = [
  'soil_wall',
  'reinforced_soil_wall',
  'wooden_wall',
  'stone_wall',
  'reinforced_stone_wall',
  'root_wall',
  'thorn_wall',
  'resin_wall',
  'heavy_wall',
  'wall_gate',
  'reinforced_gate',
  'wall',
];

export function isWallBuildingType(type: BuildingType): boolean {
  return ALL_WALL_TYPES.includes(type);
}

export function isGateBuildingType(type: BuildingType): boolean {
  return type === 'wall_gate' || type === 'reinforced_gate';
}

export interface WallVisualStyle {
  outer: string;
  inner: string;
  rim: string;
  accent: string;
  heightPx: number;
  hasThorns?: boolean;
  isResin?: boolean;
  isGate?: boolean;
}

export const WALL_STYLES: Record<string, WallVisualStyle> = {
  soil_wall: { outer: '#7a5234', inner: '#4d311d', rim: '#a57956', accent: '#c49b76', heightPx: 6 },
  reinforced_soil_wall: { outer: '#664026', inner: '#3d2415', rim: '#b4875d', accent: '#d4a373', heightPx: 8 },
  wooden_wall: { outer: '#854d0e', inner: '#422006', rim: '#ca8a04', accent: '#fde047', heightPx: 8 },
  stone_wall: { outer: '#64748b', inner: '#334155', rim: '#cbd5e1', accent: '#e2e8f0', heightPx: 10 },
  reinforced_stone_wall: { outer: '#475569', inner: '#1e293b', rim: '#e2e8f0', accent: '#94a3b8', heightPx: 12 },
  root_wall: { outer: '#5c4028', inner: '#2e1e12', rim: '#8f6b47', accent: '#4ade80', heightPx: 9 },
  thorn_wall: { outer: '#4d5c32', inner: '#273018', rim: '#84cc16', accent: '#bef264', heightPx: 9, hasThorns: true },
  resin_wall: { outer: '#b45309', inner: '#78350f', rim: '#fbbf24', accent: '#fef08a', heightPx: 10, isResin: true },
  heavy_wall: { outer: '#334155', inner: '#0f172a', rim: '#f8fafc', accent: '#fbbf24', heightPx: 14 },
  wall_gate: { outer: '#713f12', inner: '#271a0e', rim: '#d97706', accent: '#fde68a', heightPx: 9, isGate: true },
  reinforced_gate: { outer: '#475569', inner: '#1e293b', rim: '#fbbf24', accent: '#fef08a', heightPx: 11, isGate: true },
  wall: { outer: '#6b4c35', inner: '#3c291b', rim: '#a8805a', accent: '#d6bfa2', heightPx: 8 },
};

export interface WallEquipmentDefinition {
  id: WallEquipmentType;
  name: string;
  shortName: string;
  description: string;
  cost: ResourceBundle;
  range: number;
  damage: number;
  cooldown: number;
  damageType: DamageType;
  slowDuration?: number;
  armorShred?: number;
  aoeRadius?: number;
  alarmRadius?: number;
  color: string;
}

export const WALL_EQUIPMENT_CATALOG: Record<WallEquipmentType, WallEquipmentDefinition> = {
  thorn_launcher: {
    id: 'thorn_launcher',
    name: 'Thorn Launcher',
    shortName: 'Thorn',
    description: 'Fires hardened biological thorns at approaching enemies (265px).',
    cost: { food: 15, material: 55, water: 20 },
    range: 265,
    damage: 18,
    cooldown: 0.95,
    damageType: 'pierce',
    color: '#fde047',
  },
  resin_sprayer: {
    id: 'resin_sprayer',
    name: 'Resin Sprayer',
    shortName: 'Resin',
    description: 'Coats invaders in sticky amber resin (-45% SPD + mild damage).',
    cost: { food: 20, material: 45, water: 35 },
    range: 195,
    damage: 8,
    cooldown: 1.35,
    damageType: 'acid',
    slowDuration: 3.5,
    color: '#f59e0b',
  },
  stone_dropper: {
    id: 'stone_dropper',
    name: 'Stone Dropper',
    shortName: 'Stone',
    description: 'Drops heavy pebbles onto clustered enemies near the wall (AoE).',
    cost: { food: 10, material: 75, water: 15 },
    range: 145,
    damage: 34,
    cooldown: 2.1,
    damageType: 'siege',
    aoeRadius: 68,
    color: '#cbd5e1',
  },
  spitter_platform: {
    id: 'spitter_platform',
    name: 'Spitter Platform',
    shortName: 'Spitter',
    description: 'Elevated acid turret shredding enemy armor from wall height.',
    cost: { food: 35, material: 50, water: 45 },
    range: 245,
    damage: 19,
    cooldown: 1.25,
    damageType: 'acid',
    armorShred: 3,
    color: '#a3e635',
  },
  pheromone_alarm: {
    id: 'pheromone_alarm',
    name: 'Pheromone Alarm',
    shortName: 'Alarm',
    description: 'Alerts & rallies nearby allied defenders (+20% ASPD) when enemies approach.',
    cost: { food: 25, material: 35, water: 30 },
    range: 340,
    damage: 0,
    cooldown: 6.0,
    damageType: 'trap',
    alarmRadius: 420,
    color: '#38bdf8',
  },
  mandible_guard: {
    id: 'mandible_guard',
    name: 'Heavy Mandible Guard',
    shortName: 'Guard',
    description: 'Stationed elite wall defender cleaving enemies hugging gates/walls.',
    cost: { food: 45, material: 40, water: 25 },
    range: 82,
    damage: 28,
    cooldown: 0.85,
    damageType: 'melee',
    color: '#f87171',
  },
};

export const WALL_EQUIPMENT_LIST: WallEquipmentType[] = [
  'thorn_launcher',
  'resin_sprayer',
  'stone_dropper',
  'spitter_platform',
  'pheromone_alarm',
  'mandible_guard',
];
