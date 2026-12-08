import { useEffect, useMemo, useRef } from 'react';
import { EnvironmentEngine } from '../../engines/EnvironmentEngine';
import {
  computeLightingVisual,
  type LightingTransitionOverlayState,
} from '../../engines/LightingEngine';
import { isSmoothVectorEffect } from '../../engines/ParticleEngine';
import { SceneEngine } from '../../engines/SceneEngine';
import type { TransitionStyleOutput } from '../../engines/SceneTransitionEngine';
import { getDemoLayerAssetKey, isHdDemoScene } from '../../services/demoScenarios';
import { getAudioEngine } from '../../services/audioService';
import type { LightingVariantId } from '../../types/lighting';
import type { ActiveSceneComposition, SceneLibraryItem } from '../../types/scene';
import type { SceneLayerItem } from '../../types/sceneLayer';

interface ScenePreviewLayerProps {
  composition: ActiveSceneComposition;
  library: SceneLibraryItem[];
  /** Temporary previewing scene from library (takes precedence visually without overwriting selection) */
  previewingSceneId: string | null;
  /** Resolved scene ID from SceneTransitionEngine (synchronized to audio timeline) */
  resolvedSceneId: string | null;
  /** Resolved variant from SceneTransitionEngine */
  resolvedVariant: LightingVariantId;
  /** Transition CSS transform/opacity/overlay from SceneTransitionEngine */
  transitionVisual: TransitionStyleOutput;
  /** Variant lighting transition overlay */
  lightingTransitionOverlay: LightingTransitionOverlayState;
  assetSources: Record<string, HTMLCanvasElement | HTMLImageElement>;
  stageWidthPx: number;
  stageHeightPx: number;
  isAudioPlaying: boolean;
  /** Optional pause flag when covered by a full-screen modal (e.g. Video Export) to free CPU/GPU */
  suspended?: boolean;
}

/**
 * Composes Stage 4 layers inside PreviewStage without interfering with Stage 3 characters or Stage 2 subtitles:
 * - z-[5]: PixiJS layered pixel-art background + lighting grading + variant/scene transition overlays
 * - z-[12]: Environmental particle effects BEHIND Stage 3 characters
 * - z-[19]: Environmental particle effects IN FRONT of Stage 3 characters (strictly behind Stage 2 subtitles at z-20)
 */
