/**
 * Audio domain types for Pixel Music Studio.
 * Structured to support future Web Audio API waveform analysis and multi-track mixing.
 */

export type AudioLoadStatus = 'idle' | 'loading' | 'ready' | 'error';

export type PlaybackStatus = 'stopped' | 'playing' | 'paused';

export interface AudioTrackMetadata {
  /** Original local file name */
  fileName: string;
  /** File size in bytes */
  fileSizeBytes: number;
  /** MIME type reported by browser */
  mimeType: string;
  /** Duration in seconds */
  durationSec: number;
  /** Temporary Object URL created via URL.createObjectURL */
  objectUrl: string;
  /** Timestamp when loaded into the session */
  loadedAt: number;
}

export interface AudioPlayerState {
  track: AudioTrackMetadata | null;
  loadStatus: AudioLoadStatus;
  playbackStatus: PlaybackStatus;
  /** Current playback position in seconds (authoritative from HTMLAudioElement) */
  currentTimeSec: number;
  /** Current playback position in milliseconds */
  currentTimeMs: number;
  /** Total duration in seconds */
  durationSec: number;
  /** Volume from 0 to 1 */
  volume: number;
  /** Mute state */
  isMuted: boolean;
  /** Error message if audio loading or playback fails */
  error: string | null;
}
