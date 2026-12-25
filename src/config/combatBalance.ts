import type { DamageType, DifficultyId, FormationType, RaidType, TrapType } from '../types/game';

/**
 * INITIAL BALANCING VALUES — Centralized combat, defence, trap, formation,
 * raid, and difficulty configuration so balancing never scatters across systems.
 */
export const COMBAT_BALANCE = {
  minDamage: 1,
  retreatHpThreshold: 0.24, // Retreat toward HQ / Healing Chamber below 24% HP
  retreatRecoverThreshold: 0.65, // Return to duty once healed above 65% HP
  defendLeashRadius: 420, // Avoid chasing enemies too far from colony / guard post
  guardPostAuraRadius: 190,
  guardPostArmorBonus: 2,
  healingChamberRadius: 185,
  healingChamberAmount: 10,
  healingChamberInterval: 2.0,
  assassinFlankBonusMult: 1.4, // +40% burst damage flanking from behind or vs >=75% HP target
  siegeStructureMult: 3.0, // Siege Beetle deals 3x damage to Walls & Buildings
  buildingDemolishRefundRatio: 0.5,
  repairMaterialPerHp: 0.08,
  workerDiminishingBase: 0.35, // Each extra worker adds 1 / (1 + 0.35 * idx) build rate
  maxAssignedWorkersPerSite: 4,
  raidRetreatStrengthRatio: 0.3, // AI raid retreats when under 30% remaining strength
} as const;

export const DAMAGE_TYPE_MODIFIERS: Record<
  DamageType,
  { vsUnit: number; vsStructure: number; vsWall: number; armorPiercing: number }
> = {
  melee: { vsUnit: 1.0, vsStructure: 0.9, vsWall: 0.75, armorPiercing: 0 },
  pierce: { vsUnit: 1.05, vsStructure: 0.55, vsWall: 0.45, armorPiercing: 1 },
  siege: { vsUnit: 0.85, vsStructure: 3.0, vsWall: 3.2, armorPiercing: 3 },
  acid: { vsUnit: 1.0, vsStructure: 1.1, vsWall: 1.0, armorPiercing: 2 },
  burn: { vsUnit: 1.0, vsStructure: 0.5, vsWall: 0.3, armorPiercing: 99 },
  trap: { vsUnit: 1.0, vsStructure: 0, vsWall: 0, armorPiercing: 1 },
};

export interface TrapDefinition {
  type: TrapType;
  name: string;
  description: string;
  cost: { food: number; material: number; water: number };
  triggerRadius: number;
  damage: number;
  damageType: DamageType;
  slowDuration: number;
  armorShred: number;
  burnDps: number;
  burnDuration: number;
  cooldown: number;
  buildTime: number;
}

export const TRAP_DEFINITIONS: Record<TrapType, TrapDefinition> = {
  spike_trap: {
    type: 'spike_trap',
    name: 'Spike Trap',
    description: 'Concealed sharpened chitin stakes dealing burst pierce damage.',
    cost: { food: 0, material: 30, water: 10 },
    triggerRadius: 34,
    damage: 34,
    damageType: 'pierce',
    slowDuration: 0,
    armorShred: 0,
    burnDps: 0,
    burnDuration: 0,
    cooldown: 5.5,
    buildTime: 2.5,
  },
  slow_trap: {
    type: 'slow_trap',
    name: 'Slowdown Trap',
    description: 'Sticky resin snare slowing hostile invaders by -45% for 4 seconds.',
    cost: { food: 12, material: 24, water: 20 },
    triggerRadius: 42,
    damage: 6,
    damageType: 'trap',
    slowDuration: 4.0,
    armorShred: 0,
    burnDps: 0,
    burnDuration: 0,
    cooldown: 4.5,
    buildTime: 2.5,
  },
  damage_trap: {
    type: 'damage_trap',
    name: 'Damage Trap',
    description: 'Corrosive acid-venom snare shredding armor and applying burn DoT.',
    cost: { food: 18, material: 32, water: 28 },
    triggerRadius: 38,
    damage: 20,
    damageType: 'acid',
    slowDuration: 1.5,
    armorShred: 3,
    burnDps: 5,
    burnDuration: 3.0,
    cooldown: 6.5,
    buildTime: 3.0,
  },
};

export const TRAP_TYPES: TrapType[] = ['spike_trap', 'slow_trap', 'damage_trap'];

export const FORMATION_META: Record<FormationType, { label: string; short: string; desc: string }> = {
  line: { label: 'Line Formation', short: 'Line', desc: 'Wide frontal wall maximizing melee engagement' },
  defensive: { label: 'Defensive Ring', short: 'Defend', desc: 'Protective circle keeping Medics & Archers inside' },
  wedge: { label: 'Wedge Chevron', short: 'Wedge', desc: 'Heavy Tanks lead the point to break enemy lines' },
  spread: { label: 'Spread Formation', short: 'Spread', desc: 'Loose spacing minimizing Bomber & AoE splash' },
  column: { label: 'Column March', short: 'Column', desc: 'Narrow march file ideal for tight corridors & rivers' },
  escort: { label: 'Convoy Escort', short: 'Escort', desc: 'Guards ring carriers tightly while marching' },
  siege: { label: 'Siege Arc', short: 'Siege', desc: 'Siege beetles forward, ranged artillery safely behind' },
};

export const FORMATION_TYPES: FormationType[] = ['line', 'defensive', 'wedge', 'spread', 'column', 'escort', 'siege'];

export interface DifficultyConfig {
  id: DifficultyId;
  label: string;
  aiRaidIntervalMult: number;
  aiUnitStatMult: number;
  aiUpkeepMult: number;
  raidSizeMult: number;
  scoutFrequencyMult: number;
}

export const DIFFICULTY_CONFIGS: Record<DifficultyId, DifficultyConfig> = {
  easy: {
    id: 'easy',
    label: 'Easy',
    aiRaidIntervalMult: 1.35,
    aiUnitStatMult: 0.85,
    aiUpkeepMult: 0.55,
    raidSizeMult: 0.75,
    scoutFrequencyMult: 0.7,
  },
  normal: {
    id: 'normal',
    label: 'Normal',
    aiRaidIntervalMult: 1.0,
    aiUnitStatMult: 1.0,
    aiUpkeepMult: 0.4,
    raidSizeMult: 1.0,
    scoutFrequencyMult: 1.0,
  },
  hard: {
    id: 'hard',
    label: 'Hard',
    aiRaidIntervalMult: 0.78,
    aiUnitStatMult: 1.15,
    aiUpkeepMult: 0.25,
    raidSizeMult: 1.3,
    scoutFrequencyMult: 1.4,
  },
};

export const RAID_TYPE_LABELS: Record<RaidType, string> = {
  worker_raid: 'Worker Raid',
  small_invasion: 'Small Invasion',
  heavy_assault: 'Heavy Assault',
  siege_attack: 'Siege Attack',
  underground_invasion: 'Underground Invasion',
};
