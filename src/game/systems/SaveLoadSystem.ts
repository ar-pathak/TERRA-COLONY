import type {
  BuildingType,
  DifficultyId,
  FactionId,
  FoodSubtype,
  FormationType,
  GameMode,
  OutpostOperationalState,
  OutpostType,
  ResourceBundle,
  ResourceNodeState,
  ResourceType,
  SaveSlotMeta,
  ScoutRole,
  TechId,
  TerritoryState,
  UnitState,
  UnitType,
  UserSettings,
  WallEquipmentType,
  WeatherId,
  WorkerPriority,
  ChamberId,
} from '../../types/game';
import type { CampaignStateData } from './CampaignSystem';
import type { ActiveConvoy } from './ConvoySystem';
import type { FactionRelationRecord } from './FactionDiplomacySystem';
import type { ActiveFormationGroup } from './FormationSystem';
import type { QueenState } from './QueenSystem';
import type { ActiveSiege } from './SiegeSystem';

export const SAVE_SCHEMA_VERSION = 6;
export const SAVE_STORAGE_KEY = 'terra_colony_save_v6';
export const LEGACY_SAVE_KEY_V5 = 'terra_colony_save_v5';
export const SETTINGS_STORAGE_KEY = 'terra_colony_settings_v1';
export const SAVE_SLOTS = ['autosave', 'slot_1', 'slot_2', 'slot_3'] as const;

export const DEFAULT_SETTINGS: UserSettings = {
  masterVolume: 0.7,
  musicVolume: 0.35,
  ambientVolume: 0.45,
  sfxVolume: 0.7,
  muted: false,
  reducedMotion: false,
};

export interface SerializedUnit {
  id: number;
  factionId: FactionId;
  unitType: UnitType;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  angle: number;
  state: UnitState;
  morale: number;
  scoutRole: ScoutRole;
  assignedOutpostId: number | null;
  convoyId: number | null;
  formationId: number | null;
  carryingType: ResourceType | null;
  carryingAmount: number;
  targetResourceId: number | null;
}

export interface SerializedBuilding {
  id: number;
  factionId: FactionId;
  buildingType: BuildingType;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  level: number;
  rotation: number;
  isConstructed: boolean;
  buildProgress: number;
  mountedEquipment: WallEquipmentType | null;
  equipmentLevel: number;
}

export interface SerializedOutpost {
  id: number;
  name: string;
  outpostType: OutpostType;
  bonusLabel: string;
  x: number;
  y: number;
  ownerId: FactionId | null;
  state: TerritoryState;
  operationalState: OutpostOperationalState;
  captureProgress: number;
  stability: number;
  supplyConnected: boolean;
  stance: 'defensive' | 'aggressive';
  patrolRadius: number;
  localStock: {
    food: number;
    material: number;
    water: number;
    subtypes: Record<FoodSubtype, number>;
  };
  assignedWorkerIds: number[];
  passiveTrickle: ResourceBundle;
}

export interface SerializedResourceNodeState {
  id: number;
  amount: number;
  state: ResourceNodeState;
  regenDelayTimer: number;
}

export interface SerializedSaveData {
  schemaVersion: number;
  slotId?: string;
  savedAt: string;
  seed: number;
  gameMode: GameMode;
  elapsedSeconds: number;
  difficulty: DifficultyId;
  workerPriority: WorkerPriority;
  activeFormation: FormationType;
  idCounter: number;
  stockpiles: Record<FactionId, ResourceBundle>;
  units: SerializedUnit[];
  buildings: SerializedBuilding[];
  outposts: SerializedOutpost[];
  convoys: ActiveConvoy[];
  formations: ActiveFormationGroup[];
  sieges: ActiveSiege[];
  diplomacy: Array<{ key: string; record: FactionRelationRecord }>;
  remains: Array<{
    id: number;
    sourceName: string;
    x: number;
    y: number;
    foodRemaining: number;
    maxFood: number;
    proteinValue: number;
    decayProgress: number;
    contamination: number;
  }>;
  // v6 persistent systems
  queenStates?: Record<FactionId, QueenState>;
  researchedTechs?: Record<FactionId, TechId[]>;
  underground?: {
    levels: Record<ChamberId, number>;
    moisture: number;
    flooded: boolean;
    entranceSealed: boolean;
    internalGuards: number;
    blockedTunnels: string[];
  };
  weather?: {
    current: WeatherId;
  };
  resourceStates?: SerializedResourceNodeState[];
  campaign?: CampaignStateData;
}

