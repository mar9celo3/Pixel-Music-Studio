/**
 * DanceSyncEngine — Rhythmic energy & approximate beat-pulse analyzer.
 *
 * Analyzes Web Audio API frequency spectrum (bass + mid energy) and overall energy
 * to recommend stable, non-flickering dance/singing/celebration states with
 * configurable modes (soft, normal, energetic, party) and minimum state dwell time.
 */

import type { AnimationCategory } from '../types/animation';
import type { DanceSyncMode, DanceSyncSettings } from '../types/character';

export interface DanceSyncRuntimeState {
  currentAutoState: AnimationCategory;
  lastStateChangeMs: number;
  smoothedEnergy: number;
  rollingBassAvg: number;
  beatPulse: number;
  lastBeatMs: number;
}

export interface DanceSyncFrameResult {
  recommendedAnimation: AnimationCategory;
  smoothedEnergy: number;
  bassEnergy: number;
  vocalBandEnergy: number;
  beatPulse: number;
  beatDetected: boolean;
  danceSpeedMultiplier: number;
  motionIntensity: number;
  nextState: DanceSyncRuntimeState;
}

export const DEFAULT_DANCE_SYNC_SETTINGS: DanceSyncSettings = {
  enabled: true,
  mode: 'normal',
  sensitivity: 1.25,
  intensity: 1.0,
  speed: 1.0,
  threshold: 0.08,
  minStateHoldMs: 1100,
};

const MODE_PROFILES: Record<
  DanceSyncMode,
  { motionScale: number; speedScale: number; celebrationFactor: number; beatRatio: number }
> = {
  soft: { motionScale: 0.45, speedScale: 0.8, celebrationFactor: 3.4, beatRatio: 1.42 },
  normal: { motionScale: 0.85, speedScale: 1.0, celebrationFactor: 2.55, beatRatio: 1.28 },
  energetic: { motionScale: 1.25, speedScale: 1.25, celebrationFactor: 2.0, beatRatio: 1.2 },
  party: { motionScale: 1.6, speedScale: 1.45, celebrationFactor: 1.65, beatRatio: 1.15 },
};

export function createDanceSyncRuntimeState(): DanceSyncRuntimeState {
  return {
    currentAutoState: 'IDLE',
    lastStateChangeMs: 0,
    smoothedEnergy: 0,
    rollingBassAvg: 0.05,
    beatPulse: 0,
    lastBeatMs: 0,
  };
}

/**
 * Extracts normalized low-frequency (bass/beat) and mid-frequency (vocal presence) bands
 * from an AnalyserNode Uint8Array frequency spectrum (0..255).
 */
export function computeSpectralBands(frequencyData: Uint8Array): {
  overall: number;
  bass: number;
  vocalMid: number;
} {
  if (!frequencyData || frequencyData.length === 0) {
    return { overall: 0, bass: 0, vocalMid: 0 };
  }

  const len = frequencyData.length;
  // Bass: lowest ~12% of bins (approx 40–250 Hz for 44.1kHz FFT 256/512)
  const bassEnd = Math.max(2, Math.floor(len * 0.12));
  // Vocal mid-band: ~12%..45% of bins (approx 250 Hz – 3.5 kHz)
  const midEnd = Math.max(bassEnd + 2, Math.floor(len * 0.45));

  let totalSum = 0;
  let bassSum = 0;
  let midSum = 0;

  for (let i = 0; i < len; i += 1) {
    const val = frequencyData[i] / 255;
    totalSum += val;
    if (i < bassEnd) {
      bassSum += val;
    } else if (i < midEnd) {
      midSum += val;
    }
  }

  return {
    overall: totalSum / len,
    bass: bassSum / bassEnd,
    vocalMid: midSum / Math.max(1, midEnd - bassEnd),
  };
}

/**
 * Pure deterministic dance & automatic state step.
 * Never uses random transitions; enforces minStateHoldMs hysteresis to avoid rapid flicker.
 */
