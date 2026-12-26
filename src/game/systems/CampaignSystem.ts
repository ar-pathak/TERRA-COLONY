import { CAMPAIGN_CHAPTERS, LORE_RELICS, STRATEGIC_CHOICES } from '../../config/storyData';
import type {
  CampaignEndingId,
  CampaignSnapshot,
  FactionId,
  GameEventBus,
  GameMode,
  LoreRelicSnapshot,
  StrategicChoiceSnapshot,
} from '../../types/game';
import type { Unit } from '../entities/Unit';
import { dist } from '../utils/noise';
import type { FactionDiplomacySystem } from './FactionDiplomacySystem';
import type { ResourceSystem } from './ResourceSystem';

export interface CampaignStateData {
  gameMode: GameMode;
  chapterIndex: number;
  completed: boolean;
  endingId: CampaignEndingId | null;
  discoveredRelicIds: string[];
  choicesMade: Array<{ choiceId: string; optionId: string; alignment: 'ecological' | 'imperial' | 'deep' }>;
  pendingChoiceId: string | null;
}

/**
 * Campaign, Lore Relic & Strategic Choice System (*The Myrmid Chronicle*).
 * Evaluates real gameplay milestones without interrupting RTS play unless a choice triggers.
 */
export class CampaignSystem {
  gameMode: GameMode = 'campaign';
  chapterIndex = 0;
  completed = false;
  endingId: CampaignEndingId | null = null;
  discoveredRelicIds = new Set<string>();
  choicesMade: Array<{ choiceId: string; optionId: string; alignment: 'ecological' | 'imperial' | 'deep' }> = [];
  pendingChoiceId: string | null = null;
  latestLorePopup: LoreRelicSnapshot | null = null;

  private scanTimer = 1.0;
  private events: GameEventBus;
  private lastProgress = 0;
  private lastTarget = 1;

  constructor(events: GameEventBus) {
    this.events = events;
  }

  reset(mode: GameMode = 'campaign'): void {
    this.gameMode = mode;
    this.chapterIndex = 0;
    this.completed = false;
    this.endingId = null;
    this.discoveredRelicIds.clear();
    this.choicesMade = [];
    this.pendingChoiceId = null;
    this.latestLorePopup = null;
    this.scanTimer = 1.0;
    this.lastProgress = 0;
    this.lastTarget = CAMPAIGN_CHAPTERS[0].objectiveTarget;
  }

  getRelicPositions(): Array<{ id: string; x: number; y: number; discovered: boolean }> {
    return LORE_RELICS.map((r) => ({
      id: r.id,
      x: r.x,
      y: r.y,
      discovered: this.discoveredRelicIds.has(r.id),
    }));
  }

