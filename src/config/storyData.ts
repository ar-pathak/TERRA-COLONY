import type { CampaignEndingId, StrategicChoiceSnapshot } from '../types/game';

export interface CampaignChapterDef {
  id: string;
  index: number;
  title: string;
  narrative: string;
  objectiveLabel: string;
  objectiveTarget: number;
  triggersChoiceId?: string;
}

export interface LoreRelicDef {
  id: string;
  title: string;
  subtitle: string;
  body: string;
  biomeLabel: string;
  x: number;
  y: number;
}

export const CAMPAIGN_CHAPTERS: CampaignChapterDef[] = [
  {
    id: 'prologue',
    index: 0,
    title: 'Prologue — The First Nest',
    narrative:
      'Spring rains split the Great Loam Basin. Protect the young Queen, gather early stores, and raise your first structure before the heat shifts.',
    objectiveLabel: 'Gather resources & construct 1 building',
    objectiveTarget: 1,
  },
  {
    id: 'ch1',
    index: 1,
    title: 'Ch. I — The Expanding Ground',
    narrative:
      'Melting ridges push rival colonies outward. Stake your first frontier outpost and send scouts into the fog to chart the drying meadow.',
    objectiveLabel: 'Establish 1 dynamic Outpost',
    objectiveTarget: 1,
    triggersChoiceId: 'drying_meadow',
  },
  {
    id: 'ch2',
    index: 2,
    title: 'Ch. II — The Living Frontier',
    narrative:
      'Ancient markers hint at the First Brood — builders who crossed this basin before the earlier mega-drought. Locate a Lore Relic or elevate the Queen.',
    objectiveLabel: 'Discover 1 Lore Relic (or Queen Lv.2)',
    objectiveTarget: 1,
  },
  {
    id: 'ch3',
    index: 3,
    title: 'Ch. III — The Broken Balance',
    narrative:
      'Scavengers raid exposed depots as weather extremes intensify. Repel rival raiders and evolve your colony defenses.',
    objectiveLabel: 'Defeat 6 enemy insects',
    objectiveTarget: 6,
    triggersChoiceId: 'first_brood_cache',
  },
  {
    id: 'ch4',
    index: 4,
    title: 'Ch. IV — The Deep Network',
    narrative:
      'Beneath the roots lie dry stone cisterns built to outlast drought and deluge. Expand underground chambers to shield the brood.',
    objectiveLabel: 'Upgrade 2 Underground Chambers',
    objectiveTarget: 2,
    triggersChoiceId: 'basin_charter',
  },
  {
    id: 'ch5',
    index: 5,
    title: "Ch. V — The Colony's Legacy",
    narrative:
      'The Great Thaw reaches its peak. Achieve Military, Territorial, or Economic supremacy to decide the fate of the basin.',
    objectiveLabel: 'Achieve Victory (Military / Territorial / Economic)',
    objectiveTarget: 1,
  },
];

export const LORE_RELICS: LoreRelicDef[] = [
  {
    id: 'relic_resin_tablet',
    title: 'Resin Tablet I',
    subtitle: 'Before the Thaw',
    biomeLabel: 'Green Meadows',
    x: 2920,
    y: 13260,
    body: 'Amber-sealed pheromone rings record three stable seasons before rising midday heat dried the upper reed beds and forced every colony south.',
  },
  {
    id: 'relic_hollow_root',
    title: 'Hollow Root Seal',
    subtitle: 'The Cistern Builders',
    biomeLabel: 'Ancient Roots',
    x: 5280,
    y: 10940,
    body: 'Smooth clay channels line the inside of this ancient oak root — proof the First Brood diverted rain runoff into deep fungus vaults.',
  },
  {
    id: 'relic_charred_carapace',
    title: 'Charred Carapace',
    subtitle: 'Fire on the Ridge',
    biomeLabel: 'Drylands',
    x: 3420,
    y: 4180,
    body: 'Sun-blistered armor from an early vanguard scout. Etched scratch-marks warn that midday sunbeams strip moisture from exposed plains.',
  },
  {
    id: 'relic_spore_jar',
    title: 'Fungal Spore Jar',
    subtitle: 'The Endless Pantry',
    biomeLabel: 'Rotten Forest',
    x: 11260,
    y: 5540,
    body: 'Packed lichen and hardened bark surround viable mycelium strands — the origin of subterranean fungus cultivation during long droughts.',
  },
  {
    id: 'relic_silken_ledger',
    title: 'Silken Ledger',
    subtitle: 'Web & Whisper',
    biomeLabel: 'Wetlands',
    x: 8420,
    y: 13180,
    body: 'Tangled silk anchors floating reed markers along the river bend. Rival matriarchs still trade silence for unguarded aphid groves at dusk.',
  },
  {
    id: 'relic_crown_shard',
    title: "Queen's Crown Shard",
    subtitle: 'Last Brood',
    biomeLabel: 'Open Wilderness',
    x: 8220,
    y: 8040,
    body: 'At the center of the basin rests a fossilized royal mandibula. Whoever holds the loam crossroads chooses whether the basin heals or burns.',
  },
];

