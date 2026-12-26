import assert from 'node:assert/strict';
import test from 'node:test';

import { FACTIONS } from '../src/config/factions';
import { Building } from '../src/game/entities/Building';
import { TerritoryFlag } from '../src/game/entities/TerritoryFlag';
import { Unit } from '../src/game/entities/Unit';
import { BattlefieldRemainsSystem } from '../src/game/systems/BattlefieldRemainsSystem';
import { CampaignSystem } from '../src/game/systems/CampaignSystem';
import { CombatSystem } from '../src/game/systems/CombatSystem';
import { ConvoySystem } from '../src/game/systems/ConvoySystem';
import { FactionDiplomacySystem } from '../src/game/systems/FactionDiplomacySystem';
import { computeTacticalFormationOffsets, FormationSystem } from '../src/game/systems/FormationSystem';
import { OutpostAutonomySystem } from '../src/game/systems/OutpostAutonomySystem';
import { RaiderSystem } from '../src/game/systems/RaiderSystem';
import { ReinforcementSystem } from '../src/game/systems/ReinforcementSystem';
import { ResourceSystem } from '../src/game/systems/ResourceSystem';
import { migrateSaveData, validateSaveIntegrity } from '../src/game/systems/SaveLoadSystem';
import { SiegeSystem } from '../src/game/systems/SiegeSystem';
import { SpatialHash } from '../src/game/systems/SpatialHash';
import {
  generatePathCells,
  generateRectPerimeterCells,
  getWallGridSpacing,
  MAX_BULK_WALL_CELLS,
  planBulkWalls,
} from '../src/game/systems/WallPlannerSystem';
import { WorldSimulationScheduler } from '../src/game/systems/WorldSimulationScheduler';
import type { FormationType, GameEventBus } from '../src/types/game';

const noopEvents: GameEventBus = {
  onFloatingText: () => {},
  onHitEffect: () => {},
  onSound: () => {},
  onRaidAlert: () => {},
  onMinimapPing: () => {},
};

let seq = 1;
const nextId = () => seq++;

test('OutpostAutonomySystem allocates 20 workers dynamically and shifts to defenders under threat', () => {
  const sys = new OutpostAutonomySystem();
  const op = new TerritoryFlag(nextId(), 'Harvest #1', '+Harvest', 2000, 14000, { food: 10, material: 2, water: 2 }, 'resource_outpost', 'black_ants');
  const calm = sys.computeRoleTargets(op, 20, false, false, false);
  const sumCalm = calm.gatherer + calm.carrier + calm.builder + calm.defender + calm.scout + calm.repair;
  assert.equal(sumCalm, 20);
  assert.ok(calm.gatherer >= 7, `expected >= 7 gatherers, got ${calm.gatherer}`);

  const threat = sys.computeRoleTargets(op, 20, false, false, true);
  assert.ok(threat.defender > calm.defender, 'defender share must increase when under threat');
});

test('TerritoryFlag inventory enforces caps, subtypes, and exact reservation accounting', () => {
  const op = new TerritoryFlag(nextId(), 'Cmd Nest #1', '+Cmd', 1000, 1000, { food: 4, material: 4, water: 4 }, 'forward_nest', 'black_ants');
  const added = op.depositLocal('food', 50, 'honeydew');
  assert.equal(added, 50);
  assert.equal(op.localStock.subtypes.honeydew, 50);

  const ok = op.reserve({ food: 60, material: 0, water: 0 });
  assert.equal(ok, true);
  assert.equal(op.getAvailable('food'), op.localStock.food - 60);

  const withdrawn = op.releaseAndWithdrawReserved({ food: 60, material: 0, water: 0 });
  assert.equal(withdrawn.food, 60);
  assert.equal(op.reservedStock.food, 0);
  assert.equal(op.reserve({ food: 9999, material: 0, water: 0 }), false);
});

