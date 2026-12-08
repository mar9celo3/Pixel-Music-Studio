/**
 * CharacterSceneEngine — PixiJS v8 2D Spritesheet Renderer (with crisp 2D Canvas fallback).
 *
 * Features:
 * - Nearest-neighbor pixel-art scaling (zero blurry interpolation)
 * - Automatic aspect ratio preservation for any frameWidth x frameHeight spritesheet
 * - Supports multiple independent animated sprites sorted by zIndex
 * - Clean mount/resize/destroy lifecycle prepared for Stage 4 pixel art backgrounds & MP4 export
 */

import {
  Application,
  CanvasSource,
  ImageSource,
  Rectangle,
  Sprite,
  Texture,
  TextureStyle,
} from 'pixi.js';
import type { StageCharacterInstance } from '../types/character';
import type { SpritesheetMetadata } from '../types/spritesheet';

export interface SceneRenderCharacterInput {
  instance: StageCharacterInstance;
  frameIndex: number;
  beatPulse: number;
  motionIntensity: number;
}

interface RegisteredSheet {
  source: HTMLCanvasElement | HTMLImageElement;
  meta: SpritesheetMetadata;
  smooth: boolean;
  pixiTextures: Texture[] | null;
}

function isSmoothCharacterLibraryId(libraryId: string): boolean {
  return libraryId.endsWith('_hd');
}

export class CharacterSceneEngine {
  private container: HTMLElement;
  private width = 720;
  private height = 405;
  private pixiApp: Application | null = null;
  private pixiSprites = new Map<string, Sprite>();
  private fallbackCanvas: HTMLCanvasElement | null = null;
  private fallbackCtx: CanvasRenderingContext2D | null = null;
  private sheets = new Map<string, RegisteredSheet>();
  private mode: 'initializing' | 'pixi' | 'canvas2d' | 'destroyed' = 'initializing';
  private lastInputs: SceneRenderCharacterInput[] = [];

  constructor(container: HTMLElement) {
    this.container = container;
  }

  public async init(width: number, height: number): Promise<void> {
    this.width = Math.max(64, Math.round(width));
    this.height = Math.max(64, Math.round(height));

    // Enforce crisp pixel art globally for PixiJS textures
    TextureStyle.defaultOptions.scaleMode = 'nearest';

    try {
      const app = new Application();
      await app.init({
        width: this.width,
        height: this.height,
        backgroundAlpha: 0,
        antialias: false,
        autoDensity: true,
        autoStart: false,
        resolution: Math.min(2, window.devicePixelRatio || 1),
        preference: 'webgl',
      });

      if (this.mode === 'destroyed') {
        app.destroy(true);
        return;
      }

      app.stage.sortableChildren = true;
      app.canvas.style.width = '100%';
      app.canvas.style.height = '100%';
      app.canvas.style.display = 'block';
      app.canvas.style.imageRendering = 'pixelated';
      app.canvas.setAttribute('data-renderer', 'pixijs');

      this.container.replaceChildren(app.canvas);
      this.pixiApp = app;
      this.mode = 'pixi';

      // Build textures for any sheets registered before init finished
      for (const [id, entry] of this.sheets.entries()) {
        if (!entry.pixiTextures) {
          entry.pixiTextures = this.slicePixiTextures(entry.source, entry.meta, entry.smooth);
          this.sheets.set(id, entry);
        }
      }
      this.render(this.lastInputs);
    } catch {
      if (this.mode === 'destroyed') return;
      this.initCanvas2dFallback();
    }
  }

  private initCanvas2dFallback(): void {
    const canvas = document.createElement('canvas');
    canvas.width = this.width;
    canvas.height = this.height;
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.display = 'block';
    canvas.style.imageRendering = 'pixelated';
    canvas.setAttribute('data-renderer', 'canvas2d');

    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.imageSmoothingEnabled = false;
    }