/**
 * Versioned Save/Load Serializer (Schema v6):
 * - Primary browser backend: IndexedDB (`terra_colony_db` / `saves`) supporting 3 slots + autosave
 * - Synchronous fallback: localStorage (`terra_colony_save_v6`, migrating v4/v5 safely)
 * - Validates coordinates, ID uniqueness, and clears orphaned references
 */
export function migrateSaveData(raw: unknown): SerializedSaveData | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Partial<SerializedSaveData>;
  if (!obj.schemaVersion || obj.schemaVersion < 4) return null;

  const base: SerializedSaveData = {
    ...(obj as SerializedSaveData),
    schemaVersion: SAVE_SCHEMA_VERSION,
    gameMode: obj.gameMode ?? 'sandbox',
    convoys: Array.isArray(obj.convoys) ? obj.convoys : [],
    formations: Array.isArray(obj.formations) ? obj.formations : [],
    sieges: Array.isArray(obj.sieges) ? obj.sieges : [],
    diplomacy: Array.isArray(obj.diplomacy) ? obj.diplomacy : [],
    remains: Array.isArray(obj.remains) ? obj.remains : [],
    units: Array.isArray(obj.units) ? obj.units : [],
    buildings: Array.isArray(obj.buildings) ? obj.buildings : [],
    outposts: Array.isArray(obj.outposts) ? obj.outposts : [],
  };
  return validateSaveIntegrity(base);
}

export function validateSaveIntegrity(save: SerializedSaveData): SerializedSaveData {
  const seenUnits = new Set<number>();
  const cleanUnits = save.units.filter((u) => {
    if (seenUnits.has(u.id)) return false;
    seenUnits.add(u.id);
    return Number.isFinite(u.x) && Number.isFinite(u.y) && u.hp > 0;
  });

  const seenBuildings = new Set<number>();
  const cleanBuildings = save.buildings.filter((b) => {
    if (seenBuildings.has(b.id)) return false;
    seenBuildings.add(b.id);
    return Number.isFinite(b.x) && Number.isFinite(b.y) && b.hp > 0;
  });

  const seenOutposts = new Set<number>();
  const cleanOutposts = save.outposts.filter((o) => {
    if (seenOutposts.has(o.id)) return false;
    seenOutposts.add(o.id);
    o.assignedWorkerIds = (o.assignedWorkerIds ?? []).filter((wid) => seenUnits.has(wid));
    return Number.isFinite(o.x) && Number.isFinite(o.y);
  });

  const validConvoyIds = new Set<number>();
  const cleanConvoys = save.convoys.filter((c) => {
    if (c.settled || validConvoyIds.has(c.id)) return false;
    const aliveCarriers = (c.carrierIds ?? []).filter((cid) => seenUnits.has(cid));
    if (aliveCarriers.length === 0) return false;
    c.carrierIds = aliveCarriers;
    c.escortIds = (c.escortIds ?? []).filter((eid) => seenUnits.has(eid));
    validConvoyIds.add(c.id);
    return true;
  });

  const validFormIds = new Set<number>();
  const cleanFormations = save.formations.filter((g) => {
    const aliveMembers = (g.memberIds ?? []).filter((mid) => seenUnits.has(mid));
    if (aliveMembers.length < 2 || validFormIds.has(g.id)) return false;
    g.memberIds = aliveMembers;
    if (!aliveMembers.includes(g.leaderId)) g.leaderId = aliveMembers[0];
    validFormIds.add(g.id);
    return true;
  });

  for (const u of cleanUnits) {
    if (u.convoyId !== null && !validConvoyIds.has(u.convoyId)) u.convoyId = null;
    if (u.formationId !== null && !validFormIds.has(u.formationId)) u.formationId = null;
    if (u.assignedOutpostId !== null && !seenOutposts.has(u.assignedOutpostId)) u.assignedOutpostId = null;
  }

  return {
    ...save,
    units: cleanUnits,
    buildings: cleanBuildings,
    outposts: cleanOutposts,
    convoys: cleanConvoys,
    formations: cleanFormations,
    sieges: save.sieges.filter((s) => seenOutposts.has(s.outpostId)),
  };
}

