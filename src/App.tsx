import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Image as ImageIcon, Type, Users } from 'lucide-react';
import { Header, type WorkspaceMode } from './components/Header/Header';
import { PreviewStage } from './components/Preview/PreviewStage';
import { AudioImporterCard } from './components/AudioImporter/AudioImporterCard';
import { SubtitleImporterCard } from './components/SubtitleImporter/SubtitleImporterCard';
import { AudioPlayerBar } from './components/AudioPlayer/AudioPlayerBar';
import { SubtitleEditorPanel } from './components/SubtitleEditor/SubtitleEditorPanel';
import { StyleInspectorPanel } from './components/StyleInspector/StyleInspectorPanel';
import { CharacterWorkspacePanel } from './components/CharacterControls/CharacterWorkspacePanel';
import { CharacterImporterModal } from './components/CharacterImporter/CharacterImporterModal';
import { SceneWorkspacePanel } from './components/SceneControls/SceneWorkspacePanel';
import { BackgroundImporterModal } from './components/SceneImporter/BackgroundImporterModal';
import { LayeredSceneImporterModal } from './components/SceneImporter/LayeredSceneImporterModal';
import { StudioTimelineWorkspace } from './components/StudioTimeline/StudioTimelineWorkspace';
import { ExportVideoModal } from './components/ExportVideo/ExportVideoModal';
import { OpenProjectModal } from './components/ProjectPanel/OpenProjectModal';
import { ConfirmDialog } from './components/common/ConfirmDialog';
import { ToastContainer } from './components/common/ToastContainer';
import type { SceneRenderCharacterInput } from './engines/CharacterSceneEngine';
import { useAudioPlayer } from './hooks/useAudioPlayer';
import { useSubtitles } from './hooks/useSubtitles';
import { useProject } from './hooks/useProject';
import { useKeyboardShortcuts } from './hooks/useKeyboardShortcuts';
import { useCharacters, type SaveCustomCharacterInput } from './hooks/useCharacters';
import { useAnimation } from './hooks/useAnimation';
import { useTimeline } from './hooks/useTimeline';
import { useVideoExport } from './hooks/useVideoExport';
import {
  useScenes,
  type MissingSceneAssetNotice,
  type SaveLayeredSceneInput,
  type SaveSingleBackgroundInput,
} from './hooks/useScenes';
import { useLighting } from './hooks/useLighting';
import { useEnvironment } from './hooks/useEnvironment';
import { useSceneTransitions } from './hooks/useSceneTransitions';
import { getAudioEngine } from './services/audioService';
import { loadCustomFontFile, unloadCustomFont } from './services/fontService';
import { stripSubtitleMarkup } from './services/subtitleMarkupParser';
import {
  DEFAULT_SUBTITLE_STYLE,
  resolveEffectiveStyle,
} from './services/subtitleStyleService';
import type { SavedProjectSummary, ToastMessage, ToastType } from './types/project';
import type { SubtitleBlock } from './types/subtitle';
import type {
  CustomFontRecord,
  SubtitleScopeMode,
  SubtitleStyle,
  SubtitleStylePreset,
} from './types/style';

interface PendingConfirm {
  title: string;
  description: string;
  confirmLabel: string;
  destructive: boolean;
  onConfirm: () => void;
}

