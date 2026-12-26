# Getting Started with TERRA COLONY

Get **TERRA COLONY: The Myrmid Chronicle** running locally and play your first match in under 3 minutes.

## 1. Prerequisites

- **Node.js** (tested on `v26.14.0`; current Node LTS recommended)
- **npm** (bundled with Node.js)
- **Git**
- A modern desktop browser with **WebGL** and **IndexedDB** enabled

## 2. Clone, Install & Run

```bash
git clone https://github.com/ar-pathak/TERRA-COLONY.git
cd TERRA-COLONY
npm install
npm run dev
```

Open the local URL printed by Vite (default `http://localhost:5173`).

## 3. Starting Your First Match

1. Wait briefly for the boot loading indicator to finish generating procedural textures and initial terrain chunks.
2. On the **Main Menu**, click **New Game**.
3. Choose:
   - **Mode:** `Campaign` (*The Myrmid Chronicle*, Prologue + Ch. I–V) or `Sandbox`
   - **Difficulty:** `Easy`, `Normal`, or `Hard`
   - **World Seed:** Keep the default (`4207`), enter a custom integer, or click randomize
4. Click **Found the Colony**.

## 4. Essential First-Minute Controls

- **Move Commander:** `W A S D`
- **Pan / Zoom Camera:** Arrow keys or middle-mouse drag; scroll wheel to zoom (`0.35×` to `1.8×`); press `C` to toggle Commander follow camera
- **Select / Command:** Left-click or drag-box to select; right-click ground to move, resource nodes to gather, or enemies to attack
- **Abilities:** `Q` (Mandible Strike), `E` (War Cry), `G`/`H`/`J` (Follow / Hold / Charge squad orders)
- **Build Menu:** `B` (Economy, Military, Research, Defence, Walls/Traps, Infra, Outposts)
- **Full World Map:** `M` (left-click jumps camera; right-click orders selected units)
- **Underground Nest:** `` ` `` (Backtick) or `Backspace`, or click **Nest** in the top-right bar
- **Save Game:** Click the **Save** icon in the top-right bar (`slot_1`–`slot_3` or `autosave`)

For the full hotkey and mechanics reference, see [GAMEPLAY_GUIDE.md](GAMEPLAY_GUIDE.md).
