import { MAP_CENTER, WORLD_EVENT_CONFIG } from '../../config/constants';
import type {
  ActiveWorldEventSnapshot,
  GameEventBus,
  WeatherId,
  WorldEventType,
} from '../../types/game';
import { ResourceNode } from '../entities/ResourceNode';
import type { Unit } from '../entities/Unit';
import { clamp, dist } from '../utils/noise';
import type { ResourceSystem } from './ResourceSystem';

export interface SunbeamCircle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
}

export interface FloodLane {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  width: number;
  pushX: number;
  pushY: number;
}

/**
 * Triggers readable human & nature micro-world events every ~2 minutes:
 * 1. Dropped Feast (giant Fallen Ice Cream / Crushed Biscuit -> 1250 Food jackpot!)
 * 2. Garden Hose Flood (winding lane slowing -45% & pushing units downstream for ~35s)
 * 3. Magnifying Sunbeam (drifting focal circles burning everyone EXCEPT Red Fire Ants!)
 */
export class WorldEventSystem {
  activeEvent: ActiveWorldEventSnapshot | null = null;
  feastKind: 'ice_cream' | 'biscuit' | null = null;
  feastPos: { x: number; y: number } | null = null;
  floodLane: FloodLane | null = null;
  sunbeams: SunbeamCircle[] = [];

  private nextEventTimer: number = WORLD_EVENT_CONFIG.firstEventDelay;
  private eventIndex = 0;
  private burnAccum = 0;
  private nextId: () => number;
  private events: GameEventBus;
  private resourceSystem: ResourceSystem;

  constructor(nextId: () => number, events: GameEventBus, resourceSystem: ResourceSystem) {
    this.nextId = nextId;
    this.events = events;
    this.resourceSystem = resourceSystem;
  }

  reset(): void {
    this.activeEvent = null;
    this.feastKind = null;
    this.feastPos = null;
    this.floodLane = null;
    this.sunbeams = [];
    this.nextEventTimer = WORLD_EVENT_CONFIG.firstEventDelay;
    this.eventIndex = 0;
    this.burnAccum = 0;
  }

  update(dt: number, weather: WeatherId, units: Unit[], isVisibleToPlayer: (x: number, y: number) => boolean): void {
    if (this.activeEvent) {
      this.activeEvent.remainingSeconds -= dt;
      if (this.activeEvent.type === 'hose_flood' && this.floodLane) {
        this.applyFloodEffect(dt, units, this.floodLane);
      } else if (this.activeEvent.type === 'sunbeam') {
        this.applySunbeamEffect(dt, units, isVisibleToPlayer);
      }

      if (this.activeEvent.remainingSeconds <= 0) {
        this.activeEvent = null;
        this.floodLane = null;
        this.sunbeams = [];
      }
      return;
    }

    this.nextEventTimer -= dt;
    if (this.nextEventTimer <= 0) {
      this.nextEventTimer =
        WORLD_EVENT_CONFIG.minInterval +
        Math.random() * (WORLD_EVENT_CONFIG.maxInterval - WORLD_EVENT_CONFIG.minInterval);

      // Prefer Sunbeam during Heatwave, otherwise rotate Feast -> Flood -> Sunbeam
      const pool: WorldEventType[] = ['dropped_feast', 'hose_flood', 'sunbeam'];
      const chosen: WorldEventType =
        weather === 'heatwave' ? 'sunbeam' : pool[this.eventIndex % pool.length];
      this.eventIndex += 1;
      this.triggerEvent(chosen);
    }
  }

