import { CHAMBER_LIST, getChamberUpgradeCost, UNDERGROUND_CHAMBERS } from '../../config/underground';
import type {
  ChamberId,
  ChamberSnapshot,
  FactionId,
  GameEventBus,
  UndergroundSnapshot,
  WeatherId,
} from '../../types/game';
import type { ResourceSystem } from './ResourceSystem';

/**
 * Manages the player's Underground Nest cross-section:
 * - 6 upgradeable chambers (Royal Core, Fungus Garden, Larvae Nursery, Cistern, Barricade, Drainage)
 * - Dynamic Moisture (0..100%) driven by Rainstorm & Garden Hose Flood (floods at 100% without Drainage!)
 * - Steady Fungus Garden Food generation (60% Energy / 40% Protein) consuming minor Material + Water
 * - Surface HQ Entrance Breach alert timer
 */
export class UndergroundSystem {
  private levels: Record<ChamberId, number> = {
    royal_chamber: 1,
    fungus_garden: 0,
    larvae_nursery: 0,
    granary_cistern: 0,
    tunnel_barricade: 0,
    drainage_tunnel: 0,
  };
  private moisture = 35; // 0..100
  private flooded = false;
  private entranceSealed = false;
  private internalGuards = 0;
  private blockedTunnels = new Set<string>();
  private fungusTimer = 0;
  private surfaceBreachedTimer = 0;
  private resourceSystem: ResourceSystem;
  private events: GameEventBus;

  constructor(resourceSystem: ResourceSystem, events: GameEventBus) {
    this.resourceSystem = resourceSystem;
    this.events = events;
  }

  reset(): void {
    this.levels = {
      royal_chamber: 1,
      fungus_garden: 0,
      larvae_nursery: 0,
      granary_cistern: 0,
      tunnel_barricade: 0,
      drainage_tunnel: 0,
    };
    this.moisture = 35;
    this.flooded = false;
    this.entranceSealed = false;
    this.internalGuards = 0;
    this.blockedTunnels.clear();
    this.fungusTimer = 0;
    this.surfaceBreachedTimer = 0;
  }

  getLevel(id: ChamberId): number {
    return this.levels[id];
  }

  getTotalUpgradesCount(): number {
    return Math.max(0, Object.values(this.levels).reduce((s, v) => s + v, 0) - 1);
  }

  serialize(): {
    levels: Record<ChamberId, number>;
    moisture: number;
    flooded: boolean;
    entranceSealed: boolean;
    internalGuards: number;
    blockedTunnels: string[];
  } {
    return {
      levels: { ...this.levels },
      moisture: this.moisture,
      flooded: this.flooded,
      entranceSealed: this.entranceSealed,
      internalGuards: this.internalGuards,
      blockedTunnels: Array.from(this.blockedTunnels),
    };
  }

  deserialize(data?: ReturnType<UndergroundSystem['serialize']>): void {
    if (!data) return;
    this.levels = { ...data.levels };
    this.moisture = data.moisture;
    this.flooded = data.flooded;
    this.entranceSealed = data.entranceSealed;
    this.internalGuards = data.internalGuards;
    this.blockedTunnels = new Set(data.blockedTunnels);
  }

  isEntranceSealed(): boolean {
    return this.entranceSealed;
  }

  toggleEntranceSealed(): boolean {
    this.entranceSealed = !this.entranceSealed;
    this.events.onSound('select');
    this.events.onRaidAlert(
      this.entranceSealed
        ? 'Surface Entrance SEALED (-50% breach DMG, surface drop-off paused)'
        : 'Surface Entrance OPEN',
    );
    return this.entranceSealed;
  }

  toggleTunnelBlocked(tunnelKey: string): void {
    if (this.blockedTunnels.has(tunnelKey)) {
      this.blockedTunnels.delete(tunnelKey);
    } else {
      this.blockedTunnels.add(tunnelKey);
    }
    this.events.onSound('command');
  }

