/**
 * LightingEngine — Pure environmental lighting, color grading, and variant transition engine.
 * Supports dedicated art variants AND real-time environmental lighting simulation when only a single background exists.
 */

import type {
  LightingSettings,
  LightingTransitionType,
  LightingVariantId,
} from '../types/lighting';

export const DEFAULT_LIGHTING_SETTINGS: LightingSettings = {
  variant: 'day',
  intensity: 1.0,
  brightness: 1.0,
  contrast: 1.0,
  temperature: 0,
  saturation: 1.0,
  darkening: 0,
  ambientTintColor: '#38bdf8',
  ambientTintOpacity: 0,
  transitionType: 'fade',
  transitionDurationMs: 600,
};

export interface ComputedLightingVisual {
  /** CSS filter string applied to background layers */
  cssFilter: string;
  /** Ambient color wash hex */
  tintColor: string;
  /** Ambient wash alpha (0..0.75) */
  tintAlpha: number;
  /** Vignette / darkening alpha (0..0.85) */
  darkeningAlpha: number;
  /** Temperature warm/cool overlay rgba (or null if neutral) */
  temperatureOverlayRgba: string | null;
}

export interface VariantLightingSimulation {
  brightnessMul: number;
  contrastMul: number;
  saturationMul: number;
  tintColor: string;
  tintAlpha: number;
  darkeningAdd: number;
}

const VARIANT_SIMULATIONS: Record<LightingVariantId, VariantLightingSimulation> = {
  day: {
    brightnessMul: 1.0,
    contrastMul: 1.0,
    saturationMul: 1.0,
    tintColor: '#ffffff',
    tintAlpha: 0,
    darkeningAdd: 0,
  },
  morning: {
    brightnessMul: 1.04,
    contrastMul: 0.98,
    saturationMul: 0.96,
    tintColor: '#bae6fd',
    tintAlpha: 0.1,
    darkeningAdd: 0,
  },
  sunset: {
    brightnessMul: 0.92,
    contrastMul: 1.08,
    saturationMul: 1.18,
    tintColor: '#f97316',
    tintAlpha: 0.24,
    darkeningAdd: 0.08,
  },
  night: {
    brightnessMul: 0.62,
    contrastMul: 1.14,
    saturationMul: 0.85,
    tintColor: '#1e3a8a',
    tintAlpha: 0.34,
    darkeningAdd: 0.24,
  },
  storm: {
    brightnessMul: 0.66,
    contrastMul: 1.2,
    saturationMul: 0.72,
    tintColor: '#334155',
    tintAlpha: 0.3,
    darkeningAdd: 0.22,
  },
  'deep-space': {
    brightnessMul: 0.78,
    contrastMul: 1.18,
    saturationMul: 1.08,
    tintColor: '#312e81',
    tintAlpha: 0.22,
    darkeningAdd: 0.16,
  },
  'full-moon': {
    brightnessMul: 0.86,
    contrastMul: 1.12,
    saturationMul: 0.9,
    tintColor: '#93c5fd',
    tintAlpha: 0.18,
    darkeningAdd: 0.12,
  },
  eclipse: {
    brightnessMul: 0.54,
    contrastMul: 1.26,
    saturationMul: 1.05,
    tintColor: '#7c2d12',
    tintAlpha: 0.28,
    darkeningAdd: 0.34,
  },
  'meteor-shower': {
    brightnessMul: 0.72,
    contrastMul: 1.18,
    saturationMul: 1.15,
    tintColor: '#4c1d95',
    tintAlpha: 0.22,
    darkeningAdd: 0.18,
  },
  'lit-theater': {
    brightnessMul: 1.05,
    contrastMul: 1.06,
    saturationMul: 1.08,
    tintColor: '#fde68a',
    tintAlpha: 0.12,
    darkeningAdd: 0.04,
  },
  'dark-theater': {
    brightnessMul: 0.58,
    contrastMul: 1.18,
    saturationMul: 0.9,
    tintColor: '#1e1b4b',
    tintAlpha: 0.28,
    darkeningAdd: 0.28,
  },
  'ready-stage': {
    brightnessMul: 0.94,
    contrastMul: 1.08,
    saturationMul: 1.04,
    tintColor: '#c084fc',
    tintAlpha: 0.12,
    darkeningAdd: 0.1,
  },
  concert: {
    brightnessMul: 0.9,
    contrastMul: 1.18,
    saturationMul: 1.24,
    tintColor: '#a855f7',
    tintAlpha: 0.18,
    darkeningAdd: 0.12,
  },
  festival: {
    brightnessMul: 1.02,
    contrastMul: 1.14,
    saturationMul: 1.25,
    tintColor: '#ec4899',
    tintAlpha: 0.14,
    darkeningAdd: 0.06,
  },
  neon: {
    brightnessMul: 0.84,
    contrastMul: 1.24,
    saturationMul: 1.38,
    tintColor: '#06b6d4',
    tintAlpha: 0.2,
    darkeningAdd: 0.16,
  },
  party: {
    brightnessMul: 0.96,
    contrastMul: 1.16,
    saturationMul: 1.32,
    tintColor: '#d946ef',
    tintAlpha: 0.18,
    darkeningAdd: 0.08,
  },
  'night-concert': {
    brightnessMul: 0.68,
    contrastMul: 1.22,
    saturationMul: 1.2,
    tintColor: '#1d4ed8',
    tintAlpha: 0.28,
    darkeningAdd: 0.22,
  },
};

