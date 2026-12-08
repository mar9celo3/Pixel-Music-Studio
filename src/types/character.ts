/**
 * Stage character instance, behavior, lip-sync, and dance-sync configuration types.
 */

import type { AnimationCategory, MouthOpenState } from './animation';

export type CharacterControlMode = 'auto' | 'manual' | 'audio-sync';

export type DanceSyncMode = 'soft' | 'normal' | 'energetic' | 'party';

export type CharacterLayerDepth = 'behind-subtitles' | 'front-subtitles';

export interface LipSyncSettings {
  enabled: boolean;
  /** Activation threshold 0.01..0.5 */
  threshold: number;
  /** Gain sensitivity 0.4..3.0 */
  sensitivity: number;
  /** Exponential smoothing 0.1..0.95 */
  smoothing: number;
  /** Minimum ms between mouth state transitions */
  minChangeMs: number;
  /** Relaxation hold ms before closing mouth when audio drops */
  releaseMs: number;
}

export interface DanceSyncSettings {
  enabled: boolean;
  mode: DanceSyncMode;
  /** Sensitivity to beats & energy 0.4..3.0 */
  sensitivity: number;
  /** Visual movement bounce intensity 0.2..2.0 */
  intensity: number;
  /** Animation speed responsiveness 0.5..2.0 */
  speed: number;
  /** Minimum energy threshold to start dancing 0.02..0.5 */
  threshold: number;
  /** Minimum ms to remain in an auto-selected dance/idle state to prevent flicker */
  minStateHoldMs: number;
}

export interface StageCharacterInstance {
  id: string;
  libraryId: string;
  name: string;
  /** Relative horizontal center on stage (0..100%) */
  x: number;
  /** Relative vertical center on stage (0..100%) */
  y: number;
  /** Uniform sprite scale multiplier (0.3..4.0) preserving original aspect ratio */
  scale: number;
  /** Rotation in degrees (-180..180) */
  rotation: number;
  /** Horizontal mirror flip */
  flipX: boolean;
  /** Opacity (0..1) */
  opacity: number;
  /** Layer stacking order among stage characters */
  zIndex: number;
  /** Whether character draws behind subtitles (default) or in front */
  subtitleLayer: CharacterLayerDepth;
  /** Active/selected animation category */
  currentAnimation: AnimationCategory;
  /** Speed multiplier (0.25..3.0) */
  animationSpeed: number;
  /** Loop animation continuously or play once */
  loop: boolean;
  /** Manual playback state for this character's sprite animation */
  isPlaying: boolean;
  /** Optional starting frame offset within the current animation */
  startFrameOffset: number;
  /** Control mode: automatic, manual, or audio-synced */
  controlMode: CharacterControlMode;
  /** Toggle for automatic audio-driven state selection */
  autoSyncEnabled: boolean;
  /** Active manual override animation (reverts to auto when finished if single-shot) */
  manualOverrideAnimation: AnimationCategory | null;
  lipSync: LipSyncSettings;
  danceSync: DanceSyncSettings;
}

/** Live runtime telemetry computed per character at 60fps without flooding React renders */
export interface CharacterLiveSnapshot {
  instanceId: string;
  resolvedAnimation: AnimationCategory;
  currentFrame: number;
  mouthState: MouthOpenState;
  vocalEnergy: number;
  danceEnergy: number;
  beatPulse: number;
  effectiveSpeed: number;
  source: 'timed-action' | 'manual' | 'auto-audio' | 'idle';
}

export interface CharacterAssetManifestEntry {
  libraryId: string;
  name: string;
  fileName: string;
  isCustom: boolean;
}
