# Frequently Asked Questions (FAQ)

### Players

**Why does audio stay silent right after loading?**
Browsers block Web Audio until the first click or key press (`soundManager.unlock()`). Click anywhere or press **New Game**, and check the top-bar Mute icon and **Settings** sliders.

**Where are my saves stored? Do I need an account?**
No account is required. Saves live locally in your browser's **IndexedDB** (`terra_colony_db`, store `saves`) with `localStorage` fallback across 4 slots (`autosave`, `slot_1`–`slot_3`), plus JSON Export/Import. Switching port or browser profile uses separate storage.

**My Commander died — did I lose?**
No! Only losing your **Queen's Chamber** ends the match in Defeat. Your Commander respawns in `30s` at the Queen's Chamber.

**Why did Queen egg laying slow down or stop?**
Check two meters in `QueenWidget`: **Protein** (`< 20%` slows eggs by `-35%` — fight/hunt enemies or bosses for Protein) and **Hunger** (`< 25%` halts laying if Food reaches `0`).

**Are there multiple ways to win?**
Yes: **Military** (destroy all 3 enemy Queens), **Territorial** (hold 6+ Outposts for 90s), or **Economic** (Queen Lv.5 + `1500F / 1200M / 1000W` for 30s).

### Developers & Contributors

**Why is `package.json` version `0.0.0`?**
TERRA COLONY is still pre-1.0 with no published Git release tags yet. Historical tags like `v5.0` refer to internal development milestones, not published SemVer releases.

**Is the game *The Myrm Chronicle* or *The Myrmid Chronicle*?**
The shipped source code (`src/config/storyData.ts`, `MainMenu.tsx`, `STORY_BIBLE.md`) uses **`The Myrmid Chronicle`**.

**How do I run tests without a `"test"` npm script?**
See [TESTING_GUIDE.md](TESTING_GUIDE.md) for the exact Vite SSR + `node --test` command.

**Why don't I see external PNG sprite sheets or MP3s?**
All active visuals and audio are original procedural Canvas/Web Audio synthesis for offline reliability and clean licensing. External CC0/CC BY assets can be added later through `AssetRegistry.ts` and `public/asset-manifest.json`.
