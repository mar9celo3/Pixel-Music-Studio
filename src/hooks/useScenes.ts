import { useCallback, useEffect, useRef, useState } from 'react';
import {
  buildBackgroundThumbnailDataUrl,
  loadBackgroundImageFromBlob,
} from '../services/backgroundImporter';
import {
  getBuiltInDemoSceneMetadata,
  getDemoLayerAssetKey,
  getDemoSceneBundle,
  hydrateBuiltInHdSceneAssets,
  isHdDemoScene,
} from '../services/demoScenarios';
import {
  createCustomLayerItem,
  moveLayerOrder,
  normalizeLayerOrders,
  updateLayerItem,
} from '../services/layerService';
import {
  buildSceneAssetManifest,
  createDefaultSceneComposition,
  generateCustomSceneId,
  generateSceneBlobId,
  loadSceneLibraryPrefs,
  saveSceneLibraryPrefs,
} from '../services/sceneService';
import { getSceneAssetStorage } from '../services/sceneStorage';
import type { LightingVariantId } from '../types/lighting';
import type {
  ActiveSceneComposition,
  ParallaxSettings,
  SceneAnimationSettings,
  SceneAssetManifestEntry,
  SceneCategoryId,
  SceneLibraryItem,
} from '../types/scene';
import type { ImageFitMode, SceneLayerItem, SceneLayerRole } from '../types/sceneLayer';

interface UseScenesOptions {
  onChanged?: () => void;
}

export interface SaveSingleBackgroundInput {
  name: string;
  category: SceneCategoryId;
  file: File;
  fitMode: ImageFitMode;
  scale: number;
  offsetX: number;
  offsetY: number;
}

export interface SaveLayeredSceneInput {
  name: string;
  category: SceneCategoryId;
  layers: Array<{
    name: string;
    role: SceneLayerRole;
    order: number;
    file: File;
    visible: boolean;
    opacity: number;
    scale: number;
    offsetX: number;
    offsetY: number;
    parallaxFactor: number;
    fitMode: ImageFitMode;
  }>;
}

export interface MissingSceneAssetNotice {
  sceneId: string;
  name: string;
  blobId: string;
  fileName: string;
}