test('ConvoySystem withdraws real cargo, delivers without duplication, and drops remains on death', () => {
  const res = new ResourceSystem(nextId, noopEvents);
  const remains = new BattlefieldRemainsSystem(nextId);
  const convoys = new ConvoySystem(nextId, noopEvents, res, remains);
  const hash = new SpatialHash<Unit>();

  const dest = new TerritoryFlag(nextId(), 'Watch #1', '+Watch', 2400, 14000, { food: 2, material: 2, water: 2 }, 'scout_outpost', 'black_ants');
  dest.localStock.food = 10;
  dest.localStock.material = 10;
  dest.localStock.water = 10;

  const startFood = res.getStockpile('black_ants').food;
  const w1 = new Unit(nextId(), 'black_ants', 'worker', 1640, 14744);
  const units = [w1];
  hash.rebuild(units);

  const c = convoys.createConvoy(
    'black_ants',
    { id: 'hq', name: 'Black Ants HQ', x: 1640, y: 14744 },
    { id: dest.id, name: dest.name, x: dest.x, y: dest.y, flag: dest },
    { food: 40, material: 0, water: 0 },
    units,
    null,
    1,
    false,
  );
  assert.ok(c, 'convoy should be created');
  assert.equal(Math.round(res.getStockpile('black_ants').food), Math.round(startFood - 40), 'HQ must deduct cargo immediately');
  assert.equal(dest.incomingStock.food, 40);

  w1.x = dest.x;
  w1.y = dest.y;
  hash.rebuild(units);
  convoys.update(1, 5, [], [], [dest], units, hash, null, 'black_ants', () => 'safe');
  convoys.update(1, 6, [], [], [dest], units, hash, null, 'black_ants', () => 'safe');

  assert.equal(c.settled, true);
  assert.equal(c.status, 'delivered');
  assert.equal(Math.round(dest.localStock.food), 50, 'cargo delivered exactly once');
  assert.equal(dest.incomingStock.food, 0);

  const w2 = new Unit(nextId(), 'black_ants', 'worker', 1640, 14744);
  const c2 = convoys.createConvoy(
    'black_ants',
    { id: 'hq', name: 'Black Ants HQ', x: 1640, y: 14744 },
    { id: dest.id, name: dest.name, x: dest.x, y: dest.y, flag: dest },
    { food: 30, material: 0, water: 0 },
    [w2],
    null,
    10,
    false,
  );
  assert.ok(c2);
  w2.alive = false;
  convoys.update(1, 11, [], [], [dest], [w2], hash, null, 'black_ants', () => 'safe');
  assert.equal(c2.status, 'destroyed');
  assert.ok(remains.remains.length >= 1, 'destroyed convoy drops battlefield remains');
});

test('FactionDiplomacySystem tracks hostility, convoy interception, and ceasefire reset on attack', () => {
  const dip = new FactionDiplomacySystem();
  const base = dip.getHostility('black_ants', 'termites');
  dip.recordConvoyInterception('black_ants', 'termites');
  assert.ok(dip.getHostility('black_ants', 'termites') > base);
  dip.getRecord('black_ants', 'termites').ceasefireUntil = 999;
  assert.equal(dip.isAtCeasefire('black_ants', 'termites'), true);
  dip.recordAttack('black_ants', 'termites', 2);
  assert.equal(dip.isAtCeasefire('black_ants', 'termites'), false);
});

