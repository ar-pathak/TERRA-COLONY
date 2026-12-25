import { FACTIONS } from '../../config/factions';
import type { FactionId, RaiderCampSnapshot, ScoutIntelReport } from '../../types/game';
import type { Building } from '../entities/Building';
import type { TerritoryFlag } from '../entities/TerritoryFlag';
import type { Unit } from '../entities/Unit';
import { dist } from '../utils/noise';

/**
 * Scout Specialization & Expiring Intelligence Report System.
 * Never grants omniscient vision — intel ages out unless scouts maintain surveillance!
 */
export class ScoutIntelSystem {
  reports: ScoutIntelReport[] = [];
  private scanTimer = 1.2;
  private nextId: () => number;

  constructor(nextId: () => number) {
    this.nextId = nextId;
  }

  reset(): void {
    this.reports = [];
    this.scanTimer = 1.2;
  }

  update(
    dt: number,
    simTime: number,
    playerFactionId: FactionId,
    units: Unit[],
    buildings: Building[],
    outposts: TerritoryFlag[],
    raiderCamps: RaiderCampSnapshot[],
  ): void {
    // Expire stale reports
    this.reports = this.reports.filter((r) => simTime - r.timestamp < r.staleAfterSeconds);

    this.scanTimer -= dt;
    if (this.scanTimer > 0) return;
    this.scanTimer = 1.8;

    const scouts = units.filter((u) => u.alive && u.factionId === playerFactionId && u.unitType === 'scout');
    const scoutOutposts = outposts.filter((o) => o.ownerId === playerFactionId && o.outpostType === 'scout_outpost');

    const observers = [
      ...scouts.map((s) => ({ x: s.x, y: s.y, range: s.def.visionRange * 1.15 })),
      ...scoutOutposts.map((o) => ({ x: o.x, y: o.y, range: o.visionRange * 1.1 })),
    ];

    for (const obs of observers) {
      // Detect enemy buildings
      for (const b of buildings) {
        if (!b.alive || b.factionId === playerFactionId) continue;
        if (dist(obs.x, obs.y, b.x, b.y) <= obs.range) {
          this.upsertReport({
            kind: b.def.isHQ ? 'colony' : 'defense',
            summary: `${FACTIONS[b.factionId].shortName} ${b.def.name}`,
            x: b.x,
            y: b.y,
            factionId: b.factionId,
            threatLevel: b.def.isHQ ? 'high' : 'medium',
            timestamp: simTime,
            staleAfterSeconds: 55,
          });
        }
      }

      // Detect enemy army units
      const nearEnemies = units.filter(
        (u) => u.alive && u.factionId !== playerFactionId && !u.def.canGather && dist(obs.x, obs.y, u.x, u.y) <= obs.range,
      );
      if (nearEnemies.length >= 2) {
        const sample = nearEnemies[0];
        this.upsertReport({
          kind: 'army',
          summary: `${FACTIONS[sample.factionId].shortName} squad (${nearEnemies.length})`,
          x: sample.x,
          y: sample.y,
          factionId: sample.factionId,
          threatLevel: nearEnemies.length >= 5 ? 'high' : 'medium',
          timestamp: simTime,
          staleAfterSeconds: 32,
        });
      }

      // Detect Raider Camps
      for (const rc of raiderCamps) {
        if (dist(obs.x, obs.y, rc.x, rc.y) <= obs.range) {
          this.upsertReport({
            kind: 'raider',
            summary: `Raider Camp (${rc.raiderCount} raiders)`,
            x: rc.x,
            y: rc.y,
            factionId: 'raiders',
            threatLevel: rc.raiderCount >= 4 ? 'high' : 'low',
            timestamp: simTime,
            staleAfterSeconds: 45,
          });
        }
      }
    }
  }

  private upsertReport(data: Omit<ScoutIntelReport, 'id'>): void {
    const existing = this.reports.find(
      (r) => r.kind === data.kind && r.factionId === data.factionId && dist(r.x, r.y, data.x, data.y) < 340,
    );
    if (existing) {
      existing.summary = data.summary;
      existing.x = data.x;
      existing.y = data.y;
      existing.threatLevel = data.threatLevel;
      existing.timestamp = data.timestamp;
      existing.staleAfterSeconds = data.staleAfterSeconds;
      return;
    }
    this.reports.unshift({ id: this.nextId(), ...data });
    if (this.reports.length > 14) this.reports.length = 14;
  }
}
