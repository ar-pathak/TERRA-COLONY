# Combat, Fortifications & Warfare

- **Main Files:** `src/config/factions.ts`, `src/config/combatBalance.ts`, `src/config/fortifications.ts`, `src/game/systems/CombatSystem.ts`, `src/game/systems/FormationSystem.ts`, `src/game/systems/DefenceSystem.ts`, `src/game/systems/SiegeSystem.ts`, `src/game/systems/ReinforcementSystem.ts`, `src/game/systems/BattlefieldRemainsSystem.ts`

## Unit Roster (`12` Types in `UnitType`)

- **Economy & Support:** `worker`, `scout`, `medic` (*Honeypot Medic* — heals + cleanses burn/web)
- **Hero:** `commander` (*Colony Senapati* — `Q` Mandible Strike cone, `E` War Cry aura, `30s` respawn)
- **Core & Specialist Combat:** `soldier`, `archer`, `tank`, `assassin`, `spitter` (*Acid Spitter* — armor shred), `royal_guard` (Queen Lv.3 heavy tank), `bomber` (*Exploding Bomber Ant* — smart wall/cluster detonation + acid puddle), `siege_beetle` (anti-structure)

## Formations, Flanking & Morale

- **`FormationSystem.ts`:** Supports **7 persistent formations** (`column`, `escort`, `siege`, `scattered`, `line`, `defensive`, `wedge`) with cohesion percentage and automatic leader failover if the lead unit dies.
- **Directional Flanking (`CombatSystem.ts`):** Computes real attack vector vs. target facing direction (`dot(attackerDir, targetForward)`) so rear and side strikes deal bonus damage over frontal hits.
- **Morale:** Shifts during combat, Commander loss (`-10%` attack speed), and siege pressure.

## Fortifications & Defence (`fortifications.ts`, `DefenceSystem.ts`)

- **Walls & Gates:** 9 wall tiers (`soil_wall`, `reinforced_soil_wall`, `wooden_wall`, `stone_wall`, `reinforced_stone_wall`, `root_wall`, `thorn_wall`, `resin_wall`, `heavy_wall`) + 2 gates (`wall_gate`, `reinforced_gate`, friendly pass-through) with **4-bit cardinal auto-tiling masks** (`N=1, E=2, S=4, W=8`). Hold `Shift` to chain-build.
- **Wall Equipment Modules:** 6 mountable attachments (`thorn_launcher` and 5 companion modules in `WALL_EQUIPMENT_CATALOG`).
- **Traps:** `Trap.ts` (Spike, Slowdown, Damage) + Spider-deployed `WebTrap.ts`.
- **Siege & Relief:** `SiegeSystem.ts` tracks active sieges on outposts/HQs and supply-cut starvation; `ReinforcementSystem.ts` dispatches real physical relief squads.
- **Battlefield Remains:** Fallen units and intercepted convoys drop finite decaying biomass (`BattlefieldRemainsSystem.ts`) scavengeable for Protein-rich Food.
