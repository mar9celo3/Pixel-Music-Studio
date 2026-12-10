/**
 * VideoFrameRenderEngine — Deterministic, UI-independent 10-layer offline frame renderer
 * for Pixel Music Studio Stage 6 MP4/WebM Export & Pre-Export Frame Inspection.
 *
 * Exposes the central conceptual function `renderFrameAtTime(timeSec, renderContext)` plus
 * `OfflineVideoRenderer` (reusable offscreen canvas pool with zero per-frame allocations).
 *
 * Strictly deterministic: every parallax drift, spritesheet frame, particle step, subtitle
 * animation, karaoke sweep, keyframe value, and clip transition is computed purely from
 * exact frame timestamps (`timeSec`), never from wall-clock `requestAnimationFrame`.
 */

import { resolveCharacterAnimation } from './AnimationEngine';
import { EnvironmentEngine } from './EnvironmentEngine';
import { computeLightingVisual, DEFAULT_LIGHTING_SETTINGS } from './LightingEngine';
import { computeLayerParallaxOffset, DEFAULT_PARALLAX_SETTINGS } from './ParallaxEngine';
import { isSmoothVectorEffect } from './ParticleEngine';
import { computeImageFitRect } from './SceneEngine';
import {
  evaluateTimelineAtTime,
  type EvaluatedOverlayLayer,
  type EvaluatedSceneLayer,
  type EvaluatedTimelineFrame,
} from './TimelineCompositionEngine';
import { getDemoLayerAssetKey } from '../services/demoScenarios';
import { computeKaraokeState } from '../services/karaokeEngine';
import { DEFAULT_SCENE_ANIMATION_SETTINGS } from '../services/sceneService';
import { computeAnimationFrame } from '../services/subtitleAnimationEngine';
import {
  parseSubtitleMarkup,
  sliceSegmentsForTypewriter,
  splitSegmentsIntoLines,
  type SubtitleTextSegment,
} from '../services/subtitleMarkupParser';
import { hexToRgba, resolveEffectiveStyle } from '../services/subtitleStyleService';
import type {
  ExportCompositionSnapshot,
  ExportFramingMode,
  PixelScalingMode,
} from '../types/export';
import type { LightingVariantId } from '../types/lighting';
import type { SceneLayerItem } from '../types/sceneLayer';
import type { PreviewAspectRatio, SubtitleStyle } from '../types/style';
import type { SubtitleBlock } from '../types/subtitle';

export interface ExportStageViewport {
  /** Destination stage box where characters, subtitles, and overlays are composed (preserves aspect) */
  stageX: number;
  stageY: number;
  stageW: number;
  stageH: number;
  /** Background scene box (covers full canvas for 'fill' / 'extended-bg' / 'crop') */
  bgX: number;
  bgY: number;
  bgW: number;
  bgH: number;
}

export interface OfflineAudioEnvelope {
  fps: number;
  rangeStartSec: number;
  /** Per-frame normalized bass/energy 0..1 for deterministic beatPulse & lip-sync */
  energyPerFrame: Float32Array;
}

export interface FrameRenderOptions {
  width: number;
  height: number;
  fps: number;
  framingMode: ExportFramingMode;
  pixelScalingMode: PixelScalingMode;
  audioEnvelope?: OfflineAudioEnvelope | null;
  willReadFrequently?: boolean;
}

export interface RenderFrameAtTimeContext {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  sceneScratchCanvas: HTMLCanvasElement;
  sceneScratchCtx: CanvasRenderingContext2D;
  fxScratchCanvas: HTMLCanvasElement;
  fxScratchCtx: CanvasRenderingContext2D;
  envEngine: EnvironmentEngine;
  snapshot: ExportCompositionSnapshot;
  subtitleMap: Map<string, SubtitleBlock>;
  options: FrameRenderOptions;
  /** Last timestamp rendered sequentially (for deterministic particle stepping) */
  lastTimeSec: number | null;
}

function getSourceAspectNumeric(ratio: PreviewAspectRatio): number {
  if (ratio === '9:16') return 9 / 16;
  if (ratio === '1:1') return 1;
  return 16 / 9;
}

/**
 * Pure geometry solver that maps the logical composition stage onto any export resolution
 * (16:9, 9:16, 1:1, custom) without ever distorting characters or scenario aspect ratios.
 */
export function computeExportStageViewport(
  outW: number,
  outH: number,
  sourceAspectRatio: PreviewAspectRatio,
  framingMode: ExportFramingMode,
): ExportStageViewport {
  const w = Math.max(16, Math.round(outW));
  const h = Math.max(16, Math.round(outH));
  const srcAspect = getSourceAspectNumeric(sourceAspectRatio);
  const outAspect = w / h;

  if (framingMode === 'fit' || framingMode === 'preserve') {
    let stageW = w;
    let stageH = h;
    if (outAspect > srcAspect) {
      stageH = h;
      stageW = Math.round(h * srcAspect);
    } else {
      stageW = w;
      stageH = Math.round(w / srcAspect);
    }
    const stageX = Math.round((w - stageW) / 2);
    const stageY = Math.round((h - stageH) / 2);
    return {
      stageX,
      stageY,
      stageW,
      stageH,
      bgX: stageX,
      bgY: stageY,
      bgW: stageW,
      bgH: stageH,
    };
  }

  if (framingMode === 'crop') {
    let stageW = w;
    let stageH = h;
    if (outAspect > srcAspect) {
      stageW = w;
      stageH = Math.round(w / srcAspect);
    } else {
      stageH = h;
      stageW = Math.round(h * srcAspect);
    }
    const stageX = Math.round((w - stageW) / 2);
    const stageY = Math.round((h - stageH) / 2);
    return {
      stageX,
      stageY,
      stageW,
      stageH,
      bgX: stageX,
      bgY: stageY,
      bgW: stageW,
      bgH: stageH,
    };
  }

  if (framingMode === 'extended-bg') {
    // Background fills entire output frame; safe composition box fits comfortably inside
    const stageW = w;
    const stageH = h;
    return {
      stageX: 0,
      stageY: 0,
      stageW,
      stageH,
      bgX: 0,
      bgY: 0,
      bgW: w,
      bgH: h,
    };
  }

  // 'fill' — Full output frame; scenarios use cover aspect-preserving fit and sprites preserve frameWidth/frameHeight
  return {
    stageX: 0,
    stageY: 0,
    stageW: w,
    stageH: h,
    bgX: 0,
    bgY: 0,
    bgW: w,
    bgH: h,
  };
}

function shouldSmoothImage(
  mode: PixelScalingMode,
  isPixelArtResource: boolean,
): boolean {
  if (mode === 'nearest') return false;
  if (mode === 'bilinear') return true;
  // 'auto': keep pixel-art crisp, smooth high-res custom imports
  return !isPixelArtResource;
}

