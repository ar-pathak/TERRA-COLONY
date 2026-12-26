# Data Flow

How state moves safely through **TERRA COLONY** without triggering 60 FPS React renders or resource duplication.

## 1. Command Flow (React HUD → Engine)

1. User clicks a HUD button (e.g., **Save**, **Build Wall**, **Hatch Soldier**, **War Cry**, **Switch Nest**).
2. React calls a method on `useGameStore.getState().commands` (`GameCommandAPI`, registered by `MainScene`).
3. `MainScene` forwards the action to `GameEngine` (and triggers `soundManager.play(...)` when applicable).
4. `GameEngine` mutates authoritative simulation state inside `units`, `buildings`, `resourceSystem`, `territorySystem`, `queenSystem`, etc.
5. On the next `100ms` sync tick (`HUD_SYNC_INTERVAL_MS`), `MainScene` pulls `engine.getHUDState()` and updates `useGameStore`.

## 2. Rendering Flow (Engine → Phaser Canvas)

1. `MainScene.update()` calls `engine.step(dt)` (paused automatically when `paused`, `onTitleScreen`, or pending modal lock applies).
2. `MainScene.syncTerrainChunks()` lazily renders visible `2048×2048` chunks into `MapManager`'s LRU cache (max `24` resident chunks).
3. `MainScene` updates/culls sprites (`Unit`, `Building`, `ResourceNode`, `TerritoryFlag`, `RaiderSquad`, `LoreRelic`, `WorldBoss`), draws batched 2-pass Rainstorm/weather overlays (respecting `reducedMotion`), and applies Fog of War mask.

## 3. Resource & Convoy Accounting Domains

Six isolated accounting domains prevent duplication:
1. **Global Stockpile** (`ResourceSystem.stockpiles` + internal `energy`/`protein` tracker)
2. **Outpost Ledger** (`TerritoryFlag.localStock`, per-food-subtype ledger, `reservedStock`, `incomingStock`, `outgoingStock`)
3. **Convoy Manifest** (`ConvoySystem.convoys[].manifest`, guarded by `settled` boolean)
4. **Unit Carried Load** (`Unit.carryingType` / `carryingAmount`)
5. **World Resource Nodes** (`ResourceSystem.nodes`, 4-state regenerating pools)
6. **Battlefield Remains** (`BattlefieldRemainsSystem.remains`, finite decaying biomass)

## 4. Persistence Flow (Engine ↔ IndexedDB)

- `SaveLoadSystem.serializeGame()` extracts pure JSON (`schemaVersion: 6`) from live engine/system `.serialize()` methods.
- Derived/transient objects (chunk canvases, fog textures, Phaser sprites, particle buffers) are **never** serialized and rebuild cleanly on load.
- `validateSaveIntegrity()` checks finite coordinates, removes duplicate IDs, and clears orphaned unit/outpost/convoy links during load and `v4/v5 → v6` migration.
