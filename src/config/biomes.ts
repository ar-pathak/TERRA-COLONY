import type { BiomeDefinition, BiomeId } from '../types/game';

/**
 * Data-driven biome definitions.
 * Adding new biomes (e.g. Sunlit Sand for Red Fire Ants, Damp Canopy for Spiders)
 * only requires adding entries here and extending MapManager region generation.
 */
export const BIOMES: Record<BiomeId, BiomeDefinition> = {
  garden_soil: {
    id: 'garden_soil',
    name: 'Garden Soil',
    description: 'Rich loamy earth warmed by sunlight. Ideal for Black Ant colonies.',
    minimapColor: '#6d5034',
    palette: {
      base: '#543f2c',
      mid: '#634b35',
      dark: '#3f2e20',
      accent: '#755a3e',
      detail: '#8f724e',
    },
    homeFactionId: 'black_ants',
    factionBuffs: {
      black_ants: {
        speedMultiplier: 1.2,
        hpRegenPerSecond: 1.8,
        label: '+20% SPD, +HP Regen',
      },
    },
    enemyDebuff: {
      speedMultiplier: 0.9,
      label: '-10% SPD (Enemy Turf)',
    },
  },
  rotting_wood: {
    id: 'rotting_wood',
    name: 'Rotting Wood & Mud',
    description: 'Decaying timber and thick mud hollows. Fortifies Termite carapaces.',
    minimapColor: '#4c352d',
    palette: {
      base: '#453129',
      mid: '#523b31',
      dark: '#31211b',
      accent: '#6a4b3d',
      detail: '#82614f',
    },
    homeFactionId: 'termites',
    factionBuffs: {
      termites: {
        damageReduction: 0.3,
        label: '+30% Armor',
      },
    },
    enemyDebuff: {
      speedMultiplier: 0.9,
      label: '-10% SPD (Enemy Turf)',
    },
  },
  neutral_grass: {
    id: 'neutral_grass',
    name: 'Meadow Grass & Dirt',
    description: 'Open contested forest floor with scattered moss and dirt trails.',
    minimapColor: '#566d3f',
    palette: {
      base: '#4f6338',
      mid: '#5b7241',
      dark: '#3e4f2c',
      accent: '#706348',
      detail: '#7f9151',
    },
    homeFactionId: null,
    factionBuffs: {},
    enemyDebuff: {
      speedMultiplier: 1.0,
      label: 'Neutral',
    },
  },
};

export const BIOME_LIST: BiomeDefinition[] = Object.values(BIOMES);
