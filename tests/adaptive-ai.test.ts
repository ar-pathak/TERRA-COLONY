import assert from 'node:assert/strict';
import test from 'node:test';

import { Building } from '../src/game/entities/Building';
import { Trap } from '../src/game/entities/Trap';
import { Unit } from '../src/game/entities/Unit';
import { BuildingSystem } from '../src/game/systems/BuildingSystem';
import { ColonyAI } from '../src/game/systems/ColonyAI';
import { ColonyDefenseAnalyzer } from '../src/game/systems/ColonyDefenseAnalyzer';
import { PathfindingSystem } from '../src/game/systems/PathfindingSystem';
import { ResourceSystem } from '../src/game/systems/ResourceSystem';
import type { GameEventBus } from '../src/types/game';

const noopEvents: GameEventBus = {
  onFloatingText: () => {},
  onHitEffect: () => {},
  onSound: () => {},
  onRaidAlert: () => {},
  onMinimapPing: () => {},
};

let seq = 1000;
const nextId = () => seq++;

function buildSquareWallRing(
  factionId: 'black_ants',
  cx: number,
  cy: number,
  halfSpan: number,
  wallType: 'soil_wall' | 'stone_wall' | 'heavy_wall',
  skipFn?: (x: number, y: number) => boolean,
): Building[] {
  const walls: Building[] = [];
  const step = 38;
  for (let x = cx - halfSpan; x <= cx + halfSpan; x += step) {
    if (!skipFn?.(x, cy - halfSpan)) walls.push(new Building(nextId(), factionId, wallType, x, cy - halfSpan, true));
    if (!skipFn?.(x, cy + halfSpan)) walls.push(new Building(nextId(), factionId, wallType, x, cy + halfSpan, true));
  }
  for (let y = cy - halfSpan + step; y <= cy + halfSpan - step; y += step) {
    if (!skipFn?.(cx - halfSpan, y)) walls.push(new Building(nextId(), factionId, wallType, cx - halfSpan, y, true));
    if (!skipFn?.(cx + halfSpan, y)) walls.push(new Building(nextId(), factionId, wallType, cx + halfSpan, y, true));
  }
  return walls;
}

test('ColonyDefenseAnalyzer caches layout and updates only on invalidation events', () => {
  const analyzer = new ColonyDefenseAnalyzer();
  const hq = new Building(nextId(), 'black_ants', 'hq', 1600, 1600, true);
  const w1 = new Building(nextId(), 'black_ants', 'soil_wall', 1600, 1440, true);
  const buildings = [hq, w1];

  const snap1 = analyzer.getSnapshot('black_ants', buildings, [], [], [], 10);
  const snap2 = analyzer.getSnapshot('black_ants', buildings, [], [], [], 11);
  assert.ok(snap1);
  assert.equal(snap1, snap2, 'clean cache must reuse identical snapshot reference');

  analyzer.markDirty('black_ants');
  const snap3 = analyzer.getSnapshot('black_ants', buildings, [], [], [], 12);
  assert.ok(snap3);
  assert.notEqual(snap1, snap3, 'dirty mark must trigger recomputation');
  assert.ok(snap3.version > snap1.version);
});

test('ColonyDefenseAnalyzer prefers an accessible opening over breaching solid walls', () => {
  const analyzer = new ColonyDefenseAnalyzer();
  const pf = new PathfindingSystem(120, 120, 32);
  const hq = new Building(nextId(), 'black_ants', 'hq', 1600, 1600, true);
  // Leave a wide open doorway along the North edge (around x = 1600, y = 1448)
  const walls = buildSquareWallRing('black_ants', 1600, 1600, 152, 'stone_wall', (x, y) => y < 1460 && Math.abs(x - 1600) <= 50);
  const buildings = [hq, ...walls];
  pf.rebuildGrid(buildings);

  const squad = [
    new Unit(nextId(), 'termites', 'soldier', 1600, 1260),
    new Unit(nextId(), 'termites', 'soldier', 1625, 1260),
    new Unit(nextId(), 'termites', 'soldier', 1575, 1260),
  ];

  const snap = analyzer.getSnapshot('black_ants', buildings, [], [], [], 20)!;
  const plan = analyzer.selectEntryPlan(snap, squad, pf, 'normal');
  assert.equal(plan.kind, 'opening', 'AI must choose the open gap instead of attacking walls');
  assert.equal(plan.breachWallIds.length, 0, 'no wall segments should be targeted when an opening exists');
});

