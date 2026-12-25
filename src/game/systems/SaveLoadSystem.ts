import type {
  BuildingType,
  DifficultyId,
  FactionId,
  FoodSubtype,
  FormationType,
  OutpostOperationalState,
  OutpostType,
  ResourceBundle,
  ResourceType,
  ScoutRole,
  TerritoryState,
  UnitState,
  UnitType,
  WallEquipmentType,
  WorkerPriority,
} from '../../types/game';
import type { ActiveConvoy } from './ConvoySystem';
import type { FactionRelationRecord } from './FactionDiplomacySystem';
import type { ActiveFormationGroup } from './FormationSystem';
import type { ActiveSiege } from './SiegeSystem';

export const SAVE_SCHEMA_VERSION = 5;
export const SAVE_STORAGE_KEY = 'terra_colony_save_v5';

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

export interface SerializedSaveData {
  schemaVersion: number;
  savedAt: string;
  seed: number;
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
}

/**
 * Versioned Save/Load Serializer (v5.0 Priority 11):
 * - Validates entity IDs, prevents duplicate IDs, sanitizes orphaned formation/convoy links
 * - Supports backward migration hooks from earlier schema versions
 * - Persists to localStorage (or JSON string for automated testing / export)
 */
export function migrateSaveData(raw: unknown): SerializedSaveData | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Partial<SerializedSaveData>;
  if (!obj.schemaVersion || obj.schemaVersion < 4) return null;

  // Migrate v4 saves lacking v5 arrays cleanly AND sanitize integrity
  if (obj.schemaVersion === 4) {
    return validateSaveIntegrity({
      ...(obj as SerializedSaveData),
      schemaVersion: SAVE_SCHEMA_VERSION,
      convoys: obj.convoys ?? [],
      formations: obj.formations ?? [],
      sieges: obj.sieges ?? [],
      diplomacy: obj.diplomacy ?? [],
      remains: obj.remains ?? [],
    });
  }
  return validateSaveIntegrity(obj as SerializedSaveData);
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
    o.assignedWorkerIds = o.assignedWorkerIds.filter((wid) => seenUnits.has(wid));
    return Number.isFinite(o.x) && Number.isFinite(o.y);
  });

  const validConvoyIds = new Set<number>();
  const cleanConvoys = save.convoys.filter((c) => {
    if (c.settled || validConvoyIds.has(c.id)) return false;
    const aliveCarriers = c.carrierIds.filter((cid) => seenUnits.has(cid));
    if (aliveCarriers.length === 0) return false;
    c.carrierIds = aliveCarriers;
    c.escortIds = c.escortIds.filter((eid) => seenUnits.has(eid));
    validConvoyIds.add(c.id);
    return true;
  });

  const validFormIds = new Set<number>();
  const cleanFormations = save.formations.filter((g) => {
    const aliveMembers = g.memberIds.filter((mid) => seenUnits.has(mid));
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

export function writeSaveToStorage(data: SerializedSaveData): boolean {
  try {
    if (typeof localStorage === 'undefined') return false;
    localStorage.setItem(SAVE_STORAGE_KEY, JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}

export function readSaveFromStorage(): SerializedSaveData | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    const raw = localStorage.getItem(SAVE_STORAGE_KEY);
    if (!raw) return null;
    return migrateSaveData(JSON.parse(raw));
  } catch {
    return null;
  }
}
