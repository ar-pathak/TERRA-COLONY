import {
  WEATHER_FORECAST_LEAD,
  WEATHER_MAX_DURATION,
  WEATHER_MIN_DURATION,
} from '../../config/constants';
import type {
  FactionId,
  GameEventBus,
  WeatherDefinition,
  WeatherFactionModifiers,
  WeatherId,
  WeatherSnapshot,
} from '../../types/game';

export const WEATHERS: Record<WeatherId, WeatherDefinition> = {
  clear: {
    id: 'clear',
    name: 'Clear & Mild',
    shortName: 'Clear',
    description: 'Calm sunlit forest floor. All colonies operate at baseline stats.',
    visionPenaltyNonScout: 1.0,
    factionEffects: {},
    tintColor: '#000000',
    tintAlpha: 0,
  },
  rain: {
    id: 'rain',
    name: 'Rainstorm',
    shortName: 'Rain',
    description: 'Cool downpour boosts Black Ants & Termites while dampening Fire Ants.',
    visionPenaltyNonScout: 0.94,
    factionEffects: {
      black_ants: {
        speedMultiplier: 1.15,
        hpRegenPerSecond: 1.0,
        label: '+15% SPD, +1 HP/s',
      },
      termites: {
        damageReduction: 0.15,
        label: '+15% Armor',
      },
      red_fire_ants: {
        speedMultiplier: 0.85,
        burnDurationMultiplier: 0.55,
        label: '-15% SPD, -Burn',
      },
    },
    tintColor: '#1e3a5f',
    tintAlpha: 0.18,
  },
  heatwave: {
    id: 'heatwave',
    name: 'Heatwave',
    shortName: 'Heat',
    description: 'Blazing sun empowers Red Fire Ants while slowing Termites & Spiders.',
    visionPenaltyNonScout: 1.0,
    factionEffects: {
      red_fire_ants: {
        attackMultiplier: 1.2,
        speedMultiplier: 1.2,
        label: '+20% DMG & SPD',
      },
      termites: {
        speedMultiplier: 0.85,
        label: '-15% SPD',
      },
      spiders: {
        speedMultiplier: 0.9,
        label: '-10% SPD',
      },
    },
    tintColor: '#b45309',
    tintAlpha: 0.16,
  },
  night: {
    id: 'night',
    name: 'Dusk / Nightfall',
    shortName: 'Night',
    description: 'Shadowed canopy shrinks non-Scout vision (-20%) and empowers Spider ambushes.',
    visionPenaltyNonScout: 0.8,
    factionEffects: {
      spiders: {
        ambushMultiplierBonus: 0.25,
        webCooldownMultiplier: 0.72,
        label: '+25% Ambush, Fast Webs',
      },
    },
    tintColor: '#0f0c29',
    tintAlpha: 0.26,
  },
};

const WEATHER_ORDER: WeatherId[] = ['clear', 'rain', 'heatwave', 'night'];

/**
 * Dynamic Weather System cycling every 75-95 seconds with a 10s forecast warning.
 */
export class WeatherSystem {
  current: WeatherId = 'clear';
  next: WeatherId = 'rain';
  remainingSeconds = 52; // Start with a brisk Clear intro so players experience Weather quickly!
  private events: GameEventBus;
  private cycleIndex = 0;

  constructor(events: GameEventBus) {
    this.events = events;
    this.next = this.pickNextWeather('clear');
  }

  reset(): void {
    this.current = 'clear';
    this.cycleIndex = 0;
    this.next = this.pickNextWeather('clear');
    this.remainingSeconds = 52;
  }

  private randomDuration(): number {
    return WEATHER_MIN_DURATION + Math.random() * (WEATHER_MAX_DURATION - WEATHER_MIN_DURATION);
  }

  private pickNextWeather(from: WeatherId): WeatherId {
    const candidates = WEATHER_ORDER.filter((w) => w !== from);
    this.cycleIndex += 1;
    // Rotate smoothly with slight randomness so players see all 4 states reliably
    if (this.cycleIndex === 1) return 'rain';
    if (this.cycleIndex === 2) return 'heatwave';
    if (this.cycleIndex === 3) return 'night';
    return candidates[Math.floor(Math.random() * candidates.length)];
  }

  update(dt: number): void {
    this.remainingSeconds -= dt;
    if (this.remainingSeconds <= 0) {
      this.current = this.next;
      this.next = this.pickNextWeather(this.current);
      this.remainingSeconds = this.randomDuration();
      this.events.onSound('weather');
      this.events.onRaidAlert(`Weather Shift: ${WEATHERS[this.current].name}`);
    }
  }

  getDefinition(): WeatherDefinition {
    return WEATHERS[this.current];
  }

  getFactionModifiers(factionId: FactionId): WeatherFactionModifiers {
    return WEATHERS[this.current].factionEffects[factionId] ?? {};
  }

  getVisionMultiplier(isScout: boolean): number {
    return isScout ? 1.0 : WEATHERS[this.current].visionPenaltyNonScout;
  }

  setWeather(weather: WeatherId): void {
    this.current = weather;
    this.remainingSeconds = WEATHER_MIN_DURATION;
    this.next = weather === 'clear' ? 'rain' : weather === 'rain' ? 'heatwave' : weather === 'heatwave' ? 'night' : 'clear';
  }

  getSnapshot(playerFactionId: FactionId): WeatherSnapshot {
    const def = WEATHERS[this.current];
    const pEffect = def.factionEffects[playerFactionId]?.label ?? 'Standard stats';
    const summary: string[] = [];
    for (const key of Object.keys(def.factionEffects) as FactionId[]) {
      const label = def.factionEffects[key]?.label;
      if (label) {
        const name =
          key === 'black_ants'
            ? 'Black Ants'
            : key === 'termites'
              ? 'Termites'
              : key === 'red_fire_ants'
                ? 'Fire Ants'
                : 'Spiders';
        summary.push(`${name}: ${label}`);
      }
    }
    if (summary.length === 0) summary.push('All colonies at baseline stats');

    return {
      current: this.current,
      name: def.name,
      remainingSeconds: Math.max(0, this.remainingSeconds),
      next: this.next,
      nextName: WEATHERS[this.next].name,
      forecastActive: this.remainingSeconds <= WEATHER_FORECAST_LEAD,
      playerEffectLabel: pEffect,
      summary,
    };
  }
}
