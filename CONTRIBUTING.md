# Contributing to TERRA COLONY

Thank you for your interest in contributing to **TERRA COLONY: The Myrmid Chronicle**! Whether you are fixing a typo, tuning combat balance, optimizing frame times, writing documentation, or crafting open-licensed sprites and sound effects, your help is welcome.

Please read and follow our [Code of Conduct](CODE_OF_CONDUCT.md) when participating in this project.

---

## Who Can Contribute?

We explicitly welcome contributions from:

- **Frontend / React Developers** — HUD polish, accessibility, responsive layout (`1280×720` and `735×610`)
- **TypeScript Developers** — type safety, config schemas, refactoring, bug fixes
- **Game Engine Developers** — Phaser 4 rendering, camera, chunk streaming, Fog of War, WebGL perf
- **AI & Simulation Developers** — `ColonyAI`, `StrategicAIController`, convoys, diplomacy, formations, flanking
- **Game Designers** — balance tuning, campaign chapters, victory pacing, unit/wall counters
- **UI/UX Designers** — readability, iconography, keyboard ergonomics, modals, onboarding
- **2D Artists & Pixel Artists** — original or compatibly licensed insect sprites, structures, biomes, banners
- **Sound Designers** — procedural Web Audio patches or compatibly licensed SFX/ambience stems
- **Technical Writers** — guides, API docs, diagrams, translations, FAQ updates
- **QA Testers** — reproducible bug reports, save/load regression testing, campaign playthroughs
- **Performance Engineers** — profiling large battles (`100u`/`250u`/`500u`), memory usage, Rainstorm/chunk rendering

---

## Prerequisites

- **Node.js** (tested with Node `v26.14.0`; use a current LTS version if needed)
- **npm** (included with Node.js)
- **Git**
- A modern desktop browser with WebGL and IndexedDB support (Chromium/Chrome, Firefox, Edge, Safari)

---

## Development Setup & Workflow

1. **Fork** the repository on GitHub (`https://github.com/ar-pathak/TERRA-COLONY`).
2. **Clone your fork** and enter the project directory:
   ```bash
   git clone https://github.com/<your-username>/TERRA-COLONY.git
   cd TERRA-COLONY
   ```
3. **Install dependencies** using the lockfile:
   ```bash
   npm install
   ```
4. **Create a feature/fix branch** (see naming conventions below):
   ```bash
   git checkout -b feature/your-feature-name
   ```
5. **Run the dev server:**
   ```bash
   npm run dev
   ```
6. **Make your changes** carefully within the appropriate layer.
7. **Run verification checks** before opening a PR:
   ```bash
   npm run lint
   npm run build
   ```
   And run the automated test suite (see [docs/TESTING_GUIDE.md](docs/TESTING_GUIDE.md)):
   ```bash
   node --input-type=module -e "import { build } from 'vite'; await build({ build: { ssr: 'tests/v5-systems.test.ts', outDir: '.test-dist', rollupOptions: { output: { entryFileNames: 'test.mjs' } } }, logLevel: 'silent' });"
   node --test .test-dist/test.mjs
   ```
   Delete `.test-dist/` after running.
8. **Commit and push** to your fork, then open a **Pull Request** against `main` using the PR template.

---

## Repository Structure

```text
src/config/          Data-driven game constants, biomes, units, buildings, campaign, tech
src/game/entities/   Unit, Building, ResourceNode, TerritoryFlag, Trap, WorldBoss, etc.
src/game/systems/    35 decoupled simulation systems (AI, Convoys, Combat, Save/Load, etc.)
src/game/utils/      Procedural textures, noise helpers, Web Audio 4-channel mixer
src/game/scenes/     MainScene (Phaser 4 rendering, camera, input, HUD command API)
src/game/            GameEngine (fixed-step simulation loop) & createPhaserGame
src/store/           Zustand bridge (throttled ~10 Hz snapshots to React)
src/components/hud/  20 React + Tailwind HUD/modal components
src/types/           Shared TypeScript interfaces
tests/               Node test suite (bundled via Vite SSR)
docs/                Structured documentation, guides, APIs, ADRs, diagrams
public/              Static assets & asset-manifest.json
```