  adjustInternalGuards(delta: number): void {
    this.internalGuards = Math.max(0, Math.min(8, this.internalGuards + delta));
    this.events.onSound('select');
  }

  getInternalGuards(): number {
    return this.internalGuards;
  }

  getConnectedChambers(): ChamberId[] {
    const edges: Array<[ChamberId, ChamberId]> = [
      ['tunnel_barricade', 'royal_chamber'],
      ['royal_chamber', 'fungus_garden'],
      ['royal_chamber', 'larvae_nursery'],
      ['fungus_garden', 'granary_cistern'],
      ['larvae_nursery', 'drainage_tunnel'],
      ['granary_cistern', 'drainage_tunnel'],
    ];
    const adj = new Map<ChamberId, ChamberId[]>();
    for (const [a, b] of edges) {
      if (this.blockedTunnels.has(`${a}-${b}`) || this.blockedTunnels.has(`${b}-${a}`)) continue;
      adj.set(a, [...(adj.get(a) ?? []), b]);
      adj.set(b, [...(adj.get(b) ?? []), a]);
    }
    const visited = new Set<ChamberId>(['royal_chamber']);
    const queue: ChamberId[] = ['royal_chamber'];
    while (queue.length > 0) {
      const cur = queue.shift()!;
      for (const next of adj.get(cur) ?? []) {
        if (!visited.has(next)) {
          visited.add(next);
          queue.push(next);
        }
      }
    }
    return Array.from(visited);
  }

  notifySurfaceHQBreached(): void {
    this.surfaceBreachedTimer = 8.0;
  }

  getHQBonusHpMult(): number {
    return 1 + Math.max(0, this.levels.royal_chamber - 1) * 0.15;
  }

  getHQArmorBonus(): number {
    return Math.max(0, this.levels.royal_chamber - 1) * 2;
  }

  getBonusEggCap(): number {
    return this.levels.larvae_nursery * 4;
  }

  getEggSpeedMult(): number {
    const floodPenalty = this.flooded ? 0.7 : 1.0;
    return (1 + this.levels.larvae_nursery * 0.15) * floodPenalty;
  }

  getStorageBonus(): { food: number; material: number; water: number } {
    const lv = this.levels.granary_cistern;
    return {
      food: lv * 200,
      material: lv * 150,
      water: lv * 200,
    };
  }

  getUpkeepMult(): number {
    return Math.max(0.7, 1 - this.levels.granary_cistern * 0.1);
  }

  getBarricadeSpikeDamage(): number {
    return this.levels.tunnel_barricade * 12 + this.internalGuards * 4;
  }

  getBarricadeSlowDuration(): number {
    return this.levels.tunnel_barricade > 0 ? 2.5 : 0;
  }

  getFungusFoodPerMin(weather: WeatherId): number {
    const lv = this.levels.fungus_garden;
    if (lv <= 0) return 0;
    if (!this.getConnectedChambers().includes('fungus_garden')) return 0;
    let rate = lv * 22;
    if (weather === 'rain') rate *= 1.3;
    else if (weather === 'heatwave' && this.levels.granary_cistern === 0) rate *= 0.8;
    if (this.flooded) rate *= 0.7;
    return Math.round(rate);
  }

  upgradeChamber(id: ChamberId, playerFactionId: FactionId): boolean {
    const def = UNDERGROUND_CHAMBERS[id];
    const current = this.levels[id];
    if (current >= def.maxLevel) return false;
    const cost = getChamberUpgradeCost(id, current);
    if (!this.resourceSystem.spend(playerFactionId, cost)) {
      this.events.onSound('error');
      return false;
    }

    this.levels[id] = current + 1;
    this.events.onSound('build_complete');
    this.events.onRaidAlert(`Underground: ${def.name} Lv.${this.levels[id]}!`);
    return true;
  }