    this.container.replaceChildren(canvas);
    this.fallbackCanvas = canvas;
    this.fallbackCtx = ctx;
    this.mode = 'canvas2d';
    this.render(this.lastInputs);
  }

  private slicePixiTextures(
    source: HTMLCanvasElement | HTMLImageElement,
    meta: SpritesheetMetadata,
    smooth = false,
  ): Texture[] {
    const scaleMode = smooth ? 'linear' : 'nearest';
    const baseSource =
      source instanceof HTMLCanvasElement
        ? new CanvasSource({
            resource: source,
            scaleMode,
          })
        : new ImageSource({
            resource: source,
            scaleMode,
          });

    const textures: Texture[] = [];
    const total = Math.max(1, meta.columns * meta.rows);

    for (let idx = 0; idx < total; idx += 1) {
      const col = idx % meta.columns;
      const row = Math.floor(idx / meta.columns);
      const sx = col * meta.frameWidth;
      const sy = row * meta.frameHeight;
      const sw = Math.min(meta.frameWidth, Math.max(1, meta.imageWidth - sx));
      const sh = Math.min(meta.frameHeight, Math.max(1, meta.imageHeight - sy));

      const frameRect = new Rectangle(sx, sy, sw, sh);
      textures.push(new Texture({ source: baseSource, frame: frameRect }));
    }

    return textures;
  }

  public registerSpritesheet(
    libraryId: string,
    source: HTMLCanvasElement | HTMLImageElement,
    meta: SpritesheetMetadata,
  ): void {
    const existing = this.sheets.get(libraryId);
    if (existing?.pixiTextures) {
      existing.pixiTextures.forEach((t) => t.destroy(false));
    }

    const smooth = isSmoothCharacterLibraryId(libraryId);
    const pixiTextures = this.mode === 'pixi' ? this.slicePixiTextures(source, meta, smooth) : null;
    this.sheets.set(libraryId, { source, meta, smooth, pixiTextures });
    if (this.lastInputs.length > 0) {
      this.render(this.lastInputs);
    }
  }

  public resize(width: number, height: number): void {
    const w = Math.max(64, Math.round(width));
    const h = Math.max(64, Math.round(height));
    if (w === this.width && h === this.height) return;
    this.width = w;
    this.height = h;

    if (this.mode === 'pixi' && this.pixiApp) {
      this.pixiApp.renderer.resize(w, h);
    } else if (this.mode === 'canvas2d' && this.fallbackCanvas) {
      this.fallbackCanvas.width = w;
      this.fallbackCanvas.height = h;
      if (this.fallbackCtx) {
        this.fallbackCtx.imageSmoothingEnabled = false;
      }
    }

    this.render(this.lastInputs);
  }

  /**
   * Computes proportional pixel dimensions on the stage while strictly preserving
   * the spritesheet frame's original aspect ratio (frameWidth / frameHeight).
   */
  public computeSpriteDisplaySize(
    meta: SpritesheetMetadata,
    scale: number,
  ): { displayW: number; displayH: number } {
    const stageRef = Math.min(this.width, this.height);
    const baseHeight = Math.max(48, stageRef * 0.28);
    const aspect = meta.frameWidth / Math.max(1, meta.frameHeight);
    const displayH = baseHeight * Math.max(0.25, scale);
    const displayW = displayH * aspect;
    return { displayW, displayH };
  }

  public render(inputs: SceneRenderCharacterInput[]): void {
    this.lastInputs = inputs;
    if (this.mode === 'initializing' || this.mode === 'destroyed') return;

    const sorted = [...inputs].sort((a, b) => a.instance.zIndex - b.instance.zIndex);

    if (this.mode === 'pixi' && this.pixiApp) {
      this.renderPixi(sorted);
    } else if (this.mode === 'canvas2d') {
      this.renderCanvas2d(sorted);
    }
  }

  private renderPixi(sorted: SceneRenderCharacterInput[]): void {
    if (!this.pixiApp) return;
    const activeIds = new Set<string>();
    let anySmooth = false;

    for (const item of sorted) {
      const { instance, frameIndex, beatPulse, motionIntensity } = item;
      const sheet = this.sheets.get(instance.libraryId);
      if (!sheet) continue;
      if (sheet.smooth) anySmooth = true;

      if (!sheet.pixiTextures) {
        sheet.pixiTextures = this.slicePixiTextures(sheet.source, sheet.meta, sheet.smooth);
      }
      const textures = sheet.pixiTextures;
      if (!textures || textures.length === 0) continue;

      activeIds.add(instance.id);
      const safeFrame = Math.max(0, Math.min(textures.length - 1, Math.floor(frameIndex)));
      const tex = textures[safeFrame];

      let sprite = this.pixiSprites.get(instance.id);
      if (!sprite) {
        sprite = new Sprite(tex);
        sprite.anchor.set(0.5, 0.5);
        this.pixiSprites.set(instance.id, sprite);
        this.pixiApp.stage.addChild(sprite);
      } else if (sprite.texture !== tex) {
        sprite.texture = tex;
      }

      const { displayW, displayH } = this.computeSpriteDisplaySize(sheet.meta, instance.scale);
      // Subtle rhythmic squash/bounce driven strictly by DanceSyncEngine beatPulse
      const bounceLiftPx = beatPulse * motionIntensity * 6;
      const squashScale = 1 + beatPulse * motionIntensity * 0.035;

      const scaleX = (displayW / Math.max(1, sheet.meta.frameWidth)) * (instance.flipX ? -1 : 1);
      const scaleY = (displayH / Math.max(1, sheet.meta.frameHeight)) * squashScale;

      sprite.x = (instance.x / 100) * this.width;
      sprite.y = (instance.y / 100) * this.height - bounceLiftPx;
      sprite.scale.set(scaleX, scaleY);
      sprite.rotation = (instance.rotation * Math.PI) / 180;
      sprite.alpha = Math.max(0, Math.min(1, instance.opacity));
      sprite.zIndex = instance.zIndex;
    }

    // Remove deleted sprites cleanly
    for (const [id, sprite] of this.pixiSprites.entries()) {
      if (!activeIds.has(id)) {
        this.pixiApp.stage.removeChild(sprite);
        sprite.destroy();
        this.pixiSprites.delete(id);
      }
    }

    // Explicitly render in lockstep with the studio rAF animation loop
    this.pixiApp.canvas.style.imageRendering = anySmooth ? 'auto' : 'pixelated';
    this.pixiApp.render();
  }

  private renderCanvas2d(sorted: SceneRenderCharacterInput[]): void {
    const ctx = this.fallbackCtx;
    if (!ctx) return;

    ctx.clearRect(0, 0, this.width, this.height);
    let anySmooth = false;

    for (const item of sorted) {
      const { instance, frameIndex, beatPulse, motionIntensity } = item;
      const sheet = this.sheets.get(instance.libraryId);
      if (!sheet) continue;
      if (sheet.smooth) anySmooth = true;

      const { meta, source } = sheet;
      const total = Math.max(1, meta.columns * meta.rows);
      const safeFrame = Math.max(0, Math.min(total - 1, Math.floor(frameIndex)));
      const col = safeFrame % meta.columns;
      const row = Math.floor(safeFrame / meta.columns);
      const sx = col * meta.frameWidth;
      const sy = row * meta.frameHeight;

      const { displayW, displayH } = this.computeSpriteDisplaySize(meta, instance.scale);
      const bounceLiftPx = beatPulse * motionIntensity * 6;
      const squashH = displayH * (1 + beatPulse * motionIntensity * 0.035);

      const cx = (instance.x / 100) * this.width;
      const cy = (instance.y / 100) * this.height - bounceLiftPx;

      ctx.save();
      ctx.imageSmoothingEnabled = sheet.smooth;
      if (sheet.smooth) ctx.imageSmoothingQuality = 'high';
      ctx.globalAlpha = Math.max(0, Math.min(1, instance.opacity));
      ctx.translate(cx, cy);
      ctx.rotate((instance.rotation * Math.PI) / 180);
      if (instance.flipX) {
        ctx.scale(-1, 1);
      }
      ctx.drawImage(
        source,
        sx,
        sy,
        meta.frameWidth,
        meta.frameHeight,
        -displayW / 2,
        -squashH / 2,
        displayW,
        squashH,
      );
      ctx.restore();
    }

    if (this.fallbackCanvas) {
      this.fallbackCanvas.style.imageRendering = anySmooth ? 'auto' : 'pixelated';
    }
  }

  public getRendererType(): 'pixi' | 'canvas2d' | 'initializing' | 'destroyed' {
    return this.mode;
  }

  public destroy(): void {
    this.mode = 'destroyed';
    for (const entry of this.sheets.values()) {
      if (entry.pixiTextures) {
        entry.pixiTextures.forEach((t) => t.destroy(false));
      }
    }
    this.sheets.clear();
    this.pixiSprites.clear();

    if (this.pixiApp) {
      try {
        this.pixiApp.destroy(true, { children: true });
      } catch {
        // Ignore teardown race
      }
      this.pixiApp = null;
    }
    if (this.fallbackCanvas) {
      this.fallbackCanvas.remove();
      this.fallbackCanvas = null;
      this.fallbackCtx = null;
    }
  }
}
