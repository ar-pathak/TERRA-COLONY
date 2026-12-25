import type { RemainsSnapshot, WeatherId } from '../../types/game';
import { dist } from '../utils/noise';

export interface RemainsEntity {
  id: number;
  sourceName: string;
  x: number;
  y: number;
  foodRemaining: number;
  maxFood: number;
  proteinValue: number;
  decayProgress: number; // 0..1
  contamination: number; // 0..1
  alive: boolean;
}

/**
 * Battlefield Remains & Scavenging Ecosystem:
 * Lifecycle: Alive -> Dead -> Remains -> Partially Consumed -> Decomposed -> Removed
 * Heat accelerates decay; Rain slows decay while raising contamination.
 */
export class BattlefieldRemainsSystem {
  remains: RemainsEntity[] = [];
  private nextId: () => number;
  private maxEntries = 85;

  constructor(nextId: () => number) {
    this.nextId = nextId;
  }

  reset(): void {
    this.remains = [];
  }

  spawnRemains(sourceName: string, x: number, y: number, foodAmount: number, proteinValue: number): void {
    if (this.remains.length >= this.maxEntries) {
      this.remains.shift();
    }
    this.remains.push({
      id: this.nextId(),
      sourceName,
      x,
      y,
      foodRemaining: foodAmount,
      maxFood: foodAmount,
      proteinValue,
      decayProgress: 0,
      contamination: 0,
      alive: true,
    });
  }

  harvestAt(id: number, requested: number): { food: number; proteinRatio: number } {
    const r = this.remains.find((it) => it.alive && it.id === id);
    if (!r || r.foodRemaining <= 0) return { food: 0, proteinRatio: 0.7 };
    const taken = Math.min(r.foodRemaining, requested);
    r.foodRemaining -= taken;
    if (r.foodRemaining <= 0) r.alive = false;
    return { food: taken * (1 - r.contamination * 0.35), proteinRatio: Math.min(1, r.proteinValue / Math.max(1, r.maxFood)) };
  }

  findNearest(x: number, y: number, maxRange = 420): RemainsEntity | null {
    let best: RemainsEntity | null = null;
    let bestD = maxRange;
    for (const r of this.remains) {
      if (!r.alive || r.foodRemaining <= 0) continue;
      const d = dist(x, y, r.x, r.y);
      if (d < bestD) {
        bestD = d;
        best = r;
      }
    }
    return best;
  }

  update(dt: number, weather: WeatherId): void {
    const decayRate = weather === 'heatwave' ? 0.022 : weather === 'rain' ? 0.008 : 0.012;
    const contamRate = weather === 'rain' ? 0.018 : weather === 'heatwave' ? 0.006 : 0.008;

    for (const r of this.remains) {
      if (!r.alive) continue;
      r.decayProgress = Math.min(1, r.decayProgress + decayRate * dt);
      r.contamination = Math.min(0.65, r.contamination + contamRate * dt);
      if (r.decayProgress >= 1 || r.foodRemaining <= 0) {
        r.alive = false;
      }
    }
    this.remains = this.remains.filter((r) => r.alive);
  }

  getSnapshots(): RemainsSnapshot[] {
    return this.remains.slice(0, 60).map((r) => ({
      id: r.id,
      sourceName: r.sourceName,
      x: r.x,
      y: r.y,
      foodRemaining: Math.round(r.foodRemaining),
      maxFood: r.maxFood,
      proteinValue: r.proteinValue,
      decayProgress: r.decayProgress,
      contamination: r.contamination,
    }));
  }
}
