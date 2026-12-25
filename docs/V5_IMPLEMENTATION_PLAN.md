# TERRA COLONY v5.0 — Architecture Audit & Implementation Plan

> Generated during Phase 0 audit directly against commit `c2dca7a` (`main`, Node `v26.14.0`, Vite `8.4.5`, React `19.3.1`, TypeScript `~7.1.2`, Phaser `4.3.0`).

---

## 1. Existing Architecture Summary

| Layer | Key Files | Status at v4.0 Baseline (`c2dca7a`) |
| --- | --- | --- |
| World & Rendering | `MapManager.ts` (407L), `FogOfWarSystem.ts` (167L), `MainScene.ts` (2266L), `CameraController.ts` (150L) | `16384×16384` lazy chunk streaming (`8×8 = 64` chunks, LRU max `24`), 8 biomes, diagonal river + Wetland ponds, `256×256` dirty-checked fog. |
| Core Simulation | `GameEngine.ts` (2876L), `SpatialHash.ts` (66L), `PathfindingSystem.ts` (294L) | Single fixed-step loop (`dt <= 0.05`), uniform `256px` spatial hash, pooled typed-array A* pathfinder. |
| Economy & Territory | `ResourceSystem.ts` (459L), `TerritoryFlag.ts` (67L), `TerritorySystem.ts` (296L), `LogisticsSystem.ts` (105L) | 6 food subtypes (`seeds`, `nectar`, `honeydew`, `insect`, `fruit`, `fungi`), 4-state regen, Energy/Protein ratio, 7 dynamic outpost types, BFS connectivity graph. |
| Military & Defence | `BuildingSystem.ts` (504L), `DefenceSystem.ts` (214L), `CombatSystem.ts` (316L), `FormationSystem.ts` (105L), `fortifications.ts` (161L) | 26+ building catalog, 9 wall tiers + 2 gates with 4-bit auto-tiling, 6 mounted equipment modules, 3 traps, 12 unit types. |
| AI & World Life | `ColonyAI.ts` (606L), `RaiderSystem.ts` (104L), `BattlefieldRemainsSystem.ts` (104L), `ScoutIntelSystem.ts` (120L), `EcosystemSystem.ts` (273L), `WorldEventSystem.ts` (210L) | Situational 3-rival AI, 5 raider camps, corpse decay/contamination, expiring scout intel, 2 world bosses, 3 world events, 4 weather states. |
| Colony Core | `QueenSystem.ts` (223L), `UndergroundSystem.ts` (290L), `TechSystem.ts` (111L), `SelectionSystem.ts` (524L) | Queen Lv.1–5 + 4 Evolution paths + Hunger/Eggs, 6 underground chambers, 6 techs, smart selection + control groups. |
| HUD & Store | `gameStore.ts` (159L), `src/components/hud/*` | Throttled 10 Hz Zustand sync, Radar + `M` Tactical Map, Build Menu, Selection Inspector, Commander/Queen widgets, Tech/Underground/Victory modals. |

---

## 2. Verified v4.0 Issues & Gaps (Audited Directly in Code)

1. **Supply transfers are abstract trickles**: `TerritorySystem.ts` deposits `passiveTrickle` straight into HQ stockpile when `flag.supplyConnected` is true — no inventory reservation, no deficit request, no physical carrier convoy entities, and no convoy interception.
2. **Outpost autonomy is shallow**: `TerritoryFlag` tracks `workerCount` / `patrolCount` and a single flat `localStock`, without worker role assignment (`gatherer`, `carrier`, `builder`, `defender`, `scout`, `repair`), per-subtype inventory (`seeds`, `nectar`, `honeydew`, `insect`, `fruit`, `fungi`, `material`, `water`), reserved/incoming/outgoing accounting, resource-node reservations, patrol leashes, or operational state transitions (`establishing`, `operational`, `understaffed`, `low_supplies`, `under_threat`, `under_siege`, `isolated`, `abandoned`, `destroyed`).
3. **Enemy AI lacks dynamic multi-outpost expansion & diplomacy**: `GameEngine.setupMatch()` places 1 initial outpost per AI faction, and `ColonyAI.ts` never discovers new sites or builds additional outposts. Also `ColonyAI.ts` still checks legacy dead string `f.name === 'Aphid Grove'` (lines 467, 569) and calls `SelectionSystem.computeFormationOffsets()` instead of `FormationSystem`. There is no faction relationship/memory system.
4. **Flanking, morale, leader succession, reinforcement dispatch & siege states are missing**: `CombatSystem.performUnitAttackUnit()` fakes flanking via `target.hp / target.maxHp >= 0.75` rather than attack angle vs. facing direction. Units lack morale/confidence, persistent squad formations with leader failover, and physical reinforcement dispatches.
5. **No multi-tier `WorldSimulationScheduler` or `PerformanceProfiler`**: Every entity runs full simulation logic each frame regardless of distance from camera.
6. **No Save/Load system exists**: There is zero serialization, versioning, or `localStorage`/JSON persistence anywhere in `src/`.
7. **Performance bottlenecks verified in `MainScene.ts` & `GameEngine.ts`**:
   - `MainScene.drawUnderOverlays()` and `drawTopOverlays()` iterate ALL units, buildings, nodes, remains, pheromone dots, and raider camps without viewport culling.
   - `GameEngine.step()` runs `this.buildings.find(...)` inside unit loops (`O(U * B)`) and allocates `.map(...).filter(...)` arrays for `pheromoneTrails` and `minimapPings` every tick.
   - `GameEngine.spawnWorldProps()` still has 5 signature props hardcoded at `8192×8192` coordinates (`1360,6720`, `6220,1580`).