export function ScenePreviewLayer({
  composition,
  library,
  previewingSceneId,
  resolvedSceneId,
  resolvedVariant,
  transitionVisual,
  lightingTransitionOverlay,
  assetSources,
  stageWidthPx,
  stageHeightPx,
  isAudioPlaying,
  suspended = false,
}: ScenePreviewLayerProps) {
  const sceneMountRef = useRef<HTMLDivElement | null>(null);
  const behindFxCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const frontFxCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const sceneEngineRef = useRef<SceneEngine | null>(null);
  const envEngineRef = useRef<EnvironmentEngine | null>(null);

  const effectiveSceneId = previewingSceneId ?? resolvedSceneId;
  const activeSceneItem = useMemo(
    () => (effectiveSceneId ? library.find((s) => s.id === effectiveSceneId) ?? null : null),
    [effectiveSceneId, library],
  );

  // Determine active layer list (custom-edited layers when displaying primary selected scene, or library layers when previewing/transitioning)
  const effectiveLayers: SceneLayerItem[] = useMemo(() => {
    if (!activeSceneItem) return [];
    const isUsingPrimary =
      !previewingSceneId &&
      activeSceneItem.id === composition.sceneId &&
      resolvedVariant === composition.lighting.variant &&
      composition.layers.length > 0;

    if (isUsingPrimary) {
      return composition.layers;
    }

    const targetVariant = previewingSceneId ? activeSceneItem.defaultVariant : resolvedVariant;
    const isHd = isHdDemoScene(activeSceneItem);
    return activeSceneItem.layers.map((l) => ({
      ...l,
      assetKey:
        activeSceneItem.isDemo && !isHd
          ? getDemoLayerAssetKey(activeSceneItem.id, targetVariant, l.role)
          : l.assetKey,
    }));
  }, [
    activeSceneItem,
    composition.layers,
    composition.lighting.variant,
    composition.sceneId,
    previewingSceneId,
    resolvedVariant,
  ]);

  const hasDedicatedVariantArt = useMemo(() => {
    if (!activeSceneItem) return false;
    const match = activeSceneItem.variants.find((v) => v.id === resolvedVariant);
    return Boolean(match?.hasDedicatedArt);
  }, [activeSceneItem, resolvedVariant]);

  const lightingVisual = useMemo(
    () =>
      computeLightingVisual(
        {
          ...composition.lighting,
          variant: previewingSceneId
            ? (activeSceneItem?.defaultVariant ?? composition.lighting.variant)
            : resolvedVariant,
        },
        hasDedicatedVariantArt,
      ),
    [
      activeSceneItem?.defaultVariant,
      composition.lighting,
      hasDedicatedVariantArt,
      previewingSceneId,
      resolvedVariant,
    ],
  );

  const latestRef = useRef({
    effectiveLayers,
    composition,
    activeSceneItem,
    stageWidthPx,
    stageHeightPx,
    isAudioPlaying,
    suspended,
  });
  latestRef.current = {
    effectiveLayers,
    composition,
    activeSceneItem,
    stageWidthPx,
    stageHeightPx,
    isAudioPlaying,
    suspended,
  };

  // Mount PixiJS SceneEngine and EnvironmentEngine once
  useEffect(() => {
    const mountEl = sceneMountRef.current;
    if (!mountEl) return;

    const engine = new SceneEngine(mountEl);
    const envEngine = new EnvironmentEngine();
    sceneEngineRef.current = engine;
    envEngineRef.current = envEngine;

    void engine.init(stageWidthPx || 720, stageHeightPx || 405);

    let rafId = 0;
    let suspendTimerId = 0;
    let disposed = false;
    let lastPerf = performance.now();
    let elapsedSec = 0;
    const audioEngine = getAudioEngine();

    const tick = (now: number) => {
      if (disposed) return;
      const dtSec = Math.max(0, Math.min(0.08, (now - lastPerf) / 1000));
      lastPerf = now;

      const {
        effectiveLayers: curLayers,
        composition: curComp,
        activeSceneItem: curScene,
        stageWidthPx: curW,
        stageHeightPx: curH,
        isAudioPlaying: playing,
        suspended: isSuspended,
      } = latestRef.current;

      if (isSuspended) {
        suspendTimerId = window.setTimeout(() => {
          if (!disposed) {
            lastPerf = performance.now();
            rafId = requestAnimationFrame(tick);
          }
        }, 200);
        return;
      }

      if (curComp.animation.enabled || curComp.parallax.enabled || curComp.effects.some((e) => e.enabled)) {
        elapsedSec += dtSec;
      }

      // Render layered pixel-art background via PixiJS SceneEngine
      engine.render({
        layers: curLayers,
        parallax: curComp.parallax,
        animation: curComp.animation,
        timeSec: elapsedSec,
        demoThemeKey: curScene?.demoThemeKey,
      });

      // Compute audio pulse & live frequency/waveform buffers from shared Web Audio analyser when playing
      let audioPulse = 0;
      let audioBuffers: { frequency?: Uint8Array | null; timeDomain?: Uint8Array | null } | null = null;
      if (playing) {
        const buffers = audioEngine.getAudioAnalysisBuffers();
        if (buffers) {
          audioBuffers = { frequency: buffers.frequency, timeDomain: buffers.timeDomain };
          if (buffers.frequency && buffers.frequency.length > 8) {
            let sum = 0;
            for (let i = 0; i < 12; i += 1) sum += buffers.frequency[i];
            audioPulse = Math.min(1, sum / (12 * 255));
          }
        }
      }

      // Step & render ambient effects split behind vs front of characters
      const activeIds = new Set(curComp.effects.map((e) => e.id));
      envEngine.pruneMissing(activeIds);

      const w = Math.max(64, Math.round(curW || 720));
      const h = Math.max(64, Math.round(curH || 405));

      const behindCanvas = behindFxCanvasRef.current;
      if (behindCanvas) {
        if (behindCanvas.width !== w || behindCanvas.height !== h) {
          behindCanvas.width = w;
          behindCanvas.height = h;
        }
        const ctx = behindCanvas.getContext('2d');
        if (ctx) {
          envEngine.stepAndRender(
            ctx,
            w,
            h,
            curComp.effects,
            'behind-characters',
            curComp.quality,
            dtSec,
            elapsedSec,
            audioPulse,
            audioBuffers,
          );
        }
      }

      const frontCanvas = frontFxCanvasRef.current;
      if (frontCanvas) {
        if (frontCanvas.width !== w || frontCanvas.height !== h) {
          frontCanvas.width = w;
          frontCanvas.height = h;
        }
        const ctx = frontCanvas.getContext('2d');
        if (ctx) {
          envEngine.stepAndRender(
            ctx,
            w,
            h,
            curComp.effects,
            'front-characters',
            curComp.quality,
            dtSec,
            elapsedSec,
            audioPulse,
            audioBuffers,
          );
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      window.clearTimeout(suspendTimerId);
      engine.destroy();
      sceneEngineRef.current = null;
      envEngineRef.current = null;
    };
    // Mount once; resize & assets sync via dedicated effects below
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Resize PixiJS SceneEngine cleanly
  useEffect(() => {
    if (stageWidthPx > 0 && stageHeightPx > 0) {
      sceneEngineRef.current?.resize(stageWidthPx, stageHeightPx);
    }
  }, [stageWidthPx, stageHeightPx]);

  // Register newly decoded demo/custom layer assets
  useEffect(() => {
    const engine = sceneEngineRef.current;
    if (!engine) return;
    for (const [key, src] of Object.entries(assetSources)) {
      engine.registerAsset(key, src);
    }
  }, [assetSources]);

  const combinedFilter = lightingTransitionOverlay.active
    ? `${lightingVisual.cssFilter} brightness(${lightingTransitionOverlay.brightnessBoost.toFixed(2)})`
    : lightingVisual.cssFilter;

  return (
    <>
      {/* Layer 1..4: PixiJS Layered Pixel-Art Scenario + Lighting & Scene Transitions (z-[5]) */}
      <div
        data-stage-layer="scenario-background-active"
        data-scene-id={activeSceneItem?.id ?? 'none'}
        data-scene-variant={resolvedVariant}
        data-parallax-enabled={composition.parallax.enabled ? 'true' : 'false'}
        className="pointer-events-none absolute inset-0 z-[5] overflow-hidden"
        style={{
          opacity: transitionVisual.opacity,
          transform: transitionVisual.transform,
          filter: activeSceneItem ? combinedFilter : undefined,
        }}
      >
        <div ref={sceneMountRef} className="h-full w-full" />

        {/* Environmental Temperature Wash */}
        {activeSceneItem && lightingVisual.temperatureOverlayRgba && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{
              backgroundColor: lightingVisual.temperatureOverlayRgba,
              mixBlendMode: 'soft-light',
            }}
          />
        )}

        {/* Ambient Tint Wash */}
        {activeSceneItem && lightingVisual.tintAlpha > 0.01 && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{
              backgroundColor: lightingVisual.tintColor,
              opacity: lightingVisual.tintAlpha,
              mixBlendMode: 'multiply',
            }}
          />
        )}

        {/* Scene Darkening / Vignette */}
        {activeSceneItem && lightingVisual.darkeningAlpha > 0.01 && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{
              background: `radial-gradient(circle at 50% 45%, rgba(4, 7, 15, ${(lightingVisual.darkeningAlpha * 0.45).toFixed(3)}) 0%, rgba(2, 5, 12, ${lightingVisual.darkeningAlpha.toFixed(3)}) 100%)`,
            }}
          />
        )}
      </div>

      {/* Lighting Variant Transition Overlay (z-[8]) */}
      {lightingTransitionOverlay.active && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-[8]"
          style={{
            backgroundColor: lightingTransitionOverlay.overlayColor,
            opacity: lightingTransitionOverlay.overlayOpacity,
          }}
        />
      )}

      {/* Scene Timed Transition Overlay (fade-black / fade-color) (z-[9]) */}
      {transitionVisual.overlayColor && transitionVisual.overlayOpacity > 0.01 && (
        <div
          aria-hidden="true"
          data-testid="scene-transition-overlay"
          className="pointer-events-none absolute inset-0 z-[9]"
          style={{
            backgroundColor: transitionVisual.overlayColor,
            opacity: transitionVisual.overlayOpacity,
          }}
        />
      )}

      {/* Optional Character Framing Safety Zone Guide (z-[11]) */}
      {composition.showCharacterSafeZone && (
        <div
          aria-hidden="true"
          data-testid="character-safe-zone-guide"
          className="pointer-events-none absolute inset-x-[12%] top-[18%] bottom-[22%] z-[11] rounded border border-dashed border-[#4ade80]/60 bg-[#22c55e]/5"
        >
          <span className="absolute top-1 left-2 rounded bg-[#0d1321]/90 px-1.5 py-0.5 font-mono-tabular text-[10px] text-[#4ade80]">
            Zona segura de personajes
          </span>
        </div>
      )}

      {/* Layer 6A: Environmental & Musical Effects BEHIND Characters (z-[12]) */}
      <canvas
        ref={behindFxCanvasRef}
        data-testid="env-effects-canvas-behind"
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-[12] h-full w-full"
        style={{
          imageRendering: composition.effects.some(
            (e) => e.enabled && e.placement === 'behind-characters' && isSmoothVectorEffect(e.type),
          )
            ? 'auto'
            : 'pixelated',
        }}
      />

      {/* Layer 6B: Environmental & Musical Effects IN FRONT OF Characters, behind Subtitles (z-[19]) */}
      <canvas
        ref={frontFxCanvasRef}
        data-testid="env-effects-canvas-front"
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-[19] h-full w-full"
        style={{
          imageRendering: composition.effects.some(
            (e) => e.enabled && e.placement === 'front-characters' && isSmoothVectorEffect(e.type),
          )
            ? 'auto'
            : 'pixelated',
        }}
      />

      {/* Previewing-from-library badge */}
      {previewingSceneId && activeSceneItem && (
        <div
          data-testid="scene-preview-banner"
          className="pointer-events-none absolute bottom-2.5 left-1/2 z-[29] -translate-x-1/2 rounded border border-[#38bdf8]/70 bg-[#0d1321]/95 px-2.5 py-0.5 text-[11px] font-medium text-[#7dd3fc]"
        >
          Vista previa: {activeSceneItem.name} (pulsa &ldquo;Utilizar&rdquo; para aplicar)
        </div>
      )}
    </>
  );
}
