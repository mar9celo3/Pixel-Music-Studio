/**
 * Independent Subtitle Visual Style, Animation, Karaoke & Preset types for Stage 2.
 * Designed so Stage 3+ (PixiJS renderer & FFmpeg export) can read the exact same style model.
 */

export type PreviewAspectRatio = '16:9' | '9:16' | '1:1';

export type SubtitleScopeMode = 'global' | 'individual';

export type SubtitleSectionTag = 'none' | 'intro' | 'verse' | 'chorus' | 'bridge' | 'outro';

export type TextTransformMode = 'none' | 'uppercase' | 'lowercase';

export type TextAlignment = 'left' | 'center' | 'right';

export type BackgroundStyleMode =
  | 'none'
  | 'black'
  | 'translucent'
  | 'custom'
  | 'rounded'
  | 'box'
  | 'pixel';

export type EntranceAnimationType =
  | 'none'
  | 'fade'
  | 'slide-up'
  | 'slide-down'
  | 'slide-left'
  | 'slide-right'
  | 'zoom-in'
  | 'bounce'
  | 'typewriter'
  | 'pixel-in';

export type ExitAnimationType =
  | 'none'
  | 'fade'
  | 'slide-down'
  | 'slide-up'
  | 'zoom-out'
  | 'pixel-out';

export type ContinuousEffectType =
  | 'none'
  | 'pulse'
  | 'blink-glow'
  | 'vibrate'
  | 'float'
  | 'rhythmic-bounce';

export type KaraokeMode = 'off' | 'line' | 'word' | 'progressive';

export type KaraokeDirection = 'ltr' | 'rtl';

export type KaraokeTransition = 'smooth' | 'instant';

export interface WordTiming {
  wordIndex: number;
  text: string;
  /** Offset in ms from the subtitle block startMs */
  startOffsetMs: number;
  /** Duration of this word highlight in ms */
  durationMs: number;
}

export interface SubtitleStyle {
  // Typography
  fontFamily: string;
  fontSize: number;
  fontWeight: number;
  bold: boolean;
  italic: boolean;
  textTransform: TextTransformMode;
  letterSpacing: number;
  lineHeight: number;
  alignment: TextAlignment;

  // Color
  fontColor: string;
  fontOpacity: number;

  // Outline
  outlineEnabled: boolean;
  outlineColor: string;
  outlineWidth: number;
  outlineIntensity: number;

  // Drop Shadow
  shadowEnabled: boolean;
  shadowColor: string;
  shadowOffsetX: number;
  shadowOffsetY: number;
  shadowBlur: number;
  shadowOpacity: number;

  // Glow (Brillo)
  glowEnabled: boolean;
  glowColor: string;
  glowIntensity: number;
  glowRadius: number;

  // Background Box
  backgroundMode: BackgroundStyleMode;
  backgroundColor: string;
  backgroundOpacity: number;
  backgroundRadius: number;
  backgroundPaddingX: number;
  backgroundPaddingY: number;
  backgroundAutoWidth: boolean;
  backgroundCustomWidth: number;

  // Visual Position (relative percentages for aspect-ratio & export portability)
  positionX: number;
  positionY: number;
  scale: number;
  safeMarginEnabled: boolean;

  // Animations
  entranceAnimation: EntranceAnimationType;
  entranceDurationMs: number;
  exitAnimation: ExitAnimationType;
  exitDurationMs: number;
  continuousEffect: ContinuousEffectType;
  animationIntensity: number;
  animationSpeed: number;
  animationDelayMs: number;
  animationRepeat: boolean;

  // Karaoke
  karaokeMode: KaraokeMode;
  karaokeBaseColor: string;
  karaokeHighlightColor: string;
  karaokeSpeed: number;
  karaokeDirection: KaraokeDirection;
  karaokeTransition: KaraokeTransition;
}

export interface SubtitleStylePreset {
  id: string;
  name: string;
  description: string;
  builtIn: boolean;
  style: SubtitleStyle;
}

export interface ColorCombinationPreset {
  id: string;
  name: string;
  fontColor: string;
  outlineColor: string;
  shadowColor: string;
  backgroundColor: string;
  glowColor?: string;
  glowEnabled?: boolean;
  karaokeHighlightColor?: string;
}

export interface FontOption {
  id: string;
  label: string;
  cssFamily: string;
  category: 'sans' | 'display' | 'mono' | 'pixel' | 'custom';
}

export interface CustomFontRecord {
  id: string;
  name: string;
  fileName: string;
  format: 'ttf' | 'otf' | 'woff2';
  cssFamily: string;
  objectUrl: string;
}

export type StyleInspectorTab =
  | 'text'
  | 'color'
  | 'outline'
  | 'background'
  | 'position'
  | 'animation'
  | 'karaoke';
