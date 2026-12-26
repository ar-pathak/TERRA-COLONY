# System Overview

Complete verified inventory of modules under `src/config/`, `src/game/entities/`, `src/game/systems/`, `src/game/utils/`, and `src/components/hud/`.

---

## 1. Data Configs (`src/config/` — 12 files)

| File | Responsibility |
| --- | --- |
| `biomes.ts` | 8 biomes, palettes, home faction turf buffs & enemy debuffs |
| `buildings.ts` | 26+ building catalog across Economy, Military, Research, Defence, Infra |
| `combatBalance.ts` | 7 formations, trap definitions, damage types, armor mitigation |
| `constants.ts` | World size (`16384×16384`), chunking, camera dead-zone, Commander/Queen/Starvation/Victory constants |
| `factions.ts` | 4 factions (`black_ants`, `termites`, `red_fire_ants`, `spiders`), units, starting stats |
| `foodEcosystem.ts` | 6 food subtypes (`seeds`, `nectar`, `honeydew`, `insect`, `fruit`, `fungi`) & biome yields |
| `fortifications.ts` | 9 wall tiers, 2 gates, 4-bit auto-tile styles, 6 wall equipment modules |
| `outposts.ts` | 7 dynamic outpost definitions (costs, radius, storage, trickle, defense bonus) |
| `queenEvolution.ts` | 4 permanent Queen Evolution paths (*Military, Economic, Defensive, Biological*) |
| `storyData.ts` | *The Myrmid Chronicle* (Prologue + Ch. I–V, 6 Lore Relics, 3 Choices, 3 Endings) |
| `techTree.ts` | 6 upgrades across Tier 1 & Tier 2 |
| `underground.ts` | 6 underground chamber definitions & SVG cross-section coordinates |

---

## 2. Entities (`src/game/entities/` — 9 classes)

| Entity | Purpose |
| --- | --- |
| `Unit.ts` | All 12 unit types, biome/weather/tech modifiers, morale, cargo, roles, status effects, `simTier` |
| `Building.ts` | Surface structures, construction progress, assigned workers, auto-tile mask, wall equipment |
| `ResourceNode.ts` | 4-state regenerating resource pools (`available`, `depleting`, `depleted`, `regenerating`) |
| `TerritoryFlag.ts` | Dynamic outpost hub with per-subtype inventory ledger, worker roles, operational states |
| `Trap.ts` | Build-placed defensive traps (Spike, Slowdown, Damage) |
| `WebTrap.ts` | Spider-deployed translucent slowing web traps |
| `AcidPuddle.ts` | Lingering armor-shredding puddles from Bomber Ant detonations |
| `Projectile.ts` | Acid globs, arrows, thorns, and HQ self-defense spit |
| `WorldBoss.ts` | Giant Stag Beetle & Praying Mantis bosses |

---

## 3. Simulation Systems (`src/game/systems/` — 35 modules)

| Domain | Modules |
| --- | --- |
| **World & Spatial** | `MapManager`, `BiomeSystem`, `FogOfWarSystem`, `SpatialHash`, `PathfindingSystem`, `CameraController`, `AssetRegistry` |
| **Colony Core** | `QueenSystem`, `TechSystem`, `UndergroundSystem`, `BuildingSystem`, `SelectionSystem`, `ResourceSystem` |
| **Territory & Logistics** | `TerritorySystem`, `OutpostAutonomySystem`, `LogisticsSystem`, `ConvoySystem` |
| **AI, Diplomacy & Intel** | `ColonyAI`, `StrategicAIController`, `FactionDiplomacySystem`, `ScoutIntelSystem`, `RaiderSystem` |
| **Combat & Defence** | `CombatSystem`, `FormationSystem`, `DefenceSystem`, `SiegeSystem`, `ReinforcementSystem`, `BattlefieldRemainsSystem` |
| **World Life & Narrative** | `EcosystemSystem`, `WeatherSystem`, `WorldEventSystem`, `CampaignSystem` |
| **Runtime & Persistence** | `WorldSimulationScheduler`, `PerformanceProfiler`, `SaveLoadSystem` |

---

## 4. Utilities (`src/game/utils/` — 7 modules)

- `audio.ts` — 4-channel Web Audio mixer (`Master`, `Music`, `Ambient`, `SFX`, `Mute`)
- `noise.ts` — Deterministic seeded PRNG, value/fbm noise, geometry helpers
- `textures.ts` — Core unit/building/node/web procedural Canvas textures
- `extendedTextures.ts` — Additional building/unit/trap sprites
- `foodTextures.ts` — 6 food subtype textures
- `fortificationTextures.ts` — Auto-tiled wall/gate/equipment textures
- `microWorldTextures.ts` — 2.5D inked props, bottle caps, pencils, leaves, stones

---

## 5. React HUD Components (`src/components/hud/` — 20 files)

`MainMenu`, `GameHUD`, `ResourceBar`, `CommanderHUD`, `QueenWidget`, `QueenEvolutionModal`, `ActionPanel`, `BuildMenu`, `SelectionInspector`, `Minimap`, `TacticalMapModal`, `OutpostConvoyPanel`, `TechPanel`, `UndergroundModal`, `CampaignPanels` (Tracker, Choice Modal, Lore Toast, Lore Archive), `NotificationDrawer`, `SaveLoadModal`, `SettingsModal`, `HelpModal`, `VictoryModal`.
