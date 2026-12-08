import { useCallback, useEffect, useRef, useState } from 'react';
import {
  buildCharacterAssetManifest,
  clampCharacterPosition,
  createStageCharacterInstance,
  duplicateStageCharacterInstance,
  generateCustomCharacterLibraryId,
  generateTimedActionId,
  pruneOrphanedTimedActions,
  reorderCharacterLayer,
} from '../services/characterService';
import { getCharacterAssetStorage } from '../services/characterStorage';
import {
  getBuiltInDemoMetadata,
  getDemoSpritesheetAsset,
  hydrateBuiltInExternalCharacterAssets,
  isDemoCharacterId,
} from '../services/demoSpritesheets';
import {
  extractSpritesheetThumbnail,
  loadImageFromBlob,
} from '../services/spritesheetService';
import type { AnimationCategory, CharacterAnimationDef } from '../types/animation';
import type {
  CharacterAssetManifestEntry,
  StageCharacterInstance,
} from '../types/character';
import type { CharacterTimedAction } from '../types/characterAction';
import type { CharacterLibraryItem, SpritesheetMetadata } from '../types/spritesheet';

interface UseCharactersOptions {
  onChanged?: () => void;
}

export interface SaveCustomCharacterInput {
  name: string;
  description: string;
  blob: Blob;
  spritesheet: SpritesheetMetadata;
  defaultScale: number;
  defaultFps: number;
  animations: Partial<Record<AnimationCategory, CharacterAnimationDef>>;
}

export interface MissingCharacterAssetNotice {
  libraryId: string;
  name: string;
  fileName: string;
}

