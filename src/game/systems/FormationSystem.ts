import type { FactionId, FormationType, WorldPoint } from '../../types/game';
import type { Unit } from '../entities/Unit';
import { dist } from '../utils/noise';
import type { PathfindingSystem } from './PathfindingSystem';

export interface ActiveFormationGroup {
  id: number;
  factionId: FactionId;
  formation: FormationType;
  leaderId: number;
  memberIds: number[];
  facingAngle: number;
  anchorX: number;
  anchorY: number;
  cohesion: number; // 0..100
  state: 'forming' | 'moving' | 'engaged' | 'regrouping' | 'broken';
}

/**
 * Computes tactical formation offsets for any squad size and all 7 formation types:
 * Line, Defensive Ring, Wedge, Spread, Column, Escort, and Siege Arc.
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

  const roleWeight = (u: Unit): number => {
    if (u.unitType === 'commander' || u.unitType === 'tank' || u.unitType === 'royal_guard') return 0;
    if (u.unitType === 'siege_beetle') return formation === 'siege' ? 0 : 1;
    if (u.unitType === 'soldier') return 1;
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
      rawOffsets[origIdx] = rotateOffset(-row * 34, localRight);
    });
  } else if (formation === 'column') {
    const cols = count >= 8 ? 2 : 1;
    order.forEach((origIdx, rank) => {
      const col = rank % cols;
      const row = Math.floor(rank / cols);
      const localRight = cols === 1 ? 0 : (col === 0 ? -16 : 16);
      rawOffsets[origIdx] = rotateOffset(-row * 32, localRight);
    });
  } else if (formation === 'escort') {
    order.forEach((origIdx, rank) => {
      if (rank === count - 1) {
        rawOffsets[origIdx] = { x: 0, y: 0 };
      } else {
        const ring = Math.max(1, count - 1);
        const a = (rank / ring) * Math.PI * 2 + facingAngle;
        const r = Math.max(40, ring * 7);
        rawOffsets[origIdx] = { x: Math.cos(a) * r, y: Math.sin(a) * r };
      }
    });
  } else if (formation === 'siege') {
    order.forEach((origIdx, rank) => {
      const u = units[origIdx];
      const isArtillery = u.unitType === 'archer' || u.unitType === 'spitter' || u.unitType === 'medic';
      const arcAngle = ((rank - (count - 1) / 2) / Math.max(1, count - 1)) * 1.45;
      const rad = isArtillery ? -56 : 18;
      rawOffsets[origIdx] = rotateOffset(rad + Math.cos(arcAngle) * 20, Math.sin(arcAngle) * 76);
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

  if (pathfinding && anchorX !== undefined && anchorY !== undefined) {
    const aTx = Math.floor(anchorX / pathfinding.tileSize);
    const aTy = Math.floor(anchorY / pathfinding.tileSize);
    const corridorWidth = pathfinding.measureCorridorWidth(aTx, aTy, fwdX, fwdY);
    const compressForPassage = corridorWidth > 0 && corridorWidth <= 2;

    if (compressForPassage) {
      // Narrow passage / gate: temporarily compress squad into a clean sequential file!
      const colOffsets: WorldPoint[] = new Array(count).fill({ x: 0, y: 0 });
      order.forEach((origIdx, rank) => {
        colOffsets[origIdx] = rotateOffset(-rank * 28, 0);
      });
      return colOffsets;
    }

    return rawOffsets.map((off) => {
      const tx = Math.floor((anchorX + off.x) / pathfinding.tileSize);
      const ty = Math.floor((anchorY + off.y) / pathfinding.tileSize);
      if (!pathfinding.isTileBlocked(tx, ty)) return off;
      return { x: off.x * 0.4, y: off.y * 0.4 };
    });
  }

  return rawOffsets;
}

/**
 * Stateful Formation System (v5.0 Priority 4):
 * Tracks active squad formations with leader assignment, automatic leader failover,
 * cohesion scoring (0..100), and regrouping orders.
 */
export class FormationSystem {
  groups: ActiveFormationGroup[] = [];
  private nextId: () => number;
  private updateTimer = 0.6;

  constructor(nextId: () => number) {
    this.nextId = nextId;
  }

  reset(): void {
    this.groups = [];
    this.updateTimer = 0.6;
  }

