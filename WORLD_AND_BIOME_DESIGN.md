# TERRA COLONY — World & Biome Design

## 1. World Scale & Streaming Architecture

- **World Dimensions**: `16384 × 16384` world pixels (`512 × 512` tiles at `32px/tile`).
- **Chunk Grid**: `8 × 8 = 64` chunks (`2048 × 2048` world px each), rendered lazily to `512 × 512` canvases with an LRU texture cap of `24` resident chunks.
- **Waterways & Elevation**: Deterministic seeded FBM elevation shading (`getElevationAtWorld`), one winding diagonal river cutting NW-W through the Central Borderlands to SE-E, and shallow Wetland ponds. HQ spawn plazas remain strictly dry (`620px` clearance).

## 2. The Eight Biomes

| Biome (`id`) | Region | Visual Palette | Resources & Ecosystem | Gameplay Modifiers | Strategic Role |
| --- | --- | --- | --- | --- | --- |
| **Green Meadows** (`garden_soil`) | SW | Lush sunlit olive `#4e6334` + wildflowers | Seeds, Nectar, moderate Dew | Black Ants: `+20% SPD, +1.8 HP/s` | Player home cradle |
| **Rotten Forest** (`rotting_wood`) | NE | Umber bark `#443028` + dead wood/fungi | Very high Fungi & Fruit | Termites: `+30% Armor` | Heavy organic frontier |
| **Drylands** (`dry_sand`) | NW | Cracked ochre `#8c6639` + sand ripples | Scarce Water, desert seeds | Fire Ants: `+25% ASPD, +20% DMG` | High-aggression border |
| **Rocky Highlands** (`rocky_highlands`) | N/E/W ridges | Slate stone `#5a6069` + gravel | High Material deposits | Neutral movement | Quarry & chokepoint defense |
| **Dark Hollows** (`dark_hollows`) | SE | Deep plum `#2b2434` + spore specks | Rare Fungi & Insect prey | Spiders: `+22% SPD, Shadow Stealth` | Ambush hunting zone |
| **Wetlands** (`wetlands`) | S basin / river | Teal mud `#2e4e49` + reeds/ponds | Rich Dew & Insect prey | Damp reeds bonus | Contested water lifeline |
| **Ancient Roots** (`ancient_roots`) | Center flanks | Gnarled bark `#4a3826` + roots | Fruit, Fungi, Lore Relics | Sheltered chokepoints | Natural fortification lanes |
| **Open Wilderness** (`neutral_grass`) | Center | Meadow dirt `#4f6338` | Central fruit/material/water hoards | Neutral | 4-way contested arena |

## 3. Living Ecosystem & Environmental Events

- **Dynamic Weather Cycle (75–95s each, 10s forecast)**:
  - **Clear & Mild**: Baseline stats and crisp angled shadows.
  - **Rainstorm**: Black Ants & Termites buffed; Fire Ants slowed; Water/Food regen `+40%`; underground moisture rises; rain streaks & splash ripples.
  - **Heatwave**: Fire Ants surge; Termites/Spiders slow; Water regen pauses; drifting **Magnifying Sunbeams** burn non-Fire Ants.
  - **Dusk / Nightfall**: Non-Scout vision `-20%`; Spiders ambush harder; **Praying Mantis** spawns; fireflies drift across shadows.
- **World Events**: *Dropped Feast* (Ice Cream / Biscuit jackpot), *Garden Hose Flood* (pushing water lane), *Magnifying Sunbeam* (focal burn circles).
- **World Bosses**: *Giant Stag Beetle* (roaming armored tank dropping 500+ Food & Chitin Trophy) and *Praying Mantis* (nightfall predator).
- **Persistent Battlefield Remains**: Dead units and destroyed convoys leave decomposing carcasses whose decay & contamination respond to Heat/Rain, scavenged by Raider Camps.