  private triggerEvent(type: WorldEventType): void {
    if (type === 'dropped_feast') {
      const a = Math.random() * Math.PI * 2;
      const r = 300 + Math.random() * 520;
      const fx = clamp(MAP_CENTER.x + Math.cos(a) * r, 1600, 4800);
      const fy = clamp(MAP_CENTER.y + Math.sin(a) * r, 1600, 4800);
      const isIceCream = Math.random() < 0.5;
      const label = isIceCream ? 'Fallen Ice Cream' : 'Crushed Biscuit';
      this.feastKind = isIceCream ? 'ice_cream' : 'biscuit';
      this.feastPos = { x: fx, y: fy };

      this.resourceSystem.nodes.push(
        new ResourceNode(this.nextId(), 'food', fx, fy, WORLD_EVENT_CONFIG.feastAmount),
      );
      this.activeEvent = { type, name: `Dropped Feast: ${label}!`, remainingSeconds: 30, x: fx, y: fy, radius: 72 };
      this.events.onRaidAlert(`WORLD EVENT: ${label} dropped! (1250 Food)`);
      this.events.onMinimapPing(fx, fy, '#facc15');
      this.events.onSound('levelup');
      return;
    }

    if (type === 'hose_flood') {
      const horiz = Math.random() < 0.5;
      const lane = horiz
        ? { x1: 1100, y1: 3120 + (Math.random() - 0.5) * 400, x2: 5300, y2: 3280 + (Math.random() - 0.5) * 400, width: 170 }
        : { x1: 3120 + (Math.random() - 0.5) * 400, y1: 1100, x2: 3280 + (Math.random() - 0.5) * 400, y2: 5300, width: 170 };
      const dx = lane.x2 - lane.x1;
      const dy = lane.y2 - lane.y1;
      const len = Math.hypot(dx, dy) || 1;
      this.floodLane = {
        ...lane,
        pushX: (dx / len) * WORLD_EVENT_CONFIG.floodPushSpeed,
        pushY: (dy / len) * WORLD_EVENT_CONFIG.floodPushSpeed,
      };
      this.activeEvent = {
        type,
        name: 'Garden Hose Flood!',
        remainingSeconds: WORLD_EVENT_CONFIG.floodDuration,
        x: MAP_CENTER.x,
        y: MAP_CENTER.y,
        radius: lane.width,
      };
      this.events.onRaidAlert('WORLD EVENT: Garden Hose Flood rushing across mid-map!');
      this.events.onMinimapPing(MAP_CENTER.x, MAP_CENTER.y, '#38bdf8');
      this.events.onSound('weather');
      return;
    }

    // Magnifying Sunbeam (2-3 drifting focal burn circles; Red Fire Ants immune!)
    this.sunbeams = [0, 1, 2].map((idx) => ({
      x: MAP_CENTER.x + (idx - 1) * 520,
      y: MAP_CENTER.y + (Math.random() - 0.5) * 600,
      vx: (Math.random() - 0.5) * 90,
      vy: (Math.random() - 0.5) * 90,
      radius: WORLD_EVENT_CONFIG.sunbeamRadius,
    }));
    this.activeEvent = {
      type,
      name: 'Magnifying Sunbeams!',
      remainingSeconds: WORLD_EVENT_CONFIG.sunbeamDuration,
      x: MAP_CENTER.x,
      y: MAP_CENTER.y,
      radius: WORLD_EVENT_CONFIG.sunbeamRadius,
    };
    this.events.onRaidAlert('WORLD EVENT: Magnifying Sunbeams! (Fire Ants immune)');
    this.events.onMinimapPing(MAP_CENTER.x, MAP_CENTER.y, '#f97316');
    this.events.onSound('weather');
  }

  private applyFloodEffect(dt: number, units: Unit[], lane: FloodLane): void {
    const abx = lane.x2 - lane.x1;
    const aby = lane.y2 - lane.y1;
    const abLenSq = abx * abx + aby * aby || 1;
    const halfW = lane.width / 2;

    for (const u of units) {
      if (!u.alive) continue;
      const t = clamp(((u.x - lane.x1) * abx + (u.y - lane.y1) * aby) / abLenSq, 0, 1);
      const px = lane.x1 + abx * t;
      const py = lane.y1 + aby * t;
      if (dist(u.x, u.y, px, py) <= halfW) {
        u.applyWebSlow(0.35); // Reuse 45% slow cleanly!
        u.x = clamp(u.x + lane.pushX * dt, 24, 6376);
        u.y = clamp(u.y + lane.pushY * dt, 24, 6376);
      }
    }
  }

  private applySunbeamEffect(dt: number, units: Unit[], isVisibleToPlayer: (x: number, y: number) => boolean): void {
    this.burnAccum += WORLD_EVENT_CONFIG.sunbeamDps * dt;
    const tick = this.burnAccum >= 1 ? Math.floor(this.burnAccum) : 0;
    if (tick > 0) this.burnAccum -= tick;

    for (const beam of this.sunbeams) {
      beam.x += beam.vx * dt;
      beam.y += beam.vy * dt;
      if (beam.x < 1200 || beam.x > 5200) beam.vx *= -1;
      if (beam.y < 1200 || beam.y > 5200) beam.vy *= -1;

      if (tick <= 0) continue;
      for (const u of units) {
        if (!u.alive || u.factionId === 'red_fire_ants') continue; // Red Fire Ants immune!
        if (dist(u.x, u.y, beam.x, beam.y) <= beam.radius) {
          u.applyBurn(WORLD_EVENT_CONFIG.sunbeamDps, 1.5);
          if (isVisibleToPlayer(u.x, u.y)) {
            this.events.onFloatingText({
              x: u.x,
              y: u.y - u.radius - 6,
              text: `-${tick}`,
              color: '#fdba74',
              size: 11,
              vy: -24,
              duration: 0.55,
            });
          }
        }
      }
    }
  }
}
