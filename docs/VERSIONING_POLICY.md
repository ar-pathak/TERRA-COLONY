# Versioning Policy

## Semantic Versioning (`MAJOR.MINOR.PATCH`)

Once the first public release tag is published, **TERRA COLONY** will follow [Semantic Versioning 2.0.0](https://semver.org/):

- **MAJOR (`X.0.0`):** Breaking changes to save formats without migration, major architectural/gameplay resets, or incompatible config schemas.
- **MINOR (`0.X.0` / `1.X.0`):** Backward-compatible new gameplay features (new factions, campaign chapters, biomes, units, UI features, migrations).
- **PATCH (`1.0.X`):** Backward-compatible bug fixes, balance tweaks, performance improvements, and documentation updates.

## Internal Milestones vs. Published Releases

- `package.json` is currently **`0.0.0`** (`"private": true`), and **`git tag -l` is empty**.
- Labels in commit history (`Phase 1–3`, `v2.0`, `v3.0`, `v4.0`, `v5.0`, and `2b61714` *final product transformation*) are **internal development milestones**, **not** published SemVer GitHub Releases.
- Do **not** retroactively invent release tags or pretend internal milestones were published releases.

## Save Schema Version (`SAVE_SCHEMA_VERSION`)

`SAVE_SCHEMA_VERSION` (currently **`6`** in `src/game/systems/SaveLoadSystem.ts`) versions serialized save snapshots **independently** of the npm/GitHub release version. Increment `SAVE_SCHEMA_VERSION` whenever serialized fields change incompatibly and provide a migration step inside `migrateSaveData()`.
