import type { FactionId, GameEventBus, WorldPoint } from '../../types/game';
import type { Building } from '../entities/Building';
import type { ResourceNode } from '../entities/ResourceNode';
import type { Unit } from '../entities/Unit';
import { dist } from '../utils/noise';

/**
 * Manages entity selection (click, shift-toggle, drag box) and contextual
 * right-click RTS orders with clean formation offsets so units never stack.
 */
export class SelectionSystem {
  selectedUnitIds = new Set<number>();
  selectedBuildingId: number | null = null;
  selectedResourceId: number | null = null;

  private playerFactionId: FactionId;
  private events: GameEventBus;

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

  syncFlags(units: Unit[], buildings: Building[], nodes: ResourceNode[]): void {
    for (const u of units) {
      u.selected = u.alive && this.selectedUnitIds.has(u.id);
      if (!u.alive && this.selectedUnitIds.has(u.id)) {
        this.selectedUnitIds.delete(u.id);
      }
    }
    for (const b of buildings) {
      b.selected = b.alive && b.id === this.selectedBuildingId;
      if (!b.alive && b.id === this.selectedBuildingId) {
        this.selectedBuildingId = null;
      }
    }
    for (const n of nodes) {
      n.selected = !n.depleted && n.id === this.selectedResourceId;
      if (n.depleted && n.id === this.selectedResourceId) {
        this.selectedResourceId = null;
      }
    }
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
  ): void {
    // 1. Prioritize player units under cursor, then enemy units
    let hitUnit: Unit | null = null;
    let bestD = Infinity;
    for (const u of units) {
      if (!u.alive) continue;
      const d = dist(worldX, worldY, u.x, u.y);
      const hitRadius = u.radius + 9;
      if (d <= hitRadius && d < bestD) {
        // Favor player units when overlapping
        if (!hitUnit || (u.factionId === this.playerFactionId && hitUnit.factionId !== this.playerFactionId) || (u.factionId === hitUnit.factionId)) {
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
      return;
    }

    // 2. Check buildings
    for (const b of buildings) {
      if (!b.alive) continue;
      if (dist(worldX, worldY, b.x, b.y) <= b.radius + 6) {
        this.selectedUnitIds.clear();
        this.selectedResourceId = null;
        this.selectedBuildingId = b.id;
        this.events.onSound('select');
        this.syncFlags(units, buildings, nodes);
        return;
      }
    }

    // 3. Check resource nodes
    for (const n of nodes) {
      if (n.depleted) continue;
      if (dist(worldX, worldY, n.x, n.y) <= n.radius + 8) {
        this.selectedUnitIds.clear();
        this.selectedBuildingId = null;
        this.selectedResourceId = n.id;
        this.events.onSound('select');
        this.syncFlags(units, buildings, nodes);
        return;
      }
    }

    // Clicked empty ground
    if (!additive) {
      this.clear(units, buildings, nodes);
    }
  }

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
      if (!additive) {
        this.selectedUnitIds.clear();
      }
      this.selectedBuildingId = null;
      this.selectedResourceId = null;
      for (const u of matched) {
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

  /**
   * Issues contextual right-click orders to selected player units (or sets building rally point).
   */
  issueRightClickOrder(
    worldX: number,
    worldY: number,
    units: Unit[],
    buildings: Building[],
    nodes: ResourceNode[],
  ): { kind: 'move' | 'gather' | 'attack' | 'build' | 'rally' | 'none'; x: number; y: number } {
    const selectedUnits = this.getSelectedPlayerUnits(units);

    // Building rally point if a player production building is selected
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

    // 1. Check enemy unit target
    const enemyUnit = units.find(
      (u) => u.alive && u.factionId !== this.playerFactionId && dist(worldX, worldY, u.x, u.y) <= u.radius + 13,
    );
    if (enemyUnit) {
      for (const u of selectedUnits) {
        u.orderAttackUnit(enemyUnit.id);
      }
      this.events.onSound('command');
      return { kind: 'attack', x: enemyUnit.x, y: enemyUnit.y };
    }

    // 2. Check enemy building target
    const enemyBuilding = buildings.find(
      (b) => b.alive && b.factionId !== this.playerFactionId && dist(worldX, worldY, b.x, b.y) <= b.radius + 10,
    );
    if (enemyBuilding) {
      for (const u of selectedUnits) {
        u.orderAttackBuilding(enemyBuilding.id);
      }
      this.events.onSound('command');
      return { kind: 'attack', x: enemyBuilding.x, y: enemyBuilding.y };
    }

    // 3. Check unfinished friendly building (assign workers to build!)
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

    // 4. Check resource node (assign workers to gather, others move near it)
    const node = nodes.find((n) => !n.depleted && dist(worldX, worldY, n.x, n.y) <= n.radius + 12);
    if (node) {
      const workers = selectedUnits.filter((u) => u.def.canGather);
      const others = selectedUnits.filter((u) => !u.def.canGather);
      for (const w of workers) {
        w.orderGather(node.id);
      }
      if (others.length > 0) {
        this.issueFormationMove(others, node.x, node.y, true);
      }
      this.events.onSound('command');
      return { kind: workers.length > 0 ? 'gather' : 'move', x: node.x, y: node.y };
    }

    // 5. Move in formation
    this.issueFormationMove(selectedUnits, worldX, worldY, false);
    this.events.onSound('command');
    return { kind: 'move', x: worldX, y: worldY };
  }

  issueFormationMove(selectedUnits: Unit[], targetX: number, targetY: number, attackMove: boolean): void {
    const offsets = computeFormationOffsets(selectedUnits.length, 30);
    selectedUnits.forEach((unit, idx) => {
      const off = offsets[idx];
      const tx = Math.max(24, Math.min(3176, targetX + off.x));
      const ty = Math.max(24, Math.min(3176, targetY + off.y));
      unit.orderMove(tx, ty, attackMove);
    });
  }
}

export function computeFormationOffsets(count: number, spacing = 30): WorldPoint[] {
  if (count <= 1) return [{ x: 0, y: 0 }];
  const cols = Math.ceil(Math.sqrt(count));
  const rows = Math.ceil(count / cols);
  const offsets: WorldPoint[] = [];

  for (let i = 0; i < count; i++) {
    const col = i % cols;
    const row = Math.floor(i / cols);
    const ox = (col - (cols - 1) / 2) * spacing;
    const oy = (row - (rows - 1) / 2) * spacing;
    offsets.push({ x: ox, y: oy });
  }
  return offsets;
}
