import assert from 'node:assert/strict';
import test from 'node:test';

import { Building } from '../src/game/entities/Building';
import { Unit } from '../src/game/entities/Unit';
import { computeTacticalFormationOffsets } from '../src/game/systems/FormationSystem';
import { PathfindingSystem } from '../src/game/systems/PathfindingSystem';
import { SpatialHash } from '../src/game/systems/SpatialHash';
import { UnitNavigationSystem } from '../src/game/systems/UnitNavigationSystem';

let seq = 5000;
const nextId = () => seq++;

function buildSealedBox(cx: number, cy: number, halfSpan: number): Building[] {
  const walls: Building[] = [];
  const step = 44;
  for (let x = cx - halfSpan; x <= cx + halfSpan; x += step) {
    walls.push(new Building(nextId(), 'black_ants', 'stone_wall', x, cy - halfSpan, true));
    walls.push(new Building(nextId(), 'black_ants', 'stone_wall', x, cy + halfSpan, true));
  }
  for (let y = cy - halfSpan + step; y <= cy + halfSpan - step; y += step) {
    walls.push(new Building(nextId(), 'black_ants', 'stone_wall', cx - halfSpan, y, true));
    walls.push(new Building(nextId(), 'black_ants', 'stone_wall', cx + halfSpan, y, true));
  }
  return walls;
}

test('Unit inside or outside complete wall enclosure never walks through walls and enters blocked_waiting, then wakes when wall breaks', () => {
  const pf = new PathfindingSystem(60, 60, 32);
  const nav = new UnitNavigationSystem({ wallFollowTimeoutSec: 0.4 });
  const hash = new SpatialHash<Unit>();
  const walls = buildSealedBox(960, 960, 132);
  pf.rebuildGrid(walls);

  const unit = new Unit(nextId(), 'black_ants', 'soldier', 960, 960);
  unit.orderMove(1400, 960, false);

  for (let i = 0; i < 60; i++) {
    hash.rebuild([unit]);
    nav.beginTick([unit], pf);
    unit.tickStatusEffects(0.05);
    const res = nav.computeDesiredDirection(unit, 1400, 960, 0.05, pf);
    if (!res.blocked) {
      nav.applySteeringAndSmooth(unit, res.dirX, res.dirY, 0.05, pf, hash);
    }
    assert.ok(unit.x < 1092 && unit.x > 828 && unit.y < 1092 && unit.y > 828, 'unit must never escape through sealed solid wall');
  }
  assert.equal(unit.navStatus, 'blocked_waiting', 'after exploring both wall sides with no opening, unit waits safely');
  assert.equal(unit.vx, 0, 'blocked unit has zero X velocity (no sliding)');
  assert.equal(unit.vy, 0, 'blocked unit has zero Y velocity (no sliding)');

  // Now open a wide traversable breach on the East wall and bump gridVersion!
  const remaining = walls.filter((w) => !(w.x > 1060 && Math.abs(w.y - 960) < 55));
  pf.rebuildGrid(remaining);

  hash.rebuild([unit]);
  nav.beginTick([unit], pf);
  const woken = nav.computeDesiredDirection(unit, 1400, 960, 0.05, pf);
  assert.equal(woken.blocked, false, 'unit must wake automatically when environment changes');
  assert.equal(unit.navStatus, 'ok', 'unit switches cleanly back to path following when opening appears');
});

test('Unit navigation finds opening around U-shaped wall without looping', () => {
  const pf = new PathfindingSystem(60, 60, 32);
  const nav = new UnitNavigationSystem();
  const hash = new SpatialHash<Unit>();
  // U-shaped wall blocking direct path to goal on East side (open only far North)
  const walls: Building[] = [
    new Building(nextId(), 'black_ants', 'stone_wall', 960, 900, true),
    new Building(nextId(), 'black_ants', 'stone_wall', 960, 948, true),
    new Building(nextId(), 'black_ants', 'stone_wall', 960, 996, true),
    new Building(nextId(), 'black_ants', 'stone_wall', 960, 1044, true),
    new Building(nextId(), 'black_ants', 'stone_wall', 912, 1044, true),
  ];
  pf.rebuildGrid(walls);

  const unit = new Unit(nextId(), 'black_ants', 'soldier', 880, 960);
  unit.orderMove(1080, 960, false);

  for (let i = 0; i < 180; i++) {
    hash.rebuild([unit]);
    nav.beginTick([unit], pf);
    unit.tickStatusEffects(0.05);
    const res = nav.computeDesiredDirection(unit, 1080, 960, 0.05, pf);
    if (!res.blocked) {
      nav.applySteeringAndSmooth(unit, res.dirX, res.dirY, 0.05, pf, hash);
    }
    if (Math.hypot(unit.x - 1080, unit.y - 960) < 28) break;
  }
  assert.ok(unit.x > 1000, `unit should navigate cleanly around U-wall opening, ended at (${unit.x.toFixed(1)}, ${unit.y.toFixed(1)})`);
});

