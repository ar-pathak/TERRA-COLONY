# Save & Persistence Architecture (Schema v6)

- **Main Files:** `src/game/systems/SaveLoadSystem.ts`, `src/components/hud/SaveLoadModal.tsx`, `src/game/GameEngine.ts` (serialization hooks)
- **See also:** [STORAGE_AND_PERSISTENCE.md](../STORAGE_AND_PERSISTENCE.md) (root original) · [MIGRATION_GUIDE.md](MIGRATION_GUIDE.md)

## Storage Backends & Keys

| Backend | Identifier | Role |
| --- | --- | --- |
| **IndexedDB (primary)** | DB `terra_colony_db`, store `saves` | Browser persistent multi-slot saves |
| **localStorage (fallback)** | `terra_colony_save_v6` *(legacy read: `terra_colony_save_v5`)* | Used when IndexedDB is unavailable (restricted browsers / Node tests) |
| **User Settings** | `terra_colony_settings_v1` | Persists volume sliders, mute, and `reducedMotion` independently |

## Slots & Autosave

- **4 Slots:** `autosave` (triggers every `120s` during play), `slot_1`, `slot_2`, `slot_3`.
- **Main Menu `Continue`:** Selects the slot with the **newest `savedAt` ISO timestamp** across all populated slots.
- **JSON Export / Import:** Supported via `SaveLoadModal` for manual backups.

## What Is Persisted (`SAVE_SCHEMA_VERSION = 6`)

- Match metadata (seed, elapsed time, gameMode, difficulty, worker priorities, active formation)
- Global stockpiles, caps, Energy/Protein nutrition
- Queen state (`level`, `eggs`, `hunger`, `evolutionPath`) via `QueenSystem.serialize()`
- Researched techs via `TechSystem.serialize()`
- Underground chambers, moisture, flooding via `UndergroundSystem.serialize()`
- Weather state & remaining timer via `WeatherSystem.setWeather()`
- Units, Buildings (incl. rotation & wall equipment), Outposts (subtype ledger, roles, states), ResourceNode 4-state regen pools
- Active Convoys, Formations, Sieges, Diplomacy, Remains
- Campaign state (chapter, discovered relics, choices, ending)

**Not saved (derived/transient):** Terrain chunk canvases, fog canvas textures, Phaser sprites, particle buffers.

## Migration & Integrity

- Automatic upgrade pipeline `v4 → v5 → v6` runs through `validateSaveIntegrity()` (checks finite numbers, removes duplicate IDs, clears orphaned unit/outpost/convoy links).
- Save compatibility policy: bumping `SAVE_SCHEMA_VERSION` requires updating `migrateSaveData()` and adding a regression test in `tests/v5-systems.test.ts`.
