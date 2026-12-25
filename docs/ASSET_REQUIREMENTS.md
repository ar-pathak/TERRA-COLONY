# TERRA COLONY — Art Asset Requirements Specification

> **Status:** Current build uses original, procedurally rendered inked canvas textures generated inside `src/game/utils/` (`textures.ts`, `extendedTextures.ts`, `foodTextures.ts`, `microWorldTextures.ts`, `fortificationTextures.ts`). No external third-party artwork has been purchased or downloaded.

## Art Direction
- **Perspective:** Top-down 2.5D (~75° angle) with grounded directional drop shadows shifting by Weather/Time of Day.
- **Outline & Contrast:** Crisp dark sepia-ink outlines (`#140d08`, `2px–3px`) with warm rim highlights for readability against terrain.
- **Style:** Unique hand-inked micro-world insect RTS aesthetic (natural organic materials — loam, bark, resin, stone, thorns, chitin).
- **Format:** PNG-24 with transparent alpha background (`RGBA`), power-of-two sprite sheets where animated.

## Sprite Specifications

| Asset Category | Target Size (px) | Frames / Variants | Notes |
| --- | --- | --- | --- |
| Basic Ant / Termite / Spider Units | `44×44` to `56×56` | 2-frame tripod gait (`0`, `1`) | Facing `+X` (Right); faction color mask regions |
| Hero Commander / Heavy Tank / Siege Beetle | `64×64` | 2-frame walk + idle | Golden/amber crest trim for Commander |
| Auto-Tiling Modular Walls (9 Tiers) | `64×64` per tile | 16 bitmask states (`N/E/S/W`) + 3 damage states | Seamless stone/soil/wood/root/thorn/resin join edges |
| Gates & Reinforced Gates | `64×64` | Closed, Open, Damaged | Friendly passthrough archway clearly visible |
| Mountable Wall Equipment (7 Types) | `48×48` | Idle, Active/Recoil | Transparent base anchored to wall center |
| Outpost & Colony Structures | `84×84` to `128×128` | Blueprint, Operational, Damaged | Distinct silhouette per outpost role |
| Food Subtypes (6) & Remains | `68×68` | Full, Partial, Depleted/Decaying | High readability vs. all 8 biome soils |
| Terrain Chunk Textures | `512×512` (covers `2048×2048` world px) | 64 chunks across `16384×16384` | Seamless continuous domain-warped fBM edges |
| Biome Props & Landmarks | `48×48` to `96×96` | Flowers, stumps, boulders, reeds, roots, ruins | Grounded shadow offset baked or rendered beneath |
