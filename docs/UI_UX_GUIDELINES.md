# UI & UX Guidelines

- **Main Files:** `src/index.css`, `src/components/hud/*`, [UI_UX_DESIGN.md](../UI_UX_DESIGN.md) (root original)

## Visual Theme & Layout Principles

- **Color Identity:** Dark earth-charcoal HUD panels (`hud-panel`) with warm amber borders, high-contrast cream typography (`#f2ead8`), semantic accent colors (gold = Commander/Food, lime = Acid/Tech, sky = Water/Outposts, rose = Protein/Alerts).
- **Zero-Blur Modals:** Use crisp semi-opaque dark backdrops instead of heavy full-screen `backdrop-blur` filters to protect integrated-GPU frame rates.
- **Viewport Discipline:** Every HUD view must render with **zero horizontal overflow** and **zero clipped critical buttons** at both:
  - Desktop baseline: **`1280×720`**
  - Narrow viewport: **`735×610`**
- **Flex Safety:** `GameHUD` pins `<header>` and `<footer>` with `shrink-0`, while the middle panel stack uses `min-h-0 flex-1 overflow-hidden` so expanding `Ops` never pushes the footer below `720px`.

## Essential UX Safeguards

- **Destructive Action Confirm:** Demolishing structures requires a confirmation step (`Confirm?` in `SelectionInspector.tsx`).
- **Always-Accessible Utility Controls:** `Save`, `Settings`, `Menu`, `Pause`, `Mute`, and `Help` must remain visible at narrow widths (`735×610`).
- **Modal Hotkey Locking:** Opening any full-screen modal locks surface RTS hotkeys (except `Esc` / toggle key).
- **Reduced Motion:** Honor `settings.reducedMotion` from `useGameStore` for pulse/ambient animations.
- **Boot Readiness:** Keep the instant loading spinner in `App.tsx` visible until `ready === true` so users never see a blank canvas frame.
