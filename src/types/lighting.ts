/**
 * Stage 4 Lighting & Variant domain types for Pixel Music Studio.
 */

export type LightingVariantId =
  | 'day'
  | 'sunset'
  | 'night'
  | 'morning'
  | 'storm'
  | 'deep-space'
  | 'full-moon'
  | 'eclipse'
  | 'meteor-shower'
  | 'lit-theater'
  | 'dark-theater'
  | 'ready-stage'
  | 'concert'
  | 'festival'
  | 'neon'
  | 'party'
  | 'night-concert';

export type LightingTransitionType = 'fade' | 'instant' | 'color-fade' | 'luminous';

export interface LightingVariantOption {
  id: LightingVariantId;
  label: string;
  /** Maps any specialized variant to one of the 3 quick lighting pillars (Día / Atardecer / Noche) */
  group: 'day' | 'sunset' | 'night';
  /** Whether a dedicated visual palette/asset exists for this variant */
  hasDedicatedArt: boolean;
}

export interface LightingSettings {
  variant: LightingVariantId;
  /** Overall lighting intensity (0.2 to 2.0, default 1.0) */
  intensity: number;
  /** Brightness multiplier (0.3 to 1.8, default 1.0) */
  brightness: number;
  /** Contrast multiplier (0.5 to 1.8, default 1.0) */
  contrast: number;
  /** Color temperature (-100 cool blue to +100 warm amber, default 0) */
  temperature: number;
  /** Color saturation (0 to 2.0, default 1.0) */
  saturation: number;
  /** Vignette / scene darkening (0 to 0.85, default 0) */
  darkening: number;
  /** Hex ambient tint color */
  ambientTintColor: string;
  /** Opacity of ambient tint wash (0 to 0.65, default 0) */
  ambientTintOpacity: number;
  /** Transition style when switching between lighting variants */
  transitionType: LightingTransitionType;
  /** Transition duration in milliseconds */
  transitionDurationMs: number;
}

export const LIGHTING_VARIANT_LABELS_ES: Record<LightingVariantId, string> = {
  day: 'Día',
  sunset: 'Atardecer',
  night: 'Noche',
  morning: 'Mañana',
  storm: 'Tormenta',
  'deep-space': 'Espacio profundo',
  'full-moon': 'Luna llena',
  eclipse: 'Eclipse',
  'meteor-shower': 'Lluvia de meteoritos',
  'lit-theater': 'Teatro iluminado',
  'dark-theater': 'Teatro oscuro',
  'ready-stage': 'Escenario preparado',
  concert: 'Concierto',
  festival: 'Festival',
  neon: 'Neón',
  party: 'Fiesta',
  'night-concert': 'Concierto nocturno',
};

export const LIGHTING_TRANSITION_LABELS_ES: Record<LightingTransitionType, string> = {
  fade: 'Fundido',
  instant: 'Cambio instantáneo',
  'color-fade': 'Fundido de color',
  luminous: 'Transición luminosa',
};
