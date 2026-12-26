# Testing & QA Guide

## 1. Automated Verification Commands

### Lint (`oxlint`)
```bash
npm run lint
```
Expected: **0 warnings and 0 errors** (`92` files, `116` rules).

### Type-Check & Production Build
```bash
npm run build
```
Runs `tsc -b && vite build` and outputs chunk-split assets to `dist/`.

### Unit & Integration Tests (`tests/v5-systems.test.ts`)
`package.json` does not currently expose a `"test"` script. Bundle the test file via Vite SSR and run with Node's native test runner:

**POSIX (bash / zsh):**
```bash
node --input-type=module -e "import { build } from 'vite'; await build({ build: { ssr: 'tests/v5-systems.test.ts', outDir: '.test-dist', rollupOptions: { output: { entryFileNames: 'test.mjs' } } }, logLevel: 'silent' });" && node --test .test-dist/test.mjs && rm -rf .test-dist
```

**Windows PowerShell 5.1:**
```powershell
node --input-type=module -e "import { build } from 'vite'; await build({ build: { ssr: 'tests/v5-systems.test.ts', outDir: '.test-dist', rollupOptions: { output: { entryFileNames: 'test.mjs' } } }, logLevel: 'silent' });"; if ($LASTEXITCODE -eq 0) { node --test .test-dist/test.mjs; $tc=$LASTEXITCODE; Remove-Item -Recurse -Force .test-dist -ErrorAction SilentlyContinue; exit $tc }
```

### Currently Covered Tests (`11 / 11`)

1. `OutpostAutonomySystem` worker allocation & threat defense shift
2. `TerritoryFlag` inventory caps, subtypes, and exact reservation accounting
3. `ConvoySystem` real cargo withdrawal, single delivery, and loot drop on death
4. `FactionDiplomacySystem` hostility, convoy interception, and ceasefire reset
5. `FormationSystem` 7 formations, cohesion, and automatic leader failover
6. `CombatSystem` directional flanking bonuses (rear/side vs. front)
7. `SiegeSystem` & `ReinforcementSystem` siege onset, supply-cut drain, relief
8. `WorldSimulationScheduler` viewport-distance tiering & `dt` conservation
9. `SaveLoadSystem` `v4 → v6` migration and duplicate/orphan sanitization
10. `CampaignSystem` chapters, Lore Relic discovery, choices, ending resolution
11. `RaiderSystem` physical roaming scavenger squads & remains drop on defeat

## 2. Manual Browser QA Checklist (`npm run build && npm run preview`)

Test at both **`1280×720`** and **`735×610`**:

- [ ] Zero console errors and zero HTTP >= 400 asset failures.
- [ ] Main Menu opens cleanly; `New Game` shows Campaign/Sandbox, Difficulty, Seed.
- [ ] `Found the Colony` launches HUD (`CampaignTracker`, `Commander`, `Queen`, `Ops`, `Bell`, `Save`, `Settings`, `Menu`).
- [ ] Build Menu (`B`) opens all 7 tabs cleanly; `Walls/Traps` shows all 14 entries without clipping.
- [ ] `Save` modal shows 4 slots; saving to `Slot 1` → `Menu` shows `Continue (Slot 1 · ...)` and reloads cleanly.
- [ ] `Settings` 4 audio sliders, Mute, and `Reduced Motion` toggle cleanly.
- [ ] `735×610`: `Save`, `Settings`, `Menu` remain visible; zero horizontal overflow.
- [ ] `Ops → Diplo` Profiler stress tests (`100u`, `250u`, `500u`) run smoothly (note Weather!).
- [ ] Underground Nest (`` ` ``) and Tactical Map (`M`) open cleanly and lock surface hotkeys.

> **Known Testing Gap:** There is not yet an automated Playwright E2E CI suite; browser QA is run manually / via playtest checklist.
