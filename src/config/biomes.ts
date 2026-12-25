import type { BiomeDefinition, BiomeId } from '../types/game';

/**
 * Data-driven 4-corner biome definitions + neutral contested center meadow.
 */
export const BIOMES: Record<BiomeId, BiomeDefinition> = {
  garden_soil: {
    id: 'garden_soil',
    name: 'Green Meadows',
    description: 'Lush sunlit grass, wildflowers, seeds, and loamy soil ideal for Black Ants.',
    minimapColor: '#56743c',
    palette: {
      base: '#4e6334',
      mid: '#5d753f',
      dark: '#384725',
      accent: '#768c4d',
      detail: '#98ad63',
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
    name: 'Rotten Forest',
    description: 'Dead trees, glowing fungi, fallen leaves, and rich organic matter fortifying Termites.',
    minimapColor: '#4c352d',
    palette: {
      base: '#443028',
      mid: '#543c32',
      dark: '#2c1e18',
      accent: '#6c4d3e',
      detail: '#8a644f',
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
    name: 'Drylands',
    description: 'Sun-baked cracked soil, rocks, and scarce water. Fuels ferocious Red Fire Ant swarms.',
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
  rocky_highlands: {
    id: 'rocky_highlands',
    name: 'Rocky Highlands',
    description: 'High-stone ridges rich in clay, gravel, and building minerals, with scarce food.',
    minimapColor: '#69707a',
    palette: {
      base: '#5a6069',
      mid: '#6c737d',
      dark: '#3f444c',
      accent: '#828a94',
      detail: '#a3aab5',
    },
    homeFactionId: null,
    factionBuffs: {},
    enemyDebuff: {
      speedMultiplier: 1.0,
      label: 'High Stone (+Materials)',
    },
  },
  dark_hollows: {
    id: 'dark_hollows',
    name: 'Dark Hollows',
    description: 'Damp shadowed crevices with rare fungi, prey, and silk traps. Hunting ground of Spiders.',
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
  wetlands: {
    id: 'wetlands',
    name: 'Wetlands',
    description: 'Shallow puddles, reeds, damp mud, and rich insect prey near waterways.',
    minimapColor: '#375c58',
    palette: {
      base: '#2e4e49',
      mid: '#3b615b',
      dark: '#1f3632',
      accent: '#4d7a72',
      detail: '#72a89e',
    },
    homeFactionId: null,
    factionBuffs: {},
    enemyDebuff: {
      speedMultiplier: 1.0,
      label: 'Damp Reeds (+Dew/Prey)',
    },
  },
  ancient_roots: {
    id: 'ancient_roots',
    name: 'Ancient Roots',
    description: 'Enormous gnarled roots forming protected chokepoints and nutrient-rich soil.',
    minimapColor: '#5c4632',
    palette: {
      base: '#4a3826',
      mid: '#5d4731',
      dark: '#312316',
      accent: '#785a3d',
      detail: '#a17c58',
    },
    homeFactionId: null,
    factionBuffs: {},
    enemyDebuff: {
      speedMultiplier: 1.0,
      label: 'Sheltered Soil (+Fruit/Fungi)',
    },
  },
  neutral_grass: {
    id: 'neutral_grass',
    name: 'Open Wilderness',
    description: 'Vast contested meadows and wilderness trails connecting all regions.',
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
