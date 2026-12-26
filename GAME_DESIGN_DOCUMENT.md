# TERRA COLONY — Game Design Document

## 1. High-Concept & Identity

**TERRA COLONY** is a top-down 2.5D hybrid **Real-Time Strategy, Colony Simulation, Exploration, Ecosystem Survival, and Warfare** game built for the browser. Players lead the *Lasius Umbra* (Black Ant) civilization inside a vast `16384×16384` micro-world undergoing ecological upheaval.

## 2. Core Design Pillars

1. **Survival**: Balance Energy vs. Protein nutrition, Queen Hunger, Egg pipeline, and changing weather hazards.
2. **Growth**: Expand from a fragile burrow into an interconnected surface + underground network of specialized chambers and autonomous outposts.
3. **Discovery**: Push Scouts through Fog of War across 8 biomes to locate rich habitats, rivers, world bosses, and Ancient Colony Lore Relics.
4. **Strategy**: Weigh military conquest against diplomatic restraint, defensive fortifications, and fragile supply convoys.
5. **Conflict**: Wage coordinated battles using 7 formations, directional flanking, morale, siege warfare, and mounted wall artillery.
6. **Consequences**: Every choice alters faction hostility, ecological balance, outpost stability, and final campaign endings.
7. **Emergent Storytelling**: Independent AI factions, scavenging Raider Camps, decaying battlefield remains, and shifting weather create unscripted dramas.

## 3. Core Gameplay Loops

- **Short-term (seconds)**: Assign worker priorities, gather Food/Material/Water, hatch units from Queen Eggs, dodge Sunbeams/Floods, repel raids, mount wall equipment.
- **Medium-term (minutes)**: Claim dynamic Territory Outposts (`7` types), operate physical Supply Convoys, unlock Tech/Evolution paths, excavate Underground Chambers, discover Lore Relics.
- **Long-term (match/campaign)**: Complete Chapters Prologue–V (or sandbox victory via Military, Territorial, or Economic supremacy) and shape one of three campaign endings.

## 4. Game Modes

- **Campaign Mode (*The Myrmid Chronicle*)**: Structured 6-chapter progression (Prologue + Chapters I–V) with live non-intrusive objectives, 6 discoverable Lore Relics, 3 consequential Strategic Choices, and 3 distinct endings (*Ecological Guardian*, *Imperial Conqueror*, *Deep Architect*).
- **Sandbox / Custom Mode**: Configurable Difficulty (`Easy`, `Normal`, `Hard`), World Seed, and Victory Path competition against 3 autonomous rival colonies + 5 Raider Camps.

## 5. Win / Loss Conditions

- **Defeat**: Player Queen's Chamber destroyed, OR a rival colony completes Territorial/Economic supremacy first.
- **Victory (Campaign)**: Complete Chapter V objectives (triggers narrative ending matching player choices).
- **Victory (Sandbox / Any Mode)**:
  - **Military Domination**: Destroy all 3 rival Queen's Chambers.
  - **Territorial Domination**: Hold at least `6` active Territory Outposts simultaneously for `90s`.
  - **Economic Supremacy**: Reach Queen `Lv.5` and sustain `1500 Food / 1200 Material / 1000 Water` for `30s`.

## 6. Economy & Resource Accounting

- **3 Core Stockpiles**: `Food` (with internal `Energy` vs `Protein` balance), `Material` (mud/wood/stone), `Water` (dew/pond moisture).
- **6 Food Subtypes**: `Seeds`, `Nectar`, `Honeydew` (energy-rich); `Insect`, `Fruit`, `Fungi` (protein/organic-rich).
- **4-State Node Lifecycle**: `available → depleting → depleted → regenerating` (Weather modifies regen rates).
- **Strict Inventory Domains**: Global HQ stockpile · Outpost local stock (with `reserved`/`incoming`/`outgoing`) · Convoy cargo manifest (`settled` anti-duplication guard) · Unit carried amount · Battlefield Remains carcasses.
