# TERRA COLONY — Art Direction

## 1. Visual Identity

TERRA COLONY uses an **original, hand-inked 2.5D top-down orthographic micro-world** aesthetic:
- Grounded warm-charcoal ink outlines (`#140f0b`–`#1a1410`) for sharp silhouette readability even at `0.35×` macro zoom.
- Rich earthy biome gradients blending smoothly with organic domain-warped noise across chunk borders.
- High-contrast faction accents (`Sky Cyan`, `Warm Amber`, `Flame Orange`, `Royal Violet`, `Raider Rose`) reserved strictly for units, banners, selection rings, and alerts so gameplay state pops instantly against muted soil.

## 2. Lighting & Shadows

Unified top-left solar direction shifting dynamically with Weather:
- **Clear**: `dx +5, dy +6`, alpha `0.28`
- **Heatwave**: `dx +2, dy +3`, alpha `0.28` + soft golden tint
- **Rain**: `dx +3, dy +4`, alpha `0.20` + cool slate tint + batched rain streaks
- **Nightfall**: `dx +9, dy +11`, alpha `0.42` + indigo ambience + fireflies

## 3. Ant, Wildlife & Structure Readability

- **Ants**: Distinct head, mandibles, thorax, abdomen/gaster, articulated alternating tripod-gait legs (6 legs), twitching antennae, faction carapace trim, and golden royal crest on the Commander.
- **Spiders**: 8 articulated legs, bulbous patterned abdomen, dark plum chitin.
- **Raiders**: Rust-charcoal jagged silhouettes distinguishing independent scavengers from the 4 great colonies.
- **Buildings**: Unique footprints & rooftops, construction scale-in + amber progress bar, operational full-contrast, damaged darkening, under-attack red impact flash.
- **Walls & Equipment**: 12 wall/gate types × 16 seamless 4-bit auto-tile masks (`N=1, E=2, S=4, W=8`) with raised 2.5D parapet skirts + 6 distinct turret overlays.

## 4. UI Visual Language

- Warm translucent obsidian-loam glass cards (`.hud-panel`) bordered in brushed brass/ochre (`rgba(133, 114, 83, 0.42)`).
- Consistent `lucide-react` crisp vector iconography — zero emoji placeholders in polished controls.
- WCAG-friendly bright cream/amber foreground text on dark soil surfaces.
- Color-independent cues (icons + text labels + badges + dashed/solid stroke patterns) on Supply Links, Outpost states, and Notifications.
