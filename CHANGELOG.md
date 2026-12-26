# Changelog

All notable changes to **TERRA COLONY: The Myrmid Chronicle** are documented in this file.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and future published releases will follow [Semantic Versioning](docs/VERSIONING_POLICY.md).

> **Important Release Notice:** As of 2026-12-26, `package.json` is `0.0.0` and **no Git release tags or GitHub Releases have been published yet**. The entries under `[Unreleased]` document **verified internal development milestones** from Git history (`adfc918` → `2b61714`).

---

## [Unreleased] — Internal Development History

### Final Product Transformation (`2b61714`)
- **Added** Main Menu (`MainMenu.tsx`) with animated radial backdrop, `Continue` (sorted by newest `savedAt`), `New Game` (Campaign/Sandbox, Difficulty, World Seed), `Load Game`, `Lore & Story`, `Settings`, and `Credits & Licenses`.
- **Added** *The Myrmid Chronicle* campaign (`src/config/storyData.ts`, `CampaignSystem.ts`): Prologue + Chapters I–V, 6 discoverable physical Lore Relics, 3 consequential Strategic Choices, and 3 campaign endings.
- **Added** Save Schema **v6** (`SaveLoadSystem.ts`) backed by `IndexedDB` (`terra_colony_db`/`saves`) with synchronous `localStorage` fallback, 4 slots (`autosave`, `slot_1`–`slot_3`), `120s` autosave, full Queen/Tech/Underground/Weather/ResourceNode/Campaign/Settings persistence, and `v4/v5 → v6` migration.
- **Added** 4-channel Web Audio mixer (`audio.ts`: Master, Music Pad, Ambient, SFX, Mute) + `SettingsModal.tsx` with `reducedMotion` support.
- **Added** Physical roaming Raider scavenger squads (`RaiderSystem.ts`), `NotificationDrawer.tsx`, `CampaignPanels.tsx`, boot loading spinner (`App.tsx`), Demolish confirm gate, and `vercel.json` deployment config.
- **Added** Design/audit documentation suite (`FINAL_PROJECT_AUDIT.md`, `PRODUCTION_READINESS_REPORT.md`, `GAME_DESIGN_DOCUMENT.md`, `STORY_BIBLE.md`, `WORLD_AND_BIOME_DESIGN.md`, `ART_DIRECTION.md`, `ASSET_MANIFEST.md`, `ASSET_LICENSES.md`, `UI_UX_DESIGN.md`, `TECHNICAL_ARCHITECTURE.md`, `STORAGE_AND_PERSISTENCE.md`, `PERFORMANCE_AND_RELEASE_PLAN.md`, `DEPLOYMENT_GUIDE.md`, `public/asset-manifest.json`).
- **Improved** Batched 2-pass Rainstorm rendering (500-unit Rainstorm on `i3-3110M` jumped from `8–10 fps` in v5.0 Prod to `29–37 fps` in final Prod preview) and widened `WorldSimulationScheduler` Tier-2 band (`2600` → `5200`).
- **Fixed** `GameEngine.ts` `TS2367` victory control-flow narrowing via `finalizeMatch()`, expanded `Ops` footer clipping at `1280×720`, hidden `Save`/`Settings`/`Menu` controls at `735×610`, and `MainMenu` `Continue` slot ordering.
- **Tests** Expanded `tests/v5-systems.test.ts` to **11 / 11 passing** tests.

### Internal Milestone v5.0 — Living World & Autonomous Warfare (`c537053`)
- Added `OutpostAutonomySystem`, `ConvoySystem` (real cargo withdrawal/delivery/interception), `FactionDiplomacySystem`, `StrategicAIController`, `FormationSystem` (7 formations + leader failover), directional flanking, `SiegeSystem`, `ReinforcementSystem`, `WorldSimulationScheduler`, `PerformanceProfiler`, `SaveLoadSystem` v5, `AssetRegistry`, and `OutpostConvoyPanel.tsx`.
- Added initial 9-test unit suite in `tests/v5-systems.test.ts`.

### Internal Milestone v4.0 — Massive World & Fortifications (`c2dca7a`)
- Expanded world to `16384×16384` (`8×8` lazy chunks, LRU `24`), 8 biomes, winding diagonal river/ponds, 9 auto-tiling wall tiers + 2 gates + 6 mounted equipment modules, 7 dynamic outpost types, `ScoutIntelSystem`, `RaiderSystem`, `BattlefieldRemainsSystem`, and `LogisticsSystem`.

### Internal Milestone v3.0 — Ecosystem, Building Catalog & Underground (`40ffa0f` → `18e62f2`)
- `18e62f2`: `8192×8192` world, 5 biomes (+Rocky Highlands), 6 food subtypes, dead-zone `CameraController`, worker priorities, pheromone trails.
- `11be849`: Expanded Base Building catalog, Defence/Traps, 6 military units, Formations, 5 raid types, Underground connectivity.
- `6a3372a`: Underground Nest layer (`6` chambers), Fungus Gardens, Tunnel Barricades, modal render optimization.
- `9595e34`: 4 Queen Evolution Paths, Honeypot Medic, Exploding Bomber Ant, Situational AI, Phaser vendor chunk split.
- `40ffa0f`: World Boss targeting fixes, modal hotkey locks, 4-state resource regeneration, Energy vs. Protein nutrition, 3 Victory Pathways.

### Internal Milestones v2.0 (`9aeb6c2` → `97f832a`)
- `97f832a`: Aphid Colonies, Giant Stag Beetle & Praying Mantis bosses, 3 World Events, enemy AI personalities, 2.5D inked visuals.
- `4d21175`: `6400×6400` chunked world, Territory Capture Outposts, Dual-Map (`M` Tactical Map), Fog optimization.
- `9aeb6c2`: Playable Commander hero (`WASD`, `Q`, `E`, `G`/`H`/`J`), Queen levels/eggs/hunger, Colony Food upkeep.

### Internal Milestones Phase 1–3 (`adfc918` → `b4a433e`)
- `b4a433e`: Dynamic Weather (4 states), Tech Tree (6 techs), Acid Spitters, Spitter Mound, Spatial Hash grid.
- `c87ae29`: 3-state Fog of War, A* pathfinding, 4 factions (+Red Fire Ants & Spiders), RTS control polish.
- `adfc918`: Core RTS foundation (Black Ants vs. Termites, biomes, economy, React + Phaser + Zustand architecture).
