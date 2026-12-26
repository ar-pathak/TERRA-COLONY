import { MAP_HEIGHT, MAP_WIDTH } from '../../config/constants';
import type { FactionId, FormationType, GameEventBus, WorldPoint } from '../../types/game';
import type { Building } from '../entities/Building';
import type { ResourceNode } from '../entities/ResourceNode';
import type { TerritoryFlag } from '../entities/TerritoryFlag';
import type { Unit } from '../entities/Unit';
import type { WorldBoss } from '../entities/WorldBoss';
import { dist } from '../utils/noise';
import type { FogOfWarSystem } from './FogOfWarSystem';
import { computeTacticalFormationOffsets } from './FormationSystem';
import type { PathfindingSystem } from './PathfindingSystem';

/**
 * Manages RTS selection & orders:
 * - Smart drag-box (prefers combat units when mixed with workers)
 * - Double-click same-type selection inside viewport
 * - Control groups 1..4 (assign/recall)
 * - Attack-move, Stop/Hold, and Fog-aware contextual right-click orders
 */
export class SelectionSystem {
  selectedUnitIds = new Set<number>();
  selectedBuildingId: number | null = null;
  selectedResourceId: number | null = null;
  controlGroups: Record<number, Set<number>> = {
    1: new Set(),
    2: new Set(),
    3: new Set(),
    4: new Set(),
  };

  private lastIdleWorkerIndex = -1;
  private playerFactionId: FactionId;
  private events: GameEventBus;
  activeFormation: FormationType = 'line';
  private pathfinding?: PathfindingSystem;

  setPathfinding(pathfinding: PathfindingSystem): void {
    this.pathfinding = pathfinding;
  }

  constructor(playerFactionId: FactionId, events: GameEventBus) {
    this.playerFactionId = playerFactionId;
    this.events = events;
  }

  clear(units: Unit[], buildings: Building[], nodes: ResourceNode[]): void {
    this.selectedUnitIds.clear();
    this.selectedBuildingId = null;
    this.selectedResourceId = null;
    this.syncFlags(units, buildings, nodes);
  }

  resetAll(units: Unit[], buildings: Building[], nodes: ResourceNode[]): void {
    for (const k of [1, 2, 3, 4]) {
      this.controlGroups[k].clear();
    }
    this.lastIdleWorkerIndex = -1;
    this.clear(units, buildings, nodes);
  }

  syncFlags(units: Unit[], buildings: Building[], nodes: ResourceNode[]): void {
    const aliveUnitIds = new Set<number>();
    for (const u of units) {
      if (u.alive) aliveUnitIds.add(u.id);
      u.selected = u.alive && this.selectedUnitIds.has(u.id);
      if (!u.alive && this.selectedUnitIds.has(u.id)) {
        this.selectedUnitIds.delete(u.id);
      }
    }
    for (const k of [1, 2, 3, 4]) {
      for (const id of this.controlGroups[k]) {
        if (!aliveUnitIds.has(id)) this.controlGroups[k].delete(id);
      }
    }
    for (const b of buildings) {
      b.selected = b.alive && b.id === this.selectedBuildingId;
      if (!b.alive && b.id === this.selectedBuildingId) {
        this.selectedBuildingId = null;
      }
    }
    for (const n of nodes) {
      n.selected = !n.permanentlyGone && n.id === this.selectedResourceId;
      if (n.permanentlyGone && n.id === this.selectedResourceId) {
        this.selectedResourceId = null;
      }
    }
  }

  getControlGroupCounts(): Record<number, number> {
    return {
      1: this.controlGroups[1].size,
      2: this.controlGroups[2].size,
      3: this.controlGroups[3].size,
      4: this.controlGroups[4].size,
    };
  }

  assignControlGroup(group: number, units: Unit[]): boolean {
    if (!this.controlGroups[group]) return false;
    const selected = this.getSelectedPlayerUnits(units);
    if (selected.length === 0) return false;
    this.controlGroups[group].clear();
    for (const u of selected) this.controlGroups[group].add(u.id);
    this.events.onSound('select');
    return true;
  }

