# Resource Ecosystem, Weather & World Events

- **Main Files:** `src/config/foodEcosystem.ts`, `src/config/constants.ts`, `src/config/underground.ts`, `src/game/entities/ResourceNode.ts`, `src/game/systems/ResourceSystem.ts`, `src/game/systems/QueenSystem.ts`, `src/game/systems/UndergroundSystem.ts`, `src/game/systems/WeatherSystem.ts`, `src/game/systems/EcosystemSystem.ts`, `src/game/systems/WorldEventSystem.ts`

## Resources & Six Food Subtypes

- **Global Resources:** `Food`, `Material` (mud/wood/stone), and `Water` (dew).
- **6 Food Subtypes:** `seeds`, `nectar`, `honeydew` (Aphid farms), `insect` (wildlife prey/kills), `fruit`, and `fungi` (Underground Fungus Gardens).
- **4-State Regeneration (`ResourceNode`):** `available → depleting → depleted → regenerating → available`.
  Formula: `R(t) = min(R_max, R_0 + r × Δt)`.
  **Rainstorm** boosts Water/Food regen (`+40%`); **Heatwave** pauses Water regen.

## Internal Energy vs. Protein Balance

- **Energy Sources:** Seeds, Nectar, Honeydew/Aphids, Dropped Feast.
- **Protein Sources:** Combat kills, World Boss carcasses, dead insect biomass (**overflow swap** converts Energy→Protein even at max Food cap so fighting always pays).
- **Penalty:** Below `20%` Protein, Queen egg laying slows by `-35%`.

## Dynamic Weather (`WeatherSystem.ts`, 75–95s cycles + 10s forecast)

- **Clear / Mild:** Baseline stats.
- **Rainstorm:** Buffs Black Ants & Termites; weakens Red Fire Ants; raises Underground Moisture; boosts Fungus growth.
- **Heatwave:** Buffs Red Fire Ants; weakens Termites/Spiders; slows unshielded Fungus Gardens; triggers **Magnifying Sunbeam** hazards.
- **Dusk / Nightfall:** `-20%` vision for non-Scouts; empowers Spiders; spawns **Praying Mantis** boss.

## Ecosystem & World Events

- **Aphid Colonies:** Passive Honeydew trickle when held; raided by Spiders.
- **World Bosses (`WorldBoss.ts`):** **Giant Stag Beetle** (roams center; killing blow drops `500+` Food carcass + permanent Commander `+4 ARM, +15% Max HP` trophy) and **Praying Mantis** (Nightfall predator, lureable toward rivals). Targetable by armies, Spitters, Royal Guards, turrets, and AI.
- **World Events (`WorldEventSystem.ts`):** *Dropped Feast* (Ice Cream / Biscuit jackpot), *Garden Hose Flood* (flowing lane pushing units & altering pathing), and *Magnifying Sunbeam* (moving burn circles during Heatwave; Red Fire Ants immune).
