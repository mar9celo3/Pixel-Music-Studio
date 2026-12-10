/**
 * Stage 5 — Studio Timeline domain types.
 * Designed cleanly so Stage 6 (MP4 Video Export) can evaluate any frame deterministically at time t.
 */

import type { AnimationCategory } from './animation';
import type {
  EnvironmentEffectPlacement,
  EnvironmentEffectType,
  RenderQualityLevel,
} from './environmentEffect';
import type { LightingVariantId } from './lighting';

export type TimelineTrackType =
  | 'audio'
  | 'scene'
  | 'character'
  | 'subtitle'
  | 'effect'
  | 'overlay';

export interface TimelineTrack {
  id: string;
  name: string;
  type: TimelineTrackType;
  color: string;
  visible: boolean;
  locked: boolean;
  muted: boolean;
  /** Audio track master volume (0..1) */
  volume: number;
  collapsed: boolean;
  order: number;
}

export type ClipTransitionType =
  | 'cut'
  | 'fade-black'
  | 'fade-from-black'
  | 'dissolve'
  | 'crossfade'
  | 'slide-horizontal'
  | 'slide-vertical'
  | 'zoom-in'
  | 'zoom-out'
  | 'flash';

export interface ClipTransitionConfig {
  type: ClipTransitionType;
  /** Duration in seconds (0.1..4.0) */
  durationSec: number;
}

export type KeyframeProperty =
  | 'x'
  | 'y'
  | 'scale'
  | 'rotation'
  | 'opacity'
  | 'volume'
  | 'effectIntensity';

export type KeyframeInterpolation =
  | 'linear'
  | 'ease-in'
  | 'ease-out'
  | 'ease-in-out'
  | 'constant';

export interface ClipKeyframe {
  id: string;
  /** Local time in seconds relative to clip startSec (0 .. clip.durationSec) */
  timeSec: number;
  value: number;
  interpolation: KeyframeInterpolation;
}

export interface ClipKeyframeTrack {
  property: KeyframeProperty;
  enabled: boolean;
  keyframes: ClipKeyframe[];
}

export interface AudioClipConfig {
  fileName: string | null;
  audioRole: 'main' | 'extra';
  volume: number;
  muted: boolean;
  fadeInSec: number;
  fadeOutSec: number;
  /** Offset into the source audio in seconds */
  trimStartSec: number;
  /** Optional source total duration in seconds */
  sourceDurationSec: number;
  loop: boolean;
}

export interface SceneClipConfig {
  sceneId: string;
  variant: LightingVariantId;
  parallaxEnabled: boolean;
  parallaxIntensity: number;
  animationEnabled: boolean;
  opacity: number;
}

export interface CharacterClipConfig {
  libraryId: string;
  animation: AnimationCategory;
  /** Horizontal stage position 0..100% */
  x: number;
  /** Vertical stage position 0..100% */
  y: number;
  /** Scale multiplier 0.3..4.0 */
  scale: number;
  /** Rotation in degrees -180..180 */
  rotation: number;
  /** Opacity 0..1 */
  opacity: number;
  flipX: boolean;
  zIndex: number;
  animationSpeed: number;
  autoSyncEnabled: boolean;
}

export interface SubtitleClipConfig {
  /** Shared Stage 2 SubtitleBlock.id for 1:1 synchronization */
  subtitleBlockId: string;
  /** Mirror of block text for quick preview on timeline */
  text: string;
  opacity: number;
}

export interface EffectClipConfig {
  effectType: EnvironmentEffectType;
  intensity: number;
  speed: number;
  amount: number;
  size: number;
  opacity: number;
  direction: 'down' | 'left' | 'right' | 'up';
  placement: EnvironmentEffectPlacement;
  titleText?: string;
  titleColor?: string;
  positionX?: number;
  positionY?: number;
}

export type OverlayShapeType = 'top-title' | 'badge' | 'banner' | 'frame' | 'neon-line';

export interface OverlayClipConfig {
  shape: OverlayShapeType;
  label: string;
  color: string;
  backgroundColor: string;
  x: number;
  y: number;
  scale: number;
  rotation: number;
  opacity: number;
}

