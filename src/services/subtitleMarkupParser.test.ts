import assert from 'node:assert/strict';
import test from 'node:test';
import {
  extractInlineFontColors,
  parseSubtitleMarkup,
  sanitizeInlineFontColor,
  sliceSegmentsForTypewriter,
  stripSubtitleMarkup,
} from './subtitleMarkupParser.ts';
import { computeKaraokeState, tokenizeSubtitleWordsWithColors } from './karaokeEngine.ts';
import { parseSrtContent, serializeToSrt } from './subtitleParser.ts';
import { DEFAULT_SUBTITLE_STYLE } from './subtitleStyleService.ts';

test('sanitizeInlineFontColor accepts hex, bare hex, named colors, and rgb/rgba while rejecting unsafe CSS', () => {
  assert.equal(sanitizeInlineFontColor('#FF00AA'), '#ff00aa');
  assert.equal(sanitizeInlineFontColor('#0f8'), '#0f8');
  assert.equal(sanitizeInlineFontColor('ff00aa'), '#ff00aa');
  assert.equal(sanitizeInlineFontColor('0f8'), '#0f8');
  assert.equal(sanitizeInlineFontColor('YELLOW'), 'yellow');
  assert.equal(sanitizeInlineFontColor('"cyan"'), 'cyan');
  assert.equal(sanitizeInlineFontColor("'rgb(255, 128, 0)'"), 'rgb(255, 128, 0)');
  assert.equal(sanitizeInlineFontColor('rgba(56, 189, 248, 0.85)'), 'rgba(56, 189, 248, 0.85)');

  // Unsafe CSS / injection payloads must be rejected
  assert.equal(sanitizeInlineFontColor('red; background:url(javascript:alert(1))'), null);
  assert.equal(sanitizeInlineFontColor('expression(alert(1))'), null);
  assert.equal(sanitizeInlineFontColor('url(https://evil.test)'), null);
  assert.equal(sanitizeInlineFontColor('not-a-color'), null);
});

test('parseSubtitleMarkup handles quoted, unquoted, bare hex, uppercase, nested, multi-line, and unclosed <font> tags', () => {
  const segs = parseSubtitleMarkup(
    'Hola <font color=#38bdf8>mundo</font> <FONT COLOR="yellow">en <font color=ff00aa>16 bits</font>!</FONT>',
  );
  assert.deepEqual(segs, [
    { text: 'Hola ', color: null },
    { text: 'mundo', color: '#38bdf8' },
    { text: ' ', color: null },
    { text: 'en ', color: 'yellow' },
    { text: '16 bits', color: '#ff00aa' },
    { text: '!', color: 'yellow' },
  ]);

  const multiLine = parseSubtitleMarkup('<font color=lime>Primera línea\nSegunda línea</font>');
  assert.deepEqual(multiLine, [{ text: 'Primera línea\nSegunda línea', color: 'lime' }]);

  const unclosed = parseSubtitleMarkup('<font color="#facc15">Sin cierre');
  assert.deepEqual(unclosed, [{ text: 'Sin cierre', color: '#facc15' }]);

  // Non-<font> HTML stays literal escaped text (never interpreted as HTML)
  const untrusted = parseSubtitleMarkup('<script>alert(1)</script> <font color=red>ok</font>');
  assert.equal(untrusted[0].text, '<script>alert(1)</script> ');
  assert.equal(untrusted[0].color, null);
  assert.deepEqual(untrusted[1], { text: 'ok', color: 'red' });
});

test('stripSubtitleMarkup, extractInlineFontColors, and sliceSegmentsForTypewriter work accurately', () => {
  const raw = '<font color=#22c55e>¡Brilla</font> <font color=gold>hoy!</font>';
  assert.equal(stripSubtitleMarkup(raw), '¡Brilla hoy!');
  assert.deepEqual(extractInlineFontColors(raw), ['#22c55e', 'gold']);

  const segments = parseSubtitleMarkup(raw);
  // Half of 12 chars = 6 chars -> "¡Brill" still in #22c55e, never exposing "<font"
  const half = sliceSegmentsForTypewriter(segments, 0.5);
  assert.deepEqual(half, [{ text: '¡Brill', color: '#22c55e' }]);
});

test('SRT parser preserves <font color=...> on round-trip and flags tag-only empty blocks', () => {
  const srt = [
    '1',
    '00:00:01,000 --> 00:00:03,500',
    '<font color=#38bdf8>Verso azul</font> y <font color=yellow>dorado</font>',
    '',
    '2',
    '00:00:04,000 --> 00:00:05,000',
    '<font color="#ff0000">   </font>',
    '',
  ].join('\n');

  const parsed = parseSrtContent(srt);
  assert.equal(parsed.blocks.length, 2);
  assert.equal(parsed.blocks[0].validationStatus, 'valid');
  assert.equal(
    parsed.blocks[0].text,
    '<font color=#38bdf8>Verso azul</font> y <font color=yellow>dorado</font>',
  );
  assert.equal(parsed.blocks[1].validationStatus, 'error');
  assert.ok(parsed.blocks[1].issues.some((i) => i.code === 'EMPTY_TEXT'));

  const exported = serializeToSrt([parsed.blocks[0]]);
  assert.ok(exported.includes('<font color=#38bdf8>Verso azul</font> y <font color=yellow>dorado</font>'));
});

test('karaokeEngine strips <font> tags from words while preserving each word inlineColor', () => {
  const tokenized = tokenizeSubtitleWordsWithColors(
    '<font color=#38bdf8>Canta</font> fuerte <font color=ff00aa>ahora</font>',
  );
  assert.deepEqual(tokenized.flatWords, [
    { text: 'Canta', color: '#38bdf8' },
    { text: 'fuerte', color: null },
    { text: 'ahora', color: '#ff00aa' },
  ]);

  const karaoke = computeKaraokeState(
    {
      id: 'k1',
      index: 1,
      startMs: 1000,
      endMs: 4000,
      text: '<font color=#38bdf8>Canta</font> fuerte <font color=ff00aa>ahora</font>',
      validationStatus: 'valid',
      issues: [],
    },
    { ...DEFAULT_SUBTITLE_STYLE, karaokeMode: 'word' },
    1500,
  );

  assert.equal(karaoke.lines[0].words.length, 3);
  assert.equal(karaoke.lines[0].words[0].text, 'Canta');
  assert.equal(karaoke.lines[0].words[0].inlineColor, '#38bdf8');
  assert.equal(karaoke.lines[0].words[2].text, 'ahora');
  assert.equal(karaoke.lines[0].words[2].inlineColor, '#ff00aa');
});
