/**
 * Stage 4 Scenario Library, Parallax, Animation, and Scene Transition types.
 */

import type { EnvironmentEffectConfig, RenderQualityLevel } from './environmentEffect';
import type { LightingSettings, LightingVariantId, LightingVariantOption } from './lighting';
import type { ImageFitMode, SceneLayerItem } from './sceneLayer';

export type SceneCategoryId =
  | 'mountains'
  | 'beaches'
  | 'ports'
  | 'cities'
  | 'nature'
  | 'space'
  | 'theaters'
  | 'music_stages'
  | 'festive'
  | 'custom';

export type SceneSortMode = 'name' | 'category' | 'recent' | 'favorites';

export type ParallaxDirection = 'left' | 'right' | 'sway';

export interface ParallaxSettings {
  enabled: boolean;
  /** 0 to 2.0 */
  intensity: number;
  /** 0.1 to 3.0 */
  speed: number;
  direction: ParallaxDirection;
  /** Depth amplification 0.2 to 2.0 */
  depth: number;
  /** Gentle cinematic camera pan/sway toggle */
  cameraSway: boolean;
}

export interface SceneAnimationSettings {
  /** Master toggle to keep background animated or completely static */
  enabled: boolean;
  /** Global playback speed multiplier for built-in scenario animations (0.25 to 3.0) */
  speed: number;
  /** Individual toggles for animated elements inside scenarios */
  animatedSky: boolean;
  animatedWater: boolean;
  animatedProps: boolean;
  animatedLights: boolean;
}

export type SceneTransitionType =
  | 'fade'
  | 'fade-black'
  | 'fade-color'
  | 'slide-horizontal'
  | 'slide-vertical'
  | 'zoom'
  | 'instant';

export interface SceneTimedTransition {
  id: string;
  sceneId: string;
  sceneName: string;
  variant: LightingVariantId;
  /** Start time in song milliseconds */
  startMs: number;
  /** End time in song milliseconds */
  endMs: number;
  transitionType: SceneTransitionType;
  /** Transition duration in milliseconds */
  durationMs: number;
  /** Optional color used by 'fade-color' */
  transitionColor: string;
}

export interface SceneLibraryItem {
  id: string;
  name: string;
  category: SceneCategoryId;
  /** Optional special badge (e.g. 'Puerto de Valparaíso', 'Navideño') */
  subTag?: string;
  /** Visual fidelity tier ('16bit' = 320×180 SNES, '32bit' = 640×360 Hi-Bit, 'hd' = Alta Calidad no pixel art) */
  bitDepth?: '16bit' | '32bit' | 'hd';
  /** Direct high-definition image URL for built-in 'hd' scenarios */
  hdImageUrl?: string;
  description: string;
  /** True for built-in provisional demo scenarios (pixel art or HD) */
  isDemo: boolean;
  /** True for user-imported single backgrounds or custom layered scenes */
  isCustom: boolean;
  /** True for user-imported multi-layer PNG scenarios */
  isLayered: boolean;
  /** Explicit resource status so users know demo vs custom loaded assets */
  assetStatus: 'demo' | 'loaded' | 'pending' | 'missing';
  /** Built-in renderer theme key when isDemo is true */
  demoThemeKey?: string;
  /** Supported lighting variants for this scenario */
  variants: LightingVariantOption[];
  defaultVariant: LightingVariantId;
  /** Default layer stack (1 layer for single custom/HD image, 4 layers for demo pixel-art/layered scenes) */
  layers: SceneLayerItem[];
  /** Suggested environment effect types compatible with this scenario */
  suggestedEffects?: string[];
  /** Small preview thumbnail data URL or static image URL */
  thumbnailDataUrl: string;
  /** Default fit mode (primarily for single-image custom/HD backgrounds) */
  defaultFitMode?: ImageFitMode;
  createdAt: string;
}

/**
 * Persisted scenario composition stored in ProjectData (lightweight JSON only —
 * custom images are stored in IndexedDB via sceneStorage).
 */
export interface ActiveSceneComposition {
  /** Selected library scenario ID (null = clean Stage 1-3 grid background) */
  sceneId: string | null;
  /** Active lighting settings and variant */
  lighting: LightingSettings;
  /** Active ordered layers for the selected scenario */
  layers: SceneLayerItem[];
  /** Active ambient effects */
  effects: EnvironmentEffectConfig[];
  /** Parallax and gentle camera motion config */
  parallax: ParallaxSettings;
  /** Animated background settings */
  animation: SceneAnimationSettings;
  /** Timed scene changes synchronized with audio playback (Stage 5 timeline-ready) */
  transitions: SceneTimedTransition[];
  /** Global particle/effect performance quality preset */
  quality: RenderQualityLevel;
  /** Show character framing safety zone guide on stage */
  showCharacterSafeZone: boolean;
}

export interface SceneAssetManifestEntry {
  sceneId: string;
  name: string;
  blobIds: string[];
  fileNames: string[];
}

export const SCENE_CATEGORY_LABELS_ES: Record<SceneCategoryId, string> = {
  mountains: 'Montañas',
  beaches: 'Playas',
  ports: 'Puertos',
  cities: 'Avenidas y Ciudades',
  nature: 'Campos y Naturaleza',
  space: 'Espacio y Luna',
  theaters: 'Teatros',
  music_stages: 'Escenarios Musicales',
  festive: 'Navidad y Festivos',
  custom: 'Mis Fondos',
};

export const SCENE_TRANSITION_LABELS_ES: Record<SceneTransitionType, string> = {
  fade: 'Fundido',
  'fade-black': 'Fundido a negro',
  'fade-color': 'Fundido de color',
  'slide-horizontal': 'Deslizamiento horizontal',
  'slide-vertical': 'Deslizamiento vertical',
  zoom: 'Zoom',
  instant: 'Cambio instantáneo',
};

export const ALL_SCENE_CATEGORIES: SceneCategoryId[] = [
  'ports',
  'festive',
  'cities',
  'mountains',
  'beaches',
  'nature',
  'space',
  'theaters',
  'music_stages',
  'custom',
];
