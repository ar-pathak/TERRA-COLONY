# System APIs Reference

Summary of key public entry points verified directly in `src/`. Refer to [`src/types/game.ts`](../../src/types/game.ts) for full TypeScript interfaces.

## `GameEngine` (`src/game/GameEngine.ts`)

Authoritative simulation coordinator instantiated by `MainScene`:
- `step(dt: number)` — Advances fixed-step simulation (weather, spatial hash, economy, autonomy, convoys, AI, combat, fog, campaign, victory checks).
- `startNewMatch(mode, difficulty, seed)` / `returnToMainMenu()` — Starts fresh Campaign/Sandbox match or returns cleanly to Title Screen.
- `serializeGame()` / `saveGame(slotId)` / `loadGame(raw, slotId)` / `deleteSaveSlot(slotId)` — Schema v6 save management.
- `makeCampaignChoice(choiceId, optionId)` — Applies `CampaignSystem` strategic choices with real resource/diplomacy effects.
- `updateSettings(next: UserSettings)` — Updates audio mixer & `reducedMotion` preferences and persists to `terra_colony_settings_v1`.
- `runStressTestSpawn(count: number)` — Sets **total** active units across factions (`100`, `250`, `500`) for profiling.
- `evaluateVictoryConditions(dt)` → `finalizeMatch(status, path, winnerId)` — Evaluates 3 Victory paths and resolves Campaign ending on victory.

## `CampaignSystem` (`src/game/systems/CampaignSystem.ts`)

- `reset(mode: GameMode)`
- `update(dt, playerFactionId, units, metrics)` — Discovers physical Lore Relics (`220px`) & evaluates active chapter objective.
- `applyChoice(choiceId, optionId, playerFactionId, resourceSystem, diplomacy, hqX, hqY, simTime): boolean`
- `resolveEnding(): CampaignEndingId`
- `serialize()` / `deserialize(data)`

## `SaveLoadSystem` (`src/game/systems/SaveLoadSystem.ts`)

- Constants: `SAVE_SCHEMA_VERSION = 6`, `SAVE_STORAGE_KEY = 'terra_colony_save_v6'`, `LEGACY_SAVE_KEY_V5 = 'terra_colony_save_v5'`, `SETTINGS_STORAGE_KEY = 'terra_colony_settings_v1'`, `SAVE_SLOTS = ['autosave', 'slot_1', 'slot_2', 'slot_3']`.
- IndexedDB (`terra_colony_db`, store `saves`) with `localStorage` fallback.
- `listSaveSlots()`, `deleteSaveFromStorage(slotId)`, `loadUserSettings()`, `saveUserSettings(settings)`, `migrateSaveData()`, `validateSaveIntegrity()`.

## `RaiderSystem` (`src/game/systems/RaiderSystem.ts`)

- `update(dt, spatialHash)` — Steps independent camps and physical roaming `RoamerRaider` squads, dealing defender damage and dropping remains on defeat.
- `getSquadSnapshots(): RoamerRaiderSnapshot[]`

## Serializable Colony Subsystems

- `QueenSystem.serialize()` / `deserialize()`
- `TechSystem.serialize()` / `deserialize()`
- `UndergroundSystem.serialize()` / `deserialize()` + `getTotalUpgradesCount()`
- `WeatherSystem.setWeather(weather, remainingSeconds?)`

## `soundManager` (`src/game/utils/audio.ts`)

- `unlock()`, `applySettings(settings: UserSettings)`, `setWeather(weather: WeatherId)`, `toggleMute()`, `isMuted()`, `play(soundId: GameSoundId)`

## `GameCommandAPI` (`src/types/game.ts`, implemented by `MainScene`)

Bridge exposed on `useGameStore.getState().commands` connecting React HUD buttons to `MainScene`/`GameEngine` (build/train/command/map/nest/tech/campaign/save/settings/stress-test actions).
