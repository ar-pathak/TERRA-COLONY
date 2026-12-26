import type { CameraViewportSnapshot, SimTier } from '../../types/game';
import type { Unit } from '../entities/Unit';

/**
 * Multi-Level Living World Simulation Scheduler (v5.0 Priority 5 & 7):
 * Assigns each unit a distance-based simulation tier every tick:
 * - Tier 1 (Active): inside/near camera viewport, player commander, or in active combat
 * - Tier 2 (Reduced): mid-range operational regions (accumulated dt every 3 ticks)
 * - Tier 3 (Abstract): very distant regions (accumulated dt every 6 ticks)
 * Ensures distant regions remain alive & consistent without wasting 60 Hz CPU cycles.
 */
export class WorldSimulationScheduler {
  private tickCounter = 0;
  private accumDtByUnit = new Map<number, number>();
  activeCount = 0;
  reducedCount = 0;
  abstractCount = 0;

  reset(): void {
    this.tickCounter = 0;
    this.accumDtByUnit.clear();
    this.activeCount = 0;
    this.reducedCount = 0;
    this.abstractCount = 0;
  }

  beginTick(): void {
    this.tickCounter += 1;
    this.activeCount = 0;
    this.reducedCount = 0;
    this.abstractCount = 0;
  }

  classifyUnit(u: Unit, view: CameraViewportSnapshot, playerFactionId: string): SimTier {
    if (
      u.directControlled ||
      u.unitType === 'commander' ||
      u.selected ||
      u.convoyId !== null ||
      u.state === 'attacking' ||
      u.state === 'chasing' ||
      u.hurtFlashTimer > 0
    ) {
      return 1;
    }

    const cx = view.x + view.width * 0.5;
    const cy = view.y + view.height * 0.5;
    const padX = view.width * 0.5 + 320;
    const padY = view.height * 0.5 + 320;
    const dx = Math.abs(u.x - cx);
    const dy = Math.abs(u.y - cy);

    if (dx <= padX && dy <= padY) return 1;
    // Widen Tier-2 (Reduced) band so mid-map outposts & scouting armies stay responsive without full 60Hz cost
    if (u.factionId === playerFactionId || (dx <= padX + 5200 && dy <= padY + 5200)) return 2;
    return 3;
  }

  /**
   * Returns effective accumulated `dt` to step this unit NOW, or `null` if deferred.
   * Because dt is strictly conserved across skipped frames, movement & gathering totals
   * match full-rate simulation without teleportation or inventory drift.
   */
  shouldStepUnit(u: Unit, dt: number, view: CameraViewportSnapshot, playerFactionId: string): number | null {
    const tier = this.classifyUnit(u, view, playerFactionId);
    u.simTier = tier;

    if (tier === 1) {
      this.activeCount += 1;
      const carry = this.accumDtByUnit.get(u.id) ?? 0;
      if (carry > 0) this.accumDtByUnit.delete(u.id);
      return dt + carry;
    }

    if (tier === 2) {
      this.reducedCount += 1;
      const next = (this.accumDtByUnit.get(u.id) ?? 0) + dt;
      if ((this.tickCounter + u.id) % 3 !== 0) {
        this.accumDtByUnit.set(u.id, next);
        return null;
      }
      this.accumDtByUnit.delete(u.id);
      return Math.min(0.18, next);
    }

    this.abstractCount += 1;
    const next = (this.accumDtByUnit.get(u.id) ?? 0) + dt;
    if ((this.tickCounter + u.id) % 6 !== 0) {
      this.accumDtByUnit.set(u.id, next);
      return null;
    }
    this.accumDtByUnit.delete(u.id);
    return Math.min(0.32, next);
  }

  pruneDeadUnits(aliveIds: Set<number>): void {
    if (this.accumDtByUnit.size <= aliveIds.size) return;
    for (const id of Array.from(this.accumDtByUnit.keys())) {
      if (!aliveIds.has(id)) this.accumDtByUnit.delete(id);
    }
  }
}