export function getVariantLightingSimulation(variant: LightingVariantId): VariantLightingSimulation {
  return VARIANT_SIMULATIONS[variant] ?? VARIANT_SIMULATIONS.day;
}

/**
 * Computes the real-time lighting filter and ambient overlays.
 * When `hasDedicatedVariantArt` is true, the base pixel art already reflects the variant palette,
 * so we avoid double-darkening and apply only user sliders. When false (e.g. a single imported PNG),
 * we automatically apply the variant's environmental lighting simulation on top.
 */
export function computeLightingVisual(
  settings: LightingSettings,
  hasDedicatedVariantArt: boolean,
): ComputedLightingVisual {
  const sim = hasDedicatedVariantArt
    ? VARIANT_SIMULATIONS.day
    : getVariantLightingSimulation(settings.variant);

  const intensity = Math.max(0.2, Math.min(2, settings.intensity));
  const effBrightness = Math.max(0.2, Math.min(2.2, settings.brightness * sim.brightnessMul * intensity));
  const effContrast = Math.max(0.4, Math.min(2.2, settings.contrast * sim.contrastMul));
  const effSaturation = Math.max(0, Math.min(2.4, settings.saturation * sim.saturationMul));

  const cssFilter = `brightness(${effBrightness.toFixed(3)}) contrast(${effContrast.toFixed(3)}) saturate(${effSaturation.toFixed(3)})`;

  // Temperature wash: positive = warm amber, negative = cool cyan-blue
  let temperatureOverlayRgba: string | null = null;
  if (Math.abs(settings.temperature) >= 2) {
    const strength = Math.min(0.42, (Math.abs(settings.temperature) / 100) * 0.36);
    temperatureOverlayRgba =
      settings.temperature > 0
        ? `rgba(251, 146, 60, ${strength.toFixed(3)})`
        : `rgba(56, 189, 248, ${strength.toFixed(3)})`;
  }

  // Merge user ambient tint with simulated variant tint when custom single background is active
  const useUserTint = settings.ambientTintOpacity > 0.01;
  const tintColor = useUserTint ? settings.ambientTintColor : sim.tintColor;
  const tintAlpha = useUserTint
    ? Math.max(0, Math.min(0.75, settings.ambientTintOpacity + sim.tintAlpha * 0.4))
    : sim.tintAlpha;

  const darkeningAlpha = Math.max(0, Math.min(0.85, settings.darkening + sim.darkeningAdd));

  return {
    cssFilter,
    tintColor,
    tintAlpha,
    darkeningAlpha,
    temperatureOverlayRgba,
  };
}

export interface LightingTransitionOverlayState {
  active: boolean;
  overlayColor: string;
  overlayOpacity: number;
  brightnessBoost: number;
}

/**
 * Evaluates visual flash/fade overlay for a variant lighting transition.
 */
export function evaluateLightingTransition(
  transitionType: LightingTransitionType,
  elapsedMs: number,
  durationMs: number,
  targetTintColor: string,
): LightingTransitionOverlayState {
  if (transitionType === 'instant' || durationMs <= 0 || elapsedMs >= durationMs || elapsedMs < 0) {
    return { active: false, overlayColor: '#000000', overlayOpacity: 0, brightnessBoost: 1 };
  }

  const t = Math.max(0, Math.min(1, elapsedMs / durationMs));
  // Bell curve peaking at midpoint (0 -> 1 -> 0)
  const bell = Math.sin(t * Math.PI);

  if (transitionType === 'fade') {
    return {
      active: true,
      overlayColor: '#070b14',
      overlayOpacity: bell * 0.55,
      brightnessBoost: 1,
    };
  }
  if (transitionType === 'color-fade') {
    return {
      active: true,
      overlayColor: targetTintColor || '#8b5cf6',
      overlayOpacity: bell * 0.65,
      brightnessBoost: 1,
    };
  }
  // luminous
  return {
    active: true,
    overlayColor: '#fef9c3',
    overlayOpacity: bell * 0.5,
    brightnessBoost: 1 + bell * 0.45,
  };
}
