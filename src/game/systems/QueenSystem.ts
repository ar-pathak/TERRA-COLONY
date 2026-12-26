import { NUTRITION_CONFIG, QUEEN_LEVELS, STARVATION_CONFIG } from '../../config/constants';
import { FACTION_IDS } from '../../config/factions';
import { BASE_QUEEN_EVOLUTION_MODS, QUEEN_EVOLUTIONS } from '../../config/queenEvolution';
import type {
  FactionId,
  GameEventBus,
  QueenEvolutionModifiers,
  QueenEvolutionPath,
  QueenSnapshot,
} from '../../types/game';
import type { ResourceSystem } from './ResourceSystem';

export interface QueenState {
  level: number;
  eggs: number;
  eggTimer: number; // seconds elapsed toward next egg
  hunger: number; // 0..100
  eggDecayTimer: number;
  starveAlertSent: boolean;
  evolutionPath: QueenEvolutionPath | null;
  evolutionPending: boolean;
}

/**
 * Manages each colony's living Queen:
 * - Levels 1 -> 5 (faster eggs, larger egg storage, unlocks Spitter & Royal Guard, higher upkeep)
 * - Continuous Egg laying pipeline (training consumes 1 Egg + resources)
 * - Hunger Meter (0..100%) driven by Food upkeep; <25% halts eggs, 0% decays unhatched eggs
 */
export class QueenSystem {
  private states: Record<FactionId, QueenState>;
  private resourceSystem: ResourceSystem;
  private events: GameEventBus;

  constructor(resourceSystem: ResourceSystem, events: GameEventBus) {
    this.resourceSystem = resourceSystem;
    this.events = events;
    this.states = this.createInitial();
  }

  private createInitial(): Record<FactionId, QueenState> {
    const out = {} as Record<FactionId, QueenState>;
    for (const fid of FACTION_IDS) {
      out[fid] = {
        level: 1,
        eggs: 4, // Start with 4 pre-laid eggs so players can train right away
        eggTimer: 0,
        hunger: 100,
        eggDecayTimer: 0,
        starveAlertSent: false,
        evolutionPath: null,
        evolutionPending: false,
      };
    }
    return out;
  }

  reset(): void {
    this.states = this.createInitial();
  }

  getState(factionId: FactionId): QueenState {
    return this.states[factionId];
  }

  getLevelConfig(level: number) {
    return QUEEN_LEVELS[Math.max(0, Math.min(QUEEN_LEVELS.length - 1, level - 1))];
  }

  getUpkeepPerMin(factionId: FactionId): number {
    const base = this.getLevelConfig(this.states[factionId].level).foodUpkeepPerMin;
    return base * this.getEvolutionModifiers(factionId).queenUpkeepMult;
  }

  getEvolutionModifiers(factionId: FactionId): QueenEvolutionModifiers {
    const path = this.states[factionId].evolutionPath;
    return path ? QUEEN_EVOLUTIONS[path].modifiers : BASE_QUEEN_EVOLUTION_MODS;
  }

  getEvolutionPath(factionId: FactionId): QueenEvolutionPath | null {
    return this.states[factionId].evolutionPath;
  }

  serialize(): Record<FactionId, QueenState> {
    const out = {} as Record<FactionId, QueenState>;
    for (const fid of FACTION_IDS) out[fid] = { ...this.states[fid] };
    return out;
  }

  deserialize(data?: Record<FactionId, QueenState>): void {
    if (!data) return;
    for (const fid of FACTION_IDS) {
      if (data[fid]) this.states[fid] = { ...data[fid] };
    }
  }

  chooseEvolution(factionId: FactionId, path: QueenEvolutionPath, isPlayer: boolean): boolean {
    const st = this.states[factionId];
    if (st.level < 2 || st.evolutionPath !== null) return false;
    st.evolutionPath = path;
    st.evolutionPending = false;
    if (isPlayer) {
      const def = QUEEN_EVOLUTIONS[path];
      this.events.onSound('tech_complete');
      this.events.onRaidAlert(`Queen Evolved: ${def.name} (${def.subtitle})!`);
    }
    return true;
  }

  consumeEgg(factionId: FactionId): boolean {
    const st = this.states[factionId];
    if (st.eggs <= 0) return false;
    st.eggs -= 1;
    return true;
  }

  refundEgg(factionId: FactionId): void {
    const st = this.states[factionId];
    const cfg = this.getLevelConfig(st.level);
    st.eggs = Math.min(cfg.maxEggs, st.eggs + 1);
  }