function computeAnimatedLayerDrift(
  layer: SceneLayerItem,
  enabled: boolean,
  speed: number,
  timeSec: number,
): { driftX: number; driftY: number } {
  if (!enabled) return { driftX: 0, driftY: 0 };
  const t = timeSec * Math.max(0.25, speed);
  if (layer.role === 'sky') {
    return { driftX: Math.round(Math.sin(t * 0.25) * 4), driftY: 0 };
  }
  if (layer.role === 'mid') {
    return {
      driftX: Math.round(Math.sin(t * 0.7) * 2),
      driftY: Math.round(Math.cos(t * 1.1) * 1.5),
    };
  }
  if (layer.role === 'foreground') {
    return { driftX: Math.round(Math.sin(t * 0.9) * 2.5), driftY: 0 };
  }
  return { driftX: 0, driftY: 0 };
}

/**
 * Parses simple CSS transition transform emitted by TimelineTransitionEngine
 * (translateX(±X%), translateY(±Y%), scale(S)) into numeric canvas transform params.
 */
function parseTransitionTransform(
  transformCss: string,
  boxW: number,
  boxH: number,
): { tx: number; ty: number; scale: number } {
  let tx = 0;
  let ty = 0;
  let scale = 1;
  if (!transformCss || transformCss === 'none') return { tx, ty, scale };

  const txMatch = transformCss.match(/translateX\((-?\d+(?:\.\d+)?)%\)/);
  if (txMatch) tx = (parseFloat(txMatch[1]) / 100) * boxW;

  const tyMatch = transformCss.match(/translateY\((-?\d+(?:\.\d+)?)%\)/);
  if (tyMatch) ty = (parseFloat(tyMatch[1]) / 100) * boxH;

  const scMatch = transformCss.match(/scale\((-?\d+(?:\.\d+)?)\)/);
  if (scMatch) scale = Math.max(0.1, parseFloat(scMatch[1]));

  return { tx, ty, scale };
}

function resolveSceneLayersForRender(
  snapshot: ExportCompositionSnapshot,
  sceneId: string,
  variant: LightingVariantId,
): { layers: SceneLayerItem[]; hasDedicatedArt: boolean; isPixelArt: boolean } {
  const sceneItem = snapshot.sceneLibrary.find((s) => s.id === sceneId);
  if (!sceneItem) {
    return { layers: [], hasDedicatedArt: false, isPixelArt: true };
  }

  const hasDedicatedArt = Boolean(
    sceneItem.variants.find((v) => v.id === variant)?.hasDedicatedArt,
  );
  const isPrimaryEdited =
    sceneItem.id === snapshot.sceneComposition.sceneId &&
    variant === snapshot.sceneComposition.lighting.variant &&
    snapshot.sceneComposition.layers.length > 0;

  const isHdScene = sceneItem.bitDepth === 'hd' || Boolean(sceneItem.hdImageUrl);
  const rawLayers = isPrimaryEdited
    ? snapshot.sceneComposition.layers
    : sceneItem.layers.map((l) => ({
        ...l,
        assetKey:
          sceneItem.isDemo && !isHdScene
            ? getDemoLayerAssetKey(sceneItem.id, variant, l.role)
            : l.assetKey,
      }));

  return {
    layers: [...rawLayers].filter((l) => l.visible).sort((a, b) => a.order - b.order),
    hasDedicatedArt,
    isPixelArt: sceneItem.isDemo && !isHdScene,
  };
}

