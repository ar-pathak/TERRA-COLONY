# Gameplay Guide

A practical manual for commanding your colony in **TERRA COLONY: The Myrmid Chronicle**.

---

## 1. Camera & Selection Controls

| Action | Control |
| --- | --- |
| Move Commander directly | `W` `A` `S` `D` |
| Pan RTS camera freely | Arrow keys or Middle-Mouse Drag |
| Zoom camera (`0.35×`–`1.8×`) | Mouse Wheel |
| Toggle Commander Follow Cam | `C` |
| Focus Queen's Chamber / Jump to Alert | `Space` |
| Select / Multi-select | Left-Click / Drag-Box (smart-prioritizes combat units over workers) |
| Select same visible unit type | Double-Click a player unit |
| Cycle Idle Workers | `Tab` |
| Select All Combat Units | `F` |
| Control Groups | `Ctrl + 1..4` assign · `1..4` recall |
| Context Action (Move / Gather / Attack / Repair) | Right-Click |
| Attack-Move | `K` + Left-Click |

## 2. Commander Abilities & Squad Orders

- **`Q` — Heavy Mandible Strike:** Global hero ability (6s cooldown). Cone burst (`2×` damage + knockback), effective against swarms and World Bosses.
- **`E` — War Cry:** Global hero ability (14s cooldown). Golden rally aura (`260px`, 6s): `+25%` Attack Speed & `+15%` Move Speed.
- **`G` / `H` / `J`:** Squad **Follow**, **Hold Position**, and **Charge**.
- **Commander Respawn:** If defeated, the Commander respawns at the Queen's Chamber in `30s` (game does not end; allies suffer `-10%` attack speed morale penalty while dead).

## 3. Queen, Eggs, Nutrition & Evolution

- **Eggs:** The Queen continuously lays eggs up to her level cap (`Lv.1`: 6 → `Lv.5`: 24). Every hatched unit consumes **1 Egg + resource cost**.
- **Upgrade Queen (`L`):** Levels `Lv.1 → Lv.5` using Food + Water, unlocking **Acid Spitter**, **Honeypot Medic**, **Exploding Bomber Ant** (`Lv.2`), and **Royal Guard** (`Lv.3`).
- **Evolution Choice (at `Lv.2`):** Choose 1 permanent path: *Military (Warlord)*, *Economic (Harvester)*, *Defensive (Fortress)*, or *Biological (Ecosystem)*.
- **Energy vs. Protein:** Plants/nectar/honeydew/feasts provide **Energy**; hunting/killing enemy insects and bosses provides **Protein** (even at full Food cap via overflow swap). Below `20%` Protein, egg laying slows `-35%`.
- **Hunger & Starvation:** If Food stays `0`, Hunger drains; below `25%` egg laying halts, at `0%` eggs decay, and starving units suffer gather/damage penalties and slow HP drain.

## 4. Base Building, Walls, Traps & Underground

- **Build Menu (`B`):** Toggle 7 categories (*Economy, Military, Research, Defence, Walls/Traps, Infra, Outposts*). Press `R` to rotate rotatable structures; hold `Shift` while placing walls to chain-build.
- **Tech Tree (`U`):** 6 upgrades across Tier 1 (*Chitin Plating, Pheromone Trails, Fast Hatching*) and Tier 2 (*Acid Glands, Serrated Mandibles, Keen Antennae*).
- **Underground Nest (`` ` `` or `Backspace`):** Build/upgrade 6 chambers (*Royal Core, Fungus Garden, Larvae Nursery, Granary & Cistern, Tunnel Barricade, Drainage Tunnel*). Manage moisture during Rainstorms/Floods to prevent chamber flooding.

## 5. Outposts, Dual-Map & Logistics

- **Corner Radar:** Local `4200×4200` view with live Fog, units, and outposts.
- **Tactical World Map (`M`):** Full `16384×16384` view. Left-click jumps camera; **Right-click** orders selected units / Commander squad directly across the world.
- **Ops Panel:** Monitor autonomous Outpost states/stocks, active physical Convoys, Faction Diplomacy hostility, and the live FPS Profiler.

## 6. Global Controls & Modals

- **`P`:** Pause / Resume
- **`Esc`:** Cancel build/command mode or close active modal
- **Top-Right Buttons:** `Nest`, `Tech`, `Bell` (Event Log), `Save` (4-slot IndexedDB v6 + JSON Export/Import), `Settings` (4 audio sliders + Reduced Motion), `Menu`, `Pause`, `Mute`, `Help`.

## 7. Three Victory Pathways

1. **Military Domination:** Destroy all 3 enemy Queen's Chambers (Termites, Red Fire Ants, Shadow Spiders).
2. **Territorial Domination:** Hold **6+ Outposts** continuously for **90 seconds**.
3. **Economic Supremacy:** Reach **Queen Lv.5** AND hold **1500 Food, 1200 Material, and 1000 Water** continuously for **30 seconds**.

Losing your own Queen's Chamber triggers **Defeat**.