  update(
    dt: number,
    playerFactionId: FactionId,
    units: Unit[],
    metrics: {
      buildingsBuilt: number;
      playerOutposts: number;
      queenLevel: number;
      enemiesDefeated: number;
      undergroundUpgrades: number;
      victoryAchieved: boolean;
    },
  ): void {
    this.scanTimer -= dt;
    if (this.scanTimer > 0) return;
    this.scanTimer = 1.0;

    // 1. Discover physical Lore Relics when any player unit approaches within 210px
    for (const relic of LORE_RELICS) {
      if (this.discoveredRelicIds.has(relic.id)) continue;
      const found = units.some(
        (u) => u.alive && u.factionId === playerFactionId && dist(u.x, u.y, relic.x, relic.y) <= 220,
      );
      if (found) {
        this.discoveredRelicIds.add(relic.id);
        this.latestLorePopup = { ...relic, discovered: true };
        this.events.onSound('levelup');
        this.events.onRaidAlert(`Lore Discovered: ${relic.title} — ${relic.subtitle}`);
        this.events.onMinimapPing(relic.x, relic.y, '#c084fc');
      }
    }

    if (this.gameMode !== 'campaign' || this.completed) return;

    // 2. Evaluate active chapter objective strictly from real gameplay state
    const chapter = CAMPAIGN_CHAPTERS[Math.min(this.chapterIndex, CAMPAIGN_CHAPTERS.length - 1)];
    let progress = 0;
    if (chapter.id === 'prologue') progress = metrics.buildingsBuilt;
    else if (chapter.id === 'ch1') progress = metrics.playerOutposts;
    else if (chapter.id === 'ch2') progress = Math.max(this.discoveredRelicIds.size, metrics.queenLevel >= 2 ? 1 : 0);
    else if (chapter.id === 'ch3') progress = metrics.enemiesDefeated;
    else if (chapter.id === 'ch4') progress = metrics.undergroundUpgrades;
    else if (chapter.id === 'ch5') progress = metrics.victoryAchieved ? 1 : 0;

    this.lastProgress = Math.min(progress, chapter.objectiveTarget);
    this.lastTarget = chapter.objectiveTarget;

    if (progress >= chapter.objectiveTarget) {
      if (chapter.id === 'ch5') {
        this.completed = true;
        this.endingId = this.resolveEnding();
        return;
      }
      this.chapterIndex = Math.min(CAMPAIGN_CHAPTERS.length - 1, this.chapterIndex + 1);
      const next = CAMPAIGN_CHAPTERS[this.chapterIndex];
      this.events.onSound('tech_complete');
      this.events.onRaidAlert(`Chapter Complete! Now: ${next.title}`);
      if (
        next.triggersChoiceId &&
        !this.choicesMade.some((c) => c.choiceId === next.triggersChoiceId) &&
        !this.pendingChoiceId
      ) {
        this.pendingChoiceId = next.triggersChoiceId;
      }
    }
  }

  applyChoice(
    choiceId: string,
    optionId: string,
    playerFactionId: FactionId,
    resourceSystem: ResourceSystem,
    diplomacy: FactionDiplomacySystem,
    hqX: number,
    hqY: number,
    simTime: number,
  ): boolean {
    const def = STRATEGIC_CHOICES[choiceId];
    if (!def) return false;
    const opt = def.options.find((o) => o.id === optionId);
    if (!opt) return false;

    this.choicesMade.push({ choiceId, optionId, alignment: opt.alignment });
    this.pendingChoiceId = null;

    if (optionId === 'conserve_dew') {
      resourceSystem.deposit(playerFactionId, 'water', 55, hqX, hqY, true);
      diplomacy.getRecord('termites', playerFactionId).hostility = Math.max(25, diplomacy.getHostility('termites', playerFactionId) - 10);
      diplomacy.getRecord('spiders', playerFactionId).hostility = Math.max(25, diplomacy.getHostility('spiders', playerFactionId) - 10);
    } else if (optionId === 'strip_harvest') {
      resourceSystem.deposit(playerFactionId, 'material', 85, hqX, hqY, true);
      resourceSystem.deposit(playerFactionId, 'food', 55, hqX, hqY, true);
      diplomacy.recordTerritoryDispute(playerFactionId, 'termites');
    } else if (optionId === 'restore_cistern') {
      resourceSystem.deposit(playerFactionId, 'water', 100, hqX, hqY, true);
      resourceSystem.deposit(playerFactionId, 'food', 40, hqX, hqY, true);
    } else if (optionId === 'claim_venom') {
      resourceSystem.deposit(playerFactionId, 'food', 70, hqX, hqY, true, 'protein');
      resourceSystem.deposit(playerFactionId, 'material', 70, hqX, hqY, true);
      diplomacy.recordAttack('red_fire_ants', playerFactionId, 4);
    } else if (optionId === 'sanctuary_pact') {
      resourceSystem.deposit(playerFactionId, 'food', 80, hqX, hqY, true);
      resourceSystem.deposit(playerFactionId, 'water', 80, hqX, hqY, true);
      diplomacy.getRecord('termites', playerFactionId).ceasefireUntil = simTime + 65;
    } else if (optionId === 'total_hegemony') {
      resourceSystem.deposit(playerFactionId, 'material', 130, hqX, hqY, true);
      resourceSystem.deposit(playerFactionId, 'food', 60, hqX, hqY, true);
      for (const rival of ['termites', 'red_fire_ants', 'spiders'] as FactionId[]) {
        diplomacy.recordAttack(rival, playerFactionId, 5);
      }
    } else if (optionId === 'burrow_eternal') {
      resourceSystem.deposit(playerFactionId, 'water', 90, hqX, hqY, true);
      resourceSystem.deposit(playerFactionId, 'material', 90, hqX, hqY, true);
    }

    this.events.onSound('levelup');
    this.events.onRaidAlert(`Choice Made: ${opt.label} (${opt.effectText})`);
    return true;
  }

