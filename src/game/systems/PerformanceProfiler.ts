import type { PerformanceSnapshot } from '../../types/game';

/**
 * Lightweight zero-allocation Performance Profiler (v5.0 Priority 7).
 * Reports EMA-smoothed frame/update/render/pathfinding/AI/combat/chunk timings.
 */
export class PerformanceProfiler {
  frameMs = 16.6;
  updateMs = 0;
  renderMs = 0;
  pathfindingMs = 0;
  aiMs = 0;
  combatMs = 0;
  chunkGenMs = 0;
  drawCountHint = 0;

  private ema(prev: number, sample: number): number {
    return prev * 0.88 + sample * 0.12;
  }

  recordFrame(ms: number): void {
    this.frameMs = this.ema(this.frameMs, ms);
  }

  recordUpdate(ms: number): void {
    this.updateMs = this.ema(this.updateMs, ms);
  }

  recordRender(ms: number): void {
    this.renderMs = this.ema(this.renderMs, ms);
  }

  recordPathfinding(ms: number): void {
    this.pathfindingMs = this.ema(this.pathfindingMs, ms);
  }

  recordAI(ms: number): void {
    this.aiMs = this.ema(this.aiMs, ms);
  }

  recordCombat(ms: number): void {
    this.combatMs = this.ema(this.combatMs, ms);
  }

  recordChunkGen(ms: number): void {
    this.chunkGenMs = this.ema(this.chunkGenMs, ms);
  }

  getSnapshot(counts: {
    activeUnits: number;
    simActiveCount: number;
    simReducedCount: number;
    simAbstractCount: number;
    cachedChunks: number;
    convoyCount: number;
    remainsCount: number;
  }): PerformanceSnapshot {
    const r = (n: number) => Math.round(n * 100) / 100;
    return {
      frameMs: r(this.frameMs),
      updateMs: r(this.updateMs),
      renderMs: r(this.renderMs),
      pathfindingMs: r(this.pathfindingMs),
      aiMs: r(this.aiMs),
      combatMs: r(this.combatMs),
      chunkGenMs: r(this.chunkGenMs),
      drawCountHint: this.drawCountHint,
      ...counts,
    };
  }
}
