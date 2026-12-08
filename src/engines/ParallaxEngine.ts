/**
 * ParallaxEngine — Pure deterministic 16-bit pixel-snapped parallax & camera sway math.
 * Produces smooth non-jittery offsets without deforming pixel-art sprites or layers.
 */

import type { ParallaxSettings } from '../types/scene';
import type { SceneLayerItem } from '../types/sceneLayer';

export interface LayerParallaxOffset {
  /** Horizontal offset in stage pixels (integer pixel-snapped) */
  dxPx: number;
  /** Vertical offset in stage pixels (integer pixel-snapped) */
  dyPx: number;
  /** Subtle extra horizontal scale margin needed so parallax scroll never exposes blank edges */
  overscanScale: number;
}

export const DEFAULT_PARALLAX_SETTINGS: ParallaxSettings = {
  enabled: false,
  intensity: 0.85,
  speed: 0.75,
  direction: 'sway',
  depth: 1.0,
  cameraSway: true,
};

/**
 * Computes pixel-snapped displacement for a given scenery layer at elapsed time `timeSec`.
 */
export function computeLayerParallaxOffset(
  layer: Pick<SceneLayerItem, 'parallaxFactor' | 'role'>,
  settings: ParallaxSettings,
  timeSec: number,
  stageWidthPx: number,
  stageHeightPx: number,
): LayerParallaxOffset {
  if (!settings.enabled || settings.intensity <= 0.001) {
    return { dxPx: 0, dyPx: 0, overscanScale: 1 };
  }

  const safeTime = Number.isFinite(timeSec) ? Math.max(0, timeSec) : 0;
  const factor = Math.max(0, Math.min(2, layer.parallaxFactor)) * Math.max(0.1, settings.depth);
  const intensity = Math.max(0, Math.min(2, settings.intensity));
  const speed = Math.max(0.1, Math.min(3, settings.speed));

  // Maximum horizontal travel scales gracefully with stage width (~6% of stage width at factor=1, intensity=1)
  const maxTravelX = Math.max(8, stageWidthPx * 0.065) * factor * intensity;
  const maxTravelY = settings.cameraSway
    ? Math.max(3, stageHeightPx * 0.022) * factor * intensity
    : 0;

  let rawDx = 0;
  if (settings.direction === 'sway') {
    rawDx = Math.sin(safeTime * speed * 0.65) * maxTravelX;
  } else {
    // Seamless gentle ping-pong or directional drift wrapped cleanly within [-maxTravelX, +maxTravelX]
    const dirSign = settings.direction === 'left' ? -1 : 1;
    const cycle = ((safeTime * speed * 0.22) % 2) - 1; // -1..1
    const smoothWave = Math.sin(cycle * Math.PI * 0.5);
    rawDx = dirSign * smoothWave * maxTravelX;
  }

  const rawDy = settings.cameraSway
    ? Math.cos(safeTime * speed * 0.42 + factor) * maxTravelY
    : 0;

  // Compute safe overscan so shifted layer edges never leave dark gaps
  const overscanX = stageWidthPx > 0 ? 1 + (Math.abs(maxTravelX) * 2.2) / stageWidthPx : 1;
  const overscanY = stageHeightPx > 0 ? 1 + (Math.abs(maxTravelY) * 2.2) / stageHeightPx : 1;
  const overscanScale = Math.min(1.35, Math.max(overscanX, overscanY));

  return {
    dxPx: Math.round(rawDx),
    dyPx: Math.round(rawDy),
    overscanScale,
  };
}
