/**
 * SceneEngine — PixiJS v8 Layered 16-bit Pixel-Art Scenario Renderer (with crisp Canvas2D fallback).
 *
 * - Uses PixiJS v8 CanvasSource/ImageSource with scaleMode = 'nearest' for authentic SNES sharpness
 * - Uses autoStart: false + explicit synchronous app.render() in lockstep with studio rAF loop
 * - Composites ordered scenery layers (Sky -> Far -> Mid -> Foreground) with independent parallax,
 *   opacity, scale, offset, and image fit modes (contain / cover / stretch / original)
 * - Renders subtle built-in animated scenario elements (waves, clouds, harbor boats, stars, spotlights)
 */

import {
  Application,
  CanvasSource,
  ImageSource,
  Sprite,
  Texture,
  TextureStyle,
} from 'pixi.js';
import type { ParallaxSettings, SceneAnimationSettings } from '../types/scene';
import type { ImageFitMode, SceneLayerItem } from '../types/sceneLayer';
import { computeLayerParallaxOffset } from './ParallaxEngine';

export interface SceneRenderPayload {
  layers: SceneLayerItem[];
  parallax: ParallaxSettings;
  animation: SceneAnimationSettings;
  timeSec: number;
  demoThemeKey?: string;
}

interface RegisteredLayerAsset {
  source: HTMLCanvasElement | HTMLImageElement;
  width: number;
  height: number;
  smooth: boolean;
  pixiTexture: Texture | null;
}

function isSmoothSceneAssetKey(assetKey: string): boolean {
  return assetKey.startsWith('hd_scene:') || assetKey.includes('_hd');
}

export function computeImageFitRect(
  srcW: number,
  srcH: number,
  stageW: number,
  stageH: number,
  fitMode: ImageFitMode,
): { drawW: number; drawH: number } {
  const sw = Math.max(1, srcW);
  const sh = Math.max(1, srcH);
  const tw = Math.max(1, stageW);
  const th = Math.max(1, stageH);

  switch (fitMode) {
    case 'stretch':
      return { drawW: tw, drawH: th };
    case 'original':
      return { drawW: sw, drawH: sh };
    case 'contain': {
      const ratio = Math.min(tw / sw, th / sh);
      return { drawW: sw * ratio, drawH: sh * ratio };
    }
    case 'cover':
    default: {
      const ratio = Math.max(tw / sw, th / sh);
      return { drawW: sw * ratio, drawH: sh * ratio };
    }
  }
}

export class SceneEngine {
  private container: HTMLElement;
  private width = 720;
  private height = 405;
  private pixiApp: Application | null = null;
  private pixiSprites = new Map<string, Sprite>();
  private fallbackCanvas: HTMLCanvasElement | null = null;
  private fallbackCtx: CanvasRenderingContext2D | null = null;
  private assets = new Map<string, RegisteredLayerAsset>();
  private mode: 'initializing' | 'pixi' | 'canvas2d' | 'destroyed' = 'initializing';
  private lastPayload: SceneRenderPayload | null = null;

  constructor(container: HTMLElement) {
    this.container = container;
  }

  public async init(width: number, height: number): Promise<void> {
    this.width = Math.max(64, Math.round(width));
    this.height = Math.max(64, Math.round(height));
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
      app.canvas.setAttribute('data-renderer', 'pixijs-scene');

      this.container.replaceChildren(app.canvas);
      this.pixiApp = app;
      this.mode = 'pixi';

      for (const [key, entry] of this.assets.entries()) {
        if (!entry.pixiTexture) {
          entry.pixiTexture = this.buildPixiTexture(entry.source, entry.smooth);
          this.assets.set(key, entry);
        }
      }

      if (this.lastPayload) {
        this.render(this.lastPayload);
      }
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
    canvas.setAttribute('data-renderer', 'canvas2d-scene');

    const ctx = canvas.getContext('2d');
    if (ctx) ctx.imageSmoothingEnabled = false;

    this.container.replaceChildren(canvas);
    this.fallbackCanvas = canvas;
    this.fallbackCtx = ctx;
    this.mode = 'canvas2d';

    if (this.lastPayload) {
      this.render(this.lastPayload);
    }
  }

