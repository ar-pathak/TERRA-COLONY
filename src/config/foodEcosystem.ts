import type { BiomeId, FoodSubtype, ResourceType, WorkerPriority } from '../types/game';

export interface FoodSubtypeDefinition {
  id: FoodSubtype;
  name: string;
  description: string;
  nutrition: 'energy' | 'protein';
  defaultAmount: number;
  richAmount: number;
  regenDelaySeconds: number;
  regenRatePerSec: number;
  harvestRateMult: number;
  preferredBiomes: BiomeId[];
  color: string;
  lightColor: string;
  /** Weather / environment sensitivity notes */
  rainRegenMult: number;
  heatwaveRegenMult: number;
}

/**
 * INITIAL BALANCING VALUES — Data-driven Food Ecosystem catalog.
 * Every food resource node tracks its own subtype, capacity, regen delay/rate,
 * nutrition category, biome dependency, and weather sensitivity.
 */
export const FOOD_SUBTYPES: Record<FoodSubtype, FoodSubtypeDefinition> = {
  seeds: {
    id: 'seeds',
    name: 'Grass Seeds',
    description: 'Hardy seeds gathered near meadow grass. Reliable early-game food.',
    nutrition: 'energy',
    defaultAmount: 580,
    richAmount: 920,
    regenDelaySeconds: 42,
    regenRatePerSec: 15,
    harvestRateMult: 1.0,
    preferredBiomes: ['garden_soil', 'neutral_grass'],
    color: '#ca8a04',
    lightColor: '#fde047',
    rainRegenMult: 1.25,
    heatwaveRegenMult: 0.9,
  },
  nectar: {
    id: 'nectar',
    name: 'Flower Nectar',
    description: 'Sweet energy-rich nectar from blooming flowers. Surges in rain.',
    nutrition: 'energy',
    defaultAmount: 660,
    richAmount: 1080,
    regenDelaySeconds: 46,
    regenRatePerSec: 18,
    harvestRateMult: 1.15,
    preferredBiomes: ['garden_soil', 'neutral_grass'],
    color: '#f59e0b',
    lightColor: '#fef08a',
    rainRegenMult: 1.45,
    heatwaveRegenMult: 0.7,
  },
  honeydew: {
    id: 'honeydew',
    name: 'Aphid Honeydew',
    description: 'Sweet secretions tended around healthy plants and aphid groves.',
    nutrition: 'energy',
    defaultAmount: 720,
    richAmount: 1200,
    regenDelaySeconds: 38,
    regenRatePerSec: 20,
    harvestRateMult: 1.2,
    preferredBiomes: ['garden_soil', 'neutral_grass', 'rotting_wood'],
    color: '#84cc16',
    lightColor: '#d9f99d',
    rainRegenMult: 1.35,
    heatwaveRegenMult: 0.8,
  },
  insect: {
    id: 'insect',
    name: 'Insect Prey',
    description: 'Protein-rich beetle grubs and fallen prey vital for Queen egg laying.',
    nutrition: 'protein',
    defaultAmount: 420,
    richAmount: 760,
    regenDelaySeconds: 65,
    regenRatePerSec: 10,
    harvestRateMult: 1.05,
    preferredBiomes: ['rotting_wood', 'dark_hollows', 'dry_sand'],
    color: '#e11d48',
    lightColor: '#fda4af',
    rainRegenMult: 1.0,
    heatwaveRegenMult: 1.1,
  },
  fruit: {
    id: 'fruit',
    name: 'Fallen Fruit',
    description: 'Large sweet fallen berries and orchard scraps with substantial yield.',
    nutrition: 'energy',
    defaultAmount: 960,
    richAmount: 1450,
    regenDelaySeconds: 68,
    regenRatePerSec: 14,
    harvestRateMult: 1.25,
    preferredBiomes: ['garden_soil', 'rotting_wood', 'neutral_grass'],
    color: '#ea580c',
    lightColor: '#fdba74',
    rainRegenMult: 1.3,
    heatwaveRegenMult: 0.85,
  },
  fungi: {
    id: 'fungi',
    name: 'Wild Fungi',
    description: 'Humid forest mushrooms rich in both protein and colony nutrition.',
    nutrition: 'protein',
    defaultAmount: 780,
    richAmount: 1280,
    regenDelaySeconds: 52,
    regenRatePerSec: 17,
    harvestRateMult: 1.0,
    preferredBiomes: ['rotting_wood', 'dark_hollows'],
    color: '#9333ea',
    lightColor: '#d8b4fe',
    rainRegenMult: 1.55,
    heatwaveRegenMult: 0.55,
  },
};

