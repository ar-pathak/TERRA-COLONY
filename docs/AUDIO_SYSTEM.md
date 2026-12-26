# Audio System

- **Main Files:** `src/game/utils/audio.ts`, `src/components/hud/SettingsModal.tsx`

## Architecture

`soundManager` is a singleton **4-channel Web Audio API synthesizer** requiring zero external audio files:

| Channel | Default Level | Purpose |
| --- | ---: | --- |
| `masterVolume` | `0.70` | Overall gain ceiling |
| `musicVolume` | `0.35` | Subtle pentatonic D-minor atmospheric synth pad |
| `ambientVolume` | `0.45` | Filtered pink/brown noise bed adapting dynamically to active `WeatherId` |
| `sfxVolume` | `0.70` | UI clicks, combat hits, build/train cues, alerts, level-up, tech complete, victory/defeat |
| `muted` | `false` | Global mute toggle (synchronized with top-bar button & Settings modal) |

## Autoplay & Cooldown Pooling

- Browser autoplay policies suspend `AudioContext` until user interaction; `soundManager.unlock()` runs automatically on first pointer/key input.
- `lastPlayed` map throttles repeated SFX per `GameSoundId` so large battles never clip or flood audio nodes.
- Volume and mute changes persist in `terra_colony_settings_v1`.

## Extension Points

To add optional recorded acoustic stems or SFX packs (CC0 / CC BY):
1. Log creator, source URL, license, and attribution in [`ASSET_LICENSES.md`](../ASSET_LICENSES.md).
2. Store files under `public/assets/audio/` and register them in `public/asset-manifest.json`.
3. Keep procedural Web Audio as the guaranteed fallback if a file fails to load or decode.