  recallControlGroup(group: number, units: Unit[], buildings: Building[], nodes: ResourceNode[]): WorldPoint | null {
    const set = this.controlGroups[group];
    if (!set || set.size === 0) return null;
    const matched = units.filter((u) => u.alive && u.factionId === this.playerFactionId && set.has(u.id));
    if (matched.length === 0) return null;

    this.selectedUnitIds.clear();
    this.selectedBuildingId = null;
    this.selectedResourceId = null;
    let sumX = 0;
    let sumY = 0;
    for (const u of matched) {
      this.selectedUnitIds.add(u.id);
      sumX += u.x;
      sumY += u.y;
    }
    this.events.onSound('select');
    this.syncFlags(units, buildings, nodes);
    return { x: sumX / matched.length, y: sumY / matched.length };
  }

  cycleIdleWorker(units: Unit[], buildings: Building[], nodes: ResourceNode[]): Unit | null {
    const idleWorkers = units.filter(
      (u) => u.alive && u.factionId === this.playerFactionId && u.unitType === 'worker' && u.state === 'idle',
    );
    if (idleWorkers.length === 0) return null;
    this.lastIdleWorkerIndex = (this.lastIdleWorkerIndex + 1) % idleWorkers.length;
    const target = idleWorkers[this.lastIdleWorkerIndex];
    this.selectUnitById(target.id, units, buildings, nodes);
    return target;
  }

  selectUnitById(id: number, units: Unit[], buildings: Building[], nodes: ResourceNode[]): void {
    this.selectedUnitIds.clear();
    this.selectedBuildingId = null;
    this.selectedResourceId = null;
    const u = units.find((it) => it.alive && it.id === id);
    if (u) {
      this.selectedUnitIds.add(u.id);
      this.events.onSound('select');
    }
    this.syncFlags(units, buildings, nodes);
  }

  selectAllSameTypeVisible(
    unitType: Unit['unitType'],
    viewX: number,
    viewY: number,
    viewW: number,
    viewH: number,
    units: Unit[],
    buildings: Building[],
    nodes: ResourceNode[],
  ): number {
    this.selectedUnitIds.clear();
    this.selectedBuildingId = null;
    this.selectedResourceId = null;
    for (const u of units) {
      if (!u.alive || u.factionId !== this.playerFactionId || u.unitType !== unitType) continue;
      if (u.x >= viewX && u.x <= viewX + viewW && u.y >= viewY && u.y <= viewY + viewH) {
        this.selectedUnitIds.add(u.id);
      }
    }
    if (this.selectedUnitIds.size > 0) this.events.onSound('select');
    this.syncFlags(units, buildings, nodes);
    return this.selectedUnitIds.size;
  }

  selectAllPlayerCombatUnits(units: Unit[], buildings: Building[], nodes: ResourceNode[]): number {
    this.selectedUnitIds.clear();
    this.selectedBuildingId = null;
    this.selectedResourceId = null;
    for (const u of units) {
      if (u.alive && u.factionId === this.playerFactionId && u.unitType !== 'worker') {
        this.selectedUnitIds.add(u.id);
      }
    }
    if (this.selectedUnitIds.size > 0) this.events.onSound('select');
    this.syncFlags(units, buildings, nodes);
    return this.selectedUnitIds.size;
  }

