import { useCallback, useMemo } from 'react';
import {
  computeSceneTransitionVisual,
  resolveActiveSceneTransition,
} from '../engines/SceneTransitionEngine';
import { generateSceneTransitionId } from '../services/sceneService';
import type { LightingVariantId } from '../types/lighting';
import type { SceneTimedTransition } from '../types/scene';

export function useSceneTransitions(
  baseSceneId: string | null,
  baseVariant: LightingVariantId,
  transitions: SceneTimedTransition[],
  currentTimeMs: number,
  onChangeTransitions: (next: SceneTimedTransition[]) => void,
) {
  const resolvedState = useMemo(
    () => resolveActiveSceneTransition(baseSceneId, baseVariant, transitions, currentTimeMs),
    [baseSceneId, baseVariant, currentTimeMs, transitions],
  );

  const transitionVisual = useMemo(
    () => computeSceneTransitionVisual(resolvedState),
    [resolvedState],
  );

  const addTransition = useCallback(
    (input: Omit<SceneTimedTransition, 'id'>): SceneTimedTransition => {
      const created: SceneTimedTransition = {
        ...input,
        id: generateSceneTransitionId(),
      };
      onChangeTransitions([...transitions, created].sort((a, b) => a.startMs - b.startMs));
      return created;
    },
    [onChangeTransitions, transitions],
  );

  const deleteTransition = useCallback(
    (id: string) => {
      onChangeTransitions(transitions.filter((t) => t.id !== id));
    },
    [onChangeTransitions, transitions],
  );

  return {
    resolvedState,
    transitionVisual,
    addTransition,
    deleteTransition,
  };
}
