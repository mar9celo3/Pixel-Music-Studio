import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FolderOpen, SlidersHorizontal, X } from 'lucide-react';
import type { EvaluatedTimelineFrame } from '../../engines/TimelineCompositionEngine';
import type { AudioTrackMetadata } from '../../types/audio';
import type { EnvironmentEffectType, RenderQualityLevel } from '../../types/environmentEffect';
import type { LightingVariantId } from '../../types/lighting';
import type { SceneLibraryItem } from '../../types/scene';
import type { CharacterLibraryItem, SpritesheetMetadata } from '../../types/spritesheet';
import type { PreviewAspectRatio, SubtitleStyle } from '../../types/style';
import type { SubtitleBlock } from '../../types/subtitle';
import type {
  ClipTransitionConfig,
  KeyframeInterpolation,
  KeyframeProperty,
  OverlayShapeType,
  TimelineClip,
  TimelineProjectData,
  TimelineSnapMode,
  TimelineTrack,
  TimelineTrackType,
  WaveformData,
} from '../../types/timeline';
import { ClipPropertiesPanel } from './ClipPropertiesPanel';
import {
  ResourceLibraryPanel,
  type DraggedTimelineResource,
} from './ResourceLibraryPanel';
import { TimelineCanvas } from './TimelineCanvas';
import { TimelinePreviewMonitor } from './TimelinePreviewMonitor';
import { TimelineToolbar } from './TimelineToolbar';

interface StudioTimelineWorkspaceProps {
  timeline: TimelineProjectData;
  effectiveDurationSec: number;
  canvasDurationSec: number;
  playheadSec: number;
  isPlaying: boolean;
  selectedClipIds: string[];
  selectedClips: TimelineClip[];
  primarySelectedClip: TimelineClip | null;
  activeTrackId: string;
  hasCopiedClips: boolean;
  pxPerSec: number;
  waveform: WaveformData | null;
  evaluatedFrame: EvaluatedTimelineFrame;
  canUndo: boolean;
  canRedo: boolean;
  aspectRatio: PreviewAspectRatio;
  globalSubtitleStyle: SubtitleStyle;
  audioTrack: AudioTrackMetadata | null;
  characterLibrary: CharacterLibraryItem[];
  characterAssetSources: Record<
    string,
    { source: HTMLCanvasElement | HTMLImageElement; meta: SpritesheetMetadata }
  >;
  sceneLibrary: SceneLibraryItem[];
  sceneAssetSources: Record<string, HTMLCanvasElement | HTMLImageElement>;
  subtitles: SubtitleBlock[];
  onChangeAspectRatio: (ratio: PreviewAspectRatio) => void;
  onChangePreviewResolution: (res: RenderQualityLevel) => void;
  onImportAudioFile: (file: File) => void;
  onImportSrtFile: (file: File) => void;
  onOpenCharacterImporter: () => void;
  onOpenBackgroundImporter: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onTogglePlayPause: () => void;
  onStop: () => void;
  onSeek: (sec: number) => void;
  onStepFrame: (dir: -1 | 1) => void;
  onJumpStart: () => void;
  onJumpEnd: () => void;
  onJumpAdjacentClip: (dir: -1 | 1) => void;
  onSelectClips: (ids: string[]) => void;
  onSelectTrack: (trackId: string) => void;
  onSelectAllInActiveTrack: () => void;
  onAddTrack: (type: TimelineTrackType) => void;
  onUpdateTrack: (trackId: string, patch: Partial<TimelineTrack>) => void;
  onReorderTrack: (trackId: string, dir: 'up' | 'down') => void;
  onDuplicateTrack: (trackId: string) => void;
  onDeleteTrack: (trackId: string) => void;
  onAddAudioResource: (fileName: string, durationSec: number, startSec?: number, trackId?: string) => void;
  onAddSceneResource: (
    sceneId: string,
    name: string,
    variant: LightingVariantId,
    startSec?: number,
    trackId?: string,
  ) => void;
  onAddCharacterResource: (
    libraryId: string,
    name: string,
    startSec?: number,
    trackId?: string,
    defaultPosition?: { x: number; y: number },
  ) => void;
  onAddAllSubtitles: () => void;
  onAddSingleSubtitle: (block: SubtitleBlock, trackId?: string) => void;
  onAddEffectResource: (effectType: EnvironmentEffectType, startSec?: number, trackId?: string) => void;
  onAddOverlayResource: (
    shape: OverlayShapeType,
    label: string,
    color: string,
    startSec?: number,
    trackId?: string,
  ) => void;
  onUpdateClip: (clipId: string, updater: (clip: TimelineClip) => TimelineClip) => void;
  onBeginGesture: () => void;
  onMoveClipsTransient: (
    dragClipIds: string[],
    deltaSec: number,
    initialPositions: Record<string, { startSec: number; trackId: string }>,
    targetTrackId?: string,
  ) => void;
  onTrimClipTransient: (clipId: string, edge: 'left' | 'right', rawTimeSec: number) => void;
  onEndGesture: () => void;
  onSplitAtPlayhead: () => void;
  onCopySelected: () => void;
  onPasteCopied: () => void;
  onDuplicateSelected: () => void;
  onRequestDeleteSelected: () => void;
  onAlignStart: () => void;
  onAlignEnd: () => void;
  onDistribute: () => void;
  onShiftSelectedClips: (deltaSec: number) => void;
  onToggleSnap: () => void;
  onChangeSnapMode: (mode: TimelineSnapMode) => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onSetZoomPxPerSec: (px: number) => void;
  onFitZoom: (containerWidthPx: number) => void;
  onFitDurationToAudio: () => void;
  onSetVideoEndSec: (sec: number | null) => void;
  onSetVideoEndSecTransient: (sec: number) => void;
  autoAdaptNewClipsToAudio: boolean;
  onToggleAutoAdaptNewClipsToAudio: () => void;
  onAdaptClipsToAudio: () => void;
  onAdaptSingleClipToAudio: (clipId: string) => void;
  onSetClipTransition: (clipId: string, edge: 'in' | 'out', config: ClipTransitionConfig) => void;
  onUpsertKeyframe: (
    clipId: string,
    property: KeyframeProperty,
    localTimeSec: number,
    value: number,
    interpolation: KeyframeInterpolation,
  ) => void;
  onDeleteKeyframe: (clipId: string, property: KeyframeProperty, keyframeId: string) => void;
  onMoveKeyframe: (
    clipId: string,
    property: KeyframeProperty,
    keyframeId: string,
    nextLocalTimeSec: number,
  ) => void;
  onDuplicateKeyframe: (clipId: string, property: KeyframeProperty, keyframeId: string) => void;
  onToggleKeyframeTrack: (clipId: string, property: KeyframeProperty, enabled: boolean) => void;
  onLoadDemoComposition: () => void;
  onOpenExportModal: () => void;
  isExportModalOpen?: boolean;
}

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  return target.isContentEditable;
}

