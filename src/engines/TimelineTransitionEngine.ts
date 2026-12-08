/**
 * TimelineTransitionEngine — Pure deterministic visual transition evaluator for Studio Timeline clips.
 * Supports all 10 Stage 5 clip transitions:
 * cut, fade-black, fade-from-black, dissolve, crossfade, slide-horizontal,
 * slide-vertical, zoom-in, zoom-out, and flash.
 */

import type { ClipTransitionConfig, ClipTransitionType, TimelineClip } from '../types/timeline';

export interface EvaluatedTransitionVisual {
  active: boolean;
  type: ClipTransitionType;
  /** 0..1 progress of the active transition */
  progress: number;
  /** Opacity multiplier 0..1 for the primary clip layer */
  opacity: number;
  /** CSS transform for primary clip layer */
  transform: string;
  /** Optional full-frame overlay color (e.g. black for fade-black or white for flash) */
  overlayColor: string | null;
  /** Optional full-frame overlay opacity 0..1 */
  overlayOpacity: number;
}

const NEUTRAL_VISUAL: EvaluatedTransitionVisual = {
  active: false,
  type: 'cut',
  progress: 1,
  opacity: 1,
  transform: 'none',
  overlayColor: null,
  overlayOpacity: 0,
};

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function easeInOut(t: number): number {
  const c = clamp01(t);
  return c < 0.5 ? 2 * c * c : 1 - Math.pow(-2 * c + 2, 2) / 2;
}

function evaluateEdge(
  config: ClipTransitionConfig,
  rawProgress: number,
  direction: 'in' | 'out',
): EvaluatedTransitionVisual {
  const p = clamp01(rawProgress);
  const eased = easeInOut(p);
  // For 'in', visibility goes 0 -> 1. For 'out', visibility goes 1 -> 0.
  const vis = direction === 'in' ? eased : 1 - eased;
  const inv = 1 - vis;

  switch (config.type) {
    case 'cut':
      return NEUTRAL_VISUAL;

    case 'fade-black':
      return {
        active: true,
        type: config.type,
        progress: p,
        opacity: 1,
        transform: 'none',
        overlayColor: '#04070f',
        overlayOpacity: Number(inv.toFixed(3)),
      };

    case 'fade-from-black':
      return {
        active: true,
        type: config.type,
        progress: p,
        opacity: 1,
        transform: 'none',
        overlayColor: '#04070f',
        overlayOpacity: Number((direction === 'in' ? 1 - eased : eased).toFixed(3)),
      };

    case 'dissolve':
    case 'crossfade':
      return {
        active: true,
        type: config.type,
        progress: p,
        opacity: Number(vis.toFixed(3)),
        transform: 'none',
        overlayColor: null,
        overlayOpacity: 0,
      };

    case 'slide-horizontal': {
      const pct = direction === 'in' ? (1 - eased) * 100 : -eased * 100;
      return {
        active: true,
        type: config.type,
        progress: p,
        opacity: Number(Math.max(0.25, vis).toFixed(3)),
        transform: `translate3d(${pct.toFixed(2)}%, 0, 0)`,
        overlayColor: null,
        overlayOpacity: 0,
      };
    }

    case 'slide-vertical': {
      const pct = direction === 'in' ? (1 - eased) * 100 : -eased * 100;
      return {
        active: true,
        type: config.type,
        progress: p,
        opacity: Number(Math.max(0.25, vis).toFixed(3)),
        transform: `translate3d(0, ${pct.toFixed(2)}%, 0)`,
        overlayColor: null,
        overlayOpacity: 0,
      };
    }

    case 'zoom-in': {
      const scale = direction === 'in' ? 0.8 + eased * 0.2 : 1 + eased * 0.25;
      return {
        active: true,
        type: config.type,
        progress: p,
        opacity: Number(vis.toFixed(3)),
        transform: `scale(${scale.toFixed(3)})`,
        overlayColor: null,
        overlayOpacity: 0,
      };
    }

    case 'zoom-out': {
      const scale = direction === 'in' ? 1.24 - eased * 0.24 : 1 - eased * 0.2;
      return {
        active: true,
        type: config.type,
        progress: p,
        opacity: Number(vis.toFixed(3)),
        transform: `scale(${scale.toFixed(3)})`,
        overlayColor: null,
        overlayOpacity: 0,
      };
    }

    case 'flash': {
      // Bright white peak at transition center
      const peak = Math.sin(p * Math.PI);
      return {
        active: true,
        type: config.type,
        progress: p,
        opacity: 1,
        transform: 'none',
        overlayColor: '#f8fafc',
        overlayOpacity: Number((peak * 0.92).toFixed(3)),
      };
    }

    default:
      return NEUTRAL_VISUAL;
  }
}

/**
 * Evaluates a clip's active transition (transitionIn or transitionOut) at globalTimeSec.
 */
export function evaluateClipTransitionAtTime(
  clip: TimelineClip,
  globalTimeSec: number,
): EvaluatedTransitionVisual {
  const localTime = globalTimeSec - clip.startSec;
  if (localTime < 0 || localTime > clip.durationSec) {
    return NEUTRAL_VISUAL;
  }

  if (clip.transitionIn && clip.transitionIn.type !== 'cut' && clip.transitionIn.durationSec > 0) {
    const dur = Math.min(clip.transitionIn.durationSec, clip.durationSec * 0.5);
    if (dur > 0.01 && localTime <= dur) {
      return evaluateEdge(clip.transitionIn, localTime / dur, 'in');
    }
  }

  if (
    clip.transitionOut &&
    clip.transitionOut.type !== 'cut' &&
    clip.transitionOut.durationSec > 0
  ) {
    const dur = Math.min(clip.transitionOut.durationSec, clip.durationSec * 0.5);
    const outStart = clip.durationSec - dur;
    if (dur > 0.01 && localTime >= outStart) {
      return evaluateEdge(clip.transitionOut, (localTime - outStart) / dur, 'out');
    }
  }

  return NEUTRAL_VISUAL;
}
