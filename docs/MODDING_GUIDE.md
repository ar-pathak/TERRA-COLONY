# Modding & Customization Guide

> **Important Distinction:** TERRA COLONY does **not** currently ship a runtime third-party plugin API or dynamic script loader. All customization documented below works **today** via typed data configs (`src/config/*`) and `public/asset-manifest.json` by rebuilding the project locally.

---

## Currently Customizable (Supported Today)

| Area | File(s) | What You Can Customize |
| --- | --- | --- |
| World & Camera Constants | `src/config/constants.ts` | Chunk sizes, camera zoom/dead-zone, Queen level table, Starvation, Commander stats, Territory & Weather timers |
| Biomes & Turf Buffs | `src/config/biomes.ts` | Palettes, minimap colors, home faction buffs, enemy debuffs |
| Factions & Units | `src/config/factions.ts` | Costs, HP, armor, damage, speed, upkeep, hotkeys, descriptions |
| Buildings | `src/config/buildings.ts` | 26+ building costs, footprints, build times, production queues |
| Walls, Gates & Modules | `src/config/fortifications.ts` | Wall visual styles, equipment range/damage/cooldown/costs |
| Outposts | `src/config/outposts.ts` | Outpost radii, storage caps, passive trickles, armor bonus |
| Food Ecosystem | `src/config/foodEcosystem.ts` | 6 food subtype amounts, regen rates, biome weights |
| Tech Tree & Evolutions | `src/config/techTree.ts`, `src/config/queenEvolution.ts` | Costs, tiers, buff multipliers |
| Underground Chambers | `src/config/underground.ts` | Costs, growth multipliers, max levels, SVG cross-section coordinates |
| Campaign & Lore | `src/config/storyData.ts` | Chapter titles/objectives, 6 Lore Relic texts/positions, Strategic Choices, Endings |
| Assets | `public/asset-manifest.json` | Optional external texture override metadata with procedural fallback |

## Future Planned Modding Capabilities (Not Implemented Yet)

- External JSON mod packs loaded at runtime without rebuilding.
- Sandboxed workshop / mod manager UI.
- Custom map file import/export beyond deterministic integer seeds.

## Tips for Modders

- Keep IDs stable if sharing saves, or test on a fresh slot (`slot_1`–`slot_3`) so `validateSaveIntegrity()` does not prune unknown entity types.
- Run `npm run lint && npm run build` and the unit suite after config edits to verify type safety and invariants.
