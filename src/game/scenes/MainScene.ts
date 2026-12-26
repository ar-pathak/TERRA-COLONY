import Phaser from 'phaser';
import { BUILDING_VISUAL_MAP, resolveBuildingTextureKey } from '../../config/buildingVisuals';
import { COMBAT_BALANCE, TRAP_DEFINITIONS } from '../../config/combatBalance';
import {
  HUD_SYNC_INTERVAL_MS,
  MAP_HEIGHT,
  MAP_WIDTH,
  PLAYER_HQ_POS,
  RESOURCE_META,
  SIMULATION_FIXED_MAX_DT,
} from '../../config/constants';
import { FACTIONS } from '../../config/factions';
import { isGateBuildingType, isWallBuildingType } from '../../config/fortifications';
import { OUTPOST_CATALOG } from '../../config/outposts';
import { useGameStore } from '../../store/gameStore';
import type {
  BuildingType,
  FloatingTextEvent,
  GameCommandAPI,
  GameEventBus,
  HitEffectEvent,
  OutpostType,
  ScoutRole,
  StrategicOverlayMode,
  TechId,
  TrapType,
  UnitType,
  WallEquipmentType,
  WallPlanMode,
} from '../../types/game';
import type { Unit } from '../entities/Unit';
import { GameEngine } from '../GameEngine';
import { CameraController } from '../systems/CameraController';
import { soundManager } from '../utils/audio';
import { trapTextureKey } from '../utils/extendedTextures';
import { foodTextureKey, generateFoodAndBiomeTextures } from '../utils/foodTextures';
import { wallAutoTileTextureKey, wallEquipmentTextureKey } from '../utils/fortificationTextures';
import { clamp } from '../utils/noise';
import {
  BOSS_TEXTURE_KEYS,
  FEAST_TEXTURE_KEYS,
  generateMicroWorldTextures,
  PROP_TEXTURE_KEYS,
} from '../utils/microWorldTextures';
import {
  generateAllGameTextures,
  resourceTextureKey,
  unitTextureKey,
  WEB_TRAP_TEXTURE_KEY,
} from '../utils/textures';
import { VfxPool } from '../utils/vfxPool';

interface FloatingTextView {
  text: Phaser.GameObjects.Text;
  vy: number;
  age: number;
  duration: number;
}

interface RippleView {
  x: number;
  y: number;
  color: number;
  age: number;
  duration: number;
  maxRadius: number;
}

interface SparkView {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: number;
  age: number;
  duration: number;
  size: number;
}

interface RainDrop {
  rx: number; // 0..1 normalized screen ratio
  ry: number;
  speed: number;
  len: number;
}

interface AbilityEffectView {
  kind: 'cleave' | 'warcry' | 'heal' | 'blast';
  x: number;
  y: number;
  angle: number;
  age: number;
  duration: number;
}

/**
 * Phaser 3 Scene hosting pixel-blended biomes, 3-state Fog of War, Dynamic Weather overlays,
 * Acid projectiles, Commander hero cleave/war-cry FX, Queen eggs, and Action-RTS input.
 */
export class MainScene extends Phaser.Scene {
  private engine!: GameEngine;
  private cameraCtrl!: CameraController;

  private terrainChunkImages = new Map<string, Phaser.GameObjects.Image>();
  private territoryLabels = new Map<number, Phaser.GameObjects.Text>();
  private fogImage!: Phaser.GameObjects.Image;
  private fogTexture: Phaser.Textures.CanvasTexture | null = null;
  private lastFogVersion = -1;

  private underGraphics!: Phaser.GameObjects.Graphics;
  private weatherGraphics!: Phaser.GameObjects.Graphics;
  private overlayGraphics!: Phaser.GameObjects.Graphics;

  private unitSprites = new Map<number, Phaser.GameObjects.Image>();
  private buildingSprites = new Map<number, Phaser.GameObjects.Image>();
  private wallEquipSprites = new Map<number, Phaser.GameObjects.Image>();
  private resourceSprites = new Map<number, Phaser.GameObjects.Image>();
  private webTrapSprites = new Map<number, Phaser.GameObjects.Image>();
  private trapSprites = new Map<number, Phaser.GameObjects.Image>();
  private bossSprites = new Map<number, Phaser.GameObjects.Image>();
  private propSprites: Phaser.GameObjects.Image[] = [];
  private feastSprite: Phaser.GameObjects.Image | null = null;
  private feastSpriteKind: 'ice_cream' | 'biscuit' | null = null;

  private floatingTexts: FloatingTextView[] = [];
  private ripples: RippleView[] = [];
  private sparks: SparkView[] = [];
  private abilityEffects: AbilityEffectView[] = [];
  private raindrops: RainDrop[] = [];
  private fireflies: Array<{ rx: number; ry: number; phase: number; speed: number }> = [];
  private ambientMotes: Array<{ rx: number; ry: number; phase: number; speed: number; size: number }> = [];
  private vfxPool = new VfxPool(320, 44, 48);
  private lastKnownBuildings = new Map<number, { x: number; y: number; radius: number; factionId: string; isWall: boolean }>();
  private lastKnownUnits = new Map<number, { x: number; y: number; color: number; lastAttackCd: number }>();
  private gateOpenAmounts = new Map<number, number>();
  private trapWasTriggered = new Set<number>();
  private gateQueryBuf: Unit[] = [];
  private wallBuildPops: Array<{ buildingId: number; x: number; y: number; delay: number; elapsed: number; dustFired: boolean }> = [];
  private wallRubbleDecals: Array<{ x: number; y: number; radius: number; age: number; maxAge: number }> = [];
  private isDraggingWallRect = false;
  private wallDragStartWorld = { x: 0, y: 0 };
  private smokeEmitAccum = 0;
  private camShakeCooldown = 0;
  private currentTintAlpha = 0;
  private animClock = 0;

  // Input state
  private cursors!: Phaser.Types.Input.Keyboard.CursorKeys;
  private wasd!: {
    W: Phaser.Input.Keyboard.Key;
    A: Phaser.Input.Keyboard.Key;
    S: Phaser.Input.Keyboard.Key;
    D: Phaser.Input.Keyboard.Key;
  };
  private lastSpaceTap = 0;
  private isDraggingBox = false;
  private dragStartWorld = { x: 0, y: 0 };
  private dragCurrentWorld = { x: 0, y: 0 };
  private isMiddlePanning = false;
  private panLastScreen = { x: 0, y: 0 };
  private pointerWorld = { x: PLAYER_HQ_POS.x, y: PLAYER_HQ_POS.y };
  private lastClickTime = 0;
  private lastClickUnitId: number | null = null;
  private showHelp = false;
  private showTechPanel = false;
  private showTacticalMap = false;
  private showEvolutionModal = false;
  private showUnderground = false;
  private showSettingsModal = false;
  private showSaveLoadModal = false;
  private showLoreModal = false;
  private showNotifications = false;

  private lastHudPush = 0;
  private commands!: GameCommandAPI;

  constructor() {
    super({ key: 'MainScene' });
  }