test('Narrow gate sequential passage & separation prevent overlapping units from stalling or stacking', () => {
  const pf = new PathfindingSystem(60, 60, 32);
  const nav = new UnitNavigationSystem();
  const hash = new SpatialHash<Unit>();
  // Wall with a 1-tile narrow gate opening at (960, 960)
  const walls: Building[] = [
    new Building(nextId(), 'black_ants', 'stone_wall', 960, 860, true),
    new Building(nextId(), 'black_ants', 'stone_wall', 960, 904, true),
    new Building(nextId(), 'black_ants', 'stone_wall', 960, 1016, true),
    new Building(nextId(), 'black_ants', 'stone_wall', 960, 1060, true),
  ];
  pf.rebuildGrid(walls);

  const u1 = new Unit(nextId(), 'black_ants', 'soldier', 870, 960);
  const u2 = new Unit(nextId(), 'black_ants', 'soldier', 852, 962);
  const u3 = new Unit(nextId(), 'black_ants', 'soldier', 834, 958);
  const squad = [u1, u2, u3];
  squad.forEach((u) => u.orderMove(1120, 960, false));

  for (let i = 0; i < 160; i++) {
    hash.rebuild(squad);
    nav.beginTick(squad, pf);
    for (const u of squad) {
      u.tickStatusEffects(0.05);
      const r = nav.computeDesiredDirection(u, 1120, 960, 0.05, pf);
      if (!r.blocked) nav.applySteeringAndSmooth(u, r.dirX, r.dirY, 0.05, pf, hash);
    }
  }
  const crossed = squad.filter((u) => u.x > 1000).length;
  assert.ok(crossed >= 2, `at least 2 of 3 units should file through narrow opening cleanly, got ${crossed}`);
  const d12 = Math.hypot(u1.x - u2.x, u1.y - u2.y);
  assert.ok(d12 > 12, `units must maintain separation without stacking, d12=${d12.toFixed(1)}`);
});

test('Stuck detection transitions immobilized unit cleanly to blocked_waiting instead of oscillating', () => {
  const pf = new PathfindingSystem(60, 60, 32);
  const nav = new UnitNavigationSystem({ stuckCheckIntervalSec: 0.2, stuckMinDisplacementPx: 6, wallFollowTimeoutSec: 0.2 });
  const unit = new Unit(nextId(), 'black_ants', 'soldier', 800, 800);
  unit.stuckAnchorX = 800;
  unit.stuckAnchorY = 800;

  // Simulate repeated zero-progress ticks against an immovable obstacle
  let enteredBlocked = false;
  for (let i = 0; i < 20; i++) {
    const r = nav.computeDesiredDirection(unit, 1200, 800, 0.25, pf);
    if (r.blocked || unit.navStatus === 'blocked_waiting') {
      enteredBlocked = true;
      break;
    }
  }
  assert.equal(enteredBlocked, true, 'repeated zero-progress must transition cleanly to blocked_waiting');
  assert.equal(unit.vx, 0);
  assert.equal(unit.vy, 0);
});

test('FormationSystem compresses wide line formation inside narrow corridor and expands in open space', () => {
  const pf = new PathfindingSystem(60, 60, 32);
  const walls: Building[] = [
    new Building(nextId(), 'black_ants', 'stone_wall', 960, 900, true),
    new Building(nextId(), 'black_ants', 'stone_wall', 960, 1000, true),
  ];
  pf.rebuildGrid(walls);

  const squad = [
    new Unit(nextId(), 'black_ants', 'soldier', 960, 952),
    new Unit(nextId(), 'black_ants', 'soldier', 960, 952),
    new Unit(nextId(), 'black_ants', 'soldier', 960, 952),
    new Unit(nextId(), 'black_ants', 'soldier', 960, 952),
  ];

  const narrowOffsets = computeTacticalFormationOffsets(squad, 'line', 0, pf, 960, 952);
  const maxNarrowLateral = Math.max(...narrowOffsets.map((o) => Math.abs(o.y)));
  assert.ok(maxNarrowLateral < 5, `narrow corridor must compress line into sequential file (maxLateral=${maxNarrowLateral})`);

  const openOffsets = computeTacticalFormationOffsets(squad, 'line', 0, pf, 400, 400);
  const maxOpenLateral = Math.max(...openOffsets.map((o) => Math.abs(o.y)));
  assert.ok(maxOpenLateral > 25, `open terrain must restore wide line formation (maxLateral=${maxOpenLateral})`);
});

test('PathfindingSystem flow-field caches and dampToStop snaps stationary velocity to zero', () => {
  const pf = new PathfindingSystem(60, 60, 32);
  const d1 = pf.getFlowDirection(500, 500, 800, 500, 20);
  const d2 = pf.getFlowDirection(520, 500, 800, 500, 20);
  assert.ok(d1 && d1.x > 0.9, 'flow-field should guide East toward goal');
  assert.ok(d2 && d2.x > 0.9, 'cached flow-field should serve neighboring tiles identically');

  const nav = new UnitNavigationSystem();
  const unit = new Unit(nextId(), 'black_ants', 'soldier', 500, 500);
  unit.vx = 90;
  unit.vy = 0;
  for (let i = 0; i < 40; i++) nav.dampToStop(unit, 0.05);
  assert.equal(unit.vx, 0, 'stationary unit velocity must settle to exact 0');
  assert.equal(unit.vy, 0, 'stationary unit velocity must settle to exact 0');
});
