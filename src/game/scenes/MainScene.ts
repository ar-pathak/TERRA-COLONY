import Phaser from 'phaser';
import {
  CAMERA_DEFAULT_ZOOM,
  CAMERA_MAX_ZOOM,
  CAMERA_MIN_ZOOM,
  CAMERA_PAN_SPEED,
  HUD_SYNC_INTERVAL_MS,
  MAP_HEIGHT,
  MAP_WIDTH,
  PLAYER_HQ_POS,
  RESOURCE_META,
  SIMULATION_FIXED_MAX_DT,
} from '../../config/constants';
import { FACTIONS } from '../../config/factions';
import { useGameStore } from '../../store/gameStore';
import type {
  BuildingType,
  FloatingTextEvent,
  GameCommandAPI,
  GameEventBus,
  HitEffectEvent,
  UnitType,
} from '../../types/game';
import { GameEngine } from '../GameEngine';
import { soundManager } from '../utils/audio';
import { clamp } from '../utils/noise';
import {
  buildingTextureKey,
  generateAllGameTextures,
  resourceTextureKey,
  unitTextureKey,
} from '../utils/textures';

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

/**
 * Phaser 3 Scene acting purely as the rendering, camera, and input shell
 * around the decoupled GameEngine simulation.
 */
export class MainScene extends Phaser.Scene {
  private engine!: GameEngine;

  // Rendering layers
  private terrainImage!: Phaser.GameObjects.Image;
  private underGraphics!: Phaser.GameObjects.Graphics;
  private overlayGraphics!: Phaser.GameObjects.Graphics;

  private unitSprites = new Map<number, Phaser.GameObjects.Image>();
  private buildingSprites = new Map<number, Phaser.GameObjects.Image>();
  private resourceSprites = new Map<number, Phaser.GameObjects.Image>();

  private floatingTexts: FloatingTextView[] = [];
  private ripples: RippleView[] = [];
  private sparks: SparkView[] = [];

  // Input state
  private cursors!: Phaser.Types.Input.Keyboard.CursorKeys;
  private wasd!: {
    W: Phaser.Input.Keyboard.Key;
    A: Phaser.Input.Keyboard.Key;
    S: Phaser.Input.Keyboard.Key;
    D: Phaser.Input.Keyboard.Key;
  };
  private isDraggingBox = false;
  private dragStartWorld = { x: 0, y: 0 };
  private dragCurrentWorld = { x: 0, y: 0 };
  private isMiddlePanning = false;
  private panLastScreen = { x: 0, y: 0 };
  private pointerWorld = { x: PLAYER_HQ_POS.x, y: PLAYER_HQ_POS.y };
  private showHelp = false;

  private lastHudPush = 0;
  private commands!: GameCommandAPI;

  constructor() {
    super({ key: 'MainScene' });
  }

