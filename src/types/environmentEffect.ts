/**
 * Stage 4 Ambient & Environmental Effects domain types.
 */

export type EnvironmentEffectCategory = 'climate' | 'nature' | 'sky' | 'marine' | 'music';

export type EnvironmentEffectType =
  // Climatic
  | 'rain'
  | 'heavy-rain'
  | 'snow'
  | 'wind'
  | 'fog'
  | 'storm'
  // Natural
  | 'leaves'
  | 'petals'
  | 'fireflies'
  | 'butterflies'
  | 'dust'
  | 'light-particles'
  // Sky
  | 'stars'
  | 'shooting-stars'
  | 'meteors'
  | 'clouds'
  | 'lightning'
  | 'sparkles'
  // Marine
  | 'waves'
  | 'foam'
  | 'water-reflections'
  | 'seagulls'
  // Musical
  | 'concert-lights'
  | 'moving-spotlights'
  | 'flashes'
  | 'confetti'
  | 'fireworks'
  | 'stage-smoke'
  | 'light-beams'
  // Musical props, visualizers & top title
  | 'vinyl-disc'
  | 'cassette-tape'
  | 'dvd-disc'
  | 'audio-wave'
  | 'audio-bars'
  | 'top-title';

export type EnvironmentEffectPlacement = 'behind-characters' | 'front-characters';

export type RenderQualityLevel = 'low' | 'medium' | 'high';

export interface EnvironmentEffectConfig {
  id: string;
  type: EnvironmentEffectType;
  category: EnvironmentEffectCategory;
  enabled: boolean;
  /** 0.1 to 2.0 */
  intensity: number;
  /** 0.2 to 3.0 */
  speed: number;
  /** Relative particle/element count (5 to 120) */
  amount: number;
  /** Relative pixel size (0.5 to 3.0) */
  size: number;
  /** 0.05 to 1.0 */
  opacity: number;
  /** Whether effect renders behind or in front of Stage 3 characters (always behind subtitles) */
  placement: EnvironmentEffectPlacement;
  /** Custom title text when type === 'top-title' */
  titleText?: string;
  /** Custom accent/text color for 'top-title', 'audio-wave', 'audio-bars', or discs */
  titleColor?: string;
  /** Optional horizontal anchor in % (0..100) for positioned effects (vinyl, cassette, dvd, title) */
  positionX?: number;
  /** Optional vertical anchor in % (0..100) for positioned effects */
  positionY?: number;
}

export interface EnvironmentEffectCatalogEntry {
  type: EnvironmentEffectType;
  category: EnvironmentEffectCategory;
  label: string;
  defaultConfig: Omit<EnvironmentEffectConfig, 'id' | 'type' | 'category' | 'enabled'>;
}

export const ENVIRONMENT_CATEGORY_LABELS_ES: Record<EnvironmentEffectCategory, string> = {
  climate: 'Climáticos',
  nature: 'Naturales',
  sky: 'Cielo',
  marine: 'Marinos',
  music: 'Musicales',
};

export const RENDER_QUALITY_LABELS_ES: Record<RenderQualityLevel, string> = {
  low: 'Baja',
  medium: 'Media',
  high: 'Alta',
};
