/**
 * LipSyncEngine — Acoustic energy-based approximate lip-sync simulation.
 *
 * IMPORTANT:
 * This engine performs an approximate visual singing simulation driven by
 * Web Audio API AnalyserNode RMS energy, amplitude, and volume variations.
 * It does NOT perform speech recognition or phoneme detection.
 */

import type { MouthOpenState } from '../types/animation';
import type { LipSyncSettings } from '../types/character';

export interface LipSyncRuntimeState {
  mouthState: MouthOpenState;
  smoothedEnergy: number;
  lastEnergy: number;
  lastTransitionMs: number;
  lastActiveMs: number;
  cycleFlip: boolean;
}

export interface LipSyncFrameResult {
  mouthState: MouthOpenState;
  rms: number;
  peak: number;
  smoothedEnergy: number;
  isVocalActive: boolean;
  nextState: LipSyncRuntimeState;
}

export const DEFAULT_LIP_SYNC_SETTINGS: LipSyncSettings = {
  enabled: true,
  threshold: 0.06,
  sensitivity: 1.4,
  smoothing: 0.55,
  minChangeMs: 95,
  releaseMs: 180,
};

export function createLipSyncRuntimeState(): LipSyncRuntimeState {
  return {
    mouthState: 'closed',
    smoothedEnergy: 0,
    lastEnergy: 0,
    lastTransitionMs: 0,
    lastActiveMs: 0,
    cycleFlip: false,
  };
}

/**
 * Computes RMS energy and peak amplitude from normalized Web Audio time-domain samples.
 * Supports either Uint8Array (0..255 centered at 128) or Float32Array (-1..1).
 */
export function computeTimeDomainEnergy(samples: Uint8Array | Float32Array): {
  rms: number;
  peak: number;
} {
  if (!samples || samples.length === 0) {
    return { rms: 0, peak: 0 };
  }

  const isByte = samples instanceof Uint8Array;
  let sumSq = 0;
  let peak = 0;

  for (let i = 0; i < samples.length; i += 1) {
    const v = isByte ? (samples[i] - 128) / 128 : samples[i];
    const abs = Math.abs(v);
    if (abs > peak) peak = abs;
    sumSq += v * v;
  }

  const rms = Math.sqrt(sumSq / samples.length);
  return {
    rms: Math.min(1, rms),
    peak: Math.min(1, peak),
  };
}

/**
 * Pure deterministic lip-sync step combining RMS energy, amplitude delta, smoothing,
 * minimum state change interval, and release relaxation to prevent rapid jitter.
 */
export function analyzeLipSyncFrame(
  samples: Uint8Array | Float32Array | null,
  settings: LipSyncSettings,
  prev: LipSyncRuntimeState,
  nowMs: number,
  isAudioPlaying: boolean,
): LipSyncFrameResult {
  if (!settings.enabled || !isAudioPlaying || !samples || samples.length === 0) {
    const decayed = prev.smoothedEnergy * 0.65;
    return {
      mouthState: 'closed',
      rms: 0,
      peak: 0,
      smoothedEnergy: decayed < 0.005 ? 0 : decayed,
      isVocalActive: false,
      nextState: {
        ...prev,
        mouthState: 'closed',
        smoothedEnergy: decayed < 0.005 ? 0 : decayed,
        lastEnergy: 0,
      },
    };
  }

  const { rms, peak } = computeTimeDomainEnergy(samples);
  const sensitivity = Math.max(0.25, Math.min(4, settings.sensitivity || 1.4));
  const threshold = Math.max(0.005, Math.min(0.6, settings.threshold || 0.06));
  const smoothing = Math.max(0.05, Math.min(0.95, settings.smoothing ?? 0.55));
  const minChangeMs = Math.max(40, Math.min(500, settings.minChangeMs || 95));
  const releaseMs = Math.max(50, Math.min(800, settings.releaseMs || 180));

  // Blend RMS (sustained loudness) and peak (transient articulation)
  const rawEnergy = Math.min(1, (rms * 0.78 + peak * 0.22) * sensitivity);
  const smoothedEnergy = prev.smoothedEnergy * smoothing + rawEnergy * (1 - smoothing);
  const volumeVariation = Math.abs(rawEnergy - prev.lastEnergy);

  const highThreshold = Math.min(0.95, threshold * 2.15);
  const elapsedSinceChange = nowMs - prev.lastTransitionMs;

  let desiredState: MouthOpenState = prev.mouthState;
  let lastActiveMs = prev.lastActiveMs;
  let cycleFlip = prev.cycleFlip;

  const isAboveThreshold = smoothedEnergy >= threshold;

  if (isAboveThreshold) {
    lastActiveMs = nowMs;

    if (smoothedEnergy >= highThreshold) {
      // Alternate subtly between open and half on sustained loudness for expressive singing
      if (volumeVariation > threshold * 0.45 && elapsedSinceChange >= minChangeMs * 1.4) {
        cycleFlip = !cycleFlip;
      }
      desiredState = cycleFlip && smoothedEnergy < highThreshold * 1.35 ? 'half' : 'open';
    } else {
      desiredState = 'half';
    }
  } else {
    // Hold slightly during release relaxation before snapping closed
    if (nowMs - prev.lastActiveMs >= releaseMs) {
      desiredState = 'closed';
    } else if (prev.mouthState === 'open') {
      desiredState = 'half';
    }
  }

  let finalState = prev.mouthState;
  let lastTransitionMs = prev.lastTransitionMs;

  if (desiredState !== prev.mouthState && elapsedSinceChange >= minChangeMs) {
    finalState = desiredState;
    lastTransitionMs = nowMs;
  }

  return {
    mouthState: finalState,
    rms,
    peak,
    smoothedEnergy,
    isVocalActive: isAboveThreshold,
    nextState: {
      mouthState: finalState,
      smoothedEnergy,
      lastEnergy: rawEnergy,
      lastTransitionMs,
      lastActiveMs,
      cycleFlip,
    },
  };
}
