import type { QueenEvolutionModifiers, QueenEvolutionPath } from '../types/game';

export interface QueenEvolutionDefinition {
  id: QueenEvolutionPath;
  name: string;
  subtitle: string;
  color: string;
  accentClass: string;
  perks: string[];
  modifiers: QueenEvolutionModifiers;
}

export const BASE_QUEEN_EVOLUTION_MODS: QueenEvolutionModifiers = {
  combatDamageMult: 1.0,
  commanderRespawnMult: 1.0,
  bomberCostMult: 1.0,
  bomberDamageMult: 1.0,
  workerGatherMult: 1.0,
  storageCapMult: 1.0,
  queenUpkeepMult: 1.0,
  buildingHpMult: 1.0,
  turretRangeMult: 1.0,
  turretDamageMult: 1.0,
  hqDoubleSpit: false,
  eggSpeedMult: 1.0,
  aphidTrickleMult: 1.0,
  medicCostMult: 1.0,
  medicHealMult: 1.0,
};

export const QUEEN_EVOLUTIONS: Record<QueenEvolutionPath, QueenEvolutionDefinition> = {
  military: {
    id: 'military',
    name: 'Military Queen',
    subtitle: 'Warlord',
    color: '#ef4444',
    accentClass: 'border-red-400/70 bg-red-950/55 text-red-100',
    perks: [
      '+15% Combat Unit Damage',
      '-20% Commander Respawn Time',
      'Bomber Ant: -25% Cost & +20% Blast DMG',
    ],
    modifiers: {
      ...BASE_QUEEN_EVOLUTION_MODS,
      combatDamageMult: 1.15,
      commanderRespawnMult: 0.8,
      bomberCostMult: 0.75,
      bomberDamageMult: 1.2,
    },
  },
  economic: {
    id: 'economic',
    name: 'Economic Queen',
    subtitle: 'Harvester',
    color: '#f59e0b',
    accentClass: 'border-amber-400/70 bg-amber-950/55 text-amber-100',
    perks: [
      '+20% Worker Gather Speed',
      '+25% Storage Pit Capacity',
      '-20% Queen Food Upkeep',
    ],
    modifiers: {
      ...BASE_QUEEN_EVOLUTION_MODS,
      workerGatherMult: 1.2,
      storageCapMult: 1.25,
      queenUpkeepMult: 0.8,
    },
  },
  defensive: {
    id: 'defensive',
    name: 'Defensive Queen',
    subtitle: 'Fortress',
    color: '#38bdf8',
    accentClass: 'border-sky-400/70 bg-sky-950/55 text-sky-100',
    perks: [
      '+30% Building & Wall Max HP',
      '+25% Spitter Mound Range & Damage',
      "Queen's Chamber: Faster Double-Spit Defense",
    ],
    modifiers: {
      ...BASE_QUEEN_EVOLUTION_MODS,
      buildingHpMult: 1.3,
      turretRangeMult: 1.25,
      turretDamageMult: 1.25,
      hqDoubleSpit: true,
    },
  },
  biological: {
    id: 'biological',
    name: 'Biological Queen',
    subtitle: 'Ecosystem',
    color: '#34d399',
    accentClass: 'border-emerald-400/70 bg-emerald-950/55 text-emerald-100',
    perks: [
      '+30% Faster Egg Laying',
      '+50% Aphid Honeydew Trickle',
      'Honeypot Medic: -25% Cost & +25% Heal',
    ],
    modifiers: {
      ...BASE_QUEEN_EVOLUTION_MODS,
      eggSpeedMult: 1.3,
      aphidTrickleMult: 1.5,
      medicCostMult: 0.75,
      medicHealMult: 1.25,
    },
  },
};

export const QUEEN_EVOLUTION_LIST: QueenEvolutionDefinition[] = Object.values(QUEEN_EVOLUTIONS);
