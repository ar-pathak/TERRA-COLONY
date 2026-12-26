# Asset Pipeline

- **Main Files:** `src/game/systems/AssetRegistry.ts`, `public/asset-manifest.json`, `src/game/utils/textures.ts`, `extendedTextures.ts`, `foodTextures.ts`, `fortificationTextures.ts`, `microWorldTextures.ts`
- **See also:** [ASSET_MANIFEST.md](../ASSET_MANIFEST.md) · [ART_DIRECTION.md](../ART_DIRECTION.md) · [ASSET_LICENSES.md](../ASSET_LICENSES.md)

## Hybrid Procedural + Manifest Architecture

Today **100% of active runtime sprites, terrain, props, and audio are generated procedurally** at startup via HTML5 Canvas (`src/game/utils/*.ts`) and Web Audio (`src/game/utils/audio.ts`).

`AssetRegistry.ts` reads `public/asset-manifest.json` so future open-licensed sprite sheets or audio files can replace procedural keys incrementally **without breaking rendering**: if an external asset is missing or fails to load, the game falls back cleanly to its procedural texture.

## Contributing New Art Assets

1. Match the hand-inked 2.5D top-down palette & outline weight in [`ART_DIRECTION.md`](../ART_DIRECTION.md) and [`ART_BIBLE.md`](ART_BIBLE.md).
2. Verify license compatibility (`CC0`, `CC BY 4.0`, `MIT`, `BSD`, `Apache-2.0` — never `NC` or ambiguous sources).
3. Place transparent PNG/WebP sprite sheets under `public/assets/` and register them in `public/asset-manifest.json`.
4. Add full provenance (`Asset Name`, `Creator`, `Source URL`, `License`, `Attribution`, `Modified?`, `File Location`) to [`ASSET_LICENSES.md`](../ASSET_LICENSES.md).
5. Test with `npm run build && npm run preview` and attach screenshots at `1280×720`.
