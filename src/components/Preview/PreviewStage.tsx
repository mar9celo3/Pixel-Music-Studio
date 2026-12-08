import { useEffect, useRef, useState } from 'react';
import { Grid2X2, Image as ImageIcon, MonitorPlay, Move, Users } from 'lucide-react';
import type { SceneRenderCharacterInput } from '../../engines/CharacterSceneEngine';
import type { LightingTransitionOverlayState } from '../../engines/LightingEngine';
import type { TransitionStyleOutput } from '../../engines/SceneTransitionEngine';
import { formatAudioTime } from '../../services/audioService';
import { clampSubtitlePosition } from '../../services/subtitleStyleService';
import type { PlaybackStatus } from '../../types/audio';
import type { StageCharacterInstance } from '../../types/character';
import type { LightingVariantId } from '../../types/lighting';
import type { ActiveSceneComposition, SceneLibraryItem } from '../../types/scene';
import type { CharacterLibraryItem, SpritesheetMetadata } from '../../types/spritesheet';
import type { PreviewAspectRatio, SubtitleScopeMode, SubtitleStyle } from '../../types/style';
import type { SubtitleBlock } from '../../types/subtitle';
import { CharacterPreviewLayer } from '../CharacterPreview/CharacterPreviewLayer';
import { ScenePreviewLayer } from '../ScenePreview/ScenePreviewLayer';
import { SubtitleStageOverlay } from './SubtitleStageOverlay';

interface PreviewStageProps {
  hasAudio: boolean;
  hasSubtitles: boolean;
  activeSubtitle: SubtitleBlock | null;
  effectiveStyle: SubtitleStyle;
  currentTimeSec: number;
  currentTimeMs: number;
  durationSec: number;
  playbackStatus: PlaybackStatus;
  aspectRatio: PreviewAspectRatio;
  showSafeGuides: boolean;
  scopeMode: SubtitleScopeMode;
  previewElapsedMs: number | null;
  /** Stage 3 Characters Composition Props */
  characters: StageCharacterInstance[];
  characterLibrary: CharacterLibraryItem[];
  selectedCharacterId: string | null;
  characterAssetSources: Record<
    string,
    { source: HTMLCanvasElement | HTMLImageElement; meta: SpritesheetMetadata }
  >;
  isCharacterPanelActive: boolean;
  onOpenCharactersPanel: () => void;
  onSelectCharacter: (instanceId: string | null) => void;
  onUpdateCharacter: (instanceId: string, patch: Partial<StageCharacterInstance>) => void;
  onRegisterCharacterRenderSink: (sink: (inputs: SceneRenderCharacterInput[]) => void) => void;
  /** Stage 4 Scenario & Environment Composition Props */
  sceneComposition: ActiveSceneComposition;
  sceneLibrary: SceneLibraryItem[];
  previewingSceneId: string | null;
  resolvedSceneId: string | null;
  resolvedSceneVariant: LightingVariantId;
  sceneTransitionVisual: TransitionStyleOutput;
  lightingTransitionOverlay: LightingTransitionOverlayState;
  sceneAssetSources: Record<string, HTMLCanvasElement | HTMLImageElement>;
  isScenePanelActive: boolean;
  onOpenScenesPanel: () => void;
  onChangeAspectRatio: (ratio: PreviewAspectRatio) => void;
  onToggleSafeGuides: () => void;
  onDragPositionChange: (positionX: number, positionY: number) => void;
}

const ASPECT_OPTIONS: { value: PreviewAspectRatio; label: string }[] = [
  { value: '16:9', label: '16:9' },
  { value: '9:16', label: '9:16' },
  { value: '1:1', label: '1:1' },
];