export function analyzeDanceFrame(
  frequencyData: Uint8Array | null,
  rmsEnergy: number,
  settings: DanceSyncSettings,
  lipSyncEnabled: boolean,
  prev: DanceSyncRuntimeState,
  nowMs: number,
  isAudioPlaying: boolean,
): DanceSyncFrameResult {
  if (!isAudioPlaying || !frequencyData || frequencyData.length === 0) {
    const decayedEnergy = prev.smoothedEnergy * 0.8;
    const decayedPulse = prev.beatPulse * 0.78;
    return {
      recommendedAnimation: 'IDLE',
      smoothedEnergy: decayedEnergy < 0.005 ? 0 : decayedEnergy,
      bassEnergy: 0,
      vocalBandEnergy: 0,
      beatPulse: decayedPulse < 0.005 ? 0 : decayedPulse,
      beatDetected: false,
      danceSpeedMultiplier: 1,
      motionIntensity: 0,
      nextState: {
        ...prev,
        currentAutoState: 'IDLE',
        smoothedEnergy: decayedEnergy < 0.005 ? 0 : decayedEnergy,
        beatPulse: decayedPulse < 0.005 ? 0 : decayedPulse,
      },
    };
  }

  const profile = MODE_PROFILES[settings.mode] ?? MODE_PROFILES.normal;
  const sensitivity = Math.max(0.3, Math.min(3.5, settings.sensitivity || 1.25));
  const threshold = Math.max(0.01, Math.min(0.6, settings.threshold || 0.08));
  const minHoldMs = Math.max(300, Math.min(4000, settings.minStateHoldMs || 1100));

  const bands = computeSpectralBands(frequencyData);
  const combinedRaw = Math.min(1, (bands.overall * 0.55 + bands.bass * 0.3 + rmsEnergy * 0.45) * sensitivity);
  const smoothedEnergy = prev.smoothedEnergy * 0.72 + combinedRaw * 0.28;

  // Approximate beat detection by comparing instantaneous bass to rolling bass average
  const rollingBassAvg = prev.rollingBassAvg * 0.92 + bands.bass * 0.08;
  const minBeatCooldownMs = settings.mode === 'party' ? 210 : 280;
  const beatDetected =
    settings.enabled &&
    bands.bass > Math.max(threshold * 0.85, rollingBassAvg * profile.beatRatio) &&
    nowMs - prev.lastBeatMs >= minBeatCooldownMs;

  const beatPulse = beatDetected
    ? Math.min(1, 0.55 + bands.bass * 0.65)
    : Math.max(0, prev.beatPulse * 0.86);

  // Determine candidate animation strictly from musical energy bands
  let candidate: AnimationCategory = 'IDLE';
  if (smoothedEnergy < threshold) {
    candidate = 'IDLE';
  } else if (
    settings.enabled &&
    smoothedEnergy >= Math.min(0.92, threshold * profile.celebrationFactor)
  ) {
    candidate = settings.mode === 'soft' ? 'DANCING' : 'CELEBRATION';
  } else if (
    lipSyncEnabled &&
    bands.vocalMid * sensitivity >= threshold * 1.15 &&
    bands.vocalMid >= bands.bass * 0.85
  ) {
    candidate = 'SINGING';
  } else if (settings.enabled) {
    candidate = 'DANCING';
  } else if (lipSyncEnabled) {
    candidate = 'SINGING';
  }

  // Enforce minimum dwell time in the current state (except returning cleanly to IDLE after silence)
  const elapsedInState = nowMs - prev.lastStateChangeMs;
  let nextAutoState = prev.currentAutoState;
  let lastStateChangeMs = prev.lastStateChangeMs;

  if (candidate !== prev.currentAutoState && elapsedInState >= minHoldMs) {
    nextAutoState = candidate;
    lastStateChangeMs = nowMs;
  }

  const danceSpeedMultiplier = settings.enabled
    ? Math.max(
        0.5,
        Math.min(
          2.6,
          (settings.speed || 1) * profile.speedScale * (0.85 + smoothedEnergy * 0.55),
        ),
      )
    : 1;

  const motionIntensity = settings.enabled
    ? Math.max(0, Math.min(2.2, (settings.intensity || 1) * profile.motionScale * (0.4 + beatPulse * 0.9)))
    : 0;

  return {
    recommendedAnimation: nextAutoState,
    smoothedEnergy,
    bassEnergy: bands.bass,
    vocalBandEnergy: bands.vocalMid,
    beatPulse,
    beatDetected,
    danceSpeedMultiplier,
    motionIntensity,
    nextState: {
      currentAutoState: nextAutoState,
      lastStateChangeMs,
      smoothedEnergy,
      rollingBassAvg,
      beatPulse,
      lastBeatMs: beatDetected ? nowMs : prev.lastBeatMs,
    },
  };
}
