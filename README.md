# TERRA COLONY — The Myrmid Chronicle

> **Banner Placeholder:** Add an original 1280×360 in-game key-art banner at `docs/assets/banner.png` (see [docs/assets/README.md](docs/assets/README.md)).

**TERRA COLONY** is an open-source, browser-based **2D Real-Time Strategy (RTS), Colony Simulation, Survival, and Warfare** game built with **TypeScript, React, Phaser 4, Vite, Zustand, and Tailwind CSS**.

Command a growing ant colony across a massive `16384×16384` living micro-world — lead from the front with your playable **Commander**, cultivate the **Queen** and **Underground Fungus Gardens**, establish autonomous **Outposts**, run physical **Supply Convoys**, adapt to dynamic weather and world events, uncover **First Brood** relics, and wage multi-faction warfare against **Termites**, **Red Fire Ants**, and **Shadow Spiders**.

> **Status:** Pre-1.0 active development (`package.json` version `0.0.0`, no published Git release tags yet). Current `main` includes the full v6 product transformation (`2b61714`).

---

## Quick Start

```bash
git clone https://github.com/ar-pathak/TERRA-COLONY.git
cd TERRA-COLONY
npm install
npm run dev
```

Open the local URL printed by Vite (typically `http://localhost:5173`) in a modern desktop browser.

---

## Game Overview & Core Features

- **Massive Living World (`16384×16384`):** Lazy-streamed `8×8` chunk grid (`64` chunks, LRU max `24`), **8 distinct biomes** (Green Meadows, Rotten Forest, Drylands, Rocky Highlands, Dark Hollows, Wetlands, Ancient Roots, Open Wilderness), rivers/ponds, Fog of War (`256×256` dirty-checked), and dual-map navigation (local Corner Radar + full-screen `M` Tactical World Map).
- **Playable Commander & RTS Hybrid:** Lead directly with **WASD**, trigger **Heavy Mandible Strike (`Q`)** and **War Cry (`E`)**, issue **Squad Orders (`G`/`H`/`J`)**, or command armies with classic drag-box selection, control groups (`Ctrl+1..4` / `1..4`), Attack-Move (`K`), Patrol, Defend Area, Retreat, and **7 combat formations** with leader failover and true directional flanking.
- **Queen, Eggs, Nutrition & Evolution:** Level the Queen (`Lv.1–5`), choose one of **4 permanent Evolution Paths** (*Military, Economic, Defensive, Biological*), manage **Hunger**, **Egg laying**, and internal **Energy vs. Protein** nutrition across **6 food subtypes** (`seeds`, `nectar`, `honeydew`, `insect`, `fruit`, `fungi`) with 4-state resource regeneration.
- **Base Building, Fortifications & Underground Nest:** 26+ surface building definitions, **9 auto-tiling wall tiers + 2 gates + 6 mountable equipment modules**, **3 trap types**, and an interactive **Underground Nest** cross-section (`6` upgradeable chambers including Fungus Gardens, Tunnel Barricades, and Drainage Tunnels tied to surface moisture/flooding).
- **Autonomous Outposts & Physical Logistics:** Place **7 dynamic Outpost types** operated by `OutpostAutonomySystem` (role allocation, per-subtype inventory, operational states) linked by **physical carrier Convoys** (`ConvoySystem`) with cargo reservations, escorts, interception, and battlefield corpse drops.
- **Multi-Faction Warfare & Living Ecosystem:** Fight autonomous **Termites**, **Red Fire Ants**, and **Shadow Spiders** driven by `StrategicAIController` and `FactionDiplomacySystem`, defend against roaming **Raider Squads**, battle **Giant Stag Beetle** and **Praying Mantis** world bosses, farm **Aphid Colonies**, and survive **4 Weather states** and **3 World Events** (*Dropped Feast*, *Garden Hose Flood*, *Magnifying Sunbeam*).
- **Strict Queen-Only Victory & Defeat:** **Eliminate all 3 enemy Queen's Chambers to Win · Protect Your Queen at All Costs.** Outposts and Queen Lv.5/Economy provide strategic advantages only and never end the match early.

---

## Story: *The Myrmid Chronicle*

Ecological upheaval splits the **Great Loam Basin**. As the Thaw drives rival colonies outward from drying ridges and rising floodplains, you guide a young Black Ant colony from its first fragile nest through **Prologue + Chapters I–V** in **Campaign Mode** (or jump straight into **Sandbox Mode** with a custom world seed and difficulty).