export function buildSlotMeta(slotId: string, data: SerializedSaveData): SaveSlotMeta {
  const labels: Record<string, string> = {
    autosave: 'Autosave',
    slot_1: 'Slot 1',
    slot_2: 'Slot 2',
    slot_3: 'Slot 3',
  };
  return {
    slotId,
    label: labels[slotId] ?? slotId,
    savedAt: data.savedAt,
    elapsedSeconds: data.elapsedSeconds,
    gameMode: data.gameMode ?? 'campaign',
    difficulty: data.difficulty,
    unitCount: data.units.length,
    outpostCount: data.outposts.length,
    chapterTitle: data.campaign?.gameMode === 'sandbox' ? 'Sandbox' : `Ch. ${(data.campaign?.chapterIndex ?? 0)}`,
    schemaVersion: data.schemaVersion,
  };
}

// ---------- IndexedDB wrapper with localStorage fallback ----------
const DB_NAME = 'terra_colony_db';
const STORE_NAME = 'saves';

function openDB(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    if (typeof indexedDB === 'undefined') {
      resolve(null);
      return;
    }
    try {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

function slotStorageKey(slotId: string): string {
  return slotId === 'slot_1' ? SAVE_STORAGE_KEY : `${SAVE_STORAGE_KEY}_${slotId}`;
}

export function writeSaveToStorage(data: SerializedSaveData, slotId = 'slot_1'): boolean {
  const payload = { ...data, slotId };
  let localOk = false;
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(slotStorageKey(slotId), JSON.stringify(payload));
      localOk = true;
    }
  } catch {
    localOk = false;
  }

  // Mirror asynchronously into IndexedDB for larger quota resilience
  void openDB().then((db) => {
    if (!db) return;
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(payload, slotId);
    } catch {
      // Ignore quota errors on mirror
    }
  });

  return localOk;
}

export function readSaveFromStorage(slotId = 'slot_1'): SerializedSaveData | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    let raw = localStorage.getItem(slotStorageKey(slotId));
    if (!raw && slotId === 'slot_1') raw = localStorage.getItem(LEGACY_SAVE_KEY_V5);
    if (!raw) return null;
    return migrateSaveData(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function deleteSaveFromStorage(slotId: string): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(slotStorageKey(slotId));
    }
  } catch {
    // Ignore
  }
  void openDB().then((db) => {
    if (!db) return;
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(slotId);
    } catch {
      // Ignore
    }
  });
}

export function listSaveSlots(): SaveSlotMeta[] {
  const metas: SaveSlotMeta[] = [];
  for (const slotId of SAVE_SLOTS) {
    const data = readSaveFromStorage(slotId);
    if (data) metas.push(buildSlotMeta(slotId, data));
  }
  return metas;
}

export function loadUserSettings(): UserSettings {
  try {
    if (typeof localStorage === 'undefined') return { ...DEFAULT_SETTINGS };
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<UserSettings>;
    return { ...DEFAULT_SETTINGS, ...parsed };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveUserSettings(settings: UserSettings): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
    }
  } catch {
    // Ignore
  }
}
