import { FACTION_IDS } from '../../config/factions';
import { TECH_TREE } from '../../config/techTree';
import type { FactionId, GameEventBus, TechId, TechModifiers } from '../../types/game';
import type { Unit } from '../entities/Unit';
import type { ResourceSystem } from './ResourceSystem';

/**
 * Manages Colony Tech Tree progression for all 4 factions.
 */
export class TechSystem {
  private researched: Record<FactionId, Set<TechId>>;
  private resourceSystem: ResourceSystem;
  private events: GameEventBus;

  constructor(resourceSystem: ResourceSystem, events: GameEventBus) {
    this.resourceSystem = resourceSystem;
    this.events = events;
    this.researched = this.createEmptySets();
  }

  private createEmptySets(): Record<FactionId, Set<TechId>> {
    const out = {} as Record<FactionId, Set<TechId>>;
    for (const id of FACTION_IDS) out[id] = new Set<TechId>();
    return out;
  }

  reset(): void {
    this.researched = this.createEmptySets();
  }

  hasTech(factionId: FactionId, techId: TechId): boolean {
    return this.researched[factionId].has(techId);
  }

  getResearchedList(factionId: FactionId): TechId[] {
    return Array.from(this.researched[factionId]);
  }

  getResearchedCount(factionId: FactionId): number {
    return this.researched[factionId].size;
  }

  serialize(): Record<FactionId, TechId[]> {
    const out = {} as Record<FactionId, TechId[]>;
    for (const id of FACTION_IDS) out[id] = Array.from(this.researched[id]);
    return out;
  }

  deserialize(data?: Record<FactionId, TechId[]>): void {
    if (!data) return;
    for (const id of FACTION_IDS) {
      if (Array.isArray(data[id])) this.researched[id] = new Set(data[id]);
    }
  }

  hasTier1Complete(factionId: FactionId): boolean {
    for (const t of this.researched[factionId]) {
      if (TECH_TREE[t].tier === 1) return true;
    }
    return false;
  }

  canResearch(factionId: FactionId, techId: TechId): { ok: boolean; reason?: string } {
    const def = TECH_TREE[techId];
    if (this.hasTech(factionId, techId)) return { ok: false, reason: 'Already researched' };
    if (def.tier === 2 && !this.hasTier1Complete(factionId)) {
      return { ok: false, reason: 'Requires 1 Tier 1 tech' };
    }
    if (!this.resourceSystem.canAfford(factionId, def.cost)) {
      return { ok: false, reason: 'Insufficient resources' };
    }
    return { ok: true };
  }

  research(factionId: FactionId, techId: TechId, units: Unit[], isPlayer: boolean): boolean {
    const check = this.canResearch(factionId, techId);
    if (!check.ok) {
      if (isPlayer) this.events.onSound('error');
      return false;
    }

    const def = TECH_TREE[techId];
    if (!this.resourceSystem.spend(factionId, def.cost)) return false;

    this.researched[factionId].add(techId);

    // Apply immediate multiplicative upgrade for Chitin Plating (+20% Max HP)
    // Preserves permanent bonuses like the Commander's Stag Beetle Trophy (+15% Max HP).
    if (techId === 'chitin_plating') {
      for (const u of units) {
        if (!u.alive || u.factionId !== factionId) continue;
        const oldMax = u.maxHp;
        const trophyMult = u.hasChitinSheen ? 1.15 : 1.0;
        u.maxHp = Math.round(u.def.maxHp * 1.2 * trophyMult);
        const gain = u.maxHp - oldMax;
        if (gain > 0) u.hp = Math.min(u.maxHp, u.hp + gain);
      }
    }

    if (isPlayer) {
      this.events.onSound('tech_complete');
      this.events.onRaidAlert(`Evolution Complete: ${def.name} (${def.effectLabel})`);
    }
    return true;
  }

  getModifiers(factionId: FactionId): TechModifiers {
    const set = this.researched[factionId];
    return {
      hpMultiplier: set.has('chitin_plating') ? 1.2 : 1.0,
      armorBonus: set.has('chitin_plating') ? 2 : 0,
      gatherSpeedMultiplier: set.has('pheromone_trails') ? 1.15 : 1.0,
      moveSpeedMultiplier: set.has('pheromone_trails') ? 1.1 : 1.0,
      trainSpeedBonus: set.has('fast_hatching') ? 0.25 : 0,
      soldierAttackMultiplier: set.has('serrated_mandibles') ? 1.25 : 1.0,
      visionMultiplier: set.has('keen_antennae') ? 1.25 : 1.0,
      unlocksSpitter: true, // Acid Spitter is now unlocked at Queen Lv.2; Acid Glands supercharges it!
      revealsWebsFarther: set.has('keen_antennae'),
      spitterRangeMult: set.has('acid_glands') ? 1.3 : 1.0,
      spitterExtraShred: set.has('acid_glands') ? 2 : 0,
      turretDamageMult: set.has('acid_glands') ? 1.2 : 1.0,
    };
  }
}