export function useScenes(options: UseScenesOptions = {}) {
  const storage = getSceneAssetStorage();
  const onChangedRef = useRef(options.onChanged);
  onChangedRef.current = options.onChanged;

  const [library, setLibrary] = useState<SceneLibraryItem[]>(() => {
    const demos = getBuiltInDemoSceneMetadata();
    return demos.map((demo) => {
      const bundle = demo.demoThemeKey
        ? getDemoSceneBundle(demo.id, demo.demoThemeKey, demo.defaultVariant)
        : null;
      return {
        ...demo,
        thumbnailDataUrl: bundle?.thumbnailDataUrl || demo.thumbnailDataUrl,
      };
    });
  });

  const [composition, setComposition] = useState<ActiveSceneComposition>(() =>
    createDefaultSceneComposition(),
  );
  const [previewingSceneId, setPreviewingSceneId] = useState<string | null>(null);
  const [favoriteIds, setFavoriteIds] = useState<string[]>(() => loadSceneLibraryPrefs().favoriteIds);
  const [recentIds, setRecentIds] = useState<string[]>(() => loadSceneLibraryPrefs().recentIds);
  const [missingAssets, setMissingAssets] = useState<MissingSceneAssetNotice[]>([]);
  const [assetSources, setAssetSources] = useState<
    Record<string, HTMLCanvasElement | HTMLImageElement>
  >({});

  const libraryRef = useRef(library);
  libraryRef.current = library;
  const compositionRef = useRef(composition);
  compositionRef.current = composition;

  // Register demo layer canvases for a given scenario + variant on demand
  const ensureDemoAssetsForScene = useCallback(
    (scene: SceneLibraryItem, variant: LightingVariantId) => {
      if (!scene.isDemo || isHdDemoScene(scene) || !scene.demoThemeKey) return;
      const bundle = getDemoSceneBundle(scene.id, scene.demoThemeKey, variant);
      if (!bundle) return;

      const entries: Record<string, HTMLCanvasElement> = {};
      (['sky', 'far', 'mid', 'foreground'] as SceneLayerRole[]).forEach((role) => {
        entries[getDemoLayerAssetKey(scene.id, variant, role)] = bundle.layerCanvases[role];
      });
      setAssetSources((prev) => ({ ...prev, ...entries }));
    },
    [],
  );

  // Hydrate initial demo assets + custom IndexedDB scenes on mount
  useEffect(() => {
    let cancelled = false;

    // Pre-register default variants for demo scenarios
    const initialSources: Record<string, HTMLCanvasElement | HTMLImageElement> = {};
    for (const item of libraryRef.current) {
      if (item.isDemo && item.demoThemeKey) {
        const bundle = getDemoSceneBundle(item.id, item.demoThemeKey, item.defaultVariant);
        if (bundle) {
          (['sky', 'far', 'mid', 'foreground'] as SceneLayerRole[]).forEach((role) => {
            initialSources[getDemoLayerAssetKey(item.id, item.defaultVariant, role)] =
              bundle.layerCanvases[role];
          });
        }
      }
    }
    setAssetSources((prev) => ({ ...initialSources, ...prev }));

    // Hydrate built-in High-Definition (Alta Calidad) scenario images asynchronously
    void hydrateBuiltInHdSceneAssets().then((hdSources) => {
      if (cancelled || Object.keys(hdSources).length === 0) return;
      setAssetSources((prev) => ({ ...prev, ...hdSources }));
    });

    void (async () => {
      const customScenes = await storage.listCustomScenes();
      if (cancelled) return;

      const loadedScenes: SceneLibraryItem[] = [];
      const customSources: Record<string, HTMLCanvasElement | HTMLImageElement> = {};

      for (const scene of customScenes) {
        let allOk = true;
        const decodedForThumb: HTMLImageElement[] = [];

        for (const layer of scene.layers) {
          if (layer.customBlobId) {
            const blob = await storage.getBlob(layer.customBlobId);
            if (blob) {
              try {
                const img = await loadBackgroundImageFromBlob(blob);
                customSources[layer.assetKey] = img;
                decodedForThumb.push(img);
              } catch {
                allOk = false;
              }
            } else {
              allOk = false;
            }
          }
        }

        const thumb =
          scene.thumbnailDataUrl ||
          (decodedForThumb.length > 0 ? buildBackgroundThumbnailDataUrl(decodedForThumb) : '');

        loadedScenes.push({
          ...scene,
          assetStatus: allOk ? 'loaded' : 'missing',
          thumbnailDataUrl: thumb,
        });
      }

      if (cancelled) return;
      if (Object.keys(customSources).length > 0) {
        setAssetSources((prev) => ({ ...prev, ...customSources }));
      }
      setLibrary((prev) => {
        const demosOnly = prev.filter((s) => !s.isCustom);
        const next = [...demosOnly, ...loadedScenes];
        libraryRef.current = next;
        return next;
      });
    })();

    return () => {
      cancelled = true;
    };
  }, [storage]);

  // Ensure demo assets exist whenever active scenario, previewing scenario, or variant changes
  useEffect(() => {
    const activeIds = new Set<string>();
    if (composition.sceneId) activeIds.add(composition.sceneId);
    if (previewingSceneId) activeIds.add(previewingSceneId);
    for (const tr of composition.transitions) {
      activeIds.add(tr.sceneId);
    }

    for (const id of activeIds) {
      const item = libraryRef.current.find((s) => s.id === id);
      if (!item || !item.isDemo) continue;
      ensureDemoAssetsForScene(item, item.defaultVariant);
      if (id === composition.sceneId) {
        ensureDemoAssetsForScene(item, composition.lighting.variant);
      }
      for (const tr of composition.transitions) {
        if (tr.sceneId === id) {
          ensureDemoAssetsForScene(item, tr.variant);
        }
      }
    }
  }, [
    composition.lighting.variant,
    composition.sceneId,
    composition.transitions,
    ensureDemoAssetsForScene,
    previewingSceneId,
  ]);

  const markRecent = useCallback((sceneId: string) => {
    setRecentIds((prev) => {
      const next = [sceneId, ...prev.filter((id) => id !== sceneId)].slice(0, 16);
      saveSceneLibraryPrefs({ favoriteIds, recentIds: next });
      return next;
    });
  }, [favoriteIds]);

  const toggleFavorite = useCallback((sceneId: string) => {
    setFavoriteIds((prev) => {
      const exists = prev.includes(sceneId);
      const next = exists ? prev.filter((id) => id !== sceneId) : [sceneId, ...prev];
      saveSceneLibraryPrefs({ favoriteIds: next, recentIds });
      return next;
    });
  }, [recentIds]);

  const selectScenario = useCallback(
    (sceneIdOrItem: string | SceneLibraryItem | null) => {
      setPreviewingSceneId(null);

      if (!sceneIdOrItem) {
        setComposition((prev) => ({ ...prev, sceneId: null, layers: [] }));
        onChangedRef.current?.();
        return null;
      }

      const item =
        typeof sceneIdOrItem === 'string'
          ? libraryRef.current.find((s) => s.id === sceneIdOrItem)
          : sceneIdOrItem;
      if (!item) return null;

      const isHd = isHdDemoScene(item);
      if (item.isDemo && !isHd) {
        ensureDemoAssetsForScene(item, item.defaultVariant);
      }

      const clonedLayers = normalizeLayerOrders(
        item.layers.map((l) => ({
          ...l,
          assetKey:
            item.isDemo && !isHd
              ? getDemoLayerAssetKey(item.id, item.defaultVariant, l.role)
              : l.assetKey,
        })),
      );

      setComposition((prev) => ({
        ...prev,
        sceneId: item.id,
        lighting: {
          ...prev.lighting,
          variant: item.defaultVariant,
        },
        layers: clonedLayers,
      }));
      markRecent(item.id);
      onChangedRef.current?.();
      return item;
    },
    [ensureDemoAssetsForScene, markRecent],
  );

  const previewScenario = useCallback(
    (sceneId: string | null) => {
      if (sceneId) {
        const item = libraryRef.current.find((s) => s.id === sceneId);
        if (item?.isDemo) {
          ensureDemoAssetsForScene(item, item.defaultVariant);
        }
      }
      setPreviewingSceneId((prev) => (prev === sceneId ? null : sceneId));
    },
    [ensureDemoAssetsForScene],
  );

  const updateCompositionLighting = useCallback(
    (nextLighting: ActiveSceneComposition['lighting']) => {
      setComposition((prev) => {
        const activeScene = libraryRef.current.find((s) => s.id === prev.sceneId);
        let nextLayers = prev.layers;

        // If switching variant on a pixel-art demo scenario, swap layer asset keys to dedicated variant art
        if (
          activeScene?.isDemo &&
          !isHdDemoScene(activeScene) &&
          nextLighting.variant !== prev.lighting.variant
        ) {
          ensureDemoAssetsForScene(activeScene, nextLighting.variant);
          nextLayers = prev.layers.map((l) => ({
            ...l,
            assetKey: getDemoLayerAssetKey(activeScene.id, nextLighting.variant, l.role),
          }));
        }

        return {
          ...prev,
          lighting: nextLighting,
          layers: nextLayers,
        };
      });
      onChangedRef.current?.();
    },
    [ensureDemoAssetsForScene],
  );

  const updateLayer = useCallback((layerId: string, patch: Partial<SceneLayerItem>) => {
    setComposition((prev) => ({
      ...prev,
      layers: updateLayerItem(prev.layers, layerId, patch),
    }));
    onChangedRef.current?.();
  }, []);

  const reorderLayer = useCallback(
    (layerId: string, direction: 'up' | 'down' | 'top' | 'bottom') => {
      setComposition((prev) => ({
        ...prev,
        layers: moveLayerOrder(prev.layers, layerId, direction),
      }));
      onChangedRef.current?.();
    },
    [],
  );

  const updateParallax = useCallback((patch: Partial<ParallaxSettings>) => {
    setComposition((prev) => ({
      ...prev,
      parallax: { ...prev.parallax, ...patch },
    }));
    onChangedRef.current?.();
  }, []);

  const updateAnimation = useCallback((patch: Partial<SceneAnimationSettings>) => {
    setComposition((prev) => ({
      ...prev,
      animation: { ...prev.animation, ...patch },
    }));
    onChangedRef.current?.();
  }, []);

  const setEffects = useCallback((effects: ActiveSceneComposition['effects']) => {
    setComposition((prev) => ({ ...prev, effects }));
    onChangedRef.current?.();
  }, []);

  const setQuality = useCallback((quality: ActiveSceneComposition['quality']) => {
    setComposition((prev) => ({ ...prev, quality }));
    onChangedRef.current?.();
  }, []);

  const setTransitions = useCallback((transitions: ActiveSceneComposition['transitions']) => {
    setComposition((prev) => ({ ...prev, transitions }));
    onChangedRef.current?.();
  }, []);

  const setShowCharacterSafeZone = useCallback((show: boolean) => {
    setComposition((prev) => ({ ...prev, showCharacterSafeZone: show }));
  }, []);

  const saveSingleBackground = useCallback(
    async (input: SaveSingleBackgroundInput, applyImmediately: boolean): Promise<SceneLibraryItem> => {
      const sceneId = generateCustomSceneId();
      const blobId = generateSceneBlobId();
      const img = await loadBackgroundImageFromBlob(input.file);
      const thumbnailDataUrl = buildBackgroundThumbnailDataUrl([img]);

      const layer: SceneLayerItem = {
        ...createCustomLayerItem({
          id: `${sceneId}_bg_0`,
          name: 'Fondo principal',
          role: 'far',
          order: 0,
          blobId,
          fileName: input.file.name,
          fitMode: input.fitMode,
        }),
        scale: input.scale,
        offsetX: input.offsetX,
        offsetY: input.offsetY,
        parallaxFactor: 0.35,
      };

      const item: SceneLibraryItem = {
        id: sceneId,
        name: input.name.trim() || input.file.name.replace(/\.[^.]+$/, ''),
        category: input.category,
        description: `Fondo personalizado (${img.naturalWidth}×${img.naturalHeight}px · ${input.file.name}).`,
        isDemo: false,
        isCustom: true,
        isLayered: false,
        assetStatus: 'loaded',
        variants: [
          { id: 'day', label: 'Día', group: 'day', hasDedicatedArt: false },
          { id: 'sunset', label: 'Atardecer', group: 'sunset', hasDedicatedArt: false },
          { id: 'night', label: 'Noche', group: 'night', hasDedicatedArt: false },
        ],
        defaultVariant: 'day',
        layers: [layer],
        thumbnailDataUrl,
        defaultFitMode: input.fitMode,
        createdAt: new Date().toISOString(),
      };

      await storage.saveCustomScene(item, [
        { blobId, fileName: input.file.name, blob: input.file },
      ]);
      setAssetSources((prev) => ({ ...prev, [layer.assetKey]: img }));
      const nextLib = [...libraryRef.current, item];
      libraryRef.current = nextLib;
      setLibrary(nextLib);

      if (applyImmediately) {
        selectScenario(item);
      }
      return item;
    },
    [selectScenario, storage],
  );

  const saveLayeredScene = useCallback(
    async (input: SaveLayeredSceneInput, applyImmediately: boolean): Promise<SceneLibraryItem> => {
      const sceneId = generateCustomSceneId();
      const layerItems: SceneLayerItem[] = [];
      const blobsToStore: Array<{ blobId: string; fileName: string; blob: Blob }> = [];
      const decodedImages: HTMLImageElement[] = [];
      const newSources: Record<string, HTMLImageElement> = {};

      const sortedInput = [...input.layers].sort((a, b) => a.order - b.order);

      for (let i = 0; i < sortedInput.length; i += 1) {
        const entry = sortedInput[i];
        const blobId = generateSceneBlobId();
        const img = await loadBackgroundImageFromBlob(entry.file);
        decodedImages.push(img);

        const layerItem: SceneLayerItem = {
          ...createCustomLayerItem({
            id: `${sceneId}_layer_${i}`,
            name: entry.name,
            role: entry.role,
            order: i,
            blobId,
            fileName: entry.file.name,
            fitMode: entry.fitMode,
          }),
          visible: entry.visible,
          opacity: entry.opacity,
          scale: entry.scale,
          offsetX: entry.offsetX,
          offsetY: entry.offsetY,
          parallaxFactor: entry.parallaxFactor,
        };

        layerItems.push(layerItem);
        blobsToStore.push({ blobId, fileName: entry.file.name, blob: entry.file });
        newSources[layerItem.assetKey] = img;
      }

      const thumbnailDataUrl = buildBackgroundThumbnailDataUrl(decodedImages);

      const item: SceneLibraryItem = {
        id: sceneId,
        name: input.name.trim() || 'Escenario por capas',
        category: input.category,
        description: `Escenario personalizado con ${layerItems.length} capas independientes.`,
        isDemo: false,
        isCustom: true,
        isLayered: true,
        assetStatus: 'loaded',
        variants: [
          { id: 'day', label: 'Día', group: 'day', hasDedicatedArt: false },
          { id: 'sunset', label: 'Atardecer', group: 'sunset', hasDedicatedArt: false },
          { id: 'night', label: 'Noche', group: 'night', hasDedicatedArt: false },
        ],
        defaultVariant: 'day',
        layers: layerItems,
        thumbnailDataUrl,
        defaultFitMode: 'cover',
        createdAt: new Date().toISOString(),
      };

      await storage.saveCustomScene(item, blobsToStore);
      setAssetSources((prev) => ({ ...prev, ...newSources }));
      const nextLib = [...libraryRef.current, item];
      libraryRef.current = nextLib;
      setLibrary(nextLib);

      if (applyImmediately) {
        selectScenario(item);
      }
      return item;
    },
    [selectScenario, storage],
  );

  const renameCustomScene = useCallback(
    async (sceneId: string, nextName: string) => {
      const trimmed = nextName.trim();
      if (!trimmed) return;
      const target = libraryRef.current.find((s) => s.id === sceneId && s.isCustom);
      if (!target) return;
      const updated: SceneLibraryItem = { ...target, name: trimmed };
      await storage.updateCustomSceneMeta(updated);
      setLibrary((prev) => {
        const next = prev.map((s) => (s.id === sceneId ? updated : s));
        libraryRef.current = next;
        return next;
      });
    },
    [storage],
  );

  const deleteCustomScene = useCallback(
    async (sceneId: string) => {
      const target = libraryRef.current.find((s) => s.id === sceneId && s.isCustom);
      if (!target) return;
      const blobIds = target.layers
        .map((l) => l.customBlobId)
        .filter((id): id is string => Boolean(id));

      await storage.deleteCustomScene(sceneId, blobIds);
      setLibrary((prev) => {
        const next = prev.filter((s) => s.id !== sceneId);
        libraryRef.current = next;
        return next;
      });
      if (compositionRef.current.sceneId === sceneId) {
        setComposition((prev) => ({ ...prev, sceneId: null, layers: [] }));
        onChangedRef.current?.();
      }
    },
    [storage],
  );

  const relinkMissingSceneBlob = useCallback(
    async (notice: MissingSceneAssetNotice, file: File) => {
      const img = await loadBackgroundImageFromBlob(file);
      await storage.saveRelinkedBlob(notice.blobId, notice.sceneId, file.name, file);
      const assetKey = `custom_blob:${notice.blobId}`;
      setAssetSources((prev) => ({ ...prev, [assetKey]: img }));
      setMissingAssets((prev) => prev.filter((m) => m.blobId !== notice.blobId));
      setLibrary((prev) => {
        const next = prev.map((s) =>
          s.id === notice.sceneId ? { ...s, assetStatus: 'loaded' as const } : s,
        );
        libraryRef.current = next;
        return next;
      });
    },
    [storage],
  );

  const getAssetManifest = useCallback(
    (): SceneAssetManifestEntry[] => buildSceneAssetManifest(compositionRef.current, libraryRef.current),
    [],
  );

  const restoreProjectScene = useCallback(
    async (
      savedComposition: ActiveSceneComposition | undefined,
      manifest: SceneAssetManifestEntry[] | undefined,
    ) => {
      setPreviewingSceneId(null);
      const nextComp = savedComposition
        ? {
            ...createDefaultSceneComposition(),
            ...savedComposition,
            lighting: {
              ...createDefaultSceneComposition().lighting,
              ...(savedComposition.lighting ?? {}),
            },
            parallax: {
              ...createDefaultSceneComposition().parallax,
              ...(savedComposition.parallax ?? {}),
            },
            animation: {
              ...createDefaultSceneComposition().animation,
              ...(savedComposition.animation ?? {}),
            },
            layers: Array.isArray(savedComposition.layers) ? savedComposition.layers : [],
            effects: Array.isArray(savedComposition.effects) ? savedComposition.effects : [],
            transitions: Array.isArray(savedComposition.transitions)
              ? savedComposition.transitions
              : [],
          }
        : createDefaultSceneComposition();

      // Re-hydrate demo assets if active scene is a built-in demo
      if (nextComp.sceneId) {
        const item = libraryRef.current.find((s) => s.id === nextComp.sceneId);
        if (item?.isDemo) {
          ensureDemoAssetsForScene(item, nextComp.lighting.variant);
        }
      }

      setComposition(nextComp);

      // Detect missing custom IndexedDB scene blobs
      const missing: MissingSceneAssetNotice[] = [];
      for (const entry of manifest ?? []) {
        for (let i = 0; i < entry.blobIds.length; i += 1) {
          const blobId = entry.blobIds[i];
          const exists = await storage.hasBlob(blobId);
          if (!exists) {
            missing.push({
              sceneId: entry.sceneId,
              name: entry.name,
              blobId,
              fileName: entry.fileNames[i] ?? 'fondo.png',
            });
          }
        }
      }
      setMissingAssets(missing);
    },
    [ensureDemoAssetsForScene, storage],
  );

  const resetSceneComposition = useCallback(() => {
    setPreviewingSceneId(null);
    setComposition(createDefaultSceneComposition());
    setMissingAssets([]);
  }, []);

  return {
    library,
    composition,
    previewingSceneId,
    favoriteIds,
    recentIds,
    missingAssets,
    assetSources,
    selectScenario,
    previewScenario,
    toggleFavorite,
    updateCompositionLighting,
    updateLayer,
    reorderLayer,
    updateParallax,
    updateAnimation,
    setEffects,
    setQuality,
    setTransitions,
    setShowCharacterSafeZone,
    saveSingleBackground,
    saveLayeredScene,
    renameCustomScene,
    deleteCustomScene,
    relinkMissingSceneBlob,
    getAssetManifest,
    restoreProjectScene,
    resetSceneComposition,
  };
}