  selectAtPoint(
    worldX: number,
    worldY: number,
    additive: boolean,
    units: Unit[],
    buildings: Building[],
    nodes: ResourceNode[],
    fog: FogOfWarSystem,
  ): Unit | null {
    // 1. Prioritize player units, then visible enemy units
    let hitUnit: Unit | null = null;
    let bestD = Infinity;
    for (const u of units) {
      if (!u.alive) continue;
      if (u.factionId !== this.playerFactionId && !fog.isVisible(u.x, u.y)) continue;
      const d = dist(worldX, worldY, u.x, u.y);
      const hitRadius = u.radius + 9;
      if (d <= hitRadius && d < bestD) {
        if (
          !hitUnit ||
          (u.factionId === this.playerFactionId && hitUnit.factionId !== this.playerFactionId) ||
          u.factionId === hitUnit.factionId
        ) {
          hitUnit = u;
          bestD = d;
        }
      }
    }

    if (hitUnit) {
      if (additive && hitUnit.factionId === this.playerFactionId) {
        this.selectedBuildingId = null;
        this.selectedResourceId = null;
        if (this.selectedUnitIds.has(hitUnit.id)) {
          this.selectedUnitIds.delete(hitUnit.id);
        } else {
          this.selectedUnitIds.add(hitUnit.id);
        }
      } else {
        this.selectedUnitIds.clear();
        this.selectedBuildingId = null;
        this.selectedResourceId = null;
        this.selectedUnitIds.add(hitUnit.id);
      }
      this.events.onSound('select');
      this.syncFlags(units, buildings, nodes);
      return hitUnit;
    }

    // 2. Check buildings (enemy only if explored/seen)
    for (const b of buildings) {
      if (!b.alive) continue;
      if (b.factionId !== this.playerFactionId && !b.seenByPlayer && !fog.isExplored(b.x, b.y)) continue;
      if (dist(worldX, worldY, b.x, b.y) <= b.radius + 6) {
        this.selectedUnitIds.clear();
        this.selectedResourceId = null;
        this.selectedBuildingId = b.id;
        this.events.onSound('select');
        this.syncFlags(units, buildings, nodes);
        return null;
      }
    }

    // 3. Check resource nodes (only if explored; allow inspecting regenerating/depleted nodes)
    for (const n of nodes) {
      if (n.permanentlyGone || !fog.isExplored(n.x, n.y)) continue;
      if (dist(worldX, worldY, n.x, n.y) <= n.radius + 8) {
        this.selectedUnitIds.clear();
        this.selectedBuildingId = null;
        this.selectedResourceId = n.id;
        this.events.onSound('select');
        this.syncFlags(units, buildings, nodes);
        return null;
      }
    }

    if (!additive) {
      this.clear(units, buildings, nodes);
    }
    return null;
  }

  /**
   * Smart drag-box selection: when both combat units and workers are inside,
   * automatically prioritize selecting combat units only!
   */
  selectInBox(
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    additive: boolean,
    units: Unit[],
    buildings: Building[],
    nodes: ResourceNode[],
  ): void {
    const minX = Math.min(x1, x2);
    const maxX = Math.max(x1, x2);
    const minY = Math.min(y1, y2);
    const maxY = Math.max(y1, y2);

    const matched: Unit[] = [];
    for (const u of units) {
      if (!u.alive || u.factionId !== this.playerFactionId) continue;
      if (u.x >= minX && u.x <= maxX && u.y >= minY && u.y <= maxY) {
        matched.push(u);
      }
    }

    if (matched.length > 0) {
      const combatOnly = matched.filter((u) => u.unitType !== 'worker');
      const finalList = combatOnly.length > 0 ? combatOnly : matched;

      if (!additive) {
        this.selectedUnitIds.clear();
      }
      this.selectedBuildingId = null;
      this.selectedResourceId = null;
      for (const u of finalList) {
        this.selectedUnitIds.add(u.id);
      }
      this.events.onSound('select');
    } else if (!additive) {
      this.clear(units, buildings, nodes);
    }

    this.syncFlags(units, buildings, nodes);
  }

  getSelectedPlayerUnits(units: Unit[]): Unit[] {
    return units.filter(
      (u) => u.alive && u.factionId === this.playerFactionId && this.selectedUnitIds.has(u.id),
    );
  }

  stopSelectedUnits(units: Unit[]): boolean {
    const selected = this.getSelectedPlayerUnits(units);
    if (selected.length === 0) return false;
    for (const u of selected) {
      u.clearOrders();
    }
    this.events.onSound('command');
    return true;
  }

  issueAttackMove(worldX: number, worldY: number, units: Unit[]): boolean {
    const selected = this.getSelectedPlayerUnits(units);
    if (selected.length === 0) return false;
    this.issueFormationMove(selected, worldX, worldY, true);
    this.events.onSound('command');
    return true;
  }

