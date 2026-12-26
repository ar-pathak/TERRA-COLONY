# Outposts, Autonomy & Physical Logistics

- **Main Files:** `src/config/outposts.ts`, `src/game/entities/TerritoryFlag.ts`, `src/game/systems/TerritorySystem.ts`, `src/game/systems/OutpostAutonomySystem.ts`, `src/game/systems/LogisticsSystem.ts`, `src/game/systems/ConvoySystem.ts`

## Dynamic Outpost Types (`OUTPOST_CATALOG` — 7 Types)

Used identically by both player and AI colonies (free placement, no hardcoded fixed capture slots):

- `forward_nest` (*Forward Command Nest*) — secondary hub, supply relay, rally point
- `resource_outpost` (*Resource Collection Outpost*) — food/organic drop-off & Honeydew trickle
- `military_outpost` (*Military Outpost*) — `+3 ARM` garrison staging camp
- `scout_outpost` (*Scout Outpost*) — long-range vision (`640px`) lookout & intel generator
- Plus specialized logistics/storage/expansion outpost types defined in `src/config/outposts.ts`

## `TerritoryFlag` Inventory Ledger & Autonomy

Each `TerritoryFlag` maintains:
- `localStock` (`food`, `material`, `water`) + per-food-subtype ledger (`seeds`, `nectar`, `honeydew`, `insect`, `fruit`, `fungi`)
- `reservedStock`, `incomingStock`, and `outgoingStock` accounting maps
- Worker role rosters allocated dynamically by `OutpostAutonomySystem` (`gatherer`, `carrier`, `builder`, `defender`, `scout`, `repair`) — automatically shifting workers to defense when under threat
- Operational states (`establishing`, `operational`, `understaffed`, `low_supplies`, `under_threat`, `under_siege`, `isolated`, `abandoned`, `destroyed`)

## Physical Supply Convoys (`ConvoySystem.ts` + `LogisticsSystem.ts`)

1. `LogisticsSystem` computes BFS supply connectivity (`safe`, `risky`, `cut` links via `SpatialHash` threat checks).
2. Deficits trigger convoy dispatch requests.
3. `ConvoySystem` **withdraws real cargo** from the source flag (`reservedStock` / `localStock`) into `convoy.manifest`.
4. Physical carrier + escort units traverse the map; **enemies and Raiders can intercept them**.
5. A `settled` guard guarantees zero duplication: arriving deposits **once** at the destination, while carrier death drops real biomass into `BattlefieldRemainsSystem`.
