# Third-Party Notices & Dependency License Audit

**Audit Source:** Verified directly from [`package.json`](package.json) and [`package-lock.json`](package-lock.json) on **2026-12-26** (`129` total locked packages, `14` direct dependencies/devDependencies).

> **Disclaimer:** This inventory reports SPDX license identifiers declared by each package in `package-lock.json`. It is provided for transparency and attribution, **not** as formal legal advice. Maintainers and commercial redistributors should perform their own legal review before shipping derivative products.

---

## 1. Lockfile License Summary (`129` packages)

| SPDX License | Package Count | Classification |
| --- | ---: | --- |
| `MIT` | 89 | Permissive |
| `Apache-2.0` | 23 | Permissive (with patent grant) |
| `MPL-2.0` | 12 | Weak file-level copyleft (`lightningcss` build-time CSS minifier + platform binaries; unmodified) |
| `ISC` | 2 | Permissive |
| `0BSD` | 1 | Permissive |
| `BSD-3-Clause` | 1 | Permissive |
| `BlueOak-1.0.0` | 1 | Permissive modern license |
| **Unknown / Unlicensed** | **0** | None detected |
| **Strong Copyleft (`GPL`/`AGPL`/`SSPL`)** | **0** | None detected |

---

## 2. Direct Dependencies (`package.json`)

| Package | Declared Range | Lockfile Version | Scope | License |
| --- | --- | --- | --- | --- |
| `@tailwindcss/vite` | `^4.3.5` | `4.3.5` | Runtime/Build | `MIT` |
| `lucide-react` | `^1.95.0` | `1.95.0` | Runtime | `ISC` |
| `phaser` | `^4.3.0` | `4.3.0` | Runtime | `MIT` |
| `react` | `^19.3.1` | `19.3.1` | Runtime | `MIT` |
| `react-dom` | `^19.3.1` | `19.3.1` | Runtime | `MIT` |
| `tailwindcss` | `^4.3.5` | `4.3.5` | Runtime/Build | `MIT` |
| `zustand` | `^5.1.1` | `5.1.1` | Runtime | `MIT` |
| `@types/node` | `^26.6.12` | `26.6.12` | Dev | `MIT` |
| `@types/react` | `^19.3.4` | `19.3.4` | Dev | `MIT` |
| `@types/react-dom` | `^19.3.0` | `19.3.0` | Dev | `MIT` |
| `@vitejs/plugin-react` | `^6.3.1` | `6.4.0` | Dev | `MIT` |
| `oxlint` | `^1.98.0` | `1.99.0` | Dev | `MIT` |
| `typescript` | `~7.1.2` | `7.1.2` | Dev | `Apache-2.0` |
| `vite` | `^8.4.5` | `8.4.5` | Dev | `MIT` |

---

## 3. Notable Non-MIT Transitive Dependencies

### `MPL-2.0` — `lightningcss` (`1.33.0`)
Pulled transitively by `@tailwindcss/vite` (`tailwindcss`). Includes `lightningcss` and 11 platform-specific prebuilt binaries (`lightningcss-{android,darwin,freebsd,linux,win32}-*`). **Unmodified** build-time dependency; if you modify `lightningcss` source files directly, MPL-2.0 requires sharing those file modifications.

### `Apache-2.0` — `typescript` (`7.1.2`) & `@typescript/typescript-*`
Compiler toolchain packages (`devDependencies`), used during `tsc -b`. Retain Apache-2.0 notices when redistributing the compiler binaries.

### `ISC`
- `lucide-react` (`1.95.0`) — UI icon components bundled into production output (`vendor-ui`).
- `picocolors` (`1.1.1`) — CLI color helper (build-time).

### `BSD-3-Clause`
- `source-map-js` (`1.3.0`) — Source-map utility (build-time).

### `0BSD`
- `@tailwindcss/oxide-wasm32-wasi/node_modules/tslib` (`2.8.1`) — TypeScript runtime helper inside Tailwind's optional WASM subpackage.

### `BlueOak-1.0.0`
- `graceful-fs` (`4.2.12`) — Filesystem reliability helper (build-time). Permissive license (`https://blueoakcouncil.org/license/1.0.0`).

---

## 4. Re-Running This Audit

After adding or updating packages in `package.json`, re-check SPDX metadata directly against `package-lock.json`:

```bash
node --input-type=module -e "import fs from 'node:fs'; const lock = JSON.parse(fs.readFileSync('package-lock.json','utf8')); const counts = {}; for (const [k,v] of Object.entries(lock.packages||{})) { if (!k) continue; const l = v.license || 'UNKNOWN'; counts[l] = (counts[l]||0)+1; } console.log(counts);"
```

Full license texts for installed npm packages remain inside their respective `node_modules/<package>/LICENSE*` files.