8. **Legacy assets & UI truncation**:
   - `microWorldTextures.ts` registers 4 unused legacy landmark textures (`Fallen Apple`, `Ancient Log`, `Dew Pond`, `Sugar Spill`).
   - `BuildMenu.tsx` truncates long wall titles (`Reinforced Soil Wall`, `Resin-Reinforced Wall`, `Heavy Defensive Wall`) and exits build mode after placing a single wall (no Shift-click chain placement).
   - No automated test suite existed in `package.json`.

---

## 3. Baseline Metrics (`c2dca7a`, prior to v5.0 edits)

- **Build** (`npm.cmd run build`): Pass (`2.64s`, Phaser `1,548.26 kB`, index `401.93 kB`, vendor-ui `239.68 kB`).
- **Lint** (`npm.cmd run lint`): Pass (`0 warnings, 0 errors`, 73 files).
- **Live Dev Browser FPS** (prior v4.0 QA report, 1280×720 sandboxed webview): **29–49 FPS** (37 FPS idle, 31–33 FPS Build Menu open, 46–49 FPS post-placement).
- **Automated Tests**: 0 tests (will add Node 26 native `node --test` suite covering all core systems).

---

## 4. Reuse vs. Extend vs. Create

### Reused Directly
- `MapManager`, `BiomeSystem`, `FogOfWarSystem`, `SpatialHash`, `WeatherSystem`, `WorldEventSystem`, `QueenSystem`, `UndergroundSystem`, `TechSystem`, `EcosystemSystem`, `fortifications.ts`, `fortificationTextures.ts`, `foodEcosystem.ts`, `audio.ts`.

### Extended
- `src/types/game.ts`: Add v5.0 types for Outpost roles/states/inventory, Convoys, Diplomacy, Formations/Morale, Sieges, Reinforcements, Scheduler tiers, Profiler snapshots, and Save data.
- `src/game/entities/TerritoryFlag.ts`: Upgrade with detailed per-subtype inventory, reserved/incoming/outgoing maps, worker role rosters, operational state machine, objectives, siege flag, and garrison patrol radius.
- `src/game/entities/Unit.ts`: Add `assignedOutpostId`, `outpostRole`, `formationId`, `convoyId`, `reinforcementId`, `morale`, `facing` flanking helper, and `simTier`.
- `src/game/systems/FormationSystem.ts`: Extend from stateless offset helper into full `FormationSystem` with `column`, `escort`, `siege`, `scattered`, `line`, `defensive`, `wedge` formations, persistent groups, cohesion score, leader selection/failover, and regrouping.
- `src/game/systems/CombatSystem.ts`: Add true directional flanking math (`dot(attackerDir, targetForward)`), morale/confidence shifts, and siege/scavenging hooks.
- `src/game/systems/LogisticsSystem.ts`: Integrate directly with `ConvoySystem` for real resource deficit requests, reservations, and route safety scoring.
- `src/game/systems/BattlefieldRemainsSystem.ts` & `RaiderSystem.ts`: Connect active scavengers, raider raids on convoys/exposed outposts, and real resource drops when convoys are intercepted.
- `src/game/systems/TerritorySystem.ts`: Delegate autonomous outpost tick & role assignment to `OutpostAutonomySystem`.
- `src/game/systems/ColonyAI.ts`: Delegate strategic evaluation, discovery, multi-outpost construction, and diplomacy reactions to `StrategicAIController` + `FactionDiplomacySystem`.
- `src/game/GameEngine.ts`: Replace `O(U*B)` finds with ID maps, eliminate per-tick array churn, fix `spawnWorldProps()` to `16384×16384`, wire all new v5.0 systems + Save/Load + Stress-test helper.
- `src/game/scenes/MainScene.ts`: Viewport-cull overlays/sprites, render physical convoys, convoy routes, siege rings, formation links, diplomacy alerts, remove legacy landmark texture dependency, support Shift-click wall painting.
- `src/components/hud/*`: Add Outpost Inspector panel, Convoy Inspector panel, Diplomacy/Strategic Intel section, Save/Load buttons, Profiler readout toggle, short building names (no ellipsis clipping), narrow-viewport polish.

