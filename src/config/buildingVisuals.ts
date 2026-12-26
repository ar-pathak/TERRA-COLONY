import type { BuildingType, FactionId } from '../types/game';

export type BuildingIdleEffectKind =
  | 'worker_lantern'
  | 'granary_glint'
  | 'warehouse_crane'
  | 'dew_ripples'
  | 'processor_machinery'
  | 'pit_torch'
  | 'none';

export interface BuildingVisualSpec {
  type: BuildingType;
  silhouette: string;
  materialTheme: string;
  palettePrimary: string;
  paletteAccent: string;
  supportsLevelVariants: boolean;
  maxVisualLevel: 1 | 2 | 3;
  idleEffect: BuildingIdleEffectKind;
  shadowOffset: { x: number; y: number };
  externalModelSlot?: string; // Future CC0 2D atlas / sprite override slot
}

/**
 * Decoupled visual identity mapping kept strictly separate from gameplay definitions
 * (`src/config/buildings.ts`). Every Economy building maps to a unique 2.5D procedural
 * silhouette, material palette, level-variant generator, and optional idle animation.
 */
export const ECONOMY_VISUAL_TYPES: ReadonlySet<BuildingType> = new Set([
  'worker_den',
  'food_storage',
  'material_storage',
  'water_collector',
  'resource_processor',
  'storage',
]);

export const BUILDING_VISUAL_MAP: Partial<Record<BuildingType, BuildingVisualSpec>> = {
  worker_den: {
    type: 'worker_den',
    silhouette: 'A-frame wooden worker cabin with log yard & axe stump',
    materialTheme: 'Cedar timber planks, slate/straw roof, iron axe',
    palettePrimary: '#8c5830',
    paletteAccent: '#facc15',
    supportsLevelVariants: true,
    maxVisualLevel: 3,
    idleEffect: 'worker_lantern',
    shadowOffset: { x: 6, y: 8 },
    externalModelSlot: 'atlas_worker_den',
  },
  food_storage: {
    type: 'food_storage',
    silhouette: 'Raised domed grain silo granary with loading deck & sacks',
    materialTheme: 'Golden thatch dome, woven burlap sacks, oak food barrels',
    palettePrimary: '#a16207',
    paletteAccent: '#fef08a',
    supportsLevelVariants: true,
    maxVisualLevel: 3,
    idleEffect: 'granary_glint',
    shadowOffset: { x: 7, y: 9 },
    externalModelSlot: 'atlas_food_storage',
  },
  material_storage: {
    type: 'material_storage',
    silhouette: 'Wide multi-bay warehouse with open loading dock & crane',
    materialTheme: 'Quarry slate roof, timber crates, stacked stone blocks & logs',
    palettePrimary: '#64748b',
    paletteAccent: '#d6b588',
    supportsLevelVariants: true,
    maxVisualLevel: 3,
    idleEffect: 'warehouse_crane',
    shadowOffset: { x: 7, y: 8 },
    externalModelSlot: 'atlas_material_storage',
  },
  water_collector: {
    type: 'water_collector',
    silhouette: 'Elevated stilt water reservoir tank with radial pipes & dew basin',
    materialTheme: 'Translucent cyan tank, copper hoops/pipes, stone splash basin',
    palettePrimary: '#0ea5e9',
    paletteAccent: '#bae6fd',
    supportsLevelVariants: true,
    maxVisualLevel: 3,
    idleEffect: 'dew_ripples',
    shadowOffset: { x: 8, y: 10 },
    externalModelSlot: 'atlas_dew_tank',
  },
  resource_processor: {
    type: 'resource_processor',
    silhouette: 'Asymmetric brick-and-iron workshop with tall chimney & gear deck',
    materialTheme: 'Cast iron, burnt brick, brass interlocking gears, copper pipes',
    palettePrimary: '#4b5563',
    paletteAccent: '#fb923c',
    supportsLevelVariants: true,
    maxVisualLevel: 3,
    idleEffect: 'processor_machinery',
    shadowOffset: { x: 8, y: 9 },
    externalModelSlot: 'atlas_processor',
  },
  storage: {
    type: 'storage',
    silhouette: 'Sunken subterranean stone pit vault with timber beams & 3 bays',
    materialTheme: 'Raw excavated clay, mossy cut-stone steps, heavy wood struts',
    palettePrimary: '#5c4028',
    paletteAccent: '#a89173',
    supportsLevelVariants: true,
    maxVisualLevel: 3,
    idleEffect: 'pit_torch',
    shadowOffset: { x: 4, y: 5 },
    externalModelSlot: 'atlas_storage_pit',
  },
};

export function economyBuildingTextureKey(
  factionId: FactionId,
  buildingType: BuildingType,
  level: number,
): string {
  const clamped = Math.max(1, Math.min(3, Math.floor(level || 1)));
  return `bldg_${factionId}_${buildingType}_lv${clamped}`;
}

export function resolveBuildingTextureKey(
  factionId: FactionId,
  buildingType: BuildingType,
  level: number,
): string {
  if (ECONOMY_VISUAL_TYPES.has(buildingType)) {
    return economyBuildingTextureKey(factionId, buildingType, level);
  }
  return `bldg_${factionId}_${buildingType}`;
}
