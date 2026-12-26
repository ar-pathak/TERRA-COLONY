# World Generation & Spatial Systems

- **Main Files:** `src/config/constants.ts`, `src/config/biomes.ts`, `src/game/systems/MapManager.ts`, `src/game/systems/BiomeSystem.ts`, `src/game/systems/FogOfWarSystem.ts`, `src/game/systems/PathfindingSystem.ts`, `src/game/utils/noise.ts`

## Dimensions & Chunk Streaming

- **World Size:** `16384×16384` world pixels (`512×512` tiles at `TILE_SIZE = 32px`).
- **Chunk Grid:** `8×8 = 64` chunks (`WORLD_CHUNK_SIZE = 2048px`), each rasterized lazily onto a `512×512` offscreen canvas (`WORLD_CHUNK_PX = 512`).
- **LRU Memory Cap:** `WORLD_MAX_CACHED_CHUNKS = 24` resident chunk textures in `MapManager`; off-screen chunks are evicted cleanly so WebGL texture limits are respected.
- **Deterministic Seed:** Driven by the match seed chosen on the Main Menu (`MainMenu.tsx` default `4207` or randomized) via seeded PRNG/noise helpers in `noise.ts`.

## Eight Biomes & Spawn Corners

| Biome ID | Name | Corner / Role | Faction Buff / Notes |
| --- | --- | --- | --- |
| `garden_soil` | Green Meadows | SW (`1640, 14744`) — Black Ants | `+20% SPD, +1.8 HP/s` home regen |
| `rotting_wood` | Rotten Forest | NE (`14744, 1640`) — Termites | `+30%` damage reduction |
| `dry_sand` | Drylands | NW (`1640, 1640`) — Red Fire Ants | `+25% ATK SPD, +20% DMG` |
| `dark_hollows` | Dark Hollows | SE (`14744, 14744`) — Spiders | Shadow ambush & web advantage |
| `rocky_highlands` | Rocky Highlands | Neutral high-stone ridges | Rich materials, scarce food |
| `wetlands` | Wetlands | River/pond margins | Moisture, reeds, organic food |
| `ancient_roots` | Ancient Roots | Rooted corridors | Choke points & Lore Relic site |
| `open_wilderness` | Open Wilderness | Neutral frontier | Contested expansion zones |

Enemies entering another faction's home biome suffer `-10% SPD (Enemy Turf)`.

## Fog of War & Pathfinding

- **Fog of War (`FogOfWarSystem.ts`):** `256×256` visibility grid (`unexplored` / `explored` / `visible`) refreshed at `5 Hz` (`FOG_UPDATE_INTERVAL = 0.2s`) with dirty-checking so unchanged frames skip canvas uploads. Scout Ants, Scout Outposts, and `Keen Antennae` tech extend vision; Nightfall reduces non-Scout vision.
- **Pathfinding (`PathfindingSystem.ts`):** Pooled typed-array tile-grid A* updated lazily when buildings/walls change (`pathGridDirty`). Gates allow friendly pass-through while blocking hostile units.

## Extension Points & Known Limitations

- Add a biome in `src/config/biomes.ts`, update biome weighting/palette blend in `MapManager.ts`, and assign resource weights in `foodEcosystem.ts`.
- **Limitation:** Full chunk textures regenerate from seed on load rather than storing painted pixel diffs (derived state is intentionally excluded from saves).
