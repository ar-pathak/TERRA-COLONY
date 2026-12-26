# Development Setup

Detailed environment setup for contributors working on **TERRA COLONY**.

## 1. Recommended Tooling

- **Node.js:** Tested on `v26.14.0` (needed for built-in `node --test` and Vite `8.4.5`).
- **Editor:** VS Code or any TypeScript-aware editor with EditorConfig support (respects [`.editorconfig`](../.editorconfig) and [`.gitattributes`](../.gitattributes) LF line endings).
- **Recommended VS Code Extensions:** Oxlint extension, Tailwind CSS IntelliSense.

## 2. Repository Setup

```bash
git clone https://github.com/<your-username>/TERRA-COLONY.git
cd TERRA-COLONY
git remote add upstream https://github.com/ar-pathak/TERRA-COLONY.git
npm ci
```

Use `npm ci` when reproducing CI behavior cleanly from `package-lock.json`.

## 3. Daily Commands (`package.json`)

```bash
npm run dev      # Vite dev server with HMR
npm run lint     # Oxlint across all TS/TSX files (must be 0 warnings, 0 errors)
npm run build    # Type-check (tsc -b) + production bundle into dist/
npm run preview  # Serve dist/ locally for production QA / FPS checks
```

### Windows PowerShell Note

On Windows PowerShell 5.1, use `npm.cmd` / `npx.cmd` if script execution policies block `.ps1` shims, and chain commands with `;` rather than `&&`:

```powershell
npm.cmd run build; if ($LASTEXITCODE -eq 0) { npm.cmd run lint }
```

## 4. Running Automated Tests

`package.json` currently has no `"test"` script. Bundle and execute [`tests/v5-systems.test.ts`](../tests/v5-systems.test.ts) with Vite SSR + Node:

```bash
node --input-type=module -e "import { build } from 'vite'; await build({ build: { ssr: 'tests/v5-systems.test.ts', outDir: '.test-dist', rollupOptions: { output: { entryFileNames: 'test.mjs' } } }, logLevel: 'silent' });"
node --test .test-dist/test.mjs
```

See [TESTING_GUIDE.md](TESTING_GUIDE.md) for cleanup commands and manual QA scenarios.

## 5. Production Preview vs. Dev Mode

Always benchmark FPS and test release behavior using **`npm run build && npm run preview`**, **not** `npm run dev`. React dev mode and Vite HMR overhead depress FPS noticeably compared to the chunk-split production bundle (`phaser`, `vendor-ui`, `index`).

## 6. Common Troubleshooting

| Symptom | Cause / Fix |
| --- | --- |
| `LF will be replaced by CRLF` warnings | `.gitattributes` enforces LF. Run `git config core.autocrlf false` locally if desired. |
| Audio silent on load | Browser autoplay policy unlocks `AudioContext` on the first user click/key event (`soundManager.unlock()`). |
| Saves missing after switching port/origin | `IndexedDB` and `localStorage` are scoped by origin (`localhost:5173` vs `localhost:4173`). |
| TypeScript check passes in editor, fails in `build` | Always run `npm run build` (`tsc -b`) to validate `tsconfig.app.json` and `tsconfig.node.json` project references. |
| Stale chunk or blank screen after pull | Re-run `npm install`, hard-refresh browser, and inspect Console/Network tabs. |