export interface TimelineClip {
  id: string;
  type: TimelineTrackType;
  name: string;
  trackId: string;
  /** Start time on the timeline in seconds */
  startSec: number;
  /** Duration in seconds (strictly >= MIN_CLIP_DURATION_SEC) */
  durationSec: number;
  /** Derived convenience value: startSec + durationSec */
  endSec: number;
  visible: boolean;
  locked: boolean;
  /** Reference to underlying resource (sceneId, character libraryId, subtitleBlockId, effectType, audio fileName) */
  resourceId: string;
  transitionIn?: ClipTransitionConfig;
  transitionOut?: ClipTransitionConfig;
  keyframes: ClipKeyframeTrack[];
  audioConfig?: AudioClipConfig;
  sceneConfig?: SceneClipConfig;
  characterConfig?: CharacterClipConfig;
  subtitleConfig?: SubtitleClipConfig;
  effectConfig?: EffectClipConfig;
  overlayConfig?: OverlayClipConfig;
}

export type TimelineSnapMode = '1s' | '0.5s' | '0.25s' | 'beats' | 'clips';

export interface TimelineProjectData {
  /** Total timeline length in seconds */
  durationSec: number;
  /** Optional explicit final cut point in seconds (defines final exported & played video duration) */
  videoEndSec?: number | null;
  tracks: TimelineTrack[];
  clips: TimelineClip[];
  /** Optional detected or manual musical beat positions in seconds */
  beatMarkersSec: number[];
  snapEnabled: boolean;
  snapMode: TimelineSnapMode;
  previewResolution: RenderQualityLevel;
}

export interface WaveformData {
  /** Normalized peak amplitudes in [0..1] */
  peaks: number[];
  durationSec: number;
  sampleCount: number;
  beatMarkersSec: number[];
  fileName: string;
}

export const MIN_CLIP_DURATION_SEC = 0.2;
export const MIN_VIDEO_END_SEC = 0.5;
export const DEFAULT_TIMELINE_DURATION_SEC = 30;

export const TRACK_TYPE_META: Record<
  TimelineTrackType,
  { label: string; shortLabel: string; color: string; accentBg: string }
> = {
  audio: {
    label: 'Audio',
    shortLabel: 'AUDIO',
    color: '#22c55e',
    accentBg: 'rgba(34, 197, 94, 0.16)',
  },
  scene: {
    label: 'Escenarios',
    shortLabel: 'ESCENARIOS',
    color: '#8b5cf6',
    accentBg: 'rgba(139, 92, 246, 0.18)',
  },
  character: {
    label: 'Personajes',
    shortLabel: 'PERSONAJES',
    color: '#f59e0b',
    accentBg: 'rgba(245, 158, 11, 0.18)',
  },
  subtitle: {
    label: 'Subtítulos',
    shortLabel: 'SUBTÍTULOS',
    color: '#38bdf8',
    accentBg: 'rgba(56, 189, 248, 0.18)',
  },
  effect: {
    label: 'Efectos visuales',
    shortLabel: 'EFECTOS',
    color: '#ec4899',
    accentBg: 'rgba(236, 72, 153, 0.18)',
  },
  overlay: {
    label: 'Capas adicionales',
    shortLabel: 'CAPAS',
    color: '#14b8a6',
    accentBg: 'rgba(20, 184, 166, 0.18)',
  },
};

export const CLIP_TRANSITION_LABELS_ES: Record<ClipTransitionType, string> = {
  cut: 'Corte directo',
  'fade-black': 'Fade a negro',
  'fade-from-black': 'Fade desde negro',
  dissolve: 'Disolución',
  crossfade: 'Crossfade suave',
  'slide-horizontal': 'Deslizamiento horizontal',
  'slide-vertical': 'Deslizamiento vertical',
  'zoom-in': 'Zoom in',
  'zoom-out': 'Zoom out',
  flash: 'Destello (Flash)',
};

export const KEYFRAME_PROPERTY_LABELS_ES: Record<KeyframeProperty, string> = {
  x: 'Posición X (%)',
  y: 'Posición Y (%)',
  scale: 'Escala',
  rotation: 'Rotación (°)',
  opacity: 'Opacidad',
  volume: 'Volumen',
  effectIntensity: 'Intensidad efecto',
};

export const KEYFRAME_INTERPOLATION_LABELS_ES: Record<KeyframeInterpolation, string> = {
  linear: 'Lineal',
  'ease-in': 'Suave entrada (Ease-In)',
  'ease-out': 'Suave salida (Ease-Out)',
  'ease-in-out': 'Entrada y salida (Ease-In-Out)',
  constant: 'Constante (Paso)',
};

export const SNAP_MODE_LABELS_ES: Record<TimelineSnapMode, string> = {
  '1s': '1 segundo',
  '0.5s': '0.5 segundos',
  '0.25s': '0.25 segundos',
  beats: 'Marcadores de ritmo',
  clips: 'Bordes de clips',
};