export const FOOD_SUBTYPE_LIST: FoodSubtype[] = ['seeds', 'nectar', 'honeydew', 'insect', 'fruit', 'fungi'];

/**
 * Biome-driven resource spawning profile controlling food abundance,
 * material wealth, water scarcity, and water regeneration modifier.
 */
export const BIOME_RESOURCE_PROFILES: Record<
  BiomeId,
  {
    resourceWeights: Record<ResourceType, number>;
    foodSubtypePool: FoodSubtype[];
    waterRegenMult: number;
    materialLabel: string;
  }
> = {
  garden_soil: {
    resourceWeights: { food: 0.52, material: 0.24, water: 0.24 },
    foodSubtypePool: ['seeds', 'nectar', 'nectar', 'fruit', 'honeydew'],
    waterRegenMult: 1.1,
    materialLabel: 'Garden Twigs',
  },
  neutral_grass: {
    resourceWeights: { food: 0.5, material: 0.25, water: 0.25 },
    foodSubtypePool: ['seeds', 'seeds', 'nectar', 'fruit', 'honeydew'],
    waterRegenMult: 1.0,
    materialLabel: 'Meadow Timber',
  },
  rotting_wood: {
    resourceWeights: { food: 0.58, material: 0.28, water: 0.14 },
    foodSubtypePool: ['fungi', 'fungi', 'fruit', 'insect', 'honeydew'],
    waterRegenMult: 1.15,
    materialLabel: 'Rotting Logs',
  },
  dry_sand: {
    resourceWeights: { food: 0.28, material: 0.54, water: 0.18 },
    foodSubtypePool: ['seeds', 'insect', 'insect'],
    waterRegenMult: 0.65,
    materialLabel: 'Dry Shale',
  },
  rocky_highlands: {
    resourceWeights: { food: 0.18, material: 0.68, water: 0.14 },
    foodSubtypePool: ['seeds', 'insect'],
    waterRegenMult: 0.8,
    materialLabel: 'Clay & Minerals',
  },
  dark_hollows: {
    resourceWeights: { food: 0.48, material: 0.26, water: 0.26 },
    foodSubtypePool: ['fungi', 'fungi', 'insect', 'insect', 'honeydew'],
    waterRegenMult: 1.25,
    materialLabel: 'Cave Stone',
  },
  wetlands: {
    resourceWeights: { food: 0.46, material: 0.14, water: 0.4 },
    foodSubtypePool: ['insect', 'insect', 'honeydew', 'fungi', 'nectar'],
    waterRegenMult: 1.55,
    materialLabel: 'Wetland Reeds',
  },
  ancient_roots: {
    resourceWeights: { food: 0.56, material: 0.28, water: 0.16 },
    foodSubtypePool: ['fruit', 'fruit', 'fungi', 'honeydew', 'nectar'],
    waterRegenMult: 1.15,
    materialLabel: 'Ancient Rootwood',
  },
};

export const WORKER_PRIORITIES: Array<{ id: WorkerPriority; label: string; short: string; desc: string }> = [
  { id: 'balanced', label: 'Balanced', short: 'Bal', desc: 'Auto-assign idle workers across nearest needed resources & construction' },
  { id: 'food', label: 'Food Focus', short: 'Food', desc: 'Prioritize harvesting Seeds, Nectar, Honeydew, Fruit, Fungi & Prey' },
  { id: 'material', label: 'Material Focus', short: 'Mat', desc: 'Prioritize Wood, Clay, Shale & Building Minerals' },
  { id: 'water', label: 'Water Focus', short: 'Dew', desc: 'Prioritize Dew Drops and water caches' },
  { id: 'construct', label: 'Construct', short: 'Build', desc: 'Send idle workers to finish active blueprints first' },
  { id: 'explore', label: 'Explore', short: 'Scout', desc: 'Send idle workers to uncover nearby unexplored Fog tiles' },
  { id: 'defend', label: 'Defend', short: 'Def', desc: 'Rally idle workers back near Queen HQ when enemies approach' },
];
