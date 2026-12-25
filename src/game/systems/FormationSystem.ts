import type { FormationType, WorldPoint } from '../../types/game';
import type { Unit } from '../entities/Unit';
import type { PathfindingSystem } from './PathfindingSystem';

/**
 * Computes tactical formation offsets for any squad size and formation type:
 * - Line: broad front row maximizing engagement width
 * - Defensive: protective ring placing fragile Medics/Archers inside
 * - Wedge: pointed chevron led by Tanks/Soldiers/Commander
 * - Spread: wide loose grid reducing AoE/Bomber splash damage
 */
export function computeTacticalFormationOffsets(
  units: Unit[],
  formation: FormationType,
  facingAngle = 0,
  pathfinding?: PathfindingSystem,
  anchorX?: number,
  anchorY?: number,
): WorldPoint[] {
  const count = units.length;
  if (count <= 1) return [{ x: 0, y: 0 }];

  const fwdX = Math.cos(facingAngle);
  const fwdY = Math.sin(facingAngle);
  const rightX = -fwdY;
  const rightY = fwdX;

  const rotateOffset = (localForward: number, localRight: number): WorldPoint => ({
    x: fwdX * localForward + rightX * localRight,
    y: fwdY * localForward + rightY * localRight,
  });

  // Sort roles so heavy frontline units take front/outer spots and support stays safe!
  const roleWeight = (u: Unit): number => {
    if (u.unitType === 'tank' || u.unitType === 'royal_guard' || u.unitType === 'commander') return 0;
    if (u.unitType === 'soldier' || u.unitType === 'siege_beetle') return 1;
    if (u.unitType === 'assassin' || u.unitType === 'bomber' || u.unitType === 'scout') return 2;
    if (u.unitType === 'archer' || u.unitType === 'spitter') return 3;
    return 4; // medic / worker inside/back
  };

  const order = units.map((_, idx) => idx).sort((a, b) => roleWeight(units[a]) - roleWeight(units[b]));
  const rawOffsets: WorldPoint[] = new Array(count).fill({ x: 0, y: 0 });

  if (formation === 'line') {
    const spacing = 34;
    const cols = Math.min(count, Math.max(3, Math.ceil(count * 0.7)));
    order.forEach((origIdx, rank) => {
      const col = rank % cols;
      const row = Math.floor(rank / cols);
      const localRight = (col - (Math.min(cols, count - row * cols) - 1) / 2) * spacing;
      const localFwd = -row * 34;
      rawOffsets[origIdx] = rotateOffset(localFwd, localRight);
    });
  } else if (formation === 'defensive') {
    const inner = Math.max(1, Math.floor(count * 0.35));
    order.forEach((origIdx, rank) => {
      if (rank >= count - inner && count >= 4) {
        const innerIdx = rank - (count - inner);
        const a = (innerIdx / inner) * Math.PI * 2;
        rawOffsets[origIdx] = { x: Math.cos(a) * 20, y: Math.sin(a) * 20 };
      } else {
        const outerCount = count >= 4 ? count - inner : count;
        const a = (rank / outerCount) * Math.PI * 2 + facingAngle;
        const r = Math.max(46, outerCount * 8);
        rawOffsets[origIdx] = { x: Math.cos(a) * r, y: Math.sin(a) * r };
      }
    });
  } else if (formation === 'wedge') {
    order.forEach((origIdx, rank) => {
      if (rank === 0) {
        rawOffsets[origIdx] = rotateOffset(24, 0);
      } else {
        const row = Math.ceil(rank / 2);
        const side = rank % 2 === 1 ? -1 : 1;
        rawOffsets[origIdx] = rotateOffset(24 - row * 30, side * row * 28);
      }
    });
  } else {
    // Spread (wide loose spacing to avoid Bomber & splash damage)
    const spacing = 54;
    const cols = Math.ceil(Math.sqrt(count));
    order.forEach((origIdx, rank) => {
      const col = rank % cols;
      const row = Math.floor(rank / cols);
      const localRight = (col - (cols - 1) / 2) * spacing;
      const localFwd = -(row - (Math.ceil(count / cols) - 1) / 2) * spacing;
      rawOffsets[origIdx] = rotateOffset(localFwd, localRight);
    });
  }

  // Nudge blocked obstacle offsets gently outward if pathfinding grid is provided
  if (pathfinding && anchorX !== undefined && anchorY !== undefined) {
    return rawOffsets.map((off) => {
      const wx = anchorX + off.x;
      const wy = anchorY + off.y;
      const tx = Math.floor(wx / pathfinding.tileSize);
      const ty = Math.floor(wy / pathfinding.tileSize);
      if (!pathfinding.isTileBlocked(tx, ty)) return off;
      return { x: off.x * 0.4, y: off.y * 0.4 };
    });
  }

  return rawOffsets;
}