export function PreviewStage({
  hasAudio,
  hasSubtitles,
  activeSubtitle,
  effectiveStyle,
  currentTimeSec,
  currentTimeMs,
  durationSec,
  playbackStatus,
  aspectRatio,
  showSafeGuides,
  scopeMode,
  previewElapsedMs,
  characters,
  characterLibrary,
  selectedCharacterId,
  characterAssetSources,
  isCharacterPanelActive,
  onOpenCharactersPanel,
  onSelectCharacter,
  onUpdateCharacter,
  onRegisterCharacterRenderSink,
  sceneComposition,
  sceneLibrary,
  previewingSceneId,
  resolvedSceneId,
  resolvedSceneVariant,
  sceneTransitionVisual,
  lightingTransitionOverlay,
  sceneAssetSources,
  isScenePanelActive,
  onOpenScenesPanel,
  onChangeAspectRatio,
  onToggleSafeGuides,
  onDragPositionChange,
}: PreviewStageProps) {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [stageSize, setStageSize] = useState({ width: 720, height: 405 });
  const [isDraggingSubtitle, setIsDraggingSubtitle] = useState(false);

  const effectiveSceneId = previewingSceneId ?? resolvedSceneId;
  const activeSceneMeta = effectiveSceneId
    ? sceneLibrary.find((s) => s.id === effectiveSceneId) ?? null
    : null;
  const hasScene = Boolean(
    effectiveSceneId || sceneComposition.effects.some((e) => e.enabled),
  );
  const isEmpty = !hasAudio && !hasSubtitles && characters.length === 0 && !hasScene;

  // Track stage container width & height via ResizeObserver for crisp PixiJS & subtitle scaling
  useEffect(() => {
    const el = stageRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (rect && rect.width > 0 && rect.height > 0) {
        setStageSize({ width: rect.width, height: rect.height });
      }
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [aspectRatio]);

  const updateDragCoords = (clientX: number, clientY: number) => {
    const rect = stageRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0 || rect.height <= 0) return;
    const rawX = ((clientX - rect.left) / rect.width) * 100;
    const rawY = ((clientY - rect.top) / rect.height) * 100;
    const clamped = clampSubtitlePosition(rawX, rawY, effectiveStyle.safeMarginEnabled);
    onDragPositionChange(clamped.positionX, clamped.positionY);
  };

  const handlePointerDownDrag = (event: React.PointerEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    setIsDraggingSubtitle(true);
    updateDragCoords(event.clientX, event.clientY);
  };

  const handlePointerMoveDrag = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!isDraggingSubtitle) return;
    event.preventDefault();
    event.stopPropagation();
    updateDragCoords(event.clientX, event.clientY);
  };

  const handlePointerUpDrag = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!isDraggingSubtitle) return;
    event.stopPropagation();
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    setIsDraggingSubtitle(false);
  };

  const stageAspectClass =
    aspectRatio === '9:16'
      ? 'aspect-[9/16] h-[390px] sm:h-[440px] w-auto max-w-full'
      : aspectRatio === '1:1'
        ? 'aspect-square h-[360px] sm:h-[420px] w-auto max-w-full'
        : 'aspect-video w-full max-w-[820px]';

  return (
    <section
      aria-label="Ventana de previsualización"
      className="flex flex-col rounded-lg border border-[#233048] bg-[#111827] p-3.5 sm:p-4"
    >
      {/* Stage header toolbar: Title, Aspect Ratio selector (16:9 / 9:16 / 1:1), Safe Guides, Personajes */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <MonitorPlay className="h-4 w-4 text-[#38bdf8]" aria-hidden="true" />
          <h2 className="text-sm font-semibold text-[#eef3fb]">Escenario de previsualización</h2>
          <span aria-hidden="true" className="text-[#324464]">
            ·
          </span>
          <span className="font-mono-tabular text-xs text-[#9fb0cb]" data-testid="stage-aspect-label">
            {aspectRatio}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Aspect Ratio Switcher */}
          <div
            role="group"
            aria-label="Formato de previsualización"
            className="flex items-center gap-0.5 rounded-md border border-[#233048] bg-[#0d1321] p-0.5"
          >
            {ASPECT_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => onChangeAspectRatio(opt.value)}
                title={`Cambiar proporción de pantalla a ${opt.label}`}
                aria-pressed={aspectRatio === opt.value}
                className={`rounded px-2.5 py-1 font-mono-tabular text-xs font-medium transition-colors whitespace-nowrap ${
                  aspectRatio === opt.value
                    ? 'bg-[#1e2c45] text-[#eef3fb]'
                    : 'text-[#9fb0cb] hover:text-[#eef3fb]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* Safe Area Guides Toggle */}
          <button
            type="button"
            onClick={onToggleSafeGuides}
            aria-pressed={showSafeGuides}
            title="Mostrar u ocultar guías de márgenes de seguridad"
            className={`inline-flex h-7 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium transition-colors whitespace-nowrap ${
              showSafeGuides
                ? 'border-[#38bdf8]/60 bg-[#38bdf8]/15 text-[#7dd3fc]'
                : 'border-[#233048] bg-[#0d1321] text-[#9fb0cb] hover:text-[#eef3fb]'
            }`}
          >
            <Grid2X2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Guías</span>
          </button>

          {/* Quick Personajes Panel Toggle */}
          <button
            type="button"
            onClick={onOpenCharactersPanel}
            aria-pressed={isCharacterPanelActive}
            data-testid="stage-open-characters-btn"
            title="Abrir biblioteca y controles de personajes pixel art"
            className={`inline-flex h-7 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium transition-colors whitespace-nowrap ${
              isCharacterPanelActive
                ? 'border-[#22c55e]/70 bg-[#0f2419] text-[#4ade80]'
                : 'border-[#233048] bg-[#0d1321] text-[#9fb0cb] hover:text-[#eef3fb]'
            }`}
          >
            <Users className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Personajes{characters.length > 0 ? ` · ${characters.length}` : ''}</span>
          </button>

          {/* Quick Escenarios Panel Toggle */}
          <button
            type="button"
            onClick={onOpenScenesPanel}
            aria-pressed={isScenePanelActive}
            data-testid="stage-open-scenes-btn"
            title="Abrir biblioteca y controles de escenarios pixel art y ambiente"
            className={`inline-flex h-7 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium transition-colors whitespace-nowrap ${
              isScenePanelActive
                ? 'border-[#8b5cf6]/70 bg-[#1e1238] text-[#c4b5fd]'
                : 'border-[#233048] bg-[#0d1321] text-[#9fb0cb] hover:text-[#eef3fb]'
            }`}
          >
            <ImageIcon className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Escenarios</span>
          </button>
        </div>
      </div>

      {/* Centered Proportional Stage Canvas Container */}
      <div className="flex min-h-[280px] w-full items-center justify-center rounded-md bg-[#070a12] p-2 sm:min-h-[380px] sm:p-3">
        <div
          ref={stageRef}
          data-testid="preview-stage"
          data-aspect-ratio={aspectRatio}
          onPointerDown={() => {
            if (selectedCharacterId) onSelectCharacter(null);
          }}
          className={`relative overflow-hidden rounded border border-[#233048] bg-[#050810] shadow-inner ${stageAspectClass}`}
        >
          {/* Base grid (visible when no scenario is active) */}
          <div
            data-stage-layer="scenario-background-slot"
            className="stage-pixel-grid pointer-events-none absolute inset-0"
            aria-hidden="true"
          />

          {/* Stage 4 Layers: PixiJS layered scenario background (z-[5]) + lighting/transitions + ambient effects (z-[12]/z-[19]) */}
          <ScenePreviewLayer
            composition={sceneComposition}
            library={sceneLibrary}
            previewingSceneId={previewingSceneId}
            resolvedSceneId={resolvedSceneId}
            resolvedVariant={resolvedSceneVariant}
            transitionVisual={sceneTransitionVisual}
            lightingTransitionOverlay={lightingTransitionOverlay}
            assetSources={sceneAssetSources}
            stageWidthPx={stageSize.width}
            stageHeightPx={stageSize.height}
            isAudioPlaying={playbackStatus === 'playing'}
          />

          {/* 16-bit viewport corner brackets */}
          <div
            className="pointer-events-none absolute top-2.5 left-2.5 h-3 w-3 border-t-2 border-l-2 border-[#38bdf8]/40"
            aria-hidden="true"
          />
          <div
            className="pointer-events-none absolute top-2.5 right-2.5 h-3 w-3 border-t-2 border-r-2 border-[#38bdf8]/40"
            aria-hidden="true"
          />
          <div
            className="pointer-events-none absolute bottom-2.5 left-2.5 h-3 w-3 border-b-2 border-l-2 border-[#8b5cf6]/40"
            aria-hidden="true"
          />
          <div
            className="pointer-events-none absolute right-2.5 bottom-2.5 h-3 w-3 border-r-2 border-b-2 border-[#8b5cf6]/40"
            aria-hidden="true"
          />

          {/* Safe Area Guides (Title Safe 10% + Center Crosshairs) */}
          {(showSafeGuides || isDraggingSubtitle) && (
            <div
              data-testid="stage-safe-guides"
              className="pointer-events-none absolute inset-0 z-10"
              aria-hidden="true"
            >
              <div className="absolute inset-[5%] border border-dashed border-[#38bdf8]/25" />
              <div className="absolute inset-[10%] border border-dashed border-[#4ade80]/45" />
              <div className="absolute top-1/2 right-0 left-0 h-px bg-[#8b5cf6]/30" />
              <div className="absolute top-0 bottom-0 left-1/2 w-px bg-[#8b5cf6]/30" />
            </div>
          )}

          {/* Stage 3 Layer: PixiJS 2D Characters (behind & front layers + transform selection frames) */}
          <CharacterPreviewLayer
            characters={characters}
            library={characterLibrary}
            selectedCharacterId={selectedCharacterId}
            assetSources={characterAssetSources}
            stageWidthPx={stageSize.width}
            stageHeightPx={stageSize.height}
            onSelectCharacter={onSelectCharacter}
            onUpdateCharacter={onUpdateCharacter}
            onRegisterRenderSink={onRegisterCharacterRenderSink}
          />

          {/* Empty State (only when no audio, no subtitles, and no characters) */}
          {isEmpty ? (
            <div className="pointer-events-none relative z-10 flex h-full w-full flex-col items-center justify-center px-6 text-center">
              <svg
                width="44"
                height="44"
                viewBox="0 0 24 24"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
                aria-hidden="true"
                shapeRendering="crispEdges"
                className="mb-3 opacity-80"
              >
                <rect x="2" y="4" width="20" height="14" stroke="#324464" strokeWidth="2" fill="#0d1321" />
                <rect x="7" y="12" width="2" height="4" fill="#22c55e" />
                <rect x="11" y="9" width="2" height="7" fill="#38bdf8" />
                <rect x="15" y="7" width="2" height="9" fill="#8b5cf6" />
                <rect x="8" y="20" width="8" height="2" fill="#324464" />
              </svg>
              <p className="font-pixel text-xs tracking-wide text-[#eef3fb] sm:text-sm md:text-base">
                TU ESCENARIO MUSICAL ESTÁ VACÍO
              </p>
              <p className="mt-2 max-w-md text-xs text-[#9fb0cb]">
                Importa una canción, subtítulos o agrega personajes pixel art para comenzar
              </p>
            </div>
          ) : (
            <>
              {/* Quiet stage top readout (timecode & active cue) */}
              <div className="pointer-events-none absolute top-2.5 right-4 left-4 z-10 flex items-center justify-between text-[11px] text-[#9fb0cb]/85">
                <span className="font-mono-tabular">
                  {formatAudioTime(currentTimeSec)} / {formatAudioTime(durationSec)}
                </span>
                <span className="font-mono-tabular">
                  {activeSubtitle
                    ? `Subtítulo #${activeSubtitle.index}`
                    : characters.length > 0
                      ? `${characters.length} ${characters.length === 1 ? 'personaje' : 'personajes'}`
                      : activeSceneMeta
                        ? activeSceneMeta.name
                        : playbackStatus === 'playing'
                          ? 'En reproducción'
                          : 'Sin subtítulo activo'}
                </span>
              </div>

              {/* Interactive Draggable & Animated Subtitle Overlay (Stage 2 preserved at z-20) */}
              {activeSubtitle && (
                <SubtitleStageOverlay
                  block={activeSubtitle}
                  style={effectiveStyle}
                  currentTimeMs={currentTimeMs}
                  previewElapsedMs={previewElapsedMs}
                  stageWidthPx={stageSize.width}
                  isDragging={isDraggingSubtitle}
                  onPointerDownDrag={handlePointerDownDrag}
                  onPointerMoveDrag={handlePointerMoveDrag}
                  onPointerUpDrag={handlePointerUpDrag}
                />
              )}

              {/* Live X/Y indicator while dragging subtitle */}
              {isDraggingSubtitle && (
                <div className="pointer-events-none absolute bottom-2.5 left-1/2 z-30 -translate-x-1/2 rounded border border-[#38bdf8]/60 bg-[#0d1321]/90 px-2.5 py-0.5 font-mono-tabular text-[11px] text-[#7dd3fc]">
                  Subtítulo · X: {effectiveStyle.positionX}% · Y: {effectiveStyle.positionY}%
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* Stage footer bar */}
      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-[#6b7d99]">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1 text-[#9fb0cb]">
            <Move className="h-3 w-3 text-[#38bdf8]" aria-hidden="true" />
            Arrastra personajes o subtítulos directamente en el escenario
          </span>
          <span aria-hidden="true">·</span>
          <span>
            Subtítulos: {scopeMode === 'global' ? 'Global' : 'Individual'}
          </span>
        </div>
        <div className="hidden items-center gap-2 sm:flex">
          <span>Espacio: reproducir/pausar</span>
          <span aria-hidden="true">·</span>
          <span>← / →: ±5 s</span>
        </div>
      </div>
    </section>
  );
}
