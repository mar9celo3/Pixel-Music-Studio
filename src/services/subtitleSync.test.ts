import test from 'node:test';
import assert from 'node:assert/strict';
import { parseSrtContent } from './subtitleParser';
import { findActiveSubtitle, findNextSubtitle, sortBlocksChronologically } from './subtitleSync';
import { formatAudioTime, formatFileSize } from './audioService';

const SAMPLE_SRT = [
  '1',
  '00:00:01,000 --> 00:00:04,000',
  'Verso uno',
  '',
  '2',
  '00:00:04,000 --> 00:00:07,500',
  'Verso dos consecutivo',
  '',
  '3',
  '00:00:09,000 --> 00:00:12,000',
  'Estribillo',
].join('\n');

test('findActiveSubtitle matches intervals strictly and hides between cues', () => {
  const { blocks } = parseSrtContent(SAMPLE_SRT);

  assert.equal(findActiveSubtitle(blocks, 0), null);
  assert.equal(findActiveSubtitle(blocks, 999), null);
  assert.equal(findActiveSubtitle(blocks, 1000)?.text, 'Verso uno');
  assert.equal(findActiveSubtitle(blocks, 3999)?.text, 'Verso uno');
  // Boundary handoff at exactly 4000ms transitions cleanly to block 2
  assert.equal(findActiveSubtitle(blocks, 4000)?.text, 'Verso dos consecutivo');
  // Gap between 7500ms and 9000ms hides text
  assert.equal(findActiveSubtitle(blocks, 7500), null);
  assert.equal(findActiveSubtitle(blocks, 8500), null);
  assert.equal(findActiveSubtitle(blocks, 9000)?.text, 'Estribillo');
  assert.equal(findActiveSubtitle(blocks, 12000), null);
});

test('sortBlocksChronologically fixes out-of-order blocks and clears OUT_OF_ORDER warning', () => {
  const unsortedSrt = [
    '1',
    '00:00:08,000 --> 00:00:10,000',
    'Segundo en el tiempo',
    '',
    '2',
    '00:00:01,000 --> 00:00:03,000',
    'Primero en el tiempo',
  ].join('\n');

  const parsed = parseSrtContent(unsortedSrt);
  assert.equal(parsed.warningCount, 1);

  const sorted = sortBlocksChronologically(parsed.blocks);
  assert.equal(sorted[0].text, 'Primero en el tiempo');
  assert.equal(sorted[1].text, 'Segundo en el tiempo');
  assert.equal(sorted[0].validationStatus, 'valid');
  assert.equal(sorted[1].validationStatus, 'valid');
  assert.equal(findNextSubtitle(sorted, 0)?.text, 'Primero en el tiempo');
});

test('formatAudioTime formats MM:SS and HH:MM:SS properly', () => {
  assert.equal(formatAudioTime(0), '00:00');
  assert.equal(formatAudioTime(65), '01:05');
  assert.equal(formatAudioTime(3661), '01:01:01');
  assert.equal(formatAudioTime(Number.NaN), '00:00');
});

test('formatFileSize formats bytes cleanly', () => {
  assert.equal(formatFileSize(512), '512 B');
  assert.equal(formatFileSize(2048), '2.0 KB');
  assert.equal(formatFileSize(3 * 1024 * 1024), '3.00 MB');
});
