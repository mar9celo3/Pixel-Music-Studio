/**
 * Frame-rate-independent 2D Spritesheet Animation Engine & Timed Action Resolver.
 *
 * Maintains completely isolated runtime state per character instance so changing
 * one character's animation, speed, or playback state never affects any other character.
 */

import type {
  AnimationCategory,
  CharacterAnimationDef,
  MouthOpenState,
} from '../types/animation';
import type { StageCharacterInstance } from '../types/character';
import type { CharacterTimedAction } from '../types/characterAction';
import type { CharacterLibraryItem } from '../types/spritesheet';

export interface CharacterAnimationRuntime {
  animationId: AnimationCategory;
  /** Offset within [0 .. frameCount - 1] */
  localFrameIndex: number;
  /** Absolute zero-based frame index in the spritesheet grid */
  sheetFrameIndex: number;
  /** Accumulated fractional milliseconds for refresh-rate-independent stepping */
  accumulatorMs: number;
  /** True once a non-looping ('once') animation reaches its final frame */
  completedOnce: boolean;
}

export interface ResolvedAnimationCommand {
  animation: AnimationCategory;
  speedMultiplier: number;
  source: 'timed-action' | 'manual' | 'auto-audio' | 'idle';
  isSingleShotOverride: boolean;
}

const FALLBACK_ORDER: AnimationCategory[] = [
  'IDLE',
  'DANCING',
  'SINGING',
  'HAPPY',
  'CELEBRATION',
  'CLAP',
  'JUMP',
  'WALK',
  'INSTRUMENT',
];

/**
 * Resolves the requested animation on a character library item.
 * If missing, gracefully falls back to IDLE or the first available animation — never throws.
 */
export function resolveCharacterAnimation(
  libraryItem: CharacterLibraryItem,
  requested: AnimationCategory,
): CharacterAnimationDef {
  const direct = libraryItem.animations[requested];
  if (direct) {
    return clampAnimationDef(direct, libraryItem.spritesheet.totalFrames);
  }

  for (const fallbackKey of FALLBACK_ORDER) {
    const candidate = libraryItem.animations[fallbackKey];
    if (candidate) {
      return clampAnimationDef(candidate, libraryItem.spritesheet.totalFrames);
    }
  }

  const maxIdx = Math.max(0, libraryItem.spritesheet.totalFrames - 1);
  return {
    id: 'IDLE',
    name: 'Reposo',
    startFrame: 0,
    endFrame: Math.min(3, maxIdx),
    fps: Math.max(1, libraryItem.defaultFps || 8),
    loop: true,
    playbackMode: 'loop',
  };
}

function clampAnimationDef(def: CharacterAnimationDef, totalFrames: number): CharacterAnimationDef {
  const maxIdx = Math.max(0, totalFrames - 1);
  const startFrame = Math.max(0, Math.min(maxIdx, Math.floor(def.startFrame)));
  const endFrame = Math.max(startFrame, Math.min(maxIdx, Math.floor(def.endFrame)));
  return {
    ...def,
    startFrame,
    endFrame,
    fps: Math.max(1, Math.min(60, Number.isFinite(def.fps) ? def.fps : 8)),
  };
}

export function createAnimationRuntime(
  animDef: CharacterAnimationDef,
  startFrameOffset = 0,
): CharacterAnimationRuntime {
  const frameCount = Math.max(1, animDef.endFrame - animDef.startFrame + 1);
  const clampedOffset = Math.max(0, Math.min(frameCount - 1, Math.floor(startFrameOffset)));
  return {
    animationId: animDef.id,
    localFrameIndex: clampedOffset,
    sheetFrameIndex: animDef.startFrame + clampedOffset,
    accumulatorMs: 0,
    completedOnce: false,
  };
}

/**
 * Deterministically advances a character's spritesheet frame using monotonic deltaMs.
 * Speed remains identical regardless of 30Hz, 60Hz, or 144Hz display refresh rates.
 */
