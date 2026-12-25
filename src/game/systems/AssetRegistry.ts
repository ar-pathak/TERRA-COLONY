import type Phaser from 'phaser';

export interface SpriteSheetSpec {
  key: string;
  url: string;
  frameWidth: number;
  frameHeight: number;
  animations: Array<{
    name: 'idle' | 'walk' | 'run' | 'gather' | 'carry' | 'attack' | 'defend' | 'retreat' | 'death' | 'construct';
    startFrame: number;
    endFrame: number;
    frameRate: number;
    repeat: number;
  }>;
  license: string;
  author: string;
}

/**
 * Hybrid Asset Registry (v5.0 Priority 6):
 * Allows real external/commissioned sprite sheets to override procedural canvas textures
 * by key when supplied, while keeping 100% original procedural rendering as the fallback.
 * See `docs/ART_BIBLE.md` for dimensions, animations, and licensing requirements.
 */
export class AssetRegistry {
  private manifest = new Map<string, SpriteSheetSpec>();
  private loadedExternal = new Set<string>();

  registerExternalSheet(spec: SpriteSheetSpec): void {
    this.manifest.set(spec.key, spec);
  }

  getManifest(): SpriteSheetSpec[] {
    return Array.from(this.manifest.values());
  }

  hasExternal(key: string): boolean {
    return this.loadedExternal.has(key);
  }

  preloadExternal(scene: Phaser.Scene): void {
    for (const spec of this.manifest.values()) {
      if (this.loadedExternal.has(spec.key)) continue;
      scene.load.spritesheet(spec.key, spec.url, {
        frameWidth: spec.frameWidth,
        frameHeight: spec.frameHeight,
      });
      this.loadedExternal.add(spec.key);
    }
  }
}

export const assetRegistry = new AssetRegistry();
