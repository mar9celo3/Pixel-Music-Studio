import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Maximize,
  Minimize,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Square,
  StepBack,
  StepForward,
} from 'lucide-react';
import { CharacterPreviewLayer } from '../CharacterPreview/CharacterPreviewLayer';
import { SubtitleStageOverlay } from '../Preview/SubtitleStageOverlay';
import { ScenePreviewLayer } from '../ScenePreview/ScenePreviewLayer';
import { DEFAULT_LIGHTING_SETTINGS } from '../../engines/LightingEngine';
import { DEFAULT_PARALLAX_SETTINGS } from '../../engines/ParallaxEngine';
import type { SceneRenderCharacterInput } from '../../engines/CharacterSceneEngine';
import type { EvaluatedTimelineFrame } from '../../engines/TimelineCompositionEngine';
import { useAnimation } from '../../hooks/useAnimation';
import { DEFAULT_SCENE_ANIMATION_SETTINGS } from '../../services/sceneService';
import { resolveEffectiveStyle } from '../../services/subtitleStyleService';
import type { RenderQualityLevel } from '../../types/environmentEffect';
import type { ActiveSceneComposition, SceneLibraryItem } from '../../types/scene';
import type { CharacterLibraryItem, SpritesheetMetadata } from '../../types/spritesheet';
import type { PreviewAspectRatio, SubtitleStyle } from '../../types/style';

interface TimelinePreviewMonitorProps {
  evaluatedFrame: EvaluatedTimelineFrame;
  playheadSec: number;
  durationSec: number;
  isPlaying: boolean;
  aspectRatio: PreviewAspectRatio;
  previewResolution: RenderQualityLevel;
  globalSubtitleStyle: SubtitleStyle;
  sceneLibrary: SceneLibraryItem[];
  sceneAssetSources: Record<string, HTMLCanvasElement | HTMLImageElement>;
  characterLibrary: CharacterLibraryItem[];
  characterAssetSources: Record<
    string,
    { source: HTMLCanvasElement | HTMLImageElement; meta: SpritesheetMetadata }
  >;
  onChangeAspectRatio: (ratio: PreviewAspectRatio) => void;
  onChangePreviewResolution: (res: RenderQualityLevel) => void;
  onTogglePlayPause: () => void;
  onStop: () => void;
  onJumpStart: () => void;
  onJumpEnd: () => void;
  onStepFrame: (dir: -1 | 1) => void;
  onJumpAdjacentClip: (dir: -1 | 1) => void;
  suspended?: boolean;
}

function formatTimecode(sec: number): string {
  const safe = Math.max(0, Number.isFinite(sec) ? sec : 0);
  const mins = Math.floor(safe / 60);
  const rem = safe % 60;
  const whole = Math.floor(rem);
  const tenths = Math.floor((rem - whole) * 10);
  return `${String(mins).padStart(2, '0')}:${String(whole).padStart(2, '0')}.${tenths}`;
}

const NOOP = () => {};

