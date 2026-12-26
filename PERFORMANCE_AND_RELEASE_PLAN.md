# TERRA COLONY — Performance & Release Plan

## 1. Baseline & Measured Data (`c537053`, 1280×720 Sandboxed Webview)

| Scenario | Entities | Dev FPS | Prod FPS | Sim / Draw JS |
| --- | ---: | ---: | ---: | --- |
| Normal gameplay | ~62 | `30–33` | `23–25` | `2.4–3.0ms` / `0.8–0.9ms` |
| 100 units | ~100 | `23` | `32` (`13–17` Rain) | `4.0–4.4ms` / `1.2–1.3ms` |
| 250 units | ~250 | `24` | `22–33` (`10–13` Rain) | `5.2–6.5ms` / `2.8–4.1ms` |
| 500 units | ~500 | `13–18` | `19–28` (`8–10` Rain) | `8.9–12.1ms` / `4.1–6.2ms` |

*Key insight*: JS `Sim + Draw` timings are well within budget at normal scale (`~3.5ms`). Software WebGL/Canvas compositing in the test webview, plus per-drop `lineStyle` switches during Rainstorm, drive the visible frame-rate drop.

## 2. Targeted Optimizations in Final Transform

1. **Batched Rainstorm Rendering (`MainScene.ts`)**: Draw all rain streaks in one stroke pass and all splash ripples in a separate stroke pass (eliminating ~190 state flips/frame!). Respect `reducedMotion` setting to skip weather particles cleanly.
2. **Smooth Boot Loading Screen (`App.tsx` / `MainScene.ts`)**: Eliminate the blank `00:00` first frame with an instant styled loading indicator dismissed on the very first rendered Phaser frame.
3. **WorldSimulationScheduler Tier-2 Mid-Range Tuning**: Rebalance Tier 2 (`Reduced`) radius so mid-range player/rival patrols properly occupy Tier 2 instead of jumping strictly between Tier 1 and Tier 3.
4. **Throttled Texture & Audio Allocations**: Pool audio oscillators via cooldown gates and cap active ambient oscillators to 3 constant nodes.

## 3. Release Verification Checklist

- [ ] `npm.cmd test` — all unit + integration tests pass deterministically.
- [ ] `npm.cmd run build` — zero TypeScript or Vite bundling errors.
- [ ] `npm.cmd run lint` — zero warnings, zero errors (`oxlint`).
- [ ] `vercel.json` SPA routing + immutable cache headers validated.
- [ ] Browser QA on Dev & Production Preview (`1280×720` and `735×610`) with 0 console errors.
- [ ] Save/Load v6 multi-slot & reload verified live.
- [ ] `DEPLOYMENT_GUIDE.md` and `PRODUCTION_READINESS_REPORT.md` finalized.
