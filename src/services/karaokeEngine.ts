import type { SubtitleStyle, WordTiming } from '../types/style';
import type { SubtitleBlock } from '../types/subtitle';
import { parseSubtitleMarkup, splitSegmentsIntoLines } from './subtitleMarkupParser';

export interface KaraokeWordState {
  wordIndex: number;
  text: string;
  /** Optional inline color from <font color=...> tag */
  inlineColor: string | null;
  /** Highlight completion from 0 (base) to 1 (highlighted) */
  progress: number;
  isCurrent: boolean;
}

export interface KaraokeLineState {
  words: KaraokeWordState[];
}

export interface KaraokeRenderState {
  enabled: boolean;
  mode: SubtitleStyle['karaokeMode'];
  /** Overall horizontal progress 0..100 for progressive / line modes */
  overallProgressPct: number;
  lines: KaraokeLineState[];
}

export interface StyledWordToken {
  text: string;
  color: string | null;
}

/**
 * Tokenizes multi-line text (including <font color=...> markup) into lines of clean visible words
 * while preserving accents, punctuation, and each word's inline font color.
 */
export function tokenizeSubtitleWordsWithColors(text: string): {
  lines: StyledWordToken[][];
  flatWords: StyledWordToken[];
} {
  const segments = parseSubtitleMarkup(text);
  const segmentLines = splitSegmentsIntoLines(segments);
  const lines: StyledWordToken[][] = [];
  const flatWords: StyledWordToken[] = [];

  for (const segLine of segmentLines) {
    const lineWords: StyledWordToken[] = [];
    let currentWord = '';
    let currentColor: string | null = null;

    const flushWord = () => {
      if (currentWord.length > 0) {
        const token: StyledWordToken = { text: currentWord, color: currentColor };
        lineWords.push(token);
        flatWords.push(token);
        currentWord = '';
        currentColor = null;
      }
    };

    for (const seg of segLine) {
      // Split segment preserving whitespace boundaries so adjacent styled fragments join into one word
      const chunks = seg.text.split(/(\s+)/);
      for (const chunk of chunks) {
        if (!chunk) continue;
        if (/^\s+$/.test(chunk)) {
          flushWord();
        } else {
          if (currentWord.length === 0) {
            currentColor = seg.color;
          } else if (currentColor === null && seg.color !== null) {
            currentColor = seg.color;
          }
          currentWord += chunk;
        }
      }
    }
    flushWord();
    lines.push(lineWords);
  }

  return { lines, flatWords };
}

/**
 * Tokenizes multi-line text into lines of non-empty visible words (stripping <font> markup).
 */
export function tokenizeSubtitleWords(text: string): { lines: string[][]; flatWords: string[] } {
  const { lines, flatWords } = tokenizeSubtitleWordsWithColors(text);
  return {
    lines: lines.map((line) => line.map((w) => w.text)),
    flatWords: flatWords.map((w) => w.text),
  };
}

/**
 * Builds proportional per-word timings when the SRT only provides line-level timestamps.
 * Weights each word proportionally by character count (minimum weight 1) across blockDurationMs.
 * Note: Proportional distribution is an automatic visual approximation, not phonetic sync.
 */
export function buildProportionalWordTimings(text: string, blockDurationMs: number): WordTiming[] {
  const { flatWords } = tokenizeSubtitleWords(text);
  if (flatWords.length === 0) return [];

  const safeDuration = Math.max(200, Number.isFinite(blockDurationMs) ? blockDurationMs : 2500);
  const weights = flatWords.map((w) => Math.max(1, Array.from(w).length));
  const totalWeight = weights.reduce((sum, w) => sum + w, 0);

  let cursorMs = 0;
  return flatWords.map((word, idx) => {
    const isLast = idx === flatWords.length - 1;
    const durationMs = isLast
      ? Math.max(50, Math.round(safeDuration - cursorMs))
      : Math.max(50, Math.round((weights[idx] / totalWeight) * safeDuration));

    const item: WordTiming = {
      wordIndex: idx,
      text: word,
      startOffsetMs: Math.round(cursorMs),
      durationMs,
    };
    cursorMs += durationMs;
    return item;
  });
}

/**
 * Resolves effective word timings: uses user-adjusted per-word timings when they match the
 * current word count, otherwise derives proportional timings automatically.
 */