export function TimelinePreviewMonitor({
  evaluatedFrame,
  playheadSec,
  durationSec,
  isPlaying,
  aspectRatio,
  previewResolution,
  globalSubtitleStyle,
  sceneLibrary,
  sceneAssetSources,
  characterLibrary,
  characterAssetSources,
  onChangeAspectRatio,
  onChangePreviewResolution,
  onTogglePlayPause,
  onStop,
  onJumpStart,
  onJumpEnd,
  onStepFrame,
  onJumpAdjacentClip,
  suspended = false,
}: TimelinePreviewMonitorProps) {
  const monitorContainerRef = useRef<HTMLDivElement | null>(null);
  const stageCanvasRef = useRef<HTMLDivElement | null>(null);
  const [stageSize, setStageSize] = useState({ width: 640, height: 360 });
  const [monitorZoom, setMonitorZoom] = useState<'fit' | '75' | '100'>('fit');
  const [isFullscreen, setIsFullscreen] = useState(false);

  const suspendedRef = useRef(suspended);
  suspendedRef.current = suspended;

  const charSinkRef = useRef<(inputs: SceneRenderCharacterInput[]) => void>(() => {});
  const registerCharSink = useCallback((sink: (inputs: SceneRenderCharacterInput[]) => void) => {
    charSinkRef.current = sink;
  }, []);
  const handleRenderChars = useCallback((inputs: SceneRenderCharacterInput[]) => {
    if (suspendedRef.current) return;
    charSinkRef.current(inputs);
  }, []);

  // Reuse Stage 3 AnimationEngine cleanly so characters animate identically in Studio Timeline!
  useAnimation({
    characters: evaluatedFrame.activeCharacters,
    library: characterLibrary,
    timedActions: [],
    isAudioPlaying: isPlaying,
    currentTimeMs: Math.round(playheadSec * 1000),
    onRenderFrame: handleRenderChars,
    onSingleShotOverrideCompleted: NOOP,
  });

  // Track monitor stage dimensions for crisp PixiJS & subtitle scaling
  useEffect(() => {
    const el = stageCanvasRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (rect && rect.width > 0 && rect.height > 0) {
        setStageSize({ width: Math.round(rect.width), height: Math.round(rect.height) });
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const toggleFullscreen = useCallback(() => {
    const el = monitorContainerRef.current;
    if (!el) return;
    if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => {});
    } else {
      void el.requestFullscreen?.().catch(() => {});
    }
  }, []);

  // Build synthetic ActiveSceneComposition from deterministic evaluatedFrame for Stage 4 ScenePreviewLayer
  const syntheticSceneComp: ActiveSceneComposition = useMemo(
    () => ({
      sceneId: evaluatedFrame.activeScene?.sceneId ?? null,
      lighting: {
        ...DEFAULT_LIGHTING_SETTINGS,
        variant: evaluatedFrame.activeScene?.variant ?? 'day',
      },
      layers: [],
      effects: evaluatedFrame.activeEffects,
      parallax: {
        ...DEFAULT_PARALLAX_SETTINGS,
        enabled: evaluatedFrame.activeScene?.parallaxEnabled ?? true,
        intensity: evaluatedFrame.activeScene?.parallaxIntensity ?? 0.85,
      },
      animation: {
        ...DEFAULT_SCENE_ANIMATION_SETTINGS,
        enabled: evaluatedFrame.activeScene?.animationEnabled ?? true,
      },
      transitions: [],
      quality: previewResolution,
      showCharacterSafeZone: false,
    }),
    [evaluatedFrame.activeEffects, evaluatedFrame.activeScene, previewResolution],
  );

  const sceneTransitionVisual = useMemo(
    () => ({
      opacity: evaluatedFrame.activeScene?.opacity ?? 1,
      transform: evaluatedFrame.activeScene?.transition.transform ?? 'none',
      overlayColor: evaluatedFrame.activeScene?.transition.overlayColor ?? null,
      overlayOpacity: evaluatedFrame.activeScene?.transition.overlayOpacity ?? 0,
    }),
    [evaluatedFrame.activeScene],
  );

  const neutralLightingTransition = useMemo(
    () => ({
      active: false,
      overlayColor: '#000000',
      overlayOpacity: 0,
      brightnessBoost: 1,
    }),
    [],
  );

  const activeSubtitleStyle = useMemo(() => {
    if (!evaluatedFrame.activeSubtitle) return globalSubtitleStyle;
    const resolved = resolveEffectiveStyle(globalSubtitleStyle, evaluatedFrame.activeSubtitle.block);
    return {
      ...resolved,
      fontOpacity: resolved.fontOpacity * evaluatedFrame.activeSubtitle.opacity,
    };
  }, [evaluatedFrame.activeSubtitle, globalSubtitleStyle]);

  const aspectClass =
    aspectRatio === '9:16'
      ? 'aspect-[9/16] max-h-[340px]'
      : aspectRatio === '1:1'
        ? 'aspect-square max-h-[340px]'
        : 'aspect-video w-full max-w-[700px]';

  const zoomScale = monitorZoom === '75' ? 0.75 : 1;

  return (
    <section
      ref={monitorContainerRef}
      data-testid="timeline-preview-monitor"
      className="flex h-full flex-col overflow-hidden rounded-lg border border-[#233048] bg-[#0a0f1c]"
    >
      {/* Monitor Top Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1c263b] bg-[#0d1321] px-3 py-1.5">
        <div className="flex items-center gap-2">
          <span className="text-[11px] font-semibold tracking-wide text-[#eef3fb] uppercase">
            Monitor de composición
          </span>
          <span
            data-testid="monitor-active-scene-label"
            className="rounded border border-[#233048] bg-[#111827] px-1.5 py-0.5 text-[10px] text-[#c4b5fd]"
          >
            {evaluatedFrame.activeScene
              ? (sceneLibrary.find((s) => s.id === evaluatedFrame.activeScene?.sceneId)?.name ??
                evaluatedFrame.activeScene.sceneId)
              : 'Sin escenario'}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          {/* Aspect Ratio */}
          <div className="inline-flex rounded border border-[#233048] bg-[#111827] p-0.5">
            {(['16:9', '9:16', '1:1'] as PreviewAspectRatio[]).map((ratio) => (
              <button
                key={ratio}
                type="button"
                onClick={() => onChangeAspectRatio(ratio)}
                className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                  aspectRatio === ratio
                    ? 'bg-[#1e2c45] text-[#eef3fb]'
                    : 'text-[#8ea1be] hover:text-[#eef3fb]'
                }`}
              >
                {ratio}
              </button>
            ))}
          </div>

          {/* Preview Quality */}
          <select
            aria-label="Resolución de previsualización"
            value={previewResolution}
            onChange={(e) => onChangePreviewResolution(e.target.value as RenderQualityLevel)}
            data-testid="monitor-quality-select"
            className="rounded border border-[#233048] bg-[#111827] px-1.5 py-0.5 text-[10px] text-[#d8e3f4] focus:border-[#38bdf8] focus:outline-none"
          >
            <option value="low">Calidad: Baja</option>
            <option value="medium">Calidad: Media</option>
            <option value="high">Calidad: Alta</option>
          </select>

          {/* Monitor zoom */}
          <select
            aria-label="Zoom del monitor"
            value={monitorZoom}
            onChange={(e) => setMonitorZoom(e.target.value as 'fit' | '75' | '100')}
            className="hidden rounded border border-[#233048] bg-[#111827] px-1.5 py-0.5 text-[10px] text-[#d8e3f4] sm:inline-block"
          >
            <option value="fit">Ajustar</option>
            <option value="75">75%</option>
            <option value="100">100%</option>
          </select>

          <button
            type="button"
            onClick={toggleFullscreen}
            title={isFullscreen ? 'Salir de pantalla completa' : 'Pantalla completa'}
            className="rounded border border-[#233048] bg-[#111827] p-1 text-[#9fb0cb] hover:text-[#eef3fb]"
          >
            {isFullscreen ? (
              <Minimize className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <Maximize className="h-3.5 w-3.5" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {/* Central Composition Stage (Layers 1..8 strictly ordered) */}
      <div className="flex flex-1 items-center justify-center overflow-hidden bg-[#060911] p-2.5">
        <div
          ref={stageCanvasRef}
          data-testid="timeline-stage-canvas"
          data-active-characters={evaluatedFrame.activeCharacters.length}
          data-active-effects={evaluatedFrame.activeEffects.map((e) => e.type).join(',')}
          data-active-scene={evaluatedFrame.activeScene?.sceneId ?? 'none'}
          data-first-char-x={
            evaluatedFrame.activeCharacters[0]
              ? evaluatedFrame.activeCharacters[0].x.toFixed(1)
              : ''
          }
          data-transition-active={
            evaluatedFrame.activeScene?.transition.active
              ? evaluatedFrame.activeScene.transition.type
              : 'none'
          }
          className={`relative mx-auto overflow-hidden rounded-md border border-[#24324d] bg-[#0b1020] shadow-2xl ${aspectClass}`}
          style={{
            transform: zoomScale !== 1 ? `scale(${zoomScale})` : undefined,
            transformOrigin: 'center center',
          }}
        >
          {/* Subtle grid backdrop when no scene clip is active */}
          {!evaluatedFrame.activeScene && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 z-[1] flex items-center justify-center"
              style={{
                backgroundImage:
                  'radial-gradient(circle at 50% 45%, rgba(56,189,248,0.08), transparent 60%), linear-gradient(rgba(148,163,184,0.06) 1px, transparent 1px), linear-gradient(90deg, rgba(148,163,184,0.06) 1px, transparent 1px)',
                backgroundSize: '100% 100%, 24px 24px, 24px 24px',
              }}
            >
              {evaluatedFrame.activeCharacters.length === 0 &&
                evaluatedFrame.activeEffects.length === 0 &&
                evaluatedFrame.activeOverlays.length === 0 &&
                !evaluatedFrame.activeSubtitle && (
                  <span className="rounded border border-[#233048] bg-[#0d1321]/90 px-3 py-1.5 text-xs text-[#8ea1be]">
                    Agrega escenarios, personajes o pulsa &ldquo;Composición de prueba&rdquo;
                  </span>
                )}
            </div>
          )}

          {/* Layers 1..4 & Layer 6 (Background + Lighting + Transitions + Ambient Effects) */}
          <ScenePreviewLayer
            composition={syntheticSceneComp}
            library={sceneLibrary}
            previewingSceneId={null}
            resolvedSceneId={evaluatedFrame.activeScene?.sceneId ?? null}
            resolvedVariant={evaluatedFrame.activeScene?.variant ?? 'day'}
            transitionVisual={sceneTransitionVisual}
            lightingTransitionOverlay={neutralLightingTransition}
            assetSources={sceneAssetSources}
            stageWidthPx={stageSize.width}
            stageHeightPx={stageSize.height}
            isAudioPlaying={isPlaying}
            suspended={suspended}
          />

          {/* Layer 5: PixiJS Animated 2D Pixel-Art Characters */}
          <CharacterPreviewLayer
            characters={evaluatedFrame.activeCharacters}
            library={characterLibrary}
            selectedCharacterId={null}
            assetSources={characterAssetSources}
            stageWidthPx={stageSize.width}
            stageHeightPx={stageSize.height}
            onSelectCharacter={NOOP}
            onUpdateCharacter={NOOP}
            onRegisterRenderSink={registerCharSink}
          />

          {/* Layer 7: Stage 2 Synced Styled/Animated/Karaoke Subtitles */}
          {evaluatedFrame.activeSubtitle && (
            <SubtitleStageOverlay
              block={evaluatedFrame.activeSubtitle.block}
              style={activeSubtitleStyle}
              currentTimeMs={Math.round(playheadSec * 1000)}
              previewElapsedMs={null}
              stageWidthPx={stageSize.width}
              isDragging={false}
              onPointerDownDrag={NOOP}
              onPointerMoveDrag={NOOP}
              onPointerUpDrag={NOOP}
            />
          )}

          {/* Layer 8: Additional Visual Overlays */}
          {evaluatedFrame.activeOverlays.map((ov) => (
            <div
              key={ov.clipId}
              data-testid={`timeline-overlay-${ov.clipId}`}
              className="pointer-events-none absolute z-[28]"
              style={{
                left: `${ov.x}%`,
                top: `${ov.y}%`,
                opacity: ov.opacity,
                transform: `translate(-50%, -50%) scale(${ov.scale}) rotate(${ov.rotation}deg)`,
              }}
            >
              {ov.config.shape === 'frame' ? (
                <div
                  className="h-24 w-48 rounded-sm border-2"
                  style={{ borderColor: ov.config.color, boxShadow: `0 0 12px ${ov.config.color}` }}
                />
              ) : ov.config.shape === 'neon-line' ? (
                <div
                  className="h-1 w-48 rounded-full"
                  style={{ backgroundColor: ov.config.color, boxShadow: `0 0 10px ${ov.config.color}` }}
                />
              ) : ov.config.shape === 'top-title' ? (
                <div
                  className="rounded-lg border border-slate-400/35 px-4 py-1.5 text-center font-sans text-sm font-extrabold tracking-wide shadow-xl backdrop-blur-sm whitespace-nowrap"
                  style={{
                    backgroundColor: ov.config.backgroundColor || 'rgba(7, 11, 20, 0.72)',
                    color: ov.config.color || '#f8fafc',
                    borderBottom: '2px solid #38bdf8',
                    textShadow: '0 2px 6px rgba(0,0,0,0.85)',
                  }}
                >
                  {ov.config.label}
                </div>
              ) : (
                <div
                  className="rounded border-2 px-3 py-1 font-pixel text-[10px] tracking-wider shadow-lg"
                  style={{
                    borderColor: ov.config.color,
                    backgroundColor: ov.config.backgroundColor,
                    color: ov.config.color,
                  }}
                >
                  {ov.config.label}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Transport Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#1c263b] bg-[#0d1321] px-3 py-1.5">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onJumpStart}
            title="Ir al inicio (Inicio)"
            data-testid="monitor-jump-start"
            className="rounded p-1.5 text-[#9fb0cb] hover:bg-[#1a253b] hover:text-[#eef3fb]"
          >
            <SkipBack className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => onJumpAdjacentClip(-1)}
            title="Ir al clip anterior"
            data-testid="monitor-prev-clip"
            className="rounded p-1.5 text-[#9fb0cb] hover:bg-[#1a253b] hover:text-[#eef3fb]"
          >
            <StepBack className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => onStepFrame(-1)}
            title="Retroceder 1 fotograma (Flecha izq.)"
            className="rounded p-1 text-[#9fb0cb] hover:bg-[#1a253b] hover:text-[#eef3fb]"
          >
            <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={onTogglePlayPause}
            data-testid="monitor-play-pause"
            title={isPlaying ? 'Pausar (Espacio)' : 'Reproducir composición (Espacio)'}
            className="inline-flex items-center gap-1 rounded bg-[#22c55e] px-2.5 py-1 text-xs font-bold text-[#052e16] hover:bg-[#4ade80]"
          >
            {isPlaying ? (
              <Pause className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
            ) : (
              <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
            )}
            <span>{isPlaying ? 'Pausar' : 'Play'}</span>
          </button>

          <button
            type="button"
            onClick={onStop}
            title="Detener y volver al inicio"
            data-testid="monitor-stop"
            className="rounded p-1.5 text-[#9fb0cb] hover:bg-[#1a253b] hover:text-[#eef3fb]"
          >
            <Square className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => onStepFrame(1)}
            title="Avanzar 1 fotograma (Flecha der.)"
            className="rounded p-1 text-[#9fb0cb] hover:bg-[#1a253b] hover:text-[#eef3fb]"
          >
            <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => onJumpAdjacentClip(1)}
            title="Ir al siguiente clip"
            data-testid="monitor-next-clip"
            className="rounded p-1.5 text-[#9fb0cb] hover:bg-[#1a253b] hover:text-[#eef3fb]"
          >
            <StepForward className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={onJumpEnd}
            title="Ir al final (Fin)"
            data-testid="monitor-jump-end"
            className="rounded p-1.5 text-[#9fb0cb] hover:bg-[#1a253b] hover:text-[#eef3fb]"
          >
            <SkipForward className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>

        <div
          data-testid="monitor-timecode"
          className="font-mono-tabular text-xs font-semibold text-[#7dd3fc]"
        >
          {formatTimecode(playheadSec)}{' '}
          <span className="text-[#64748b]">/ {formatTimecode(durationSec)}</span>
        </div>
      </div>
    </section>
  );
}