function renderScenarioToContext(
  targetCtx: CanvasRenderingContext2D,
  scratchCanvas: HTMLCanvasElement,
  scratchCtx: CanvasRenderingContext2D,
  snapshot: ExportCompositionSnapshot,
  sceneLayer: EvaluatedSceneLayer,
  bgX: number,
  bgY: number,
  bgW: number,
  bgH: number,
  timeSec: number,
  pixelScalingMode: PixelScalingMode,
): void {
  const { layers, hasDedicatedArt, isPixelArt } = resolveSceneLayersForRender(
    snapshot,
    sceneLayer.sceneId,
    sceneLayer.variant,
  );
  if (layers.length === 0) return;

  // For 16-bit pixel-art scenarios, compose at native pixel-art working resolution (<= 720px edge)
  // before crisp Nearest Neighbor upscaling to target 720p/1080p/2K/4K. This preserves razor-sharp
  // pixel edges and avoids expensive multi-megapixel CPU filter passes in headless/mobile browsers.
  const maxWorkEdge = isPixelArt ? 720 : 1920;
  const workScale = Math.min(1, maxWorkEdge / Math.max(1, bgW, bgH));
  const workW = Math.max(64, Math.round(bgW * workScale));
  const workH = Math.max(64, Math.round(bgH * workScale));

  if (scratchCanvas.width !== workW || scratchCanvas.height !== workH) {
    scratchCanvas.width = workW;
    scratchCanvas.height = workH;
  }

  scratchCtx.save();
  scratchCtx.clearRect(0, 0, workW, workH);

  const lightingVisual = computeLightingVisual(
    {
      ...DEFAULT_LIGHTING_SETTINGS,
      ...snapshot.sceneComposition.lighting,
      variant: sceneLayer.variant,
    },
    hasDedicatedArt,
  );

  const isNeutralFilter =
    !lightingVisual.cssFilter ||
    lightingVisual.cssFilter === 'none' ||
    /^brightness\(1(\.0+)?\)\s+contrast\(1(\.0+)?\)\s+saturate\(1(\.0+)?\)$/.test(
      lightingVisual.cssFilter.trim(),
    );
  scratchCtx.filter = 'none';
  scratchCtx.imageSmoothingEnabled = shouldSmoothImage(pixelScalingMode, isPixelArt);
  if (scratchCtx.imageSmoothingEnabled) {
    scratchCtx.imageSmoothingQuality = 'high';
  }

  const parallaxSettings = {
    ...DEFAULT_PARALLAX_SETTINGS,
    enabled: sceneLayer.parallaxEnabled,
    intensity: sceneLayer.parallaxIntensity,
  };

  for (const layer of layers) {
    const asset =
      snapshot.sceneAssetSources[layer.assetKey] ??
      snapshot.sceneAssetSources[
        getDemoLayerAssetKey(sceneLayer.sceneId, sceneLayer.variant, layer.role)
      ];
    if (!asset) continue;

    const srcW =
      asset instanceof HTMLCanvasElement ? asset.width : asset.naturalWidth || asset.width || 320;
    const srcH =
      asset instanceof HTMLCanvasElement ? asset.height : asset.naturalHeight || asset.height || 180;

    const fit = computeImageFitRect(srcW, srcH, workW, workH, layer.fitMode);
    const parallaxOffset = computeLayerParallaxOffset(
      layer,
      parallaxSettings,
      timeSec,
      workW,
      workH,
    );
    const drift = computeAnimatedLayerDrift(
      layer,
      sceneLayer.animationEnabled,
      DEFAULT_SCENE_ANIMATION_SETTINGS.speed,
      timeSec,
    );
    const driftOverscan =
      drift.driftX !== 0 || drift.driftY !== 0
        ? 1 + 16 / Math.max(120, Math.min(workW, workH))
        : 1;

    const totalScale =
      Math.max(0.25, layer.scale) * Math.max(parallaxOffset.overscanScale, driftOverscan);
    let drawW = Math.ceil(fit.drawW * totalScale);
    let drawH = Math.ceil(fit.drawH * totalScale);

    // For strict pixel-art nearest-neighbor scaling, avoid jagged sub-pixel rounding
    if (!scratchCtx.imageSmoothingEnabled && isPixelArt && srcW > 0 && srcH > 0) {
      const intScale = Math.max(1, Math.round(drawW / srcW));
      if (intScale * srcW >= workW * 0.96 && intScale * srcH >= workH * 0.96) {
        drawW = intScale * srcW;
        drawH = intScale * srcH;
      }
    }

    const cx = Math.round(
      workW / 2 + (layer.offsetX / 100) * workW + parallaxOffset.dxPx + drift.driftX * workScale,
    );
    const cy = Math.round(
      workH / 2 + (layer.offsetY / 100) * workH + parallaxOffset.dyPx + drift.driftY * workScale,
    );

    scratchCtx.save();
    scratchCtx.globalAlpha = Math.max(0, Math.min(1, layer.opacity));
    scratchCtx.drawImage(
      asset,
      Math.round(cx - drawW / 2),
      Math.round(cy - drawH / 2),
      drawW,
      drawH,
    );
    scratchCtx.restore();
  }

  // Apply non-neutral CSS lighting filter ONCE to the composed scene instead of once per layer
  if (!isNeutralFilter) {
    scratchCtx.save();
    scratchCtx.globalCompositeOperation = 'copy';
    scratchCtx.filter = lightingVisual.cssFilter;
    scratchCtx.drawImage(scratchCanvas, 0, 0);
    scratchCtx.restore();
  }
  scratchCtx.filter = 'none';

  // Temperature wash
  if (lightingVisual.temperatureOverlayRgba) {
    scratchCtx.save();
    scratchCtx.globalCompositeOperation = 'soft-light';
    scratchCtx.fillStyle = lightingVisual.temperatureOverlayRgba;
    scratchCtx.fillRect(0, 0, workW, workH);
    scratchCtx.restore();
  }

  // Ambient tint multiply wash
  if (lightingVisual.tintAlpha > 0.01) {
    scratchCtx.save();
    scratchCtx.globalCompositeOperation = 'multiply';
    scratchCtx.globalAlpha = lightingVisual.tintAlpha;
    scratchCtx.fillStyle = lightingVisual.tintColor;
    scratchCtx.fillRect(0, 0, workW, workH);
    scratchCtx.restore();
  }

  // Darkening / Vignette
  if (lightingVisual.darkeningAlpha > 0.01) {
    const grad = scratchCtx.createRadialGradient(
      workW * 0.5,
      workH * 0.45,
      Math.min(workW, workH) * 0.15,
      workW * 0.5,
      workH * 0.5,
      Math.max(workW, workH) * 0.72,
    );
    grad.addColorStop(0, `rgba(4, 7, 15, ${(lightingVisual.darkeningAlpha * 0.45).toFixed(3)})`);
    grad.addColorStop(1, `rgba(2, 5, 12, ${lightingVisual.darkeningAlpha.toFixed(3)})`);
    scratchCtx.fillStyle = grad;
    scratchCtx.fillRect(0, 0, workW, workH);
  }

  scratchCtx.restore();

  // Composite scratch onto output canvas with scene opacity & transition transform
  const tf = parseTransitionTransform(sceneLayer.transition.transform, bgW, bgH);
  targetCtx.save();
  targetCtx.globalAlpha = Math.max(0, Math.min(1, sceneLayer.opacity));
  targetCtx.translate(bgX + bgW / 2 + tf.tx, bgY + bgH / 2 + tf.ty);
  if (tf.scale !== 1) {
    targetCtx.scale(tf.scale, tf.scale);
  }
  targetCtx.imageSmoothingEnabled = shouldSmoothImage(pixelScalingMode, isPixelArt);
  targetCtx.drawImage(scratchCanvas, -bgW / 2, -bgH / 2, bgW, bgH);
  targetCtx.restore();
}

/**
 * Finds the immediately preceding scene clip when a crossfade/dissolve/slide entrance transition
 * is active, so crossfades smoothly blend outgoing -> incoming scenarios in the exported video.
 */
function findOutgoingSceneForBlend(
  snapshot: ExportCompositionSnapshot,
  activeScene: EvaluatedSceneLayer,
  timeSec: number,
): EvaluatedSceneLayer | null {
  if (
    !activeScene.transition.active ||
    activeScene.opacity >= 0.99 ||
    (activeScene.transition.type !== 'crossfade' &&
      activeScene.transition.type !== 'dissolve' &&
      activeScene.transition.type !== 'slide-horizontal' &&
      activeScene.transition.type !== 'slide-vertical')
  ) {
    return null;
  }

  const currentClip = snapshot.timeline.clips.find((c) => c.id === activeScene.clipId);
  if (!currentClip || timeSec - currentClip.startSec > (currentClip.transitionIn?.durationSec ?? 1.5)) {
    return null;
  }

  const visibleTrackIds = new Set(
    snapshot.timeline.tracks.filter((t) => t.visible).map((t) => t.id),
  );
  const prevClip = snapshot.timeline.clips
    .filter(
      (c) =>
        c.id !== currentClip.id &&
        c.type === 'scene' &&
        c.visible &&
        c.sceneConfig &&
        visibleTrackIds.has(c.trackId) &&
        c.endSec <= currentClip.startSec + 0.15 &&
        c.endSec >= currentClip.startSec - 1.0,
    )
    .sort((a, b) => b.endSec - a.endSec)[0];

  if (!prevClip?.sceneConfig) return null;

  return {
    clipId: prevClip.id,
    sceneId: prevClip.sceneConfig.sceneId,
    variant: prevClip.sceneConfig.variant,
    parallaxEnabled: prevClip.sceneConfig.parallaxEnabled,
    parallaxIntensity: prevClip.sceneConfig.parallaxIntensity,
    animationEnabled: prevClip.sceneConfig.animationEnabled,
    opacity: prevClip.sceneConfig.opacity,
    transition: {
      active: false,
      type: 'cut',
      progress: 0,
      opacity: 1,
      transform: 'none',
      overlayColor: null,
      overlayOpacity: 0,
    },
  };
}

function sampleAudioEnergyAtTime(
  timeSec: number,
  envelope?: OfflineAudioEnvelope | null,
): number {
  if (!envelope || envelope.energyPerFrame.length === 0) return 0;
  const idx = Math.round((timeSec - envelope.rangeStartSec) * envelope.fps);
  if (idx < 0 || idx >= envelope.energyPerFrame.length) return 0;
  return envelope.energyPerFrame[idx] ?? 0;
}

