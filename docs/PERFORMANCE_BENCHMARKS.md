# Performance Benchmarks

All numbers below are **real measured observations** captured via the in-game `Ops → Diplo` Profiler (`PerformanceProfiler`). Never substitute synthetic estimates.

## Test Hardware & Methodology

- **CPU:** `Intel(R) Core(TM) i3-3110M CPU @ 2.40GHz` (dual-core mobile Ivy Bridge, 2012)
- **RAM:** `10 GB` (`9.9 GB` usable)
- **OS:** Windows
- **Viewport:** `1280×720`
- **Browser:** Built-in sandboxed Chromium webview (`navigator.userAgent` not exposed to automation worker)
- **Method:** Sampled ~1.5–2s after a 3s settle per stress tier (`100u`, `250u`, `500u` set *total* active units across all factions).

## Dev vs. Production Comparison (`2b61714` vs. v5.0 `c537053`)

| Scenario | v5.0 Prod (`c537053`) | Final Dev (`:5182`) | Final Prod (`:4182`) | Prod Sim ms | Prod Draw ms | Prod Tiers (`A:R:D`) | Weather |
| --- | ---: | ---: | ---: | ---: | ---: | --- | --- |
| **Normal (~48–51u)** | 23–25 fps | 35–36 fps | **41–44 fps** | 2.4–3.1 ms | 0.8–1.3 ms | `A:9 R:0 D:39–40` | Clear |
| **100 units** | 32 fps *(13–17 Rain)* | 35–39 fps | **50–52 fps** | 2.7–3.5 ms | 1.1–1.3 ms | `A:29 R:0 D:72–73` | Clear |
| **250 units** | 22–33 fps *(10–13 Rain)* | 32 fps | **49–51 fps** | 4.0–5.2 ms | 1.5–1.8 ms | `A:66 R:0 D:184` | Clear |
| **500 units (Rainstorm)** | **8–10 fps** *(Rain)* | **26–31 fps** | **29–37 fps** | 9.4–12.3 ms | 4.3–6.2 ms | `A:119 R:0 D:381` | **Rainstorm** |

## Production Bundle Sizes (`dist/`, commit `2b61714`)

| Artifact | Raw | Gzip |
| --- | ---: | ---: |
| `dist/index.html` | `0.74 kB` | `0.42 kB` |
| `dist/assets/index-*.css` | `70.74 kB` | `11.63 kB` |
| `dist/assets/rolldown-runtime-*.js` | `0.59 kB` | `0.35 kB` |
| `dist/assets/vendor-ui-*.js` | `243.75 kB` | `77.12 kB` |
| `dist/assets/index-*.js` | `507.92 kB` | `135.24 kB` |
| `dist/assets/phaser-*.js` | `1,548.26 kB` | `412.65 kB` |

## Notes & Known Caveats

- Because the camera remained near the player's SW corner during stress spawns, units fell into **Active (`A`)** or **Abstract (`D`)**, leaving **Reduced (`R:0`)** exercised mainly when the camera sits mid-map.
- `500u` runs overlapped **Rainstorm**, confirming batched 2-pass rain delivers **~3.5×** higher FPS than v5.0 during worst-case weather.
