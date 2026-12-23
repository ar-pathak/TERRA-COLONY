import type { BiomeDefinition, BiomeId } from '../types/game';

/**
 * Data-driven 4-corner biome definitions + neutral contested center meadow.
 */
export const BIOMES: Record<BiomeId, BiomeDefinition> = {
  garden_soil: {
    id: 'garden_soil',
    name: 'Garden Soil',
    description: 'Rich loamy earth warmed by sunlight. Ideal for Black Ant colonies.',
    minimapColor: '#6d5034',
    palette: {
      base: '#543f2c',
      mid: '#654c35',
      dark: '#3e2d1f',
      accent: '#785c3f',
      detail: '#947752',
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
      mid: '#543c32',
      dark: '#2f201a',
      accent: '#6c4d3e',
      detail: '#846250',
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
  dry_sand: {
    id: 'dry_sand',
    name: 'Dry Sand & Sunny Rocks',
    description: 'Sun-baked dunes and shale gravel. Fuels ferocious Red Fire Ant swarms.',
    minimapColor: '#a67b46',
    palette: {
      base: '#8c6639',
      mid: '#a17743',
      dark: '#6e4e2a',
      accent: '#bc9156',
      detail: '#d4b078',
    },
    homeFactionId: 'red_fire_ants',
    factionBuffs: {
      red_fire_ants: {
        attackSpeedMultiplier: 1.25,
        attackMultiplier: 1.2,
        label: '+25% ATK SPD, +20% DMG',
      },
    },
    enemyDebuff: {
      speedMultiplier: 0.9,
      label: '-10% SPD (Enemy Turf)',
    },
  },
  dark_hollows: {
    id: 'dark_hollows',
    name: 'Dark Hollows',
    description: 'Damp shadowed crevices draped in silk. Hunting ground of ambush Spiders.',
    minimapColor: '#2f283c',
    palette: {
      base: '#2b2434',
      mid: '#382f44',
      dark: '#1d1724',
      accent: '#4d415c',
      detail: '#6d5e80',
    },
    homeFactionId: 'spiders',
    factionBuffs: {
      spiders: {
        speedMultiplier: 1.22,
        damageReduction: 0.12,
        label: '+22% SPD, Shadow Stealth',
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
    description: 'Open contested forest floor with scattered moss and rich central caches.',
    minimapColor: '#566d3f',
    palette: {
      base: '#4f6338',
      mid: '#5d7442',
      dark: '#3e4f2c',
      accent: '#726449',
      detail: '#829554',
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
