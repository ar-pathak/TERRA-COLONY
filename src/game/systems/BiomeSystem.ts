import { BIOMES } from '../../config/biomes';
import type { BiomeEffectModifiers, BiomeId, FactionId } from '../../types/game';
import type { MapManager } from './MapManager';

/**
 * Purely data-driven biome effect resolver supporting all 4 factions & biomes.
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
      const attackSpeedMultiplier = buff.attackSpeedMultiplier ?? 1;
      const hpRegenPerSecond = buff.hpRegenPerSecond ?? 0;
      const label = buff.label ?? 'Home Turf Bonus';

      return {
        speedMultiplier,
        damageReduction,
        attackMultiplier,
        attackSpeedMultiplier,
        hpRegenPerSecond,
        label,
        shortLabel: this.buildShortLabel(speedMultiplier, damageReduction, attackMultiplier, attackSpeedMultiplier, hpRegenPerSecond),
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
        attackSpeedMultiplier: 1,
        hpRegenPerSecond: 0,
        label: biome.enemyDebuff.label,
        shortLabel: '-10% SPD',
        relation: 'enemy',
        biomeId,
        biomeName: biome.name,
      };
    }

    // Neutral ground
    return {
      speedMultiplier: 1,
      damageReduction: 0,
      attackMultiplier: 1,
      attackSpeedMultiplier: 1,
      hpRegenPerSecond: 0,
      label: 'Neutral Ground',
      shortLabel: 'Neutral',
      relation: 'neutral',
      biomeId,
      biomeName: biome.name,
    };
  }

  private buildShortLabel(
    speedMult: number,
    damageReduction: number,
    attackMult: number,
    attackSpeedMult: number,
    regen: number,
  ): string {
    const parts: string[] = [];
    if (speedMult !== 1) {
      const pct = Math.round((speedMult - 1) * 100);
      parts.push(`${pct > 0 ? '+' : ''}${pct}% SPD`);
    }
    if (damageReduction > 0) {
      parts.push(`+${Math.round(damageReduction * 100)}% ARM`);
    }
    if (attackMult !== 1) {
      parts.push(`+${Math.round((attackMult - 1) * 100)}% DMG`);
    }
    if (attackSpeedMult !== 1) {
      parts.push(`+${Math.round((attackSpeedMult - 1) * 100)}% ASPD`);
    }
    if (regen > 0) {
      parts.push('+REGEN');
    }
    return parts.length > 0 ? parts.join(' · ') : 'Home Turf';
  }
}
