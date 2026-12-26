# Release Process

Follow this 13-step checklist to publish a verified open-source release of **TERRA COLONY**. Do **not** push tags or publish releases automatically without maintainer verification.

## 13-Step Release Checklist

1. **Verify `main` Branch:** Confirm working tree is clean (`git status`) and synced with `origin/main`.
2. **Run Automated Tests:** Execute `tests/v5-systems.test.ts` (all tests must pass). See [TESTING_GUIDE.md](TESTING_GUIDE.md).
3. **Run Linter:** `npm run lint` must exit `0` with **0 warnings and 0 errors**.
4. **Run Production Build:** `npm run build` (`tsc -b && vite build`) must succeed cleanly.
5. **Test Production Preview:** Run `npm run preview` and verify the manual checklist (`1280×720` and `735×610`, 0 console errors, stress-test FPS via `Ops`).
6. **Verify Save Migrations:** Test loading a save from the previous schema (`v4`/`v5` fixtures + current `v6` slot) and confirm `Continue` works after page reload.
7. **Review Dependencies & Licensing:** Re-check `package-lock.json` SPDX licenses and update [`THIRD_PARTY_NOTICES.md`](../THIRD_PARTY_NOTICES.md) and [`ASSET_LICENSES.md`](../ASSET_LICENSES.md) if anything changed.
8. **Update `CHANGELOG.md`:** Move `[Unreleased]` entries under a dated `[X.Y.Z] - YYYY-MM-DD` heading.
9. **Update Version:** Bump `"version"` in `package.json` (and `package-lock.json` via `npm version --no-git-tag-version X.Y.Z`).
10. **Create Release Tag:** Commit version/changelog changes, then tag: `git tag -a vX.Y.Z -m "Release vX.Y.Z"`.
11. **Publish GitHub Release:** Wait for `.github/workflows/release-validation.yml` to pass on the tag, then draft and publish the GitHub Release using the template below.
12. **Verify Vercel Deployment:** Confirm live production URL serves HTTP 200 for `/`, `/assets/*`, and `/asset-manifest.json`, with working `New Game → Save → Reload → Continue`.
13. **Publish Release Notes:** Announce in GitHub Discussions (once enabled) / repository release notes.

---

## GitHub Release Notes Template

```markdown
## TERRA COLONY vX.Y.Z — [Short Release Title]

### Highlights
- One-line summary of the biggest player/developer win.

### New Features
- ...

### Improvements
- ...

### Bug Fixes
- ...

### Breaking Changes
- None (or list exact impact & migration path).

### Save Compatibility
- Schema version: `v6` (compatible with migrated `v4`/`v5` saves).

### Known Issues
- ...

### Contributors
- `@handle`

### Asset & License Credits
- Code: MIT (`LICENSE`) · Docs: CC BY 4.0 (`LICENSE-DOCS`) · Assets: `ASSET_LICENSES.md`
```
