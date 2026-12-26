import type { BuildingType, TrapType } from '../types/game';

export interface WallVisualIdentity {
  type: BuildingType;
  displayName: string;
  material: string;
  silhouette: string;
  connectionMasks: 16;
  isGate: boolean;
  gateStyle?: 'wood_double_door' | 'iron_portcullis';
  externalModelSlot: string; // Optional future CC0 2D atlas key
}

export interface TrapVisualIdentity {
  type: TrapType;
  displayName: string;
  material: string;
  armedVisual: string;
  activeVisual: string;
  ambientEffect: 'none' | 'sticky_bubbles' | 'hazard_glow';
  accentColor: string;
  externalModelSlot: string;
}

/**
 * Decoupled visual asset registry for ALL Walls, Gates & Traps.
 * Kept strictly separate from gameplay stats/costs/damage in `fortifications.ts`,
 * `buildings.ts`, and `combatBalance.ts`.
 */
export const DEFENSIVE_WALL_VISUALS: Partial<Record<BuildingType, WallVisualIdentity>> = {
  soil_wall: {
    type: 'soil_wall',
    displayName: 'Soil Wall',
    material: 'Layered natural loam, clay, pebbles & mossy grass edge',
    silhouette: 'Soft rounded earth embankment',
    connectionMasks: 16,
    isGate: false,
    externalModelSlot: 'atlas_wall_soil',
  },
  reinforced_soil_wall: {
    type: 'reinforced_soil_wall',
    displayName: 'Reinforced Soil Wall',
    material: 'Packed earth retained by wooden beams & stakes',
    silhouette: 'Timber-braced earth rampart',
    connectionMasks: 16,
    isGate: false,
    externalModelSlot: 'atlas_wall_reinforced_soil',
  },
  wooden_wall: {
    type: 'wooden_wall',
    displayName: 'Wood Wall',
    material: 'Debarked cedar logs & hemp rope lashings',
    silhouette: 'Pointed log palisade posts',
    connectionMasks: 16,
    isGate: false,
    externalModelSlot: 'atlas_wall_wood',
  },
  root_wall: {
    type: 'root_wall',
    displayName: 'Root Wall',
    material: 'Intertwined ancient bark roots & emerald leaf moss',
    silhouette: 'Organic knotted living barricade',
    connectionMasks: 16,
    isGate: false,
    externalModelSlot: 'atlas_wall_root',
  },
  thorn_wall: {
    type: 'thorn_wall',
    displayName: 'Thorn Wall',
    material: 'Tangled bramble hedge with hooked lime-bone thorns',
    silhouette: 'Spiky overgrown defensive thicket',
    connectionMasks: 16,
    isGate: false,
    externalModelSlot: 'atlas_wall_thorn',
  },
  resin_wall: {
    type: 'resin_wall',
    displayName: 'Resin Wall',
    material: 'Hardened translucent amber resin & crystal highlights',
    silhouette: 'Faceted glowing amber crystal barrier',
    connectionMasks: 16,
    isGate: false,
    externalModelSlot: 'atlas_wall_resin',
  },
  stone_wall: {
    type: 'stone_wall',
    displayName: 'Stone Wall',
    material: 'Staggered medieval ashlar masonry & mortar',
    silhouette: 'Crenellated cut-stone rampart',
    connectionMasks: 16,
    isGate: false,
    externalModelSlot: 'atlas_wall_stone',
  },
  reinforced_stone_wall: {
    type: 'reinforced_stone_wall',
    displayName: 'Reinforced Stone Wall',
    material: 'Dressed dark granite banded with riveted iron plates',
    silhouette: 'Iron-clad armored masonry wall',
    connectionMasks: 16,
    isGate: false,
    externalModelSlot: 'atlas_wall_reinforced_stone',
  },
  heavy_wall: {
    type: 'heavy_wall',
    displayName: 'Heavy Wall',
    material: 'Massive double-thick bastion stone, steel & gold cresting',
    silhouette: 'Colossal wide fortress bastion',
    connectionMasks: 16,
    isGate: false,
    externalModelSlot: 'atlas_wall_heavy',
  },
  wall_gate: {
    type: 'wall_gate',
    displayName: 'Wood Gate',
    material: 'Heavy timber archway, plank double doors, iron hinges',
    silhouette: 'Framed double-door timber gatehouse',
    connectionMasks: 16,
    isGate: true,
    gateStyle: 'wood_double_door',
    externalModelSlot: 'atlas_gate_wood',
  },
  reinforced_gate: {
    type: 'reinforced_gate',
    displayName: 'Reinforced Gate',
    material: 'Armored stone towers, metal plates, sliding iron portcullis',
    silhouette: 'Iron portcullis fortress gatehouse',
    connectionMasks: 16,
    isGate: true,
    gateStyle: 'iron_portcullis',
    externalModelSlot: 'atlas_gate_reinforced',
  },
};

export const DEFENSIVE_TRAP_VISUALS: Record<TrapType, TrapVisualIdentity> = {
  spike_trap: {
    type: 'spike_trap',
    displayName: 'Spike Trap',
    material: 'Dark iron grate plate with retractable steel spikes',
    armedVisual: 'Flush grated pit with gleaming recessed spike tips',
    activeVisual: 'Extended sharp steel spikes bursting upward',
    ambientEffect: 'none',
    accentColor: '#f97316',
    externalModelSlot: 'atlas_trap_spike',
  },
  slow_trap: {
    type: 'slow_trap',
    displayName: 'Slowdown Trap',
    material: 'Sticky glistening amber-cyan viscous ground pool',
    armedVisual: 'Framed pool with concentric sticky ring boundaries',
    activeVisual: 'Splashed stretched tendrils & sticky ripples',
    ambientEffect: 'sticky_bubbles',
    accentColor: '#38bdf8',
    externalModelSlot: 'atlas_trap_slow',
  },
  damage_trap: {
    type: 'damage_trap',
    displayName: 'Damage Trap',
    material: 'Caustic acid/ember pressure plate with warning chevrons',
    armedVisual: 'Bubbling pressurized hazard vents & lime/amber ring',
    activeVisual: 'Active erupting caustic burst & glowing fissure',
    ambientEffect: 'hazard_glow',
    accentColor: '#84cc16',
    externalModelSlot: 'atlas_trap_damage',
  },
};
