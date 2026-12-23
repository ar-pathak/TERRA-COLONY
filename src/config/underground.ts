import type { ChamberId, ResourceBundle } from '../types/game';

export interface ChamberDefinition {
  id: ChamberId;
  name: string;
  shortName: string;
  maxLevel: number;
  baseLevel: number;
  baseCost: ResourceBundle; // cost for Lv.1 (or next level scaling)
  costGrowthMult: number;
  color: string;
  description: string;
  effectPerLevel: string;
  // Cross-section SVG layout coordinates (viewBox 0 0 640 310)
  cx: number;
  cy: number;
}

export const UNDERGROUND_CHAMBERS: Record<ChamberId, ChamberDefinition> = {
  royal_chamber: {
    id: 'royal_chamber',
    name: "Royal Queen's Chamber",
    shortName: 'Royal Core',
    maxLevel: 3,
    baseLevel: 1,
    baseCost: { food: 0, material: 90, water: 60 },
    costGrowthMult: 1.45,
    color: '#facc15',
    description: 'Reinforces the heart of the colony and surface Queen HQ.',
    effectPerLevel: '+15% HQ HP · +2 HQ Armor',
    cx: 320,
    cy: 112,
  },
  fungus_garden: {
    id: 'fungus_garden',
    name: 'Fungus Garden',
    shortName: 'Fungus',
    maxLevel: 3,
    baseLevel: 0,
    baseCost: { food: 0, material: 65, water: 55 },
    costGrowthMult: 1.4,
    color: '#4ade80',
    description: 'Cultivates edible glowing mushrooms using slight Material & Water. Outputs Energy + Protein Food.',
    effectPerLevel: '+22 Food/m (60% E / 40% P)',
    cx: 152,
    cy: 162,
  },
  larvae_nursery: {
    id: 'larvae_nursery',
    name: 'Larvae Nursery Chamber',
    shortName: 'Nursery',
    maxLevel: 3,
    baseLevel: 0,
    baseCost: { food: 40, material: 70, water: 50 },
    costGrowthMult: 1.4,
    color: '#f472b6',
    description: 'Warm underground brood caverns for faster hatching and extra egg capacity.',
    effectPerLevel: '+4 Max Eggs · +15% Egg Speed',
    cx: 488,
    cy: 158,
  },
  granary_cistern: {
    id: 'granary_cistern',
    name: 'Granary & Water Cistern',
    shortName: 'Cistern',
    maxLevel: 3,
    baseLevel: 0,
    baseCost: { food: 0, material: 80, water: 45 },
    costGrowthMult: 1.4,
    color: '#38bdf8',
    description: 'Expands colony storage, shields Fungus from Heatwave, and cuts Food spoilage/upkeep.',
    effectPerLevel: '+200F/+150M/+200W · -10% Upkeep',
    cx: 222,
    cy: 248,
  },
  tunnel_barricade: {
    id: 'tunnel_barricade',
    name: 'Tunnel Barricade',
    shortName: 'Barricade',
    maxLevel: 3,
    baseLevel: 0,
    baseCost: { food: 0, material: 75, water: 30 },
    costGrowthMult: 1.35,
    color: '#fb923c',
    description: 'Spiked choke traps at the surface HQ entrance punishing attackers.',
    effectPerLevel: '12 DMG Spike · -30% Slow on Hit',
    cx: 320,
    cy: 42,
  },
  drainage_tunnel: {
    id: 'drainage_tunnel',
    name: 'Drainage Tunnel',
    shortName: 'Drainage',
    maxLevel: 2,
    baseLevel: 0,
    baseCost: { food: 0, material: 60, water: 25 },
    costGrowthMult: 1.45,
    color: '#a78bfa',
    description: 'Channels away Rainstorm & Garden Hose flood water before chambers flood.',
    effectPerLevel: 'Prevents Flooding · Active Drain',
    cx: 426,
    cy: 248,
  },
};

export const CHAMBER_LIST: ChamberDefinition[] = Object.values(UNDERGROUND_CHAMBERS);

export function getChamberUpgradeCost(id: ChamberId, currentLevel: number): ResourceBundle {
  const def = UNDERGROUND_CHAMBERS[id];
  const step = id === 'royal_chamber' ? Math.max(0, currentLevel - 1) : currentLevel;
  const mult = def.costGrowthMult ** step;
  return {
    food: Math.round(def.baseCost.food * mult),
    material: Math.round(def.baseCost.material * mult),
    water: Math.round(def.baseCost.water * mult),
  };
}