export const STRATEGIC_CHOICES: Record<string, StrategicChoiceSnapshot> = {
  drying_meadow: {
    id: 'drying_meadow',
    title: 'The Drying Meadow',
    prompt:
      'Early cracks spread along the southern dew pools. How should your colony secure its first frontier?',
    options: [
      {
        id: 'conserve_dew',
        label: 'Conserve Dew',
        summary: 'Pace harvesting and spare neighboring flora.',
        alignment: 'ecological',
        effectText: '+55 Water · -10 rival hostility',
      },
      {
        id: 'strip_harvest',
        label: 'Strip-Harvest Basin',
        summary: 'Strip nearby timber & crumbs for rapid growth.',
        alignment: 'imperial',
        effectText: '+85 Material, +55 Food · +12 rival hostility',
      },
    ],
  },
  first_brood_cache: {
    id: 'first_brood_cache',
    title: 'First Brood Cache',
    prompt:
      'Scouts uncover a sealed root cache left by the First Brood beneath the basin floor.',
    options: [
      {
        id: 'restore_cistern',
        label: 'Restore Ancient Cistern',
        summary: 'Channel trapped seepage into your deep network.',
        alignment: 'deep',
        effectText: '+100 Water, +40 Food · Lowers moisture stress',
      },
      {
        id: 'claim_venom',
        label: 'Harvest Warrior Stores',
        summary: 'Salvage protein rations & hardened chitin.',
        alignment: 'imperial',
        effectText: '+70 Food, +70 Material · +15 Fire Ant hostility',
      },
    ],
  },
  basin_charter: {
    id: 'basin_charter',
    title: 'The Basin Charter',
    prompt:
      'As the Great Thaw peaks, every colony senses the end of the old truce. Set your legacy.',
    options: [
      {
        id: 'sanctuary_pact',
        label: 'Sanctuary Pact',
        summary: 'Signal restraint across the pheromone ridges.',
        alignment: 'ecological',
        effectText: '+80 Food, +80 Water · Brief ceasefire with rivals',
      },
      {
        id: 'total_hegemony',
        label: 'Total Hegemony',
        summary: 'Mobilize everything to rule the entire basin.',
        alignment: 'imperial',
        effectText: '+130 Material, +60 Food · +20 hostility (all rivals)',
      },
      {
        id: 'burrow_eternal',
        label: 'Deep Vault Protocol',
        summary: 'Fortify the subterranean world for future broods.',
        alignment: 'deep',
        effectText: '+90 Water, +90 Material · Underground resilience',
      },
    ],
  },
};

export const CAMPAIGN_ENDINGS: Record<CampaignEndingId, { title: string; subtitle: string; body: string }> = {
  ecological_guardian: {
    title: 'Ecological Guardian',
    subtitle: 'Balance Restored Across the Great Loam Basin',
    body: 'By tempering conquest with conservation, Lasius Umbra preserved the basin waterways, aphid groves, and fragile rootways for generations to come.',
  },
  imperial_conqueror: {
    title: 'Imperial Conqueror',
    subtitle: 'One Banner Over Every Ridge',
    body: 'Through armored mandibles, siege lines, and relentless expansion, your colony united the entire basin under a single unyielding Queen.',
  },
  deep_architect: {
    title: 'Deep Architect',
    subtitle: 'Heirs of the First Brood',
    body: 'Following the cistern builders beneath the roots, your civilization thrived safely below sunbeam and flood — an eternal network carved in living loam.',
  },
};