export default function App() {
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [isOpenProjectModalOpen, setIsOpenProjectModalOpen] = useState(false);
  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirm | null>(null);
  const pendingRestorePositionRef = useRef<number | null>(null);

  // Stage 2 UI state (decoupled from AudioPlayer so style edits never reconstruct audio engine)
  const [scopeMode, setScopeMode] = useState<SubtitleScopeMode>('global');
  const [copiedStyle, setCopiedStyle] = useState<SubtitleStyle | null>(null);
  const [customFonts, setCustomFonts] = useState<CustomFontRecord[]>([]);
  const [previewElapsedMs, setPreviewElapsedMs] = useState<number | null>(null);
  const animPreviewRafRef = useRef<number | null>(null);

  // Stage 3, 4 & 5 workspace mode & PixiJS render sink state
  const [workspaceMode, setWorkspaceMode] = useState<WorkspaceMode>('studio');
  const [rightInspectorMode, setRightInspectorMode] = useState<
    'subtitles' | 'characters' | 'scenes'
  >('subtitles');
  const [isCharacterImporterOpen, setIsCharacterImporterOpen] = useState(false);
  const [isBackgroundImporterOpen, setIsBackgroundImporterOpen] = useState(false);
  const [isLayeredImporterOpen, setIsLayeredImporterOpen] = useState(false);
  const characterRenderSinkRef = useRef<(inputs: SceneRenderCharacterInput[]) => void>(() => {});
  const didAutoRecoverRef = useRef(false);

  const pushToast = useCallback((type: ToastType, title: string, detail?: string) => {
    const id = `toast_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-1), { id, type, title, detail }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 4000);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const {
    project,
    saveStatus,
    savedProjects,
    expectedAudioFileName,
    setExpectedAudioFileName,
    markModified,
    setProjectName,
    updateGlobalStyle,
    replaceGlobalStyle,
    setPreviewAspectRatio,
    setShowSafeGuides,
    toggleFavoriteColor,
    saveCustomPreset,
    duplicatePreset,
    renameCustomPreset,
    deleteCustomPreset,
    saveCurrentProject,
    openSavedProject,
    duplicateSavedProject,
    deleteSavedProject,
    getLastSavedProjectId,
    resetToNewProject,
    refreshSavedList,
  } = useProject();

  const audioPlayer = useAudioPlayer({
    initialVolume: project.volume,
    onAudioError: (message) => {
      pushToast('error', 'Error de audio', message);
    },
    onTrackLoaded: () => {
      markModified();
    },
    onTrackRemoved: () => {
      markModified();
    },
  });

  const subtitles = useSubtitles(audioPlayer.state.currentTimeMs, {
    onChanged: markModified,
  });

  const characters = useCharacters({
    onChanged: markModified,
  });

  // Stage 4 Scenario Library, Lighting, Environment Effects & Timed Transitions
  const scenes = useScenes({
    onChanged: markModified,
  });

  const lighting = useLighting(scenes.composition.lighting, scenes.updateCompositionLighting);

  const environment = useEnvironment(
    scenes.composition.effects,
    scenes.composition.quality,
    scenes.setEffects,
    scenes.setQuality,
  );

  const sceneTransitions = useSceneTransitions(
    scenes.composition.sceneId,
    scenes.composition.lighting.variant,
    scenes.composition.transitions,
    audioPlayer.state.currentTimeMs,
    scenes.setTransitions,
  );

  // Stage 5 Multi-Track Studio Timeline
  const timeline = useTimeline({
    audioTrack: audioPlayer.state.track,
    subtitles: subtitles.blocks,
    onUpdateSubtitleText: subtitles.updateBlockText,
    onUpdateSubtitleTimesMs: subtitles.updateBlockTimesMs,
    onReplaceSubtitles: subtitles.replaceBlocks,
    onChanged: markModified,
    isTimelineActive: workspaceMode === 'timeline',
  });

  // Stage 6 Deterministic Render Engine & Video Export (operates on immutable snapshot)
  const videoExport = useVideoExport({
    buildSnapshot: () => ({
      projectName: project.name,
      durationSec: timeline.effectiveDurationSec,
      sourceAspectRatio: project.previewAspectRatio,
      timeline: timeline.timeline,
      subtitles: subtitles.blocks,
      globalSubtitleStyle: project.globalStyle,
      sceneComposition: scenes.composition,
      sceneLibrary: scenes.library,
      characterLibrary: characters.library,
      sceneAssetSources: scenes.assetSources,
      characterAssetSources: characters.assetSources,
      mainAudioFile: getAudioEngine().getLastLoadedFile(),
      mainAudioFileName: audioPlayer.state.track?.fileName ?? null,
    }),
    onBeforeOpen: () => {
      timeline.pause();
      audioPlayer.pause();
    },
    onExportCompleted: (result) => {
      pushToast(
        'success',
        result.isSample ? 'Muestra de video lista' : 'Video exportado correctamente',
        `${result.fileName} (${result.width}×${result.height} · ${result.fps} FPS)`,
      );
    },
    onExportCancelled: () => {
      pushToast('info', 'Exportación cancelada', 'Los recursos fueron liberados correctamente.');
    },
    onExportError: (message) => {
      pushToast('error', 'Error al exportar video', message);
    },
  });

  const handleSaveSingleBackground = useCallback(
    async (input: SaveSingleBackgroundInput, applyImmediately: boolean) => {
      const saved = await scenes.saveSingleBackground(input, applyImmediately);
      pushToast(
        'success',
        `Fondo "${saved.name}" guardado`,
        'Imagen almacenada localmente en IndexedDB.',
      );
    },
    [pushToast, scenes],
  );

  const handleSaveLayeredScene = useCallback(
    async (input: SaveLayeredSceneInput, applyImmediately: boolean) => {
      const saved = await scenes.saveLayeredScene(input, applyImmediately);
      pushToast(
        'success',
        `Escenario "${saved.name}" creado`,
        `${saved.layers.length} capas almacenadas localmente en IndexedDB.`,
      );
    },
    [pushToast, scenes],
  );

  const handleRelinkSceneAsset = useCallback(
    async (notice: MissingSceneAssetNotice, file: File) => {
      try {
        await scenes.relinkMissingSceneBlob(notice, file);
        pushToast('success', 'Fondo revinculado', `"${file.name}" restaurado correctamente.`);
      } catch (err) {
        pushToast(
          'error',
          'No se pudo revincular',
          err instanceof Error ? err.message : 'Archivo de imagen no válido.',
        );
      }
    },
    [pushToast, scenes],
  );

  const handleRegisterCharacterRenderSink = useCallback(
    (sink: (inputs: SceneRenderCharacterInput[]) => void) => {
      characterRenderSinkRef.current = sink;
    },
    [],
  );

  const handleRenderCharactersFrame = useCallback((inputs: SceneRenderCharacterInput[]) => {
    characterRenderSinkRef.current(inputs);
  }, []);

  const { liveSnapshots: characterLiveSnapshots } = useAnimation({
    characters: characters.stageCharacters,
    library: characters.library,
    timedActions: characters.timedActions,
    isAudioPlaying: audioPlayer.state.playbackStatus === 'playing',
    currentTimeMs: audioPlayer.state.currentTimeMs,
    onRenderFrame: handleRenderCharactersFrame,
    onSingleShotOverrideCompleted: characters.clearManualOverride,
  });

  const handleAddCharacterToStage = useCallback(
    (libraryId: string) => {
      const added = characters.addCharacterToStage(libraryId);
      if (added) {
        setRightInspectorMode('characters');
        pushToast('success', `${added.name} agregado al escenario`);
      }
    },
    [characters, pushToast],
  );

  const handleSaveCustomCharacter = useCallback(
    async (input: SaveCustomCharacterInput, addToStageAfterSave: boolean) => {
      const saved = await characters.saveCustomCharacter(input);
      pushToast(
        'success',
        `Personaje "${saved.name}" guardado`,
        'Spritesheet almacenado en IndexedDB local.',
      );
      if (addToStageAfterSave) {
        characters.addCharacterToStage(saved);
      }
    },
    [characters, pushToast],
  );

  const handleRelinkCharacterAsset = useCallback(
    async (libraryId: string, file: File) => {
      try {
        await characters.relinkMissingAsset(libraryId, file);
        pushToast('success', 'Spritesheet revinculado', `"${file.name}" restaurado correctamente.`);
      } catch (err) {
        pushToast(
          'error',
          'No se pudo revincular',
          err instanceof Error ? err.message : 'Archivo de imagen no válido.',
        );
      }
    },
    [characters, pushToast],
  );

  const handleSelectCharacterFromStage = useCallback(
    (instanceId: string | null) => {
      characters.setSelectedCharacterId(instanceId);
      if (instanceId) {
        setRightInspectorMode('characters');
      }
    },
    [characters],
  );

  // Clean up any local custom font ObjectURLs on unmount
  useEffect(() => {
    return () => {
      if (animPreviewRafRef.current !== null) {
        cancelAnimationFrame(animPreviewRafRef.current);
      }
    };
  }, []);

  // Determine the target block for style inspection/editing (selected block or active block)
  const targetBlockForInspector = useMemo(() => {
    if (subtitles.selectedBlockId) {
      const found = subtitles.blocks.find((b) => b.id === subtitles.selectedBlockId);
      if (found) return found;
    }
    return subtitles.activeBlock ?? subtitles.blocks[0] ?? null;
  }, [subtitles.activeBlock, subtitles.blocks, subtitles.selectedBlockId]);

  // Effective style rendered on the Preview Stage for the currently active subtitle
  const activeStageStyle = useMemo(
    () => resolveEffectiveStyle(project.globalStyle, subtitles.activeBlock),
    [project.globalStyle, subtitles.activeBlock],
  );

  // Effective style displayed inside the Style Inspector controls
  const inspectorStyle = useMemo(() => {
    if (scopeMode === 'individual' && targetBlockForInspector) {
      return resolveEffectiveStyle(project.globalStyle, targetBlockForInspector);
    }
    return project.globalStyle;
  }, [project.globalStyle, scopeMode, targetBlockForInspector]);

  // Animation preview loop (plays entrance -> continuous -> exit deterministically without moving audio)
  const stopAnimationPreview = useCallback(() => {
    if (animPreviewRafRef.current !== null) {
      cancelAnimationFrame(animPreviewRafRef.current);
      animPreviewRafRef.current = null;
    }
    setPreviewElapsedMs(null);
  }, []);

  // Stop synthetic preview whenever real audio starts playing
  useEffect(() => {
    if (audioPlayer.state.playbackStatus === 'playing' && previewElapsedMs !== null) {
      stopAnimationPreview();
    }
  }, [audioPlayer.state.playbackStatus, previewElapsedMs, stopAnimationPreview]);

  const handleTogglePreviewAnimation = useCallback(() => {
    if (previewElapsedMs !== null) {
      stopAnimationPreview();
      return;
    }

    const block = subtitles.activeBlock ?? targetBlockForInspector;
    if (!block) return;

    // If paused outside this block, jump playhead to block start so it is visible on stage
    if (!subtitles.activeBlock && Number.isFinite(block.startMs)) {
      audioPlayer.seek(block.startMs / 1000);
    }

    const durationMs =
      Number.isFinite(block.startMs) && Number.isFinite(block.endMs) && block.endMs > block.startMs
        ? block.endMs - block.startMs
        : 2600;

    const startPerf = performance.now();
    const step = (now: number) => {
      const elapsed = now - startPerf;
      if (elapsed >= durationMs) {
        animPreviewRafRef.current = null;
        setPreviewElapsedMs(null);
        return;
      }
      setPreviewElapsedMs(elapsed);
      animPreviewRafRef.current = requestAnimationFrame(step);
    };

    setPreviewElapsedMs(0);
    animPreviewRafRef.current = requestAnimationFrame(step);
  }, [
    audioPlayer,
    previewElapsedMs,
    stopAnimationPreview,
    subtitles.activeBlock,
    targetBlockForInspector,
  ]);

  // Unified style patch handler obeying Global vs Individual scope
  const handleStylePatch = useCallback(
    (patch: Partial<SubtitleStyle>) => {
      if (scopeMode === 'individual') {
        if (!targetBlockForInspector) {
          pushToast(
            'info',
            'Selecciona un subtítulo',
            'Haz clic en un bloque del editor para aplicar un estilo individual.',
          );
          return;
        }
        subtitles.updateBlockStyleOverride(targetBlockForInspector.id, patch);
      } else {
        updateGlobalStyle(patch);
      }
    },
    [pushToast, scopeMode, subtitles, targetBlockForInspector, updateGlobalStyle],
  );

  // Drag handler directly from PreviewStage
  const handleDragPositionChange = useCallback(
    (positionX: number, positionY: number) => {
      if (scopeMode === 'individual' && subtitles.activeBlock) {
        subtitles.updateBlockStyleOverride(subtitles.activeBlock.id, { positionX, positionY });
      } else {
        updateGlobalStyle({ positionX, positionY });
      }
    },
    [scopeMode, subtitles, updateGlobalStyle],
  );

  const handleResetTypography = useCallback(() => {
    handleStylePatch({
      fontFamily: DEFAULT_SUBTITLE_STYLE.fontFamily,
      fontSize: DEFAULT_SUBTITLE_STYLE.fontSize,
      fontWeight: DEFAULT_SUBTITLE_STYLE.fontWeight,
      bold: DEFAULT_SUBTITLE_STYLE.bold,
      italic: DEFAULT_SUBTITLE_STYLE.italic,
      textTransform: DEFAULT_SUBTITLE_STYLE.textTransform,
      letterSpacing: DEFAULT_SUBTITLE_STYLE.letterSpacing,
      lineHeight: DEFAULT_SUBTITLE_STYLE.lineHeight,
      alignment: DEFAULT_SUBTITLE_STYLE.alignment,
    });
    pushToast('info', 'Tipografía restablecida');
  }, [handleStylePatch, pushToast]);

  const handleApplyCurrentToAll = useCallback(() => {
    replaceGlobalStyle(inspectorStyle);
    subtitles.clearAllIndividualOverrides();
    setScopeMode('global');
    pushToast(
      'success',
      'Estilo aplicado a todos',
      'Todos los subtítulos ahora comparten esta configuración visual.',
    );
  }, [inspectorStyle, pushToast, replaceGlobalStyle, subtitles]);

  const handleResetIndividualToGlobal = useCallback(() => {
    if (!targetBlockForInspector) return;
    subtitles.replaceBlockStyleOverride(targetBlockForInspector.id, null);
    pushToast('info', `Bloque #${targetBlockForInspector.index} restablecido al estilo global`);
  }, [pushToast, subtitles, targetBlockForInspector]);

  // Custom Font Import (TTF / OTF / WOFF2)
  const handleImportFontFile = useCallback(
    async (file: File) => {
      try {
        const record = await loadCustomFontFile(file);
        setCustomFonts((prev) => [record, ...prev]);
        handleStylePatch({ fontFamily: record.cssFamily });
        pushToast('success', 'Fuente importada', `"${record.name}" cargada y aplicada.`);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Error al importar la fuente.';
        pushToast('error', 'Error de fuente', msg);
      }
    },
    [handleStylePatch, pushToast],
  );

  const handleRemoveCustomFont = useCallback(
    (id: string) => {
      setCustomFonts((prev) => {
        const target = prev.find((f) => f.id === id);
        if (target) {
          unloadCustomFont(target);
          if (inspectorStyle.fontFamily === target.cssFamily) {
            handleStylePatch({ fontFamily: DEFAULT_SUBTITLE_STYLE.fontFamily });
          }
        }
        return prev.filter((f) => f.id !== id);
      });
      pushToast('info', 'Fuente eliminada');
    },
    [handleStylePatch, inspectorStyle.fontFamily, pushToast],
  );

  // Style Presets Library actions
  const handleApplyPreset = useCallback(
    (preset: SubtitleStylePreset) => {
      if (scopeMode === 'individual' && targetBlockForInspector) {
        subtitles.replaceBlockStyleOverride(targetBlockForInspector.id, preset.style);
        pushToast(
          'success',
          `Estilo "${preset.name}" aplicado`,
          `Aplicado al bloque #${targetBlockForInspector.index}.`,
        );
      } else {
        replaceGlobalStyle(preset.style);
        pushToast('success', `Estilo "${preset.name}" aplicado`, 'Aplicado en modo global.');
      }
    },
    [pushToast, replaceGlobalStyle, scopeMode, subtitles, targetBlockForInspector],
  );

  const handleSaveCustomPreset = useCallback(
    (name: string) => {
      const saved = saveCustomPreset(name, inspectorStyle);
      pushToast('success', 'Estilo guardado', `"${saved.name}" añadido a tu biblioteca.`);
    },
    [inspectorStyle, pushToast, saveCustomPreset],
  );

  const handleDuplicatePreset = useCallback(
    (preset: SubtitleStylePreset) => {
      const copy = duplicatePreset(preset);
      pushToast('info', 'Estilo duplicado', `"${copy.name}" listo para editar.`);
    },
    [duplicatePreset, pushToast],
  );

  // Copy & Paste style between individual subtitles (preserves timestamps!)
  const handleCopyBlockStyle = useCallback(
    (block: SubtitleBlock) => {
      const resolved = resolveEffectiveStyle(project.globalStyle, block);
      setCopiedStyle({ ...resolved });
      pushToast('info', `Estilo copiado del bloque #${block.index}`);
    },
    [project.globalStyle, pushToast],
  );

  const handlePasteBlockStyle = useCallback(
    (block: SubtitleBlock) => {
      if (!copiedStyle) return;
      subtitles.replaceBlockStyleOverride(block.id, copiedStyle);
      pushToast(
        'success',
        `Estilo pegado en bloque #${block.index}`,
        'Los tiempos originales del subtítulo se mantienen intactos.',
      );
    },
    [copiedStyle, pushToast, subtitles],
  );

  // Stage 1 Audio Import / Remove
  const handleImportAudio = useCallback(
    async (file: File) => {
      const restorePos = pendingRestorePositionRef.current ?? undefined;
      const result = await audioPlayer.loadAudioFile(file, restorePos);
      if (result.ok) {
        pendingRestorePositionRef.current = null;
        setExpectedAudioFileName(null);
        pushToast('success', 'Canción cargada', `${result.metadata.fileName} lista para reproducir.`);
      }
    },
    [audioPlayer, pushToast, setExpectedAudioFileName],
  );

  const handleRequestRemoveAudio = useCallback(() => {
    setPendingConfirm({
      title: 'Eliminar archivo musical',
      description:
        'Se detendrá la reproducción y se liberará la canción cargada. Tus subtítulos y estilos permanecerán intactos.',
      confirmLabel: 'Eliminar canción',
      destructive: true,
      onConfirm: () => {
        audioPlayer.removeAudio();
        setExpectedAudioFileName(null);
        setPendingConfirm(null);
        pushToast('info', 'Canción eliminada', 'Puedes importar un nuevo archivo MP3 cuando desees.');
      },
    });
  }, [audioPlayer, pushToast, setExpectedAudioFileName]);

  // Stage 1 SRT Import / Remove / Export
  const handleImportSrt = useCallback(
    async (file: File) => {
      const result = await subtitles.importSrtFile(file);
      if (!result.ok) {
        pushToast('error', 'Error al importar SRT', result.error);
        return;
      }

      if (result.errorCount > 0 || result.warningCount > 0) {
        pushToast(
          'warning',
          `SRT importado (${result.count} bloques)`,
          `Se detectaron ${result.errorCount} errores y ${result.warningCount} avisos. Puedes corregirlos en el editor.`,
        );
      } else {
        pushToast('success', 'Subtítulos importados', `${result.count} bloques sincronizados correctamente.`);
      }
    },
    [pushToast, subtitles],
  );

  const handleRequestRemoveSubtitles = useCallback(() => {
    setPendingConfirm({
      title: 'Eliminar subtítulos',
      description:
        'Se eliminarán todos los bloques de subtítulos cargados actualmente en el editor. Esta acción no afecta tu archivo local original.',
      confirmLabel: 'Eliminar subtítulos',
      destructive: true,
      onConfirm: () => {
        subtitles.removeSubtitles();
        setPendingConfirm(null);
        pushToast('info', 'Subtítulos eliminados');
      },
    });
  }, [pushToast, subtitles]);

  const handleExportSrt = useCallback(() => {
    const exportedName = subtitles.exportSrt();
    if (!exportedName) {
      pushToast('warning', 'Nada para exportar', 'Agrega o importa al menos un bloque de subtítulo.');
      return;
    }
    pushToast('success', 'SRT exportado', `Se descargó "${exportedName}" en formato UTF-8.`);
  }, [pushToast, subtitles]);

  // Subtitle editor actions
  const handleSelectAndJumpBlock = useCallback(
    (block: SubtitleBlock) => {
      subtitles.setSelectedBlockId(block.id);
      if (Number.isFinite(block.startMs) && block.startMs >= 0) {
        audioPlayer.seek(block.startMs / 1000);
      }
    },
    [audioPlayer, subtitles],
  );

  const handleAddSubtitleBlock = useCallback(() => {
    const baseMs =
      audioPlayer.state.currentTimeMs > 0 && subtitles.blocks.length === 0
        ? audioPlayer.state.currentTimeMs
        : undefined;
    const created = subtitles.addBlock(baseMs);
    pushToast('success', `Bloque #${created.index} creado`, 'Puedes editar su texto y estilo.');
  }, [audioPlayer.state.currentTimeMs, pushToast, subtitles]);

  const handleDuplicateBlock = useCallback(
    (id: string) => {
      subtitles.duplicateBlock(id);
      pushToast('info', 'Bloque duplicado');
    },
    [pushToast, subtitles],
  );

  const handleRequestDeleteBlock = useCallback(
    (block: SubtitleBlock) => {
      setPendingConfirm({
        title: `Eliminar subtítulo #${block.index}`,
        description: `Se eliminará el bloque "${stripSubtitleMarkup(block.text).slice(0, 60) || '(vacío)'}".`,
        confirmLabel: 'Eliminar bloque',
        destructive: true,
        onConfirm: () => {
          subtitles.deleteBlock(block.id);
          setPendingConfirm(null);
          pushToast('info', `Bloque #${block.index} eliminado`);
        },
      });
    },
    [pushToast, subtitles],
  );

  const handleSortChronologically = useCallback(() => {
    subtitles.sortChronologically();
    pushToast('success', 'Bloques ordenados', 'Los subtítulos fueron reordenados cronológicamente.');
  }, [pushToast, subtitles]);

  // Project lifecycle handlers
  const handleSaveProject = useCallback(
    (silent = false) => {
      try {
        const saved = saveCurrentProject({
          audioFileName: audioPlayer.state.track?.fileName ?? null,
          audioDurationSec: audioPlayer.state.durationSec,
          subtitleFileName: subtitles.fileMeta?.fileName ?? null,
          subtitles: subtitles.blocks,
          characters: characters.stageCharacters,
          characterActions: characters.timedActions,
          characterAssetManifest: characters.getAssetManifest(),
          sceneComposition: scenes.composition,
          sceneAssetManifest: scenes.getAssetManifest(),
          timeline: timeline.timeline,
          playbackPositionSec:
            workspaceMode === 'timeline' ? timeline.playheadSec : audioPlayer.state.currentTimeSec,
          volume: audioPlayer.state.volume,
        });
        if (!silent) {
          pushToast(
            'success',
            'Proyecto guardado',
            `"${saved.name}", línea de tiempo, escenario, personajes y subtítulos guardados localmente.`,
          );
        }
      } catch (err) {
        if (!silent) {
          const message = err instanceof Error ? err.message : 'No se pudo guardar el proyecto.';
          pushToast('error', 'Error al guardar', message);
        }
      }
    },
    [
      audioPlayer.state.currentTimeSec,
      audioPlayer.state.durationSec,
      audioPlayer.state.track?.fileName,
      audioPlayer.state.volume,
      characters,
      pushToast,
      saveCurrentProject,
      scenes,
      subtitles.blocks,
      subtitles.fileMeta?.fileName,
      timeline.playheadSec,
      timeline.timeline,
      workspaceMode,
    ],
  );

  // Stage 5: Automatic recovery of last saved project on startup
  useEffect(() => {
    if (didAutoRecoverRef.current) return;
    didAutoRecoverRef.current = true;
    const lastId = getLastSavedProjectId();
    if (!lastId) return;
    const loaded = openSavedProject(lastId);
    if (!loaded) return;
    subtitles.loadBlocksFromProject(loaded.subtitles, loaded.subtitleFileName);
    void characters.restoreProjectCharacters(
      loaded.characters ?? [],
      loaded.characterActions ?? [],
      loaded.characterAssetManifest ?? [],
    );
    void scenes.restoreProjectScene(loaded.sceneComposition, loaded.sceneAssetManifest);
    timeline.restoreProjectTimeline(loaded.timeline);
    audioPlayer.restoreSessionPlaybackState(loaded.playbackPositionSec, loaded.volume);
    pendingRestorePositionRef.current = loaded.playbackPositionSec;
    // Run once on initial mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSaveProjectRef = useRef(handleSaveProject);
  handleSaveProjectRef.current = handleSaveProject;

  // Stage 5: Debounced autosave when project has real changes (immune to animation frame re-renders)
  const hasActiveCompositionContent =
    timeline.timeline.clips.length > 0 ||
    subtitles.blocks.length > 0 ||
    characters.stageCharacters.length > 0 ||
    Boolean(scenes.composition.sceneId);

  useEffect(() => {
    const shouldAutosave =
      saveStatus === 'modified' || (saveStatus === 'unsaved' && hasActiveCompositionContent);
    if (!shouldAutosave) return;
    const timer = window.setTimeout(() => {
      handleSaveProjectRef.current(true);
    }, 2000);
    return () => window.clearTimeout(timer);
  }, [
    characters.stageCharacters,
    hasActiveCompositionContent,
    saveStatus,
    scenes.composition,
    subtitles.blocks,
    timeline.timeline,
  ]);

  // Stage 5: Warn before leaving browser tab when unsaved changes exist
  useEffect(() => {
    const hasPendingChanges =
      saveStatus === 'modified' || (saveStatus === 'unsaved' && hasActiveCompositionContent);
    if (!hasPendingChanges) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [hasActiveCompositionContent, saveStatus]);

  const handleOpenProjectModal = useCallback(() => {
    refreshSavedList();
    setIsOpenProjectModalOpen(true);
  }, [refreshSavedList]);

  const handleSelectSavedProject = useCallback(
    (id: string) => {
      const loaded = openSavedProject(id);
      if (!loaded) {
        pushToast('error', 'Proyecto no encontrado');
        return;
      }

      if (
        audioPlayer.state.track &&
        audioPlayer.state.track.fileName !== loaded.audioFileName
      ) {
        audioPlayer.removeAudio();
      }

      subtitles.loadBlocksFromProject(loaded.subtitles, loaded.subtitleFileName);
      void characters.restoreProjectCharacters(
        loaded.characters ?? [],
        loaded.characterActions ?? [],
        loaded.characterAssetManifest ?? [],
      );
      void scenes.restoreProjectScene(
        loaded.sceneComposition,
        loaded.sceneAssetManifest,
      );
      timeline.restoreProjectTimeline(loaded.timeline);
      audioPlayer.restoreSessionPlaybackState(loaded.playbackPositionSec, loaded.volume);
      pendingRestorePositionRef.current = loaded.playbackPositionSec;
      setIsOpenProjectModalOpen(false);

      if (loaded.audioFileName && audioPlayer.state.track?.fileName !== loaded.audioFileName) {
        pushToast(
          'info',
          `Proyecto "${loaded.name}" abierto`,
          `Línea de tiempo, escenario, personajes y subtítulos restaurados. Vuelve a seleccionar "${loaded.audioFileName}".`,
        );
      } else {
        pushToast('success', `Proyecto "${loaded.name}" abierto`);
      }
    },
    [audioPlayer, characters, openSavedProject, pushToast, scenes, subtitles, timeline],
  );

  const handleDuplicateSavedProject = useCallback(
    (id: string) => {
      const copy = duplicateSavedProject(id);
      if (copy) {
        pushToast('success', 'Proyecto duplicado', `"${copy.name}" guardado en tu lista.`);
      }
    },
    [duplicateSavedProject, pushToast],
  );

  const handleDeleteSavedProject = useCallback(
    (summary: SavedProjectSummary) => {
      setPendingConfirm({
        title: `Eliminar proyecto "${summary.name}"`,
        description: 'Se eliminará este proyecto guardado del almacenamiento local del navegador.',
        confirmLabel: 'Eliminar proyecto',
        destructive: true,
        onConfirm: () => {
          deleteSavedProject(summary.id);
          setPendingConfirm(null);
          pushToast('info', 'Proyecto eliminado');
        },
      });
    },
    [deleteSavedProject, pushToast],
  );

  const performNewProject = useCallback(() => {
    stopAnimationPreview();
    audioPlayer.removeAudio();
    subtitles.removeSubtitles();
    characters.resetStageCharacters();
    scenes.resetSceneComposition();
    timeline.resetTimeline();
    resetToNewProject();
    setScopeMode('global');
    setCopiedStyle(null);
    pendingRestorePositionRef.current = null;
    pushToast(
      'info',
      'Nuevo proyecto listo',
      'La línea de tiempo, escenario, fondos, personajes, estilos y editor se han reiniciado.',
    );
  }, [
    audioPlayer,
    characters,
    pushToast,
    resetToNewProject,
    scenes,
    stopAnimationPreview,
    subtitles,
    timeline,
  ]);

  const handleNewProject = useCallback(() => {
    const hasWorkspaceContent =
      audioPlayer.state.track !== null ||
      subtitles.blocks.length > 0 ||
      characters.stageCharacters.length > 0 ||
      scenes.composition.sceneId !== null ||
      timeline.timeline.clips.length > 0 ||
      saveStatus === 'modified';

    if (!hasWorkspaceContent) {
      performNewProject();
      return;
    }

    setPendingConfirm({
      title: 'Crear nuevo proyecto',
      description:
        'Se limpiará la canción, línea de tiempo, escenario, personajes, subtítulos y estilos actuales. Si deseas conservar tu progreso, guarda el proyecto primero.',
      confirmLabel: 'Crear nuevo',
      destructive: false,
      onConfirm: () => {
        setPendingConfirm(null);
        performNewProject();
      },
    });
  }, [
    audioPlayer.state.track,
    characters.stageCharacters.length,
    performNewProject,
    saveStatus,
    scenes.composition.sceneId,
    subtitles.blocks.length,
    timeline.timeline.clips.length,
  ]);

  const handleRequestDeleteTimelineClips = useCallback(() => {
    if (timeline.selectedClipIds.length === 0) return;
    if (timeline.selectedClipIds.length === 1) {
      const removed = timeline.deleteSelectedClips();
      if (removed > 0) pushToast('info', 'Clip eliminado');
      return;
    }
    setPendingConfirm({
      title: `Eliminar ${timeline.selectedClipIds.length} clips`,
      description: 'Se eliminarán los clips seleccionados de la línea de tiempo (puedes deshacer con Ctrl+Z).',
      confirmLabel: 'Eliminar clips',
      destructive: true,
      onConfirm: () => {
        const removed = timeline.deleteSelectedClips();
        setPendingConfirm(null);
        if (removed > 0) pushToast('info', `${removed} clips eliminados`);
      },
    });
  }, [pushToast, timeline]);

  const handleSwitchWorkspaceMode = useCallback(
    (nextMode: WorkspaceMode) => {
      if (nextMode === 'timeline') {
        audioPlayer.pause();
      } else {
        timeline.pause();
      }
      setWorkspaceMode(nextMode);
    },
    [audioPlayer, timeline],
  );

  useKeyboardShortcuts({
    enabled: workspaceMode === 'studio',
    onTogglePlayPause: audioPlayer.togglePlayPause,
    onSkipBackward: () => audioPlayer.skip(-5),
    onSkipForward: () => audioPlayer.skip(5),
    onEscape: () => {
      if (pendingConfirm) {
        setPendingConfirm(null);
      } else if (isBackgroundImporterOpen) {
        setIsBackgroundImporterOpen(false);
      } else if (isLayeredImporterOpen) {
        setIsLayeredImporterOpen(false);
      } else if (isCharacterImporterOpen) {
        setIsCharacterImporterOpen(false);
      } else if (isOpenProjectModalOpen) {
        setIsOpenProjectModalOpen(false);
      } else if (previewElapsedMs !== null) {
        stopAnimationPreview();
      } else if (scenes.previewingSceneId) {
        scenes.previewScenario(null);
      } else if (characters.selectedCharacterId) {
        characters.setSelectedCharacterId(null);
      } else if (subtitles.selectedBlockId) {
        subtitles.setSelectedBlockId(null);
      }
    },
  });

  return (
    <div className="flex min-h-screen flex-col bg-[#0a0e17] text-[#eef3fb]">
      {/* Top Studio Bar */}
      <Header
        projectName={project.name}
        saveStatus={saveStatus}
        workspaceMode={workspaceMode}
        onChangeWorkspaceMode={handleSwitchWorkspaceMode}
        onProjectNameChange={setProjectName}
        onNewProject={handleNewProject}
        onOpenProject={handleOpenProjectModal}
        onSaveProject={() => handleSaveProject(false)}
      />

      {workspaceMode === 'timeline' ? (
        <StudioTimelineWorkspace
          timeline={timeline.timeline}
          effectiveDurationSec={timeline.effectiveDurationSec}
          canvasDurationSec={timeline.canvasDurationSec}
          playheadSec={timeline.playheadSec}
          isPlaying={timeline.isPlaying}
          selectedClipIds={timeline.selectedClipIds}
          selectedClips={timeline.selectedClips}
          primarySelectedClip={timeline.primarySelectedClip}
          activeTrackId={timeline.activeTrackId}
          hasCopiedClips={timeline.hasCopiedClips}
          pxPerSec={timeline.pxPerSec}
          waveform={timeline.waveform}
          evaluatedFrame={timeline.evaluatedFrame}
          canUndo={timeline.canUndo}
          canRedo={timeline.canRedo}
          aspectRatio={project.previewAspectRatio}
          globalSubtitleStyle={project.globalStyle}
          audioTrack={audioPlayer.state.track}
          characterLibrary={characters.library}
          characterAssetSources={characters.assetSources}
          sceneLibrary={scenes.library}
          sceneAssetSources={scenes.assetSources}
          subtitles={subtitles.blocks}
          onChangeAspectRatio={setPreviewAspectRatio}
          onChangePreviewResolution={timeline.setPreviewResolution}
          onImportAudioFile={(file) => {
            void handleImportAudio(file);
          }}
          onImportSrtFile={(file) => {
            void handleImportSrt(file);
          }}
          onOpenCharacterImporter={() => setIsCharacterImporterOpen(true)}
          onOpenBackgroundImporter={() => setIsBackgroundImporterOpen(true)}
          onUndo={() => {
            if (timeline.undo()) pushToast('info', 'Acción deshecha');
          }}
          onRedo={() => {
            if (timeline.redo()) pushToast('info', 'Acción rehecha');
          }}
          onTogglePlayPause={timeline.togglePlayPause}
          onStop={timeline.stop}
          onSeek={timeline.seek}
          onStepFrame={timeline.stepFrame}
          onJumpStart={timeline.jumpToStart}
          onJumpEnd={timeline.jumpToEnd}
          onJumpAdjacentClip={timeline.jumpToAdjacentClip}
          onSelectClips={timeline.setSelectedClipIds}
          onSelectTrack={timeline.setActiveTrackId}
          onSelectAllInActiveTrack={() => {
            const count = timeline.selectAllInActiveTrack();
            if (count > 0) pushToast('info', `${count} clips seleccionados en pista`);
          }}
          onAddTrack={(type) => {
            timeline.addTrack(type);
            pushToast('success', 'Nueva pista agregada');
          }}
          onUpdateTrack={timeline.updateTrack}
          onReorderTrack={timeline.reorderTrack}
          onDuplicateTrack={(id) => {
            timeline.duplicateTrack(id);
            pushToast('info', 'Pista duplicada');
          }}
          onDeleteTrack={(id) => {
            timeline.deleteTrack(id);
            pushToast('info', 'Pista eliminada');
          }}
          onAddAudioResource={(fileName, dur, start, trackId) => {
            timeline.addAudioResourceToTimeline(fileName, dur, start, trackId);
            pushToast('success', `Audio "${fileName}" agregado a la línea de tiempo`);
          }}
          onAddSceneResource={(id, name, variant, start, trackId) => {
            timeline.addSceneResourceToTimeline(id, name, variant, start, trackId);
            pushToast('success', `Escenario "${name}" agregado`);
          }}
          onAddCharacterResource={(id, name, start, trackId, defaultPos) => {
            timeline.addCharacterResourceToTimeline(id, name, start, trackId, 'SINGING', defaultPos);
            pushToast('success', `Personaje "${name}" agregado`);
          }}
          onAddAllSubtitles={() => {
            const added = timeline.syncSubtitlesToTimeline(subtitles.blocks);
            pushToast(
              added > 0 ? 'success' : 'info',
              added > 0 ? `${added} subtítulos agregados` : 'Todos los subtítulos ya están en la línea de tiempo',
            );
          }}
          onAddSingleSubtitle={(block, trackId) => {
            timeline.addSingleSubtitleBlockToTimeline(block, trackId);
            pushToast('success', `Subtítulo #${block.index} agregado`);
          }}
          onAddEffectResource={(fx, start, trackId) => {
            timeline.addEffectResourceToTimeline(fx, start, trackId);
            pushToast('success', 'Efecto visual agregado');
          }}
          onAddOverlayResource={(shape, label, color, start, trackId) => {
            timeline.addOverlayResourceToTimeline(shape, label, color, start, trackId);
            pushToast('success', `Capa "${label}" agregada`);
          }}
          onUpdateClip={timeline.updateClip}
          onBeginGesture={timeline.beginClipGesture}
          onMoveClipsTransient={timeline.moveSelectedClipsTransient}
          onTrimClipTransient={timeline.trimClipTransient}
          onEndGesture={timeline.endClipGesture}
          onSplitAtPlayhead={() => {
            const n = timeline.splitAtPlayhead();
            if (n > 0) {
              pushToast('success', `${n} clip${n === 1 ? '' : 's'} dividido${n === 1 ? '' : 's'}`);
            } else {
              pushToast('info', 'Coloca el cabezal sobre un clip desbloqueado para dividirlo');
            }
          }}
          onCopySelected={() => {
            const n = timeline.copySelectedClips();
            if (n > 0) pushToast('info', `${n} clip${n === 1 ? '' : 's'} copiado${n === 1 ? '' : 's'}`);
          }}
          onPasteCopied={() => {
            const n = timeline.pasteCopiedClips();
            if (n > 0) pushToast('success', `${n} clip${n === 1 ? '' : 's'} pegado${n === 1 ? '' : 's'}`);
          }}
          onDuplicateSelected={() => {
            const n = timeline.duplicateSelectedClips();
            if (n > 0) pushToast('success', `${n} clip${n === 1 ? '' : 's'} duplicado${n === 1 ? '' : 's'}`);
          }}
          onRequestDeleteSelected={handleRequestDeleteTimelineClips}
          onAlignStart={timeline.alignSelectedStart}
          onAlignEnd={timeline.alignSelectedEnd}
          onDistribute={timeline.distributeSelected}
          onShiftSelectedClips={timeline.shiftSelectedClips}
          onToggleSnap={() => timeline.setSnapEnabled(!timeline.timeline.snapEnabled)}
          onChangeSnapMode={timeline.setSnapMode}
          onZoomIn={timeline.zoomIn}
          onZoomOut={timeline.zoomOut}
          onSetZoomPxPerSec={timeline.setPxPerSec}
          onFitZoom={timeline.fitZoomToWidth}
          onFitDurationToAudio={() => {
            const d = timeline.fitDurationToAudio();
            pushToast('success', `Duración ajustada a ${d}s`);
          }}
          onSetVideoEndSec={(sec) => {
            const applied = timeline.setVideoEndSec(sec);
            if (applied === null) {
              pushToast('info', 'Corte final eliminado — duración completa restaurada');
            } else {
              pushToast(
                'success',
                `Corte final fijado en ${applied.toFixed(1)}s`,
                'Esa será la duración final del video completo al reproducir y exportar.',
              );
            }
          }}
          onSetVideoEndSecTransient={timeline.setVideoEndSecTransient}
          autoAdaptNewClipsToAudio={timeline.autoAdaptNewClipsToAudio}
          onToggleAutoAdaptNewClipsToAudio={() => {
            const next = !timeline.autoAdaptNewClipsToAudio;
            timeline.setAutoAdaptNewClipsToAudio(next);
            pushToast(
              'info',
              next
                ? 'Auto-ajuste al audio activado para nuevos clips'
                : 'Auto-ajuste al audio desactivado',
            );
          }}
          onAdaptClipsToAudio={() => {
            const { adaptedCount, durationSec } = timeline.adaptClipsToAudio();
            if (durationSec <= 0) {
              pushToast('info', 'Importa un archivo de audio MP3 primero');
            } else if (adaptedCount === 0) {
              pushToast('info', 'Agrega escenarios, personajes o efectos para adaptarlos al audio');
            } else {
              pushToast(
                'success',
                `${adaptedCount} clip${adaptedCount === 1 ? '' : 's'} adaptado${adaptedCount === 1 ? '' : 's'} al audio (${durationSec.toFixed(1)}s)`,
              );
            }
          }}
          onAdaptSingleClipToAudio={(clipId) => {
            const ok = timeline.adaptSingleClipToAudio(clipId);
            if (ok) {
              pushToast('success', 'Duración del clip adaptada al audio principal');
            }
          }}
          onSetClipTransition={timeline.setClipTransition}
          onUpsertKeyframe={timeline.upsertKeyframe}
          onDeleteKeyframe={timeline.removeKeyframe}
          onMoveKeyframe={timeline.moveKeyframe}
          onDuplicateKeyframe={timeline.duplicateKeyframe}
          onToggleKeyframeTrack={timeline.toggleKeyframeTrack}
          onLoadDemoComposition={() => {
            timeline.loadDemoTestComposition();
            pushToast(
              'success',
              'Composición de prueba cargada',
              'Escenarios, personajes con keyframes, efectos y subtítulos listos para reproducir.',
            );
          }}
          onOpenExportModal={videoExport.openExportModal}
          isExportModalOpen={videoExport.isOpen}
        />
      ) : (
      /* Main 3-Area Classic Studio Workspace (Stages 1–4 100% preserved) */
      <main className="mx-auto flex w-full max-w-[1680px] flex-1 flex-col gap-4 p-3.5 sm:p-4 lg:p-5">
        {/* Top Studio Split: A. Central Preview Window + B. Side Customization Panel */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_396px] lg:items-start">
          {/* A. Ventana Central de Previsualización (Escenario de Composición PixiJS + Subtítulos) */}
          <PreviewStage
            hasAudio={audioPlayer.state.track !== null}
            hasSubtitles={subtitles.blocks.length > 0}
            activeSubtitle={subtitles.activeBlock}
            effectiveStyle={activeStageStyle}
            currentTimeSec={audioPlayer.state.currentTimeSec}
            currentTimeMs={audioPlayer.state.currentTimeMs}
            durationSec={audioPlayer.state.durationSec}
            playbackStatus={audioPlayer.state.playbackStatus}
            aspectRatio={project.previewAspectRatio}
            showSafeGuides={project.showSafeGuides}
            scopeMode={scopeMode}
            previewElapsedMs={previewElapsedMs}
            characters={characters.stageCharacters}
            characterLibrary={characters.library}
            selectedCharacterId={characters.selectedCharacterId}
            characterAssetSources={characters.assetSources}
            isCharacterPanelActive={rightInspectorMode === 'characters'}
            onOpenCharactersPanel={() => setRightInspectorMode('characters')}
            onSelectCharacter={handleSelectCharacterFromStage}
            onUpdateCharacter={characters.updateCharacter}
            onRegisterCharacterRenderSink={handleRegisterCharacterRenderSink}
            sceneComposition={scenes.composition}
            sceneLibrary={scenes.library}
            previewingSceneId={scenes.previewingSceneId}
            resolvedSceneId={sceneTransitions.resolvedState.activeSceneId}
            resolvedSceneVariant={sceneTransitions.resolvedState.activeVariant}
            sceneTransitionVisual={sceneTransitions.transitionVisual}
            lightingTransitionOverlay={lighting.transitionOverlay}
            sceneAssetSources={scenes.assetSources}
            isScenePanelActive={rightInspectorMode === 'scenes'}
            onOpenScenesPanel={() => setRightInspectorMode('scenes')}
            onChangeAspectRatio={setPreviewAspectRatio}
            onToggleSafeGuides={() => setShowSafeGuides(!project.showSafeGuides)}
            onDragPositionChange={handleDragPositionChange}
          />

          {/* B. Panel Lateral de Personalización (Subtítulos | Personajes | Escenarios) */}
          <div className="flex flex-col gap-2.5">
            <div
              role="group"
              aria-label="Selector de módulo del panel lateral"
              className="grid grid-cols-3 gap-1 rounded-lg border border-[#233048] bg-[#111827] p-1"
            >
              <button
                type="button"
                onClick={() => setRightInspectorMode('subtitles')}
                aria-pressed={rightInspectorMode === 'subtitles'}
                data-testid="inspector-mode-subtitles"
                className={`inline-flex items-center justify-center gap-1 rounded-md px-1.5 py-1.5 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                  rightInspectorMode === 'subtitles'
                    ? 'bg-[#1e2c45] text-[#eef3fb]'
                    : 'text-[#9fb0cb] hover:text-[#eef3fb]'
                }`}
              >
                <Type className="h-3.5 w-3.5 shrink-0 text-[#38bdf8]" aria-hidden="true" />
                <span>Subtítulos</span>
              </button>
              <button
                type="button"
                onClick={() => setRightInspectorMode('characters')}
                aria-pressed={rightInspectorMode === 'characters'}
                data-testid="inspector-mode-characters"
                className={`inline-flex items-center justify-center gap-1 rounded-md px-1.5 py-1.5 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                  rightInspectorMode === 'characters'
                    ? 'bg-[#0f2419] text-[#4ade80]'
                    : 'text-[#9fb0cb] hover:text-[#eef3fb]'
                }`}
              >
                <Users className="h-3.5 w-3.5 shrink-0 text-[#22c55e]" aria-hidden="true" />
                <span>
                  Personajes{characters.stageCharacters.length > 0 ? ` (${characters.stageCharacters.length})` : ''}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setRightInspectorMode('scenes')}
                aria-pressed={rightInspectorMode === 'scenes'}
                data-testid="inspector-mode-scenes"
                className={`inline-flex items-center justify-center gap-1 rounded-md px-1.5 py-1.5 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                  rightInspectorMode === 'scenes'
                    ? 'bg-[#1e1238] text-[#c4b5fd]'
                    : 'text-[#9fb0cb] hover:text-[#eef3fb]'
                }`}
              >
                <ImageIcon className="h-3.5 w-3.5 shrink-0 text-[#8b5cf6]" aria-hidden="true" />
                <span>Escenarios</span>
              </button>
            </div>

            {rightInspectorMode === 'subtitles' ? (
              <StyleInspectorPanel
                scopeMode={scopeMode}
                onChangeScopeMode={setScopeMode}
                targetBlock={targetBlockForInspector}
                effectiveStyle={inspectorStyle}
                customFonts={customFonts}
                favoriteColors={project.favoriteColors}
                customPresets={project.customPresets}
                isPreviewingAnimation={previewElapsedMs !== null}
                onStylePatch={handleStylePatch}
                onResetTypography={handleResetTypography}
                onApplyCurrentToAll={handleApplyCurrentToAll}
                onResetIndividualToGlobal={handleResetIndividualToGlobal}
                onImportFontFile={handleImportFontFile}
                onRemoveCustomFont={handleRemoveCustomFont}
                onToggleFavoriteColor={toggleFavoriteColor}
                onApplyPreset={handleApplyPreset}
                onSaveCustomPreset={handleSaveCustomPreset}
                onDuplicatePreset={handleDuplicatePreset}
                onRenameCustomPreset={renameCustomPreset}
                onDeleteCustomPreset={deleteCustomPreset}
                onTogglePreviewAnimation={handleTogglePreviewAnimation}
                onUpdateWordTimings={subtitles.updateBlockWordTimings}
              />
            ) : rightInspectorMode === 'characters' ? (
              <CharacterWorkspacePanel
                library={characters.library}
                stageCharacters={characters.stageCharacters}
                selectedCharacterId={characters.selectedCharacterId}
                liveSnapshots={characterLiveSnapshots}
                timedActions={characters.timedActions}
                missingAssets={characters.missingAssets}
                currentTimeSec={audioPlayer.state.currentTimeSec}
                durationSec={audioPlayer.state.durationSec}
                onSelectCharacter={characters.setSelectedCharacterId}
                onAddToStage={handleAddCharacterToStage}
                onOpenImporter={() => setIsCharacterImporterOpen(true)}
                onDeleteCustomCharacter={(libId) => {
                  void characters.deleteCustomCharacterFromLibrary(libId);
                  pushToast('info', 'Personaje eliminado de la biblioteca');
                }}
                onRelinkAsset={(libId, file) => void handleRelinkCharacterAsset(libId, file)}
                onUpdateCharacter={characters.updateCharacter}
                onUpdateLipSync={characters.updateCharacterLipSync}
                onUpdateDanceSync={characters.updateCharacterDanceSync}
                onTriggerManualAnimation={characters.triggerManualAnimation}
                onClearManualOverride={characters.clearManualOverride}
                onMoveLayer={characters.moveCharacterLayer}
                onDuplicate={(id) => {
                  const copy = characters.duplicateCharacter(id);
                  if (copy) pushToast('info', `Personaje duplicado (${copy.name})`);
                }}
                onDelete={(id) => {
                  characters.removeCharacter(id);
                  pushToast('info', 'Personaje retirado del escenario');
                }}
                onAddTimedAction={(act) => {
                  characters.addTimedAction(act);
                  pushToast('success', 'Acción temporal agregada');
                }}
                onDeleteTimedAction={characters.deleteTimedAction}
              />
            ) : (
              <SceneWorkspacePanel
                library={scenes.library}
                composition={scenes.composition}
                previewingSceneId={scenes.previewingSceneId}
                favoriteIds={scenes.favoriteIds}
                recentIds={scenes.recentIds}
                missingAssets={scenes.missingAssets}
                activeTransitionId={sceneTransitions.resolvedState.activeEntry?.id ?? null}
                currentTimeSec={audioPlayer.state.currentTimeSec}
                durationSec={audioPlayer.state.durationSec}
                onSelectScenario={(id) => {
                  const applied = scenes.selectScenario(id);
                  if (applied) {
                    pushToast('success', `Escenario "${applied.name}" aplicado`);
                  } else if (id === null) {
                    pushToast('info', 'Fondo retirado del escenario');
                  }
                }}
                onPreviewScenario={scenes.previewScenario}
                onToggleFavorite={scenes.toggleFavorite}
                onOpenBackgroundImporter={() => setIsBackgroundImporterOpen(true)}
                onOpenLayeredImporter={() => setIsLayeredImporterOpen(true)}
                onRenameCustomScene={(id, name) => void scenes.renameCustomScene(id, name)}
                onDeleteCustomScene={(id) => {
                  void scenes.deleteCustomScene(id);
                  pushToast('info', 'Fondo personalizado eliminado');
                }}
                onRelinkMissingAsset={(notice, file) => void handleRelinkSceneAsset(notice, file)}
                onSelectVariant={lighting.triggerVariantTransition}
                onUpdateLighting={lighting.updateLighting}
                onResetLighting={lighting.resetLighting}
                onUpdateLayer={scenes.updateLayer}
                onReorderLayer={scenes.reorderLayer}
                onToggleEffectType={environment.toggleEffectType}
                onUpdateEffect={environment.updateEffect}
                onRemoveEffect={environment.removeEffect}
                onClearAllEffects={environment.clearAllEffects}
                onApplySuggestedEffects={environment.applySuggestedEffects}
                onChangeQuality={environment.setQuality}
                onUpdateParallax={scenes.updateParallax}
                onUpdateAnimation={scenes.updateAnimation}
                onSetShowCharacterSafeZone={scenes.setShowCharacterSafeZone}
                onAddTransition={(input) => {
                  sceneTransitions.addTransition(input);
                  pushToast('success', `Transición hacia "${input.sceneName}" programada`);
                }}
                onDeleteTransition={sceneTransitions.deleteTransition}
              />
            )}
          </div>
        </div>

        {/* C. Panel Inferior de Reproducción, Importación y Subtítulos */}
        <div className="overflow-hidden rounded-lg border border-[#233048] bg-[#0d1321]">
          <AudioPlayerBar
            playerState={audioPlayer.state}
            subtitles={subtitles.blocks}
            onPlay={() => void audioPlayer.play()}
            onPause={audioPlayer.pause}
            onStop={audioPlayer.stop}
            onSkipBackward={() => audioPlayer.skip(-5)}
            onSkipForward={() => audioPlayer.skip(5)}
            onSeek={audioPlayer.seek}
            onVolumeChange={audioPlayer.setVolume}
            onToggleMute={audioPlayer.toggleMute}
          />
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[320px_minmax(0,1fr)] lg:items-start">
          {/* Importación local MP3 y SRT (Etapa 1 preservada al 100%) */}
          <aside
            aria-label="Panel de importación de archivos"
            className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-1"
          >
            <AudioImporterCard
              track={audioPlayer.state.track}
              loadStatus={audioPlayer.state.loadStatus}
              error={audioPlayer.state.error}
              expectedAudioFileName={expectedAudioFileName}
              onImportFile={handleImportAudio}
              onRequestRemove={handleRequestRemoveAudio}
            />

            <SubtitleImporterCard
              fileMeta={subtitles.fileMeta}
              blockCount={subtitles.blocks.length}
              errorCount={subtitles.errorCount}
              warningCount={subtitles.warningCount}
              loadStatus={subtitles.loadStatus}
              error={subtitles.error}
              onImportFile={handleImportSrt}
              onRequestRemove={handleRequestRemoveSubtitles}
              onExportSrt={handleExportSrt}
            />
          </aside>

          {/* Editor de subtítulos ampliado (Global/Individual + Copiar/Pegar estilo + Secciones) */}
          <SubtitleEditorPanel
            blocks={subtitles.blocks}
            selectedBlockId={subtitles.selectedBlockId}
            activeBlockId={subtitles.activeBlock?.id ?? null}
            errorCount={subtitles.errorCount}
            warningCount={subtitles.warningCount}
            hasCopiedStyle={copiedStyle !== null}
            onSelectAndJump={handleSelectAndJumpBlock}
            onUpdateText={subtitles.updateBlockText}
            onUpdateStartTime={subtitles.updateBlockStartTime}
            onUpdateEndTime={subtitles.updateBlockEndTime}
            onAddBlock={handleAddSubtitleBlock}
            onDuplicateBlock={handleDuplicateBlock}
            onRequestDeleteBlock={handleRequestDeleteBlock}
            onSortChronologically={handleSortChronologically}
            onUpdateSectionTag={subtitles.updateBlockSectionTag}
            onCopyStyle={handleCopyBlockStyle}
            onPasteStyle={handlePasteBlockStyle}
          />
        </div>
      </main>
      )}

      {/* Modals & Notifications */}
      <CharacterImporterModal
        open={isCharacterImporterOpen}
        onClose={() => setIsCharacterImporterOpen(false)}
        onSaveCharacter={handleSaveCustomCharacter}
      />

      <BackgroundImporterModal
        open={isBackgroundImporterOpen}
        onClose={() => setIsBackgroundImporterOpen(false)}
        onSave={handleSaveSingleBackground}
      />

      <LayeredSceneImporterModal
        open={isLayeredImporterOpen}
        onClose={() => setIsLayeredImporterOpen(false)}
        onSave={handleSaveLayeredScene}
      />

      <OpenProjectModal
        open={isOpenProjectModalOpen}
        currentProjectId={project.id}
        projects={savedProjects}
        onClose={() => setIsOpenProjectModalOpen(false)}
        onSelectProject={handleSelectSavedProject}
        onDuplicateProject={handleDuplicateSavedProject}
        onDeleteProject={handleDeleteSavedProject}
      />

      <ExportVideoModal
        open={videoExport.isOpen}
        view={videoExport.view}
        snapshot={videoExport.snapshot}
        config={videoExport.config}
        capabilities={videoExport.capabilities}
        isProbingCapabilities={videoExport.isProbingCapabilities}
        localFfmpegCapabilities={videoExport.localFfmpegCapabilities}
        isProbingLocalFfmpeg={videoExport.isProbingLocalFfmpeg}
        progress={videoExport.progress}
        fullResult={videoExport.fullResult}
        sampleResult={videoExport.sampleResult}
        activeJobKind={videoExport.activeJobKind}
        isExporting={videoExport.isExporting}
        previewTimeSec={videoExport.previewTimeSec}
        checkpoints={videoExport.checkpoints}
        exactTotalFrames={videoExport.exactTotalFrames}
        sizeEstimate={videoExport.sizeEstimate}
        memoryAssessment={videoExport.memoryAssessment}
        validationIssues={videoExport.validationIssues}
        hasBlockingValidationError={videoExport.hasBlockingValidationError}
        lastBannerNotice={videoExport.lastBannerNotice}
        onClose={videoExport.closeExportModal}
        onResetToConfig={videoExport.resetToConfig}
        onChangePreviewTime={videoExport.setPreviewTimeSec}
        onUpdateConfig={videoExport.updateConfig}
        onApplyResolutionPreset={videoExport.applyResolutionPreset}
        onSelectAspectCategory={videoExport.setAspectCategory}
        onSetCustomDimensions={videoExport.setCustomDimensions}
        onApplyQualityProfile={videoExport.applyQualityProfile}
        onApplySocialPreset={videoExport.applySocialPreset}
        onSelectFps={videoExport.setFps}
        onSelectFormat={videoExport.setFormat}
        onSelectRenderEngine={videoExport.setRenderEngine}
        onSelectHardwareAcceleration={videoExport.setHardwareAcceleration}
        onSelectFfmpegEncoder={videoExport.setFfmpegEncoder}
        onRefreshLocalFfmpeg={() => videoExport.refreshLocalFfmpegCapabilities(true)}
        onRenderPreviewFrame={videoExport.renderPreviewFrameToCanvas}
        onRegisterLiveProgressCanvas={videoExport.registerLiveProgressCanvas}
        onStartFullExport={videoExport.startFullExport}
        onStartSampleExport={videoExport.startSampleExport}
        onCancelExport={videoExport.cancelExport}
        onDownloadResult={videoExport.downloadExportResult}
      />

      <ConfirmDialog
        open={pendingConfirm !== null}
        title={pendingConfirm?.title ?? ''}
        description={pendingConfirm?.description ?? ''}
        confirmLabel={pendingConfirm?.confirmLabel}
        destructive={pendingConfirm?.destructive}
        onConfirm={() => pendingConfirm?.onConfirm()}
        onCancel={() => setPendingConfirm(null)}
      />

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
