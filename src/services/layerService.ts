/**
 * layerService — Pure helpers for reordering, updating, and cloning Stage 4 scenery layers.
 */

import {
  SCENE_LAYER_DEFAULT_PARALLAX,
  SCENE_LAYER_ROLE_LABELS_ES,
  type ImageFitMode,
  type SceneLayerItem,
  type SceneLayerRole,
} from '../types/sceneLayer';

export function normalizeLayerOrders(layers: SceneLayerItem[]): SceneLayerItem[] {
  return [...layers]
    .sort((a, b) => a.order - b.order)
    .map((layer, index) => ({ ...layer, order: index }));
}

export function moveLayerOrder(
  layers: SceneLayerItem[],
  layerId: string,
  direction: 'up' | 'down' | 'top' | 'bottom',
): SceneLayerItem[] {
  const sorted = normalizeLayerOrders(layers);
  const idx = sorted.findIndex((l) => l.id === layerId);
  if (idx === -1) return sorted;

  const target = sorted[idx];
  const rest = sorted.filter((l) => l.id !== layerId);

  if (direction === 'top') {
    return normalizeLayerOrders([...rest, target]);
  }
  if (direction === 'bottom') {
    return normalizeLayerOrders([target, ...rest]);
  }
  if (direction === 'up' && idx < sorted.length - 1) {
    const next = [...sorted];
    [next[idx], next[idx + 1]] = [next[idx + 1], next[idx]];
    return next.map((l, i) => ({ ...l, order: i }));
  }
  if (direction === 'down' && idx > 0) {
    const next = [...sorted];
    [next[idx], next[idx - 1]] = [next[idx - 1], next[idx]];
    return next.map((l, i) => ({ ...l, order: i }));
  }
  return sorted;
}

export function updateLayerItem(
  layers: SceneLayerItem[],
  layerId: string,
  patch: Partial<SceneLayerItem>,
): SceneLayerItem[] {
  return layers.map((layer) => {
    if (layer.id !== layerId) return layer;
    const next = { ...layer, ...patch };
    next.opacity = Math.max(0, Math.min(1, Number.isFinite(next.opacity) ? next.opacity : 1));
    next.scale = Math.max(0.25, Math.min(3, Number.isFinite(next.scale) ? next.scale : 1));
    next.offsetX = Math.max(-50, Math.min(50, Number.isFinite(next.offsetX) ? next.offsetX : 0));
    next.offsetY = Math.max(-50, Math.min(50, Number.isFinite(next.offsetY) ? next.offsetY : 0));
    next.parallaxFactor = Math.max(
      0,
      Math.min(2, Number.isFinite(next.parallaxFactor) ? next.parallaxFactor : 0.5),
    );
    return next;
  });
}

export function createCustomLayerItem(params: {
  id: string;
  name?: string;
  role: SceneLayerRole;
  order: number;
  blobId: string;
  fileName: string;
  fitMode?: ImageFitMode;
}): SceneLayerItem {
  return {
    id: params.id,
    name: params.name?.trim() || SCENE_LAYER_ROLE_LABELS_ES[params.role],
    role: params.role,
    order: params.order,
    visible: true,
    opacity: 1,
    scale: 1,
    offsetX: 0,
    offsetY: 0,
    parallaxFactor: SCENE_LAYER_DEFAULT_PARALLAX[params.role],
    fitMode: params.fitMode ?? 'cover',
    assetKey: `custom_blob:${params.blobId}`,
    customBlobId: params.blobId,
    fileName: params.fileName,
  };
}