  createOrUpdateGroup(
    factionId: FactionId,
    units: Unit[],
    formation: FormationType,
    facingAngle: number,
  ): ActiveFormationGroup | null {
    const valid = units.filter((u) => u.alive && u.factionId === factionId);
    if (valid.length < 2) return null;

    // Remove members from old groups cleanly
    for (const u of valid) {
      if (u.formationId !== null) {
        const old = this.groups.find((g) => g.id === u.formationId);
        if (old) old.memberIds = old.memberIds.filter((id) => id !== u.id);
      }
    }

    const leader = this.pickLeader(valid);
    let cx = 0;
    let cy = 0;
    for (const u of valid) {
      cx += u.x;
      cy += u.y;
    }
    cx /= valid.length;
    cy /= valid.length;

    const grp: ActiveFormationGroup = {
      id: this.nextId(),
      factionId,
      formation,
      leaderId: leader.id,
      memberIds: valid.map((u) => u.id),
      facingAngle,
      anchorX: cx,
      anchorY: cy,
      cohesion: 100,
      state: 'moving',
    };
    for (const u of valid) u.formationId = grp.id;
    this.groups.push(grp);
    return grp;
  }

  private pickLeader(units: Unit[]): Unit {
    const priority = (u: Unit): number => {
      if (u.unitType === 'commander') return 100;
      if (u.unitType === 'royal_guard') return 80;
      if (u.unitType === 'tank') return 70;
      if (u.unitType === 'soldier') return 50;
      return 20 + u.maxHp * 0.05;
    };
    return [...units].sort((a, b) => priority(b) - priority(a))[0];
  }

  update(dt: number, units: Unit[], pathfinding?: PathfindingSystem): void {
    this.updateTimer -= dt;
    if (this.updateTimer > 0) return;
    this.updateTimer = 0.75;

    for (const g of this.groups) {
      const aliveMembers = g.memberIds
        .map((id) => units.find((u) => u.alive && u.id === id))
        .filter((u): u is Unit => Boolean(u));
      g.memberIds = aliveMembers.map((u) => u.id);

      if (aliveMembers.length < 2) {
        g.state = 'broken';
        for (const u of aliveMembers) u.formationId = null;
        continue;
      }

      // Automatic leader succession if leader falls in combat!
      let leader = aliveMembers.find((u) => u.id === g.leaderId);
      if (!leader) {
        leader = this.pickLeader(aliveMembers);
        g.leaderId = leader.id;
        // Brief morale dip when squad leader dies
        for (const u of aliveMembers) {
          u.morale = Math.max(20, u.morale - 12);
        }
      }

      g.anchorX = leader.x;
      g.anchorY = leader.y;
      g.facingAngle = leader.angle;

      // Evaluate cohesion against expected tactical slots
      const offsets = computeTacticalFormationOffsets(
        aliveMembers,
        g.formation,
        g.facingAngle,
        pathfinding,
        g.anchorX,
        g.anchorY,
      );
      let inSlot = 0;
      let engagedCount = 0;
      for (let i = 0; i < aliveMembers.length; i++) {
        const u = aliveMembers[i];
        const expectedX = g.anchorX + offsets[i].x;
        const expectedY = g.anchorY + offsets[i].y;
        const err = dist(u.x, u.y, expectedX, expectedY);
        if (err <= 68) inSlot += 1;
        if (u.state === 'attacking' || u.state === 'chasing') engagedCount += 1;
      }
      g.cohesion = Math.round((inSlot / aliveMembers.length) * 100);
      g.state = engagedCount > 0 ? 'engaged' : g.cohesion < 55 ? 'regrouping' : 'moving';

      // Gentle regrouping when idle & scattered
      if (g.state === 'regrouping' && engagedCount === 0) {
        for (let i = 0; i < aliveMembers.length; i++) {
          const u = aliveMembers[i];
          if (u.state === 'idle' && dist(u.x, u.y, g.anchorX + offsets[i].x, g.anchorY + offsets[i].y) > 75) {
            u.orderMove(g.anchorX + offsets[i].x, g.anchorY + offsets[i].y, true);
          }
        }
      }
    }
    this.groups = this.groups.filter((g) => g.state !== 'broken');
  }

  getPlayerGroupStats(units: Unit[]): { cohesion: number; leaderHpPct: number } {
    const selectedIds = new Set(units.filter((u) => u.alive && u.selected).map((u) => u.id));
    if (selectedIds.size === 0) return { cohesion: 100, leaderHpPct: 1 };
    const grp = this.groups.find((g) => g.memberIds.some((id) => selectedIds.has(id)));
    if (!grp) return { cohesion: 100, leaderHpPct: 1 };
    const leader = units.find((u) => u.alive && u.id === grp.leaderId);
    return { cohesion: grp.cohesion, leaderHpPct: leader ? leader.hp / leader.maxHp : 0 };
  }
}
