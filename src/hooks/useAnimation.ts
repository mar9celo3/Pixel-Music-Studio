import { useEffect, useRef, useState } from 'react';
import {
  advanceAnimationRuntime,
  createAnimationRuntime,
  resolveActiveTimedAction,
  resolveCharacterAnimation,
  resolveEffectiveCharacterCommand,
  type CharacterAnimationRuntime,
} from '../engines/AnimationEngine';
import type { SceneRenderCharacterInput } from '../engines/CharacterSceneEngine';
import { getAudioEngine } from '../services/audioService';
import type {
  CharacterLiveSnapshot,
  StageCharacterInstance,
} from '../types/character';
import type { CharacterTimedAction } from '../types/characterAction';
import type { CharacterLibraryItem } from '../types/spritesheet';
import { useDanceSync } from './useDanceSync';
import { useLipSync } from './useLipSync';

interface UseAnimationOptions {
  characters: StageCharacterInstance[];
  library: CharacterLibraryItem[];
  timedActions: CharacterTimedAction[];
  isAudioPlaying: boolean;
  currentTimeMs: number;
  onRenderFrame: (inputs: SceneRenderCharacterInput[]) => void;
  onSingleShotOverrideCompleted: (instanceId: string) => void;
}

/**
 * Coordinates the 60fps animation loop across all stage characters independently:
 * - Frame-rate independent AnimationEngine stepping
 * - Song-synced CharacterTimedAction resolution (responds instantly to play/seek/scrub)
 * - Web Audio API LipSyncEngine & DanceSyncEngine analysis via the single AudioEngineService
 * - Throttled ~10fps live snapshots for inspector HUD meters (no 60fps React thrashing)
 */
