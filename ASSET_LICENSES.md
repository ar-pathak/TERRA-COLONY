# TERRA COLONY — Asset Licenses & Attributions

Source code is licensed under [MIT](LICENSE) and written documentation under [CC BY 4.0](LICENSE-DOCS). **Art, sprites, audio, icons, fonts, and starter template files are governed individually below** and are not automatically covered by MIT unless explicitly stated.

---

## 1. First-Party Original Project Assets

| Asset Group | Location | Creator | License | Notes |
| --- | --- | --- | --- | --- |
| Procedural Canvas Sprites, Walls & Micro-World Props | `src/game/utils/textures.ts`, `extendedTextures.ts`, `foodTextures.ts`, `fortificationTextures.ts`, `microWorldTextures.ts`, `src/game/systems/MapManager.ts` | Arsan Pathak (`TERRA COLONY`) | MIT (code-generated) | Generated dynamically at runtime; zero third-party artwork copied. |
| Procedural Web Audio SFX, Ambience & Synth Pad | `src/game/utils/audio.ts` | Arsan Pathak (`TERRA COLONY`) | MIT (code-generated) | Synthesized via Web Audio API oscillators & filtered noise buffers; zero external samples. |
| Asset Manifest Metadata | `public/asset-manifest.json` | Arsan Pathak (`TERRA COLONY`) | MIT | Lists procedural fallbacks and optional external pack override hooks. |

---

## 2. Bundled Open-Source Iconography & Fonts

| Asset / Library | Version | Creator | License | Attribution / Notes |
| --- | --- | --- | --- | --- |
| `lucide-react` UI Icons | `1.95.0` | Lucide Contributors | **ISC** | Used across HUD panels, menus, and buttons. Copyright retained in `node_modules/lucide-react`. |
| System UI Font Stack | OS native | OS vendor | System | `'Inter', 'Segoe UI', system-ui, -apple-system, sans-serif` — no external font files or CDN hotlinks. |

For the full 129-package npm dependency audit (`MIT`, `Apache-2.0`, `MPL-2.0`, `ISC`, `0BSD`, `BSD-3-Clause`, `BlueOak-1.0.0`), see [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md).

---

## 3. Vite Starter Template Assets (Unused / Unlinked)

The following files came from the initial Vite React + TypeScript template and are **not** original TERRA COLONY game artwork:

| File | Currently Imported? | Provenance / Status |
| --- | --- | --- |
| `src/assets/hero.png` | **No** (unused) | Vite template starter asset; keep flagged until removed or replaced. |
| `src/assets/react.svg` | **No** (unused) | React / Vite template logo; not original game art. |
| `src/assets/vite.svg` | **No** (unused) | Vite logo; not original game art. |
| `public/favicon.svg` | **No** (not linked in `index.html`) | Starter SVG favicon; consider replacing with original ant emblem. |
| `public/icons.svg` | **No** (unused) | Starter template icon sprite sheet. |

---

## 4. External Third-Party Art & Audio Packs

- **None currently bundled.** Remote downloads were avoided to preserve offline reliability and clear licensing provenance.
- Future open-licensed assets (e.g., from Kenney.nl, OpenGameArt, Freesound, Poly Haven, Wikimedia Commons, or CC0/CC BY itch.io packs) may be integrated through `src/game/systems/AssetRegistry.ts` **only** after verifying commercial use, redistribution, modification, and attribution terms.

### Required Entry Format for Any Future External Asset

| Asset Name | Creator | Source URL | License | Required Attribution | Modified? | File Location |
| --- | --- | --- | --- | --- | --- | --- |
| *(Example — do not treat as bundled)* | *Creator Name* | `https://...` | `CC0-1.0` / `CC-BY-4.0` | *Credit string* | Yes / No | `public/assets/...` |

**Reject any asset whose license is missing, ambiguous, non-commercial (`NC`), or forbids redistribution.**
