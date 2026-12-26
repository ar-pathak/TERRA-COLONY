# Architecture Guide

**TERRA COLONY** separates **data definitions**, **pure TypeScript simulation**, **Phaser 4 rendering/input**, **Zustand UI bridging**, and **React HUD components**. This keeps simulation logic fast, testable in Node SSR without a DOM, and safe for incremental feature work.

---

## 1. Layered Module Boundaries

| Layer | Path | Responsibility | May Import |
| --- | --- | --- | --- |
| **Shared Types** | `src/types/game.ts` | Contracts, enums, snapshots, `GameCommandAPI`, HUD state | None (pure types) |
| **Data Configs** | `src/config/*` (12 files) | Stats, biomes, units, buildings, fortifications, outposts, campaign, tech, underground | `src/types/` |
| **Entities** | `src/game/entities/*` (9 classes) | Stateful models (`Unit`, `Building`, `ResourceNode`, `TerritoryFlag`, `Trap`, `WebTrap`, `AcidPuddle`, `Projectile`, `WorldBoss`) | `src/config/`, `src/types/`, `src/game/utils/noise.ts` |
| **Simulation Systems** | `src/game/systems/*` (35 files) | Domain managers orchestrated by `GameEngine` | `src/config/`, `src/game/entities/`, sibling systems |
| **Engine Core** | `src/game/GameEngine.ts` | Fixed-step simulation loop (`dt <= 0.05s`), commands, victory rules, serialization, throttled HUD snapshot builder | Systems, entities, configs |
| **Rendering & Input** | `src/game/scenes/MainScene.ts`, `src/game/createPhaserGame.ts`, `src/game/utils/*` | Phaser 4 WebGL/Canvas scene, chunk texture sync, culling, procedural textures, audio, camera, input bindings | `GameEngine`, `useGameStore`, `soundManager` |
| **State Bridge** | `src/store/gameStore.ts` | Zustand store receiving ~10 Hz throttled `GameHUDState` snapshots + holding `GameCommandAPI` handle | `src/types/` |
| **React HUD** | `src/components/hud/*` (20 components) | Menus, bars, modals, radar, tactical map, cross-section Underground SVG | `useGameStore`, `src/config/` (read-only metadata) |

---

## 2. Application Entry Points

1. [`index.html`](../index.html) → mounts `<div id="root">` and loads [`src/main.tsx`](../src/main.tsx).
2. [`src/App.tsx`](../src/App.tsx) → renders the Phaser mount container, an instant loading spinner until `useGameStore((s) => s.ready)` is `true`, and [`GameHUD`](../src/components/hud/GameHUD.tsx).
3. [`src/game/createPhaserGame.ts`](../src/game/createPhaserGame.ts) → creates the `Phaser.Game` (`Phaser.AUTO`, `RESIZE`) running `MainScene`.
4. [`MainScene`](../src/game/scenes/MainScene.ts) → builds procedural textures, instantiates `GameEngine`, listens to `GameEventBus`, handles keyboard/pointer input, renders culled sprites/overlays/weather, and pushes throttled HUD snapshots to Zustand every `100ms` (`HUD_SYNC_INTERVAL_MS`).

---

## 3. Core Architectural Principles

- **Zero 60 FPS React Re-renders:** Phaser runs the frame loop; React updates only when `MainScene` syncs a snapshot (~10 Hz) or the user toggles a modal.
- **DOM-Free Simulation Testing:** `GameEngine` and `src/game/systems/*` avoid React and direct DOM manipulation (only `SaveLoadSystem` checks `typeof indexedDB` / `typeof localStorage` with safe fallback), enabling headless Node tests via Vite SSR.
- **Unified Player & AI Rules:** `StrategicAIController` constructs outposts, checks resources, and triggers logistics using the exact same `OUTPOST_CATALOG` and systems as the player.
- **Real Inventory Conservation:** Resources moved by `ConvoySystem` are withdrawn from source `TerritoryFlag.localStock`, carried on physical entities, guarded by a `settled` flag, and converted to `BattlefieldRemainsSystem` biomass if intercepted.
- **Modal Hotkey Locking:** `MainScene` locks gameplay hotkeys while `MainMenu`, `TacticalMapModal`, `TechPanel`, `UndergroundModal`, `QueenEvolutionModal`, `SaveLoadModal`, `SettingsModal`, `LoreArchiveModal`, `StrategicChoiceModal`, `HelpModal`, or `VictoryModal` are open.

---

## 4. Safe Extension Points

- **New Unit / Building / Wall / Outpost / Tech / Relic:** Add typed entry in `src/config/*` + `src/types/game.ts`; wire procedural texture key in `src/game/utils/*` + `public/asset-manifest.json`.
- **New Simulation System:** Create `src/game/systems/<Name>System.ts`, register it in `GameEngine`, wire `serialize()`/`deserialize()` into `SaveLoadSystem` if persistent, and add Node unit tests in `tests/`.
- **New HUD Modal / Panel:** Add under `src/components/hud/`, expose toggle flag in `gameStore.ts`, wire modal hotkey guard in `MainScene.ts`, and honor `settings.reducedMotion`.

See [SYSTEM_OVERVIEW.md](SYSTEM_OVERVIEW.md), [SYSTEM_DIAGRAMS.md](architecture/SYSTEM_DIAGRAMS.md), and [DATA_FLOW.md](architecture/DATA_FLOW.md) for details.
