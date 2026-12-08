/**
 * sceneService — Pure business logic for Stage 4 Scenario Library filtering, sorting,
 * default composition state, favorites/recents metadata, and project asset manifests.
 */

import { DEFAULT_LIGHTING_SETTINGS } from '../engines/LightingEngine';
import { DEFAULT_PARALLAX_SETTINGS } from '../engines/ParallaxEngine';
import type {
  ActiveSceneComposition,
  SceneAnimationSettings,
  SceneAssetManifestEntry,
  SceneCategoryId,
  SceneLibraryItem,
  SceneSortMode,
} from '../types/scene';
import { SCENE_CATEGORY_LABELS_ES } from '../types/scene';

const STORAGE_KEY_SCENE_PREFS = 'pixel_music_studio_scene_prefs_v1';

export const DEFAULT_SCENE_ANIMATION_SETTINGS: SceneAnimationSettings = {
  enabled: true,
  speed: 1.0,
  animatedSky: true,
  animatedWater: true,
  animatedProps: true,
  animatedLights: true,
};

export function createDefaultSceneComposition(): ActiveSceneComposition {
  return {
    sceneId: null,
    lighting: { ...DEFAULT_LIGHTING_SETTINGS },
    layers: [],
    effects: [],
    parallax: { ...DEFAULT_PARALLAX_SETTINGS },
    animation: { ...DEFAULT_SCENE_ANIMATION_SETTINGS },
    transitions: [],
    quality: 'medium',
    showCharacterSafeZone: false,
  };
}

export function generateCustomSceneId(): string {
  return `custom_scene_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

export function generateSceneBlobId(): string {
  return `scene_blob_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function generateSceneTransitionId(): string {
  return `scene_tr_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

export function generateEnvironmentEffectId(): string {
  return `env_fx_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

export interface SceneFilterOptions {
  category: SceneCategoryId | 'all';
  bitDepth?: 'all' | '16bit' | '32bit' | 'hd';
  searchQuery: string;
  onlyFavorites: boolean;
  sortMode: SceneSortMode;
  favoriteIds: string[];
  recentIds: string[];
}

export function filterAndSortScenes(
  library: SceneLibraryItem[],
  opts: SceneFilterOptions,
): SceneLibraryItem[] {
  const q = opts.searchQuery.trim().toLowerCase();
  const favSet = new Set(opts.favoriteIds);
  const recentOrder = new Map<string, number>();
  opts.recentIds.forEach((id, idx) => recentOrder.set(id, idx));

  const filtered = library.filter((item) => {
    if (opts.category !== 'all') {
      if (opts.category === 'custom') {
        if (!item.isCustom) return false;
      } else if (item.category !== opts.category) {
        return false;
      }
    }
    if (opts.bitDepth && opts.bitDepth !== 'all') {
      const effectiveDepth = item.bitDepth ?? '16bit';
      if (!item.isCustom && effectiveDepth !== opts.bitDepth) return false;
    }
    if (opts.onlyFavorites && !favSet.has(item.id)) {
      return false;
    }
    if (q) {
      const qualityTokens = item.bitDepth === 'hd' ? 'alta calidad hd ilustracion' : item.bitDepth ?? '';
      const hay = `${item.name} ${item.subTag ?? ''} ${qualityTokens} ${item.description} ${SCENE_CATEGORY_LABELS_ES[item.category]}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  return filtered.sort((a, b) => {
    if (opts.sortMode === 'favorites') {
      const fa = favSet.has(a.id) ? 0 : 1;
      const fb = favSet.has(b.id) ? 0 : 1;
      if (fa !== fb) return fa - fb;
      return a.name.localeCompare(b.name, 'es');
    }
    if (opts.sortMode === 'recent') {
      const ra = recentOrder.has(a.id) ? recentOrder.get(a.id)! : 9999;
      const rb = recentOrder.has(b.id) ? recentOrder.get(b.id)! : 9999;
      if (ra !== rb) return ra - rb;
      return a.name.localeCompare(b.name, 'es');
    }
    if (opts.sortMode === 'category') {
      const ca = SCENE_CATEGORY_LABELS_ES[a.category];
      const cb = SCENE_CATEGORY_LABELS_ES[b.category];
      const cmp = ca.localeCompare(cb, 'es');
      return cmp !== 0 ? cmp : a.name.localeCompare(b.name, 'es');
    }
    return a.name.localeCompare(b.name, 'es');
  });
}

export function buildSceneAssetManifest(
  composition: ActiveSceneComposition,
  library: SceneLibraryItem[],
): SceneAssetManifestEntry[] {
  const referencedIds = new Set<string>();
  if (composition.sceneId) referencedIds.add(composition.sceneId);
  for (const tr of composition.transitions) {
    referencedIds.add(tr.sceneId);
  }

  const entries: SceneAssetManifestEntry[] = [];
  for (const sceneId of referencedIds) {
    const item = library.find((s) => s.id === sceneId);
    if (!item || !item.isCustom) continue;
    const blobIds: string[] = [];
    const fileNames: string[] = [];
    for (const layer of item.layers) {
      if (layer.customBlobId) {
        blobIds.push(layer.customBlobId);
        fileNames.push(layer.fileName || `${item.name}.png`);
      }
    }
    entries.push({
      sceneId: item.id,
      name: item.name,
      blobIds,
      fileNames,
    });
  }
  return entries;
}

export interface StoredScenePrefs {
  favoriteIds: string[];
  recentIds: string[];
}

export function loadSceneLibraryPrefs(): StoredScenePrefs {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return { favoriteIds: [], recentIds: [] };
    }
    const raw = window.localStorage.getItem(STORAGE_KEY_SCENE_PREFS);
    if (!raw) return { favoriteIds: [], recentIds: [] };
    const parsed = JSON.parse(raw) as Partial<StoredScenePrefs>;
    return {
      favoriteIds: Array.isArray(parsed.favoriteIds) ? parsed.favoriteIds : [],
      recentIds: Array.isArray(parsed.recentIds) ? parsed.recentIds : [],
    };
  } catch {
    return { favoriteIds: [], recentIds: [] };
  }
}

export function saveSceneLibraryPrefs(prefs: StoredScenePrefs): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(STORAGE_KEY_SCENE_PREFS, JSON.stringify(prefs));
  } catch {
    // Ignore private mode quota errors
  }
}