  create(): void {
    generateAllGameTextures(this);
    generateMicroWorldTextures(this);
    generateFoodAndBiomeTextures(this);

    const events: GameEventBus = {
      onFloatingText: (evt) => this.spawnFloatingText(evt),
      onHitEffect: (evt) => this.spawnHitSparks(evt),
      onSound: (sound) => soundManager.play(sound),
      onRaidAlert: () => this.pushHUDState(true),
      onMinimapPing: () => this.pushHUDState(true),
      onUnderAttack: () => {
        this.triggerCamShake(0.0022, 130);
        this.pushHUDState(true);
      },
    };

    this.engine = new GameEngine(events);
    soundManager.applySettings(this.engine.settings);

    this.buildFogTexture();

    this.underGraphics = this.add.graphics().setDepth(2);
    this.weatherGraphics = this.add.graphics().setDepth(46);
    this.overlayGraphics = this.add.graphics().setDepth(52);

    // Pre-seed lightweight raindrop & Nightfall firefly arrays
    this.raindrops = [];
    for (let i = 0; i < 95; i++) {
      this.raindrops.push({
        rx: Math.random(),
        ry: Math.random(),
        speed: 0.72 + Math.random() * 0.45,
        len: 14 + Math.random() * 14,
      });
    }
    this.fireflies = [];
    for (let i = 0; i < 24; i++) {
      this.fireflies.push({
        rx: Math.random(),
        ry: Math.random(),
        phase: Math.random() * Math.PI * 2,
        speed: 0.02 + Math.random() * 0.03,
      });
    }
    this.ambientMotes = [];
    for (let i = 0; i < 28; i++) {
      this.ambientMotes.push({
        rx: Math.random(),
        ry: Math.random(),
        phase: Math.random() * Math.PI * 2,
        speed: 0.012 + Math.random() * 0.02,
        size: 1.5 + Math.random() * 1.8,
      });
    }
    this.spawnPropSprites();

    this.cameraCtrl = new CameraController(this.cameras.main);
    this.cameraCtrl.snapTo(PLAYER_HQ_POS.x + 80, PLAYER_HQ_POS.y - 60);
    this.syncTerrainChunks();

    this.input.mouse?.disableContextMenu();
    this.setupKeyboard();
    this.setupPointerInput();

    this.commands = {
      trainUnit: (unitType: UnitType) => {
        this.engine.trainUnitFromSelection(unitType);
        this.pushHUDState(true);
      },
      cancelQueueItem: (index: number) => {
        this.engine.cancelQueueItem(index);
        this.pushHUDState(true);
      },
      startBuildMode: (buildingType: BuildingType) => {
        this.engine.attackMoveMode = false;
        this.engine.patrolMode = false;
        this.engine.defendAreaMode = false;
        this.engine.buildTrapMode = null;
        this.engine.outpostBuildMode = null;
        this.engine.buildMenuOpen = true;
        this.engine.buildMode = buildingType;
        this.engine.clearWallPlan();
        this.isDraggingWallRect = false;
        soundManager.play('select');
        this.pushHUDState(true);
      },
      startTrapMode: (trapType: TrapType) => {
        this.engine.attackMoveMode = false;
        this.engine.patrolMode = false;
        this.engine.defendAreaMode = false;
        this.engine.buildMode = null;
        this.engine.outpostBuildMode = null;
        this.engine.buildMenuOpen = true;
        this.engine.buildTrapMode = trapType;
        soundManager.play('select');
        this.pushHUDState(true);
      },
      rotateBuildPreview: () => {
        this.engine.rotateBuildPreview();
        this.pushHUDState(true);
      },
      toggleBuildMenu: () => {
        this.engine.buildMenuOpen = !this.engine.buildMenuOpen;
        if (!this.engine.buildMenuOpen) {
          this.engine.buildMode = null;
          this.engine.buildTrapMode = null;
          this.engine.outpostBuildMode = null;
        }
        soundManager.play('select');
        this.pushHUDState(true);
      },
      cancelBuildMode: () => {
        this.engine.buildMode = null;
        this.engine.buildTrapMode = null;
        this.engine.outpostBuildMode = null;
        this.engine.buildMenuOpen = false;
        this.engine.attackMoveMode = false;
        this.engine.patrolMode = false;
        this.engine.defendAreaMode = false;
        this.engine.clearWallPlan();
        this.isDraggingWallRect = false;
        this.pushHUDState(true);
      },
      setWallPlanMode: (mode: WallPlanMode) => {
        this.engine.setWallPlanMode(mode);
        this.isDraggingWallRect = false;
        this.pushHUDState(true);
      },
      confirmWallPlan: () => {
        this.engine.confirmWallPlan();
        this.isDraggingWallRect = false;
        this.pushHUDState(true);
      },
      clearWallPlan: () => {
        this.engine.clearWallPlan();
        this.isDraggingWallRect = false;
        this.pushHUDState(true);
      },
      upgradeSelectedBuilding: () => {
        this.engine.upgradeSelectedBuilding();
        this.pushHUDState(true);
      },
      repairSelectedBuilding: () => {
        this.engine.repairSelectedBuilding();
        this.pushHUDState(true);
      },
      demolishSelectedBuilding: () => {
        this.engine.demolishSelectedBuilding();
        this.pushHUDState(true);
      },
      assignGuardsToSelectedPost: () => {
        this.engine.assignGuardsToSelectedPost();
        this.pushHUDState(true);
      },
      setFormation: (formation) => {
        this.engine.setFormation(formation);
        this.pushHUDState(true);
      },
      setWorkerPriority: (priority) => {
        this.engine.setWorkerPriority(priority);
        this.pushHUDState(true);
      },
      setStrategicOverlay: (mode: StrategicOverlayMode) => {
        this.engine.setStrategicOverlay(mode);
        this.pushHUDState(true);
      },
      startOutpostMode: (type: OutpostType) => {
        this.engine.attackMoveMode = false;
        this.engine.patrolMode = false;
        this.engine.defendAreaMode = false;
        this.engine.buildMode = null;
        this.engine.buildTrapMode = null;
        this.engine.buildMenuOpen = true;
        this.engine.outpostBuildMode = type;
        soundManager.play('select');
        this.pushHUDState(true);
      },
      mountWallEquipment: (equipType: WallEquipmentType) => {
        this.engine.mountEquipmentOnSelectedWall(equipType);
        this.pushHUDState(true);
      },
      setScoutRole: (role: ScoutRole) => {
        this.engine.setSelectedScoutRole(role);
        this.pushHUDState(true);
      },
      updateOutpostSettings: (id: number, stance: 'defensive' | 'aggressive', patrolRadius: number) => {
        this.engine.updateOutpostSettings(id, stance, patrolRadius);
        this.pushHUDState(true);
      },
      selectOutpost: (id: number | null) => {
        this.engine.selectOutpost(id);
        this.pushHUDState(true);
      },
      selectConvoy: (id: number | null) => {
        this.engine.selectConvoy(id);
        this.pushHUDState(true);
      },
      assignWorkerToOutpost: (outpostId: number, delta: number) => {
        this.engine.assignWorkerToOutpost(outpostId, delta);
        this.pushHUDState(true);
      },
      requestOutpostReinforcement: (outpostId: number) => {
        this.engine.requestOutpostReinforcement(outpostId);
        this.pushHUDState(true);
      },
      requestConvoyToOutpost: (outpostId: number, resourceType, amount: number) => {
        this.engine.requestConvoyToOutpost(outpostId, resourceType, amount);
        this.pushHUDState(true);
      },
      saveGame: (slotId?: string) => {
        this.engine.saveGame(slotId);
        this.pushHUDState(true);
      },
      loadGame: (slotId?: string) => {
        const ok = this.engine.loadGame(undefined, slotId);
        if (ok) {
          this.showSaveLoadModal = false;
          this.clearAllSprites();
          this.spawnPropSprites();
          this.lastFogVersion = -1;
          this.syncTerrainChunks();
          this.syncFogTexture();
        }
        this.pushHUDState(true);
      },
      deleteSaveSlot: (slotId: string) => {
        this.engine.deleteSaveSlot(slotId);
        this.pushHUDState(true);
      },
      refreshSaveSlots: () => {
        this.engine.refreshSaveSlots();
        this.pushHUDState(true);
      },
      startNewMatch: (mode, difficulty, seed) => {
        soundManager.unlock();
        this.showSaveLoadModal = false;
        this.showSettingsModal = false;
        this.showLoreModal = false;
        this.showTacticalMap = false;
        this.showTechPanel = false;
        this.showUnderground = false;
        this.clearAllSprites();
        this.engine.startNewMatch(mode, difficulty, seed);
        this.spawnPropSprites();
        this.lastFogVersion = -1;
        this.cameraCtrl.resetZoom();
        this.cameraCtrl.snapTo(PLAYER_HQ_POS.x + 80, PLAYER_HQ_POS.y - 60);
        this.syncTerrainChunks();
        this.syncFogTexture();
        soundManager.play('levelup');
        this.pushHUDState(true);
      },
      returnToMainMenu: () => {
        this.engine.returnToMainMenu();
        this.showSaveLoadModal = false;
        this.showSettingsModal = false;
        this.showLoreModal = false;
        this.showTacticalMap = false;
        this.showTechPanel = false;
        this.showUnderground = false;
        this.pushHUDState(true);
      },
      makeCampaignChoice: (choiceId: string, optionId: string) => {
        this.engine.makeCampaignChoice(choiceId, optionId);
        this.pushHUDState(true);
      },
      dismissLorePopup: () => {
        this.engine.campaignSystem.dismissLorePopup();
        this.pushHUDState(true);
      },
      updateSettings: (partial) => {
        this.engine.updateSettings(partial);
        soundManager.applySettings(this.engine.settings);
        this.pushHUDState(true);
      },
      toggleSettingsModal: () => {
        this.showSettingsModal = !this.showSettingsModal;
        if (this.showSettingsModal) {
          this.showSaveLoadModal = false;
          this.showLoreModal = false;
          this.showHelp = false;
          this.showTechPanel = false;
          this.showTacticalMap = false;
        }
        this.pushHUDState(true);
      },
      toggleSaveLoadModal: () => {
        this.showSaveLoadModal = !this.showSaveLoadModal;
        if (this.showSaveLoadModal) {
          this.engine.refreshSaveSlots();
          this.showSettingsModal = false;
          this.showLoreModal = false;
          this.showHelp = false;
        }
        this.pushHUDState(true);
      },
      toggleLoreModal: () => {
        this.showLoreModal = !this.showLoreModal;
        if (this.showLoreModal) {
          this.showSettingsModal = false;
          this.showSaveLoadModal = false;
          this.showHelp = false;
        }
        this.pushHUDState(true);
      },
      toggleNotifications: () => {
        this.showNotifications = !this.showNotifications;
        this.pushHUDState(true);
      },
      clearNotifications: () => {
        this.engine.clearNotifications();
        this.pushHUDState(true);
      },
      runStressTestSpawn: (count: number) => {
        this.engine.runStressTestSpawn(count);
        this.pushHUDState(true);
      },
      startPatrolMode: () => {
        if (this.engine.selectionSystem.getSelectedPlayerUnits(this.engine.units).length === 0) return;
        this.engine.buildMode = null;
        this.engine.buildTrapMode = null;
        this.engine.attackMoveMode = false;
        this.engine.defendAreaMode = false;
        this.engine.patrolMode = true;
        soundManager.play('select');
        this.pushHUDState(true);
      },
      startDefendAreaMode: () => {
        if (this.engine.selectionSystem.getSelectedPlayerUnits(this.engine.units).length === 0) return;
        this.engine.buildMode = null;
        this.engine.buildTrapMode = null;
        this.engine.attackMoveMode = false;
        this.engine.patrolMode = false;
        this.engine.defendAreaMode = true;
        soundManager.play('select');
        this.pushHUDState(true);
      },
      retreatSelectedUnits: () => {
        const hq = this.engine.buildingSystem.findHQ(this.engine.playerFactionId, this.engine.buildings);
        const heal = this.engine.buildings.find(
          (b) => b.alive && b.isConstructed && b.factionId === this.engine.playerFactionId && b.buildingType === 'healing_chamber',
        );
        const safe = heal ?? hq;
        if (safe) {
          this.engine.selectionSystem.issueRetreat(safe.x, safe.y, this.engine.units);
          this.ripples.push({ x: safe.x, y: safe.y, color: 0x38bdf8, age: 0, duration: 0.45, maxRadius: 36 });
        }
        this.pushHUDState(true);
      },
      setDifficulty: (diff) => {
        this.engine.setDifficulty(diff);
        this.pushHUDState(true);
      },
      toggleEntranceSealed: () => {
        this.engine.toggleEntranceSealed();
        this.pushHUDState(true);
      },
      toggleTunnelBlocked: (tunnelKey) => {
        this.engine.toggleTunnelBlocked(tunnelKey);
        this.pushHUDState(true);
      },
      assignInternalGuard: (delta) => {
        this.engine.assignInternalGuard(delta);
        this.pushHUDState(true);
      },
      toggleTacticalMap: () => {
        this.showTacticalMap = !this.showTacticalMap;
        if (this.showTacticalMap) {
          this.showHelp = false;
          this.showTechPanel = false;
        }
        soundManager.play('select');
        this.pushHUDState(true);
      },
      commandFromTacticalMap: (worldX: number, worldY: number) => {
        const selected = this.engine.selectionSystem.getSelectedPlayerUnits(this.engine.units);
        if (selected.length > 0) {
          this.engine.selectionSystem.issueAttackMove(worldX, worldY, this.engine.units);
        } else {
          // If no units selected, dispatch Commander + Follow Squad directly from Tactical Map!
          const cmd = this.engine.getCommanderUnit();
          if (cmd) {
            cmd.orderMove(worldX, worldY, true);
            this.engine.squadOrder = 'follow';
          }
        }
        this.engine.minimapPings.push({ x: worldX, y: worldY, color: '#38bdf8', age: 0, maxAge: 2.2 });
        this.ripples.push({ x: worldX, y: worldY, color: 0x38bdf8, age: 0, duration: 0.65, maxRadius: 48 });
        soundManager.play('command');
        this.pushHUDState(true);
      },
      startAttackMoveMode: () => {
        if (this.engine.selectionSystem.getSelectedPlayerUnits(this.engine.units).length === 0) return;
        this.engine.buildMode = null;
        this.engine.buildTrapMode = null;
        this.engine.patrolMode = false;
        this.engine.defendAreaMode = false;
        this.engine.attackMoveMode = true;
        soundManager.play('select');
        this.pushHUDState(true);
      },
      stopSelectedUnits: () => {
        this.engine.selectionSystem.stopSelectedUnits(this.engine.units);
        this.engine.attackMoveMode = false;
        this.pushHUDState(true);
      },
      cycleIdleWorker: () => {
        const w = this.engine.selectionSystem.cycleIdleWorker(
          this.engine.units,
          this.engine.buildings,
          this.engine.resourceSystem.nodes,
        );
        if (w) this.cameras.main.centerOn(w.x, w.y);
        this.pushHUDState(true);
      },
      assignControlGroup: (group: number) => {
        this.engine.selectionSystem.assignControlGroup(group, this.engine.units);
        this.pushHUDState(true);
      },
      selectControlGroup: (group: number) => {
        const center = this.engine.selectionSystem.recallControlGroup(
          group,
          this.engine.units,
          this.engine.buildings,
          this.engine.resourceSystem.nodes,
        );
        if (center) this.cameras.main.centerOn(center.x, center.y);
        this.pushHUDState(true);
      },
      selectUnitById: (id: number) => {
        this.engine.selectionSystem.selectUnitById(
          id,
          this.engine.units,
          this.engine.buildings,
          this.engine.resourceSystem.nodes,
        );
        this.pushHUDState(true);
      },
      selectAllCombatUnits: () => {
        this.engine.selectionSystem.selectAllPlayerCombatUnits(
          this.engine.units,
          this.engine.buildings,
          this.engine.resourceSystem.nodes,
        );
        this.pushHUDState(true);
      },
      selectCommander: () => {
        const cmd = this.engine.getCommanderUnit();
        if (cmd) {
          this.engine.selectionSystem.selectUnitById(
            cmd.id,
            this.engine.units,
            this.engine.buildings,
            this.engine.resourceSystem.nodes,
          );
          this.cameras.main.centerOn(cmd.x, cmd.y);
          this.pushHUDState(true);
        }
      },
      castCommanderStrike: () => {
        this.engine.castCommanderStrike();
        this.pushHUDState(true);
      },
      castCommanderWarCry: () => {
        this.engine.castCommanderWarCry();
        this.pushHUDState(true);
      },
      setSquadOrder: (mode) => {
        this.engine.setSquadOrder(mode);
        this.pushHUDState(true);
      },
      toggleFollowCam: () => {
        this.engine.followCam = !this.engine.followCam;
        soundManager.play('select');
        this.pushHUDState(true);
      },
      upgradeQueen: () => {
        const beforeLv = this.engine.queenSystem.getState(this.engine.playerFactionId).level;
        const ok = this.engine.upgradePlayerQueen();
        const st = this.engine.queenSystem.getState(this.engine.playerFactionId);
        if (ok && beforeLv < 2 && st.level >= 2 && st.evolutionPath === null) {
          this.showEvolutionModal = true;
          this.showHelp = false;
          this.showTechPanel = false;
          this.showTacticalMap = false;
        }
        this.pushHUDState(true);
      },
      chooseQueenEvolution: (path) => {
        const ok = this.engine.choosePlayerQueenEvolution(path);
        if (ok) this.showEvolutionModal = false;
        this.pushHUDState(true);
      },
      toggleEvolutionModal: () => {
        this.showEvolutionModal = !this.showEvolutionModal;
        if (this.showEvolutionModal) {
          this.showHelp = false;
          this.showTechPanel = false;
          this.showTacticalMap = false;
          this.showUnderground = false;
        }
        this.pushHUDState(true);
      },
      toggleUnderground: () => {
        this.showUnderground = !this.showUnderground;
        if (this.showUnderground) {
          this.showHelp = false;
          this.showTechPanel = false;
          this.showTacticalMap = false;
          this.showEvolutionModal = false;
        }
        soundManager.play('select');
        this.pushHUDState(true);
      },
      upgradeChamber: (id) => {
        this.engine.upgradePlayerChamber(id);
        this.pushHUDState(true);
      },
      jumpToSurfaceHQ: () => {
        this.showUnderground = false;
        this.commands.focusHomeHQ();
      },
      researchTech: (techId: TechId) => {
        this.engine.researchPlayerTech(techId);
        this.pushHUDState(true);
      },
      toggleTechPanel: () => {
        this.showTechPanel = !this.showTechPanel;
        if (this.showTechPanel) this.showHelp = false;
        soundManager.play('select');
        this.pushHUDState(true);
      },
      jumpToUnderAttack: () => {
        if (this.engine.underAttackAlert) {
          this.engine.followCam = false;
          this.cameras.main.centerOn(this.engine.underAttackAlert.x, this.engine.underAttackAlert.y);
          this.pushHUDState(true);
        }
      },
      focusCameraOn: (worldX: number, worldY: number) => {
        this.engine.followCam = false;
        this.cameras.main.centerOn(clamp(worldX, 0, MAP_WIDTH), clamp(worldY, 0, MAP_HEIGHT));
        this.pushHUDState(true);
      },
      focusHomeHQ: () => {
        const hq = this.engine.buildingSystem.findHQ(this.engine.playerFactionId, this.engine.buildings);
        if (hq) {
          this.engine.followCam = false;
          this.cameras.main.centerOn(hq.x, hq.y);
          this.engine.selectionSystem.selectedUnitIds.clear();
          this.engine.selectionSystem.selectedResourceId = null;
          this.engine.selectionSystem.selectedBuildingId = hq.id;
          this.engine.selectionSystem.syncFlags(
            this.engine.units,
            this.engine.buildings,
            this.engine.resourceSystem.nodes,
          );
          soundManager.play('select');
          this.pushHUDState(true);
        }
      },
      commandFromMinimap: (worldX: number, worldY: number) => {
        if (this.engine.patrolMode) {
          this.engine.patrolMode = false;
          if (this.engine.selectionSystem.issuePatrol(worldX, worldY, this.engine.units)) {
            this.ripples.push({ x: worldX, y: worldY, color: 0x38bdf8, age: 0, duration: 0.45, maxRadius: 32 });
          }
          this.pushHUDState(true);
          return;
        }

        if (this.engine.defendAreaMode) {
          this.engine.defendAreaMode = false;
          if (this.engine.selectionSystem.issueDefendArea(worldX, worldY, this.engine.units)) {
            this.ripples.push({ x: worldX, y: worldY, color: 0xa78bfa, age: 0, duration: 0.45, maxRadius: 42 });
          }
          this.pushHUDState(true);
          return;
        }

        if (this.engine.attackMoveMode) {
          this.engine.attackMoveMode = false;
          const ok = this.engine.selectionSystem.issueAttackMove(worldX, worldY, this.engine.units);
          if (ok) {
            this.ripples.push({ x: worldX, y: worldY, color: 0xf97316, age: 0, duration: 0.45, maxRadius: 36 });
          }
          this.pushHUDState(true);
          return;
        }
        const order = this.engine.selectionSystem.issueRightClickOrder(
          worldX,
          worldY,
          this.engine.units,
          this.engine.buildings,
          this.engine.resourceSystem.nodes,
          this.engine.fogSystem,
          this.engine.territorySystem.flags,
          this.engine.ecosystemSystem.bosses,
        );
        if (order.kind !== 'none') {
          this.ripples.push({
            x: order.x,
            y: order.y,
            color: order.kind === 'attack' ? 0xf87171 : 0x60a5fa,
            age: 0,
            duration: 0.45,
            maxRadius: 34,
          });
        }
        this.pushHUDState(true);
      },
      togglePause: () => {
        this.engine.paused = !this.engine.paused;
        this.pushHUDState(true);
      },
      toggleMute: () => {
        soundManager.toggleMute();
        this.pushHUDState(true);
      },
      toggleHelp: () => {
        this.showHelp = !this.showHelp;
        if (this.showHelp) this.showTechPanel = false;
        this.pushHUDState(true);
      },
      restartGame: () => {
        this.clearAllSprites();
        this.showTechPanel = false;
        this.showTacticalMap = false;
        this.showEvolutionModal = false;
        this.showUnderground = false;
        this.engine.restart();
        this.spawnPropSprites();
        this.lastFogVersion = -1;
        this.syncFogTexture();
        this.cameraCtrl.resetZoom();
        this.cameraCtrl.snapTo(PLAYER_HQ_POS.x + 80, PLAYER_HQ_POS.y - 60);
        this.syncTerrainChunks();
        soundManager.play('select');
        this.pushHUDState(true);
      },
    };

    const store = useGameStore.getState();
    store.setCommands(this.commands);
    store.setFogCanvas(this.engine.fogSystem.getCanvas());
    this.pushHUDState(true);

    this.events.once('shutdown', () => {
      this.clearAllSprites();
      useGameStore.getState().setFogCanvas(null);
    });
  }

  private spawnPropSprites(): void {
    for (const s of this.propSprites) s.destroy();
    this.propSprites = [];
    for (const prop of this.engine.worldProps) {
      const sp = this.add.image(prop.x, prop.y, PROP_TEXTURE_KEYS[prop.kind]);
      sp.setRotation(prop.angle);
      sp.setScale(prop.scale);
      sp.setDepth(1.5);
      this.propSprites.push(sp);
    }
  }

  private syncTerrainChunks(): void {
    const wv = this.cameras.main.worldView;
    const visibleChunks = this.engine.mapManager.getVisibleChunks(wv.x, wv.y, wv.width, wv.height);
    const activeKeys = new Set<string>();

    for (const chunk of visibleChunks) {
      activeKeys.add(chunk.key);
      let img = this.terrainChunkImages.get(chunk.key);
      if (!img) {
        if (!this.textures.exists(chunk.key)) {
          this.textures.addCanvas(chunk.key, chunk.canvas);
        }
        img = this.add.image(chunk.worldX, chunk.worldY, chunk.key);
        img.setDisplaySize(chunk.worldWidth, chunk.worldHeight);
        img.setDepth(0);
        this.terrainChunkImages.set(chunk.key, img);
      } else {
        img.setVisible(true);
      }
    }

    // Hide off-screen chunk images to minimize draw calls
    for (const [key, img] of this.terrainChunkImages) {
      if (!activeKeys.has(key)) {
        img.setVisible(false);
      }
    }

    // Destroy LRU-evicted chunk sprites & free their GPU/Canvas textures
    const evicted = this.engine.mapManager.drainEvictedKeys();
    for (const key of evicted) {
      const img = this.terrainChunkImages.get(key);
      if (img) {
        img.destroy();
        this.terrainChunkImages.delete(key);
      }
      if (this.textures.exists(key)) {
        this.textures.remove(key);
      }
    }
  }

  private buildFogTexture(): void {
    const key = 'terra_fog_of_war';
    if (this.fogImage) this.fogImage.destroy();
    if (this.textures.exists(key)) this.textures.remove(key);

    this.fogTexture = this.textures.addCanvas(key, this.engine.fogSystem.getCanvas())!;
    // Native WebGL bilinear smoothing -> silky Fog edges at ZERO CPU blur cost!
    this.fogTexture.setFilter(Phaser.Textures.FilterMode.LINEAR);
    this.fogImage = this.add.image(MAP_WIDTH / 2, MAP_HEIGHT / 2, key);
    this.fogImage.setDisplaySize(MAP_WIDTH, MAP_HEIGHT);
    this.fogImage.setDepth(42);
    this.lastFogVersion = this.engine.fogSystem.getVersion();
  }

  private syncFogTexture(): void {
    const v = this.engine.fogSystem.getVersion();
    if (v !== this.lastFogVersion && this.fogTexture) {
      this.lastFogVersion = v;
      this.fogTexture.refresh();
    }
  }

  private isGameplayInputLocked(): boolean {
    return (
      this.engine.onTitleScreen ||
      this.engine.matchStatus !== 'playing' ||
      this.showTacticalMap ||
      this.showTechPanel ||
      this.showHelp ||
      this.showEvolutionModal ||
      this.showUnderground ||
      this.showSettingsModal ||
      this.showSaveLoadModal ||
      this.showLoreModal ||
      Boolean(this.engine.campaignSystem.pendingChoiceId)
    );
  }