---

## Branch Naming & Commit Conventions

### Branch Names

```text
feature/feature-name
fix/bug-description
docs/documentation-name
performance/optimization-name
assets/asset-category
```

### Commit Messages (Conventional Commits)

```text
feat: add new colony mechanic
fix: resolve outpost inventory duplication
docs: improve architecture documentation
perf: optimize entity updates
test: add convoy integration tests
refactor: simplify strategic AI
```

Keep commits focused and atomic. Never mix unrelated refactors with bug fixes.

---

## Coding Standards

### TypeScript
- Keep strict typing; avoid `any` unless unavoidable and commented.
- Reuse shared interfaces from `src/types/game.ts`.
- Keep data definitions separated in `src/config/*` rather than hardcoding magic numbers in systems.

### React Components (`src/components/hud/*`)
- Never run simulation ticks or `requestAnimationFrame` game logic inside React components.
- Select narrow Zustand slices (`useGameStore((s) => s.foo)`) to avoid unnecessary re-renders.
- Verify both desktop (`1280×720`) and narrow (`735×610`) viewports have zero horizontal overflow or clipping.
- Honor `settings.reducedMotion` for animations and transitions.

### Phaser & Game Engine (`src/game/*`)
- Keep `GameEngine.ts` decoupled from DOM/React APIs so core systems remain testable in Node SSR.
- Respect `WorldSimulationScheduler` tiers, `SpatialHash`, and viewport culling when iterating entities or drawing overlays.
- Avoid per-frame heap allocations inside hot loops (`step()`, `drawUnderOverlays()`, `drawWeatherOverlay()`).
- If modifying persistent state, bump `SAVE_SCHEMA_VERSION` only when necessary, update `migrateSaveData()`, and test round-trip integrity.

---

## Testing, Lint & Documentation Expectations

- `npm run lint` (`oxlint`) must report **0 warnings and 0 errors**.
- `npm run build` (`tsc -b && vite build`) must succeed cleanly.
- Significant gameplay, economy, AI, convoy, campaign, or persistence changes must include unit tests in `tests/` and matching updates under `docs/`.
- For visual/UI changes, attach before/after screenshots (`1280×720`, and `735×610` if HUD-related).

---

## Asset & Licensing Requirements

By submitting a pull request, you agree that:

- Original **source code** contributions are licensed under the **[MIT License](LICENSE)**.
- Original **documentation** contributions are licensed under **[CC BY 4.0](LICENSE-DOCS)**.
- Every submitted **art, audio, font, or media file** must be either original work you grant compatible rights to or a verified open-licensed asset (`CC0`, `CC BY 4.0`, `MIT`, `BSD`, `Apache-2.0`, etc.) with creator, source URL, license, and required attribution added to [`ASSET_LICENSES.md`](ASSET_LICENSES.md) and [`public/asset-manifest.json`](public/asset-manifest.json).
- **Never** submit copyrighted, ripped, watermarked, or ambiguously licensed assets.

---

## Pull Request Review Expectations

- Maintainers review PRs when available (no guaranteed SLA).
- Expect feedback on correctness, performance (`i3`-class hardware friendliness), save compatibility, test coverage, and documentation alignment.
- Be open to iterative revisions; small, focused PRs merge much faster than large multi-system rewrites.

---

## Beginner-Friendly Contribution Ideas

1. Capture real gameplay screenshots and a README banner per [`docs/assets/README.md`](docs/assets/README.md).
2. Add a `"test"` npm script or expand unit tests for `ResourceSystem`, `TechSystem`, `UndergroundSystem`, or `WeatherSystem`.
3. Add `rel="icon"` favicon link in `index.html` (and clean up unused starter files in `src/assets/` after review).
4. Add tooltips, keyboard-navigation improvements, or contrast refinements to HUD modals.
5. Add compact icon-only layout option for the bottom unit training bar at `1280×720`.
6. Write additional ADRs documenting key architecture choices under `docs/decisions/`.
7. Playtest all 6 Campaign chapters end-to-end and report balance findings via Performance/Feature templates.