/**
 * Renders all active Stage 3 characters deterministically at timeSec with crisp spritesheet cropping,
 * aspect-ratio preservation, integer pixel-art scaling preference, keyframes, and audio beat/lip sync.
 */
function renderCharactersToContext(
  ctx: CanvasRenderingContext2D,
  snapshot: ExportCompositionSnapshot,
  evaluated: EvaluatedTimelineFrame,
  viewport: ExportStageViewport,
  timeSec: number,
  pixelScalingMode: PixelScalingMode,
  audioEnergy: number,
): void {
  const sorted = [...evaluated.activeCharacters].sort((a, b) => a.zIndex - b.zIndex);
  const stageRef = Math.min(viewport.stageW, viewport.stageH);
  const baseHeight = Math.max(48, stageRef * 0.28);

  for (const char of sorted) {
    const sheet = snapshot.characterAssetSources[char.libraryId];
    const libItem = snapshot.characterLibrary.find((item) => item.id === char.libraryId);
    if (!sheet || !libItem) continue;

    const clip = snapshot.timeline.clips.find((c) => c.id === char.id);
    const localTimeSec = clip ? Math.max(0, timeSec - clip.startSec) : timeSec;
    const animDef = resolveCharacterAnimation(libItem, char.currentAnimation);
    const frameCount = Math.max(1, animDef.endFrame - animDef.startFrame + 1);
    const effectiveFps = Math.max(1, animDef.fps * Math.max(0.1, char.animationSpeed));

    let localFrameIdx = Math.floor(localTimeSec * effectiveFps) % frameCount;

    // Deterministic lip-sync mouth frame driven by offline audio energy when SINGING + autoSyncEnabled
    if (animDef.id === 'SINGING' && char.autoSyncEnabled) {
      const offsets = animDef.mouthFrameOffsets ?? {
        closed: 0,
        half: Math.min(1, frameCount - 1),
        open: Math.min(2, frameCount - 1),
      };
      if (audioEnergy > 0.42) localFrameIdx = offsets.open;
      else if (audioEnergy > 0.16) localFrameIdx = offsets.half;
      else localFrameIdx = offsets.closed;
    }

    const total = Math.max(1, sheet.meta.columns * sheet.meta.rows);
    const sheetFrameIdx = Math.max(
      0,
      Math.min(total - 1, animDef.startFrame + Math.max(0, Math.min(frameCount - 1, localFrameIdx))),
    );
    const col = sheetFrameIdx % sheet.meta.columns;
    const row = Math.floor(sheetFrameIdx / sheet.meta.columns);
    const sx = col * sheet.meta.frameWidth;
    const sy = row * sheet.meta.frameHeight;

    // Strict aspect ratio preservation from spritesheet frameWidth / frameHeight
    const frameAspect = sheet.meta.frameWidth / Math.max(1, sheet.meta.frameHeight);
    let displayH = baseHeight * Math.max(0.25, char.scale);
    let displayW = displayH * frameAspect;

    const isPixelArtChar = libItem.bitDepth !== 'hd';
    const smooth = shouldSmoothImage(pixelScalingMode, isPixelArtChar);
    if (!smooth && sheet.meta.frameHeight > 0 && sheet.meta.frameWidth > 0) {
      // Snap to nearest crisp integer magnification of pixel-art sprite when >= 2x
      const mag = Math.max(1, Math.round(displayH / sheet.meta.frameHeight));
      if (mag >= 2) {
        displayH = mag * sheet.meta.frameHeight;
        displayW = mag * sheet.meta.frameWidth;
      }
    }

    // Subtle beat bounce synced deterministically to mixed audio energy
    const beatPulse = char.autoSyncEnabled ? audioEnergy : 0;
    const bounceLiftPx = beatPulse * (stageRef / 405) * 6;
    const squashH = displayH * (1 + beatPulse * 0.035);

    const cx = viewport.stageX + (char.x / 100) * viewport.stageW;
    const cy = viewport.stageY + (char.y / 100) * viewport.stageH - bounceLiftPx;

    ctx.save();
    ctx.imageSmoothingEnabled = smooth;
    if (smooth) ctx.imageSmoothingQuality = 'high';
    ctx.globalAlpha = Math.max(0, Math.min(1, char.opacity));
    ctx.translate(Math.round(cx), Math.round(cy));
    if (char.rotation !== 0) {
      ctx.rotate((char.rotation * Math.PI) / 180);
    }
    if (char.flipX) {
      ctx.scale(-1, 1);
    }
    ctx.drawImage(
      sheet.source,
      sx,
      sy,
      sheet.meta.frameWidth,
      sheet.meta.frameHeight,
      Math.round(-displayW / 2),
      Math.round(-squashH / 2),
      Math.round(displayW),
      Math.round(squashH),
    );
    ctx.restore();
  }
}

function applyTextTransform(text: string, transform: SubtitleStyle['textTransform']): string {
  if (transform === 'uppercase') return text.toUpperCase();
  if (transform === 'lowercase') return text.toLowerCase();
  return text;
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function measureTrackedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  letterSpacingPx: number,
): number {
  const base = ctx.measureText(text).width;
  if (!letterSpacingPx || text.length <= 1) return base;
  return base + letterSpacingPx * (Array.from(text).length - 1);
}

function drawTrackedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  letterSpacingPx: number,
  strokeOnly = false,
): void {
  if (!letterSpacingPx || text.length <= 1) {
    if (strokeOnly) ctx.strokeText(text, x, y);
    else ctx.fillText(text, x, y);
    return;
  }
  let cursor = x;
  for (const ch of Array.from(text)) {
    if (strokeOnly) ctx.strokeText(ch, cursor, y);
    else ctx.fillText(ch, cursor, y);
    cursor += ctx.measureText(ch).width + letterSpacingPx;
  }
}

/**
 * Full-fidelity Canvas2D Stage 2 Subtitle Renderer:
 * Preserves fonts, sizes, weights, <font color> segments, outline, shadow, neon glow,
 * 5 background modes (incl. 16-bit pixel-box), entrance/exit/continuous animations,
 * and all 3 Karaoke highlight modes (line, word, progressive sweep).
 */