  private setupKeyboard(): void {
    const kb = this.input.keyboard;
    if (!kb) return;
    this.cursors = kb.createCursorKeys();
    this.wasd = {
      W: kb.addKey(Phaser.Input.Keyboard.KeyCodes.W),
      A: kb.addKey(Phaser.Input.Keyboard.KeyCodes.A),
      S: kb.addKey(Phaser.Input.Keyboard.KeyCodes.S),
      D: kb.addKey(Phaser.Input.Keyboard.KeyCodes.D),
    };

    kb.addCapture(Phaser.Input.Keyboard.KeyCodes.TAB);
    kb.addCapture(Phaser.Input.Keyboard.KeyCodes.SPACE);

    kb.on('keydown-ENTER', () => {
      if (this.isGameplayInputLocked()) return;
      if (this.engine.wallPlanCells.length > 0) {
        this.engine.confirmWallPlan();
        this.isDraggingWallRect = false;
        this.pushHUDState(true);
      }
    });

    kb.on('keydown-ESC', () => {
      if (this.showUnderground) {
        this.showUnderground = false;
        this.pushHUDState(true);
      } else if (this.showEvolutionModal) {
        this.showEvolutionModal = false;
        this.pushHUDState(true);
      } else if (this.showTacticalMap) {
        this.showTacticalMap = false;
        this.pushHUDState(true);
      } else if (
        this.engine.buildMode ||
        this.engine.buildTrapMode ||
        this.engine.outpostBuildMode ||
        this.engine.buildMenuOpen ||
        this.engine.attackMoveMode ||
        this.engine.patrolMode ||
        this.engine.defendAreaMode
      ) {
        this.commands.cancelBuildMode();
      } else if (this.showTechPanel) {
        this.showTechPanel = false;
        this.pushHUDState(true);
      } else if (this.showHelp) {
        this.showHelp = false;
        this.pushHUDState(true);
      }
    });

    kb.on('keydown-TAB', (evt: KeyboardEvent) => {
      evt.preventDefault();
      if (!this.isGameplayInputLocked()) this.commands.cycleIdleWorker();
    });

    kb.on('keydown-SPACE', () => {
      if (this.isGameplayInputLocked()) return;
      const now = performance.now();
      if (now - this.lastSpaceTap < 320) {
        this.commands.toggleFollowCam();
        this.lastSpaceTap = 0;
        return;
      }
      this.lastSpaceTap = now;
      if (this.engine.underAttackAlert) this.commands.jumpToUnderAttack();
      else this.commands.focusHomeHQ();
    });

    // Modal toggle keys (allowed to close their own modal, blocked on game-over)
    kb.on('keydown-M', () => {
      if (this.engine.matchStatus !== 'playing') return;
      if (this.showTacticalMap || (!this.showTechPanel && !this.showHelp)) {
        this.commands.toggleTacticalMap();
      }
    });
    kb.on('keydown-U', () => {
      if (this.engine.matchStatus !== 'playing') return;
      if (this.showTechPanel || (!this.showTacticalMap && !this.showHelp && !this.showUnderground)) {
        this.commands.toggleTechPanel();
      }
    });
    kb.on('keydown-BACKTICK', () => {
      if (this.engine.matchStatus !== 'playing') return;
      this.commands.toggleUnderground();
    });
    kb.on('keydown-BACKSPACE', (evt: KeyboardEvent) => {
      evt.preventDefault();
      if (this.engine.matchStatus !== 'playing') return;
      this.commands.toggleUnderground();
    });

    // Global Commander Abilities (blocked when any modal or Game Over screen is open!)
    kb.on('keydown-Q', () => {
      if (!this.isGameplayInputLocked()) this.commands.castCommanderStrike();
    });
    kb.on('keydown-E', () => {
      if (!this.isGameplayInputLocked()) this.commands.castCommanderWarCry();
    });

    // Build Mode toggle (B) -> 1 Nursery / 2 Storage / 3 Wall / 4 Spitter Mound
    kb.on('keydown-B', () => {
      if (!this.isGameplayInputLocked()) this.commands.toggleBuildMenu();
    });

    // Commander Follow Cam (C), Squad Orders (G/H/J), Queen Upgrade (L)
    kb.on('keydown-C', () => {
      if (!this.isGameplayInputLocked()) this.commands.toggleFollowCam();
    });
    kb.on('keydown-G', () => {
      if (!this.isGameplayInputLocked()) this.commands.setSquadOrder('follow');
    });
    kb.on('keydown-H', () => {
      if (!this.isGameplayInputLocked()) this.commands.setSquadOrder('hold');
    });
    kb.on('keydown-J', () => {
      if (!this.isGameplayInputLocked()) this.commands.setSquadOrder('charge');
    });
    kb.on('keydown-L', () => {
      if (!this.isGameplayInputLocked()) this.commands.upgradeQueen();
    });

    // Unit training hotkeys (Z Worker / X Soldier / Y Scout / V Spitter / N Royal Guard / I Medic / R Bomber)
    kb.on('keydown-Z', () => {
      if (!this.isGameplayInputLocked()) this.commands.trainUnit('worker');
    });
    kb.on('keydown-X', () => {
      if (!this.isGameplayInputLocked()) this.commands.trainUnit('soldier');
    });
    kb.on('keydown-Y', () => {
      if (!this.isGameplayInputLocked()) this.commands.trainUnit('scout');
    });
    kb.on('keydown-V', () => {
      if (!this.isGameplayInputLocked()) this.commands.trainUnit('spitter');
    });
    kb.on('keydown-N', () => {
      if (!this.isGameplayInputLocked()) this.commands.trainUnit('royal_guard');
    });
    kb.on('keydown-I', () => {
      if (!this.isGameplayInputLocked()) this.commands.trainUnit('medic');
    });
    kb.on('keydown-R', () => {
      if (this.isGameplayInputLocked()) return;
      if (this.engine.buildMode) {
        this.commands.rotateBuildPreview();
      } else {
        this.commands.trainUnit('bomber');
      }
    });
    kb.on('keydown-T', () => {
      if (!this.isGameplayInputLocked()) this.commands.trainUnit('archer');
    });
    kb.on('keydown-O', () => {
      if (!this.isGameplayInputLocked()) this.commands.trainUnit('tank');
    });
    kb.on('keydown-FIVE', () => {
      if (!this.isGameplayInputLocked()) this.commands.trainUnit('assassin');
    });
    kb.on('keydown-SIX', () => {
      if (!this.isGameplayInputLocked()) this.commands.trainUnit('siege_beetle');
    });

    // Attack-Move (K), Select All Army (F), Pause (P)
    kb.on('keydown-K', () => {
      if (!this.isGameplayInputLocked()) this.commands.startAttackMoveMode();
    });
    kb.on('keydown-F', () => {
      if (!this.isGameplayInputLocked()) this.commands.selectAllCombatUnits();
    });
    kb.on('keydown-P', () => {
      if (!this.isGameplayInputLocked()) this.commands.togglePause();
    });

    const buildByDigit: Record<number, BuildingType> = {
      1: 'nursery',
      2: 'storage',
      3: 'wall',
      4: 'spitter_mound',
    };
    const groupKeys = [
      { code: 'ONE', group: 1 },
      { code: 'TWO', group: 2 },
      { code: 'THREE', group: 3 },
      { code: 'FOUR', group: 4 },
    ];
    for (const gk of groupKeys) {
      kb.on(`keydown-${gk.code}`, (evt: KeyboardEvent) => {
        if (this.isGameplayInputLocked()) return;
        if (evt.ctrlKey || evt.metaKey) {
          evt.preventDefault();
          this.commands.assignControlGroup(gk.group);
        } else if (this.engine.buildMenuOpen) {
          this.commands.startBuildMode(buildByDigit[gk.group]);
        } else {
          this.commands.selectControlGroup(gk.group);
        }
      });
    }
  }