  private buildPixiTexture(
    source: HTMLCanvasElement | HTMLImageElement,
    smooth = false,
  ): Texture {
    const scaleMode = smooth ? 'linear' : 'nearest';
    const baseSource =
      source instanceof HTMLCanvasElement
        ? new CanvasSource({ resource: source, scaleMode })
        : new ImageSource({ resource: source, scaleMode });
    return new Texture({ source: baseSource });
  }

  public registerAsset(assetKey: string, source: HTMLCanvasElement | HTMLImageElement): void {
    const existing = this.assets.get(assetKey);
    if (existing?.source === source) return;
    if (existing?.pixiTexture) {
      existing.pixiTexture.destroy(true);
    }

    const width =
      source instanceof HTMLCanvasElement ? source.width : source.naturalWidth || source.width || 320;
    const height =
      source instanceof HTMLCanvasElement ? source.height : source.naturalHeight || source.height || 180;
    const smooth = isSmoothSceneAssetKey(assetKey);

    const pixiTexture = this.mode === 'pixi' ? this.buildPixiTexture(source, smooth) : null;
    this.assets.set(assetKey, { source, width, height, smooth, pixiTexture });

    if (this.lastPayload) {
      this.render(this.lastPayload);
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
      if (this.fallbackCtx) this.fallbackCtx.imageSmoothingEnabled = false;
    }

    if (this.lastPayload) {
      this.render(this.lastPayload);
    }
  }

  public render(payload: SceneRenderPayload): void {
    this.lastPayload = payload;
    if (this.mode === 'initializing' || this.mode === 'destroyed') return;

    const sorted = [...payload.layers]
      .filter((l) => l.visible)
      .sort((a, b) => a.order - b.order);

    if (this.mode === 'pixi' && this.pixiApp) {
      this.renderPixi(sorted, payload);
    } else if (this.mode === 'canvas2d') {
      this.renderCanvas2d(sorted, payload);
    }
  }

  private computeAnimatedLayerDrift(
    layer: SceneLayerItem,
    animation: SceneAnimationSettings,
    timeSec: number,
  ): { driftX: number; driftY: number } {
    if (!animation.enabled) return { driftX: 0, driftY: 0 };
    const t = timeSec * Math.max(0.25, animation.speed);

    if (layer.role === 'sky' && animation.animatedSky) {
      return { driftX: Math.round(Math.sin(t * 0.25) * 4), driftY: 0 };
    }
    if (layer.role === 'mid' && animation.animatedWater) {
      return { driftX: Math.round(Math.sin(t * 0.7) * 2), driftY: Math.round(Math.cos(t * 1.1) * 1.5) };
    }
    if (layer.role === 'foreground' && animation.animatedProps) {
      return { driftX: Math.round(Math.sin(t * 0.9) * 2.5), driftY: 0 };
    }
    return { driftX: 0, driftY: 0 };
  }