function renderSubtitleToContext(
  ctx: CanvasRenderingContext2D,
  block: SubtitleBlock,
  globalStyle: SubtitleStyle,
  clipOpacity: number,
  timeSec: number,
  viewport: ExportStageViewport,
): void {
  const resolved = resolveEffectiveStyle(globalStyle, block);
  const style: SubtitleStyle = {
    ...resolved,
    fontOpacity: resolved.fontOpacity * clipOpacity,
  };

  const currentTimeMs = Math.round(timeSec * 1000);
  const blockDurationMs =
    Number.isFinite(block.startMs) && Number.isFinite(block.endMs) && block.endMs > block.startMs
      ? block.endMs - block.startMs
      : 2500;
  const elapsedMs = Math.max(0, currentTimeMs - (Number.isFinite(block.startMs) ? block.startMs : 0));

  const animFrame = computeAnimationFrame(style, elapsedMs, blockDurationMs);
  const finalOpacity = Math.max(0, Math.min(1, style.fontOpacity * animFrame.opacity));
  if (finalOpacity <= 0.005) return;

  const karaoke = computeKaraokeState(block, style, currentTimeMs);
  const parsedSegments = parseSubtitleMarkup(block.text);
  const displayedSegments =
    style.entranceAnimation === 'typewriter'
      ? sliceSegmentsForTypewriter(parsedSegments, animFrame.visibleCharRatio)
      : parsedSegments;

  const scaleRatio = viewport.stageW / 720;
  const fontSizePx = Math.max(14, Math.round(style.fontSize * scaleRatio * 10) / 10);
  const letterSpacingPx = style.letterSpacing * scaleRatio;
  const lineHeightPx = fontSizePx * Math.max(0.95, style.lineHeight || 1.3);
  const weight = style.bold ? Math.max(700, style.fontWeight) : style.fontWeight;
  const fontSpec = `${style.italic ? 'italic ' : ''}${weight} ${fontSizePx}px ${style.fontFamily}`;

  ctx.save();
  ctx.font = fontSpec;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';

  // Wrap lines cleanly inside maxWidth
  const maxBoxWidth = viewport.stageW * (style.safeMarginEnabled ? 0.84 : 0.94);
  const padX = style.backgroundMode === 'none' ? 0 : Math.round(style.backgroundPaddingX * scaleRatio);
  const padY = style.backgroundMode === 'none' ? 0 : Math.round(style.backgroundPaddingY * scaleRatio);
  const maxTextWidth = Math.max(100, maxBoxWidth - padX * 2);

  // Build renderable lines of segments (with word wrap)
  type RenderLine = {
    segments: SubtitleTextSegment[];
    plainText: string;
    width: number;
  };

  const buildWrappedLines = (rawLines: SubtitleTextSegment[][]): RenderLine[] => {
    const out: RenderLine[] = [];
    for (const segLine of rawLines) {
      const transformedLine = segLine.map((s) => ({
        text: applyTextTransform(s.text, style.textTransform),
        color: s.color,
      }));
      const fullPlain = transformedLine.map((s) => s.text).join('');
      const fullWidth = measureTrackedText(ctx, fullPlain, letterSpacingPx);
      if (fullWidth <= maxTextWidth || !fullPlain.includes(' ')) {
        out.push({ segments: transformedLine, plainText: fullPlain, width: fullWidth });
        continue;
      }

      // Word-wrap preserving inline colors
      let curSegs: SubtitleTextSegment[] = [];
      let curPlain = '';
      let curWidth = 0;

      for (const seg of transformedLine) {
        const parts = seg.text.split(/(\s+)/);
        for (const part of parts) {
          if (!part) continue;
          const partW = measureTrackedText(ctx, part, letterSpacingPx);
          if (curPlain.length > 0 && !/^\s+$/.test(part) && curWidth + partW > maxTextWidth) {
            out.push({ segments: curSegs, plainText: curPlain.trimEnd(), width: curWidth });
            curSegs = [{ text: part, color: seg.color }];
            curPlain = part;
            curWidth = partW;
          } else {
            curSegs.push({ text: part, color: seg.color });
            curPlain += part;
            curWidth += partW;
          }
        }
      }
      if (curSegs.length > 0) {
        out.push({ segments: curSegs, plainText: curPlain.trimEnd(), width: curWidth });
      }
    }
    return out;
  };

  const useKaraokeWord = karaoke.enabled && style.entranceAnimation !== 'typewriter' && karaoke.mode === 'word';
  const useKaraokeProgressive =
    karaoke.enabled && style.entranceAnimation !== 'typewriter' && karaoke.mode === 'progressive';
  const useKaraokeLine = karaoke.enabled && style.entranceAnimation !== 'typewriter' && karaoke.mode === 'line';

  const wrappedLines = buildWrappedLines(splitSegmentsIntoLines(displayedSegments));
  if (wrappedLines.length === 0) {
    ctx.restore();
    return;
  }

  const maxMeasuredLineW = Math.max(...wrappedLines.map((l) => l.width), 1);
  const contentW = Math.min(maxBoxWidth, maxMeasuredLineW + padX * 2);
  const contentH = wrappedLines.length * lineHeightPx + padY * 2;

  const anchorX = Math.max(0, Math.min(100, style.positionX)) / 100;
  const anchorY = Math.max(0, Math.min(100, style.positionY)) / 100;
  const posPxX = viewport.stageX + anchorX * viewport.stageW;
  const posPxY = viewport.stageY + anchorY * viewport.stageH;

  const totalScale = Math.max(0.25, style.scale * animFrame.scale);
  const animDx = animFrame.translateX * scaleRatio;
  const animDy = animFrame.translateY * scaleRatio;

  ctx.globalAlpha = finalOpacity;
  if (animFrame.filter && animFrame.filter !== 'none') {
    ctx.filter = animFrame.filter;
  }

  // Position and scale around anchor matching SubtitleStageOverlay CSS transform
  ctx.translate(posPxX + animDx, posPxY + animDy);
  ctx.scale(totalScale, totalScale);
  const boxLeft = -anchorX * contentW;
  const boxTop = -anchorY * contentH;

  // Draw subtitle background box
  if (style.backgroundMode !== 'none') {
    const bgColor =
      style.backgroundMode === 'black' ? '#000000' : style.backgroundColor;
    const bgAlpha =
      style.backgroundMode === 'black'
        ? Math.max(0.85, style.backgroundOpacity)
        : style.backgroundMode === 'translucent'
          ? Math.min(0.72, style.backgroundOpacity)
          : style.backgroundOpacity;
    const radius =
      style.backgroundMode === 'rounded'
        ? Math.max(12, style.backgroundRadius) * scaleRatio
        : style.backgroundMode === 'pixel' || style.backgroundMode === 'box'
          ? 0
          : style.backgroundRadius * scaleRatio;

    ctx.save();
    ctx.fillStyle = hexToRgba(bgColor, bgAlpha);
    drawRoundedRectPath(ctx, boxLeft, boxTop, contentW, contentH, radius);
    ctx.fill();

    if (style.backgroundMode === 'pixel') {
      const bw = Math.max(2, Math.round(3 * scaleRatio));
      ctx.strokeStyle = style.outlineColor || '#e2e8f0';
      ctx.lineWidth = bw;
      ctx.strokeRect(boxLeft, boxTop, contentW, contentH);
      // 16-bit crisp hard box shadow
      ctx.fillStyle = 'rgba(0, 0, 0, 0.72)';
      const sh = Math.max(3, Math.round(4 * scaleRatio));
      ctx.fillRect(boxLeft + sh, boxTop + contentH, contentW, sh);
      ctx.fillRect(boxLeft + contentW, boxTop + sh, sh, contentH);
    }
    ctx.restore();
  }

  // Helper to draw outline + shadow + glow + fill for any text span
  const drawStyledTextSpan = (text: string, x: number, y: number, fillColor: string) => {
    // 1. Optional neon glow
    if (style.glowEnabled && style.glowIntensity > 0) {
      ctx.save();
      ctx.shadowColor = style.glowColor;
      ctx.shadowBlur = Math.max(4, style.glowIntensity * scaleRatio * animFrame.glowMultiplier);
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = 0;
      ctx.fillStyle = fillColor;
      drawTrackedText(ctx, text, x, y, letterSpacingPx, false);
      ctx.restore();
    }

    // 2. Optional drop shadow
    if (style.shadowEnabled) {
      ctx.save();
      ctx.shadowColor = hexToRgba(style.shadowColor, style.shadowOpacity);
      ctx.shadowBlur = Math.max(0, style.shadowBlur * scaleRatio);
      ctx.shadowOffsetX = style.shadowOffsetX * scaleRatio;
      ctx.shadowOffsetY = style.shadowOffsetY * scaleRatio;
      ctx.fillStyle = fillColor;
      drawTrackedText(ctx, text, x, y, letterSpacingPx, false);
      ctx.restore();
    }

    // 3. Crisp outline stroke
    if (style.outlineEnabled && style.outlineWidth > 0) {
      ctx.save();
      ctx.strokeStyle = style.outlineColor;
      ctx.lineWidth = Math.max(2, style.outlineWidth * 2 * scaleRatio);
      ctx.lineJoin = 'round';
      ctx.miterLimit = 2;
      drawTrackedText(ctx, text, x, y, letterSpacingPx, true);
      ctx.restore();
    }

    // 4. Crisp top fill
    ctx.fillStyle = fillColor;
    drawTrackedText(ctx, text, x, y, letterSpacingPx, false);
  };

  const getLineStartX = (lineW: number): number => {
    if (style.alignment === 'left') return boxLeft + padX;
    if (style.alignment === 'right') return boxLeft + contentW - padX - lineW;
    return boxLeft + (contentW - lineW) / 2;
  };

  if (useKaraokeWord) {
    // Render word-by-word karaoke with smooth horizontal clip sweep
    const spaceW = measureTrackedText(ctx, ' ', letterSpacingPx);
    karaoke.lines.forEach((kLine, lineIdx) => {
      const y = boxTop + padY + lineHeightPx * (lineIdx + 0.5);
      const wordTexts = kLine.words.map((w) => applyTextTransform(w.text, style.textTransform));
      const wordWidths = wordTexts.map((t) => measureTrackedText(ctx, t, letterSpacingPx));
      const lineTotalW =
        wordWidths.reduce((s, w) => s + w, 0) + Math.max(0, wordWidths.length - 1) * spaceW;
      let cursorX = getLineStartX(lineTotalW);

      kLine.words.forEach((word, wIdx) => {
        const text = wordTexts[wIdx];
        const wWidth = wordWidths[wIdx];
        const baseColor = word.inlineColor ?? style.karaokeBaseColor;
        const pct = word.progress;

        if (pct >= 1 || (style.karaokeTransition === 'instant' && pct > 0)) {
          drawStyledTextSpan(text, cursorX, y, style.karaokeHighlightColor);
        } else if (pct <= 0) {
          drawStyledTextSpan(text, cursorX, y, baseColor);
        } else {
          // Base layer with outline + shadow
          drawStyledTextSpan(text, cursorX, y, baseColor);
          // Smooth horizontal fill clip
          const sweepW = wWidth * pct;
          const clipX = style.karaokeDirection === 'rtl' ? cursorX + (wWidth - sweepW) : cursorX;
          ctx.save();
          ctx.beginPath();
          ctx.rect(clipX, y - lineHeightPx * 0.7, sweepW, lineHeightPx * 1.4);
          ctx.clip();
          ctx.fillStyle = style.karaokeHighlightColor;
          drawTrackedText(ctx, text, cursorX, y, letterSpacingPx, false);
          ctx.restore();
        }

        cursorX += wWidth + spaceW;
      });
    });
  } else {
    // Standard, <font color>, Typewriter, Line Karaoke, or Progressive Sweep Karaoke
    const defaultFill = useKaraokeLine
      ? karaoke.overallProgressPct > 0
        ? style.karaokeHighlightColor
        : style.karaokeBaseColor
      : useKaraokeProgressive
        ? style.karaokeBaseColor
        : hexToRgba(style.fontColor, 1);

    wrappedLines.forEach((line, lineIdx) => {
      const y = boxTop + padY + lineHeightPx * (lineIdx + 0.5);
      const startX = getLineStartX(line.width);
      let cursorX = startX;

      if (useKaraokeLine && karaoke.overallProgressPct > 0) {
        drawStyledTextSpan(line.plainText, startX, y, style.karaokeHighlightColor);
      } else {
        for (const seg of line.segments) {
          const color = seg.color ?? defaultFill;
          drawStyledTextSpan(seg.text, cursorX, y, color);
          cursorX += measureTrackedText(ctx, seg.text, letterSpacingPx);
        }
      }

      if (useKaraokeProgressive && karaoke.overallProgressPct > 0) {
        const sweepW = line.width * (karaoke.overallProgressPct / 100);
        const clipX =
          style.karaokeDirection === 'rtl' ? startX + (line.width - sweepW) : startX;
        ctx.save();
        ctx.beginPath();
        ctx.rect(clipX, y - lineHeightPx * 0.7, sweepW, lineHeightPx * 1.4);
        ctx.clip();
        ctx.fillStyle = style.karaokeHighlightColor;
        drawTrackedText(ctx, line.plainText, startX, y, letterSpacingPx, false);
        ctx.restore();
      }
    });
  }

  ctx.restore();
}

