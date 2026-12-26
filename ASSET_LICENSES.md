# TERRA COLONY — Asset Licenses & Attributions

Every visual, audio, icon, and font asset distributed in this repository has verified licensing permitting commercial and non-commercial redistribution.

## 1. Original Project Assets (First-Party)

- **Procedural Textures & Sprites** (`src/game/utils/*.ts`, `MapManager.ts`): Created specifically for TERRA COLONY. Copyright © TERRA COLONY Project. Zero third-party artwork copied or referenced.
- **Procedural Web Audio SFX, Ambience & Synth Music** (`src/game/utils/audio.ts`): Generated dynamically via Web Audio API oscillators and filtered noise buffers. Original work; zero sampled third-party audio.
- **Favicon & SVG Icons** (`public/favicon.svg`, `public/icons.svg`): Project-bundled starter SVG assets.

## 2. Open-Source Libraries & Iconography

| Package / Asset | Version | Creator | License | Source / Terms |
| --- | --- | --- | --- | --- |
| `lucide-react` (all UI icons) | `1.95.0` | Lucide Contributors | **ISC License** | Commercial use, modification & redistribution permitted; copyright notice retained in `node_modules`. |
| `phaser` | `4.3.0` | Photon Storm Ltd. | **MIT License** | Commercial use permitted. |
| `react` / `react-dom` | `19.3.1` | Meta Platforms, Inc. | **MIT License** | Commercial use permitted. |
| `zustand` | `5.1.1` | Poimandres | **MIT License** | Commercial use permitted. |
| `tailwindcss` | `4.3.5` | Tailwind Labs | **MIT License** | Commercial use permitted. |
| System UI Font Stack | OS native | System default | **System** | `'Inter', 'Segoe UI', system-ui, -apple-system, sans-serif` — zero remote font hotlinks or failure risk. |

## 3. External Third-Party Art / Audio Packs

- **None currently bundled** (remote downloads from Kenney/OpenGameArt/Freesound were intentionally avoided due to network isolation and offline reliability requirements).
- Future external packs added through `src/game/systems/AssetRegistry.ts` must be logged here with creator, license version, source URL, and redistribution verification before shipping.
