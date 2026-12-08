import { useCallback, useRef } from 'react';
import {
  analyzeLipSyncFrame,
  createLipSyncRuntimeState,
  type LipSyncFrameResult,
  type LipSyncRuntimeState,
} from '../engines/LipSyncEngine';
import type { LipSyncSettings } from '../types/character';

/**
 * Maintains isolated LipSyncEngine runtime state per stage character instance.
 */
export function useLipSync() {
  const statesRef = useRef<Map<string, LipSyncRuntimeState>>(new Map());

  const stepLipSync = useCallback(
    (
      instanceId: string,
      timeDomain: Uint8Array | null,
      settings: LipSyncSettings,
      nowMs: number,
      isAudioPlaying: boolean,
    ): LipSyncFrameResult => {
      const prev = statesRef.current.get(instanceId) ?? createLipSyncRuntimeState();
      const result = analyzeLipSyncFrame(timeDomain, settings, prev, nowMs, isAudioPlaying);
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
    stepLipSync,
    pruneMissing,
    resetAll,
  };
}