/**
 * Layer 10: Renders top graphic overlays (`badge`, `frame`, `neon-line`) at export scale.
 */
function renderOverlaysToContext(
  ctx: CanvasRenderingContext2D,
  overlays: EvaluatedOverlayLayer[],
  viewport: ExportStageViewport,
): void {
  const scaleRatio = viewport.stageW / 720;

  for (const ov of overlays) {
    const cx = viewport.stageX + (ov.x / 100) * viewport.stageW;
    const cy = viewport.stageY + (ov.y / 100) * viewport.stageH;

    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, ov.opacity));
    ctx.translate(Math.round(cx), Math.round(cy));
    if (ov.rotation !== 0) ctx.rotate((ov.rotation * Math.PI) / 180);
    ctx.scale(ov.scale, ov.scale);

    if (ov.config.shape === 'frame') {
      const fw = Math.round(192 * scaleRatio);
      const fh = Math.round(96 * scaleRatio);
      ctx.strokeStyle = ov.config.color;
      ctx.lineWidth = Math.max(2, Math.round(2 * scaleRatio));
      ctx.shadowColor = ov.config.color;
      ctx.shadowBlur = Math.round(12 * scaleRatio);
      ctx.strokeRect(-fw / 2, -fh / 2, fw, fh);
    } else if (ov.config.shape === 'neon-line') {
      const lw = Math.round(192 * scaleRatio);
      const lh = Math.max(3, Math.round(4 * scaleRatio));
      ctx.fillStyle = ov.config.color;
      ctx.shadowColor = ov.config.color;
      ctx.shadowBlur = Math.round(10 * scaleRatio);
      drawRoundedRectPath(ctx, -lw / 2, -lh / 2, lw, lh, lh / 2);
      ctx.fill();
    } else if (ov.config.shape === 'top-title') {
      const fontSize = Math.max(13, Math.round(20 * scaleRatio));
      ctx.font = `800 ${fontSize}px "Montserrat", "Inter", system-ui, sans-serif`;
      const maxTextW = viewport.stageW * 0.84;
      const textW = Math.min(maxTextW, ctx.measureText(ov.config.label).width);
      const padX = Math.round(20 * scaleRatio);
      const padY = Math.round(8 * scaleRatio);
      const bw = Math.round(textW + padX * 2);
      const bh = Math.round(fontSize + padY * 2);

      ctx.fillStyle = ov.config.backgroundColor || 'rgba(7, 11, 20, 0.72)';
      drawRoundedRectPath(ctx, -bw / 2, -bh / 2, bw, bh, Math.round(10 * scaleRatio));
      ctx.fill();

      ctx.strokeStyle = 'rgba(148, 163, 184, 0.36)';
      ctx.lineWidth = Math.max(1, Math.round(1.4 * scaleRatio));
      ctx.stroke();

      const accentW = Math.min(bw * 0.45, Math.max(32, textW * 0.42));
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(-accentW / 2, bh / 2 - Math.max(2, 2.5 * scaleRatio), accentW, Math.max(2, 2.5 * scaleRatio));

      ctx.fillStyle = ov.config.color || '#f8fafc';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.shadowColor = 'rgba(0, 0, 0, 0.85)';
      ctx.shadowBlur = Math.max(3, Math.round(6 * scaleRatio));
      ctx.fillText(ov.config.label, 0, 0, maxTextW);
    } else {
      // 'badge'
      const fontSize = Math.max(10, Math.round(11 * scaleRatio));
      ctx.font = `700 ${fontSize}px "Silkscreen", monospace`;
      const textW = ctx.measureText(ov.config.label).width;
      const padX = Math.round(14 * scaleRatio);
      const padY = Math.round(6 * scaleRatio);
      const bw = Math.round(textW + padX * 2);
      const bh = Math.round(fontSize + padY * 2);

      ctx.fillStyle = ov.config.backgroundColor || '#0f172a';
      drawRoundedRectPath(ctx, -bw / 2, -bh / 2, bw, bh, Math.round(4 * scaleRatio));
      ctx.fill();

      ctx.strokeStyle = ov.config.color;
      ctx.lineWidth = Math.max(2, Math.round(2 * scaleRatio));
      ctx.stroke();

      ctx.fillStyle = ov.config.color;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(ov.config.label, 0, Math.round(scaleRatio * 0.5));
    }

    ctx.restore();
  }
}

