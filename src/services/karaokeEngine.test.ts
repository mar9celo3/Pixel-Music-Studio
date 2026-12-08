import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_SUBTITLE_STYLE } from './subtitleStyleService';
import {
  buildProportionalWordTimings,
  computeKaraokeState,
  resolveWordTimings,
} from './karaokeEngine';
import type { SubtitleBlock } from '../types/subtitle';

const SAMPLE_BLOCK: SubtitleBlock = {
  id: 'k1',
  index: 1,
  startMs: 1000,
  endMs: 4000,
  text: 'Canta fuerte\ncon emoción',
  validationStatus: 'valid',
  issues: [],
};

test('buildProportionalWordTimings distributes duration across Spanish words preserving total span', () => {
  const timings = buildProportionalWordTimings(SAMPLE_BLOCK.text, 3000);
  assert.equal(timings.length, 4);
  assert.equal(timings[0].text, 'Canta');
  assert.equal(timings[3].text, 'emoción');
  const last = timings[timings.length - 1];
  assert.equal(last.startOffsetMs + last.durationMs, 3000);
});

test('computeKaraokeState advances words proportionally in word mode (LTR and RTL)', () => {
  const ltrStyle = {
    ...DEFAULT_SUBTITLE_STYLE,
    karaokeMode: 'word' as const,
    karaokeDirection: 'ltr' as const,
    karaokeTransition: 'smooth' as const,
  };

  const early = computeKaraokeState(SAMPLE_BLOCK, ltrStyle, 1100);
  assert.equal(early.enabled, true);
  assert.equal(early.lines.length, 2);
  assert.ok(early.lines[0].words[0].progress > 0 && early.lines[0].words[0].progress < 1);
  assert.equal(early.lines[1].words[1].progress, 0);

  const late = computeKaraokeState(SAMPLE_BLOCK, ltrStyle, 3950);
  assert.equal(late.lines[0].words[0].progress, 1);
  assert.ok(late.lines[1].words[1].progress > 0.8);

  const rtlStyle = {
    ...ltrStyle,
    karaokeDirection: 'rtl' as const,
  };
  const earlyRtl = computeKaraokeState(SAMPLE_BLOCK, rtlStyle, 1100);
  assert.ok(earlyRtl.lines[1].words[1].progress > 0);
  assert.equal(earlyRtl.lines[0].words[0].progress, 0);
});

test('resolveWordTimings respects manual user-adjusted word durations', () => {
  const customBlock: SubtitleBlock = {
    ...SAMPLE_BLOCK,
    wordTimings: [
      { wordIndex: 0, text: 'Canta', startOffsetMs: 0, durationMs: 200 },
      { wordIndex: 1, text: 'fuerte', startOffsetMs: 200, durationMs: 300 },
      { wordIndex: 2, text: 'con', startOffsetMs: 500, durationMs: 500 },
      { wordIndex: 3, text: 'emoción', startOffsetMs: 1000, durationMs: 2000 },
    ],
  };

  const resolved = resolveWordTimings(customBlock);
  assert.equal(resolved[0].durationMs, 200);
  assert.equal(resolved[3].startOffsetMs, 1000);
  assert.equal(resolved[3].durationMs, 2000);
});

test('computeKaraokeState supports progressive horizontal sweep and line mode', () => {
  const progressiveStyle = {
    ...DEFAULT_SUBTITLE_STYLE,
    karaokeMode: 'progressive' as const,
    karaokeSpeed: 1,
  };

  const mid = computeKaraokeState(SAMPLE_BLOCK, progressiveStyle, 2500);
  assert.equal(mid.enabled, true);
  assert.equal(mid.overallProgressPct, 50);

  const lineStyle = {
    ...DEFAULT_SUBTITLE_STYLE,
    karaokeMode: 'line' as const,
    karaokeTransition: 'instant' as const,
  };
  const lineInstant = computeKaraokeState(SAMPLE_BLOCK, lineStyle, 1000);
  assert.equal(lineInstant.overallProgressPct, 100);
  assert.equal(lineInstant.lines[0].words[0].progress, 1);
});