  update(
    dt: number,
    playerFactionId: FactionId,
    weather: WeatherId,
    hoseFloodActive: boolean,
    hqX: number,
    hqY: number,
  ): void {
    if (this.surfaceBreachedTimer > 0) {
      this.surfaceBreachedTimer = Math.max(0, this.surfaceBreachedTimer - dt);
    }

    // 1. Update Underground Moisture based on Rainstorm / Hose Flood / Drainage Tunnel
    const drainLv = this.levels.drainage_tunnel;
    let moistureDelta = 0;
    if (hoseFloodActive) {
      moistureDelta = drainLv > 0 ? -0.4 * drainLv : 3.8;
    } else if (weather === 'rain') {
      moistureDelta = drainLv > 0 ? -0.8 * drainLv : 2.4;
    } else if (weather === 'heatwave') {
      moistureDelta = -1.8 - drainLv * 0.5;
    } else {
      // Gently drift back toward cozy 35% humidity
      moistureDelta = (35 - this.moisture) * 0.06 - drainLv * 0.5;
    }
    this.moisture = Math.max(0, Math.min(100, this.moisture + moistureDelta * dt));

    if (!this.flooded && this.moisture >= 100 && drainLv === 0) {
      this.flooded = true;
      this.events.onRaidAlert('Underground Flooded! Build Drainage Tunnel (`) to stop -30% penalty!');
      this.events.onSound('weather');
    } else if (this.flooded && (this.moisture <= 80 || drainLv > 0)) {
      this.flooded = false;
    }

    // 2. Fungus Garden cultivation cycle (every 6 seconds = 0.1 min)
    const lv = this.levels.fungus_garden;
    if (lv <= 0) return;

    this.fungusTimer += dt;
    if (this.fungusTimer >= 6.0) {
      this.fungusTimer -= 6.0;
      const stock = this.resourceSystem.getStockpile(playerFactionId);
      const matCost = lv * 0.3; // 3 Mat/min per lv
      const waterCost = lv * 0.2; // 2 Water/min per lv
      if (stock.material >= matCost && stock.water >= waterCost) {
        stock.material = Math.max(0, stock.material - matCost);
        stock.water = Math.max(0, stock.water - waterCost);
        const totalFood = this.getFungusFoodPerMin(weather) * 0.1; // per 6s
        const energyFood = totalFood * 0.6;
        const proteinFood = totalFood * 0.4;
        if (energyFood > 0) {
          this.resourceSystem.deposit(playerFactionId, 'food', energyFood, hqX - 18, hqY - 36, false, 'energy');
        }
        if (proteinFood > 0) {
          this.resourceSystem.deposit(playerFactionId, 'food', proteinFood, hqX + 18, hqY - 36, false, 'protein');
        }
      }
    }
  }

  getSnapshot(playerFactionId: FactionId, weather: WeatherId): UndergroundSnapshot {
    const chambers: ChamberSnapshot[] = CHAMBER_LIST.map((def) => {
      const level = this.levels[def.id];
      const nextCost = level < def.maxLevel ? getChamberUpgradeCost(def.id, level) : null;
      const canAfford = nextCost ? this.resourceSystem.canAfford(playerFactionId, nextCost) : false;
      return {
        id: def.id,
        name: def.name,
        shortName: def.shortName,
        level,
        maxLevel: def.maxLevel,
        nextCost,
        canAfford,
        description: def.description,
        effectPerLevel: def.effectPerLevel,
        color: def.color,
        cx: def.cx,
        cy: def.cy,
      };
    });

    return {
      moisture: Math.round(this.moisture),
      flooded: this.flooded,
      fungusFoodPerMin: this.getFungusFoodPerMin(weather),
      surfaceBreached: this.surfaceBreachedTimer > 0,
      entranceSealed: this.entranceSealed,
      internalGuards: this.internalGuards,
      blockedTunnels: Array.from(this.blockedTunnels),
      connectedChambers: this.getConnectedChambers(),
      chambers,
    };
  }
}
