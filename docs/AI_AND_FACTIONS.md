# AI, Factions, Diplomacy & Raiders

- **Main Files:** `src/config/factions.ts`, `src/game/systems/ColonyAI.ts`, `src/game/systems/StrategicAIController.ts`, `src/game/systems/FactionDiplomacySystem.ts`, `src/game/systems/ScoutIntelSystem.ts`, `src/game/systems/RaiderSystem.ts`

## Four Factions

| Faction | ID | Corner / Home Biome | Personality & Signature |
| --- | --- | --- | --- |
| **Black Ants (Player)** | `black_ants` | SW — Green Meadows | Balanced colony led by playable Commander |
| **Termites** | `termites` | NE — Rotten Forest | Fortress siege: heavy mud walls, Spitter Mounds, armored late waves |
| **Red Fire Ants** | `red_fire_ants` | NW — Drylands | Relentless aggressor: early raids, burn DoT, surges in Heatwave |
| **Shadow Spiders** | `spiders` | SE — Dark Hollows | Small elite ambush packs, hunts workers/aphids, deploys Web Traps |

## Autonomous Strategic AI

- **`ColonyAI.ts`:** Per-faction situational controller handling economy recovery when starving, HQ defense recall under threat, opportunistic World Boss sniping, anti-wall Bomber/Spitter adaptation, late-game unit unlocks (Spitters/Guards/Medics/Bombers), and faction-appropriate Tech upgrades.
- **`StrategicAIController.ts`:** Evaluates frontier sites discovered by scouts, dynamically places outposts using the **exact same** `OUTPOST_CATALOG` cost/validation rules as the player, and manages supply-line expansion.

## Diplomacy & Intel

- **`FactionDiplomacySystem.ts`:** Pairwise relationship memory tracking `hostility`, recent attacks, territorial disputes, convoy interceptions, defensive wins, and temporary ceasefires (updated directly by combat, convoy hits, and Campaign Strategic Choices).
- **`ScoutIntelSystem.ts`:** Tracks expiring intel reports gathered by Scout units and Scout Outposts.

## Physical Raider Squads (`RaiderSystem.ts`)

Independent neutral scavenger camps now spawn **physical roaming Raider squads** visible on the Phaser map, damaging defenders via `SpatialHash`, contesting vulnerable outposts/nodes, and dropping finite biomass into `BattlefieldRemainsSystem` when defeated.

## Extension Points & Known Limitations

- Tune difficulty scaling in `GameEngine` / `ColonyAI`, faction rosters in `src/config/factions.ts`, and raider behavior in `RaiderSystem.ts`.
- **Limitation:** Full formal alliances/trade treaties between factions are not yet implemented (pairwise hostility/ceasefire memory exists today).
