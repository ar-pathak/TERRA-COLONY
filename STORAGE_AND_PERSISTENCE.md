# TERRA COLONY — Storage & Persistence Architecture

## 1. Inventory & Resource Accounting Domains

1. **Global Colony Stockpile** (`ResourceSystem.stockpiles`): `food` (with internal `energy`/`protein` tracker), `material`, `water`, bounded by `caps`.
2. **Local Outpost Storage** (`TerritoryFlag.localStock`): `food`, `material`, `water`, per-food-subtype ledger (`seeds`, `nectar`, `honeydew`, `insect`, `fruit`, `fungi`), plus `reservedStock`, `incomingStock`, `outgoingStock`.
3. **Convoy Cargo** (`ConvoySystem.convoys[].manifest`): Withdrawn at dispatch, deposited once upon arrival or converted to `BattlefieldRemainsSystem` carcasses on carrier death, protected by `settled` guard.
4. **Unit Carried Load** (`Unit.carryingType` / `carryingAmount`).
5. **World Resource Nodes** (`ResourceSystem.nodes`): 4-state regenerating pools.
6. **Battlefield Remains** (`BattlefieldRemainsSystem.remains`): Finite decaying/scavengable biomass.

## 2. Persistence Inventory (Save Schema v6)

| State Group | Classification | Saved in v6? | Notes |
| --- | --- | --- | --- |
| World seed, elapsed time, gameMode, difficulty, priorities, active formation | Persistent | Yes | Deterministic terrain regen |
| Global stockpiles, caps, Energy/Protein nutrition | Persistent | Yes | Exact balance restored |
| Queen levels, eggs, hunger, evolution path | Persistent | Yes | Added in v6 |
| Researched Techs | Persistent | Yes | Added in v6 |
| Underground chambers, moisture, sealed/blocked state | Persistent | Yes | Added in v6 |
| Weather state & remaining timer | Persistent | Yes | Added in v6 |
| Units (pos, HP, morale, roles, cargo, orders, IDs) | Persistent | Yes | Duplicate-ID sanitized |
| Buildings (pos, HP, level, construction, wall equip) | Persistent | Yes | Wall masks recomputed on load |
| Outposts (subtype stock, roles, stability, supply state) | Persistent | Yes | Orphaned worker IDs pruned |
| Resource Node depletion / regen states | Persistent | Yes | Added in v6 |
| Active Convoys, Formations, Sieges, Diplomacy, Remains | Persistent | Yes | Integrity validated |
| Campaign chapter, lore relics found, choices, ending | Persistent | Yes | Added in v6 |
| User Settings (volumes, mute, reducedMotion) | Persistent | Yes | Stored in dedicated `terra_colony_settings_v1` key |
| Chunk canvases, fog texture, sprites, sparks, ripples | Derived / Transient | No | Rebuilt cleanly from simulation |

## 3. Local Persistence Backend (`IndexedDB` + `localStorage` fallback)

- Primary store: **IndexedDB** database `terra_colony_db` (object store `saves`), supporting **3 manual save slots** (`slot_1`, `slot_2`, `slot_3`) + **`autosave`** (every 120s).
- Synchronous fallback: `localStorage` key `terra_colony_save_v6` (and legacy read compatibility for `terra_colony_save_v5`) when IndexedDB is unavailable (e.g., restricted environments or headless unit tests).
- Schema migration: `v4 → v5 → v6` automatic upgrade pipeline piped through `validateSaveIntegrity()` (duplicate removal, finite coordinate checks, orphan link clearing).
- Export / Import: Players can download/upload JSON save backups cleanly with error feedback.

## 4. Cloud Persistence Evaluation

- **Status**: Intentionally **local-first (no cloud backend required)**.
- **Rationale**: TERRA COLONY is a client-side single-player browser RTS. Adding cloud auth/Supabase/Firebase purely for appearance would introduce external failure points, API keys, and hosting costs without gameplay necessity. A future opt-in cloud adapter can implement the same `SaveSlotStorage` interface using Supabase Auth + Postgres JSONB (`<= 2 MB` validated snapshots per row).
