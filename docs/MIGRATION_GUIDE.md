# Migration Guide

## Save Schema Migrations (`SaveLoadSystem.ts`)

| From → To | Automatic? | Changes & Behavior |
| --- | --- | --- |
| `v4` → `v5` → `v6` | **Yes** (`migrateSaveData()`) | Upgrades legacy single-slot saves (`terra_colony_save_v5`), populates default empty maps for Queen/Tech/Underground/Weather/ResourceNodes/Campaign added in `v6`, and runs `validateSaveIntegrity()` to sanitize non-finite coordinates, duplicate IDs, and orphaned worker/outpost/convoy references. |

### Developer Rules When Changing `SAVE_SCHEMA_VERSION`

1. Keep existing fixture migration tests passing in `tests/v5-systems.test.ts`.
2. Add a new branch in `migrateSaveData()` converting `oldVersion → newVersion`.
3. Never delete fields silently without safe defaults for older saves.
4. Keep derived/transient objects (chunks, fog canvas, sprites, particles) excluded from serialized JSON.

## Historical World-Scale Milestones (Reference Only)

| Internal Milestone | World Size | Notes |
| --- | --- | --- |
| Phase 1–3 (`adfc918`–`b4a433e`) | `3200×3200` | `100×100` tiles, 2–4 corner biomes |
| v2.0 Upgrade 2 (`4d21175`) | `6400×6400` | 4-quadrant terrain chunks, fixed Territory Outposts |
| v3.0 (`18e62f2`) | `8192×8192` | 5 biomes, 6 food subtypes, dead-zone camera |
| v4.0 (`c2dca7a`) → Current (`2b61714`) | `16384×16384` | `8×8 = 64` lazy chunks (LRU `24`), 8 biomes, dynamic outposts |