  resolveEnding(): CampaignEndingId {
    const counts = { ecological: 0, imperial: 0, deep: 0 };
    for (const c of this.choicesMade) counts[c.alignment] += 1;
    if (counts.deep >= counts.imperial && counts.deep >= counts.ecological && counts.deep > 0) {
      return 'deep_architect';
    }
    if (counts.ecological >= counts.imperial && counts.ecological > 0) {
      return 'ecological_guardian';
    }
    return 'imperial_conqueror';
  }

  dismissLorePopup(): void {
    this.latestLorePopup = null;
  }

  getSnapshot(): CampaignSnapshot {
    const ch = CAMPAIGN_CHAPTERS[Math.min(this.chapterIndex, CAMPAIGN_CHAPTERS.length - 1)];
    const pendingChoice: StrategicChoiceSnapshot | null = this.pendingChoiceId
      ? STRATEGIC_CHOICES[this.pendingChoiceId] ?? null
      : null;
    return {
      gameMode: this.gameMode,
      chapterIndex: this.chapterIndex,
      chapterId: ch.id,
      chapterTitle: this.gameMode === 'sandbox' ? 'Sandbox Mode' : ch.title,
      chapterNarrative: this.gameMode === 'sandbox'
        ? 'Free competition across the Great Loam Basin. Conquer, claim territory, or achieve economic supremacy.'
        : ch.narrative,
      objectiveLabel: this.gameMode === 'sandbox' ? 'Win via Military, Territorial, or Economic path' : ch.objectiveLabel,
      objectiveProgress: this.lastProgress,
      objectiveTarget: this.lastTarget,
      completed: this.completed,
      endingId: this.endingId,
      discoveredRelicCount: this.discoveredRelicIds.size,
      totalRelics: LORE_RELICS.length,
      relics: LORE_RELICS.map((r) => ({ ...r, discovered: this.discoveredRelicIds.has(r.id) })),
      pendingChoice,
      choicesMade: this.choicesMade.map((c) => ({ ...c })),
      latestLorePopup: this.latestLorePopup ? { ...this.latestLorePopup } : null,
    };
  }

  serialize(): CampaignStateData {
    return {
      gameMode: this.gameMode,
      chapterIndex: this.chapterIndex,
      completed: this.completed,
      endingId: this.endingId,
      discoveredRelicIds: Array.from(this.discoveredRelicIds),
      choicesMade: this.choicesMade.map((c) => ({ ...c })),
      pendingChoiceId: this.pendingChoiceId,
    };
  }

  deserialize(data?: CampaignStateData): void {
    if (!data) return;
    this.gameMode = data.gameMode;
    this.chapterIndex = data.chapterIndex;
    this.completed = data.completed;
    this.endingId = data.endingId;
    this.discoveredRelicIds = new Set(data.discoveredRelicIds);
    this.choicesMade = data.choicesMade.map((c) => ({ ...c }));
    this.pendingChoiceId = data.pendingChoiceId;
    this.latestLorePopup = null;
  }
}