  issueRightClickOrder(
    worldX: number,
    worldY: number,
    units: Unit[],
    buildings: Building[],
    nodes: ResourceNode[],
    fog: FogOfWarSystem,
    territories: TerritoryFlag[] = [],
    bosses: WorldBoss[] = [],
  ): { kind: 'move' | 'gather' | 'attack' | 'build' | 'rally' | 'none'; x: number; y: number } {
    const selectedUnits = this.getSelectedPlayerUnits(units);

    if (selectedUnits.length === 0 && this.selectedBuildingId !== null) {
      const b = buildings.find((it) => it.alive && it.id === this.selectedBuildingId);
      if (b && b.factionId === this.playerFactionId && b.def.trainableUnits.length > 0) {
        b.rallyPoint = { x: worldX, y: worldY };
        this.events.onSound('command');
        return { kind: 'rally', x: worldX, y: worldY };
      }
      return { kind: 'none', x: worldX, y: worldY };
    }

    if (selectedUnits.length === 0) return { kind: 'none', x: worldX, y: worldY };

    // 1. Visible enemy unit
    const enemyUnit = units.find(
      (u) =>
        u.alive &&
        u.factionId !== this.playerFactionId &&
        fog.isVisible(u.x, u.y) &&
        dist(worldX, worldY, u.x, u.y) <= u.radius + 13,
    );
    if (enemyUnit) {
      for (const u of selectedUnits) {
        u.orderAttackUnit(enemyUnit.id);
        u.markManualOrder();
      }
      this.events.onSound('command');
      return { kind: 'attack', x: enemyUnit.x, y: enemyUnit.y };
    }

    // 1b. Visible World Boss (Giant Stag Beetle / Praying Mantis)
    const boss = bosses.find(
      (b) => b.alive && fog.isVisible(b.x, b.y) && dist(worldX, worldY, b.x, b.y) <= b.radius + 16,
    );
    if (boss) {
      for (const u of selectedUnits) {
        u.orderAttackBoss(boss.id);
        u.markManualOrder();
      }
      this.events.onSound('command');
      return { kind: 'attack', x: boss.x, y: boss.y };
    }

    // 2. Explored/visible enemy building
    const enemyBuilding = buildings.find(
      (b) =>
        b.alive &&
        b.factionId !== this.playerFactionId &&
        (b.seenByPlayer || fog.isExplored(b.x, b.y)) &&
        dist(worldX, worldY, b.x, b.y) <= b.radius + 10,
    );
    if (enemyBuilding) {
      for (const u of selectedUnits) {
        u.orderAttackBuilding(enemyBuilding.id);
        u.markManualOrder();
      }
      this.events.onSound('command');
      return { kind: 'attack', x: enemyBuilding.x, y: enemyBuilding.y };
    }

    // 3. Unfinished friendly building
    const ownBlueprint = buildings.find(
      (b) =>
        b.alive &&
        b.factionId === this.playerFactionId &&
        !b.isConstructed &&
        dist(worldX, worldY, b.x, b.y) <= b.radius + 10,
    );
    if (ownBlueprint) {
      let assignedAny = false;
      for (const u of selectedUnits) {
        if (u.def.canBuild) {
          u.orderBuild(ownBlueprint.id);
          assignedAny = true;
        }
      }
      if (assignedAny) {
        this.events.onSound('command');
        return { kind: 'build', x: ownBlueprint.x, y: ownBlueprint.y };
      }
    }

    // 4. Resource node
    const node = nodes.find((n) => !n.depleted && dist(worldX, worldY, n.x, n.y) <= n.radius + 12);
    if (node) {
      const workers = selectedUnits.filter((u) => u.def.canGather);
      const others = selectedUnits.filter((u) => !u.def.canGather);
      for (const w of workers) w.orderGather(node.id);
      if (others.length > 0) this.issueFormationMove(others, node.x, node.y, true);
      this.events.onSound('command');
      return { kind: workers.length > 0 ? 'gather' : 'move', x: node.x, y: node.y };
    }

    // 4b. Right-clicking a captured Territory Outpost flag assigns Workers to its nearest resource!
    const ownFlag = territories.find(
      (f) => f.ownerId === this.playerFactionId && dist(worldX, worldY, f.x, f.y) <= f.radius + 16,
    );
    if (ownFlag) {
      const workers = selectedUnits.filter((u) => u.def.canGather);
      const others = selectedUnits.filter((u) => !u.def.canGather);
      const nearNode = nodes
        .filter((n) => !n.depleted && dist(ownFlag.x, ownFlag.y, n.x, n.y) < 320)
        .sort((a, b) => dist(ownFlag.x, ownFlag.y, a.x, a.y) - dist(ownFlag.x, ownFlag.y, b.x, b.y))[0];
      if (workers.length > 0 && nearNode) {
        for (const w of workers) w.orderGather(nearNode.id);
        if (others.length > 0) this.issueFormationMove(others, ownFlag.x, ownFlag.y, true);
        this.events.onSound('command');
        return { kind: 'gather', x: nearNode.x, y: nearNode.y };
      }
    }

    // 5. Move in formation
    this.issueFormationMove(selectedUnits, worldX, worldY, false);
    this.events.onSound('command');
    return { kind: 'move', x: worldX, y: worldY };
  }

