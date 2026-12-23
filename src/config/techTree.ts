import type { TechDefinition, TechId } from '../types/game';

/**
 * Data-driven Colony Tech Tree.
 * Tier 2 upgrades require at least 1 Tier 1 upgrade researched.
 */
export const TECH_TREE: Record<TechId, TechDefinition> = {
  chitin_plating: {
    id: 'chitin_plating',
    name: 'Chitin Plating',
    tier: 1,
    description: 'Hardens exoskeletons across the entire colony.',
    cost: { food: 65, material: 75, water: 55 },
    effectLabel: '+20% Max HP · +2 Armor',
  },
  pheromone_trails: {
    id: 'pheromone_trails',
    name: 'Pheromone Trails',
    tier: 1,
    description: 'Chemical highways streamline foraging and marching.',
    cost: { food: 55, material: 45, water: 70 },
    effectLabel: '+15% Gather · +10% Speed',
  },
  fast_hatching: {
    id: 'fast_hatching',
    name: 'Fast Hatching',
    tier: 1,
    description: 'Warms brood chambers to accelerate larval growth.',
    cost: { food: 80, material: 50, water: 65 },
    effectLabel: '-25% Unit Train Time',
  },
  acid_glands: {
    id: 'acid_glands',
    name: 'Acid Glands',
    tier: 2,
    description: 'Supercharges Acid Spitters (+30% Range, +2 Shred) and Spitter Mounds (+20% DMG).',
    cost: { food: 110, material: 95, water: 120 },
    effectLabel: '+30% Spitter Range · +2 Shred · +20% Mound DMG',
  },
  serrated_mandibles: {
    id: 'serrated_mandibles',
    name: 'Serrated Mandibles',
    tier: 2,
    description: 'Razor-edged jaws devastate heavy armor and chitin.',
    cost: { food: 120, material: 105, water: 95 },
    effectLabel: '+25% Soldier Melee DMG',
  },
  keen_antennae: {
    id: 'keen_antennae',
    name: 'Keen Antennae',
    tier: 2,
    description: 'Amplifies pheromone & silk detection through dense fog.',
    cost: { food: 85, material: 65, water: 110 },
    effectLabel: '+25% Vision · Reveal Webs',
  },
};

export const TECH_LIST: TechDefinition[] = Object.values(TECH_TREE);
export const TIER_1_TECHS: TechDefinition[] = TECH_LIST.filter((t) => t.tier === 1);
export const TIER_2_TECHS: TechDefinition[] = TECH_LIST.filter((t) => t.tier === 2);