export function resolveWordTimings(block: SubtitleBlock): WordTiming[] {
  const durationMs =
    Number.isFinite(block.startMs) && Number.isFinite(block.endMs) && block.endMs > block.startMs
      ? block.endMs - block.startMs
      : 2500;
  const { flatWords } = tokenizeSubtitleWords(block.text);

  if (
    Array.isArray(block.wordTimings) &&
    block.wordTimings.length === flatWords.length &&
    flatWords.length > 0
  ) {
    let cursor = 0;
    return block.wordTimings.map((wt, idx) => {
      const dur = Math.max(50, Math.round(wt.durationMs));
      const normalized: WordTiming = {
        wordIndex: idx,
        text: flatWords[idx],
        startOffsetMs: cursor,
        durationMs: dur,
      };
      cursor += dur;
      return normalized;
    });
  }

  return buildProportionalWordTimings(block.text, durationMs);
}

/**
 * Computes deterministic karaoke highlight state directly from audio currentTimeMs.
 */
export function computeKaraokeState(
  block: SubtitleBlock,
  style: SubtitleStyle,
  currentTimeMs: number,
): KaraokeRenderState {
  const { lines, flatWords } = tokenizeSubtitleWordsWithColors(block.text);

  if (style.karaokeMode === 'off' || flatWords.length === 0) {
    return {
      enabled: false,
      mode: style.karaokeMode,
      overallProgressPct: 0,
      lines: [],
    };
  }

  const blockDurationMs =
    Number.isFinite(block.startMs) && Number.isFinite(block.endMs) && block.endMs > block.startMs
      ? block.endMs - block.startMs
      : 2500;
  const speed = Math.max(0.25, Math.min(3, style.karaokeSpeed || 1));
  const rawElapsed = Math.max(0, currentTimeMs - block.startMs);
  const scaledElapsed = rawElapsed * speed;

  const overallProgress = Math.max(0, Math.min(1, scaledElapsed / blockDurationMs));
  const overallProgressPct = Math.round(overallProgress * 1000) / 10;

  if (style.karaokeMode === 'line') {
    const lineProgress =
      style.karaokeTransition === 'instant'
        ? rawElapsed >= 0
          ? 1
          : 0
        : Math.max(0, Math.min(1, scaledElapsed / Math.min(400, blockDurationMs)));

    let flatIdx = 0;
    const karaokeLines: KaraokeLineState[] = lines.map((lineWords) => ({
      words: lineWords.map((token) => {
        const idx = flatIdx;
        flatIdx += 1;
        return {
          wordIndex: idx,
          text: token.text,
          inlineColor: token.color,
          progress: lineProgress,
          isCurrent: lineProgress > 0,
        };
      }),
    }));

    return {
      enabled: true,
      mode: 'line',
      overallProgressPct: Math.round(lineProgress * 1000) / 10,
      lines: karaokeLines,
    };
  }

  const timings = resolveWordTimings(block);
  const totalWords = timings.length;

  let flatIdx = 0;
  const karaokeLines: KaraokeLineState[] = lines.map((lineWords) => ({
    words: lineWords.map((token) => {
      const idx = flatIdx;
      flatIdx += 1;

      const orderIdx = style.karaokeDirection === 'rtl' ? totalWords - 1 - idx : idx;
      const timing = timings[orderIdx] ?? {
        wordIndex: orderIdx,
        text: token.text,
        startOffsetMs: 0,
        durationMs: 300,
      };

      const start = timing.startOffsetMs;
      const end = start + Math.max(50, timing.durationMs);
      let progress = 0;
      let isCurrent = false;

      if (scaledElapsed >= end) {
        progress = 1;
      } else if (scaledElapsed >= start) {
        isCurrent = true;
        progress =
          style.karaokeTransition === 'instant'
            ? 1
            : Math.max(0, Math.min(1, (scaledElapsed - start) / Math.max(50, timing.durationMs)));
      }

      return {
        wordIndex: idx,
        text: token.text,
        inlineColor: token.color,
        progress: Math.round(progress * 1000) / 1000,
        isCurrent,
      };
    }),
  }));

  return {
    enabled: true,
    mode: style.karaokeMode,
    overallProgressPct,
    lines: karaokeLines,
  };
}