### Created (New Modular Systems)
1. `src/game/systems/OutpostAutonomySystem.ts` — Priority worker role assignment, resource reservation, autonomous gathering/storage/repair, patrol & convoy escort coordination, operational states.
2. `src/game/systems/ConvoySystem.ts` — Resource requests, inventory reservations, physical carrier squads + escorts, route following, enemy/raider interception, loot drops, delivery verification (zero duplication).
3. `src/game/systems/FactionDiplomacySystem.ts` — Pairwise faction memory (`hostility`, recent attacks, disputes, convoy interceptions, defensive wins, temporary ceasefires).
4. `src/game/systems/StrategicAIController.ts` — Utility-based strategic state machine, scout-driven territory discovery, autonomous multi-outpost construction using exact same rules as player, supply planning.
5. `src/game/systems/ReinforcementSystem.ts` — Physical military reinforcement requests & travel between HQ/Outposts and threatened fronts.
6. `src/game/systems/SiegeSystem.ts` — Tracks active sieges on outposts/HQs, supply starvation effects, gate/wall breaches, and withdrawal.
7. `src/game/systems/WorldSimulationScheduler.ts` — 3-tier distance-based simulation (`Active` / `Reduced` / `Abstract`) preserving exact inventory & battle continuity.
8. `src/game/systems/PerformanceProfiler.ts` — Frame/update/render/pathfinding/AI/combat/chunk timings and entity/memory counters.
9. `src/game/systems/SaveLoadSystem.ts` — Versioned JSON serialization (`schemaVersion: 5`) + migration + `localStorage` & download/import support with strict reference/inventory validation.
10. `src/game/systems/AssetRegistry.ts` — Hybrid procedural + optional external sprite sheet manifest loader with fallback to procedural canvas textures.
11. `docs/ART_BIBLE.md` — Art direction, proportions, palette, lighting, animation states, sprite sheet specs.
12. `tests/v5-systems.test.mjs` — Automated Node test suite exercising core v5.0 invariants.

---

## 5. Phased Execution & Dependencies

```
Phase 0 (Audit + Plan + Art Bible)
   │
   ▼
Phase 1 (OutpostAutonomySystem + TerritoryFlag subtype inventory + states)
   │
   ▼
Phase 2 (ConvoySystem + LogisticsSystem physical carrier transport & interception)
   │
   ├──► Phase 3 (FactionDiplomacySystem + StrategicAIController multi-outpost expansion)
   │
   └──► Phase 4 (FormationSystem + true flanking/morale + ReinforcementSystem + SiegeSystem + scavenging)
           │
           ▼
        Phase 5 (WorldSimulationScheduler 3-tier + persistent consequences)
           │
           ▼
        Phase 6 (AssetRegistry + legacy texture cleanup + terrain/building visual states)
           │
           ▼
        Phase 7 (SaveLoadSystem + PerformanceProfiler + culling/GC optimizations + UI panels + tests + live QA)
```

---

## 6. Verification & Performance Strategy

- **Automated tests** (`npm.cmd test`): Outpost worker assignment, task reservation, subtype storage caps, inventory reservation & convoy creation/delivery/interception (anti-duplication invariant), outpost isolation, strategic AI expansion feasibility, formation cohesion & leader failover, directional flanking multiplier, reinforcement dispatch, siege transitions, scheduler tiering, and Save/Load round-trip consistency.
- **Build & Lint**: `npm.cmd run build` and `npm.cmd run lint` must exit `0` with `0` warnings and `0` errors.
- **Browser QA**:
  - Live desktop `1280×720` and narrow `735×610` verification across dev server and production preview (`vite preview`).
  - Verify Scenarios A–F (autonomous outpost, physical convoy, AI expansion, formations/siege/remains, distant simulation, FPS stress benchmarks at normal, 100, 250, 500 units and large battle).
  - Verify Save & Reload restores outpost stocks, convoys, diplomacy, formations, and sieges cleanly with 0 console errors.