test('FormationSystem supports 7 formations, cohesion, and automatic leader failover', () => {
  const units = [
    new Unit(nextId(), 'black_ants', 'commander', 1000, 1000),
    new Unit(nextId(), 'black_ants', 'soldier', 1020, 1000),
    new Unit(nextId(), 'black_ants', 'archer', 980, 1020),
    new Unit(nextId(), 'black_ants', 'siege_beetle', 1010, 1020),
  ];
  const fmts: FormationType[] = ['line', 'defensive', 'wedge', 'spread', 'column', 'escort', 'siege'];
  for (const fmt of fmts) {
    const offs = computeTacticalFormationOffsets(units, fmt, 0);
    assert.equal(offs.length, 4);
  }
  const fsys = new FormationSystem(nextId);
  const grp = fsys.createOrUpdateGroup('black_ants', units, 'wedge', 0);
  assert.ok(grp);
  assert.equal(grp.leaderId, units[0].id, 'commander leads formation');
  units[0].alive = false;
  fsys.update(1, units);
  assert.notEqual(grp.leaderId, units[0].id, 'living member takes over leadership');
});

test('CombatSystem directional flanking rewards rear and side strikes over front hits', () => {
  const cs = new CombatSystem(noopEvents, 'black_ants');
  const target = new Unit(nextId(), 'termites', 'soldier', 500, 500);
  target.angle = 0; // facing East (+X)
  const front = cs.computeFlankMultiplier(600, 500, target);
  const side = cs.computeFlankMultiplier(500, 600, target);
  const rear = cs.computeFlankMultiplier(400, 500, target);
  assert.equal(front.mult, 1.0);
  assert.equal(side.mult, 1.2);
  assert.equal(rear.mult, 1.35);
});

test('SiegeSystem and ReinforcementSystem handle siege onset, supply-cut drain, and relief', () => {
  const op = new TerritoryFlag(nextId(), 'Bastion #1', '+Bastion', 5000, 5000, { food: 0, material: 4, water: 0 }, 'defensive_outpost', 'black_ants');
  op.supplyConnected = false;
  op.stability = 80;
  const attackers = [
    new Unit(nextId(), 'termites', 'soldier', 5020, 5020),
    new Unit(nextId(), 'termites', 'soldier', 5030, 5000),
    new Unit(nextId(), 'termites', 'soldier', 5010, 4980),
  ];
  const reserve = new Unit(nextId(), 'black_ants', 'soldier', 4100, 5000);
  const all = [...attackers, reserve];
  const hash = new SpatialHash<Unit>();
  hash.rebuild(all);

  const siege = new SiegeSystem(nextId, noopEvents);
  const reinf = new ReinforcementSystem(nextId, noopEvents);
  siege.update(2, [op], hash, 'black_ants');
  assert.equal(op.underSiege, true);
  assert.ok(op.stability < 80, 'cut-supply siege drains stability');
  assert.equal(siege.getSnapshots().length, 1);

  const d = reinf.dispatchToOutpost('black_ants', op, all, [], 10, 2, false);
  assert.ok(d, 'reinforcement dispatches');
  assert.equal(reserve.reinforcementId, d.id);
});

test('WorldSimulationScheduler tiers units by viewport distance and conserves dt', () => {
  const sch = new WorldSimulationScheduler();
  const near = new Unit(nextId(), 'termites', 'worker', 500, 500);
  const far = new Unit(nextId(), 'termites', 'worker', 12000, 12000);
  const view = { x: 0, y: 0, width: 1280, height: 720, zoom: 1 };

  sch.beginTick();
  const nearDt = sch.shouldStepUnit(near, 0.016, view, 'black_ants');
  assert.ok(nearDt !== null && Math.abs(nearDt - 0.016) < 0.0001);
  assert.equal(near.simTier, 1);

  let farSum = 0;
  for (let i = 0; i < 6; i++) {
    sch.beginTick();
    const got = sch.shouldStepUnit(far, 0.016, view, 'black_ants');
    if (got !== null) farSum += got;
  }
  assert.equal(far.simTier, 3);
  assert.ok(Math.abs(farSum - 0.096) < 0.005, `expected conserved dt ~0.096, got ${farSum}`);
});