export function useAnimation({
  characters,
  library,
  timedActions,
  isAudioPlaying,
  currentTimeMs,
  onRenderFrame,
  onSingleShotOverrideCompleted,
}: UseAnimationOptions) {
  const { stepLipSync, pruneMissing: pruneLip } = useLipSync();
  const { stepDanceSync, pruneMissing: pruneDance } = useDanceSync();

  const runtimesRef = useRef<Map<string, CharacterAnimationRuntime>>(new Map());
  const [liveSnapshots, setLiveSnapshots] = useState<Record<string, CharacterLiveSnapshot>>({});

  // Keep latest props in refs so the rAF loop runs smoothly without restarting on every render
  const propsRef = useRef({
    characters,
    library,
    timedActions,
    isAudioPlaying,
    currentTimeMs,
    onRenderFrame,
    onSingleShotOverrideCompleted,
  });
  propsRef.current = {
    characters,
    library,
    timedActions,
    isAudioPlaying,
    currentTimeMs,
    onRenderFrame,
    onSingleShotOverrideCompleted,
  };

  useEffect(() => {
    let rafId = 0;
    let lastPerfMs = performance.now();
    let lastHudUpdateMs = 0;
    const audioEngine = getAudioEngine();

    const tick = (nowMs: number) => {
      const deltaMs = Math.max(0, Math.min(100, nowMs - lastPerfMs));
      lastPerfMs = nowMs;

      const {
        characters: chars,
        library: lib,
        timedActions: actions,
        isAudioPlaying: audioPlaying,
        currentTimeMs: fallbackTimeMs,
        onRenderFrame: renderFn,
        onSingleShotOverrideCompleted: onOverrideDone,
      } = propsRef.current;

      const libMap = new Map<string, CharacterLibraryItem>();
      for (const item of lib) {
        libMap.set(item.id, item);
      }

      const activeIds = new Set(chars.map((c) => c.id));
      for (const id of runtimesRef.current.keys()) {
        if (!activeIds.has(id)) runtimesRef.current.delete(id);
      }
      pruneLip(activeIds);
      pruneDance(activeIds);

      // Read authoritative audio time & Web Audio buffers from the single audio engine
      const audioEl = audioEngine.getElement();
      const liveTimeMs =
        audioEl.src && Number.isFinite(audioEl.currentTime)
          ? Math.round(audioEl.currentTime * 1000)
          : fallbackTimeMs;
      const analysis = audioPlaying ? audioEngine.getAudioAnalysisBuffers() : null;

      const renderInputs: SceneRenderCharacterInput[] = [];
      const nextSnapshots: Record<string, CharacterLiveSnapshot> = {};

      for (const inst of chars) {
        const libItem = libMap.get(inst.libraryId);
        if (!libItem || !libItem.available) continue;

        // 1. Acoustic LipSync & DanceSync analysis (independent per character settings)
        const lipResult = stepLipSync(
          inst.id,
          analysis?.timeDomain ?? null,
          inst.lipSync,
          nowMs,
          audioPlaying,
        );

        const danceResult = stepDanceSync(
          inst.id,
          analysis?.frequency ?? null,
          lipResult.rms,
          inst.danceSync,
          inst.lipSync.enabled,
          nowMs,
          audioPlaying,
        );

        // 2. Song-time action & command priority resolution
        const timedAction = resolveActiveTimedAction(actions, inst.id, liveTimeMs);
        const command = resolveEffectiveCharacterCommand(
          inst,
          timedAction,
          danceResult.recommendedAnimation,
          audioPlaying,
        );

        // 3. Resolve animation definition with graceful fallback to IDLE if missing
        const animDef = resolveCharacterAnimation(libItem, command.animation);

        const shouldLoop = command.isSingleShotOverride
          ? animDef.playbackMode === 'loop' && inst.loop
          : inst.loop && animDef.loop;

        // Combine base speed with dance speed responsiveness during dancing/celebration
        const rhythmicSpeedBoost =
          audioPlaying &&
          inst.danceSync.enabled &&
          (animDef.id === 'DANCING' || animDef.id === 'CELEBRATION')
            ? danceResult.danceSpeedMultiplier
            : 1;
        const effectiveSpeed = Math.max(0.25, Math.min(3.5, command.speedMultiplier * rhythmicSpeedBoost));

        const prevRuntime =
          runtimesRef.current.get(inst.id) ?? createAnimationRuntime(animDef, inst.startFrameOffset);

        const activeMouthForSinging =
          animDef.id === 'SINGING' && inst.lipSync.enabled && audioPlaying
            ? lipResult.mouthState
            : null;

        const nextRuntime = advanceAnimationRuntime(
          prevRuntime,
          animDef,
          deltaMs,
          effectiveSpeed,
          shouldLoop,
          inst.isPlaying,
          activeMouthForSinging,
        );
        runtimesRef.current.set(inst.id, nextRuntime);

        // When a single-shot manual override completes, cleanly hand control back to auto mode
        if (command.isSingleShotOverride && nextRuntime.completedOnce) {
          onOverrideDone(inst.id);
        }

        renderInputs.push({
          instance: inst,
          frameIndex: nextRuntime.sheetFrameIndex,
          beatPulse: audioPlaying && inst.danceSync.enabled ? danceResult.beatPulse : 0,
          motionIntensity: audioPlaying && inst.danceSync.enabled ? danceResult.motionIntensity : 0,
        });

        nextSnapshots[inst.id] = {
          instanceId: inst.id,
          resolvedAnimation: animDef.id,
          currentFrame: nextRuntime.sheetFrameIndex,
          mouthState: lipResult.mouthState,
          vocalEnergy: Math.round(lipResult.smoothedEnergy * 100),
          danceEnergy: Math.round(danceResult.smoothedEnergy * 100),
          beatPulse: Math.round(danceResult.beatPulse * 100),
          effectiveSpeed: Math.round(effectiveSpeed * 100) / 100,
          source: command.source,
        };
      }

      renderFn(renderInputs);

      if (nowMs - lastHudUpdateMs >= 100) {
        lastHudUpdateMs = nowMs;
        setLiveSnapshots(nextSnapshots);
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [pruneDance, pruneLip, stepDanceSync, stepLipSync]);

  return { liveSnapshots };
}
