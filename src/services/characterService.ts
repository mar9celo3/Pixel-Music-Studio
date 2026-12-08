/**
 * Character factory, stage instance transform helpers, layer management, and manifest utilities.
 */

import { DEFAULT_DANCE_SYNC_SETTINGS } from '../engines/DanceSyncEngine';
import { DEFAULT_LIP_SYNC_SETTINGS } from '../engines/LipSyncEngine';
import type {
  CharacterAssetManifestEntry,
  StageCharacterInstance,
} from '../types/character';
import type { CharacterTimedAction } from '../types/characterAction';
import type { CharacterLibraryItem } from '../types/spritesheet';

let charInstanceCounter = 0;

export function generateCharacterInstanceId(): string {
  charInstanceCounter += 1;
  return `char_${Date.now().toString(36)}_${charInstanceCounter.toString(36)}_${Math.random()
    .toString(36)
    .slice(2, 5)}`;
}

export function generateCustomCharacterLibraryId(): string {
  return `custom_char_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

export function generateTimedActionId(): string {
  return `act_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

/**
 * Clamps character relative stage coordinates cleanly within the visible canvas.
 */
export function clampCharacterPosition(x: number, y: number): { x: number; y: number } {
  const safeX = Number.isFinite(x) ? x : 50;
  const safeY = Number.isFinite(y) ? y : 56;
  return {
    x: Math.round(Math.max(6, Math.min(94, safeX)) * 10) / 10,
    y: Math.round(Math.max(10, Math.min(90, safeY)) * 10) / 10,
  };
}

/**
 * Creates a brand-new stage character instance with smart horizontal spacing so
 * multiple added characters stand neatly side-by-side instead of overlapping directly.
 */
export function createStageCharacterInstance(
  libraryItem: CharacterLibraryItem,
  existingInstances: StageCharacterInstance[],
): StageCharacterInstance {
  const slotOffsets = [50, 32, 68, 22, 78, 42, 58];
  const slotX = slotOffsets[existingInstances.length % slotOffsets.length];
  const maxZ = existingInstances.reduce((acc, c) => Math.max(acc, c.zIndex), 0);
  const sameNameCount = existingInstances.filter((c) => c.libraryId === libraryItem.id).length;

  const pos = libraryItem.defaultPosition
    ? clampCharacterPosition(libraryItem.defaultPosition.x, libraryItem.defaultPosition.y)
    : { x: slotX, y: 54 };

  return {
    id: generateCharacterInstanceId(),
    libraryId: libraryItem.id,
    name: sameNameCount > 0 ? `${libraryItem.name} #${sameNameCount + 1}` : libraryItem.name,
    x: pos.x,
    y: pos.y,
    scale: Math.max(0.4, Math.min(3.5, libraryItem.defaultScale || 1.4)),
    rotation: 0,
    flipX: false,
    opacity: 1,
    zIndex: maxZ + 1,
    subtitleLayer: 'behind-subtitles',
    currentAnimation: 'IDLE',
    animationSpeed: 1,
    loop: true,
    isPlaying: true,
    startFrameOffset: 0,
    controlMode: 'auto',
    autoSyncEnabled: true,
    manualOverrideAnimation: null,
    lipSync: { ...DEFAULT_LIP_SYNC_SETTINGS },
    danceSync: { ...DEFAULT_DANCE_SYNC_SETTINGS },
  };
}

/**
 * Duplicates an existing stage character with an independent ID, slightly shifted position,
 * and deep-copied lipSync/danceSync settings so states are never accidentally shared.
 */
export function duplicateStageCharacterInstance(
  source: StageCharacterInstance,
  existingInstances: StageCharacterInstance[],
): StageCharacterInstance {
  const maxZ = existingInstances.reduce((acc, c) => Math.max(acc, c.zIndex), 0);
  const pos = clampCharacterPosition(source.x + 8, source.y);

  return {
    ...source,
    id: generateCharacterInstanceId(),
    name: `${source.name} (Copia)`,
    x: pos.x,
    y: pos.y,
    zIndex: maxZ + 1,
    manualOverrideAnimation: null,
    lipSync: { ...source.lipSync },
    danceSync: { ...source.danceSync },
  };
}

/**
 * Brings a character to the front (highest zIndex) or sends it to the back (lowest zIndex).
 */
export function reorderCharacterLayer(
  instances: StageCharacterInstance[],
  instanceId: string,
  direction: 'front' | 'back' | 'forward' | 'backward',
): StageCharacterInstance[] {
  const sorted = [...instances].sort((a, b) => a.zIndex - b.zIndex);
  const idx = sorted.findIndex((c) => c.id === instanceId);
  if (idx === -1) return instances;

  const [item] = sorted.splice(idx, 1);

  if (direction === 'front') {
    sorted.push(item);
  } else if (direction === 'back') {
    sorted.unshift(item);
  } else if (direction === 'forward') {
    sorted.splice(Math.min(sorted.length, idx + 1), 0, item);
  } else {
    sorted.splice(Math.max(0, idx - 1), 0, item);
  }

  return sorted.map((c, orderIdx) => ({
    ...c,
    zIndex: orderIdx + 1,
  }));
}

/**
 * Builds the lightweight asset manifest stored in ProjectData (localStorage) so we can
 * detect missing custom spritesheets when reopening a project later.
 */
export function buildCharacterAssetManifest(
  instances: StageCharacterInstance[],
  library: CharacterLibraryItem[],
): CharacterAssetManifestEntry[] {
  const usedIds = new Set(instances.map((i) => i.libraryId));
  const manifest: CharacterAssetManifestEntry[] = [];

  for (const libId of usedIds) {
    const item = library.find((l) => l.id === libId);
    if (item) {
      manifest.push({
        libraryId: item.id,
        name: item.name,
        fileName: item.spritesheet.fileName,
        isCustom: item.isCustom,
      });
    }
  }
  return manifest;
}

/**
 * Validates timed actions belonging to a character (filters out deleted characters).
 */
export function pruneOrphanedTimedActions(
  actions: CharacterTimedAction[],
  instances: StageCharacterInstance[],
): CharacterTimedAction[] {
  const validIds = new Set(instances.map((c) => c.id));
  return actions.filter((a) => validIds.has(a.characterInstanceId));
}