test('SaveLoadSystem migrates v4 saves and sanitizes duplicate/orphaned references', () => {
  const migrated = migrateSaveData({
    schemaVersion: 4,
    savedAt: '2026-12-25T00:00:00Z',
    seed: 123,
    elapsedSeconds: 42,
    difficulty: 'normal',
    workerPriority: 'balanced',
    activeFormation: 'line',
    idCounter: 99,
    stockpiles: {
      black_ants: { food: 100, material: 100, water: 100 },
      termites: { food: 100, material: 100, water: 100 },
      red_fire_ants: { food: 100, material: 100, water: 100 },
      spiders: { food: 100, material: 100, water: 100 },
    },
    units: [
      { id: 1, factionId: 'black_ants', unitType: 'worker', x: 10, y: 10, hp: 50, maxHp: 50, angle: 0, state: 'idle', morale: 100, scoutRole: 'recon', assignedOutpostId: 999, convoyId: 888, formationId: 777, carryingType: null, carryingAmount: 0, targetResourceId: null },
      { id: 1, factionId: 'black_ants', unitType: 'worker', x: 10, y: 10, hp: 50, maxHp: 50, angle: 0, state: 'idle', morale: 100, scoutRole: 'recon', assignedOutpostId: null, convoyId: null, formationId: null, carryingType: null, carryingAmount: 0, targetResourceId: null },
    ],
    buildings: [],
    outposts: [],
  });
  assert.ok(migrated);
  assert.equal(migrated.schemaVersion, 6);
  assert.equal(migrated.units.length, 1, 'duplicate unit ID removed');
  assert.equal(migrated.units[0].assignedOutpostId, null, 'orphaned outpost cleared');
  assert.equal(migrated.units[0].convoyId, null, 'orphaned convoy cleared');
  assert.equal(migrated.units[0].formationId, null, 'orphaned formation cleared');

  const validated = validateSaveIntegrity(migrated);
  assert.equal(validated.convoys.length, 0);
});

test('CampaignSystem advances chapters, discovers Lore Relics, applies choices, and resolves ending', () => {
  const cs = new CampaignSystem(noopEvents);
  const res = new ResourceSystem(nextId, noopEvents);
  const dip = new FactionDiplomacySystem();
  const scout = new Unit(nextId(), 'black_ants', 'scout', 2920, 13260); // Resin Tablet I location

  cs.update(2, 'black_ants', [scout], {
    buildingsBuilt: 1,
    playerOutposts: 0,
    queenLevel: 1,
    enemiesDefeated: 0,
    undergroundUpgrades: 0,
    victoryAchieved: false,
  });
  assert.equal(cs.discoveredRelicIds.has('relic_resin_tablet'), true, 'scout discovers relic physically');
  assert.equal(cs.chapterIndex, 1, 'prologue advances to Ch I');
  assert.equal(cs.pendingChoiceId, 'drying_meadow', 'strategic choice triggered');

  const beforeW = res.getStockpile('black_ants').water;
  const ok = cs.applyChoice('drying_meadow', 'conserve_dew', 'black_ants', res, dip, 1640, 14744, 15);
  assert.equal(ok, true);
  assert.equal(Math.round(res.getStockpile('black_ants').water), Math.round(beforeW + 55));
  assert.equal(cs.resolveEnding(), 'ecological_guardian');
});

test('RaiderSystem spawns roaming physical scavenger squads and drops remains when defeated', () => {
  const res = new ResourceSystem(nextId, noopEvents);
  const remains = new BattlefieldRemainsSystem(nextId);
  const raiders = new RaiderSystem(nextId, noopEvents, res, remains);
  raiders.spawnCamps(4207);
  assert.equal(raiders.camps.length, 5);
  // Seed a nearby carcass so camp immediately dispatches a roaming scavenger squad
  const camp = raiders.camps[0];
  remains.spawnRemains('Test Carcass', camp.x + 200, camp.y, 40, 20);
  camp.scavengeTimer = 0;
  raiders.update(1);
  assert.ok(raiders.squads.length >= 1, 'physical raider squad spawned');
  const sq = raiders.squads[0];
  const guard = new Unit(nextId(), 'black_ants', 'royal_guard', sq.x, sq.y);
  const hash = new SpatialHash<Unit>();
  hash.rebuild([guard]);
  for (let i = 0; i < 8; i++) raiders.update(1, hash);
  assert.equal(raiders.squads.length, 0, 'guard defeats physical raider squad');
  assert.ok(remains.remains.length >= 2, 'defeated raider drops salvageable remains');
});