  private setupPointerInput(): void {
    this.input.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      const worldPoint = this.cameras.main.getWorldPoint(pointer.x, pointer.y);
      this.pointerWorld.x = worldPoint.x;
      this.pointerWorld.y = worldPoint.y;

      if (pointer.middleButtonDown()) {
        this.isMiddlePanning = true;
        this.panLastScreen.x = pointer.x;
        this.panLastScreen.y = pointer.y;
        return;
      }

      if (this.engine.matchStatus !== 'playing') return;

      if (pointer.rightButtonDown()) {
        if (
          this.engine.buildMode ||
          this.engine.buildTrapMode ||
          this.engine.outpostBuildMode ||
          this.engine.attackMoveMode ||
          this.engine.patrolMode ||
          this.engine.defendAreaMode
        ) {
          this.engine.buildMode = null;
          this.engine.buildTrapMode = null;
          this.engine.outpostBuildMode = null;
          this.engine.attackMoveMode = false;
          this.engine.patrolMode = false;
          this.engine.defendAreaMode = false;
          this.pushHUDState(true);
          return;
        }
        const order = this.engine.selectionSystem.issueRightClickOrder(
          worldPoint.x,
          worldPoint.y,
          this.engine.units,
          this.engine.buildings,
          this.engine.resourceSystem.nodes,
          this.engine.fogSystem,
          this.engine.territorySystem.flags,
          this.engine.ecosystemSystem.bosses,
        );
        if (order.kind !== 'none') {
          const color =
            order.kind === 'attack'
              ? 0xf87171
              : order.kind === 'gather'
                ? 0xfacc15
                : order.kind === 'build'
                  ? 0x4ade80
                  : order.kind === 'rally'
                    ? 0xc084fc
                    : 0x60a5fa;
          this.ripples.push({ x: order.x, y: order.y, color, age: 0, duration: 0.42, maxRadius: 28 });
        }
        this.pushHUDState(true);
        return;
      }

      if (pointer.leftButtonDown()) {
        if (this.engine.buildMode) {
          const prevMode = this.engine.buildMode;
          if (isWallBuildingType(prevMode) && this.engine.wallPlanMode === 'rect') {
            this.isDraggingWallRect = true;
            this.wallDragStartWorld.x = worldPoint.x;
            this.wallDragStartWorld.y = worldPoint.y;
            this.engine.updateWallRectPlan(worldPoint.x, worldPoint.y, worldPoint.x, worldPoint.y);
            this.pushHUDState(true);
            return;
          }
          if (isWallBuildingType(prevMode) && this.engine.wallPlanMode === 'path') {
            this.engine.addWallPathWaypoint(worldPoint.x, worldPoint.y);
            this.pushHUDState(true);
            return;
          }
          const keepOpen = Boolean(pointer.event.shiftKey) && isWallBuildingType(prevMode);
          const placed = this.engine.placePlayerBuilding(prevMode, worldPoint.x, worldPoint.y);
          if (placed) {
            this.ripples.push({
              x: placed.x,
              y: placed.y,
              color: 0x4ade80,
              age: 0,
              duration: 0.5,
              maxRadius: placed.radius + 20,
            });
            if (keepOpen) {
              this.engine.buildMode = prevMode;
              this.engine.buildMenuOpen = true;
            }
          }
          this.pushHUDState(true);
          return;
        }

        if (this.engine.outpostBuildMode) {
          const ok = this.engine.placePlayerOutpost(this.engine.outpostBuildMode, worldPoint.x, worldPoint.y);
          if (ok) {
            this.ripples.push({
              x: worldPoint.x,
              y: worldPoint.y,
              color: 0x38bdf8,
              age: 0,
              duration: 0.6,
              maxRadius: 56,
            });
          }
          this.pushHUDState(true);
          return;
        }

        if (this.engine.buildTrapMode) {
          const ok = this.engine.placePlayerTrap(this.engine.buildTrapMode, worldPoint.x, worldPoint.y);
          if (ok) {
            this.ripples.push({
              x: worldPoint.x,
              y: worldPoint.y,
              color: 0xfde047,
              age: 0,
              duration: 0.45,
              maxRadius: 34,
            });
          }
          this.pushHUDState(true);
          return;
        }

        if (this.engine.patrolMode) {
          this.engine.patrolMode = false;
          if (this.engine.selectionSystem.issuePatrol(worldPoint.x, worldPoint.y, this.engine.units)) {
            this.ripples.push({ x: worldPoint.x, y: worldPoint.y, color: 0x38bdf8, age: 0, duration: 0.45, maxRadius: 32 });
          }
          this.pushHUDState(true);
          return;
        }

        if (this.engine.defendAreaMode) {
          this.engine.defendAreaMode = false;
          if (this.engine.selectionSystem.issueDefendArea(worldPoint.x, worldPoint.y, this.engine.units)) {
            this.ripples.push({ x: worldPoint.x, y: worldPoint.y, color: 0xa78bfa, age: 0, duration: 0.45, maxRadius: 42 });
          }
          this.pushHUDState(true);
          return;
        }

        if (this.engine.attackMoveMode) {
          this.engine.attackMoveMode = false;
          const ok = this.engine.selectionSystem.issueAttackMove(worldPoint.x, worldPoint.y, this.engine.units);
          if (ok) {
            this.ripples.push({
              x: worldPoint.x,
              y: worldPoint.y,
              color: 0xf97316,
              age: 0,
              duration: 0.45,
              maxRadius: 34,
            });
          }
          this.pushHUDState(true);
          return;
        }

        this.isDraggingBox = true;
        this.dragStartWorld.x = worldPoint.x;
        this.dragStartWorld.y = worldPoint.y;
        this.dragCurrentWorld.x = worldPoint.x;
        this.dragCurrentWorld.y = worldPoint.y;
      }
    });

    this.input.on('pointermove', (pointer: Phaser.Input.Pointer) => {
      const worldPoint = this.cameras.main.getWorldPoint(pointer.x, pointer.y);
      this.pointerWorld.x = worldPoint.x;
      this.pointerWorld.y = worldPoint.y;

      if (this.isMiddlePanning) {
        this.engine.followCam = false;
        this.cameraCtrl.panByScreenDelta(pointer.x - this.panLastScreen.x, pointer.y - this.panLastScreen.y);
        this.panLastScreen.x = pointer.x;
        this.panLastScreen.y = pointer.y;
        return;
      }

      if (this.isDraggingWallRect) {
        this.engine.updateWallRectPlan(
          this.wallDragStartWorld.x,
          this.wallDragStartWorld.y,
          worldPoint.x,
          worldPoint.y,
        );
        return;
      }

      if (
        this.engine.buildMode &&
        isWallBuildingType(this.engine.buildMode) &&
        this.engine.wallPlanMode === 'path' &&
        this.engine.wallPathWaypoints.length > 0
      ) {
        this.engine.previewWallPathCursor(worldPoint.x, worldPoint.y);
      }

      if (this.isDraggingBox) {
        this.dragCurrentWorld.x = worldPoint.x;
        this.dragCurrentWorld.y = worldPoint.y;
      }
    });

    this.input.on('pointerup', (pointer: Phaser.Input.Pointer) => {
      if (!pointer.middleButtonDown()) this.isMiddlePanning = false;

      if (this.isDraggingWallRect && pointer.button === 0) {
        this.isDraggingWallRect = false;
        this.pushHUDState(true);
        return;
      }

      if (this.isDraggingBox && pointer.button === 0) {
        this.isDraggingBox = false;
        const additive = Boolean(pointer.event.shiftKey);
        const dragDist = Math.hypot(
          this.dragCurrentWorld.x - this.dragStartWorld.x,
          this.dragCurrentWorld.y - this.dragStartWorld.y,
        );

        if (dragDist < 10) {
          const hitUnit = this.engine.selectionSystem.selectAtPoint(
            this.dragCurrentWorld.x,
            this.dragCurrentWorld.y,
            additive,
            this.engine.units,
            this.engine.buildings,
            this.engine.resourceSystem.nodes,
            this.engine.fogSystem,
          );
          const now = performance.now();
          if (
            hitUnit &&
            hitUnit.factionId === this.engine.playerFactionId &&
            hitUnit.id === this.lastClickUnitId &&
            now - this.lastClickTime < 340
          ) {
            const wv = this.cameras.main.worldView;
            this.engine.selectionSystem.selectAllSameTypeVisible(
              hitUnit.unitType,
              wv.x,
              wv.y,
              wv.width,
              wv.height,
              this.engine.units,
              this.engine.buildings,
              this.engine.resourceSystem.nodes,
            );
            this.lastClickUnitId = null;
          } else {
            this.lastClickUnitId = hitUnit ? hitUnit.id : null;
            this.lastClickTime = now;
          }
        } else {
          this.engine.selectionSystem.selectInBox(
            this.dragStartWorld.x,
            this.dragStartWorld.y,
            this.dragCurrentWorld.x,
            this.dragCurrentWorld.y,
            additive,
            this.engine.units,
            this.engine.buildings,
            this.engine.resourceSystem.nodes,
          );
          this.lastClickUnitId = null;
        }
        this.pushHUDState(true);
      }
    });

    this.input.on('wheel', (_pointer: Phaser.Input.Pointer, _objs: unknown, _dx: number, dy: number) => {
      this.cameraCtrl.adjustZoomByWheel(dy);
    });
  }

  update(time: number, deltaMs: number): void {
    const dt = Math.min(SIMULATION_FIXED_MAX_DT, deltaMs / 1000);
    this.animClock += dt;

    // Feed direct WASD movement input into the playable Commander hero (blocked in modals/game-over!)
    if (this.isGameplayInputLocked()) {
      this.engine.commanderInputX = 0;
      this.engine.commanderInputY = 0;
    } else {
      this.engine.commanderInputX = (this.wasd.D.isDown ? 1 : 0) - (this.wasd.A.isDown ? 1 : 0);
      this.engine.commanderInputY = (this.wasd.S.isDown ? 1 : 0) - (this.wasd.W.isDown ? 1 : 0);
    }

    this.updateCameraPan(dt);

    const wv = this.cameras.main.worldView;
    this.engine.cameraView = { x: wv.x, y: wv.y, width: wv.width, height: wv.height, zoom: this.cameras.main.zoom };

    this.engine.step(dt);

    // Drain staggered bulk-wall construction pop animations from engine
    while (this.engine.pendingWallPops.length > 0) {
      const wp = this.engine.pendingWallPops.shift()!;
      this.wallBuildPops.push({ ...wp, elapsed: 0, dustFired: false });
    }
    if (this.wallBuildPops.length > 0) {
      let writeIdx = 0;
      for (let i = 0; i < this.wallBuildPops.length; i++) {
        const p = this.wallBuildPops[i];
        p.elapsed += dt;
        const activeT = p.elapsed - p.delay;
        if (activeT >= 0 && !p.dustFired) {
          p.dustFired = true;
          for (let k = 0; k < 4; k++) {
            const a = (k / 4) * Math.PI * 2 + Math.random() * 0.6;
            this.vfxPool.spawnParticle('dust', p.x, p.y, Math.cos(a) * 28, Math.sin(a) * 22 - 10, 0xd6c3a5, 0.42, 3.6, 0.92, -6);
          }
          this.vfxPool.spawnRing(p.x, p.y, 0x86efac, 6, 26, 0.28, 1.8);
        }
        if (activeT < 0.28) {
          this.wallBuildPops[writeIdx++] = p;
        }
      }
      this.wallBuildPops.length = writeIdx;
    }

    if (this.wallRubbleDecals.length > 0) {
      let rbWrite = 0;
      for (let i = 0; i < this.wallRubbleDecals.length; i++) {
        const rb = this.wallRubbleDecals[i];
        rb.age += dt;
        if (rb.age < rb.maxAge) {
          this.wallRubbleDecals[rbWrite++] = rb;
        }
      }
      this.wallRubbleDecals.length = rbWrite;
    }

    // Drain ability visual bursts from engine
    while (this.engine.pendingAbilityVisuals.length > 0) {
      const av = this.engine.pendingAbilityVisuals.shift()!;
      this.abilityEffects.push({
        kind: av.kind,
        x: av.x,
        y: av.y,
        angle: av.angle,
        age: 0,
        duration: av.kind === 'warcry' ? 0.9 : av.kind === 'blast' ? 0.65 : av.kind === 'heal' ? 0.55 : 0.48,
      });
      if (av.kind === 'blast') {
        this.vfxPool.emitExplosion(av.x, av.y, 82, 0xf97316, 0xa3e635);
        this.triggerCamShake(0.0055, 210);
      } else if (av.kind === 'cleave') {
        this.vfxPool.spawnSlash(av.x, av.y, av.angle, 0xfacc15, 42, 0.28);
        this.triggerCamShake(0.0028, 120);
      } else if (av.kind === 'warcry') {
        this.vfxPool.spawnRing(av.x, av.y, 0xfde047, 18, 220, 0.72, 3.0);
      }
    }
    if (this.camShakeCooldown > 0) this.camShakeCooldown = Math.max(0, this.camShakeCooldown - dt);

    // Smooth dead-zone CameraController follow & smooth zoom interpolation
    this.cameraCtrl.update(dt, this.engine.followCam, this.engine.getCommanderUnit());

    // Sync weather bed into Web Audio ambient mixer
    soundManager.setWeather(this.engine.weatherSystem.current);

    // Modal Render Optimization: skip redundant Graphics redraws while a full modal covers the viewport!
    const fullModalOpen =
      this.showTacticalMap ||
      this.showTechPanel ||
      this.showEvolutionModal ||
      this.showHelp ||
      this.showUnderground ||
      this.showSettingsModal ||
      this.showSaveLoadModal ||
      this.showLoreModal;

    if (!fullModalOpen) {
      const renderT0 = performance.now();
      const chunkT0 = performance.now();
      this.syncTerrainChunks();
      this.engine.profiler.recordChunkGen(performance.now() - chunkT0);
      this.syncFogTexture();
      this.syncSprites();
      this.drawUnderOverlays();
      this.drawWeatherOverlay(dt);
      this.drawTopOverlays(dt);
      this.drawDragBox();
      this.updateFloatingTexts(dt);
      this.engine.profiler.recordRender(performance.now() - renderT0);
    }
    this.engine.profiler.recordFrame(deltaMs);

    if (time - this.lastHudPush >= HUD_SYNC_INTERVAL_MS) {
      this.lastHudPush = time;
      this.pushHUDState(false);
    }
  }

  private updateCameraPan(dt: number): void {
    let vx = 0;
    let vy = 0;
    if (this.cursors.left.isDown) vx -= 1;
    if (this.cursors.right.isDown) vx += 1;
    if (this.cursors.up.isDown) vy -= 1;
    if (this.cursors.down.isDown) vy += 1;

    if (this.cameraCtrl.panByInput(vx, vy, dt)) {
      this.engine.followCam = false;
    }
  }

  private drawWeatherOverlay(dt: number): void {
    const g = this.weatherGraphics;
    g.clear();

    const wDef = this.engine.weatherSystem.getDefinition();
    const targetAlpha = wDef.tintAlpha;
    this.currentTintAlpha += (targetAlpha - this.currentTintAlpha) * Math.min(1, dt * 1.4);

    const wv = this.cameras.main.worldView;
    if (this.currentTintAlpha > 0.005) {
      const col = Phaser.Display.Color.HexStringToColor(wDef.tintColor).color;
      g.fillStyle(col, this.currentTintAlpha);
      g.fillRect(wv.x - 16, wv.y - 16, wv.width + 32, wv.height + 32);
    }

    // Respect accessibility Reduced Motion preference
    const reduced = this.engine.settings.reducedMotion;

    // Batched diagonal rain streaks + splash ripples during Rainstorm (2 state passes instead of ~190!)
    if (wDef.id === 'rain' && !reduced) {
      const z = this.cameras.main.zoom;
      const splashCoords: Array<[number, number, number]> = [];
      g.lineStyle(1.4 / z, 0xbae6fd, 0.42);
      for (const drop of this.raindrops) {
        drop.ry += drop.speed * dt;
        drop.rx -= drop.speed * 0.22 * dt;
        if (drop.ry > 1.05) {
          drop.ry = -0.05;
          drop.rx = Math.random() * 1.15;
        }
        if (drop.rx < -0.05) drop.rx = 1.08;
        const wx = wv.x + drop.rx * wv.width;
        const wy = wv.y + drop.ry * wv.height;
        const len = drop.len / z;
        g.lineBetween(wx, wy, wx - len * 0.28, wy + len);
        if (drop.ry > 0.72 && drop.ry < 0.75) {
          splashCoords.push([wx, wy + len, 4 + Math.sin(this.animClock * 12 + drop.rx * 20) * 1.8]);
        }
      }
      if (splashCoords.length > 0) {
        g.lineStyle(1, 0xe0f2fe, 0.24);
        for (let i = 0; i < splashCoords.length; i++) {
          g.strokeCircle(splashCoords[i][0], splashCoords[i][1], splashCoords[i][2]);
        }
      }
    }

    // Nightfall glowing drifting fireflies / spores
    if (wDef.id === 'night' && !reduced) {
      for (const f of this.fireflies) {
        f.ry = (f.ry + Math.sin(this.animClock * 0.7 + f.phase) * f.speed * dt + 1) % 1;
        f.rx = (f.rx + Math.cos(this.animClock * 0.5 + f.phase) * f.speed * dt + 1) % 1;
        const wx = wv.x + f.rx * wv.width;
        const wy = wv.y + f.ry * wv.height;
        const pulse = 0.35 + 0.55 * (0.5 + 0.5 * Math.sin(this.animClock * 3.2 + f.phase));
        g.fillStyle(0xfef08a, pulse * 0.32);
        g.fillCircle(wx, wy, 9);
        g.fillStyle(0xfef9c3, pulse * 0.85);
        g.fillCircle(wx, wy, 2.5);
      }
    }

    // Heatwave subtle shimmering golden edge pulse + warm rising ember motes
    if (wDef.id === 'heatwave') {
      const shimmer = 0.04 + 0.03 * Math.sin(this.animClock * 2.5);
      g.fillStyle(0xfbbf24, shimmer);
      g.fillRect(wv.x, wv.y, wv.width, wv.height);
      if (!reduced) {
        for (const m of this.ambientMotes) {
          m.ry = (m.ry - m.speed * 1.4 * dt + 1) % 1;
          m.rx = (m.rx + Math.sin(this.animClock * 0.9 + m.phase) * m.speed * 0.6 * dt + 1) % 1;
          const a = 0.22 + 0.28 * (0.5 + 0.5 * Math.sin(this.animClock * 2.8 + m.phase));
          g.fillStyle(0xfdba74, a);
          g.fillCircle(wv.x + m.rx * wv.width, wv.y + m.ry * wv.height, m.size);
        }
      }
    }

    // Clear daylight soft floating sunlit pollen & dust motes (micro-world atmosphere!)
    if (wDef.id === 'clear' && !reduced) {
      for (const m of this.ambientMotes) {
        m.rx = (m.rx + m.speed * 0.55 * dt) % 1;
        m.ry = (m.ry + Math.sin(this.animClock * 0.55 + m.phase) * m.speed * 0.35 * dt + 1) % 1;
        const a = 0.14 + 0.2 * (0.5 + 0.5 * Math.sin(this.animClock * 1.9 + m.phase));
        g.fillStyle(0xfef9c3, a);
        g.fillCircle(wv.x + m.rx * wv.width, wv.y + m.ry * wv.height, m.size * 0.95);
      }
    }

    // Lightweight atmospheric edge vignette & warm NW sunlight wash (color grading)
    const edgeThick = Math.max(24, Math.min(wv.width, wv.height) * 0.09);
    const vigColor = wDef.id === 'night' ? 0x050712 : 0x110c07;
    const vigAlpha = wDef.id === 'night' ? 0.24 : 0.14;
    g.fillStyle(vigColor, vigAlpha);
    g.fillRect(wv.x, wv.y, wv.width, edgeThick * 0.65);
    g.fillRect(wv.x, wv.y + wv.height - edgeThick * 0.65, wv.width, edgeThick * 0.65);
    g.fillRect(wv.x, wv.y, edgeThick * 0.55, wv.height);
    g.fillRect(wv.x + wv.width - edgeThick * 0.55, wv.y, edgeThick * 0.55, wv.height);
    if (wDef.id === 'clear' || wDef.id === 'heatwave') {
      g.fillStyle(0xfde68a, wDef.id === 'heatwave' ? 0.065 : 0.032);
      g.fillCircle(wv.x + 20, wv.y + 20, Math.min(wv.width, wv.height) * 0.52);
    }

    // Active World Event: Garden Hose Flood rushing lane
    const flood = this.engine.worldEventSystem.floodLane;
    if (flood) {
      g.lineStyle(flood.width, 0x0284c7, 0.32);
      g.lineBetween(flood.x1, flood.y1, flood.x2, flood.y2);
      g.lineStyle(flood.width * 0.65, 0x38bdf8, 0.25);
      g.lineBetween(flood.x1, flood.y1, flood.x2, flood.y2);
      // Scrolling white foam streaks
      const dx = flood.x2 - flood.x1;
      const dy = flood.y2 - flood.y1;
      g.lineStyle(3, 0xe0f2fe, 0.48);
      for (let i = 0; i < 16; i++) {
        const t = ((i / 16) + this.animClock * 0.14) % 1;
        const fx = flood.x1 + dx * t;
        const fy = flood.y1 + dy * t;
        const off = ((i % 3) - 1) * (flood.width * 0.22);
        g.lineBetween(fx - off, fy + off * 0.4, fx + dx * 0.025 - off, fy + dy * 0.025 + off * 0.4);
      }
    }

    // Active World Event: Magnifying Sunbeams
    for (const beam of this.engine.worldEventSystem.sunbeams) {
      g.fillStyle(0xfef08a, 0.22);
      g.fillCircle(beam.x, beam.y, beam.radius);
      g.fillStyle(0xffffff, 0.28);
      g.fillCircle(beam.x, beam.y, beam.radius * 0.45);
      g.lineStyle(3, 0xf97316, 0.85);
      g.strokeCircle(beam.x, beam.y, beam.radius);
    }
  }

  private syncSprites(): void {
    const fog = this.engine.fogSystem;
    const wv = this.cameras.main.worldView;
    const pad = 120;
    const inView = (x: number, y: number) =>
      x >= wv.x - pad && x <= wv.x + wv.width + pad && y >= wv.y - pad && y <= wv.y + wv.height + pad;

    // Cull decorative world props outside visible viewport for 8192x8192 performance
    for (let i = 0; i < this.propSprites.length; i++) {
      const sp = this.propSprites[i];
      sp.setVisible(inView(sp.x, sp.y) && fog.isExplored(sp.x, sp.y));
    }

    const activeNodeIds = new Set<number>();
    for (const node of this.engine.resourceSystem.nodes) {
      activeNodeIds.add(node.id);
      let sprite = this.resourceSprites.get(node.id);
      const texKey =
        node.resourceType === 'food' && node.foodSubtype
          ? foodTextureKey(node.foodSubtype)
          : resourceTextureKey(node.resourceType);
      if (!sprite) {
        sprite = this.add.image(node.x, node.y, texKey).setDepth(5);
        this.resourceSprites.set(node.id, sprite);
      } else if (sprite.texture.key !== texKey) {
        sprite.setTexture(texKey);
      }
      const explored = inView(node.x, node.y) && fog.isExplored(node.x, node.y);
      sprite.setVisible(explored);
      if (!explored) continue;
      const shake = node.shakeTimer > 0 ? Math.sin(node.shakeTimer * 65) * 2.5 : 0;
      sprite.setPosition(node.x + shake, node.y);
      sprite.setScale(node.scaleFactor);
      if (node.state === 'depleted') {
        sprite.setAlpha(0.28);
        sprite.setTint(0x78716c);
      } else if (node.state === 'regenerating') {
        sprite.setAlpha(0.55 + node.regenProgress * 0.45);
        sprite.setTint(0xa7f3d0);
      } else {
        sprite.setAlpha(1);
        sprite.clearTint();
      }
    }
    for (const [id, sprite] of this.resourceSprites) {
      if (!activeNodeIds.has(id)) {
        sprite.destroy();
        this.resourceSprites.delete(id);
      }
    }

    // Spider Web Traps (honors Keen Antennae extended reveal!)
    const activeWebIds = new Set<number>();
    for (const trap of this.engine.webTraps) {
      activeWebIds.add(trap.id);
      let sprite = this.webTrapSprites.get(trap.id);
      if (!sprite) {
        sprite = this.add.image(trap.x, trap.y, WEB_TRAP_TEXTURE_KEY).setDepth(4);
        this.webTrapSprites.set(trap.id, sprite);
      }
      const vis = this.engine.isWebTrapVisibleToPlayer(trap);
      sprite.setVisible(vis);
      if (!vis) continue;
      const fade = Math.min(1, trap.remainingLife / 6);
      sprite.setAlpha(0.75 * fade);
      sprite.setRotation((trap.id * 0.7) % Math.PI);
    }
    for (const [id, sprite] of this.webTrapSprites) {
      if (!activeWebIds.has(id)) {
        sprite.destroy();
        this.webTrapSprites.delete(id);
      }
    }

    // Buildable surface defence Traps (Spike / Slowdown / Damage — 2-state active/idle sprites!)
    const activeTrapIds = new Set<number>();
    for (const trap of this.engine.defenceSystem.traps) {
      if (!trap.alive) continue;
      activeTrapIds.add(trap.id);
      const isSprung = trap.lastTriggeredTimer > 0;
      const desiredTrapKey = trapTextureKey(trap.trapType, isSprung);
      let sprite = this.trapSprites.get(trap.id);
      if (!sprite) {
        sprite = this.add.image(trap.x, trap.y, desiredTrapKey).setDepth(4.2);
        this.trapSprites.set(trap.id, sprite);
      } else if (sprite.texture.key !== desiredTrapKey) {
        sprite.setTexture(desiredTrapKey);
      }
      if (isSprung && !this.trapWasTriggered.has(trap.id)) {
        this.trapWasTriggered.add(trap.id);
        const burstCol = trap.trapType === 'slow_trap' ? 0x38bdf8 : trap.trapType === 'damage_trap' ? 0xa3e635 : 0xfde047;
        this.vfxPool.emitHitBurst(trap.x, trap.y, burstCol, 1.35);
      } else if (!isSprung) {
        this.trapWasTriggered.delete(trap.id);
      }
      const vis = trap.factionId === this.engine.playerFactionId || fog.isVisible(trap.x, trap.y);
      sprite.setVisible(vis);
      if (!vis) continue;
      sprite.setPosition(trap.x, trap.y);
      sprite.setAlpha(isSprung ? 1 : trap.isArmed ? 0.96 : 0.44);
      sprite.setScale(isSprung ? 1.08 : 1);
    }
    for (const [id, sprite] of this.trapSprites) {
      if (!activeTrapIds.has(id)) {
        this.trapWasTriggered.delete(id);
        sprite.destroy();
        this.trapSprites.delete(id);
      }
    }

    const activeBldgIds = new Set<number>();
    const activeWallEquipIds = new Set<number>();
    const nextKnownBldgs = new Map<number, { x: number; y: number; radius: number; factionId: string; isWall: boolean }>();
    for (const b of this.engine.buildings) {
      activeBldgIds.add(b.id);
      nextKnownBldgs.set(b.id, {
        x: b.x,
        y: b.y,
        radius: b.radius,
        factionId: b.factionId,
        isWall: isWallBuildingType(b.buildingType),
      });
      const isWall = isWallBuildingType(b.buildingType);
      const desiredKey = isWall
        ? wallAutoTileTextureKey(b.buildingType, b.wallMask)
        : resolveBuildingTextureKey(b.factionId, b.buildingType, b.level);
      let sprite = this.buildingSprites.get(b.id);
      if (!sprite) {
        sprite = this.add.image(b.x, b.y, desiredKey).setDepth(10);
        this.buildingSprites.set(b.id, sprite);
      } else if (sprite.texture.key !== desiredKey) {
        sprite.setTexture(desiredKey);
      }
      const isPlayer = b.factionId === this.engine.playerFactionId;
      const isVis = isPlayer || fog.isVisible(b.x, b.y);
      const isExp = isPlayer || b.seenByPlayer || fog.isExplored(b.x, b.y);
      const visibleOnScreen = isExp && inView(b.x, b.y);
      sprite.setVisible(visibleOnScreen);
      if (!visibleOnScreen) continue;

      sprite.setPosition(b.x, b.y);
      sprite.setRotation(isWall ? 0 : (b.rotation * Math.PI) / 180);
      if (!b.isConstructed) {
        sprite.setAlpha(0.45 + b.buildProgress * 0.45);
        sprite.setScale(0.84 + b.buildProgress * 0.16);
      } else {
        sprite.setAlpha(isVis ? 1 : 0.72);
        sprite.setScale(1);
      }
      if (isVis && b.hurtFlashTimer > 0) sprite.setTint(0xff9999);
      else sprite.clearTint();

      if (isWall && b.mountedEquipment) {
        activeWallEquipIds.add(b.id);
        const eqKey = wallEquipmentTextureKey(b.mountedEquipment);
        let eqSprite = this.wallEquipSprites.get(b.id);
        if (!eqSprite) {
          eqSprite = this.add.image(b.x, b.y - 3, eqKey).setDepth(11.5);
          this.wallEquipSprites.set(b.id, eqSprite);
        } else if (eqSprite.texture.key !== eqKey) {
          eqSprite.setTexture(eqKey);
        }
        eqSprite.setPosition(b.x, b.y - 3);
        eqSprite.setVisible(visibleOnScreen);
        eqSprite.setAlpha(isVis ? 1 : 0.65);
      }
    }
    for (const [id, sprite] of this.buildingSprites) {
      if (!activeBldgIds.has(id)) {
        const prev = this.lastKnownBuildings.get(id);
        if (prev && inView(prev.x, prev.y) && (prev.factionId === this.engine.playerFactionId || fog.isVisible(prev.x, prev.y))) {
          this.vfxPool.emitExplosion(prev.x, prev.y, prev.radius + 26, 0xf97316, 0xfde047);
          this.triggerCamShake(0.0048, 190);
          if (prev.isWall) {
            this.wallRubbleDecals.push({ x: prev.x, y: prev.y, radius: prev.radius, age: 0, maxAge: 28 });
            if (this.wallRubbleDecals.length > 36) this.wallRubbleDecals.shift();
          }
        }
        sprite.destroy();
        this.buildingSprites.delete(id);
      }
    }
    this.lastKnownBuildings = nextKnownBldgs;
    for (const [id, sprite] of this.wallEquipSprites) {
      if (!activeWallEquipIds.has(id)) {
        sprite.destroy();
        this.wallEquipSprites.delete(id);
      }
    }

    const activeUnitIds = new Set<number>();
    const nextKnownUnits = new Map<number, { x: number; y: number; color: number; lastAttackCd: number }>();
    for (const u of this.engine.units) {
      activeUnitIds.add(u.id);
      const uAccent = Phaser.Display.Color.HexStringToColor(FACTIONS[u.factionId].palette.accent).color;
      const prevU = this.lastKnownUnits.get(u.id);
      nextKnownUnits.set(u.id, { x: u.x, y: u.y, color: uAccent, lastAttackCd: u.attackCooldownTimer });

      const frame: 0 | 1 = Math.floor(u.animTimer * 2.2) % 2 === 0 ? 0 : 1;
      const texKey = unitTextureKey(u.factionId, u.unitType, frame);
      let sprite = this.unitSprites.get(u.id);
      if (!sprite) {
        sprite = this.add.image(u.x, u.y, texKey).setDepth(16);
        this.unitSprites.set(u.id, sprite);
      } else if (sprite.texture.key !== texKey) {
        sprite.setTexture(texKey);
      }
      const visible = (u.factionId === this.engine.playerFactionId || fog.isVisible(u.x, u.y)) && inView(u.x, u.y);
      sprite.setVisible(visible);
      if (!visible) continue;

      // Spawn mandible slash arc right as a melee attack strikes
      if (
        !u.def.isRanged &&
        u.state === 'attacking' &&
        prevU &&
        u.attackCooldownTimer > prevU.lastAttackCd + 0.15
      ) {
        const slashCol = u.unitType === 'commander' ? 0xfacc15 : u.factionId === 'red_fire_ants' ? 0xfb923c : u.factionId === 'spiders' ? 0xe879f9 : 0xe0f2fe;
        this.vfxPool.spawnSlash(
          u.x + Math.cos(u.angle) * (u.radius * 0.65),
          u.y + Math.sin(u.angle) * (u.radius * 0.65),
          u.angle,
          slashCol,
          u.radius + 5,
          0.18,
        );
      }

      // Procedural 2.5D stride squash/stretch, attack lunge offset & hit recoil pop
      const isIdle = Math.abs(u.vx) < 1 && Math.abs(u.vy) < 1;
      let lungeX = 0;
      let lungeY = 0;
      if (u.state === 'attacking' && u.attackCooldownTimer > u.effectiveAttackCooldown * 0.68) {
        lungeX = Math.cos(u.angle) * 3.2;
        lungeY = Math.sin(u.angle) * 3.2;
      }
      const stride = !isIdle ? Math.sin(u.animTimer * 10.5) * 0.055 : 0;
      const hurtPop = u.hurtFlashTimer > 0 ? 0.12 : 0;
      sprite.setPosition(u.x + lungeX, u.y + lungeY);
      sprite.setScale(1 + stride + hurtPop, 1 - stride * 0.8 + hurtPop);
      const idleTwitch = isIdle ? Math.sin(this.animClock * 4.2 + u.id * 1.7) * 0.045 : 0;
      sprite.setRotation(u.angle + idleTwitch);
      if (u.hurtFlashTimer > 0) sprite.setTint(0xff8a8a);
      else if (u.acidShredTimer > 0) sprite.setTint(0xbef264);
      else if (u.webSlowTimer > 0) sprite.setTint(0xd8b4fe);
      else if (u.burnTimer > 0) sprite.setTint(0xfdba74);
      else sprite.clearTint();
    }
    for (const [id, sprite] of this.unitSprites) {
      if (!activeUnitIds.has(id)) {
        const prev = this.lastKnownUnits.get(id);
        if (prev && inView(prev.x, prev.y) && fog.isVisible(prev.x, prev.y)) {
          this.vfxPool.emitDeathPoof(prev.x, prev.y, prev.color);
        }
        sprite.destroy();
        this.unitSprites.delete(id);
      }
    }
    this.lastKnownUnits = nextKnownUnits;

    // World Bosses (Giant Stag Beetle & Nightfall Praying Mantis)
    const activeBossIds = new Set<number>();
    for (const boss of this.engine.ecosystemSystem.bosses) {
      activeBossIds.add(boss.id);
      let sprite = this.bossSprites.get(boss.id);
      if (!sprite) {
        sprite = this.add.image(boss.x, boss.y, BOSS_TEXTURE_KEYS[boss.bossType]).setDepth(20);
        this.bossSprites.set(boss.id, sprite);
      }
      const vis = fog.isVisible(boss.x, boss.y);
      sprite.setVisible(vis);
      if (!vis) continue;
      sprite.setPosition(boss.x, boss.y);
      sprite.setRotation(boss.angle);
      if (boss.hurtFlashTimer > 0) sprite.setTint(0xff9999);
      else if (boss.chargeTelegraphTimer > 0) sprite.setTint(0xfde047);
      else if (boss.acidShredTimer > 0) sprite.setTint(0xbef264);
      else sprite.clearTint();
    }
    for (const [id, sprite] of this.bossSprites) {
      if (!activeBossIds.has(id)) {
        sprite.destroy();
        this.bossSprites.delete(id);
      }
    }

    // Dropped Feast jackpot sprite (recreates cleanly if feastKind changes on subsequent events!)
    const fp = this.engine.worldEventSystem.feastPos;
    const fk = this.engine.worldEventSystem.feastKind;
    if (fp && fk) {
      if (!this.feastSprite || this.feastSpriteKind !== fk) {
        if (this.feastSprite) this.feastSprite.destroy();
        this.feastSprite = this.add.image(fp.x, fp.y, FEAST_TEXTURE_KEYS[fk]).setDepth(4);
        this.feastSpriteKind = fk;
      }
      this.feastSprite.setPosition(fp.x, fp.y);
      this.feastSprite.setVisible(fog.isExplored(fp.x, fp.y));
    } else if (this.feastSprite) {
      this.feastSprite.destroy();
      this.feastSprite = null;
      this.feastSpriteKind = null;
    }

    // Legacy landmark sprites removed in v5.0 (no fixed outposts)
  }

  private drawUnderOverlays(): void {
    const g = this.underGraphics;
    g.clear();
    const fog = this.engine.fogSystem;
    const wv = this.cameras.main.worldView;
    const cullPad = 140;
    const inView = (x: number, y: number, extra = 0) =>
      x >= wv.x - cullPad - extra &&
      x <= wv.x + wv.width + cullPad + extra &&
      y >= wv.y - cullPad - extra &&
      y <= wv.y + wv.height + cullPad + extra;
    let drawHint = 0;

    // Live sunlit shimmer glints gliding across visible river/pond tiles
    if (!this.engine.settings.reducedMotion) {
      const gxStep = 140;
      const sxStart = Math.floor(wv.x / gxStep) * gxStep;
      const syStart = Math.floor(wv.y / gxStep) * gxStep;
      g.lineStyle(1.8, 0xe0f2fe, 0.34);
      for (let sy = syStart; sy <= wv.y + wv.height; sy += gxStep) {
        for (let sx = sxStart; sx <= wv.x + wv.width; sx += gxStep) {
          if (!this.engine.mapManager.isWaterAtWorld(sx, sy)) continue;
          const phase = (sx * 0.013 + sy * 0.017) % 6.28;
          const ox = Math.sin(this.animClock * 1.9 + phase) * 18;
          const oy = Math.cos(this.animClock * 1.2 + phase) * 6;
          g.lineBetween(sx + ox - 8, sy + oy, sx + ox + 10, sy + oy - 2);
        }
      }
    }

    // Destroyed wall ground-level rubble remains (fading over 28s, capped at 36)
    for (let i = 0; i < this.wallRubbleDecals.length; i++) {
      const rb = this.wallRubbleDecals[i];
      if (!inView(rb.x, rb.y, 28)) continue;
      const a = Math.max(0, 1 - rb.age / rb.maxAge) * 0.78;
      g.fillStyle(0x261c15, a * 0.65);
      g.fillCircle(rb.x, rb.y, rb.radius * 0.9);
      g.fillStyle(0x786552, a);
      g.fillRect(rb.x - 9, rb.y - 4, 7, 5);
      g.fillRect(rb.x + 2, rb.y - 7, 6, 4.5);
      g.fillRect(rb.x - 3, rb.y + 3, 8, 5);
    }

    // Pheromone trails left by returning workers & exploring scouts (viewport culled!)
    for (const pt of this.engine.pheromoneTrails) {
      if (!inView(pt.x, pt.y)) continue;
      const alpha = Math.max(0, 1 - pt.age / pt.maxAge) * 0.48;
      if (alpha <= 0.02) continue;
      const col =
        pt.kind === 'food'
          ? 0xfacc15
          : pt.kind === 'material'
            ? 0xfb923c
            : pt.kind === 'water'
              ? 0x38bdf8
              : 0xbae6fd;
      g.fillStyle(col, alpha);
      g.fillCircle(pt.x, pt.y, pt.kind === 'scout' ? 2.1 : 2.6);
      drawHint += 1;
    }

    // Dynamic Directional 2.5D Drop Shadows (strictly viewport culled for 60 FPS!)
    const weatherId = this.engine.weatherSystem.current;
    const shX = weatherId === 'night' ? 9 : weatherId === 'heatwave' ? 2 : weatherId === 'rain' ? 3 : 5;
    const shY = weatherId === 'night' ? 11 : weatherId === 'heatwave' ? 3 : weatherId === 'rain' ? 4 : 6;
    const shAlpha = weatherId === 'rain' ? 0.2 : weatherId === 'night' ? 0.42 : 0.28;
    g.fillStyle(0x090705, shAlpha);
    for (const b of this.engine.buildings) {
      if (!inView(b.x, b.y, b.radius)) continue;
      if (b.factionId !== this.engine.playerFactionId && !b.seenByPlayer && !fog.isExplored(b.x, b.y)) continue;
      g.fillEllipse(b.x + shX * 1.4, b.y + shY * 1.4, b.radius * 2.05, b.radius * 1.55);
      drawHint += 1;
    }
    for (const u of this.engine.units) {
      if (!inView(u.x, u.y, u.radius)) continue;
      if (u.factionId !== this.engine.playerFactionId && !fog.isVisible(u.x, u.y)) continue;
      g.fillEllipse(u.x + shX, u.y + shY, u.radius * 2.0, u.radius * 1.25);
      drawHint += 1;
    }
    for (const boss of this.engine.ecosystemSystem.bosses) {
      if (!inView(boss.x, boss.y, boss.radius) || !fog.isVisible(boss.x, boss.y)) continue;
      g.fillEllipse(boss.x + shX * 1.6, boss.y + shY * 1.6, boss.radius * 2.3, boss.radius * 1.5);
    }
    this.engine.profiler.drawCountHint = drawHint;

    // Active Physical Convoys: destination route tether + cargo beacon ring
    for (const convoy of this.engine.convoySystem.convoys) {
      if (convoy.settled) continue;
      if (convoy.factionId !== this.engine.playerFactionId && !fog.isVisible(convoy.x, convoy.y)) continue;
      const col = convoy.status === 'intercepted' ? 0xef4444 : convoy.routeStatus === 'risky' ? 0xfacc15 : 0x38bdf8;
      g.lineStyle(1.8, col, 0.55);
      g.lineBetween(convoy.x, convoy.y, convoy.destX, convoy.destY);
      if (inView(convoy.x, convoy.y)) {
        g.fillStyle(col, 0.25);
        g.fillCircle(convoy.x, convoy.y, 18);
        g.lineStyle(2.2, col, 0.9);
        g.strokeCircle(convoy.x, convoy.y, 18);
      }
    }

    // Active Outpost Sieges: pulsing crimson siege ring
    for (const s of this.engine.siegeSystem.sieges) {
      if (s.status !== 'active' && s.status !== 'forming') continue;
      if (!inView(s.x, s.y, 200)) continue;
      const pulse = 0.5 + 0.35 * Math.sin(this.animClock * 6);
      g.lineStyle(3, 0xef4444, pulse);
      g.strokeCircle(s.x, s.y, 110 + pulse * 18);
    }

    // Lingering Acid Puddles from Exploding Bomber Ants (3s duration, -2 ARM shred)
    for (const ap of this.engine.acidPuddles) {
      if (!ap.alive) continue;
      if (ap.factionId !== this.engine.playerFactionId && !fog.isVisible(ap.x, ap.y)) continue;
      const alpha = Math.min(1, ap.remaining / 1.2);
      g.fillStyle(0x84cc16, 0.24 * alpha);
      g.fillCircle(ap.x, ap.y, ap.radius);
      g.lineStyle(1.8, 0xbef264, 0.55 * alpha);
      g.strokeCircle(ap.x, ap.y, ap.radius);
    }

    // Animated green Aphid Colonies bobbing on lush plant stems
    for (const ac of this.engine.ecosystemSystem.aphids) {
      if (!fog.isExplored(ac.x, ac.y)) continue;
      g.fillStyle(0x166534, 0.72);
      g.fillCircle(ac.x, ac.y, 18);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + this.animClock * 0.6;
        const r = 8 + Math.sin(this.animClock * 3 + i) * 2.5;
        g.fillStyle(0x86efac, 0.95);
        g.fillCircle(ac.x + Math.cos(a) * r, ac.y + Math.sin(a) * r, 3.1);
      }
      if (ac.ownerId) {
        const col = Phaser.Display.Color.HexStringToColor(FACTIONS[ac.ownerId].palette.accent).color;
        g.lineStyle(1.8, col, 0.6);
        g.strokeCircle(ac.x, ac.y, 24);
      }
    }

    // Battlefield Remains (decomposing carcasses — viewport culled)
    for (const rem of this.engine.remainsSystem.remains) {
      if (!rem.alive || !inView(rem.x, rem.y) || !fog.isExplored(rem.x, rem.y)) continue;
      const fade = Math.max(0.18, rem.foodRemaining / Math.max(1, rem.maxFood));
      const baseCol = rem.decayProgress > 0.7 ? 0x57534e : rem.foodRemaining < rem.maxFood * 0.6 ? 0x7c2d12 : 0x991b1b;
      g.fillStyle(baseCol, 0.55 * fade);
      g.fillCircle(rem.x, rem.y, 7 + Math.min(8, rem.maxFood / 18));
      g.fillStyle(0xfca5a5, 0.45 * fade);
      g.fillCircle(rem.x - 2, rem.y - 1, 2.5);
    }

    // Independent Raider Camps (visible when explored) + physical roaming Raider squads
    for (const camp of this.engine.raiderSystem.camps) {
      if (!inView(camp.x, camp.y, 60) || !fog.isExplored(camp.x, camp.y)) continue;
      g.fillStyle(0x450a0a, 0.45);
      g.fillCircle(camp.x, camp.y, 38);
      g.lineStyle(2, 0xef4444, 0.72);
      g.strokeCircle(camp.x, camp.y, 38);
      g.fillStyle(0xf87171, 0.85);
      g.fillTriangle(camp.x, camp.y - 14, camp.x + 12, camp.y + 8, camp.x - 12, camp.y + 8);
    }
    for (const sq of this.engine.raiderSystem.squads) {
      if (!sq.alive || !inView(sq.x, sq.y, 32) || !fog.isVisible(sq.x, sq.y)) continue;
      g.fillStyle(0x7c2d12, 0.95);
      g.fillCircle(sq.x, sq.y, 9);
      g.lineStyle(2, 0xfb7185, 0.95);
      g.strokeCircle(sq.x, sq.y, 9);
      if (sq.carryingFood > 0) {
        g.fillStyle(0xfacc15, 0.95);
        g.fillCircle(sq.x + 6, sq.y - 6, 4);
      }
    }

    // Ancient First Brood Lore Relic Beacons
    for (const rel of this.engine.campaignSystem.getRelicPositions()) {
      if (rel.discovered || !inView(rel.x, rel.y, 60) || !fog.isExplored(rel.x, rel.y)) continue;
      const p = 0.5 + 0.5 * Math.sin(this.animClock * 3.8);
      g.fillStyle(0xc084fc, 0.2 + p * 0.14);
      g.fillCircle(rel.x, rel.y, 20 + p * 6);
      g.lineStyle(2.2, 0xfde047, 0.85);
      g.strokeCircle(rel.x, rel.y, 14);
      g.fillStyle(0xe879f9, 0.95);
      g.fillCircle(rel.x, rel.y, 5);
    }

    // Strategic Supply Network Overlay (links HQ <-> Outposts)
    if (this.engine.strategicOverlay === 'supply' || this.engine.strategicOverlay === 'territory') {
      for (const link of this.engine.logisticsSystem.playerLinks) {
        const col = link.status === 'safe' ? 0x4ade80 : link.status === 'risky' ? 0xfacc15 : 0xef4444;
        g.lineStyle(link.status === 'cut' ? 3 : 2.2, col, 0.72);
        g.lineBetween(link.fromX, link.fromY, link.toX, link.toY);
      }
    }

    // Strategic Resource Highlight Overlay
    if (this.engine.strategicOverlay === 'resources') {
      for (const n of this.engine.resourceSystem.nodes) {
        if (!fog.isExplored(n.x, n.y) || n.state === 'depleted') continue;
        const rCol = Phaser.Display.Color.HexStringToColor(RESOURCE_META[n.resourceType].lightColor).color;
        g.lineStyle(1.8, rCol, 0.55);
        g.strokeCircle(n.x, n.y, n.radius + 9);
      }
    }

    // Territory Capture Outpost Flags, capture rings, progress arcs & waving pennants
    const activeFlagIds = new Set<number>();
    for (const flag of this.engine.territorySystem.flags) {
      activeFlagIds.add(flag.id);
      const explored = flag.ownerId === this.engine.playerFactionId || fog.isExplored(flag.x, flag.y);
      let label = this.territoryLabels.get(flag.id);
      if (!label) {
        label = this.add
          .text(flag.x, flag.y - 38, `${flag.name} (${flag.bonusLabel})`, {
            fontFamily: 'Inter, Segoe UI, system-ui, sans-serif',
            fontSize: '11px',
            fontStyle: 'bold',
            color: '#fef3c7',
            stroke: '#120e0a',
            strokeThickness: 3,
          })
          .setOrigin(0.5)
          .setDepth(28);
        this.territoryLabels.set(flag.id, label);
      }
      label.setVisible(explored);
      if (!explored) continue;

      const ownerColor = flag.ownerId
        ? Phaser.Display.Color.HexStringToColor(FACTIONS[flag.ownerId].palette.accent).color
        : 0xd6d3d1;
      const capColor = flag.capturingFactionId
        ? Phaser.Display.Color.HexStringToColor(FACTIONS[flag.capturingFactionId].palette.accent).color
        : ownerColor;

      // Capture perimeter circle
      g.lineStyle(1.8, flag.contested ? 0xf87171 : ownerColor, flag.ownerId ? 0.36 : 0.24);
      g.strokeCircle(flag.x, flag.y, flag.captureRadius);
      g.fillStyle(ownerColor, flag.ownerId ? 0.08 : 0.04);
      g.fillCircle(flag.x, flag.y, flag.captureRadius);

      // Base stone plinth
      g.fillStyle(0x272019, 0.92);
      g.fillCircle(flag.x, flag.y, 18);
      g.lineStyle(2.5, ownerColor, 0.9);
      g.strokeCircle(flag.x, flag.y, 18);

      // Radial capture progress arc
      if (flag.captureProgress > 0 && flag.capturingFactionId) {
        g.lineStyle(4.5, capColor, 0.95);
        g.beginPath();
        g.arc(
          flag.x,
          flag.y,
          26,
          -Math.PI / 2,
          -Math.PI / 2 + Math.PI * 2 * flag.captureProgress,
        );
        g.strokePath();
      }

      // Flagpole + animated waving faction cloth pennant
      const wave = Math.sin(this.animClock * 5.2 + flag.id) * 4.0;
      g.lineStyle(3, 0xe7e5e4, 0.95);
      g.lineBetween(flag.x, flag.y + 4, flag.x, flag.y - 26);
      g.fillStyle(ownerColor, 0.98);
      g.fillTriangle(flag.x + 1, flag.y - 25, flag.x + 23, flag.y - 18 + wave, flag.x + 1, flag.y - 11);

      // Extra influence ring when Territory overlay is active
      if (this.engine.strategicOverlay === 'territory') {
        g.lineStyle(2, flag.supplyConnected ? ownerColor : 0xef4444, 0.45);
        g.strokeCircle(flag.x, flag.y, OUTPOST_CATALOG[flag.outpostType].influenceRadius);
      }
    }
    for (const [fid, lbl] of this.territoryLabels) {
      if (!activeFlagIds.has(fid)) {
        lbl.destroy();
        this.territoryLabels.delete(fid);
      }
    }

    for (const b of this.engine.buildings) {
      if (!inView(b.x, b.y, b.radius + 32)) continue;
      const isPlayer = b.factionId === this.engine.playerFactionId;
      if (!isPlayer && !b.seenByPlayer && !fog.isExplored(b.x, b.y)) continue;

      if (b.def.isHQ) {
        const col = Phaser.Display.Color.HexStringToColor(FACTIONS[b.factionId].palette.accent).color;
        g.lineStyle(2, col, 0.16);
        g.strokeCircle(b.x, b.y, b.radius + 14);
      }
      if (b.selected) {
        const col = Phaser.Display.Color.HexStringToColor(FACTIONS[b.factionId].palette.selection).color;
        g.lineStyle(2.5, col, 0.92);
        g.strokeCircle(b.x, b.y, b.radius + 6);

        // Turret attack range indicator on selected turret / HQ
        if (isPlayer && b.def.attackRange) {
          g.lineStyle(1.4, b.buildingType === 'defence_tower' ? 0xfbbf24 : 0x84cc16, 0.35);
          g.strokeCircle(b.x, b.y, b.def.attackRange);
        }
        if (isPlayer && b.buildingType === 'guard_post') {
          g.lineStyle(1.5, 0x60a5fa, 0.42);
          g.strokeCircle(b.x, b.y, COMBAT_BALANCE.guardPostAuraRadius);
        }
        if (isPlayer && b.buildingType === 'healing_chamber') {
          g.lineStyle(1.5, 0x4ade80, 0.42);
          g.strokeCircle(b.x, b.y, COMBAT_BALANCE.healingChamberRadius);
        }

        if (isPlayer && b.def.trainableUnits.length > 0) {
          g.lineStyle(1.6, 0xc084fc, 0.55);
          g.lineBetween(b.x, b.y, b.rallyPoint.x, b.rallyPoint.y);
          g.fillStyle(0xc084fc, 0.9);
          g.fillCircle(b.rallyPoint.x, b.rallyPoint.y, 4.5);
        }
      }
    }

    for (const n of this.engine.resourceSystem.nodes) {
      if (!inView(n.x, n.y, n.radius + 16) || !fog.isExplored(n.x, n.y)) continue;
      if (n.state === 'depleted' || n.state === 'regenerating') {
        const ringColor = n.state === 'regenerating' ? 0x4ade80 : 0xa8a29e;
        g.lineStyle(2.2, ringColor, n.state === 'regenerating' ? 0.72 : 0.42);
        g.beginPath();
        g.arc(
          n.x,
          n.y,
          n.radius + 3,
          -Math.PI / 2,
          -Math.PI / 2 + Math.PI * 2 * n.regenProgress,
        );
        g.strokePath();
      }
      if (!n.selected) continue;
      const color = Phaser.Display.Color.HexStringToColor(RESOURCE_META[n.resourceType].lightColor).color;
      g.lineStyle(2.2, color, 0.9);
      g.strokeCircle(n.x, n.y, n.radius + 5);
    }

    for (const u of this.engine.units) {
      if (!inView(u.x, u.y, u.radius + 16)) continue;
      const isPlayer = u.factionId === this.engine.playerFactionId;
      if (!isPlayer && !fog.isVisible(u.x, u.y)) continue;

      if (u.biome.relation === 'home') {
        g.lineStyle(1.25, Phaser.Display.Color.HexStringToColor(FACTIONS[u.factionId].palette.accent).color, 0.36);
        g.strokeCircle(u.x, u.y, u.radius + 3);
      } else if (u.biome.relation === 'enemy') {
        g.lineStyle(1.4, 0xf87171, 0.52);
        g.strokeCircle(u.x, u.y, u.radius + 3);
      }

      if (u.webSlowTimer > 0) {
        g.lineStyle(1.6, 0xe9d5ff, 0.72);
        g.strokeCircle(u.x, u.y, u.radius + 6);
      }

      if (u.selected) {
        const col = Phaser.Display.Color.HexStringToColor(FACTIONS[u.factionId].palette.selection).color;
        const r = u.radius + 5.5;
        g.fillStyle(col, 0.14);
        g.fillCircle(u.x, u.y, r);
        g.lineStyle(1.3, col, 0.52);
        g.strokeCircle(u.x, u.y, r);
        // Rotating 4-arc tactical selection bracket reticle
        const spin = this.engine.settings.reducedMotion ? 0 : this.animClock * 1.35;
        g.lineStyle(2.4, col, 0.96);
        for (let k = 0; k < 4; k++) {
          const a0 = spin + (k * Math.PI) / 2 - 0.36;
          g.beginPath();
          g.arc(u.x, u.y, r + 2.5, a0, a0 + 0.72);
          g.strokePath();
        }
        if (u.patrolOrigin && u.patrolTarget) {
          g.lineStyle(1.4, 0x38bdf8, 0.55);
          g.lineBetween(u.patrolOrigin.x, u.patrolOrigin.y, u.patrolTarget.x, u.patrolTarget.y);
          g.fillStyle(0x38bdf8, 0.75);
          g.fillCircle(u.patrolTarget.x, u.patrolTarget.y, 3.5);
        }
        if (u.defendPos) {
          g.lineStyle(1.4, 0xa78bfa, 0.45);
          g.strokeCircle(u.defendPos.x, u.defendPos.y, 36);
        }
      }

      // Golden royal aura ring around the Commander Senapati & War Cry glow on buffed allies
      if (u.unitType === 'commander') {
        g.lineStyle(2.2, 0xfacc15, 0.72);
        g.strokeCircle(u.x, u.y, u.radius + 9);
      } else if (u.rallyTimer > 0) {
        g.lineStyle(1.6, 0xfde047, 0.58);
        g.strokeCircle(u.x, u.y, u.radius + 4);
      }
    }
  }

  private drawTopOverlays(dt: number): void {
    const g = this.overlayGraphics;
    g.clear();
    const fog = this.engine.fogSystem;
    const wv = this.cameras.main.worldView;
    const cullPad = 120;
    const inView = (x: number, y: number, extra = 0) =>
      x >= wv.x - cullPad - extra &&
      x <= wv.x + wv.width + cullPad + extra &&
      y >= wv.y - cullPad - extra &&
      y <= wv.y + wv.height + cullPad + extra;

    // World Boss HP bars & telegraphed Stag Beetle horn-charge cone
    for (const boss of this.engine.ecosystemSystem.bosses) {
      if (!fog.isVisible(boss.x, boss.y)) continue;
      if (boss.chargeTelegraphTimer > 0) {
        g.lineStyle(3, 0xfacc15, 0.82);
        g.lineBetween(
          boss.x,
          boss.y,
          boss.x + Math.cos(boss.chargeTargetAngle) * 110,
          boss.y + Math.sin(boss.chargeTargetAngle) * 110,
        );
      }
      const bw = 64;
      const bx = boss.x - bw / 2;
      const by = boss.y - boss.radius - 16;
      const pct = clamp(boss.hp / boss.maxHp, 0, 1);
      g.fillStyle(0x11100d, 0.9);
      g.fillRect(bx - 1, by - 1, bw + 2, 7);
      g.fillStyle(boss.bossType === 'praying_mantis' ? 0x4ade80 : 0xf59e0b, 1);
      g.fillRect(bx, by, bw * pct, 5);
    }

    // Projectiles (acid orbs & crisp amber arrow bolts with motion trails!)
    for (const p of this.engine.projectiles) {
      if (p.factionId !== this.engine.playerFactionId && !fog.isVisible(p.x, p.y)) continue;
      if (!inView(p.x, p.y, 40)) continue;
      const col = Phaser.Display.Color.HexStringToColor(p.color).color;
      const ang = Math.atan2(p.lastTargetY - p.y, p.lastTargetX - p.x);
      const tx = Math.cos(ang);
      const ty = Math.sin(ang);
      if (p.kind === 'arrow') {
        const len = p.isTurretShot ? 16 : 12;
        g.lineStyle(p.isTurretShot ? 1.8 : 1.3, 0xfef08a, 0.35);
        g.lineBetween(p.x - tx * (len + 12), p.y - ty * (len + 12), p.x - tx * len, p.y - ty * len);
        g.lineStyle(p.isTurretShot ? 2.6 : 2.0, col, 0.98);
        g.lineBetween(p.x - tx * len, p.y - ty * len, p.x, p.y);
        g.fillStyle(0xffffff, 0.95);
        g.fillCircle(p.x, p.y, p.isTurretShot ? 2.4 : 1.8);
      } else {
        // Acid glow ribbon trail
        g.fillStyle(col, 0.16);
        g.fillCircle(p.x - tx * 14, p.y - ty * 14, p.isTurretShot ? 5.5 : 4.0);
        g.fillStyle(col, 0.24);
        g.fillCircle(p.x - tx * 7, p.y - ty * 7, p.isTurretShot ? 7.2 : 5.2);
        g.fillStyle(col, 0.28);
        g.fillCircle(p.x, p.y, p.isTurretShot ? 10 : 7.5);
        g.fillStyle(col, 0.98);
        g.fillCircle(p.x, p.y, p.isTurretShot ? 5.2 : 3.8);
        g.fillStyle(0xf7fee7, 0.9);
        g.fillCircle(p.x - 1, p.y - 1, 1.8);
      }
    }

    for (const u of this.engine.units) {
      if (!inView(u.x, u.y, u.radius + 16)) continue;
      const isPlayer = u.factionId === this.engine.playerFactionId;
      if (!isPlayer && !fog.isVisible(u.x, u.y)) continue;

      if (u.carryingAmount > 0 && u.carryingType) {
        const cx = u.x + Math.cos(u.angle) * (u.radius + 4);
        const cy = u.y + Math.sin(u.angle) * (u.radius + 4);
        const col = Phaser.Display.Color.HexStringToColor(RESOURCE_META[u.carryingType].lightColor).color;
        g.fillStyle(col, 1);
        g.fillCircle(cx, cy, 4.2);
        g.lineStyle(1, 0x1a1510, 0.85);
        g.strokeCircle(cx, cy, 4.2);
      }

      if (u.burnTimer > 0) {
        g.fillStyle(0xf97316, 0.9);
        g.fillCircle(u.x - u.radius * 0.6, u.y - u.radius * 0.8, 2.8);
      }

      if (u.selected || u.hp < u.maxHp) {
        const bw =
          u.unitType === 'commander' || u.unitType === 'royal_guard'
            ? 30
            : u.unitType === 'soldier'
              ? 24
              : 20;
        const bh = 3.5;
        const bx = u.x - bw / 2;
        const by = u.y - u.radius - 10;
        const pct = clamp(u.hp / u.maxHp, 0, 1);
        g.fillStyle(0x11100d, 0.85);
        g.fillRect(bx - 1, by - 1, bw + 2, bh + 2);
        const barCol = !isPlayer
          ? Phaser.Display.Color.HexStringToColor(FACTIONS[u.factionId].palette.accent).color
          : pct > 0.55
            ? 0x4ade80
            : pct > 0.25
              ? 0xfacc15
              : 0xf87171;
        g.fillStyle(barCol, 1);
        g.fillRect(bx, by, bw * pct, bh);
      }
    }

    // Periodic building damage smoke/fire + construction dust + harvest sparkles
    this.smokeEmitAccum += dt;
    const emitNow = this.smokeEmitAccum >= 0.24 && !this.engine.settings.reducedMotion;
    if (emitNow) this.smokeEmitAccum = 0;

    if (emitNow) {
      for (const u of this.engine.units) {
        if (u.state === 'gathering' && Math.random() < 0.14 && inView(u.x, u.y)) {
          const rCol = u.carryingType ? Phaser.Display.Color.HexStringToColor(RESOURCE_META[u.carryingType].lightColor).color : 0xfde047;
          this.vfxPool.spawnParticle('loot', u.x, u.y - 6, (Math.random() - 0.5) * 16, -24 - Math.random() * 16, rCol, 0.45, 2.2, 0.94, -12);
        }
      }
    }

    for (const b of this.engine.buildings) {
      if (!inView(b.x, b.y, b.radius + 32)) continue;
      const isPlayer = b.factionId === this.engine.playerFactionId;
      if (!isPlayer && !fog.isVisible(b.x, b.y)) continue;

      const hpPct = clamp(b.hp / Math.max(1, b.maxHp), 0, 1);

      // Animated construction scaffolding braces + rising dust
      if (!b.isConstructed) {
        const s = b.radius * 0.85;
        g.lineStyle(2.4, 0x92400e, 0.85);
        g.strokeRect(b.x - s, b.y - s, s * 2, s * 2);
        g.lineBetween(b.x - s, b.y - s, b.x + s, b.y + s);
        g.lineBetween(b.x + s, b.y - s, b.x - s, b.y + s);
        if (emitNow && Math.random() < 0.65) {
          this.vfxPool.spawnParticle('dust', b.x + (Math.random() - 0.5) * s * 1.4, b.y + (Math.random() - 0.5) * s, (Math.random() - 0.5) * 12, -16 - Math.random() * 14, 0xd6c3a5, 0.55, 3.8, 0.95, -8);
        }
      } else {
        // Live idle visual animations driven by decoupled BUILDING_VISUAL_MAP
        const vSpec = BUILDING_VISUAL_MAP[b.buildingType];
        if (vSpec && !this.engine.settings.reducedMotion) {
          if (vSpec.idleEffect === 'processor_machinery') {
            // Rotating brass gear on deck
            const gx = b.x + 16;
            const gy = b.y + 8;
            const spin = this.animClock * 1.9 + b.id;
            g.lineStyle(2.8, 0xfbbf24, 0.92);
            for (let t = 0; t < 6; t++) {
              const a = spin + (t * Math.PI) / 3;
              g.lineBetween(gx + Math.cos(a) * 5, gy + Math.sin(a) * 5, gx + Math.cos(a) * 11, gy + Math.sin(a) * 11);
            }
            g.fillStyle(0xd97706, 0.95);
            g.fillCircle(gx, gy, 5.5);
            // Warm flickering furnace glow
            const fPulse = 0.35 + 0.25 * Math.sin(this.animClock * 11 + b.id);
            g.fillStyle(0xf97316, fPulse);
            g.fillCircle(b.x - 10, b.y + 13, 8);
            // Steady chimney smoke puffs
            if (emitNow && Math.random() < 0.72) {
              this.vfxPool.spawnParticle('smoke', b.x + 22, b.y - 42, 4 + Math.random() * 6, -22 - Math.random() * 14, 0x57534e, 1.05 + Math.random() * 0.4, 4.5 + Math.random() * 3.5, 0.97, -10);
            }
          } else if (vSpec.idleEffect === 'dew_ripples') {
            // Concentric cyan water ripples inside elevated tank top + falling drop
            const rt = (this.animClock * 0.85 + b.id * 0.3) % 1;
            g.lineStyle(1.4, 0xe0f2fe, (1 - rt) * 0.75);
            g.strokeEllipse(b.x, b.y - 30, 8 + rt * 22, 4 + rt * 10);
            const dropY = b.y - 8 + ((this.animClock * 28 + b.id * 9) % 24);
            g.fillStyle(0x7dd3fc, 0.88);
            g.fillCircle(b.x, dropY, 2.2);
          } else if (vSpec.idleEffect === 'worker_lantern') {
            const lp = 0.2 + 0.14 * Math.sin(this.animClock * 7 + b.id);
            g.fillStyle(0xfbbf24, lp);
            g.fillCircle(b.x, b.y + 11, 11);
            if (emitNow && Math.random() < 0.32) {
              this.vfxPool.spawnParticle('dust', b.x - 32, b.y + 12, (Math.random() - 0.5) * 14, -10 - Math.random() * 10, 0xd4a373, 0.45, 2.0, 0.94, 15);
            }
          } else if (vSpec.idleEffect === 'granary_glint') {
            const gp = 0.5 + 0.5 * Math.sin(this.animClock * 2.6 + b.id);
            g.fillStyle(0xfef9c3, gp * 0.55);
            g.fillCircle(b.x - (b.level >= 2 ? 10 : 3), b.y - 20, 3 + gp * 1.5);
          } else if (vSpec.idleEffect === 'warehouse_crane' && b.level >= 2) {
            const swing = Math.sin(this.animClock * 0.9 + b.id) * 0.35 - 0.5;
            const px = b.x + 32;
            const py = b.y - 22;
            const ex = px - Math.cos(swing) * 26;
            const ey = py + Math.sin(swing) * 18;
            g.lineStyle(3.2, 0xb45309, 0.95);
            g.lineBetween(px, py, ex, ey);
            g.fillStyle(0xfde047, 0.95);
            g.fillCircle(ex, ey, 3);
          } else if (vSpec.idleEffect === 'pit_torch') {
            const tp = 0.24 + 0.16 * Math.sin(this.animClock * 10 + b.id);
            g.fillStyle(0xf97316, tp);
            g.fillCircle(b.x - 10, b.y + 2, 12);
          }
        }

        // Upgraded Building Level Tier Visual Variations (Lv.2 / Lv.3 golden chevrons & aura)
        if (b.level >= 2) {
          g.lineStyle(b.level >= 3 ? 2.4 : 1.6, b.level >= 3 ? 0xfacc15 : 0xfbbf24, 0.45);
          g.strokeCircle(b.x, b.y, b.radius + 3);
          for (let lv = 0; lv < b.level - 1; lv++) {
            const dx = b.x - (b.level - 2) * 5 + lv * 10;
            const dy = b.y - b.radius - 20;
            g.fillStyle(b.level >= 3 ? 0xfacc15 : 0xfde68a, 0.95);
            g.fillTriangle(dx, dy - 4, dx + 3.5, dy + 2, dx - 3.5, dy + 2);
          }
        }

        // Progressive damage cracks (<65% HP) + broken rubble notch (<40% HP on walls) + smoke & fire
        if (hpPct < 0.65) {
          g.lineStyle(isWallBuildingType(b.buildingType) ? 2.2 : 1.6, 0x1c1410, 0.8);
          g.lineBetween(b.x - b.radius * 0.45, b.y - 4, b.x + 2, b.y + 4);
          g.lineBetween(b.x + 2, b.y + 4, b.x + b.radius * 0.35, b.y - 6);
          if (emitNow && Math.random() < (hpPct < 0.38 ? 0.85 : 0.45)) {
            this.vfxPool.spawnParticle('smoke', b.x + (Math.random() - 0.5) * b.radius * 0.8, b.y - 6, (Math.random() - 0.5) * 8, -22 - Math.random() * 18, 0x3b3530, 0.85 + Math.random() * 0.4, 4.5 + Math.random() * 4, 0.96, -10);
          }
        }
        if (isWallBuildingType(b.buildingType) && hpPct < 0.45) {
          g.fillStyle(0x16110d, 0.86);
          g.fillTriangle(b.x - 5, b.y - 12, b.x + 6, b.y - 12, b.x + 1, b.y - 1);
          g.fillStyle(0x786552, 0.9);
          g.fillRect(b.x - 12, b.y + 9, 4, 3);
          g.fillRect(b.x + 8, b.y + 10, 3.5, 3);
        }
        // Live Gate Opening/Closing Animations (Wood double doors / Iron portcullis)
        if (isGateBuildingType(b.buildingType)) {
          const nearUnits = this.engine.spatialHash.queryRadius(b.x, b.y, 58, this.gateQueryBuf);
          let friendlyNear = false;
          for (let ni = 0; ni < nearUnits.length; ni++) {
            const nu = nearUnits[ni];
            if (nu.alive && nu.factionId === b.factionId) {
              friendlyNear = true;
              break;
            }
          }
          const prevOpen = this.gateOpenAmounts.get(b.id) ?? 0;
          const targetOpen = friendlyNear ? 1 : 0;
          const curOpen = prevOpen + (targetOpen - prevOpen) * Math.min(1, dt * 6.5);
          this.gateOpenAmounts.set(b.id, curOpen);
          const isReinforced = b.buildingType === 'reinforced_gate';
          const verticalSpan = (b.wallMask & 5) !== 0 && (b.wallMask & 10) === 0;

          if (!isReinforced) {
            // Wood Gate: Swinging wooden double doors with iron hinges
            const swing = curOpen * 10;
            g.fillStyle(0x6b3e1b, 0.96);
            if (verticalSpan) {
              g.fillRect(b.x - 10, b.y - 10 - swing * 0.4, 20, Math.max(2, 9 - swing * 0.6));
              g.fillRect(b.x - 10, b.y + 1 + swing * 0.9, 20, Math.max(2, 9 - swing * 0.6));
            } else {
              const dw = Math.max(2, 10 - swing * 0.72);
              g.fillRect(b.x - 11, b.y - 9, dw, 18);
              g.fillRect(b.x + 11 - dw, b.y - 9, dw, 18);
              // Iron strap hinges
              g.lineStyle(1.6, 0x94a3b8, 0.92);
              g.lineBetween(b.x - 11, b.y - 4, b.x - 11 + dw, b.y - 4);
              g.lineBetween(b.x + 11 - dw, b.y + 4, b.x + 11, b.y + 4);
            }
          } else {
            // Reinforced Gate: Lifting iron-grid portcullis with metal plates
            const lift = curOpen * 14;
            const plateH = Math.max(2, 18 - lift);
            g.fillStyle(0x334155, 0.92);
            g.fillRect(b.x - 11, b.y - 11, 22, plateH);
            g.lineStyle(1.8, 0xfbbf24, 0.95);
            for (let gx = -7; gx <= 7; gx += 7) {
              g.lineBetween(b.x + gx, b.y - 11, b.x + gx, b.y - 11 + plateH);
            }
            if (plateH > 5) {
              g.lineBetween(b.x - 11, b.y - 11 + plateH * 0.55, b.x + 11, b.y - 11 + plateH * 0.55);
            }
          }

          // Defensive Atmosphere: Warm flickering gatehouse torches on flanking towers
          if (!this.engine.settings.reducedMotion) {
            const tp = 0.24 + 0.16 * Math.sin(this.animClock * 11 + b.id);
            const tOff = verticalSpan ? [[0, -16], [0, 16]] : [[-16, 0], [16, 0]];
            for (const [tx, ty] of tOff) {
              g.fillStyle(0xf97316, tp);
              g.fillCircle(b.x + tx, b.y + ty - 6, 8);
              g.fillStyle(0xfde047, 0.88);
              g.fillCircle(b.x + tx, b.y + ty - 6, 2.2);
            }
          }
        }

        // Defensive Atmosphere: fluttering mini banner on Stone/Heavy wall hubs & subtle Thorn sway
        if (b.isConstructed && !this.engine.settings.reducedMotion) {
          const deg = ((b.wallMask & 1) ? 1 : 0) + ((b.wallMask & 2) ? 1 : 0) + ((b.wallMask & 4) ? 1 : 0) + ((b.wallMask & 8) ? 1 : 0);
          if ((b.buildingType === 'heavy_wall' || b.buildingType === 'reinforced_stone_wall') && (deg === 0 || deg >= 3)) {
            const wvAmt = Math.sin(this.animClock * 5 + b.id) * 2.4;
            const bCol = Phaser.Display.Color.HexStringToColor(FACTIONS[b.factionId].palette.accent).color;
            g.lineStyle(1.4, 0xe2e8f0, 0.85);
            g.lineBetween(b.x + 6, b.y - 6, b.x + 6, b.y - 20);
            g.fillStyle(bCol, 0.92);
            g.fillTriangle(b.x + 6, b.y - 20, b.x + 15, b.y - 17 + wvAmt, b.x + 6, b.y - 14);
          } else if (b.buildingType === 'thorn_wall') {
            const sw = Math.sin(this.animClock * 2.6 + b.id) * 1.4;
            g.fillStyle(0xbef264, 0.55);
            g.fillCircle(b.x + sw, b.y - 9, 2.0);
          }
        }
        if (hpPct < 0.38) {
          const flick = Math.sin(this.animClock * 16 + b.id) * 2.5;
          g.fillStyle(0xf97316, 0.78);
          g.fillCircle(b.x - 4 + flick * 0.3, b.y - 4, 5 + flick * 0.4);
          g.fillStyle(0xfef08a, 0.9);
          g.fillCircle(b.x - 4 + flick * 0.3, b.y - 5, 2.5);
          if (emitNow && Math.random() < 0.75) {
            this.vfxPool.spawnParticle('fire', b.x + (Math.random() - 0.5) * b.radius * 0.7, b.y - 4, (Math.random() - 0.5) * 14, -26 - Math.random() * 20, Math.random() < 0.5 ? 0xf97316 : 0xfde047, 0.38 + Math.random() * 0.2, 3.2 + Math.random() * 2, 0.93, -24);
          }
        }
      }

      if (b.selected || b.hp < b.maxHp || !b.isConstructed || b.def.isHQ) {
        const isWall = isWallBuildingType(b.buildingType);
        const bw = b.def.isHQ ? 74 : isWall ? 36 : 54;
        const bh = b.def.isHQ ? 6 : 4.5;
        const bx = b.x - bw / 2;
        const by = b.y - b.radius - 14;
        const pct = clamp(b.hp / b.maxHp, 0, 1);
        const col = Phaser.Display.Color.HexStringToColor(FACTIONS[b.factionId].palette.accent).color;
        g.fillStyle(0x11100d, 0.88);
        g.fillRect(bx - 1, by - 1, bw + 2, bh + 2);
        g.fillStyle(col, 1);
        g.fillRect(bx, by, bw * pct, bh);

        if (!b.isConstructed) {
          g.fillStyle(0x11100d, 0.85);
          g.fillRect(bx - 1, by + bh + 2, bw + 2, 4);
          g.fillStyle(0xfbbf24, 1);
          g.fillRect(bx, by + bh + 3, bw * b.buildProgress, 2.5);
        }
      }

      if (b.isConstructed && b.queue.length > 0 && isPlayer) {
        const bw = 48;
        const bx = b.x - bw / 2;
        const by = b.y + b.radius + 7;
        const prog = clamp(b.queue[0].elapsed / b.queue[0].duration, 0, 1);
        g.fillStyle(0x11100d, 0.85);
        g.fillRect(bx - 1, by - 1, bw + 2, 5);
        g.fillStyle(0x38bdf8, 1);
        g.fillRect(bx, by, bw * prog, 3);
      }

      // Live pearlescent Egg cluster inside Player Queen's Chamber
      if (b.def.isHQ && isPlayer) {
        const qEggs = this.engine.queenSystem.getState(this.engine.playerFactionId).eggs;
        const drawCount = Math.min(12, qEggs);
        for (let i = 0; i < drawCount; i++) {
          const ang = (i / Math.max(1, drawCount)) * Math.PI * 2 - Math.PI * 0.5;
          const ex = b.x + Math.cos(ang) * 20;
          const ey = b.y + Math.sin(ang) * 20;
          g.fillStyle(0xfef9c3, 0.95);
          g.fillCircle(ex, ey, 3.0);
          g.lineStyle(0.8, 0x92400e, 0.65);
          g.strokeCircle(ex, ey, 3.0);
        }
      }
    }

    // Commander Heavy Mandible Strike cone & War Cry expanding golden pulse
    this.abilityEffects = this.abilityEffects.filter((ef) => {
      ef.age += dt;
      if (ef.age >= ef.duration) return false;
      const t = ef.age / ef.duration;
      if (ef.kind === 'warcry') {
        const r = 24 + t * 240;
        g.lineStyle(3.2 * (1 - t), 0xfde047, 1 - t);
        g.strokeCircle(ef.x, ef.y, r);
        g.fillStyle(0xfacc15, 0.14 * (1 - t));
        g.fillCircle(ef.x, ef.y, r);
      } else if (ef.kind === 'heal') {
        const r = 10 + t * 26;
        g.lineStyle(2.4 * (1 - t), 0x4ade80, 1 - t);
        g.strokeCircle(ef.x, ef.y, r);
        g.fillStyle(0x86efac, 0.18 * (1 - t));
        g.fillCircle(ef.x, ef.y, r * 0.7);
      } else if (ef.kind === 'blast') {
        const r = 18 + t * 88;
        g.fillStyle(0xf97316, 0.36 * (1 - t));
        g.fillCircle(ef.x, ef.y, r * 0.78);
        g.lineStyle(5 * (1 - t), 0xa3e635, 1 - t);
        g.strokeCircle(ef.x, ef.y, r);
      } else {
        const r = 26 + t * 68;
        g.lineStyle(6 * (1 - t), 0xfacc15, 1 - t);
        g.beginPath();
        g.arc(ef.x, ef.y, r, ef.angle - 1.05, ef.angle + 1.05);
        g.strokePath();
      }
      return true;
    });

    // Build placement ghost preview (single non-bulk + batched Smart Bulk Wall Ghost Preview!)
    if (this.engine.buildMode && this.engine.matchStatus === 'playing') {
      const def = FACTIONS[this.engine.playerFactionId].buildings[this.engine.buildMode];
      const isBulkWall = isWallBuildingType(this.engine.buildMode) && this.engine.wallPlanCells.length > 0;
      if (isBulkWall) {
        // Yellow highlights on existing walls that will connect to the new perimeter/path
        if (this.engine.wallPlanConnectingIds.length > 0) {
          g.lineStyle(3, 0xfacc15, 0.85);
          for (const cid of this.engine.wallPlanConnectingIds) {
            const existing = this.engine.buildings.find((bb) => bb.alive && bb.id === cid);
            if (!existing) continue;
            g.strokeCircle(existing.x, existing.y, existing.radius + 5);
          }
        }

        // Batched lightweight geometry preview for all planned cells (Green = OK, Red = Short/Blocked)
        const half = Math.max(12, def.radius * 0.88);
        for (let i = 0; i < this.engine.wallPlanCells.length; i++) {
          const c = this.engine.wallPlanCells[i];
          const ok = c.status === 'affordable';
          const fillCol = ok ? 0x22c55e : 0xef4444;
          g.fillStyle(fillCol, ok ? 0.34 : 0.38);
          g.fillRect(c.x - half, c.y - half, half * 2, half * 2);
          g.lineStyle(2, ok ? 0x86efac : 0xfca5a5, 0.92);
          g.strokeRect(c.x - half, c.y - half, half * 2, half * 2);
          if (!ok) {
            g.lineStyle(1.6, 0xfee2e2, 0.8);
            g.lineBetween(c.x - half + 4, c.y - half + 4, c.x + half - 4, c.y + half - 4);
            g.lineBetween(c.x + half - 4, c.y - half + 4, c.x - half + 4, c.y + half - 4);
          } else {
            // Cardinal connection preview nubs matching auto-tile mask (N=1, E=2, S=4, W=8)
            g.fillStyle(0xbbf7d0, 0.9);
            if (c.mask & 1) g.fillRect(c.x - 4, c.y - half - 3, 8, 5);
            if (c.mask & 4) g.fillRect(c.x - 4, c.y + half - 2, 8, 5);
            if (c.mask & 8) g.fillRect(c.x - half - 3, c.y - 4, 5, 8);
            if (c.mask & 2) g.fillRect(c.x + half - 2, c.y - 4, 5, 8);
          }
        }
      } else {
        const check = this.engine.buildingSystem.canPlaceBuilding(
          this.engine.playerFactionId,
          this.engine.buildMode,
          this.pointerWorld.x,
          this.pointerWorld.y,
          this.engine.buildings,
          this.engine.resourceSystem.nodes,
        );
        const col = check.valid ? 0x4ade80 : 0xf87171;
        if (def.attackRange && check.valid) {
          g.lineStyle(1.4, 0x84cc16, 0.35);
          g.strokeCircle(this.pointerWorld.x, this.pointerWorld.y, def.attackRange);
        }
        g.fillStyle(col, 0.24);
        g.fillCircle(this.pointerWorld.x, this.pointerWorld.y, def.radius);
        g.lineStyle(2.5, col, 0.9);
        g.strokeCircle(this.pointerWorld.x, this.pointerWorld.y, def.radius);
        if (def.rotatable) {
          const rad = (this.engine.buildRotation * Math.PI) / 180;
          g.lineStyle(3, 0xfef08a, 0.95);
          g.lineBetween(
            this.pointerWorld.x - Math.cos(rad) * (def.radius - 2),
            this.pointerWorld.y - Math.sin(rad) * (def.radius - 2),
            this.pointerWorld.x + Math.cos(rad) * (def.radius + 2),
            this.pointerWorld.y + Math.sin(rad) * (def.radius + 2),
          );
        }
      }
    }

    // Dynamic Outpost placement ghost preview
    if (this.engine.outpostBuildMode && this.engine.matchStatus === 'playing') {
      const def = OUTPOST_CATALOG[this.engine.outpostBuildMode];
      const check = this.engine.territorySystem.canPlaceOutpost(
        this.engine.playerFactionId,
        this.engine.outpostBuildMode,
        this.pointerWorld.x,
        this.pointerWorld.y,
        this.engine.mapManager,
      );
      const col = check.valid ? 0x38bdf8 : 0xf87171;
      g.fillStyle(col, 0.14);
      g.fillCircle(this.pointerWorld.x, this.pointerWorld.y, def.influenceRadius);
      g.lineStyle(2.4, col, 0.72);
      g.strokeCircle(this.pointerWorld.x, this.pointerWorld.y, def.influenceRadius);
      g.fillStyle(col, 0.35);
      g.fillCircle(this.pointerWorld.x, this.pointerWorld.y, 24);
    }

    // Surface Trap ghost preview
    if (this.engine.buildTrapMode && this.engine.matchStatus === 'playing') {
      const def = TRAP_DEFINITIONS[this.engine.buildTrapMode];
      const afford = this.engine.resourceSystem.canAfford(this.engine.playerFactionId, def.cost);
      const col = afford ? 0xfacc15 : 0xf87171;
      g.fillStyle(col, 0.2);
      g.fillCircle(this.pointerWorld.x, this.pointerWorld.y, def.triggerRadius);
      g.lineStyle(2.2, col, 0.9);
      g.strokeCircle(this.pointerWorld.x, this.pointerWorld.y, def.triggerRadius);
    }

    // Patrol / Defend Area reticle
    if ((this.engine.patrolMode || this.engine.defendAreaMode) && this.engine.matchStatus === 'playing') {
      const rc = this.engine.patrolMode ? 0x38bdf8 : 0xa78bfa;
      g.lineStyle(2, rc, 0.92);
      g.strokeCircle(this.pointerWorld.x, this.pointerWorld.y, this.engine.defendAreaMode ? 28 : 16);
      g.fillStyle(rc, 0.16);
      g.fillCircle(this.pointerWorld.x, this.pointerWorld.y, this.engine.defendAreaMode ? 28 : 16);
    }

    // Attack-Move reticle
    if (this.engine.attackMoveMode && this.engine.matchStatus === 'playing') {
      g.lineStyle(2, 0xf97316, 0.92);
      g.strokeCircle(this.pointerWorld.x, this.pointerWorld.y, 18);
      g.lineBetween(this.pointerWorld.x - 24, this.pointerWorld.y, this.pointerWorld.x - 8, this.pointerWorld.y);
      g.lineBetween(this.pointerWorld.x + 8, this.pointerWorld.y, this.pointerWorld.x + 24, this.pointerWorld.y);
      g.lineBetween(this.pointerWorld.x, this.pointerWorld.y - 24, this.pointerWorld.x, this.pointerWorld.y - 8);
      g.lineBetween(this.pointerWorld.x, this.pointerWorld.y + 8, this.pointerWorld.x, this.pointerWorld.y + 24);
    }

    // Live ambient sticky bubbles & hazard glow on armed Traps
    if (!this.engine.settings.reducedMotion) {
      for (const trap of this.engine.defenceSystem.traps) {
        if (!trap.alive || !inView(trap.x, trap.y, 40)) continue;
        if (trap.factionId !== this.engine.playerFactionId && !fog.isVisible(trap.x, trap.y)) continue;
        if (trap.trapType === 'slow_trap' && emitNow && Math.random() < 0.45) {
          this.vfxPool.spawnParticle('shimmer', trap.x + (Math.random() - 0.5) * 26, trap.y + (Math.random() - 0.5) * 18, 0, -10 - Math.random() * 8, 0xbae6fd, 0.55, 2.8, 0.96, -8);
        } else if (trap.trapType === 'damage_trap' && trap.isArmed) {
          const hp = 0.25 + 0.25 * Math.sin(this.animClock * 4.5 + trap.id);
          g.lineStyle(1.6, 0xa3e635, hp);
          g.strokeCircle(trap.x, trap.y, trap.radius * 0.85 + hp * 5);
        }
      }
    }

    this.vfxPool.updateAndDraw(g, dt, wv.x, wv.y, wv.width, wv.height);

    this.ripples = this.ripples.filter((r) => {
      r.age += dt;
      if (r.age >= r.duration) return false;
      const t = r.age / r.duration;
      g.lineStyle(2.2 * (1 - t), r.color, 1 - t);
      g.strokeCircle(r.x, r.y, 6 + t * r.maxRadius);
      return true;
    });

    this.sparks = this.sparks.filter((s) => {
      s.age += dt;
      if (s.age >= s.duration) return false;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      const alpha = 1 - s.age / s.duration;
      g.fillStyle(s.color, alpha);
      g.fillCircle(s.x, s.y, s.size * alpha);
      return true;
    });
  }

  private triggerCamShake(intensity: number, durationMs: number): void {
    if (this.engine.settings.reducedMotion || this.camShakeCooldown > 0) return;
    this.camShakeCooldown = 0.25;
    this.cameras.main.shake(durationMs, intensity, false);
  }

  private drawDragBox(): void {
    if (!this.isDraggingBox) return;
    const cam = this.cameras.main;
    const rx = Math.min(this.dragStartWorld.x, this.dragCurrentWorld.x);
    const ry = Math.min(this.dragStartWorld.y, this.dragCurrentWorld.y);
    const rw = Math.abs(this.dragCurrentWorld.x - this.dragStartWorld.x);
    const rh = Math.abs(this.dragCurrentWorld.y - this.dragStartWorld.y);
    if (rw < 4 && rh < 4) return;
    this.overlayGraphics.fillStyle(0x60a5fa, 0.14);
    this.overlayGraphics.fillRect(rx, ry, rw, rh);
    this.overlayGraphics.lineStyle(1.8 / cam.zoom, 0x93c5fd, 0.92);
    this.overlayGraphics.strokeRect(rx, ry, rw, rh);
  }

  private spawnFloatingText(evt: Omit<FloatingTextEvent, 'id'>): void {
    const txt = this.add
      .text(evt.x, evt.y, evt.text, {
        fontFamily: 'Inter, Segoe UI, system-ui, sans-serif',
        fontSize: `${evt.size ?? 13}px`,
        fontStyle: 'bold',
        color: evt.color,
        stroke: '#120e0a',
        strokeThickness: 3,
      })
      .setOrigin(0.5)
      .setDepth(65);
    this.floatingTexts.push({ text: txt, vy: evt.vy ?? -30, age: 0, duration: evt.duration ?? 0.85 });
  }

  private spawnHitSparks(evt: HitEffectEvent): void {
    const color = Phaser.Display.Color.HexStringToColor(evt.color).color;
    const intensity = Math.max(0.8, Math.min(1.8, (evt.radius || 10) / 10));
    this.vfxPool.emitHitBurst(evt.x, evt.y, color, intensity);
  }

  private updateFloatingTexts(dt: number): void {
    this.floatingTexts = this.floatingTexts.filter((ft) => {
      ft.age += dt;
      if (ft.age >= ft.duration) {
        ft.text.destroy();
        return false;
      }
      ft.text.y += ft.vy * dt;
      ft.text.setAlpha(1 - (ft.age / ft.duration) ** 2);
      return true;
    });
  }

  private clearAllSprites(): void {
    for (const s of this.unitSprites.values()) s.destroy();
    this.unitSprites.clear();
    for (const s of this.buildingSprites.values()) s.destroy();
    this.buildingSprites.clear();
    for (const s of this.wallEquipSprites.values()) s.destroy();
    this.wallEquipSprites.clear();
    for (const img of this.terrainChunkImages.values()) img.destroy();
    this.terrainChunkImages.clear();
    for (const s of this.resourceSprites.values()) s.destroy();
    this.resourceSprites.clear();
    for (const s of this.webTrapSprites.values()) s.destroy();
    this.webTrapSprites.clear();
    for (const s of this.trapSprites.values()) s.destroy();
    this.trapSprites.clear();
    for (const lbl of this.territoryLabels.values()) lbl.destroy();
    this.territoryLabels.clear();
    for (const s of this.bossSprites.values()) s.destroy();
    this.bossSprites.clear();
    for (const s of this.propSprites) s.destroy();
    this.propSprites = [];
    if (this.feastSprite) {
      this.feastSprite.destroy();
      this.feastSprite = null;
      this.feastSpriteKind = null;
    }
    for (const ft of this.floatingTexts) ft.text.destroy();
    this.floatingTexts = [];
    this.ripples = [];
    this.sparks = [];
    this.vfxPool.clear();
    this.lastKnownBuildings.clear();
    this.lastKnownUnits.clear();
    this.gateOpenAmounts.clear();
    this.trapWasTriggered.clear();
    this.wallBuildPops = [];
    this.wallRubbleDecals = [];
    this.isDraggingWallRect = false;
  }

  private pushHUDState(force: boolean): void {
    if (!force && !this.engine) return;
    const cam = this.cameras.main;
    const wv = cam.worldView;
    const snapshot = this.engine.buildHUDSnapshot(
      { x: wv.x, y: wv.y, width: wv.width, height: wv.height, zoom: cam.zoom },
      this.showHelp,
      this.showTechPanel,
      this.showTacticalMap,
      soundManager.isMuted(),
      this.game.loop.actualFps || 60,
    );
    snapshot.showEvolutionModal = this.showEvolutionModal;
    snapshot.showUnderground = this.showUnderground;
    snapshot.showSettingsModal = this.showSettingsModal;
    snapshot.showSaveLoadModal = this.showSaveLoadModal;
    snapshot.showLoreModal = this.showLoreModal;
    snapshot.showNotifications = this.showNotifications;
    useGameStore.getState().syncHUDState(snapshot);
  }
}