  issueFormationMove(
    selectedUnits: Unit[],
    targetX: number,
    targetY: number,
    attackMove: boolean,
    formation: FormationType = this.activeFormation,
    pathfinding: PathfindingSystem | undefined = this.pathfinding,
  ): void {
    const avgX = selectedUnits.reduce((s, u) => s + u.x, 0) / Math.max(1, selectedUnits.length);
    const avgY = selectedUnits.reduce((s, u) => s + u.y, 0) / Math.max(1, selectedUnits.length);
    const facing = Math.atan2(targetY - avgY, targetX - avgX);
    const offsets = computeTacticalFormationOffsets(selectedUnits, formation, facing, pathfinding, targetX, targetY);
    selectedUnits.forEach((unit, idx) => {
      const off = offsets[idx];
      const tx = Math.max(24, Math.min(MAP_WIDTH - 24, targetX + off.x));
      const ty = Math.max(24, Math.min(MAP_HEIGHT - 24, targetY + off.y));
      unit.orderMove(tx, ty, attackMove);
      if (unit.factionId === this.playerFactionId) unit.markManualOrder();
    });
  }

  issuePatrol(worldX: number, worldY: number, units: Unit[]): boolean {
    const selected = this.getSelectedPlayerUnits(units);
    if (selected.length === 0) return false;
    const offsets = computeFormationOffsets(selected.length, 28);
    selected.forEach((u, i) => {
      u.orderPatrol(worldX + offsets[i].x, worldY + offsets[i].y);
      u.markManualOrder();
    });
    this.events.onSound('command');
    return true;
  }

  issueDefendArea(worldX: number, worldY: number, units: Unit[], guardPostId: number | null = null): boolean {
    const selected = this.getSelectedPlayerUnits(units);
    if (selected.length === 0) return false;
    const offsets = computeFormationOffsets(selected.length, 32);
    selected.forEach((u, i) => {
      u.orderDefendArea(worldX + offsets[i].x, worldY + offsets[i].y, guardPostId);
      u.markManualOrder();
    });
    this.events.onSound('command');
    return true;
  }

  issueRetreat(safeX: number, safeY: number, units: Unit[]): boolean {
    const selected = this.getSelectedPlayerUnits(units);
    if (selected.length === 0) return false;
    const offsets = computeFormationOffsets(selected.length, 28);
    selected.forEach((u, i) => {
      u.orderRetreat(safeX + offsets[i].x, safeY + offsets[i].y);
      u.markManualOrder();
    });
    this.events.onSound('command');
    return true;
  }
}

export function computeFormationOffsets(count: number, spacing = 30): WorldPoint[] {
  if (count <= 1) return [{ x: 0, y: 0 }];
  const cols = Math.ceil(Math.sqrt(count));
  const offsets: WorldPoint[] = [];

  for (let i = 0; i < count; i++) {
    const col = i % cols;
    const row = Math.floor(i / cols);
    offsets.push({
      x: (col - (cols - 1) / 2) * spacing,
      y: (row - (Math.ceil(count / cols) - 1) / 2) * spacing,
    });
  }
  return offsets;
}