test('CombatSystem local distress call rallies nearby fighting units while respecting Hold and manual overrides', () => {
  const combat = new CombatSystem(noopEvents, 'black_ants');
  const hash = new SpatialHash<Unit>();
  const workerVictim = new Unit(nextId(), 'black_ants', 'worker', 1000, 1000);
  const attacker = new Unit(nextId(), 'termites', 'soldier', 1040, 1000);
  const nearSoldier = new Unit(nextId(), 'black_ants', 'soldier', 1200, 1000);
  const idleScout = new Unit(nextId(), 'black_ants', 'scout', 1180, 1020);
  const holdSoldier = new Unit(nextId(), 'black_ants', 'soldier', 1150, 1000);
  holdSoldier.orderHold();
  const manualSoldier = new Unit(nextId(), 'black_ants', 'soldier', 1160, 1000);
  manualSoldier.orderMove(1500, 1500, false);
  manualSoldier.markManualOrder(2.5);
  const farSoldier = new Unit(nextId(), 'black_ants', 'soldier', 1900, 1000);
  const commander = new Unit(nextId(), 'black_ants', 'commander', 1080, 1000);

  const units = [workerVictim, attacker, nearSoldier, idleScout, holdSoldier, manualSoldier, farSoldier, commander];
  hash.rebuild(units);
  const byId = new Map(units.map((u) => [u.id, u]));

  const rallied = combat.triggerLocalDistressCall('black_ants', workerVictim.x, workerVictim.y, attacker, null, byId, hash, 400);
  assert.equal(rallied, 2, 'only nearby soldier + idle scout respond');
  assert.equal(nearSoldier.targetUnitId, attacker.id);
  assert.equal(idleScout.targetUnitId, attacker.id);
  assert.equal(holdSoldier.targetUnitId, null, 'Hold unit stays put');
  assert.equal(manualSoldier.targetUnitId, null, 'fresh manual order respected');
  assert.equal(farSoldier.targetUnitId, null, 'outside assist radius stays unaffected');
  assert.equal(commander.targetUnitId, null, 'commander stays player-controlled');
});

test('CombatSystem global Queen emergency recall pulls army map-wide, excludes workers/scouts/commander', () => {
  const combat = new CombatSystem(noopEvents, 'black_ants');
  const soldier = new Unit(nextId(), 'black_ants', 'soldier', 12000, 2000);
  const spitter = new Unit(nextId(), 'black_ants', 'spitter', 11000, 3000);
  const guard = new Unit(nextId(), 'black_ants', 'royal_guard', 10000, 4000);
  const bomber = new Unit(nextId(), 'black_ants', 'bomber', 9000, 5000);
  const medic = new Unit(nextId(), 'black_ants', 'medic', 8000, 6000);
  const worker = new Unit(nextId(), 'black_ants', 'worker', 5000, 5000);
  const scout = new Unit(nextId(), 'black_ants', 'scout', 6000, 6000);
  const commander = new Unit(nextId(), 'black_ants', 'commander', 7000, 7000);
  const overridden = new Unit(nextId(), 'black_ants', 'soldier', 9500, 5500);
  overridden.orderMove(14000, 2000, true);
  overridden.markManualOrder(2.5);

  const units = [soldier, spitter, guard, bomber, medic, worker, scout, commander, overridden];
  const recalled = combat.triggerGlobalQueenRecall('black_ants', 1640, 14744, units, 'black_ants');
  assert.equal(recalled, 5, 'soldier, spitter, guard, bomber, medic recalled map-wide');
  assert.equal(soldier.queenRecallActive, true);
  assert.equal(spitter.queenRecallActive, true);
  assert.equal(guard.queenRecallActive, true);
  assert.equal(bomber.queenRecallActive, true);
  assert.equal(medic.queenRecallActive, true);
  assert.equal(worker.queenRecallActive, false);
  assert.equal(scout.queenRecallActive, false);
  assert.equal(commander.queenRecallActive, false);
  assert.equal(overridden.queenRecallActive, false, 'manual override honored');
});

