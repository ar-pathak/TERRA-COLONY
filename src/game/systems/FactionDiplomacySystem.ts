import { FACTION_IDS } from '../../config/factions';
import type { DiplomacyRelationSnapshot, FactionId } from '../../types/game';

export interface FactionRelationRecord {
  hostility: number; // 0..100
  recentAttacks: number;
  territoryDisputes: number;
  convoyInterceptions: number;
  defensiveWins: number;
  ceasefireUntil: number;
  lastEventTime: number;
}

/**
 * Faction Memory & Diplomacy System (v5.0 Priority 3):
 * Tracks pairwise grievances and combat/logistics history across all 4 colonies.
 * Influences StrategicAIController target selection and temporary truce windows.
 */
export class FactionDiplomacySystem {
  private relations = new Map<string, FactionRelationRecord>();
  private simTime = 0;

  constructor() {
    this.reset();
  }

  private key(from: FactionId, to: FactionId): string {
    return `${from}->${to}`;
  }

  reset(): void {
    this.relations.clear();
    this.simTime = 0;
    for (const a of FACTION_IDS) {
      for (const b of FACTION_IDS) {
        if (a === b) continue;
        // Distinct starting postures between rival colonies
        const initialHostility =
          a === 'red_fire_ants' || b === 'red_fire_ants'
            ? 74
            : a === 'spiders' || b === 'spiders'
              ? 62
              : 54;
        this.relations.set(this.key(a, b), {
          hostility: initialHostility,
          recentAttacks: 0,
          territoryDisputes: 0,
          convoyInterceptions: 0,
          defensiveWins: 0,
          ceasefireUntil: 0,
          lastEventTime: 0,
        });
      }
    }
  }

  getRecord(from: FactionId, to: FactionId): FactionRelationRecord {
    const existing = this.relations.get(this.key(from, to));
    if (existing) return existing;
    const rec: FactionRelationRecord = {
      hostility: 60,
      recentAttacks: 0,
      territoryDisputes: 0,
      convoyInterceptions: 0,
      defensiveWins: 0,
      ceasefireUntil: 0,
      lastEventTime: 0,
    };
    this.relations.set(this.key(from, to), rec);
    return rec;
  }

  recordAttack(victim: FactionId, attacker: FactionId, intensity = 1): void {
    if (victim === attacker) return;
    const r = this.getRecord(victim, attacker);
    r.recentAttacks += 1;
    r.hostility = Math.min(100, r.hostility + 3.5 * intensity);
    r.ceasefireUntil = 0; // attacks break any ceasefire
    r.lastEventTime = this.simTime;
  }

  recordTerritoryDispute(a: FactionId, b: FactionId): void {
    if (a === b) return;
    for (const [f, t] of [
      [a, b],
      [b, a],
    ] as const) {
      const r = this.getRecord(f, t);
      r.territoryDisputes += 1;
      r.hostility = Math.min(100, r.hostility + 6);
      r.lastEventTime = this.simTime;
    }
  }

  recordConvoyInterception(victim: FactionId, attacker: FactionId): void {
    if (victim === attacker) return;
    const r = this.getRecord(victim, attacker);
    r.convoyInterceptions += 1;
    r.hostility = Math.min(100, r.hostility + 14);
    r.ceasefireUntil = 0;
    r.lastEventTime = this.simTime;
  }

  recordDefensiveVictory(defender: FactionId, attacker: FactionId): void {
    if (defender === attacker) return;
    const r = this.getRecord(defender, attacker);
    r.defensiveWins += 1;
    const attRec = this.getRecord(attacker, defender);
    attRec.hostility = Math.max(25, attRec.hostility - 5);
    // Exhausted attacker may briefly pause hostilities
    if (attRec.recentAttacks >= 6 && attRec.hostility < 65) {
      attRec.ceasefireUntil = this.simTime + 35;
    }
  }

  isAtCeasefire(a: FactionId, b: FactionId): boolean {
    return (
      this.getRecord(a, b).ceasefireUntil > this.simTime ||
      this.getRecord(b, a).ceasefireUntil > this.simTime
    );
  }

  getHostility(from: FactionId, to: FactionId): number {
    return this.getRecord(from, to).hostility;
  }

  getPrimaryRival(factionId: FactionId): FactionId | null {
    let best: FactionId | null = null;
    let bestScore = -1;
    for (const other of FACTION_IDS) {
      if (other === factionId || this.isAtCeasefire(factionId, other)) continue;
      const h = this.getHostility(factionId, other);
      if (h > bestScore) {
        bestScore = h;
        best = other;
      }
    }
    return best;
  }

  update(dt: number, simTime: number): void {
    this.simTime = simTime;
    // Gradual cooling of old grudges when no new attacks occur
    for (const r of this.relations.values()) {
      if (simTime - r.lastEventTime > 45 && r.hostility > 40) {
        r.hostility = Math.max(40, r.hostility - dt * 0.15);
      }
    }
  }

  getSnapshots(perspectiveFaction?: FactionId): DiplomacyRelationSnapshot[] {
    const out: DiplomacyRelationSnapshot[] = [];
    for (const [k, r] of this.relations) {
      const [from, to] = k.split('->') as [FactionId, FactionId];
      if (perspectiveFaction && from !== perspectiveFaction) continue;
      const cease = Math.max(0, r.ceasefireUntil - this.simTime);
      const stance: DiplomacyRelationSnapshot['stance'] =
        cease > 0
          ? 'ceasefire'
          : r.hostility >= 78
            ? 'war'
            : r.hostility >= 58
              ? 'hostile'
              : 'tense';
      out.push({
        from,
        to,
        hostility: Math.round(r.hostility),
        recentAttacks: r.recentAttacks,
        territoryDisputes: r.territoryDisputes,
        convoyInterceptions: r.convoyInterceptions,
        defensiveWins: r.defensiveWins,
        ceasefireRemaining: Math.round(cease),
        stance,
      });
    }
    return out;
  }

  serialize(): Array<{ key: string; record: FactionRelationRecord }> {
    return Array.from(this.relations.entries()).map(([key, record]) => ({ key, record: { ...record } }));
  }

  deserialize(items: Array<{ key: string; record: FactionRelationRecord }>): void {
    this.relations.clear();
    for (const it of items) {
      this.relations.set(it.key, { ...it.record });
    }
  }
}