export function advanceAnimationRuntime(
  prev: CharacterAnimationRuntime,
  animDef: CharacterAnimationDef,
  deltaMs: number,
  speedMultiplier: number,
  shouldLoop: boolean,
  isPlaying: boolean,
  lipSyncMouth?: MouthOpenState | null,
): CharacterAnimationRuntime {
  const frameCount = Math.max(1, animDef.endFrame - animDef.startFrame + 1);
  const safeDelta = Number.isFinite(deltaMs) ? Math.max(0, Math.min(250, deltaMs)) : 0;
  const safeSpeed = Math.max(0.1, Math.min(4, Number.isFinite(speedMultiplier) ? speedMultiplier : 1));

  // If animation category changed, reset cleanly to startFrame
  let localFrameIndex = prev.animationId === animDef.id ? prev.localFrameIndex : 0;
  let accumulatorMs = prev.animationId === animDef.id ? prev.accumulatorMs : 0;
  let completedOnce = prev.animationId === animDef.id ? prev.completedOnce : false;

  if (localFrameIndex >= frameCount) {
    localFrameIndex = 0;
  }

  // When SINGING with active LipSync, drive mouth frame directly from acoustic mouth state
  if (animDef.id === 'SINGING' && lipSyncMouth && isPlaying) {
    const offsets = animDef.mouthFrameOffsets ?? {
      closed: 0,
      half: Math.min(1, frameCount - 1),
      open: Math.min(2, frameCount - 1),
    };
    const targetOffset =
      lipSyncMouth === 'open'
        ? offsets.open
        : lipSyncMouth === 'half'
          ? offsets.half
          : offsets.closed;
    const clampedOffset = Math.max(0, Math.min(frameCount - 1, targetOffset));
    return {
      animationId: animDef.id,
      localFrameIndex: clampedOffset,
      sheetFrameIndex: animDef.startFrame + clampedOffset,
      accumulatorMs: 0,
      completedOnce: false,
    };
  }

  if (isPlaying && frameCount > 1 && !completedOnce) {
    const frameDurationMs = 1000 / Math.max(1, animDef.fps * safeSpeed);
    accumulatorMs += safeDelta;

    while (accumulatorMs >= frameDurationMs) {
      accumulatorMs -= frameDurationMs;
      if (localFrameIndex + 1 < frameCount) {
        localFrameIndex += 1;
      } else if (shouldLoop) {
        localFrameIndex = 0;
      } else {
        localFrameIndex = frameCount - 1;
        completedOnce = true;
        accumulatorMs = 0;
        break;
      }
    }
  }

  return {
    animationId: animDef.id,
    localFrameIndex,
    sheetFrameIndex: animDef.startFrame + localFrameIndex,
    accumulatorMs,
    completedOnce,
  };
}

/**
 * Jumps a character runtime directly to a specific local frame offset.
 */
export function jumpAnimationToFrame(
  animDef: CharacterAnimationDef,
  localFrameOffset: number,
): CharacterAnimationRuntime {
  return createAnimationRuntime(animDef, localFrameOffset);
}

/**
 * Finds the active timed action for a specific character at the exact song timestamp (ms).
 * Interval rule: [startMs, endMs). Highest priority wins; ties break by latest startMs.
 */
export function resolveActiveTimedAction(
  actions: CharacterTimedAction[],
  characterInstanceId: string,
  currentTimeMs: number,
): CharacterTimedAction | null {
  if (!Number.isFinite(currentTimeMs) || currentTimeMs < 0 || actions.length === 0) {
    return null;
  }

  let winner: CharacterTimedAction | null = null;

  for (let i = 0; i < actions.length; i += 1) {
    const action = actions[i];
    if (action.characterInstanceId !== characterInstanceId) continue;
    if (!Number.isFinite(action.startMs) || !Number.isFinite(action.endMs)) continue;
    if (action.endMs <= action.startMs) continue;

    if (currentTimeMs >= action.startMs && currentTimeMs < action.endMs) {
      if (
        !winner ||
        action.priority > winner.priority ||
        (action.priority === winner.priority && action.startMs >= winner.startMs)
      ) {
        winner = action;
      }
    }
  }

  return winner;
}

/**
 * Determines which animation & speed should govern a character right now:
 * 1. Active manual override (always takes priority while active; reverts when single-shot finishes)
 * 2. Active song timed action (synced directly to audio playhead on play/seek/scrub)
 * 3. Automatic audio-driven recommendation (when autoSyncEnabled && controlMode !== 'manual' && audio playing)
 * 4. Character's configured manual/default animation
 */
export function resolveEffectiveCharacterCommand(
  instance: StageCharacterInstance,
  activeTimedAction: CharacterTimedAction | null,
  autoRecommendedAnim: AnimationCategory | null,
  isAudioPlaying: boolean,
): ResolvedAnimationCommand {
  if (instance.manualOverrideAnimation) {
    return {
      animation: instance.manualOverrideAnimation,
      speedMultiplier: instance.animationSpeed,
      source: 'manual',
      isSingleShotOverride: true,
    };
  }

  if (activeTimedAction) {
    return {
      animation: activeTimedAction.animation,
      speedMultiplier: Math.max(0.25, Math.min(3, activeTimedAction.speed || instance.animationSpeed)),
      source: 'timed-action',
      isSingleShotOverride: false,
    };
  }

  if (
    instance.controlMode !== 'manual' &&
    instance.autoSyncEnabled &&
    isAudioPlaying &&
    autoRecommendedAnim
  ) {
    return {
      animation: autoRecommendedAnim,
      speedMultiplier: instance.animationSpeed,
      source: 'auto-audio',
      isSingleShotOverride: false,
    };
  }

  if (instance.controlMode === 'manual') {
    return {
      animation: instance.currentAnimation,
      speedMultiplier: instance.animationSpeed,
      source: 'manual',
      isSingleShotOverride: false,
    };
  }

  return {
    animation: isAudioPlaying ? instance.currentAnimation : instance.currentAnimation || 'IDLE',
    speedMultiplier: instance.animationSpeed,
    source: instance.currentAnimation === 'IDLE' ? 'idle' : 'manual',
    isSingleShotOverride: false,
  };
}