test('WallPlannerSystem generates perimeter-only rects and cardinal-connected paths within cap', () => {
  const spacing = getWallGridSpacing('black_ants', 'wooden_wall');
  const rect = generateRectPerimeterCells(0, 0, spacing * 4, spacing * 3, spacing);
  // Perimeter of 5x4 grid = 2*(5+4) - 4 = 14 (no interior fill!)
  assert.equal(rect.length, 14);
  const interior = rect.find((c) => c.gx > 0 && c.gx < 4 && c.gy > 0 && c.gy < 3);
  assert.equal(interior, undefined, 'rectangular selection must not fill interior cells');

  const hugeRect = generateRectPerimeterCells(0, 0, spacing * 100, spacing * 100, spacing);
  assert.equal(hugeRect.length, MAX_BULK_WALL_CELLS, 'huge drag must obey MAX_BULK_WALL_CELLS cap');

  const path = generatePathCells(
    [
      { x: 0, y: 0 },
      { x: spacing * 3, y: spacing * 2 },
    ],
    spacing,
  );
  assert.equal(path.length, 6, 'Manhattan L-path from (0,0) to (3,2) visits 6 cells');
  for (let i = 1; i < path.length; i++) {
    const manhattan = Math.abs(path[i].gx - path[i - 1].gx) + Math.abs(path[i].gy - path[i - 1].gy);
    assert.equal(manhattan, 1, 'consecutive path segments must connect cardinally without diagonal gaps');
  }
});

test('WallPlannerSystem marks exact affordable/shortage/invalid counts and existing connecting walls', () => {
  const def = FACTIONS.black_ants.buildings.wooden_wall;
  const spacing = getWallGridSpacing('black_ants', 'wooden_wall');
  const raw = generateRectPerimeterCells(spacing, spacing, spacing * 3, spacing * 2, spacing); // 6 cells
  const existingWall = new Building(nextId(), 'black_ants', 'wooden_wall', 0, spacing, true);

  const budgetForTwo = {
    food: def.cost.food * 2,
    material: def.cost.material * 2,
    water: def.cost.water * 2,
  };
  const blockedCell = raw[2];
  const plan = planBulkWalls(
    'black_ants',
    'wooden_wall',
    raw,
    [existingWall],
    [],
    budgetForTwo,
    (x, y) => (x === blockedCell.x && y === blockedCell.y ? { valid: false, reason: 'Blocked' } : { valid: true }),
  );

  assert.equal(plan.summary.totalCells, 6);
  assert.equal(plan.summary.invalidCount, 1);
  assert.equal(plan.summary.affordableCount, 2);
  assert.equal(plan.summary.unaffordableCount, 3);
  assert.equal(plan.summary.remainingAfter.food, 0);
  assert.equal(plan.summary.remainingAfter.material, 0);
  assert.equal(plan.summary.remainingAfter.water, 0);
  assert.equal(plan.summary.shortage.food, def.cost.food * 3);
  assert.equal(plan.summary.shortage.material, def.cost.material * 3);
  assert.equal(plan.summary.shortage.water, def.cost.water * 3);
  assert.ok(plan.connectingWallIds.includes(existingWall.id), 'adjacent existing wall must highlight yellow');
});
