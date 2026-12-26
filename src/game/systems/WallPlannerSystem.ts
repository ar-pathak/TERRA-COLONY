import { FACTIONS } from '../../config/factions';
import { isWallBuildingType } from '../../config/fortifications';
import type { BuildingType, FactionId, ResourceBundle, WallPlanCell, WallPlanSummary } from '../../types/game';
import type { Building } from '../entities/Building';
import type { ResourceNode } from '../entities/ResourceNode';

export const MAX_BULK_WALL_CELLS = 120;

export interface WallPlanResult {
  cells: WallPlanCell[];
  connectingWallIds: number[];
  summary: WallPlanSummary;
}

/**
 * Pure, DOM-free Smart Wall Placement, Area Perimeter Generation, Path Planning,
 * Adjacency Preview Masking & Resource-Aware Shortage Engine.
 * (Encapsulates AreaSelectionController, WallAdjacencySystem & WallPlacementController math.)
 */
export function snapToWallGrid(x: number, y: number, spacing: number): { x: number; y: number } {
  return {
    x: Math.round(x / spacing) * spacing,
    y: Math.round(y / spacing) * spacing,
  };
}

export function getWallGridSpacing(factionId: FactionId, wallType: BuildingType): number {
  const def = FACTIONS[factionId].buildings[wallType];
  return Math.max(36, Math.round(def.radius * 2 + 4));
}

/**
 * Generates perimeter-only grid coordinates for a rectangular drag selection.
 * Never fills interior tiles; caps total segments cleanly at MAX_BULK_WALL_CELLS.
 */
export function generateRectPerimeterCells(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  spacing: number,
): Array<{ gx: number; gy: number; x: number; y: number }> {
  const gxMin = Math.round(Math.min(x1, x2) / spacing);
  const gxMax = Math.round(Math.max(x1, x2) / spacing);
  const gyMin = Math.round(Math.min(y1, y2) / spacing);
  const gyMax = Math.round(Math.max(y1, y2) / spacing);

  const out: Array<{ gx: number; gy: number; x: number; y: number }> = [];
  const push = (gx: number, gy: number) => {
    if (out.length >= MAX_BULK_WALL_CELLS) return;
    out.push({ gx, gy, x: gx * spacing, y: gy * spacing });
  };

  if (gxMin === gxMax && gyMin === gyMax) {
    push(gxMin, gyMin);
    return out;
  }

  // Top edge (L -> R)
  for (let gx = gxMin; gx <= gxMax; gx++) push(gx, gyMin);
  // Right edge (T+1 -> B)
  for (let gy = gyMin + 1; gy <= gyMax; gy++) push(gxMax, gy);
  // Bottom edge (R-1 -> L)
  if (gyMax > gyMin) {
    for (let gx = gxMax - 1; gx >= gxMin; gx--) push(gx, gyMax);
  }
  // Left edge (B-1 -> T+1)
  if (gxMax > gxMin) {
    for (let gy = gyMax - 1; gy >= gyMin + 1; gy--) push(gxMin, gy);
  }
  return out;
}

/**
 * Generates an orthogonal/cardinal-connected wall path linking consecutive clicked waypoints.
 * Using Manhattan stepping ensures every adjacent wall connects seamlessly with no diagonal gaps.
 */
export function generatePathCells(
  waypoints: Array<{ x: number; y: number }>,
  spacing: number,
): Array<{ gx: number; gy: number; x: number; y: number }> {
  if (waypoints.length === 0) return [];
  const seen = new Set<string>();
  const out: Array<{ gx: number; gy: number; x: number; y: number }> = [];

  const push = (gx: number, gy: number) => {
    const key = `${gx},${gy}`;
    if (seen.has(key) || out.length >= MAX_BULK_WALL_CELLS) return;
    seen.add(key);
    out.push({ gx, gy, x: gx * spacing, y: gy * spacing });
  };

  let curGx = Math.round(waypoints[0].x / spacing);
  let curGy = Math.round(waypoints[0].y / spacing);
  push(curGx, curGy);

  for (let i = 1; i < waypoints.length; i++) {
    const tgtGx = Math.round(waypoints[i].x / spacing);
    const tgtGy = Math.round(waypoints[i].y / spacing);
    while (curGx !== tgtGx || curGy !== tgtGy) {
      if (out.length >= MAX_BULK_WALL_CELLS) break;
      const dx = tgtGx - curGx;
      const dy = tgtGy - curGy;
      if (Math.abs(dx) >= Math.abs(dy)) {
        curGx += Math.sign(dx);
      } else {
        curGy += Math.sign(dy);
      }
      push(curGx, curGy);
    }
  }
  return out;
}

/**
 * Computes a 4-bit cardinal connection bitmask (N=1, E=2, S=4, W=8) for a candidate wall
 * cell considering both sibling planned cells and existing allied walls.
 */