  private renderPixi(sorted: SceneLayerItem[], payload: SceneRenderPayload): void {
    if (!this.pixiApp) return;
    const activeIds = new Set<string>();
    let anySmooth = false;

    for (const layer of sorted) {
      const asset = this.assets.get(layer.assetKey);
      if (!asset) continue;
      if (asset.smooth) anySmooth = true;
      if (!asset.pixiTexture) {
        asset.pixiTexture = this.buildPixiTexture(asset.source, asset.smooth);
      }

      activeIds.add(layer.id);
      let sprite = this.pixiSprites.get(layer.id);
      if (!sprite) {
        sprite = new Sprite(asset.pixiTexture);
        sprite.anchor.set(0.5, 0.5);
        this.pixiSprites.set(layer.id, sprite);
        this.pixiApp.stage.addChild(sprite);
      } else if (sprite.texture !== asset.pixiTexture) {
        sprite.texture = asset.pixiTexture;
      }

      const fit = computeImageFitRect(asset.width, asset.height, this.width, this.height, layer.fitMode);
      const parallaxOffset = computeLayerParallaxOffset(
        layer,
        payload.parallax,
        payload.timeSec,
        this.width,
        this.height,
      );
      const animDrift = this.computeAnimatedLayerDrift(layer, payload.animation, payload.timeSec);
      const driftOverscan =
        animDrift.driftX !== 0 || animDrift.driftY !== 0
          ? 1 + 16 / Math.max(120, Math.min(this.width, this.height))
          : 1;

      const totalScale =
        Math.max(0.25, layer.scale) * Math.max(parallaxOffset.overscanScale, driftOverscan);
      const targetW = Math.ceil(fit.drawW * totalScale);
      const targetH = Math.ceil(fit.drawH * totalScale);

      sprite.width = targetW;
      sprite.height = targetH;
      sprite.x = Math.round(
        this.width / 2 + (layer.offsetX / 100) * this.width + parallaxOffset.dxPx + animDrift.driftX,
      );
      sprite.y = Math.round(
        this.height / 2 + (layer.offsetY / 100) * this.height + parallaxOffset.dyPx + animDrift.driftY,
      );
      sprite.alpha = Math.max(0, Math.min(1, layer.opacity));
      sprite.zIndex = layer.order;
    }

    for (const [id, sprite] of this.pixiSprites.entries()) {
      if (!activeIds.has(id)) {
        this.pixiApp.stage.removeChild(sprite);
        sprite.destroy();
        this.pixiSprites.delete(id);
      }
    }

    this.pixiApp.canvas.style.imageRendering = anySmooth ? 'auto' : 'pixelated';
    this.pixiApp.render();
  }

  private renderCanvas2d(sorted: SceneLayerItem[], payload: SceneRenderPayload): void {
    const ctx = this.fallbackCtx;
    if (!ctx) return;

    ctx.clearRect(0, 0, this.width, this.height);
    let anySmooth = false;

    for (const layer of sorted) {
      const asset = this.assets.get(layer.assetKey);
      if (!asset) continue;
      if (asset.smooth) anySmooth = true;

      const fit = computeImageFitRect(asset.width, asset.height, this.width, this.height, layer.fitMode);
      const parallaxOffset = computeLayerParallaxOffset(
        layer,
        payload.parallax,
        payload.timeSec,
        this.width,
        this.height,
      );
      const animDrift = this.computeAnimatedLayerDrift(layer, payload.animation, payload.timeSec);
      const driftOverscan =
        animDrift.driftX !== 0 || animDrift.driftY !== 0
          ? 1 + 16 / Math.max(120, Math.min(this.width, this.height))
          : 1;

      const totalScale =
        Math.max(0.25, layer.scale) * Math.max(parallaxOffset.overscanScale, driftOverscan);
      const targetW = Math.ceil(fit.drawW * totalScale);
      const targetH = Math.ceil(fit.drawH * totalScale);

      const cx = Math.round(
        this.width / 2 + (layer.offsetX / 100) * this.width + parallaxOffset.dxPx + animDrift.driftX,
      );
      const cy = Math.round(
        this.height / 2 + (layer.offsetY / 100) * this.height + parallaxOffset.dyPx + animDrift.driftY,
      );

      ctx.save();
      ctx.imageSmoothingEnabled = asset.smooth;
      if (asset.smooth) ctx.imageSmoothingQuality = 'high';
      ctx.globalAlpha = Math.max(0, Math.min(1, layer.opacity));
      ctx.drawImage(
        asset.source,
        Math.round(cx - targetW / 2),
        Math.round(cy - targetH / 2),
        targetW,
        targetH,
      );
      ctx.restore();
    }

    if (this.fallbackCanvas) {
      this.fallbackCanvas.style.imageRendering = anySmooth ? 'auto' : 'pixelated';
    }
  }

  public destroy(): void {
    this.mode = 'destroyed';
    for (const entry of this.assets.values()) {
      entry.pixiTexture?.destroy(true);
    }
    this.assets.clear();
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