test('ColonyDefenseAnalyzer picks minimum breach targeting weakest unprotected wall over heavy trapped wall', () => {
  const analyzer = new ColonyDefenseAnalyzer();
  const pf = new PathfindingSystem(120, 120, 32);
  const hq = new Building(nextId(), 'black_ants', 'hq', 1600, 1600, true);
  // Sealed heavy stone perimeter EXCEPT one weak low-HP soil wall on the West side
  const walls = buildSquareWallRing('black_ants', 1600, 1600, 152, 'heavy_wall', (x, y) => x < 1460 && Math.abs(y - 1600) < 20);
  const weakWall = new Building(nextId(), 'black_ants', 'soil_wall', 1448, 1600, true);
  weakWall.hp = Math.round(weakWall.maxHp * 0.3);
  const turret = new Building(nextId(), 'black_ants', 'spitter_mound', 1680, 1600, true); // Covers East wall
  const trap = new Trap(nextId(), 'black_ants', 'spike_trap', 1780, 1600);
  const buildings = [hq, weakWall, turret, ...walls];
  pf.rebuildGrid(buildings);

  const squad = [
    new Unit(nextId(), 'red_fire_ants', 'soldier', 1600, 1250),
    new Unit(nextId(), 'red_fire_ants', 'siege_beetle', 1630, 1250),
    new Unit(nextId(), 'red_fire_ants', 'soldier', 1570, 1250),
  ];

  const snap = analyzer.getSnapshot('black_ants', buildings, [], [trap], [], 30)!;
  const plan = analyzer.selectEntryPlan(snap, squad, pf, 'normal');
  assert.equal(plan.kind, 'breach');
  assert.ok(plan.breachWallIds.length >= 1 && plan.breachWallIds.length <= 2, 'must only target minimal 1-2 wall segments');
  assert.equal(plan.breachWallIds[0], weakWall.id, 'must select the weak unguarded soil wall over heavy/turret-covered walls');
});

test('PathfindingSystem.findTacticalPath routes around high-penalty traps and reports crossed breach wall tiles', () => {
  const pf = new PathfindingSystem(60, 60, 32);
  const wTop = new Building(nextId(), 'black_ants', 'stone_wall', 800, 600, true);
  const wBot = new Building(nextId(), 'black_ants', 'stone_wall', 800, 720, true);
  pf.rebuildGrid([wTop, wBot]);

  // Gap at y = 660 is clear, but put a massive trap penalty at (800, 660) — path should bend away
  const openRoute = pf.findTacticalPath(650, 660, 950, 660, {
    penaltyAt: (tx, ty) => {
      const wx = (tx + 0.5) * 32;
      const wy = (ty + 0.5) * 32;
      return Math.hypot(wx - 800, wy - 660) < 48 ? 500 : 0;
    },
  });
  assert.equal(openRoute.reachedGoal, true);
  assert.equal(openRoute.crossedWallTiles.length, 0);
  const hitTrapCenter = openRoute.path.some((p) => Math.hypot(p.x - 800, p.y - 660) < 32);
  assert.equal(hitTrapCenter, false, 'weighted tactical A* must steer around high-penalty trap center');

  // Fully sealed vertical barrier across bounds (minTy..maxTy) -> returns exact crossed breach wall tile(s)
  const barrierWalls = [
    new Building(nextId(), 'black_ants', 'wooden_wall', 800, 580, true),
    new Building(nextId(), 'black_ants', 'wooden_wall', 800, 624, true),
    new Building(nextId(), 'black_ants', 'wooden_wall', 800, 668, true),
    new Building(nextId(), 'black_ants', 'wooden_wall', 800, 712, true),
    new Building(nextId(), 'black_ants', 'wooden_wall', 800, 756, true),
    new Building(nextId(), 'black_ants', 'wooden_wall', 800, 800, true),
  ];
  pf.rebuildGrid(barrierWalls);
  const breachRoute = pf.findTacticalPath(720, 660, 880, 660, {
    bounds: { minTx: 20, minTy: 18, maxTx: 30, maxTy: 24 },
    destructibleCostAt: () => 5,
  });
  assert.equal(breachRoute.reachedGoal, true);
  assert.ok(breachRoute.crossedWallTiles.length > 0, 'tactical A* must return the exact breach wall tile(s)');
});

