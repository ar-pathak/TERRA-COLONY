# TERRA COLONY — Asset Manifest

This document catalogs every visual and audio asset active in the build. Machine-readable metadata lives in [public/asset-manifest.json](file:///f:/TERRA%20COLONY/public/asset-manifest.json) and licensing records live in [ASSET_LICENSES.md](file:///f:/TERRA%20COLONY/ASSET_LICENSES.md).

## 1. Visual Asset Inventory

| Category | Asset IDs / Generator | Resolution | Source | Fallback / Status |
| --- | --- | --- | --- | --- |
| Terrain Chunks | `terra_c_<seed>_<cx>_<cy>` (`MapManager.ts`) | `512×512` (×24 LRU) | Original procedural | Active |
| Core Ants & Spiders (2-frame gait) | `unit_<faction>_<type>_<0|1>` (`textures.ts`) | `36×36`–`56×56` | Original procedural | Active |
| Extended Units (Archer/Tank/Assassin/Siege) | `extendedTextures.ts` | `42×42`–`52×52` | Original procedural | Active |
| Core & Extended Buildings (26+) | `bldg_<faction>_<type>` (`textures.ts`, `extendedTextures.ts`) | `72×72`–`128×128` | Original procedural | Active |
| Auto-Tiling Walls & Gates (192 masks) | `wall_auto_<type>_<mask>` (`fortificationTextures.ts`) | `64×64` | Original procedural | Active |
| Wall Equipment Overlays (6) | `wall_equip_<equip>` (`fortificationTextures.ts`) | `40×40` | Original procedural | Active |
| Food Subtype & Resource Nodes | `foodTextures.ts`, `textures.ts` | `40×40`–`56×56` | Original procedural | Active |
| World Bosses & Feast Props | `microWorldTextures.ts` | `56×56`–`120×100` | Original procedural | Active |
| Legacy Fixed-Outpost Landmarks | Removed in v5.0 (`Fallen Apple`, `Ancient Log`, etc.) | — | — | Pruned |
| External Sprite Sheets | Override slots via `AssetRegistry.ts` | Manifest-driven | None bundled yet | Procedural fallback |
| UI Icons | `lucide-react` v1.95.0 | Scalable SVG | MIT License | Active |
| Favicon & App Icons | `public/favicon.svg`, `public/icons.svg` | Vector SVG | Original project asset | Active |

## 2. Audio Asset Inventory

| Category | Engine | Source | Status |
| --- | --- | --- | --- |
| RTS SFX (20+ events) | Web Audio Synthesizer (`src/game/utils/audio.ts`) | Original procedural | Active (pooled cooldowns) |
| Biome Ambience & Weather Beds | Filtered Noise + Harmonic Drones (`audio.ts`) | Original procedural | Added in final transform |
| Subtle Colony Music Bed | Gentle Pentatonic Synth Pad (`audio.ts`) | Original procedural | Added in final transform |

## 3. Verification Note

No external third-party image or audio files were hotlinked or downloaded because remote network hosts are restricted/unreachable in this environment. All assets are 100% locally bundled, deterministic, MIT/ISC-clean, and zero-failure offline.
