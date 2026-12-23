import { BIOMES } from '../../config/biomes';
import type { BiomeEffectModifiers, BiomeId, FactionId } from '../../types/game';
import type { MapManager } from './MapManager';

/**
 * Purely data-driven biome effect resolver.
 * Computes movement multipliers, armor/damage reduction, attack multipliers,
 * HP regen, and enemy turf debuffs from src/config/biomes.ts.
 */
export class BiomeSystem {
  private mapManager: MapManager;

  constructor(mapManager: MapManager) {
    this.mapManager = mapManager;
  }

  getBiomeAt(x: number, y: number): BiomeId {
    return this.mapManager.getBiomeAtWorld(x, y);
  }

  getModifiers(factionId: FactionId, x: number, y: number): BiomeEffectModifiers {
    const biomeId = this.mapManager.getBiomeAtWorld(x, y);
    const biome = BIOMES[biomeId];

    // Home turf buff
    if (biome.homeFactionId === factionId) {
      const buff = biome.factionBuffs[factionId] ?? {};
      const speedMultiplier = buff.speedMultiplier ?? 1;
      const damageReduction = buff.damageReduction ?? 0;
      const attackMultiplier = buff.attackMultiplier ?? 1;
      const hpRegenPerSecond = buff.hpRegenPerSecond ?? 0;
      const label = buff.label ?? 'Home Turf Bonus';

      return {
        speedMultiplier,
        damageReduction,
        attackMultiplier,
        hpRegenPerSecond,
        label,
        shortLabel: this.buildShortLabel(speedMultiplier, damageReduction, hpRegenPerSecond, 'home'),
        relation: 'home',
        biomeId,
        biomeName: biome.name,
      };
    }

    // Enemy home turf debuff
    if (biome.homeFactionId !== null && biome.homeFactionId !== factionId) {
      return {
        speedMultiplier: biome.enemyDebuff.speedMultiplier,
        damageReduction: 0,
        attackMultiplier: 1,
        hpRegenPerSecond: 0,
        label: biome.enemyDebuff.label,
        shortLabel: '-10% SPD',
        relation: 'enemy',
        biomeId,
        biomeName: biome.name,
      };
    }

    // Neutral terrain (may still host optional faction-specific buff in future phases)
    const neutralBuff = biome.factionBuffs[factionId];
    return {
      speedMultiplier: neutralBuff?.speedMultiplier ?? 1,
      damageReduction: neutralBuff?.damageReduction ?? 0,
      attackMultiplier: neutralBuff?.attackMultiplier ?? 1,
      hpRegenPerSecond: neutralBuff?.hpRegenPerSecond ?? 0,
      label: neutralBuff?.label ?? 'Neutral Ground',
      shortLabel: 'Neutral',
      relation: 'neutral',
      biomeId,
      biomeName: biome.name,
    };
  }

  private buildShortLabel(
    speedMult: number,
    damageReduction: number,
    regen: number,
    relation: 'home' | 'enemy' | 'neutral',
  ): string {
    const parts: string[] = [];
    if (speedMult !== 1) {
      const pct = Math.round((speedMult - 1) * 100);
      parts.push(`${pct > 0 ? '+' : ''}${pct}% SPD`);
    }
    if (damageReduction > 0) {
      parts.push(`+${Math.round(damageReduction * 100)}% ARM`);
    }
    if (regen > 0) {
      parts.push('+REGEN');
    }
    if (parts.length === 0) return relation === 'home' ? 'Home Turf' : 'Neutral';
    return parts.join(' · ');
  }
}
