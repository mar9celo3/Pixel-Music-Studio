/**
 * Stage 4 Layered Scenario Composition types.
 * Layers 1..4 represent background/scenery layers behind Characters (Layer 5),
 * Ambient Effects (Layer 6, configurable behind/front of characters), and Subtitles (Layer 7).
 */

export type SceneLayerRole = 'sky' | 'far' | 'mid' | 'foreground';

export type ImageFitMode = 'contain' | 'cover' | 'stretch' | 'original';

export interface SceneLayerItem {
  id: string;
  name: string;
  role: SceneLayerRole;
  /** Numeric stack order among scenery layers (lower renders behind higher) */
  order: number;
  visible: boolean;
  /** Opacity 0..1 */
  opacity: number;
  /** Scale multiplier 0.25..3.0 */
  scale: number;
  /** Horizontal offset in stage percentage (-50..50) */
  offsetX: number;
  /** Vertical offset in stage percentage (-50..50) */
  offsetY: number;
  /** Independent parallax depth multiplier (0 = static sky, 1.5 = fast foreground) */
  parallaxFactor: number;
  /** Image fit behavior */
  fitMode: ImageFitMode;
  /** Asset source reference: built-in synthetic key or IndexedDB blob ID */
  assetKey: string;
  /** Optional custom IndexedDB blob ID if imported by user */
  customBlobId?: string;
  /** Original file name for asset relinking/manifest */
  fileName?: string;
}

export const SCENE_LAYER_ROLE_LABELS_ES: Record<SceneLayerRole, string> = {
  sky: 'Capa 1 · Cielo',
  far: 'Capa 2 · Fondo lejano',
  mid: 'Capa 3 · Fondo intermedio',
  foreground: 'Capa 4 · Primer plano',
};

export const SCENE_LAYER_DEFAULT_PARALLAX: Record<SceneLayerRole, number> = {
  sky: 0.08,
  far: 0.28,
  mid: 0.62,
  foreground: 1.05,
};

export const IMAGE_FIT_MODE_LABELS_ES: Record<ImageFitMode, string> = {
  contain: 'Ajustar',
  cover: 'Rellenar',
  stretch: 'Estirar',
  original: 'Original',
};
