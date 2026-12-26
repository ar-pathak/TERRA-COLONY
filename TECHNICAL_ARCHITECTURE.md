# TERRA COLONY — Technical Architecture

## 1. Layered Separation

```
React 19 + Tailwind HUD (src/components/hud/)
        ▲  throttled 10 Hz snapshots
Zustand Store (src/store/gameStore.ts)
        ▲  pushHUDState()            ▼  GameCommandAPI
Phaser 4 Scene (src/game/scenes/MainScene.ts)
        │  fixed-dt clamped step (<= 0.05s)
Pure TypeScript Simulation (src/game/GameEngine.ts)
   ├── World: MapManager, BiomeSystem, FogOfWarSystem, WeatherSystem, WorldEventSystem
   ├── Colony: ResourceSystem, QueenSystem, UndergroundSystem, TechSystem, BuildingSystem
   ├── Living World: OutpostAutonomySystem, TerritorySystem, LogisticsSystem, ConvoySystem
   ├── Warfare: CombatSystem, FormationSystem, DefenceSystem, SiegeSystem, ReinforcementSystem
   ├── AI & Story: ColonyAI, StrategicAIController, FactionDiplomacySystem, CampaignSystem, RaiderSystem, ScoutIntelSystem
   ├── Infrastructure: SpatialHash, PathfindingSystem, WorldSimulationScheduler, PerformanceProfiler
   └── Persistence & Assets: SaveLoadSystem (IndexedDB v6 + localStorage fallback), AssetRegistry, soundManager
```

## 2. Performance & Memory Design

- **Chunk Streaming**: `8×8 = 64` chunks lazily generated to `512×512` canvases with an LRU cap of `24` resident GPU textures (`drainEvictedKeys()` destroys off-budget Phaser textures).
- **Spatial Partitioning**: Uniform `256px` `SpatialHash` rebuilt once per tick for units and web traps.
- **Viewport Culling**: Every sprite, drop shadow, pheromone breadcrumb, remains marker, HP bar, and selection ring skips draw calls outside `worldView + cullPad`.
- **O(1) Lookups & Zero Churn**: `buildingById` Map replaces linear `find()` inside loops; in-place array compaction replaces `.map().filter()` on particles/trails.
- **3-Tier Simulation Scheduler**: Active (`Tier 1`, every tick), Reduced (`Tier 2`, every 3 ticks), Abstract (`Tier 3`, every 6 ticks), conserving exact accumulated `dt`.
- **Vite Bundle Splitting**: `phaser` (`~1.5 MB`), `vendor-ui` (`~241 kB`), and `index` (`~460 kB`) separated into independent cached chunks.