test('ColonyAI 11-state assault breaches min wall, stops attacking once broken, invades strategic target, and replans on change', () => {
  const res = new ResourceSystem(nextId, noopEvents);
  const bs = new BuildingSystem(nextId, noopEvents, res);
  const pf = new PathfindingSystem(120, 120, 32);
  const analyzer = new ColonyDefenseAnalyzer();
  const ai = new ColonyAI('red_fire_ants', res, bs, noopEvents);
  ai.setPathfinding(pf);
  ai.setDefenseAnalyzer(analyzer);

  const ownHQ = new Building(nextId(), 'red_fire_ants', 'hq', 600, 600, true);
  const playerHQ = new Building(nextId(), 'black_ants', 'hq', 1600, 1600, true);
  const foodStore = new Building(nextId(), 'black_ants', 'food_storage', 1540, 1540, true);
  const walls = buildSquareWallRing('black_ants', 1600, 1600, 152, 'heavy_wall', (x, y) => x < 1460 && Math.abs(y - 1600) < 20);
  const weakWall = new Building(nextId(), 'black_ants', 'soil_wall', 1448, 1600, true);
  weakWall.hp = 120;
  const buildings = [ownHQ, playerHQ, foodStore, weakWall, ...walls];
  pf.rebuildGrid(buildings);

  const squad = [
    new Unit(nextId(), 'red_fire_ants', 'soldier', 1320, 1600),
    new Unit(nextId(), 'red_fire_ants', 'soldier', 1320, 1624),
    new Unit(nextId(), 'red_fire_ants', 'soldier', 1320, 1576),
    new Unit(nextId(), 'red_fire_ants', 'siege_beetle', 1300, 1600),
  ];
  const allUnits = [...squad];

  ai.startAdaptiveAssault('black_ants', squad, 'siege_attack');
  ai.stepActiveAssault(allUnits, buildings, [], [], ownHQ);
  assert.equal(ai.getAssaultState(), 'attacking_wall', 'squad near sealed perimeter transitions to attacking_wall');
  const assault = ai.getActiveAssault()!;
  assert.equal(assault.breachWallIds[0], weakWall.id, 'must focus-fire minimum weak wall segment');
  assert.ok(squad.every((u) => u.targetEnemyBuildingId === weakWall.id), 'all raiders coordinate on selected breach wall');

  // Destroy the selected breach wall -> raiders immediately stop wall attacks and invade!
  weakWall.alive = false;
  analyzer.recordWallDestroyed('black_ants', weakWall.x, weakWall.y, weakWall.radius, 1);
  ai.stepActiveAssault(allUnits, buildings, [], [], ownHQ);
  assert.equal(ai.getAssaultState(), 'invading_colony', 'destroyed breach transitions to breach_completed -> invading_colony');
  assert.ok(squad.every((u) => u.targetEnemyBuildingId === null), 'raiders stop attacking adjacent walls after breach opens');

  // Next tick selects high-value strategic target (Fire Ants prioritize food_storage!)
  ai.stepActiveAssault(allUnits, buildings, [], [], ownHQ);
  assert.equal(ai.getAssaultState(), 'attacking_targets');
  assert.equal(ai.getActiveAssault()!.targetBuildingId, foodStore.id, 'Fire Ants prioritize economy/storage inside colony');

  // Squad drops below 30% strength -> retreats cleanly
  squad[0].alive = false;
  squad[1].alive = false;
  squad[2].alive = false;
  ai.stepActiveAssault(allUnits, buildings, [], [], ownHQ);
  assert.equal(ai.getAssaultState(), 'scouting', 'retreated assault resets cleanly to scouting without looping');
  assert.equal(squad[3].isRetreating, true, 'surviving raider ordered to retreat');
});

test('ColonyDefenseAnalyzer respects personality weights for post-breach strategic target selection', () => {
  const analyzer = new ColonyDefenseAnalyzer();
  const hq = new Building(nextId(), 'black_ants', 'hq', 1600, 1600, true);
  const storage = new Building(nextId(), 'black_ants', 'food_storage', 1500, 1600, true);
  const turret = new Building(nextId(), 'black_ants', 'spitter_mound', 1520, 1620, true);
  const snap = analyzer.getSnapshot('black_ants', [hq, storage, turret], [], [], [], 10)!;

  const firePick = analyzer.selectStrategicTarget(snap, 1480, 1600, 'red_fire_ants', 'normal', 1.0);
  const termitePick = analyzer.selectStrategicTarget(snap, 1520, 1600, 'termites', 'normal', 1.0);
  assert.equal(firePick?.id, storage.id, 'Fire Ants favor raiding storage');
  assert.equal(termitePick?.id, hq.id, 'Termites prioritize crushing the HQ');
});
