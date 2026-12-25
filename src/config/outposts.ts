import type { OutpostType, ResourceBundle } from '../types/game';

export interface OutpostDefinition {
  id: OutpostType;
  name: string;
  shortName: string;
  description: string;
  cost: ResourceBundle;
  buildTime: number;
  influenceRadius: number;
  visionRange: number;
  storageCap: ResourceBundle;
  passiveTrickle: ResourceBundle;
  defaultPatrolRadius: number;
  defenseBonusArmor: number;
  color: string;
}

/**
 * Dynamic, free-placement Outpost definitions used identically by BOTH Player and AI colonies.
 * Replaces old hardcoded fixed/pre-placed outposts.
 */
export const OUTPOST_CATALOG: Record<OutpostType, OutpostDefinition> = {
  forward_nest: {
    id: 'forward_nest',
    name: 'Forward Command Nest',
    shortName: 'Cmd Nest',
    description: 'Secondary colony hub expanding supply lines, rallying armies & local drop-off.',
    cost: { food: 90, material: 130, water: 70 },
    buildTime: 10,
    influenceRadius: 420,
    visionRange: 440,
    storageCap: { food: 360, material: 360, water: 300 },
    passiveTrickle: { food: 4, material: 4, water: 4 },
    defaultPatrolRadius: 260,
    defenseBonusArmor: 2,
    color: '#38bdf8',
  },
  resource_outpost: {
    id: 'resource_outpost',
    name: 'Resource Collection Outpost',
    shortName: 'Harvest',
    description: 'Food & organic drop-off hub speeding nearby gathering & Honeydew trickle.',
    cost: { food: 65, material: 95, water: 45 },
    buildTime: 7.5,
    influenceRadius: 340,
    visionRange: 340,
    storageCap: { food: 420, material: 260, water: 220 },
    passiveTrickle: { food: 10, material: 2, water: 2 },
    defaultPatrolRadius: 210,
    defenseBonusArmor: 1,
    color: '#facc15',
  },
  military_outpost: {
    id: 'military_outpost',
    name: 'Military Outpost',
    shortName: 'Garrison',
    description: 'Forward staging camp granting +3 ARM nearby & larger aggressive patrol reach.',
    cost: { food: 80, material: 120, water: 55 },
    buildTime: 9,
    influenceRadius: 380,
    visionRange: 400,
    storageCap: { food: 260, material: 280, water: 200 },
    passiveTrickle: { food: 0, material: 3, water: 0 },
    defaultPatrolRadius: 320,
    defenseBonusArmor: 3,
    color: '#f87171',
  },
  scout_outpost: {
    id: 'scout_outpost',
    name: 'Scout Outpost',
    shortName: 'Watch',
    description: 'Long-range lookout tower uncovering wide Fog & generating rapid intel reports.',
    cost: { food: 50, material: 80, water: 55 },
    buildTime: 6.5,
    influenceRadius: 300,
    visionRange: 640,
    storageCap: { food: 180, material: 180, water: 180 },
    passiveTrickle: { food: 2, material: 2, water: 2 },
    defaultPatrolRadius: 360,
    defenseBonusArmor: 1,
    color: '#a78bfa',
  },
  defensive_outpost: {
    id: 'defensive_outpost',
    name: 'Defensive Outpost',
    shortName: 'Bastion',
    description: 'Fortified chokepoint bunker with +4 ARM aura for defending units.',
    cost: { food: 65, material: 140, water: 50 },
    buildTime: 9,
    influenceRadius: 330,
    visionRange: 380,
    storageCap: { food: 220, material: 340, water: 200 },
    passiveTrickle: { food: 0, material: 4, water: 0 },
    defaultPatrolRadius: 200,
    defenseBonusArmor: 4,
    color: '#fb923c',
  },
  water_outpost: {
    id: 'water_outpost',
    name: 'Water Collection Outpost',
    shortName: 'Cistern',
    description: 'Dew condenser outpost generating steady Water trickle near ponds & rivers.',
    cost: { food: 45, material: 85, water: 35 },
    buildTime: 6.5,
    influenceRadius: 300,
    visionRange: 320,
    storageCap: { food: 180, material: 220, water: 460 },
    passiveTrickle: { food: 0, material: 2, water: 12 },
    defaultPatrolRadius: 190,
    defenseBonusArmor: 1,
    color: '#0ea5e9',
  },
  mining_outpost: {
    id: 'mining_outpost',
    name: 'Mining Outpost',
    shortName: 'Quarry',
    description: 'Stone & clay quarry outpost yielding high Material trickle in Highlands.',
    cost: { food: 55, material: 105, water: 45 },
    buildTime: 7.5,
    influenceRadius: 320,
    visionRange: 320,
    storageCap: { food: 200, material: 480, water: 200 },
    passiveTrickle: { food: 0, material: 12, water: 0 },
    defaultPatrolRadius: 200,
    defenseBonusArmor: 2,
    color: '#94a3b8',
  },
};

export const OUTPOST_TYPE_LIST: OutpostType[] = [
  'forward_nest',
  'resource_outpost',
  'military_outpost',
  'scout_outpost',
  'defensive_outpost',
  'water_outpost',
  'mining_outpost',
];

export const OUTPOST_MIN_SPACING = 620;
export const OUTPOST_MAX_SUPPLY_LINK_DIST = 4600;