/**
 * Central Stage 6 conceptual function: `renderFrameAtTime(timeSec, renderContext)`
 * Deterministically reconstructs all 10 layers of the Studio Timeline at exact timestamp `timeSec`
 * onto `renderContext.canvas` without touching the live preview UI.
 */
export function renderFrameAtTime(
  timeSec: number,
  renderContext: RenderFrameAtTimeContext,
): EvaluatedTimelineFrame {
  const {
    canvas,
    ctx,
    sceneScratchCanvas,
    sceneScratchCtx,
    fxScratchCanvas,
    fxScratchCtx,
    envEngine,
    snapshot,
    subtitleMap,
    options,
  } = renderContext;

  const outW = Math.max(16, Math.round(options.width));
  const outH = Math.max(16, Math.round(options.height));
  if (canvas.width !== outW || canvas.height !== outH) {
    canvas.width = outW;
    canvas.height = outH;
  }

  const viewport = computeExportStageViewport(
    outW,
    outH,
    snapshot.sourceAspectRatio,
    options.framingMode,
  );

  // Evaluate deterministic 8-layer timeline state at exact timeSec
  const evaluated = evaluateTimelineAtTime(snapshot.timeline, timeSec, subtitleMap);
  const audioEnergy = sampleAudioEnergyAtTime(timeSec, options.audioEnvelope);

  // Compute deterministic particle deltaSec
  const nominalDt = 1 / Math.max(1, options.fps);
  let stepDt = nominalDt;
  if (renderContext.lastTimeSec !== null) {
    const diff = timeSec - renderContext.lastTimeSec;
    if (diff > 0 && diff <= 0.25) {
      stepDt = diff;
    } else {
      // Non-sequential jump (e.g. review checkpoint preview): warm up particles deterministically
      stepDt = nominalDt;
    }
  }
  renderContext.lastTimeSec = timeSec;

  // 0. Solid dark canvas base (never transparent in exported MP4!)
  ctx.save();
  ctx.fillStyle = '#070b14';
  ctx.fillRect(0, 0, outW, outH);

  // Clip to viewport when using 'fit' / 'preserve' letterboxing
  if (options.framingMode === 'fit' || options.framingMode === 'preserve') {
    ctx.beginPath();
    ctx.rect(viewport.stageX, viewport.stageY, viewport.stageW, viewport.stageH);
    ctx.clip();
    ctx.fillStyle = '#0b1020';
    ctx.fillRect(viewport.stageX, viewport.stageY, viewport.stageW, viewport.stageH);
  }

  // Layers 1..4: Scenario (Sky, Far, Mid, Foreground + Lighting + Parallax + Transitions)
  if (evaluated.activeScene) {
    // If crossfade/dissolve/slide entrance is active, draw outgoing scenario behind incoming
    const outgoingScene = findOutgoingSceneForBlend(snapshot, evaluated.activeScene, timeSec);
    if (outgoingScene) {
      renderScenarioToContext(
        ctx,
        sceneScratchCanvas,
        sceneScratchCtx,
        snapshot,
        outgoingScene,
        viewport.bgX,
        viewport.bgY,
        viewport.bgW,
        viewport.bgH,
        timeSec,
        options.pixelScalingMode,
      );
    }

    renderScenarioToContext(
      ctx,
      sceneScratchCanvas,
      sceneScratchCtx,
      snapshot,
      evaluated.activeScene,
      viewport.bgX,
      viewport.bgY,
      viewport.bgW,
      viewport.bgH,
      timeSec,
      options.pixelScalingMode,
    );
  }

  // Prepare deterministic particle/musical effects canvas (full resolution when smooth vector effects are present)
  const hasSmoothEffects = evaluated.activeEffects.some((e) => isSmoothVectorEffect(e.type));
  const fxScale = hasSmoothEffects ? 1 : Math.min(1, 720 / Math.max(1, viewport.stageW, viewport.stageH));
  const fxW = Math.max(64, Math.round(viewport.stageW * fxScale));
  const fxH = Math.max(64, Math.round(viewport.stageH * fxScale));
  if (fxScratchCanvas.width !== fxW || fxScratchCanvas.height !== fxH) {
    fxScratchCanvas.width = fxW;
    fxScratchCanvas.height = fxH;
  }
  const activeEffectIds = new Set(evaluated.activeEffects.map((e) => e.id));
  envEngine.pruneMissing(activeEffectIds);

  // Layer 5: Environmental & Ambient Effects BEHIND characters
  if (evaluated.activeEffects.some((e) => e.placement === 'behind-characters')) {
    envEngine.stepAndRender(
      fxScratchCtx,
      fxW,
      fxH,
      evaluated.activeEffects,
      'behind-characters',
      'high',
      stepDt,
      timeSec,
      audioEnergy,
    );
    ctx.save();
    ctx.imageSmoothingEnabled = hasSmoothEffects || options.pixelScalingMode === 'bilinear';
    if (ctx.imageSmoothingEnabled) ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(fxScratchCanvas, viewport.stageX, viewport.stageY, viewport.stageW, viewport.stageH);
    ctx.restore();
  }

  // Layer 6: Stage 3 Animated Pixel-Art Characters
  renderCharactersToContext(
    ctx,
    snapshot,
    evaluated,
    viewport,
    timeSec,
    options.pixelScalingMode,
    audioEnergy,
  );

  // Layer 7: Environmental & Ambient Effects IN FRONT of characters (behind subtitles)
  if (evaluated.activeEffects.some((e) => e.placement === 'front-characters')) {
    envEngine.stepAndRender(
      fxScratchCtx,
      fxW,
      fxH,
      evaluated.activeEffects,
      'front-characters',
      'high',
      stepDt,
      timeSec,
      audioEnergy,
    );
    ctx.save();
    ctx.imageSmoothingEnabled = hasSmoothEffects || options.pixelScalingMode === 'bilinear';
    if (ctx.imageSmoothingEnabled) ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(fxScratchCanvas, viewport.stageX, viewport.stageY, viewport.stageW, viewport.stageH);
    ctx.restore();
  }

  // Layer 8: Scene transition visual curtain / flash overlay (fade-black / fade-from-black / flash)
  if (
    evaluated.activeScene?.transition.overlayColor &&
    evaluated.activeScene.transition.overlayOpacity > 0.01
  ) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, evaluated.activeScene.transition.overlayOpacity));
    ctx.fillStyle = evaluated.activeScene.transition.overlayColor;
    ctx.fillRect(0, 0, outW, outH);
    ctx.restore();
  }

  // Layer 9: Stage 2 Styled, Animated & Karaoke Subtitles (including <font color>)
  if (evaluated.activeSubtitle) {
    renderSubtitleToContext(
      ctx,
      evaluated.activeSubtitle.block,
      snapshot.globalSubtitleStyle,
      evaluated.activeSubtitle.opacity,
      timeSec,
      viewport,
    );
  }

  // Layer 10: Top Graphic Overlays (badges, frames, neon lines)
  if (evaluated.activeOverlays.length > 0) {
    renderOverlaysToContext(ctx, evaluated.activeOverlays, viewport);
  }

  ctx.restore();
  return evaluated;
}

