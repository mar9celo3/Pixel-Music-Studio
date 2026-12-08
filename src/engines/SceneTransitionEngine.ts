/**
 * SceneTransitionEngine — Deterministic timeline-synced scenario transition resolver.
 * Guarantees exact scene & transition state on play, pause, seek forward, and seek backward
 * (prepared for Stage 5 multi-track timeline integration).
 */

import type { LightingVariantId } from '../types/lighting';
import type { SceneTimedTransition, SceneTransitionType } from '../types/scene';

export interface ResolvedSceneTransitionState {
  /** Active scenario ID to display at `currentTimeMs` */
  activeSceneId: string | null;
  /** Active lighting variant to display at `currentTimeMs` */
  activeVariant: LightingVariantId;
  /** Currently matching timed transition entry (if any) */
  activeEntry: SceneTimedTransition | null;
  /** Whether an entrance transition effect is actively running at `currentTimeMs` */
  isTransitioning: boolean;
  /** Progress 0..1 of the transition */
  progress: number;
  /** Active transition type */
  transitionType: SceneTransitionType;
  /** Optional color for fade-color */
  transitionColor: string;
}

export interface TransitionStyleOutput {
  opacity: number;
  transform: string;
  overlayColor: string | null;
  overlayOpacity: number;
}

/**
 * Deterministically resolves which scenario and transition state apply at `currentTimeMs`.
 */
export function resolveActiveSceneTransition(
  baseSceneId: string | null,
  baseVariant: LightingVariantId,
  transitions: SceneTimedTransition[],
  currentTimeMs: number,
): ResolvedSceneTransitionState {
  const safeTime = Number.isFinite(currentTimeMs) ? Math.max(0, currentTimeMs) : 0;

  // Match all timed entries containing `safeTime`, preferring the latest startMs if overlapping
  const matching = transitions
    .filter((tr) => safeTime >= tr.startMs && safeTime < tr.endMs)
    .sort((a, b) => b.startMs - a.startMs);

  const activeEntry = matching[0] ?? null;

  if (!activeEntry) {
    return {
      activeSceneId: baseSceneId,
      activeVariant: baseVariant,
      activeEntry: null,
      isTransitioning: false,
      progress: 1,
      transitionType: 'instant',
      transitionColor: '#000000',
    };
  }

  const elapsed = safeTime - activeEntry.startMs;
  const dur = Math.max(0, activeEntry.durationMs);
  const isTransitioning = activeEntry.transitionType !== 'instant' && dur > 0 && elapsed < dur;
  const progress = isTransitioning ? Math.max(0, Math.min(1, elapsed / dur)) : 1;

  return {
    activeSceneId: activeEntry.sceneId,
    activeVariant: activeEntry.variant,
    activeEntry,
    isTransitioning,
    progress,
    transitionType: activeEntry.transitionType,
    transitionColor: activeEntry.transitionColor || '#050810',
  };
}

/**
 * Computes visual CSS transform/opacity/overlay values for a transition at progress `0..1`.
 */
export function computeSceneTransitionVisual(
  state: ResolvedSceneTransitionState,
): TransitionStyleOutput {
  if (!state.isTransitioning || state.transitionType === 'instant') {
    return { opacity: 1, transform: 'none', overlayColor: null, overlayOpacity: 0 };
  }

  const p = Math.max(0, Math.min(1, state.progress));
  // Smooth ease-out cubic
  const eased = 1 - Math.pow(1 - p, 3);

  switch (state.transitionType) {
    case 'fade':
      return {
        opacity: eased,
        transform: 'none',
        overlayColor: null,
        overlayOpacity: 0,
      };
    case 'fade-black':
      return {
        opacity: 1,
        transform: 'none',
        overlayColor: '#000000',
        overlayOpacity: Math.sin(p * Math.PI),
      };
    case 'fade-color':
      return {
        opacity: 1,
        transform: 'none',
        overlayColor: state.transitionColor || '#38bdf8',
        overlayOpacity: Math.sin(p * Math.PI) * 0.92,
      };
    case 'slide-horizontal':
      return {
        opacity: 1,
        transform: `translateX(${((1 - eased) * 100).toFixed(2)}%)`,
        overlayColor: null,
        overlayOpacity: 0,
      };
    case 'slide-vertical':
      return {
        opacity: 1,
        transform: `translateY(${((1 - eased) * 100).toFixed(2)}%)`,
        overlayColor: null,
        overlayOpacity: 0,
      };
    case 'zoom':
      return {
        opacity: Math.min(1, eased * 1.25),
        transform: `scale(${(1.22 - 0.22 * eased).toFixed(3)})`,
        overlayColor: null,
        overlayOpacity: 0,
      };
    default:
      return { opacity: 1, transform: 'none', overlayColor: null, overlayOpacity: 0 };
  }
}