  create(): void {
    generateAllGameTextures(this);

    const events: GameEventBus = {
      onFloatingText: (evt) => this.spawnFloatingText(evt),
      onHitEffect: (evt) => this.spawnHitSparks(evt),
      onSound: (sound) => soundManager.play(sound),
      onRaidAlert: () => this.pushHUDState(true),
      onMinimapPing: () => this.pushHUDState(true),
    };

    this.engine = new GameEngine(events);

    // Terrain sprite
    this.buildTerrainTexture();

    // Graphics layers (proper depth sorting)
    this.underGraphics = this.add.graphics().setDepth(2);
    this.overlayGraphics = this.add.graphics().setDepth(25);

    // Camera setup clamped cleanly to 3200x3200 world
    const cam = this.cameras.main;
    cam.setBounds(0, 0, MAP_WIDTH, MAP_HEIGHT);
    cam.setZoom(CAMERA_DEFAULT_ZOOM);
    cam.centerOn(PLAYER_HQ_POS.x + 80, PLAYER_HQ_POS.y - 60);

    // Input setup
    this.input.mouse?.disableContextMenu();
    this.setupKeyboard();
    this.setupPointerInput();

    // Register Command API with Zustand store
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
        this.engine.buildMode = buildingType;
        soundManager.play('select');
        this.pushHUDState(true);
      },
      cancelBuildMode: () => {
        this.engine.buildMode = null;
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
      focusCameraOn: (worldX: number, worldY: number) => {
        const clampedX = clamp(worldX, 0, MAP_WIDTH);
        const clampedY = clamp(worldY, 0, MAP_HEIGHT);
        this.cameras.main.centerOn(clampedX, clampedY);
        this.pushHUDState(true);
      },
      focusHomeHQ: () => {
        const hq = this.engine.buildingSystem.findHQ(this.engine.playerFactionId, this.engine.buildings);
        if (hq) {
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
        const order = this.engine.selectionSystem.issueRightClickOrder(
          worldX,
          worldY,
          this.engine.units,
          this.engine.buildings,
          this.engine.resourceSystem.nodes,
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
        this.pushHUDState(true);
      },
      restartGame: () => {
        this.clearAllSprites();
        this.engine.restart();
        this.buildTerrainTexture();
        this.cameras.main.setZoom(CAMERA_DEFAULT_ZOOM);
        this.cameras.main.centerOn(PLAYER_HQ_POS.x + 80, PLAYER_HQ_POS.y - 60);
        soundManager.play('select');
        this.pushHUDState(true);
      },
    };

    useGameStore.getState().setCommands(this.commands);
    this.pushHUDState(true);

    this.events.once('shutdown', () => {
      this.clearAllSprites();
    });
  }

  private buildTerrainTexture(): void {
    const key = 'terra_map_terrain';
    if (this.terrainImage) {
      this.terrainImage.destroy();
    }
    if (this.textures.exists(key)) {
      this.textures.remove(key);
    }
    const canvas = this.engine.mapManager.getTerrainCanvas();
    this.textures.addCanvas(key, canvas);
    this.terrainImage = this.add.image(MAP_WIDTH / 2, MAP_HEIGHT / 2, key);
    this.terrainImage.setDisplaySize(MAP_WIDTH, MAP_HEIGHT);
    this.terrainImage.setDepth(0);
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

    kb.on('keydown-ESC', () => {
      if (this.engine.buildMode) {
        this.engine.buildMode = null;
        this.pushHUDState(true);
      } else if (this.showHelp) {
        this.showHelp = false;
        this.pushHUDState(true);
      }
    });

    kb.on('keydown-SPACE', () => {
      if (this.engine.matchStatus === 'playing') {
        this.commands.focusHomeHQ();
      }
    });

    kb.on('keydown-Q', () => {
      this.commands.startBuildMode('nursery');
    });

    kb.on('keydown-E', () => {
      this.commands.startBuildMode('wall');
    });

    kb.on('keydown-R', () => {
      this.commands.startBuildMode('storage');
    });

    kb.on('keydown-ONE', () => {
      this.commands.trainUnit('worker');
    });

    kb.on('keydown-TWO', () => {
      this.commands.trainUnit('soldier');
    });

    kb.on('keydown-THREE', () => {
      this.commands.trainUnit('scout');
    });

    kb.on('keydown-F', () => {
      this.commands.selectAllCombatUnits();
    });

    kb.on('keydown-P', () => {
      this.commands.togglePause();
    });
  }

  private setupPointerInput(): void {
    this.input.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      const worldPoint = this.cameras.main.getWorldPoint(pointer.x, pointer.y);
      this.pointerWorld.x = worldPoint.x;
      this.pointerWorld.y = worldPoint.y;

      // Middle-mouse button panning
      if (pointer.middleButtonDown()) {
        this.isMiddlePanning = true;
        this.panLastScreen.x = pointer.x;
        this.panLastScreen.y = pointer.y;
        return;
      }

      if (this.engine.matchStatus !== 'playing') return;

      // Right-click: cancel build mode or issue contextual RTS command
      if (pointer.rightButtonDown()) {
        if (this.engine.buildMode) {
          this.engine.buildMode = null;
          this.pushHUDState(true);
          return;
        }
        const order = this.engine.selectionSystem.issueRightClickOrder(
          worldPoint.x,
          worldPoint.y,
          this.engine.units,
          this.engine.buildings,
          this.engine.resourceSystem.nodes,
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
          this.ripples.push({
            x: order.x,
            y: order.y,
            color,
            age: 0,
            duration: 0.42,
            maxRadius: 28,
          });
        }
        this.pushHUDState(true);
        return;
      }

      // Left-click: place building or begin box-select
      if (pointer.leftButtonDown()) {
        if (this.engine.buildMode) {
          const placed = this.engine.placePlayerBuilding(this.engine.buildMode, worldPoint.x, worldPoint.y);
          if (placed) {
            this.ripples.push({
              x: placed.x,
              y: placed.y,
              color: 0x4ade80,
              age: 0,
              duration: 0.5,
              maxRadius: placed.radius + 20,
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
        const cam = this.cameras.main;
        const dx = (pointer.x - this.panLastScreen.x) / cam.zoom;
        const dy = (pointer.y - this.panLastScreen.y) / cam.zoom;
        cam.scrollX -= dx;
        cam.scrollY -= dy;
        this.panLastScreen.x = pointer.x;
        this.panLastScreen.y = pointer.y;
        return;
      }

      if (this.isDraggingBox) {
        this.dragCurrentWorld.x = worldPoint.x;
        this.dragCurrentWorld.y = worldPoint.y;
      }
    });

    this.input.on('pointerup', (pointer: Phaser.Input.Pointer) => {
      if (!pointer.middleButtonDown()) {
        this.isMiddlePanning = false;
      }

      if (this.isDraggingBox && pointer.button === 0) {
        this.isDraggingBox = false;
        const additive = Boolean(pointer.event.shiftKey);
        const dragDist = Math.hypot(
          this.dragCurrentWorld.x - this.dragStartWorld.x,
          this.dragCurrentWorld.y - this.dragStartWorld.y,
        );
        if (dragDist < 10) {
          this.engine.selectionSystem.selectAtPoint(
            this.dragCurrentWorld.x,
            this.dragCurrentWorld.y,
            additive,
            this.engine.units,
            this.engine.buildings,
            this.engine.resourceSystem.nodes,
          );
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
        }
        this.pushHUDState(true);
      }
    });

    // Smooth mouse-wheel zoom clamped to [0.5, 1.8]
    this.input.on(
      'wheel',
      (_pointer: Phaser.Input.Pointer, _objs: unknown, _dx: number, dy: number) => {
        const cam = this.cameras.main;
        const factor = dy > 0 ? 0.9 : 1.1;
        const nextZoom = clamp(cam.zoom * factor, CAMERA_MIN_ZOOM, CAMERA_MAX_ZOOM);
        cam.setZoom(nextZoom);
      },
    );
  }

  update(time: number, deltaMs: number): void {
    const dt = Math.min(SIMULATION_FIXED_MAX_DT, deltaMs / 1000);

    // 1. Camera panning (WASD / Arrow keys)
    this.updateCameraPan(dt);

    // 2. Step decoupled game simulation
    this.engine.step(dt);

    // 3. Sync visual sprites & draw crisp tactical overlays
    this.syncSprites();
    this.drawUnderOverlays();
    this.drawTopOverlays(dt);
    this.drawDragBoxScreen();
    this.updateFloatingTexts(dt);

    // 4. Throttled state push to Zustand / React HUD
    if (time - this.lastHudPush >= HUD_SYNC_INTERVAL_MS) {
      this.lastHudPush = time;
      this.pushHUDState(false);
    }
  }

  private updateCameraPan(dt: number): void {
    const cam = this.cameras.main;
    let vx = 0;
    let vy = 0;

    if (this.cursors.left.isDown || this.wasd.A.isDown) vx -= 1;
    if (this.cursors.right.isDown || this.wasd.D.isDown) vx += 1;
    if (this.cursors.up.isDown || this.wasd.W.isDown) vy -= 1;
    if (this.cursors.down.isDown || this.wasd.S.isDown) vy += 1;

    if (vx !== 0 || vy !== 0) {
      const len = Math.hypot(vx, vy);
      const speed = CAMERA_PAN_SPEED / cam.zoom;
      cam.scrollX += (vx / len) * speed * dt;
      cam.scrollY += (vy / len) * speed * dt;
    }
  }

  private syncSprites(): void {
    // Sync Resource Nodes
    const activeNodeIds = new Set<number>();
    for (const node of this.engine.resourceSystem.nodes) {
      activeNodeIds.add(node.id);
      let sprite = this.resourceSprites.get(node.id);
      if (!sprite) {
        sprite = this.add.image(node.x, node.y, resourceTextureKey(node.resourceType)).setDepth(5);
        this.resourceSprites.set(node.id, sprite);
      }
      const shake = node.shakeTimer > 0 ? Math.sin(node.shakeTimer * 65) * 2.5 : 0;
      sprite.setPosition(node.x + shake, node.y);
      sprite.setScale(node.scaleFactor);
    }
    for (const [id, sprite] of this.resourceSprites) {
      if (!activeNodeIds.has(id)) {
        sprite.destroy();
        this.resourceSprites.delete(id);
      }
    }

    // Sync Buildings
    const activeBldgIds = new Set<number>();
    for (const b of this.engine.buildings) {
      activeBldgIds.add(b.id);
      let sprite = this.buildingSprites.get(b.id);
      if (!sprite) {
        sprite = this.add.image(b.x, b.y, buildingTextureKey(b.factionId, b.buildingType)).setDepth(10);
        this.buildingSprites.set(b.id, sprite);
      }
      sprite.setPosition(b.x, b.y);
      if (!b.isConstructed) {
        sprite.setAlpha(0.45 + b.buildProgress * 0.45);
        sprite.setScale(0.84 + b.buildProgress * 0.16);
      } else {
        sprite.setAlpha(1);
        sprite.setScale(1);
      }
      if (b.hurtFlashTimer > 0) sprite.setTint(0xff9999);
      else sprite.clearTint();
    }
    for (const [id, sprite] of this.buildingSprites) {
      if (!activeBldgIds.has(id)) {
        sprite.destroy();
        this.buildingSprites.delete(id);
      }
    }

    // Sync Units
    const activeUnitIds = new Set<number>();
    for (const u of this.engine.units) {
      activeUnitIds.add(u.id);
      const frame: 0 | 1 = Math.floor(u.animTimer * 1.4) % 2 === 0 ? 0 : 1;
      const texKey = unitTextureKey(u.factionId, u.unitType, frame);
      let sprite = this.unitSprites.get(u.id);
      if (!sprite) {
        sprite = this.add.image(u.x, u.y, texKey).setDepth(16);
        this.unitSprites.set(u.id, sprite);
      } else if (sprite.texture.key !== texKey) {
        sprite.setTexture(texKey);
      }
      sprite.setPosition(u.x, u.y);
      sprite.setRotation(u.angle);
      if (u.hurtFlashTimer > 0) sprite.setTint(0xff8a8a);
      else sprite.clearTint();
    }
    for (const [id, sprite] of this.unitSprites) {
      if (!activeUnitIds.has(id)) {
        sprite.destroy();
        this.unitSprites.delete(id);
      }
    }
  }

  private drawUnderOverlays(): void {
    const g = this.underGraphics;
    g.clear();

    // Home turf subtle aura rings beneath HQ buildings
    for (const b of this.engine.buildings) {
      if (b.def.isHQ) {
        const col = b.factionId === 'black_ants' ? 0x60a5fa : 0xf87171;
        g.lineStyle(2, col, 0.14);
        g.strokeCircle(b.x, b.y, b.radius + 14);
      }

      // Selection ring for buildings
      if (b.selected) {
        const col = b.factionId === 'black_ants' ? 0x60a5fa : 0xf87171;
        g.lineStyle(2.5, col, 0.92);
        g.strokeCircle(b.x, b.y, b.radius + 6);

        // Rally point line & flag for player production buildings
        if (b.factionId === this.engine.playerFactionId && b.def.trainableUnits.length > 0) {
          g.lineStyle(1.6, 0xc084fc, 0.55);
          g.lineBetween(b.x, b.y, b.rallyPoint.x, b.rallyPoint.y);
          g.fillStyle(0xc084fc, 0.9);
          g.fillCircle(b.rallyPoint.x, b.rallyPoint.y, 4.5);
        }
      }
    }

    // Resource node selection circle
    for (const n of this.engine.resourceSystem.nodes) {
      if (!n.selected) continue;
      const color = Phaser.Display.Color.HexStringToColor(RESOURCE_META[n.resourceType].lightColor).color;
      g.lineStyle(2.2, color, 0.9);
      g.strokeCircle(n.x, n.y, n.radius + 5);
    }

    // Subtle unit selection rings & biome buff/debuff aura
    for (const u of this.engine.units) {
      // Biome buff/debuff subtle ring
      if (u.biome.relation === 'home') {
        g.lineStyle(1.25, u.factionId === 'black_ants' ? 0x4ade80 : 0xfbbf24, 0.42);
        g.strokeCircle(u.x, u.y, u.radius + 3);
      } else if (u.biome.relation === 'enemy') {
        g.lineStyle(1.4, 0xf87171, 0.55);
        g.strokeCircle(u.x, u.y, u.radius + 3);
      }

      if (u.selected) {
        const col = u.factionId === 'black_ants' ? 0x60a5fa : 0xf87171;
        g.fillStyle(col, 0.14);
        g.fillCircle(u.x, u.y, u.radius + 5);
        g.lineStyle(2, col, 0.95);
        g.strokeCircle(u.x, u.y, u.radius + 5);
      }
    }
  }

  private drawTopOverlays(dt: number): void {
    const g = this.overlayGraphics;
    g.clear();

    // Carried resource blob on workers + HP bars + tiny buff pips
    for (const u of this.engine.units) {
      // Carrying resource indicator dot near worker mandibles
      if (u.carryingAmount > 0 && u.carryingType) {
        const cx = u.x + Math.cos(u.angle) * (u.radius + 4);
        const cy = u.y + Math.sin(u.angle) * (u.radius + 4);
        const col = Phaser.Display.Color.HexStringToColor(RESOURCE_META[u.carryingType].lightColor).color;
        g.fillStyle(col, 1);
        g.fillCircle(cx, cy, 4.2);
        g.lineStyle(1, 0x1a1510, 0.85);
        g.strokeCircle(cx, cy, 4.2);
      }

      // Small biome status pip on unit shoulder (green arrow = home buff, amber shield = armor buff, red dot = enemy debuff)
      if (u.biome.relation === 'home') {
        g.fillStyle(u.factionId === 'black_ants' ? 0x4ade80 : 0xfbbf24, 0.95);
        g.fillCircle(u.x + u.radius - 1, u.y - u.radius + 1, 2.6);
      } else if (u.biome.relation === 'enemy') {
        g.fillStyle(0xf87171, 0.95);
        g.fillCircle(u.x + u.radius - 1, u.y - u.radius + 1, 2.8);
      }

      // HP bar shown when damaged or selected
      if (u.selected || u.hp < u.maxHp) {
        const bw = u.unitType === 'soldier' ? 28 : 22;
        const bh = 3.5;
        const bx = u.x - bw / 2;
        const by = u.y - u.radius - 10;
        const pct = clamp(u.hp / u.maxHp, 0, 1);
        g.fillStyle(0x11100d, 0.85);
        g.fillRect(bx - 1, by - 1, bw + 2, bh + 2);
        const barCol =
          u.factionId !== this.engine.playerFactionId
            ? 0xef4444
            : pct > 0.55
              ? 0x4ade80
              : pct > 0.25
                ? 0xfacc15
                : 0xf87171;
        g.fillStyle(barCol, 1);
        g.fillRect(bx, by, bw * pct, bh);
      }
    }

    // Building HP bars & construction progress bars
    for (const b of this.engine.buildings) {
      if (b.selected || b.hp < b.maxHp || !b.isConstructed || b.def.isHQ) {
        const bw = b.def.isHQ ? 74 : b.buildingType === 'wall' ? 38 : 54;
        const bh = b.def.isHQ ? 6 : 4.5;
        const bx = b.x - bw / 2;
        const by = b.y - b.radius - 14;
        const pct = clamp(b.hp / b.maxHp, 0, 1);
        g.fillStyle(0x11100d, 0.88);
        g.fillRect(bx - 1, by - 1, bw + 2, bh + 2);
        g.fillStyle(b.factionId === this.engine.playerFactionId ? 0x60a5fa : 0xf87171, 1);
        g.fillRect(bx, by, bw * pct, bh);

        if (!b.isConstructed) {
          g.fillStyle(0x11100d, 0.85);
          g.fillRect(bx - 1, by + bh + 2, bw + 2, 4);
          g.fillStyle(0xfbbf24, 1);
          g.fillRect(bx, by + bh + 3, bw * b.buildProgress, 2.5);
        }
      }

      // Small active training progress bar right under building
      if (b.isConstructed && b.queue.length > 0 && b.factionId === this.engine.playerFactionId) {
        const bw = 48;
        const bx = b.x - bw / 2;
        const by = b.y + b.radius + 7;
        const prog = clamp(b.queue[0].elapsed / b.queue[0].duration, 0, 1);
        g.fillStyle(0x11100d, 0.85);
        g.fillRect(bx - 1, by - 1, bw + 2, 5);
        g.fillStyle(0x38bdf8, 1);
        g.fillRect(bx, by, bw * prog, 3);
      }
    }

    // Build placement ghost preview
    if (this.engine.buildMode && this.engine.matchStatus === 'playing') {
      const def = FACTIONS[this.engine.playerFactionId].buildings[this.engine.buildMode];
      const check = this.engine.buildingSystem.canPlaceBuilding(
        this.engine.playerFactionId,
        this.engine.buildMode,
        this.pointerWorld.x,
        this.pointerWorld.y,
        this.engine.buildings,
        this.engine.resourceSystem.nodes,
      );
      const col = check.valid ? 0x4ade80 : 0xf87171;
      g.fillStyle(col, 0.24);
      g.fillCircle(this.pointerWorld.x, this.pointerWorld.y, def.radius);
      g.lineStyle(2.5, col, 0.9);
      g.strokeCircle(this.pointerWorld.x, this.pointerWorld.y, def.radius);
    }

    // Order click ripple rings
    this.ripples = this.ripples.filter((r) => {
      r.age += dt;
      if (r.age >= r.duration) return false;
      const t = r.age / r.duration;
      g.lineStyle(2.2 * (1 - t), r.color, 1 - t);
      g.strokeCircle(r.x, r.y, 6 + t * r.maxRadius);
      return true;
    });

    // Combat hit sparks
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

  private drawDragBoxScreen(): void {
    if (!this.isDraggingBox) return;

    const cam = this.cameras.main;
    const rx = Math.min(this.dragStartWorld.x, this.dragCurrentWorld.x);
    const ry = Math.min(this.dragStartWorld.y, this.dragCurrentWorld.y);
    const rw = Math.abs(this.dragCurrentWorld.x - this.dragStartWorld.x);
    const rh = Math.abs(this.dragCurrentWorld.y - this.dragStartWorld.y);

    if (rw < 4 && rh < 4) return;
    const g = this.overlayGraphics;
    g.fillStyle(0x60a5fa, 0.14);
    g.fillRect(rx, ry, rw, rh);
    g.lineStyle(1.8 / cam.zoom, 0x93c5fd, 0.92);
    g.strokeRect(rx, ry, rw, rh);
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
      .setDepth(60);

    this.floatingTexts.push({
      text: txt,
      vy: evt.vy ?? -30,
      age: 0,
      duration: evt.duration ?? 0.85,
    });
  }

  private spawnHitSparks(evt: HitEffectEvent): void {
    const color = Phaser.Display.Color.HexStringToColor(evt.color).color;
    const count = 6;
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 40 + Math.random() * 80;
      this.sparks.push({
        x: evt.x,
        y: evt.y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        color,
        age: 0,
        duration: 0.22 + Math.random() * 0.16,
        size: 2.5 + Math.random() * 2,
      });
    }
  }

  private updateFloatingTexts(dt: number): void {
    this.floatingTexts = this.floatingTexts.filter((ft) => {
      ft.age += dt;
      if (ft.age >= ft.duration) {
        ft.text.destroy();
        return false;
      }
      ft.text.y += ft.vy * dt;
      const t = ft.age / ft.duration;
      ft.text.setAlpha(1 - t * t);
      return true;
    });
  }

  private clearAllSprites(): void {
    for (const s of this.unitSprites.values()) s.destroy();
    this.unitSprites.clear();
    for (const s of this.buildingSprites.values()) s.destroy();
    this.buildingSprites.clear();
    for (const s of this.resourceSprites.values()) s.destroy();
    this.resourceSprites.clear();
    for (const ft of this.floatingTexts) ft.text.destroy();
    this.floatingTexts = [];
    this.ripples = [];
    this.sparks = [];
  }

  private pushHUDState(force: boolean): void {
    if (!force && !this.engine) return;
    const cam = this.cameras.main;
    const wv = cam.worldView;
    const snapshot = this.engine.buildHUDSnapshot(
      {
        x: wv.x,
        y: wv.y,
        width: wv.width,
        height: wv.height,
        zoom: cam.zoom,
      },
      this.showHelp,
      soundManager.isMuted(),
    );
    useGameStore.getState().syncHUDState(snapshot);
  }
}