/**
 * Reusable offscreen video renderer that owns a fixed-size canvas pool (no per-frame GC churn)
 * and cleanly releases GPU/Canvas memory on `dispose()`.
 */
export class OfflineVideoRenderer {
  private context: RenderFrameAtTimeContext;

  constructor(snapshot: ExportCompositionSnapshot, options: FrameRenderOptions) {
    const canvas = document.createElement('canvas');
    canvas.width = options.width;
    canvas.height = options.height;
    const ctx = canvas.getContext('2d', {
      alpha: false,
      willReadFrequently: Boolean(options.willReadFrequently),
    });
    if (!ctx) {
      throw new Error('No se pudo inicializar el contexto Canvas 2D para el renderizado.');
    }

    const sceneScratchCanvas = document.createElement('canvas');
    sceneScratchCanvas.width = options.width;
    sceneScratchCanvas.height = options.height;
    const sceneScratchCtx = sceneScratchCanvas.getContext('2d');
    if (!sceneScratchCtx) {
      throw new Error('No se pudo inicializar el búfer auxiliar de escenarios.');
    }

    const fxScratchCanvas = document.createElement('canvas');
    fxScratchCanvas.width = options.width;
    fxScratchCanvas.height = options.height;
    const fxScratchCtx = fxScratchCanvas.getContext('2d');
    if (!fxScratchCtx) {
      throw new Error('No se pudo inicializar el búfer auxiliar de efectos.');
    }

    const subtitleMap = new Map<string, SubtitleBlock>();
    for (const block of snapshot.subtitles) {
      subtitleMap.set(block.id, block);
    }

    this.context = {
      canvas,
      ctx,
      sceneScratchCanvas,
      sceneScratchCtx,
      fxScratchCanvas,
      fxScratchCtx,
      envEngine: new EnvironmentEngine(),
      snapshot,
      subtitleMap,
      options,
      lastTimeSec: null,
    };
  }

  public getCanvas(): HTMLCanvasElement {
    return this.context.canvas;
  }

  public renderAt(timeSec: number): EvaluatedTimelineFrame {
    return renderFrameAtTime(timeSec, this.context);
  }

  /**
   * Renders a single preview frame directly into a visible review canvas (for Pre-Export Preview).
   */
  public renderPreviewTo(targetCanvas: HTMLCanvasElement, timeSec: number): EvaluatedTimelineFrame {
    // Advance a couple of tiny steps so particle effects look naturally distributed at arbitrary jump times
    const step = 1 / Math.max(1, this.context.options.fps);
    this.context.lastTimeSec = Math.max(0, timeSec - step * 3);
    this.renderAt(Math.max(0, timeSec - step * 2));
    this.renderAt(Math.max(0, timeSec - step));
    const evaluated = this.renderAt(timeSec);

    const tCtx = targetCanvas.getContext('2d');
    if (tCtx) {
      tCtx.clearRect(0, 0, targetCanvas.width, targetCanvas.height);
      tCtx.imageSmoothingEnabled = this.context.options.pixelScalingMode === 'bilinear';
      tCtx.drawImage(this.context.canvas, 0, 0, targetCanvas.width, targetCanvas.height);
    }
    return evaluated;
  }

  public dispose(): void {
    // Reclaim backing store memory immediately
    this.context.canvas.width = 1;
    this.context.canvas.height = 1;
    this.context.sceneScratchCanvas.width = 1;
    this.context.sceneScratchCanvas.height = 1;
    this.context.fxScratchCanvas.width = 1;
    this.context.fxScratchCanvas.height = 1;
  }
}
