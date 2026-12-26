# TERRA COLONY — Project Roadmap

This roadmap reflects **verified repository status** as of commit `2b61714` (`main`). Nothing listed under *Planned* or *Under Research* is implemented yet.

---

## Completed (On `main` @ `2b61714`)

- `16384×16384` lazy chunk-streamed world (`8×8` chunks, LRU `24`) with 8 biomes, rivers, ponds, Fog of War, and Dual-Map (`Radar` + `M` Tactical Map)
- Playable Commander hero (`WASD`, `Q`, `E`, `G`/`H`/`J`), 12 unit types, 7 combat formations, leader failover, directional flanking, morale, siege, reinforcements
- Queen Lv.1–5, Eggs, Hunger, 4 Evolution paths, Energy vs. Protein nutrition, 6 food subtypes, 4-state resource regeneration
- 26+ building catalog, 9 auto-tiling wall tiers + 2 gates + 6 mounted equipment modules, 3 trap types, Underground Nest (`6` chambers + moisture/flooding)
- 7 dynamic Outpost types, `OutpostAutonomySystem`, physical `ConvoySystem`, `FactionDiplomacySystem`, `StrategicAIController`, roaming `RaiderSystem`
- Dynamic Weather (`4` states), Ecosystem bosses (`Giant Stag Beetle`, `Praying Mantis`), Aphid Colonies, 3 World Events, Tech Tree (`6` upgrades), 3 Victory Pathways
- *The Myrmid Chronicle* Campaign (Prologue + Ch. I–V, 6 Lore Relics, 3 Strategic Choices, 3 Endings) & Sandbox Mode
- Main Menu, `SettingsModal` (4-channel Web Audio mixer + `reducedMotion`), `NotificationDrawer`, `SaveLoadModal` (IndexedDB Schema v6, 4 slots, `localStorage` fallback, JSON export/import)
- Batched 2-pass Rainstorm rendering, `PerformanceProfiler`, `WorldSimulationScheduler`, `vercel.json`, 11 unit tests, full open-source docs & GitHub CI/templates

## In Progress

- Final visual verification of the post-screenshot `ResourceBar.tsx` narrow-pill polish (`735×610`)
- Capturing authentic in-game screenshots, banner art, and gameplay GIF for `README.md` (`docs/assets/`)
- Publishing the first tagged SemVer release (after maintainer sign-off and GitHub Settings setup)

## Planned

- **Full Campaign Playthrough & Balance Pass:** End-to-end tuning of Chapters I–V pacing, AI difficulty (`Easy`/`Normal`/`Hard`), and victory timers
- **Automated E2E Browser Tests:** Add headless Playwright smoke tests (Main Menu → New Game → Save/Load → `735×610` overflow)
- **Compact HUD Unit Bar Option:** Optional single-row icon-only layout at `1280×720`
- **Asset Hygiene:** Link `favicon.svg` cleanly in `index.html` and decide whether to remove unused Vite starter assets (`src/assets/hero.png`, `react.svg`, `vite.svg`)
- **Expanded Unit & Integration Tests:** Cover `ResourceSystem`, `TechSystem`, `UndergroundSystem`, `WeatherSystem`, and full Save/Load round-trips

## Under Research

- **External Open-Licensed Sprite / Audio Packs:** Optional high-craft CC0 / CC BY sprite sheets and acoustic ambient stems loaded via `AssetRegistry.ts`
- **Opt-In Cloud Saves:** Optional adapter implementing `SaveSlotStorage` (no backend committed yet)
- **Expanded Modding Layer:** Runtime external JSON mod packs overriding `src/config/*` data safely
- **Additional Biomes / Factions / Diplomacy:** Deeper treaties, trade convoys, or new insect species
- **Accessibility Enhancements:** Colorblind-safe biome/faction palettes, rebindable keys, screen-reader modal focus traps
- **Multiplayer Feasibility:** Deterministic lockstep / state-sync evaluation (major architectural undertaking; **not** scheduled or promised)

## Community Contributions Wanted

- Real gameplay screenshots (`1280×720`) and README banner (`docs/assets/README.md`)
- Adding `"test"` script to `package.json` and expanding automated tests
- `i3`-class CPU/GPU profiling notes and `WorldSimulationScheduler` Tier-2 (`Reduced`) band tuning
- Original/CC0 insect sound effects and ambience loops
- Translations and accessibility audits
