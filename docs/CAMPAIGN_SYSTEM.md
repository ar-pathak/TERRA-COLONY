# Campaign System (*The Myrmid Chronicle*)

- **Main Files:** `src/config/storyData.ts`, `src/game/systems/CampaignSystem.ts`, `src/components/hud/CampaignPanels.tsx`

## Modes

- **Campaign Mode (default on Main Menu):** Tracks Prologue + Chapters I–V using **real gameplay metrics** (`buildingsBuilt`, `playerOutposts`, `discoveredRelicIds` / `queenLevel`, `enemiesDefeated`, `undergroundUpgrades`, `victoryAchieved`).
- **Sandbox Mode:** Free play with custom difficulty and world seed; Lore Relics remain discoverable without mandatory chapter prompts.

## Chapters (`CAMPAIGN_CHAPTERS`)

| Chapter | Title | Objective | Choice Triggered |
| --- | --- | --- | --- |
| Prologue | The First Nest | Construct `1` building | — |
| Ch. I | The Expanding Ground | Establish `1` dynamic Outpost | `drying_meadow` |
| Ch. II | The Living Frontier | Discover `1` Lore Relic (or Queen Lv.2) | — |
| Ch. III | The Broken Balance | Defeat `6` enemy insects | `first_brood_cache` |
| Ch. IV | The Deep Network | Upgrade `2` Underground Chambers | `basin_charter` |
| Ch. V | The Colony's Legacy | Achieve Victory (Military / Territorial / Economic) | Ending resolved |

## Lore Relics & Strategic Choices

- **6 Physical Lore Relics (`LORE_RELICS`):** Placed across real world coordinates (`Green Meadows`, `Ancient Roots`, `Drylands`, `Rotten Forest`, and remaining biomes). Moving any player unit within `220px` discovers the relic, emits a discovery toast + sound + minimap ping, and unlocks it inside `LoreArchiveModal`.
- **3 Strategic Choices:** Apply real resource/diplomacy effects via `CampaignSystem.applyChoice()` (e.g., `conserve_dew` grants Water and lowers Termite/Spider hostility) and record alignment (`ecological`, `imperial`, or `deep`) to determine the ending in `resolveEnding()`.

## Known Limitations

- Full 6-chapter end-to-end manual playthrough balance testing is listed as planned work in [ROADMAP.md](../ROADMAP.md). Unit tests in `tests/v5-systems.test.ts` cover chapter advancement, relic discovery, choice application, and ending resolution.
