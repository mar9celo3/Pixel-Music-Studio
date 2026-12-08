import type { SubtitleSectionTag, SubtitleStyle, WordTiming } from './style';

/**
 * Subtitle domain types for Pixel Music Studio.
 * Designed for Stage 1 (SRT import, editing, sync) and Stage 2 (individual styles, section tags, per-word karaoke).
 */

export type SubtitleValidationSeverity = 'error' | 'warning';

export type SubtitleValidationCode =
  | 'INVALID_TIMESTAMP_FORMAT'
  | 'START_AFTER_OR_EQUAL_END'
  | 'EMPTY_TEXT'
  | 'OUT_OF_ORDER'
  | 'OVERLAPPING_BLOCK'
  | 'NEGATIVE_TIMESTAMP';

export interface SubtitleValidationIssue {
  code: SubtitleValidationCode;
  severity: SubtitleValidationSeverity;
  message: string;
}

export type SubtitleValidationStatus = 'valid' | 'warning' | 'error';

export interface SubtitleBlock {
  /** Stable unique identifier for React keys and future timeline references */
  id: string;
  /** 1-based sequential display/SRT index */
  index: number;
  /** Start time in milliseconds */
  startMs: number;
  /** End time in milliseconds */
  endMs: number;
  /** Subtitle text (supports multi-line with \n) */
  text: string;
  /** Raw start timecode text preserved if user enters malformed input */
  rawStart?: string;
  /** Raw end timecode text preserved if user enters malformed input */
  rawEnd?: string;
  /** Validation summary for this block */
  validationStatus: SubtitleValidationStatus;
  /** Detailed validation issues attached to this block */
  issues: SubtitleValidationIssue[];
  /** Stage 2: Optional individual style overrides (inherits from globalStyle when omitted) */
  styleOverride?: Partial<SubtitleStyle> | null;
  /** Stage 2: Musical section label (Verso, Coro, Puente, Intro, Final) */
  sectionTag?: SubtitleSectionTag;
  /** Stage 2: Optional per-word timings for manual karaoke adjustment & future LRC import */
  wordTimings?: WordTiming[];
}

export type SubtitleLoadStatus = 'idle' | 'loading' | 'ready' | 'error';

export interface SubtitleParseResult {
  blocks: SubtitleBlock[];
  fileErrors: string[];
  errorCount: number;
  warningCount: number;
  hadBom: boolean;
}

export interface SubtitleFileMetadata {
  fileName: string;
  fileSizeBytes: number;
  importedAt: number;
  totalBlocks: number;
}

export type SubtitleFontFamily = 'pixel' | 'modern';

export interface SubtitleVisualSettings {
  fontFamily: SubtitleFontFamily;
  fontSizeScale: number;
  positionY: 'bottom' | 'middle' | 'top';
}
