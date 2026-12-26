# Rendering & Performance Guide

- **Main Files:** `src/game/scenes/MainScene.ts`, `src/game/systems/SpatialHash.ts`, `src/game/systems/WorldSimulationScheduler.ts`, `src/game/systems/PerformanceProfiler.ts`, `src/game/systems/MapManager.ts`, `src/game/systems/FogOfWarSystem.ts`

## Key Performance Techniques

1. **Chunked Lazy Terrain (`MapManager.ts`):** `64` chunks (`2048×2048` world px each, `512×512` canvas), LRU cap of `24` cached textures.
2. **Spatial Hash Grid (`SpatialHash.ts`):** `256px` uniform cells replace `O(N²)` nearest-enemy, unit-separation, Web Trap, and Raider queries.
3. **3-Tier Simulation Scheduler (`WorldSimulationScheduler.ts`):**
   - **Active (`A`):** Near camera / combat priority — full-rate stepping.
   - **Reduced (`R`):** Mid-band (widened to `5200` world px) — reduced tick frequency while conserving `dt`.
   - **Abstract (`D`):** Far off-screen — lightweight macro stepping preserving inventory & battle continuity.
4. **Viewport Culling (`MainScene.ts`):** Props, overlays, units, remains, and puddles outside camera bounds skip sprite updates and overlay draws.
5. **Dirty-Checked Fog (`FogOfWarSystem.ts`):** `256×256` grid updated at `5 Hz`; skips texture re-upload when visibility is unchanged.
6. **Batched 2-Pass Rainstorm:** Rain streaks draw in 2 batched passes instead of ~190 per-drop `lineStyle` state switches — lifting 500-unit Rainstorm FPS on `i3-3110M` from `8–10 fps` to `29–37 fps`.
7. **Modal Render Skipping:** Redundant weather/overlay redraws pause while full-screen modals are open.
8. **Vendor Chunk Splitting (`vite.config.ts`):** Isolates `phaser` (`1,548 kB`) and `vendor-ui` (`244 kB`) into long-cache immutable chunks.

## Using the Built-In Profiler

Open **`Ops` → `Diplo`** in-game to view live:
- `Sim ms` (simulation update cost) & `Draw ms` (render cost)
- `Tiers: A:x R:y D:z` (units per scheduler tier)
- `Chunks: n` (cached LRU terrain chunks)
- Stress-test buttons: `100u`, `250u`, `500u` (**set total active units**, non-additive)

See measured Dev vs. Production numbers in [PERFORMANCE_BENCHMARKS.md](PERFORMANCE_BENCHMARKS.md).
