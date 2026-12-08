import { useCallback, useRef } from 'react';
import {
  analyzeDanceFrame,
  createDanceSyncRuntimeState,
  type DanceSyncFrameResult,
  type DanceSyncRuntimeState,
} from '../engines/DanceSyncEngine';
import type { DanceSyncSettings } from '../types/character';

/**
 * Maintains isolated DanceSyncEngine runtime state per stage character instance.
 */
export function useDanceSync() {
  const statesRef = useRef<Map<string, DanceSyncRuntimeState>>(new Map());

  const stepDanceSync = useCallback(
    (
      instanceId: string,
      frequency: Uint8Array | null,
      rmsEnergy: number,
      settings: DanceSyncSettings,
      lipSyncEnabled: boolean,
      nowMs: number,
      isAudioPlaying: boolean,
    ): DanceSyncFrameResult => {
      const prev = statesRef.current.get(instanceId) ?? createDanceSyncRuntimeState();
      const result = analyzeDanceFrame(
        frequency,
        rmsEnergy,
        settings,
        lipSyncEnabled,
        prev,
        nowMs,
        isAudioPlaying,
      );
      statesRef.current.set(instanceId, result.nextState);
      return result;
    },
    [],
  );

  const pruneMissing = useCallback((activeIds: Set<string>) => {
    for (const id of statesRef.current.keys()) {
      if (!activeIds.has(id)) {
        statesRef.current.delete(id);
      }
    }
  }, []);

  const resetAll = useCallback(() => {
    statesRef.current.clear();
  }, []);

  return {
    stepDanceSync,
    pruneMissing,
    resetAll,
  };
}