export function StudioTimelineWorkspace(props: StudioTimelineWorkspaceProps) {
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const [mobileDrawer, setMobileDrawer] = useState<'none' | 'resources' | 'properties'>('none');
  const [isPickingFinalCut, setIsPickingFinalCut] = useState(false);

  const activeVideoEndSec =
    typeof props.timeline.videoEndSec === 'number' && Number.isFinite(props.timeline.videoEndSec)
      ? props.timeline.videoEndSec
      : null;

  const handlePickFinalCutSec = useCallback(
    (sec: number) => {
      props.onSetVideoEndSec(sec);
      setIsPickingFinalCut(false);
    },
    [props],
  );

  const selectionDurationSec = useMemo(() => {
    if (props.selectedClips.length === 0) return 0;
    const minStart = Math.min(...props.selectedClips.map((c) => c.startSec));
    const maxEnd = Math.max(...props.selectedClips.map((c) => c.endSec));
    return Math.max(0, maxEnd - minStart);
  }, [props.selectedClips]);

  const handleCenterPlayhead = useCallback(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const targetX = props.playheadSec * props.pxPerSec - el.clientWidth / 2;
    el.scrollTo({ left: Math.max(0, targetX), behavior: 'smooth' });
  }, [props.playheadSec, props.pxPerSec]);

  const handleFitZoom = useCallback(() => {
    const width = scrollContainerRef.current?.clientWidth ?? 800;
    props.onFitZoom(width);
  }, [props]);

  // Drop handler from ResourceLibraryPanel onto any timeline track
  const handleDropResourceOnTrack = useCallback(
    (resource: DraggedTimelineResource, trackId: string, timeSec: number) => {
      const track = props.timeline.tracks.find((t) => t.id === trackId);
      const compatibleTrackId = track && track.type === resource.kind ? trackId : undefined;
      switch (resource.kind) {
        case 'audio':
          props.onAddAudioResource(
            resource.name,
            resource.durationSec ?? 10,
            timeSec,
            compatibleTrackId,
          );
          break;
        case 'scene':
          props.onAddSceneResource(
            resource.id,
            resource.name,
            resource.variant ?? 'day',
            timeSec,
            compatibleTrackId,
          );
          break;
        case 'character':
          props.onAddCharacterResource(
            resource.id,
            resource.name,
            timeSec,
            compatibleTrackId,
            resource.defaultPosition,
          );
          break;
        case 'subtitle': {
          const found = props.subtitles.find((b) => b.id === resource.id);
          if (found) props.onAddSingleSubtitle(found, compatibleTrackId);
          break;
        }
        case 'effect':
          props.onAddEffectResource(
            resource.id as EnvironmentEffectType,
            timeSec,
            compatibleTrackId,
          );
          break;
        case 'overlay':
          props.onAddOverlayResource(
            resource.shape ?? 'badge',
            resource.name,
            resource.color ?? '#38bdf8',
            timeSec,
            compatibleTrackId,
          );
          break;
      }
    },
    [props],
  );

  // Studio Timeline Keyboard Shortcuts (safely ignored inside inputs/textareas/selects or while export modal is open)
  useEffect(() => {
    if (props.isExportModalOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (isEditableElement(e.target)) return;
      const mod = e.ctrlKey || e.metaKey;

      if (e.key === 'Escape' && isPickingFinalCut) {
        e.preventDefault();
        setIsPickingFinalCut(false);
        return;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        props.onTogglePlayPause();
        return;
      }
      if (mod && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        e.preventDefault();
        props.onUndo();
        return;
      }
      if (mod && ((e.key.toLowerCase() === 'z' && e.shiftKey) || e.key.toLowerCase() === 'y')) {
        e.preventDefault();
        props.onRedo();
        return;
      }
      if (mod && e.key.toLowerCase() === 'c') {
        e.preventDefault();
        props.onCopySelected();
        return;
      }
      if (mod && e.key.toLowerCase() === 'v') {
        e.preventDefault();
        props.onPasteCopied();
        return;
      }
      if (mod && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        props.onDuplicateSelected();
        return;
      }
      if (mod && e.key.toLowerCase() === 'a') {
        e.preventDefault();
        props.onSelectAllInActiveTrack();
        return;
      }
      if (!mod && e.key.toLowerCase() === 's') {
        e.preventDefault();
        props.onSplitAtPlayhead();
        return;
      }
      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (props.selectedClipIds.length > 0) {
          e.preventDefault();
          props.onRequestDeleteSelected();
        }
        return;
      }
      if (e.key === 'Home') {
        e.preventDefault();
        props.onJumpStart();
        return;
      }
      if (e.key === 'End') {
        e.preventDefault();
        props.onJumpEnd();
        return;
      }
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        props.onStepFrame(-1);
        return;
      }
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        props.onStepFrame(1);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isPickingFinalCut, props]);

  const resourcePanel = (
    <ResourceLibraryPanel
      audioTrack={props.audioTrack}
      characterLibrary={props.characterLibrary}
      sceneLibrary={props.sceneLibrary}
      subtitles={props.subtitles}
      onImportAudioFile={props.onImportAudioFile}
      onImportSrtFile={props.onImportSrtFile}
      onOpenCharacterImporter={props.onOpenCharacterImporter}
      onOpenBackgroundImporter={props.onOpenBackgroundImporter}
      onAddAudioToTimeline={(fileName, dur) => props.onAddAudioResource(fileName, dur)}
      onAddSceneToTimeline={(id, name, variant) => props.onAddSceneResource(id, name, variant)}
      onAddCharacterToTimeline={(id, name, defaultPos) =>
        props.onAddCharacterResource(id, name, undefined, undefined, defaultPos)
      }
      onAddAllSubtitlesToTimeline={props.onAddAllSubtitles}
      onAddSubtitleBlockToTimeline={(block) => props.onAddSingleSubtitle(block)}
      onAddEffectToTimeline={(fx) => props.onAddEffectResource(fx)}
      onAddOverlayToTimeline={(shape, label, color) =>
        props.onAddOverlayResource(shape, label, color)
      }
    />
  );

  const propertiesPanel = (
    <ClipPropertiesPanel
      clip={props.primarySelectedClip}
      selectedCount={props.selectedClipIds.length}
      playheadSec={props.playheadSec}
      onUpdateClip={props.onUpdateClip}
      onSetTransition={props.onSetClipTransition}
      onUpsertKeyframe={props.onUpsertKeyframe}
      onDeleteKeyframe={props.onDeleteKeyframe}
      onMoveKeyframe={props.onMoveKeyframe}
      onDuplicateKeyframe={props.onDuplicateKeyframe}
      onToggleKeyframeTrack={props.onToggleKeyframeTrack}
      onSeekToSec={props.onSeek}
      onShiftSelectedClips={props.onShiftSelectedClips}
      audioDurationSec={props.audioTrack?.durationSec ?? 0}
      onAdaptClipToAudio={props.onAdaptSingleClipToAudio}
    />
  );

  return (
    <main
      data-testid="studio-timeline-workspace"
      className="mx-auto flex w-full max-w-[1720px] flex-1 flex-col gap-3 p-2.5 sm:p-3.5 lg:p-4"
    >
      {/* Top Toolbar */}
      <TimelineToolbar
        canUndo={props.canUndo}
        canRedo={props.canRedo}
        selectedCount={props.selectedClipIds.length}
        selectionDurationSec={selectionDurationSec}
        hasCopiedClips={props.hasCopiedClips}
        snapEnabled={props.timeline.snapEnabled}
        snapMode={props.timeline.snapMode}
        pxPerSec={props.pxPerSec}
        hasAudio={props.audioTrack !== null}
        autoAdaptNewClipsToAudio={props.autoAdaptNewClipsToAudio}
        playheadSec={props.playheadSec}
        videoEndSec={activeVideoEndSec}
        isPickingFinalCut={isPickingFinalCut}
        onUndo={props.onUndo}
        onRedo={props.onRedo}
        onSplit={props.onSplitAtPlayhead}
        onTogglePickFinalCut={() => setIsPickingFinalCut((prev) => !prev)}
        onSetFinalCutAtPlayhead={() => {
          props.onSetVideoEndSec(Math.max(0.5, props.playheadSec));
          setIsPickingFinalCut(false);
        }}
        onClearFinalCut={() => {
          props.onSetVideoEndSec(null);
          setIsPickingFinalCut(false);
        }}
        onCopy={props.onCopySelected}
        onPaste={props.onPasteCopied}
        onDuplicate={props.onDuplicateSelected}
        onRequestDelete={props.onRequestDeleteSelected}
        onAlignStart={props.onAlignStart}
        onAlignEnd={props.onAlignEnd}
        onDistribute={props.onDistribute}
        onToggleSnap={props.onToggleSnap}
        onChangeSnapMode={props.onChangeSnapMode}
        onZoomIn={props.onZoomIn}
        onZoomOut={props.onZoomOut}
        onSetZoomPxPerSec={props.onSetZoomPxPerSec}
        onFitZoom={handleFitZoom}
        onCenterPlayhead={handleCenterPlayhead}
        onFitDurationToAudio={props.onFitDurationToAudio}
        onAdaptClipsToAudio={props.onAdaptClipsToAudio}
        onToggleAutoAdaptNewClipsToAudio={props.onToggleAutoAdaptNewClipsToAudio}
        onLoadDemoComposition={props.onLoadDemoComposition}
        onOpenExportModal={props.onOpenExportModal}
      />

      {/* Mobile Drawer Toggle Buttons (< lg) */}
      <div className="grid grid-cols-2 gap-2 lg:hidden">
        <button
          type="button"
          onClick={() =>
            setMobileDrawer((d) => (d === 'resources' ? 'none' : 'resources'))
          }
          className={`flex items-center justify-center gap-1.5 rounded border px-2.5 py-1.5 text-xs font-semibold ${
            mobileDrawer === 'resources'
              ? 'border-[#38bdf8] bg-[#0c243a] text-[#e0f2fe]'
              : 'border-[#233048] bg-[#111827] text-[#cbd5e1]'
          }`}
        >
          <FolderOpen className="h-3.5 w-3.5 text-[#38bdf8]" />
          <span>Recursos</span>
        </button>
        <button
          type="button"
          onClick={() =>
            setMobileDrawer((d) => (d === 'properties' ? 'none' : 'properties'))
          }
          className={`flex items-center justify-center gap-1.5 rounded border px-2.5 py-1.5 text-xs font-semibold ${
            mobileDrawer === 'properties'
              ? 'border-[#f59e0b] bg-[#2a1c0a] text-[#fef3c7]'
              : 'border-[#233048] bg-[#111827] text-[#cbd5e1]'
          }`}
        >
          <SlidersHorizontal className="h-3.5 w-3.5 text-[#f59e0b]" />
          <span>Propiedades</span>
        </button>
      </div>

      {/* Collapsible Mobile Drawer Panel */}
      {mobileDrawer !== 'none' && (
        <div className="relative h-[320px] lg:hidden">
          <button
            type="button"
            onClick={() => setMobileDrawer('none')}
            aria-label="Cerrar panel lateral"
            className="absolute top-2 right-2 z-20 rounded border border-[#233048] bg-[#0a0f1c] p-1 text-[#9fb0cb]"
          >
            <X className="h-3.5 w-3.5" />
          </button>
          {mobileDrawer === 'resources' ? resourcePanel : propertiesPanel}
        </div>
      )}

      {/* Upper 3-Panel Studio Composition Grid (Desktop) */}
      <div className="grid grid-cols-1 gap-3 lg:h-[430px] lg:grid-cols-[270px_minmax(0,1fr)_295px]">
        <div className="hidden h-full min-h-0 lg:block">{resourcePanel}</div>

        <div className="h-[340px] min-h-0 sm:h-[390px] lg:h-full">
          <TimelinePreviewMonitor
            evaluatedFrame={props.evaluatedFrame}
            playheadSec={props.playheadSec}
            durationSec={props.effectiveDurationSec}
            isPlaying={props.isPlaying}
            aspectRatio={props.aspectRatio}
            previewResolution={props.timeline.previewResolution}
            globalSubtitleStyle={props.globalSubtitleStyle}
            sceneLibrary={props.sceneLibrary}
            sceneAssetSources={props.sceneAssetSources}
            characterLibrary={props.characterLibrary}
            characterAssetSources={props.characterAssetSources}
            onChangeAspectRatio={props.onChangeAspectRatio}
            onChangePreviewResolution={props.onChangePreviewResolution}
            onTogglePlayPause={props.onTogglePlayPause}
            onStop={props.onStop}
            onJumpStart={props.onJumpStart}
            onJumpEnd={props.onJumpEnd}
            onStepFrame={props.onStepFrame}
            onJumpAdjacentClip={props.onJumpAdjacentClip}
            suspended={Boolean(props.isExportModalOpen)}
          />
        </div>

        <div className="hidden h-full min-h-0 lg:block">{propertiesPanel}</div>
      </div>

      {/* Bottom Multi-Track Horizontal Timeline */}
      <TimelineCanvas
        timeline={props.timeline}
        effectiveDurationSec={props.effectiveDurationSec}
        canvasDurationSec={props.canvasDurationSec}
        playheadSec={props.playheadSec}
        pxPerSec={props.pxPerSec}
        selectedClipIds={props.selectedClipIds}
        activeTrackId={props.activeTrackId}
        waveform={props.waveform}
        scrollContainerRef={scrollContainerRef}
        isPickingFinalCut={isPickingFinalCut}
        onPickFinalCutSec={handlePickFinalCutSec}
        onDragFinalCutSec={props.onSetVideoEndSecTransient}
        onSeek={props.onSeek}
        onSelectClips={props.onSelectClips}
        onSelectTrack={props.onSelectTrack}
        onAddTrack={props.onAddTrack}
        onUpdateTrack={props.onUpdateTrack}
        onReorderTrack={props.onReorderTrack}
        onDuplicateTrack={props.onDuplicateTrack}
        onDeleteTrack={props.onDeleteTrack}
        onBeginGesture={props.onBeginGesture}
        onMoveClipsTransient={props.onMoveClipsTransient}
        onTrimClipTransient={props.onTrimClipTransient}
        onEndGesture={props.onEndGesture}
        onDropResourceOnTrack={handleDropResourceOnTrack}
        onSetZoomPxPerSec={props.onSetZoomPxPerSec}
        onZoomIn={props.onZoomIn}
        onZoomOut={props.onZoomOut}
        onFitZoom={handleFitZoom}
      />
    </main>
  );
}
