# TERRA COLONY — UI/UX Design Specification

## 1. Screen Architecture

- **Main Menu (`MainMenu.tsx`)**: Full-viewport animated atmospheric canvas backdrop (live drifting spores & colony silhouette) + TERRA COLONY crest, *The Myrmid Chronicle* intro blurb, `Continue`, `New Game` (Campaign / Sandbox, Difficulty, Seed), `Load Game` (3 slots + Autosave), `Lore Archive`, `Settings`, and `Credits`.
- **In-Game HUD (`GameHUD.tsx`)**:
  - **Top Bar (`ResourceBar.tsx`)**: Food (+net rate + Energy/Protein dual micro-bar), Material, Water, Population, Territory Outposts, Idle Worker (`Tab`), 4-Colony Queen status pips, Weather + forecast, Elapsed Clock, Difficulty pill, FPS readout, `Nest`, `Tech`, `Save`, `Focus HQ`, `All Army`, `Pause`, `Menu`, `Settings`, `Mute`, `Help`.
  - **Left Column**: `CommanderHUD` (HP, `Q`/`E`, `Follow Cam`, `G`/`H`/`J`), `CampaignTracker` (active chapter objective + lore relic counter), and collapsible `Ops` (`OutpostConvoyPanel`: Outposts, Convoys, Diplomacy, Alerts/Notifications, Profiler).
  - **Right Column**: `QueenWidget` (Level, Hunger %, Eggs, Evolution badge, Worker Priority selector, Upgrade `L`).
  - **Bottom Dock**: `SelectionInspector` (Unit/Multi/Building/Resource + Wall Equipment + Scout Role + Delete confirmation), `ActionPanel` (`Build B` / `BuildMenu` / Hatching / Tactical Orders / 7 Formations + Cohesion %), and corner `Minimap` (`Radar` + `Map M`).
- **Modals**: `TacticalMapModal`, `TechPanel`, `UndergroundModal`, `QueenEvolutionModal`, `SaveLoadModal`, `SettingsModal`, `LoreChoiceModal`, `NotificationDrawer`, `HelpModal`, `VictoryModal`.

## 2. UX & Accessibility Guarantees

- **Desktop-first RTS + responsive compact mode (`735×610`)**: Secondary labels collapse progressively (`hidden sm/md/lg/xl`) so zero horizontal clipping occurs.
- **Reduced Motion**: Setting disables pulsing banners, firefly drift, rain streaks, and shimmer overlays while keeping crisp status readability.
- **Destructive Action Safety**: Demolishing structures and deleting save slots require explicit confirmation.
- **Color-Independent Signals**: Every alert, supply route, and outpost badge pairs hue with icon + text label + stroke pattern.
- **Zero Non-Functional Buttons**: Every visible button triggers real simulation, audio, persistence, or navigation logic.
