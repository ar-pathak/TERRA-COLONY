# TERRA COLONY v5.0 — Art Bible & Hybrid Asset Pipeline

This document defines the original visual identity and sprite sheet pipeline specification for **TERRA COLONY**. No assets, silhouettes, or designs are copied from commercial titles.

---

## 1. Visual Direction & Camera

- **Perspective**: Top-down 2.5D orthographic micro-world (slight vertical lift showing carapace thickness, wall height skirts, and mound silhouettes).
- **Scale**: `32px = 1 tile` (`512×512` tiles = `16384×16384` world px). `64px` chunk texture pixels represent `256` world px (`4×` upscaled smoothly from domain-warped biome blends).
- **Lighting & Shadows**: Single consistent top-left sun vector shifting dynamically with Weather:
  - Clear: `dx +5, dy +6`, alpha `0.28`, crisp warm edge contrast.
  - Heatwave: `dx +2, dy +3`, alpha `0.28`, golden vignette tint.
  - Rain: `dx +3, dy +4`, alpha `0.20`, cool slate tint + streaks/ripples.
  - Nightfall: `dx +9, dy +11`, alpha `0.42`, indigo ambient + warm fireflies.
- **Outline Treatment**: Hand-inked dark warm-charcoal outlines (`#140f0b`–`#1a1410`, `1.5–2.2px` at sprite native scale) for strong figure-ground readability at macro zoom levels (`0.35×`–`1.8×`).

---

## 2. Faction Color Identity & Hierarchy

| Faction | Primary Body | Accent / Banner | Minimap | Silhouette Cue |
| --- | --- | --- | --- | --- |
| Black Ants (Player) | Deep slate-ebony `#1e2430` | Sky cyan `#38bdf8` | `#38bdf8` | Clean royal blue trim; Commander golden crest |
| Termites | Ochre-sand `#8c6d46` | Warm amber `#fbbf24` | `#fbbf24` | Broad pale thorax & heavy mud/stone armor |
| Red Fire Ants | Crimson `#991b1b` | Flame orange `#f97316` | `#f87171` | Pointed serrated mandibles & fiery gaster |
| Shadow Spiders | Dark plum `#24182e` | Violet `#c084fc` | `#c084fc` | 8 articulated arachnid legs & web abdomen |
| Raiders (Independent) | Rust-charcoal `#3f231e` | Rose crimson `#fb7185` | `#fb7185` | Jagged asymmetrical carapace & scavenger pack |

---

## 3. Sprite Proportions & Dimensions

| Category | Native Frame Size | World Radius | Pivot/Origin |
| --- | --- | --- | --- |
| Worker / Scout / Medic / Bomber | `36×36` px | `9–11` px | `(0.5, 0.5)` center |
| Soldier / Archer / Assassin / Spitter | `42×42` px | `11–13` px | `(0.5, 0.5)` center |
| Tank / Royal Guard / Siege Beetle | `52×52` px | `14–16` px | `(0.5, 0.5)` center |
| Commander Hero | `56×56` px | `16` px | `(0.5, 0.5)` center |
| Convoy Carrier Group Icon | `44×44` px | `14` px | `(0.5, 0.5)` center |
| Modular Wall / Gate Tile | `64×64` px | `18–20` px | `(0.5, 0.5)` center |
| Wall Equipment Module | `40×40` px | overlay | `(0.5, 0.5)` center |
| Standard Building | `72×72`–`96×96` px | `24–36` px | `(0.5, 0.5)` center |
| Queen's Chamber (HQ) | `128×128` px | `52` px | `(0.5, 0.5)` center |
| Resource Nodes | `40×40`–`56×56` px | `12–18` px | `(0.5, 0.5)` center |
| World Bosses | `120×100` px | `32–36` px | `(0.5, 0.5)` center |

---

## 4. Standard Animation States & Timing

Every external sprite sheet integrated through `src/game/systems/AssetRegistry.ts` must document:

| State | Frames | FPS | Loop | Notes |
| --- | --- | --- | --- | --- |
| `idle` | 2 | 3 | Yes | Subtle breathing / antennae twitch |
| `walk` / `run` | 4 | 8–12 | Yes | Alternating tripod gait (6 legs) / wave gait (8 legs) |
| `gather` | 2 | 5 | Yes | Mandible snip / resource pulse |
| `carry` | 2 | 7 | Yes | Elevated head payload anchor |
| `attack` | 3 | 12 | No | Windup → strike → recover |
| `defend` | 2 | 4 | Yes | Braced low posture |
| `retreat` | 2 | 9 | Yes | Fast backward/hunched gait |
| `death` | 3 | 8 | No | Collapse into battlefield remains |
| `construct` | 2 | 6 | Yes | Worker building animation |

---

## 5. Building & Fortification Visual States

All structures and walls communicate operational condition directly in world space:
- **Construction**: `0.45–0.90` alpha, `0.84–1.0` scale-in + amber progress bar.
- **Operational**: Crisp full contrast + subtle equipment idle tint.
- **Damaged (`< 55% HP`)**: Warm darkened crack overlay & HP bar warning hue.
- **Under Attack (`hurtFlashTimer > 0`)**: Brief red impact flash.
- **Abandoned / Isolated Outpost**: Desaturated slate tint + pulsing dashed amber/red border ring.
- **Destroyed**: Removed with debris burst + optional persistent battlefield remains.

---

## 6. Current Asset Integration Status

- **External Sprite Sheets**: None bundled/licensed yet; `AssetRegistry.ts` exposes a manifest loader (`registerExternalSheet`) that transparently overrides any texture key when real PNG/JSON assets are supplied.
- **Active Production Renderer**: 100% original procedural HTML5 Canvas textures cached once into Phaser's texture manager (zero per-frame texture creation). Unused v3.0 fixed-outpost landmark textures (`Fallen Apple`, `Ancient Log`, `Dew Pond`, `Sugar Spill`) are pruned in v5.0 to conserve texture memory.
