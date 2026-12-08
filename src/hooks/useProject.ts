import { useCallback, useState } from 'react';
import {
  createEmptyProject,
  DEFAULT_VISUAL_SETTINGS,
  getProjectRepository,
} from '../services/projectService';
import { DEFAULT_SUBTITLE_STYLE } from '../services/subtitleStyleService';
import type { ProjectData, ProjectSaveStatus, SavedProjectSummary } from '../types/project';
import type { SubtitleBlock, SubtitleVisualSettings } from '../types/subtitle';
import type {
  PreviewAspectRatio,
  SubtitleStyle,
  SubtitleStylePreset,
} from '../types/style';
import type { CharacterAssetManifestEntry, StageCharacterInstance } from '../types/character';
import type { CharacterTimedAction } from '../types/characterAction';
import type { ActiveSceneComposition, SceneAssetManifestEntry } from '../types/scene';
import type { TimelineProjectData } from '../types/timeline';

export function useProject() {
  const repo = getProjectRepository();

  const [project, setProject] = useState<ProjectData>(() => createEmptyProject());
  const [saveStatus, setSaveStatus] = useState<ProjectSaveStatus>('unsaved');
  const [savedProjects, setSavedProjects] = useState<SavedProjectSummary[]>(() =>
    repo.listSummaries(),
  );
  const [expectedAudioFileName, setExpectedAudioFileName] = useState<string | null>(null);

  const refreshSavedList = useCallback(() => {
    setSavedProjects(repo.listSummaries());
  }, [repo]);

  const markModified = useCallback(() => {
    setSaveStatus((prev) => (prev === 'unsaved' ? 'unsaved' : 'modified'));
  }, []);

  const setProjectName = useCallback(
    (name: string) => {
      setProject((prev) => ({ ...prev, name }));
      markModified();
    },
    [markModified],
  );

  const setVisualSettings = useCallback(
    (updater: Partial<SubtitleVisualSettings>) => {
      setProject((prev) => ({
        ...prev,
        visualSettings: {
          ...prev.visualSettings,
          ...updater,
        },
      }));
      markModified();
    },
    [markModified],
  );

  const updateGlobalStyle = useCallback(
    (patch: Partial<SubtitleStyle>) => {
      setProject((prev) => ({
        ...prev,
        globalStyle: {
          ...prev.globalStyle,
          ...patch,
        },
      }));
      markModified();
    },
    [markModified],
  );

  const replaceGlobalStyle = useCallback(
    (nextStyle: SubtitleStyle) => {
      setProject((prev) => ({
        ...prev,
        globalStyle: { ...nextStyle },
      }));
      markModified();
    },
    [markModified],
  );

  const setPreviewAspectRatio = useCallback(
    (previewAspectRatio: PreviewAspectRatio) => {
      setProject((prev) => ({ ...prev, previewAspectRatio }));
      markModified();
    },
    [markModified],
  );

  const setShowSafeGuides = useCallback(
    (showSafeGuides: boolean) => {
      setProject((prev) => ({ ...prev, showSafeGuides }));
      markModified();
    },
    [markModified],
  );

  const toggleFavoriteColor = useCallback(
    (hexColor: string) => {
      const normalized = hexColor.toLowerCase();
      setProject((prev) => {
        const exists = prev.favoriteColors.some((c) => c.toLowerCase() === normalized);
        const favoriteColors = exists
          ? prev.favoriteColors.filter((c) => c.toLowerCase() !== normalized)
          : [normalized, ...prev.favoriteColors].slice(0, 16);
        return { ...prev, favoriteColors };
      });
      markModified();
    },
    [markModified],
  );

  const saveCustomPreset = useCallback(
    (name: string, style: SubtitleStyle, description = 'Estilo personalizado') => {
      const preset: SubtitleStylePreset = {
        id: `custom_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
        name: name.trim() || 'Mi estilo',
        description,
        builtIn: false,
        style: { ...style },
      };
      setProject((prev) => ({
        ...prev,
        customPresets: [preset, ...prev.customPresets],
      }));
      markModified();
      return preset;
    },
    [markModified],
  );

  const duplicatePreset = useCallback(
    (source: SubtitleStylePreset) => {
      const copy: SubtitleStylePreset = {
        id: `custom_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
        name: `${source.name} (Copia)`,
        description: source.description,
        builtIn: false,
        style: { ...source.style },
      };
      setProject((prev) => ({
        ...prev,
        customPresets: [copy, ...prev.customPresets],
      }));
      markModified();
      return copy;
    },
    [markModified],
  );

  const renameCustomPreset = useCallback(
    (id: string, nextName: string) => {
      const trimmed = nextName.trim();
      if (!trimmed) return;
      setProject((prev) => ({
        ...prev,
        customPresets: prev.customPresets.map((p) =>
          p.id === id ? { ...p, name: trimmed } : p,
        ),
      }));
      markModified();
    },
    [markModified],
  );

  const deleteCustomPreset = useCallback(
    (id: string) => {
      setProject((prev) => ({
        ...prev,
        customPresets: prev.customPresets.filter((p) => p.id !== id),
      }));
      markModified();
    },
    [markModified],
  );

  const saveCurrentProject = useCallback(
    (snapshot: {
      audioFileName: string | null;
      audioDurationSec: number;
      subtitleFileName: string | null;
      subtitles: SubtitleBlock[];
      characters: StageCharacterInstance[];
      characterActions: CharacterTimedAction[];
      characterAssetManifest: CharacterAssetManifestEntry[];
      sceneComposition?: ActiveSceneComposition;
      sceneAssetManifest?: SceneAssetManifestEntry[];
      timeline?: TimelineProjectData;
      playbackPositionSec: number;
      volume: number;
    }) => {
      setSaveStatus('saving');
      const payload: ProjectData = {
        ...project,
        audioFileName: snapshot.audioFileName ?? expectedAudioFileName,
        audioDurationSec: snapshot.audioDurationSec,
        subtitleFileName: snapshot.subtitleFileName,
        subtitles: snapshot.subtitles,
        characters: snapshot.characters,
        characterActions: snapshot.characterActions,
        characterAssetManifest: snapshot.characterAssetManifest,
        sceneComposition: snapshot.sceneComposition ?? project.sceneComposition,
        sceneAssetManifest: snapshot.sceneAssetManifest ?? project.sceneAssetManifest,
        timeline: snapshot.timeline ?? project.timeline,
        playbackPositionSec: snapshot.playbackPositionSec,
        volume: snapshot.volume,
      };
      const persisted = repo.saveProject(payload);
      setProject(persisted);
      setSaveStatus('saved');
      refreshSavedList();
      return persisted;
    },
    [expectedAudioFileName, project, refreshSavedList, repo],
  );

  const openSavedProject = useCallback(
    (id: string): ProjectData | null => {
      const loaded = repo.loadProject(id);
      if (!loaded) return null;
      setProject(loaded);
      setSaveStatus('saved');
      setExpectedAudioFileName(loaded.audioFileName);
      repo.setLastProjectId(loaded.id);
      return loaded;
    },
    [repo],
  );

  const duplicateSavedProject = useCallback(
    (id: string): ProjectData | null => {
      const copy = repo.duplicateProject(id);
      if (!copy) return null;
      refreshSavedList();
      return copy;
    },
    [refreshSavedList, repo],
  );

  const renameSavedProject = useCallback(
    (id: string, nextName: string): ProjectData | null => {
      const renamed = repo.renameProject(id, nextName);
      if (!renamed) return null;
      if (project.id === id) {
        setProject((prev) => ({ ...prev, name: renamed.name }));
      }
      refreshSavedList();
      return renamed;
    },
    [project.id, refreshSavedList, repo],
  );

  const deleteSavedProject = useCallback(
    (id: string) => {
      repo.deleteProject(id);
      refreshSavedList();
      if (project.id === id) {
        setSaveStatus('unsaved');
      }
    },
    [project.id, refreshSavedList, repo],
  );

  const getLastSavedProjectId = useCallback(() => repo.getLastProjectId(), [repo]);

  const resetToNewProject = useCallback(() => {
    const fresh = createEmptyProject();
    fresh.visualSettings = { ...DEFAULT_VISUAL_SETTINGS };
    fresh.globalStyle = { ...DEFAULT_SUBTITLE_STYLE };
    setProject(fresh);
    setSaveStatus('unsaved');
    setExpectedAudioFileName(null);
    repo.setLastProjectId(null);
    return fresh;
  }, [repo]);

  return {
    project,
    saveStatus,
    savedProjects,
    expectedAudioFileName,
    setExpectedAudioFileName,
    markModified,
    setProjectName,
    setVisualSettings,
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
    renameSavedProject,
    deleteSavedProject,
    getLastSavedProjectId,
    resetToNewProject,
    refreshSavedList,
  };
}