export function computePreviewMask(
  x: number,
  y: number,
  radius: number,
  plannedCoords: ReadonlySet<string>,
  gx: number,
  gy: number,
  existingWalls: Building[],
  factionId: FactionId,
): { mask: number; connectedIds: number[] } {
  let mask = 0;
  if (plannedCoords.has(`${gx},${gy - 1}`)) mask |= 1;
  if (plannedCoords.has(`${gx + 1},${gy}`)) mask |= 2;
  if (plannedCoords.has(`${gx},${gy + 1}`)) mask |= 4;
  if (plannedCoords.has(`${gx - 1},${gy}`)) mask |= 8;

  const connectedIds: number[] = [];
  for (let i = 0; i < existingWalls.length; i++) {
    const w = existingWalls[i];
    if (!w.alive || w.factionId !== factionId) continue;
    const dx = w.x - x;
    const dy = w.y - y;
    const d = Math.hypot(dx, dy);
    if (d > radius + w.radius + 38) continue;
    connectedIds.push(w.id);
    if (Math.abs(dy) >= Math.abs(dx)) {
      if (dy < 0) mask |= 1;
      else mask |= 4;
    } else {
      if (dx > 0) mask |= 2;
      else mask |= 8;
    }
  }
  return { mask, connectedIds };
}

/**
 * Evaluates every planned wall cell against real placement rules and live colony resources.
 * Never allows negative resources or free construction: segments beyond budget become
 * 'unaffordable' and exact resource shortages are reported.
 */
export function planBulkWalls(
  factionId: FactionId,
  wallType: BuildingType,
  rawCells: Array<{ gx: number; gy: number; x: number; y: number }>,
  buildings: Building[],
  _nodes: ResourceNode[],
  stockpile: ResourceBundle,
  canPlaceFn: (x: number, y: number) => { valid: boolean; reason?: string },
): WallPlanResult {
  const def = FACTIONS[factionId].buildings[wallType];
  const unitCost: ResourceBundle = def.cost;
  const existingWalls = buildings.filter((b) => b.alive && isWallBuildingType(b.buildingType));
  const plannedKeys = new Set(rawCells.map((c) => `${c.gx},${c.gy}`));
  const connectingSet = new Set<number>();

  let remFood = Math.floor(stockpile.food);
  let remMat = Math.floor(stockpile.material);
  let remWater = Math.floor(stockpile.water);

  let affordableCount = 0;
  let unaffordableCount = 0;
  let invalidCount = 0;

  const cells: WallPlanCell[] = [];
  for (let i = 0; i < rawCells.length; i++) {
    const rc = rawCells[i];
    const check = canPlaceFn(rc.x, rc.y);
    const { mask, connectedIds } = computePreviewMask(
      rc.x,
      rc.y,
      def.radius,
      plannedKeys,
      rc.gx,
      rc.gy,
      existingWalls,
      factionId,
    );

    if (!check.valid) {
      invalidCount += 1;
      cells.push({
        gx: rc.gx,
        gy: rc.gy,
        x: rc.x,
        y: rc.y,
        status: 'invalid',
        mask,
        reason: check.reason,
      });
      continue;
    }

    for (const id of connectedIds) connectingSet.add(id);

    const canPay =
      remFood >= unitCost.food &&
      remMat >= unitCost.material &&
      remWater >= unitCost.water;

    if (canPay) {
      remFood -= unitCost.food;
      remMat -= unitCost.material;
      remWater -= unitCost.water;
      affordableCount += 1;
      cells.push({ gx: rc.gx, gy: rc.gy, x: rc.x, y: rc.y, status: 'affordable', mask });
    } else {
      unaffordableCount += 1;
      cells.push({
        gx: rc.gx,
        gy: rc.gy,
        x: rc.x,
        y: rc.y,
        status: 'unaffordable',
        mask,
        reason: 'Insufficient resources',
      });
    }
  }

  const validCount = affordableCount + unaffordableCount;
  const totalRequired: ResourceBundle = {
    food: validCount * unitCost.food,
    material: validCount * unitCost.material,
    water: validCount * unitCost.water,
  };
  const affordableCost: ResourceBundle = {
    food: affordableCount * unitCost.food,
    material: affordableCount * unitCost.material,
    water: affordableCount * unitCost.water,
  };
  const shortage: ResourceBundle = {
    food: Math.max(0, totalRequired.food - Math.floor(stockpile.food)),
    material: Math.max(0, totalRequired.material - Math.floor(stockpile.material)),
    water: Math.max(0, totalRequired.water - Math.floor(stockpile.water)),
  };

  return {
    cells,
    connectingWallIds: Array.from(connectingSet),
    summary: {
      wallType,
      mode: 'rect',
      totalCells: cells.length,
      affordableCount,
      unaffordableCount,
      invalidCount,
      connectingCount: connectingSet.size,
      totalCost: affordableCost,
      shortage,
      remainingAfter: {
        food: Math.max(0, remFood),
        material: Math.max(0, remMat),
        water: Math.max(0, remWater),
      },
    },
  };
}
