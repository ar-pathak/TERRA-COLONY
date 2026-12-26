# System Diagrams

Visual architecture diagrams matching the actual codebase at commit `2b61714`.

## 1. High-Level Decoupled Architecture

```mermaid
flowchart TB
  subgraph Browser["Browser Runtime"]
    Index["index.html / src/main.tsx"] --> App["src/App.tsx"]
    App --> PhaserHost["createPhaserGame.ts (Phaser.AUTO)"]
    App --> HUD["GameHUD.tsx + 19 HUD Components"]
    Store["useGameStore (Zustand)"] <--> HUD
  end

  subgraph EngineLayer["Phaser Scene & Engine"]
    PhaserHost --> Scene["MainScene.ts"]
    Scene -->|"10 Hz HUD snapshot"| Store
    HUD -->|"GameCommandAPI"| Scene
    Scene --> Engine["GameEngine.ts"]
    Scene --> Audio["soundManager (Web Audio 4-ch)"]
    Scene --> Textures["textures / extended / food / fortification / microWorld"]
  end

  subgraph SimLayer["Headless Simulation"]
    Configs["src/config/* (12 files)"] --> Engine
    Engine --> Systems["src/game/systems/* (35 systems)"]
    Engine --> Entities["src/game/entities/* (9 classes)"]
    Systems --> Save["SaveLoadSystem (IndexedDB v6 / localStorage)"]
  end
```

## 2. Core Match Loop (`GameEngine.step`)

```mermaid
flowchart LR
  Start["Fixed-step dt (<= 0.05s)"] --> Weather["Weather, WorldEvents & Ecosystem"]
  Weather --> Spatial["Rebuild SpatialHash + Path Grid"]
  Spatial --> Economy["Resource 4-State Regen, Queen, Tech, Underground"]
  Economy --> Living["OutpostAutonomy, Convoys, Diplomacy, StrategicAI"]
  Living --> Combat["Scheduler Tiers, Unit AI, Projectiles, Collisions"]
  Combat --> AI["ColonyAI (3 rivals) + Raiders + Campaign"]
  AI --> Fog["FogOfWar (5 Hz dirty-checked)"]
  Fog --> Victory["evaluateVictoryConditions -> finalizeMatch"]
```

## 3. Physical Convoy Lifecycle

```mermaid
stateDiagram-v2
  [*] --> Requested: Deficit detected (LogisticsSystem)
  Requested --> Dispatched: Withdraw real cargo from source flag
  Dispatched --> InTransit: Carrier + Escorts follow route
  InTransit --> Delivered: Reaches target (settled = true, deposit once)
  InTransit --> Intercepted: Carriers killed (settled = true)
  Intercepted --> RemainsDrop: Cargo converted to BattlefieldRemains
  Delivered --> [*]
  RemainsDrop --> [*]
```