Along the frontier lie **6 physical Lore Relics** left by the ancient *First Brood*, **3 consequential Strategic Choices** shaping diplomatic hostility and colony alignment, and **3 campaign endings** (*Steward of the Basin*, *Iron Sovereign*, *Architect of the Deep*).

Read more in [STORY_BIBLE.md](STORY_BIBLE.md) and [docs/CAMPAIGN_SYSTEM.md](docs/CAMPAIGN_SYSTEM.md).

---

## Screenshots & Gameplay Media

> **Media Placeholders:** No committed screenshot files are currently tracked under `docs/assets/`. See [docs/assets/README.md](docs/assets/README.md) for capture guidelines and target resolutions.

| Slot | Target File | Suggested Capture |
| --- | --- | --- |
| Main Menu | `docs/assets/screenshot-main-menu.png` | `1280×720` Title Screen (*The Myrmid Chronicle*) |
| Surface Warfare | `docs/assets/screenshot-warfare.png` | `1280×720` Commander + formations + fortifications |
| Underground Nest | `docs/assets/screenshot-underground.png` | `1280×720` Cross-section chambers & Fungus Garden |
| Tactical Map (`M`) | `docs/assets/screenshot-tactical-map.png` | `1280×720` Full `16384×16384` world overview |
| Gameplay GIF | `docs/assets/gameplay-loop.gif` | 10–15s convoy / siege / Rainstorm clip |

---

## Technology Stack

| Layer | Technology | Version (`package.json`) |
| --- | --- | --- |
| Language | TypeScript | `~7.1.2` |
| UI Framework | React / React DOM | `^19.3.1` |
| Game Engine / Canvas | Phaser | `^4.3.0` |
| State Bridge | Zustand | `^5.1.1` |
| Styling | Tailwind CSS (`@tailwindcss/vite`) | `^4.3.5` |
| Icons | `lucide-react` | `^1.95.0` |
| Build Tool | Vite | `^8.4.5` |
| Linter | Oxlint | `^1.98.0` *(lockfile `1.99.0`)* |

---

## Architecture Overview

Simulation logic, data-driven configs, Phaser rendering, and the React HUD remain strictly decoupled:

```mermaid
flowchart LR
  Config["src/config/* (12 data configs)"] --> Engine["GameEngine (fixed-step sim)"]
  Engine --> Systems["src/game/systems/* (35 systems)"]
  Engine --> Entities["src/game/entities/* (9 classes)"]
  Engine --> Scene["MainScene (Phaser 4 render & input)"]
  Scene -->|"10 Hz throttled snapshot"| Store["useGameStore (Zustand)"]
  Store --> HUD["src/components/hud/* (20 React components)"]
  HUD -->|"GameCommandAPI"| Scene
```

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md), [docs/SYSTEM_OVERVIEW.md](docs/SYSTEM_OVERVIEW.md), and [docs/architecture/SYSTEM_DIAGRAMS.md](docs/architecture/SYSTEM_DIAGRAMS.md).

---

## Installation & Development Scripts

**Prerequisites:** Node.js (tested on Node `v26.14.0`; modern Node LTS recommended) and npm.

Verified scripts from [`package.json`](package.json):

| Command | Action |
| --- | --- |
| `npm install` | Install dependencies using `package-lock.json` |
| `npm run dev` | Start Vite development server with HMR |
| `npm run build` | Type-check (`tsc -b`) and build production bundle to `dist/` |
| `npm run lint` | Run `oxlint` across the repository |
| `npm run preview` | Serve the production `dist/` bundle locally |

### Running Automated Tests

`package.json` does not currently define a `"test"` script. Run the **11 unit/integration tests** in [`tests/v5-systems.test.ts`](tests/v5-systems.test.ts) using Vite SSR + Node's built-in test runner:

```bash
node --input-type=module -e "import { build } from 'vite'; await build({ build: { ssr: 'tests/v5-systems.test.ts', outDir: '.test-dist', rollupOptions: { output: { entryFileNames: 'test.mjs' } } }, logLevel: 'silent' });"
node --test .test-dist/test.mjs
```

Remove `.test-dist/` afterward (or see [docs/TESTING_GUIDE.md](docs/TESTING_GUIDE.md) for Windows PowerShell + POSIX one-liners).

---

## Save System & Persistence

TERRA COLONY is **local-first** (no backend or cloud accounts required) using **Save Schema v6**:

- **Primary Backend:** `IndexedDB` (`terra_colony_db`, object store `saves`)
- **Fallback:** Synchronous `localStorage` (`terra_colony_save_v6`, plus legacy read support for `terra_colony_save_v5`)
- **Slots:** `autosave` (every `120s`), `slot_1`, `slot_2`, `slot_3` + JSON Export/Import
- **Settings:** Stored independently in `terra_colony_settings_v1`
- **Migration:** Automatic `v4 → v5 → v6` upgrade and integrity validation (`validateSaveIntegrity()`)

Details: [docs/SAVE_AND_PERSISTENCE.md](docs/SAVE_AND_PERSISTENCE.md) and [STORAGE_AND_PERSISTENCE.md](STORAGE_AND_PERSISTENCE.md).

---

## Vercel Deployment Overview

[`vercel.json`](vercel.json) is pre-configured for zero-backend static hosting on Vercel:

- **Framework Preset:** `Vite`
- **Build Command:** `npm run build`
- **Output Directory:** `dist`
- **SPA Rewrite:** All non-asset paths rewrite to `/index.html`
- **Caching:** Immutable 1-year headers for `/assets/*`; `no-cache` for `/index.html`

Details: [DEPLOYMENT_GUIDE.md](DEPLOYMENT_GUIDE.md).

---

## Documentation Hub

Start at **[docs/DOCUMENTATION_INDEX.md](docs/DOCUMENTATION_INDEX.md)** for the full map of guides:

- **Players:** [Gameplay Guide](docs/GAMEPLAY_GUIDE.md) · [Campaign & Lore](docs/CAMPAIGN_SYSTEM.md) · [FAQ](docs/FAQ.md)
- **Developers:** [Getting Started](docs/GETTING_STARTED.md) · [Development Setup](docs/DEVELOPMENT_SETUP.md) · [Architecture](docs/ARCHITECTURE.md) · [System APIs](docs/api/SYSTEM_APIS.md) · [Testing Guide](docs/TESTING_GUIDE.md)
- **Designers & Modders:** [Game Design Doc](GAME_DESIGN_DOCUMENT.md) · [Modding Guide](docs/MODDING_GUIDE.md) · [UI/UX Guidelines](docs/UI_UX_GUIDELINES.md)
- **Artists & Audio:** [Art Direction](ART_DIRECTION.md) · [Asset Pipeline](docs/ASSET_PIPELINE.md) · [Audio System](docs/AUDIO_SYSTEM.md)
- **Maintainers:** [Release Process](docs/RELEASE_PROCESS.md) · [Versioning Policy](docs/VERSIONING_POLICY.md) · [Migration Guide](docs/MIGRATION_GUIDE.md) · [Performance Benchmarks](docs/PERFORMANCE_BENCHMARKS.md)

---

## Contributing, Issues & Community

We welcome frontend engineers, game-engine/AI developers, designers, 2D/pixel artists, sound designers, writers, QA testers, and performance engineers.

- Read [CONTRIBUTING.md](CONTRIBUTING.md) before opening a pull request.
- Follow our [Code of Conduct](CODE_OF_CONDUCT.md).
- Need help or have ideas? See [SUPPORT.md](SUPPORT.md).
- Found a bug or performance regression? Open an issue at [GitHub Issues](https://github.com/ar-pathak/TERRA-COLONY/issues) using our structured templates.
- Security concerns: See [SECURITY.md](SECURITY.md) (do not disclose exploitable bugs publicly).

---

## Roadmap & Release History

- **Roadmap:** [ROADMAP.md](ROADMAP.md)
- **Changelog:** [CHANGELOG.md](CHANGELOG.md) (tracks internal development milestones `Phase 1` through `2b61714`; no formal SemVer tags have been published yet)

---

## Assets, Licensing & Credits

- **Source Code:** Licensed under the **[MIT License](LICENSE)** — Copyright (c) 2026 Arsan Pathak.
- **Documentation:** Licensed under **[CC BY 4.0](LICENSE-DOCS)** (Creative Commons Attribution 4.0 International).
- **Art, Audio & Fonts:** All active game visuals and Web Audio synthesis are original first-party procedural assets; UI icons come from `lucide-react` (ISC). **No external third-party sprite or audio packs are bundled.**
- **Full Attribution & Dependency Audit:** [ASSET_LICENSES.md](ASSET_LICENSES.md) · [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) · [AUTHORS.md](AUTHORS.md) · [CITATION.cff](CITATION.cff).