export function useCharacters(options: UseCharactersOptions = {}) {
  const storage = getCharacterAssetStorage();
  const onChangedRef = useRef(options.onChanged);
  onChangedRef.current = options.onChanged;

  const [library, setLibrary] = useState<CharacterLibraryItem[]>(() => {
    const demos = getBuiltInDemoMetadata();
    return demos.map((demo) => {
      const generated = isDemoCharacterId(demo.id) ? getDemoSpritesheetAsset(demo.id) : null;
      return {
        ...demo,
        thumbnailDataUrl: generated?.thumbnailDataUrl || demo.thumbnailDataUrl,
      };
    });
  });

  const [stageCharacters, setStageCharacters] = useState<StageCharacterInstance[]>([]);
  const [selectedCharacterId, setSelectedCharacterId] = useState<string | null>(null);
  const [timedActions, setTimedActions] = useState<CharacterTimedAction[]>([]);
  const [missingAssets, setMissingAssets] = useState<MissingCharacterAssetNotice[]>([]);
  const [assetSources, setAssetSources] = useState<
    Record<string, { source: HTMLCanvasElement | HTMLImageElement; meta: SpritesheetMetadata }>
  >({});

  const libraryRef = useRef(library);
  libraryRef.current = library;
  const stageCharactersRef = useRef(stageCharacters);
  stageCharactersRef.current = stageCharacters;

  // Register built-in demo spritesheets & load custom characters from IndexedDB on mount
  useEffect(() => {
    let cancelled = false;

    const initialSources: Record<
      string,
      { source: HTMLCanvasElement | HTMLImageElement; meta: SpritesheetMetadata }
    > = {};
    const demos = getBuiltInDemoMetadata();
    for (const demo of demos) {
      if (isDemoCharacterId(demo.id)) {
        const asset = getDemoSpritesheetAsset(demo.id);
        if (asset) {
          initialSources[demo.id] = { source: asset.sheetCanvas, meta: demo.spritesheet };
        }
      }
    }
    setAssetSources((prev) => ({ ...initialSources, ...prev }));

    // Hydrate external built-in PNG character assets (e.g. Las Lilis official logo)
    void hydrateBuiltInExternalCharacterAssets().then((refreshed) => {
      if (cancelled || refreshed.length === 0) return;
      const metaById = new Map(demos.map((d) => [d.id, d.spritesheet]));
      const updatedSources: Record<
        string,
        { source: HTMLCanvasElement | HTMLImageElement; meta: SpritesheetMetadata }
      > = {};
      const updatedThumbs = new Map<string, string>();
      for (const entry of refreshed) {
        const meta = metaById.get(entry.id);
        if (meta) {
          updatedSources[entry.id] = { source: entry.asset.sheetCanvas, meta };
        }
        if (entry.asset.thumbnailDataUrl) {
          updatedThumbs.set(entry.id, entry.asset.thumbnailDataUrl);
        }
      }
      if (Object.keys(updatedSources).length > 0) {
        setAssetSources((prev) => ({ ...prev, ...updatedSources }));
      }
      if (updatedThumbs.size > 0) {
        setLibrary((prev) =>
          prev.map((c) => {
            const thumb = updatedThumbs.get(c.id);
            return thumb ? { ...c, thumbnailDataUrl: thumb } : c;
          }),
        );
      }
    });

    void (async () => {
      const customItems = await storage.listCustomCharacters();
      if (cancelled) return;

      const loadedItems: CharacterLibraryItem[] = [];
      const customSources: Record<
        string,
        { source: HTMLCanvasElement | HTMLImageElement; meta: SpritesheetMetadata }
      > = {};

      for (const item of customItems) {
        const blob = await storage.getSpritesheetBlob(item.id);
        if (blob) {
          try {
            const img = await loadImageFromBlob(blob);
            customSources[item.id] = { source: img, meta: item.spritesheet };
            loadedItems.push({ ...item, available: true, missingAsset: false });
          } catch {
            loadedItems.push({ ...item, available: false, missingAsset: true });
          }
        } else {
          loadedItems.push({ ...item, available: false, missingAsset: true });
        }
      }

      if (cancelled) return;
      if (Object.keys(customSources).length > 0) {
        setAssetSources((prev) => ({ ...prev, ...customSources }));
      }
      setLibrary((prev) => {
        const demoOnly = prev.filter((c) => !c.isCustom);
        return [...demoOnly, ...loadedItems];
      });
    })();

    return () => {
      cancelled = true;
    };
  }, [storage]);

  const addCharacterToStage = useCallback(
    (libraryIdOrItem: string | CharacterLibraryItem): StageCharacterInstance | null => {
      const item =
        typeof libraryIdOrItem === 'string'
          ? libraryRef.current.find((c) => c.id === libraryIdOrItem)
          : libraryIdOrItem;
      if (!item || !item.available) return null;

      const created = createStageCharacterInstance(item, stageCharactersRef.current);
      const next = [...stageCharactersRef.current, created];
      stageCharactersRef.current = next;
      setStageCharacters(next);
      setSelectedCharacterId(created.id);
      onChangedRef.current?.();
      return created;
    },
    [],
  );

  const updateCharacter = useCallback(
    (instanceId: string, patch: Partial<StageCharacterInstance>) => {
      setStageCharacters((prev) =>
        prev.map((c) => {
          if (c.id !== instanceId) return c;
          const next = { ...c, ...patch };
          if (patch.x !== undefined || patch.y !== undefined) {
            const clamped = clampCharacterPosition(next.x, next.y);
            next.x = clamped.x;
            next.y = clamped.y;
          }
          if (patch.scale !== undefined) {
            next.scale = Math.round(Math.max(0.3, Math.min(4, next.scale)) * 100) / 100;
          }
          if (patch.opacity !== undefined) {
            next.opacity = Math.max(0, Math.min(1, next.opacity));
          }
          if (patch.rotation !== undefined) {
            next.rotation = Math.max(-180, Math.min(180, Math.round(next.rotation)));
          }
          if (patch.animationSpeed !== undefined) {
            next.animationSpeed = Math.round(Math.max(0.25, Math.min(3, next.animationSpeed)) * 100) / 100;
          }
          return next;
        }),
      );
      onChangedRef.current?.();
    },
    [],
  );

  const updateCharacterLipSync = useCallback(
    (instanceId: string, patch: Partial<StageCharacterInstance['lipSync']>) => {
      setStageCharacters((prev) =>
        prev.map((c) => (c.id === instanceId ? { ...c, lipSync: { ...c.lipSync, ...patch } } : c)),
      );
      onChangedRef.current?.();
    },
    [],
  );

  const updateCharacterDanceSync = useCallback(
    (instanceId: string, patch: Partial<StageCharacterInstance['danceSync']>) => {
      setStageCharacters((prev) =>
        prev.map((c) =>
          c.id === instanceId ? { ...c, danceSync: { ...c.danceSync, ...patch } } : c,
        ),
      );
      onChangedRef.current?.();
    },
    [],
  );

  const triggerManualAnimation = useCallback(
    (instanceId: string, animation: AnimationCategory) => {
      setStageCharacters((prev) =>
        prev.map((c) => {
          if (c.id !== instanceId) return c;
          if (c.controlMode === 'manual' || !c.autoSyncEnabled) {
            return {
              ...c,
              currentAnimation: animation,
              manualOverrideAnimation: null,
              isPlaying: true,
            };
          }
          // In auto mode, set manualOverrideAnimation so it has priority while active
          return {
            ...c,
            currentAnimation: animation,
            manualOverrideAnimation: animation,
            isPlaying: true,
          };
        }),
      );
      onChangedRef.current?.();
    },
    [],
  );

  const clearManualOverride = useCallback((instanceId: string) => {
    setStageCharacters((prev) =>
      prev.map((c) =>
        c.id === instanceId && c.manualOverrideAnimation !== null
          ? { ...c, manualOverrideAnimation: null }
          : c,
      ),
    );
  }, []);

  const duplicateCharacter = useCallback((instanceId: string): StageCharacterInstance | null => {
    const source = stageCharactersRef.current.find((c) => c.id === instanceId);
    if (!source) return null;
    const copy = duplicateStageCharacterInstance(source, stageCharactersRef.current);
    const next = [...stageCharactersRef.current, copy];
    stageCharactersRef.current = next;
    setStageCharacters(next);
    setSelectedCharacterId(copy.id);
    onChangedRef.current?.();
    return copy;
  }, []);

  const removeCharacter = useCallback((instanceId: string) => {
    setStageCharacters((prev) => {
      const next = prev.filter((c) => c.id !== instanceId);
      setTimedActions((acts) => pruneOrphanedTimedActions(acts, next));
      return next;
    });
    setSelectedCharacterId((prev) => (prev === instanceId ? null : prev));
    onChangedRef.current?.();
  }, []);

  const moveCharacterLayer = useCallback(
    (instanceId: string, direction: 'front' | 'back' | 'forward' | 'backward') => {
      setStageCharacters((prev) => reorderCharacterLayer(prev, instanceId, direction));
      onChangedRef.current?.();
    },
    [],
  );

  const saveCustomCharacter = useCallback(
    async (input: SaveCustomCharacterInput): Promise<CharacterLibraryItem> => {
      const id = generateCustomCharacterLibraryId();
      const img = await loadImageFromBlob(input.blob);
      const thumbnailDataUrl = extractSpritesheetThumbnail(img, input.spritesheet);

      const item: CharacterLibraryItem = {
        id,
        name: input.name.trim() || 'Personaje personalizado',
        description:
          input.description.trim() ||
          `Spritesheet personalizado (${input.spritesheet.columns}×${input.spritesheet.rows}, ${input.spritesheet.frameWidth}×${input.spritesheet.frameHeight}px).`,
        isDemo: false,
        isCustom: true,
        available: true,
        missingAsset: false,
        spritesheet: input.spritesheet,
        defaultScale: Math.max(0.4, Math.min(3.5, input.defaultScale || 1.4)),
        defaultFps: Math.max(1, Math.min(30, input.defaultFps || 8)),
        animations: input.animations,
        thumbnailDataUrl,
        createdAt: new Date().toISOString(),
      };

      await storage.saveCustomCharacter(item, input.blob);
      setAssetSources((prev) => ({
        ...prev,
        [id]: { source: img, meta: item.spritesheet },
      }));
      const nextLib = [...libraryRef.current, item];
      libraryRef.current = nextLib;
      setLibrary(nextLib);
      return item;
    },
    [storage],
  );

  const deleteCustomCharacterFromLibrary = useCallback(
    async (libraryId: string) => {
      await storage.deleteCustomCharacter(libraryId);
      setLibrary((prev) => prev.filter((c) => c.id !== libraryId));
      setAssetSources((prev) => {
        const next = { ...prev };
        delete next[libraryId];
        return next;
      });
      setStageCharacters((prev) => prev.filter((c) => c.libraryId !== libraryId));
      onChangedRef.current?.();
    },
    [storage],
  );

  const relinkMissingAsset = useCallback(
    async (libraryId: string, file: File): Promise<boolean> => {
      const img = await loadImageFromBlob(file);
      const existingItem = library.find((c) => c.id === libraryId);

      const meta: SpritesheetMetadata = existingItem
        ? {
            ...existingItem.spritesheet,
            imageWidth: img.naturalWidth,
            imageHeight: img.naturalHeight,
            fileName: file.name,
            mimeType: file.type || 'image/png',
          }
        : {
            frameWidth: Math.min(64, img.naturalWidth),
            frameHeight: Math.min(64, img.naturalHeight),
            columns: Math.max(1, Math.floor(img.naturalWidth / Math.min(64, img.naturalWidth))),
            rows: Math.max(1, Math.floor(img.naturalHeight / Math.min(64, img.naturalHeight))),
            imageWidth: img.naturalWidth,
            imageHeight: img.naturalHeight,
            totalFrames:
              Math.max(1, Math.floor(img.naturalWidth / Math.min(64, img.naturalWidth))) *
              Math.max(1, Math.floor(img.naturalHeight / Math.min(64, img.naturalHeight))),
            mimeType: file.type || 'image/png',
            fileName: file.name,
          };

      const thumbnailDataUrl = extractSpritesheetThumbnail(img, meta);
      const restoredItem: CharacterLibraryItem = existingItem
        ? { ...existingItem, spritesheet: meta, available: true, missingAsset: false, thumbnailDataUrl }
        : {
            id: libraryId,
            name: file.name.replace(/\.(png|webp)$/i, ''),
            description: 'Recurso revinculado desde archivo local.',
            isDemo: false,
            isCustom: true,
            available: true,
            missingAsset: false,
            spritesheet: meta,
            defaultScale: 1.4,
            defaultFps: 8,
            animations: {
              IDLE: {
                id: 'IDLE',
                name: 'Reposo',
                startFrame: 0,
                endFrame: Math.max(0, meta.totalFrames - 1),
                fps: 8,
                loop: true,
                playbackMode: 'loop',
              },
            },
            thumbnailDataUrl,
            createdAt: new Date().toISOString(),
          };

      await storage.saveCustomCharacter(restoredItem, file);
      setAssetSources((prev) => ({
        ...prev,
        [libraryId]: { source: img, meta },
      }));
      setLibrary((prev) => {
        const exists = prev.some((c) => c.id === libraryId);
        return exists
          ? prev.map((c) => (c.id === libraryId ? restoredItem : c))
          : [...prev, restoredItem];
      });
      setMissingAssets((prev) => prev.filter((m) => m.libraryId !== libraryId));
      return true;
    },
    [library, storage],
  );

  // Timed Actions CRUD
  const addTimedAction = useCallback(
    (action: Omit<CharacterTimedAction, 'id'>): CharacterTimedAction => {
      const created: CharacterTimedAction = {
        ...action,
        id: generateTimedActionId(),
      };
      setTimedActions((prev) => [...prev, created].sort((a, b) => a.startMs - b.startMs));
      onChangedRef.current?.();
      return created;
    },
    [],
  );

  const deleteTimedAction = useCallback((actionId: string) => {
    setTimedActions((prev) => prev.filter((a) => a.id !== actionId));
    onChangedRef.current?.();
  }, []);

  const getAssetManifest = useCallback(
    (): CharacterAssetManifestEntry[] => buildCharacterAssetManifest(stageCharacters, library),
    [library, stageCharacters],
  );

  const restoreProjectCharacters = useCallback(
    async (
      savedCharacters: StageCharacterInstance[],
      savedActions: CharacterTimedAction[],
      manifest: CharacterAssetManifestEntry[],
    ) => {
      setStageCharacters(Array.isArray(savedCharacters) ? savedCharacters : []);
      setTimedActions(Array.isArray(savedActions) ? savedActions : []);
      setSelectedCharacterId(savedCharacters[0]?.id ?? null);

      // Detect any custom spritesheet assets referenced by the project that aren't in IndexedDB
      const missing: MissingCharacterAssetNotice[] = [];
      const referencedIds = new Set(savedCharacters.map((c) => c.libraryId));
      for (const libId of referencedIds) {
        if (isDemoCharacterId(libId)) continue;
        const hasBlob = await storage.hasSpritesheetBlob(libId);
        if (!hasBlob) {
          const entry = manifest.find((m) => m.libraryId === libId);
          missing.push({
            libraryId: libId,
            name: entry?.name ?? 'Personaje personalizado',
            fileName: entry?.fileName ?? 'spritesheet.png',
          });
        }
      }
      setMissingAssets(missing);
    },
    [storage],
  );

  const resetStageCharacters = useCallback(() => {
    setStageCharacters([]);
    setTimedActions([]);
    setSelectedCharacterId(null);
    setMissingAssets([]);
  }, []);

  return {
    library,
    stageCharacters,
    selectedCharacterId,
    setSelectedCharacterId,
    timedActions,
    missingAssets,
    assetSources,
    addCharacterToStage,
    updateCharacter,
    updateCharacterLipSync,
    updateCharacterDanceSync,
    triggerManualAnimation,
    clearManualOverride,
    duplicateCharacter,
    removeCharacter,
    moveCharacterLayer,
    saveCustomCharacter,
    deleteCustomCharacterFromLibrary,
    relinkMissingAsset,
    addTimedAction,
    deleteTimedAction,
    getAssetManifest,
    restoreProjectCharacters,
    resetStageCharacters,
  };
}
