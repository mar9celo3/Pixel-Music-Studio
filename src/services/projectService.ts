import type { ProjectData, SavedProjectSummary } from '../types/project';
import type { SubtitleVisualSettings } from '../types/subtitle';
import { validateSubtitleBlocks } from './subtitleParser';
import { DEFAULT_FAVORITE_COLORS, DEFAULT_SUBTITLE_STYLE } from './subtitleStyleService';
import { createDefaultSceneComposition } from './sceneService';
import { createEmptyTimelineData, normalizeTimelineData } from './timelineService';

export const PROJECT_SCHEMA_VERSION = 5;
const STORAGE_KEY_PROJECTS = 'pixel_music_studio_projects_v1';
const STORAGE_KEY_LAST_PROJECT_ID = 'pixel_music_studio_last_project_id_v1';

export const DEFAULT_VISUAL_SETTINGS: SubtitleVisualSettings = {
  fontFamily: 'pixel',
  fontSizeScale: 1,
  positionY: 'bottom',
};

/**
 * Storage abstraction prepared for future IndexedDB migration (Stage 3+ media bundles).
 * Currently implemented via browser localStorage storing lightweight JSON metadata only
 * (never stores raw MP3 audio binaries or base64 image payloads).
 */
export interface IProjectStorageRepository {
  listSummaries(): SavedProjectSummary[];
  loadProject(id: string): ProjectData | null;
  saveProject(project: ProjectData): ProjectData;
  duplicateProject(id: string): ProjectData | null;
  renameProject(id: string, nextName: string): ProjectData | null;
  deleteProject(id: string): void;
  getLastProjectId(): string | null;
  setLastProjectId(id: string | null): void;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export function generateProjectId(): string {
  return `proj_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function createEmptyProject(name = 'Proyecto sin título'): ProjectData {
  const now = new Date().toISOString();
  return {
    id: generateProjectId(),
    schemaVersion: PROJECT_SCHEMA_VERSION,
    name,
    createdAt: now,
    updatedAt: now,
    audioFileName: null,
    audioDurationSec: 0,
    subtitleFileName: null,
    subtitles: [],
    visualSettings: { ...DEFAULT_VISUAL_SETTINGS },
    globalStyle: { ...DEFAULT_SUBTITLE_STYLE },
    previewAspectRatio: '16:9',
    showSafeGuides: false,
    favoriteColors: [...DEFAULT_FAVORITE_COLORS],
    customPresets: [],
    characters: [],
    characterActions: [],
    characterAssetManifest: [],
    sceneComposition: createDefaultSceneComposition(),
    sceneAssetManifest: [],
    timeline: createEmptyTimelineData(),
    playbackPositionSec: 0,
    volume: 0.85,
    extensions: {
      sceneId: null,
      ambientEffects: [],
      timelineVersion: 2,
    },
  };
}

export class LocalStorageProjectRepository implements IProjectStorageRepository {
  private storage: StorageLike;

  constructor(storage?: StorageLike) {
    this.storage = storage ?? window.localStorage;
  }

  private readAllMap(): Record<string, ProjectData> {
    try {
      const raw = this.storage.getItem(STORAGE_KEY_PROJECTS);
      if (!raw) return {};
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return {};
      return parsed as Record<string, ProjectData>;
    } catch {
      return {};
    }
  }

  private writeAllMap(map: Record<string, ProjectData>): void {
    try {
      this.storage.setItem(STORAGE_KEY_PROJECTS, JSON.stringify(map));
    } catch {
      throw new Error(
        'No se pudo guardar el proyecto en el almacenamiento local del navegador (espacio insuficiente o modo privado).',
      );
    }
  }

  public listSummaries(): SavedProjectSummary[] {
    const all = this.readAllMap();
    return Object.values(all)
      .map((proj) => ({
        id: proj.id,
        name: proj.name,
        audioFileName: proj.audioFileName,
        subtitleFileName: proj.subtitleFileName,
        subtitleCount: Array.isArray(proj.subtitles) ? proj.subtitles.length : 0,
        updatedAt: proj.updatedAt,
      }))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  public loadProject(id: string): ProjectData | null {
    const all = this.readAllMap();
    const found = all[id];
    if (!found) return null;

    return {
      ...createEmptyProject(found.name),
      ...found,
      visualSettings: {
        ...DEFAULT_VISUAL_SETTINGS,
        ...(found.visualSettings ?? {}),
      },
      globalStyle: {
        ...DEFAULT_SUBTITLE_STYLE,
        ...(found.globalStyle ?? {}),
      },
      previewAspectRatio:
        found.previewAspectRatio === '9:16' || found.previewAspectRatio === '1:1'
          ? found.previewAspectRatio
          : '16:9',
      showSafeGuides: Boolean(found.showSafeGuides),
      favoriteColors:
        Array.isArray(found.favoriteColors) && found.favoriteColors.length > 0
          ? found.favoriteColors
          : [...DEFAULT_FAVORITE_COLORS],
      customPresets: Array.isArray(found.customPresets) ? found.customPresets : [],
      characters: Array.isArray(found.characters) ? found.characters : [],
      characterActions: Array.isArray(found.characterActions) ? found.characterActions : [],
      characterAssetManifest: Array.isArray(found.characterAssetManifest)
        ? found.characterAssetManifest
        : [],
      sceneComposition: found.sceneComposition
        ? {
            ...createDefaultSceneComposition(),
            ...found.sceneComposition,
            lighting: {
              ...createDefaultSceneComposition().lighting,
              ...(found.sceneComposition.lighting ?? {}),
            },
            parallax: {
              ...createDefaultSceneComposition().parallax,
              ...(found.sceneComposition.parallax ?? {}),
            },
            animation: {
              ...createDefaultSceneComposition().animation,
              ...(found.sceneComposition.animation ?? {}),
            },
            layers: Array.isArray(found.sceneComposition.layers)
              ? found.sceneComposition.layers
              : [],
            effects: Array.isArray(found.sceneComposition.effects)
              ? found.sceneComposition.effects
              : [],
            transitions: Array.isArray(found.sceneComposition.transitions)
              ? found.sceneComposition.transitions
              : [],
          }
        : createDefaultSceneComposition(),
      sceneAssetManifest: Array.isArray(found.sceneAssetManifest)
        ? found.sceneAssetManifest
        : [],
      timeline: normalizeTimelineData(found.timeline),
      subtitles: Array.isArray(found.subtitles) ? validateSubtitleBlocks(found.subtitles) : [],
      playbackPositionSec: Number.isFinite(found.playbackPositionSec)
        ? Math.max(0, found.playbackPositionSec)
        : 0,
      volume: Number.isFinite(found.volume) ? Math.max(0, Math.min(1, found.volume)) : 0.85,
    };
  }

  public saveProject(project: ProjectData): ProjectData {
    const all = this.readAllMap();
    const safeSceneComp = project.sceneComposition
      ? {
          ...createDefaultSceneComposition(),
          ...project.sceneComposition,
        }
      : createDefaultSceneComposition();

    const updated: ProjectData = {
      ...project,
      schemaVersion: PROJECT_SCHEMA_VERSION,
      name: project.name.trim() || 'Proyecto sin título',
      updatedAt: new Date().toISOString(),
      // Strictly exclude any audio/image binaries; keep lightweight metadata only
      audioFileName: project.audioFileName,
      audioDurationSec: Number.isFinite(project.audioDurationSec) ? project.audioDurationSec : 0,
      globalStyle: {
        ...DEFAULT_SUBTITLE_STYLE,
        ...project.globalStyle,
      },
      favoriteColors: Array.isArray(project.favoriteColors)
        ? project.favoriteColors
        : [...DEFAULT_FAVORITE_COLORS],
      customPresets: Array.isArray(project.customPresets) ? project.customPresets : [],
      characters: Array.isArray(project.characters) ? project.characters : [],
      characterActions: Array.isArray(project.characterActions) ? project.characterActions : [],
      characterAssetManifest: Array.isArray(project.characterAssetManifest)
        ? project.characterAssetManifest
        : [],
      sceneComposition: safeSceneComp,
      sceneAssetManifest: Array.isArray(project.sceneAssetManifest)
        ? project.sceneAssetManifest
        : [],
      timeline: normalizeTimelineData(project.timeline),
      playbackPositionSec: Number.isFinite(project.playbackPositionSec)
        ? Math.max(0, project.playbackPositionSec)
        : 0,
      volume: Number.isFinite(project.volume) ? Math.max(0, Math.min(1, project.volume)) : 0.85,
      extensions: {
        ...(project.extensions ?? {}),
        sceneId: safeSceneComp.sceneId,
        timelineVersion: 2,
      },
    };

    all[updated.id] = updated;
    this.writeAllMap(all);
    this.setLastProjectId(updated.id);
    return updated;
  }

  public duplicateProject(id: string): ProjectData | null {
    const source = this.loadProject(id);
    if (!source) return null;
    const now = new Date().toISOString();
    const copy: ProjectData = {
      ...structuredClone(source),
      id: generateProjectId(),
      name: `${source.name} (Copia)`,
      createdAt: now,
      updatedAt: now,
    };
    return this.saveProject(copy);
  }

  public renameProject(id: string, nextName: string): ProjectData | null {
    const trimmed = nextName.trim();
    if (!trimmed) return null;
    const source = this.loadProject(id);
    if (!source) return null;
    return this.saveProject({ ...source, name: trimmed });
  }

  public deleteProject(id: string): void {
    const all = this.readAllMap();
    if (all[id]) {
      delete all[id];
      this.writeAllMap(all);
    }
    if (this.getLastProjectId() === id) {
      this.setLastProjectId(null);
    }
  }

  public getLastProjectId(): string | null {
    try {
      return this.storage.getItem(STORAGE_KEY_LAST_PROJECT_ID);
    } catch {
      return null;
    }
  }

  public setLastProjectId(id: string | null): void {
    try {
      if (id) {
        this.storage.setItem(STORAGE_KEY_LAST_PROJECT_ID, id);
      } else {
        this.storage.removeItem(STORAGE_KEY_LAST_PROJECT_ID);
      }
    } catch {
      // Ignore storage failures for last-opened pointer
    }
  }
}

let defaultProjectRepo: IProjectStorageRepository | null = null;

export function getProjectRepository(): IProjectStorageRepository {
  if (!defaultProjectRepo) {
    defaultProjectRepo = new LocalStorageProjectRepository();
  }
  return defaultProjectRepo;
}