  upgradeQueen(factionId: FactionId, isPlayer: boolean): boolean {
    const st = this.states[factionId];
    if (st.level >= QUEEN_LEVELS.length) return false;
    const nextCfg = this.getLevelConfig(st.level + 1);
    if (!this.resourceSystem.spend(factionId, nextCfg.upgradeCost)) {
      if (isPlayer) this.events.onSound('error');
      return false;
    }

    st.level += 1;
    st.hunger = Math.min(100, st.hunger + 30);
    st.eggs = Math.min(nextCfg.maxEggs, st.eggs + 2); // Bonus brood burst on evolution!
    if (st.level === 2 && st.evolutionPath === null) {
      st.evolutionPending = true;
    }
    if (isPlayer) {
      this.events.onSound('levelup');
      const unlockNote =
        st.level === 2
          ? ' · Spitter, Medic, Bomber & Evolution Path Unlocked!'
          : st.level === 3
            ? ' · Royal Guard Unlocked!'
            : '';
      this.events.onRaidAlert(`Queen reached Level ${st.level}!${unlockNote}`);
    }
    return true;
  }

  update(
    dt: number,
    playerFactionId: FactionId,
    isFoodZero: (fid: FactionId) => boolean,
    getProteinRatio?: (fid: FactionId) => number,
    getPlayerBonusEggCap?: () => number,
    getPlayerBonusEggSpeed?: () => number,
  ): void {
    for (const fid of FACTION_IDS) {
      const st = this.states[fid];
      const cfg = this.getLevelConfig(st.level);
      const maxEggs = cfg.maxEggs + (fid === playerFactionId && getPlayerBonusEggCap ? getPlayerBonusEggCap() : 0);
      const starvingFood = isFoodZero(fid);
      const lowProtein = getProteinRatio ? getProteinRatio(fid) < NUTRITION_CONFIG.lowProteinThreshold : false;

      // Update Hunger Meter
      if (starvingFood) {
        const drainRate = fid === playerFactionId ? STARVATION_CONFIG.hungerDrainAtZeroFoodPerSec : 1.2;
        st.hunger = Math.max(0, st.hunger - drainRate * dt);
      } else {
        st.hunger = Math.min(100, st.hunger + STARVATION_CONFIG.hungerRecoverPerSec * dt);
        st.starveAlertSent = false;
      }

      // Starving alert when player Queen drops below 25% hunger
      if (fid === playerFactionId && st.hunger < 25 && !st.starveAlertSent) {
        st.starveAlertSent = true;
        this.events.onRaidAlert('Queen Starving! Gather Food to resume Egg laying.');
        this.events.onSound('under_attack');
      }

      // Egg laying vs. Egg decay (Protein < 20% slows egg laying by -35%)
      if (st.hunger >= 25) {
        st.eggDecayTimer = 0;
        if (st.eggs < maxEggs) {
          const evoEggMult = this.getEvolutionModifiers(fid).eggSpeedMult;
          const nestEggMult = fid === playerFactionId && getPlayerBonusEggSpeed ? getPlayerBonusEggSpeed() : 1.0;
          const eggSpeedMult = (lowProtein ? NUTRITION_CONFIG.lowProteinEggRateMult : 1.0) * evoEggMult * nestEggMult;
          st.eggTimer += dt * eggSpeedMult;
          if (st.eggTimer >= cfg.eggInterval) {
            st.eggTimer -= cfg.eggInterval;
            st.eggs += 1;
          }
        } else {
          st.eggTimer = 0;
        }
      } else if (st.hunger <= 0 && st.eggs > 0) {
        st.eggDecayTimer += dt;
        if (st.eggDecayTimer >= STARVATION_CONFIG.eggDecayInterval) {
          st.eggDecayTimer = 0;
          st.eggs = Math.max(0, st.eggs - 1);
        }
      }
    }
  }

  getSnapshot(factionId: FactionId, lowProtein = false, bonusEggCap = 0, bonusEggSpeed = 1.0): QueenSnapshot {
    const st = this.states[factionId];
    const cfg = this.getLevelConfig(st.level);
    const maxEggs = cfg.maxEggs + bonusEggCap;
    const maxLevel = QUEEN_LEVELS.length;
    const nextCfg = st.level < maxLevel ? this.getLevelConfig(st.level + 1) : null;
    const canUpgrade = nextCfg ? this.resourceSystem.canAfford(factionId, nextCfg.upgradeCost) : false;

    const evoMods = this.getEvolutionModifiers(factionId);
    const effectiveInterval =
      cfg.eggInterval / Math.max(0.25, (lowProtein ? NUTRITION_CONFIG.lowProteinEggRateMult : 1.0) * evoMods.eggSpeedMult * bonusEggSpeed);

    return {
      level: st.level,
      maxLevel,
      hunger: Math.round(st.hunger),
      eggs: st.eggs,
      maxEggs,
      eggProgress: st.eggs >= maxEggs ? 1 : Math.min(1, st.eggTimer / Math.max(0.1, cfg.eggInterval)),
      eggInterval: Math.round(effectiveInterval * 10) / 10,
      starving: st.hunger < 25,
      lowProtein,
      foodUpkeepPerMin: Math.round(cfg.foodUpkeepPerMin * evoMods.queenUpkeepMult),
      canUpgrade,
      nextUpgradeCost: nextCfg ? { ...nextCfg.upgradeCost } : null,
      evolutionPath: st.evolutionPath,
      evolutionPending: st.evolutionPending,
    };
  }
}
