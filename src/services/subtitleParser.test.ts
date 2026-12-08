import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildEditedSrtFilename,
  msToSrtTimestamp,
  parseSrtContent,
  parseSrtTimestamp,
  serializeToSrt,
  validateSubtitleBlocks,
} from './subtitleParser';

test('parseSrtTimestamp parses valid timestamps and rejects malformed ones', () => {
  assert.equal(parseSrtTimestamp('00:00:01,000'), 1000);
  assert.equal(parseSrtTimestamp('01:02:03,456'), 3723456);
  assert.equal(parseSrtTimestamp('00:00:04.500'), 4500);
  assert.equal(parseSrtTimestamp('00:60:00,000'), null);
  assert.equal(parseSrtTimestamp('00:00:60,000'), null);
  assert.equal(parseSrtTimestamp('invalid'), null);
});

test('msToSrtTimestamp formats milliseconds accurately to HH:MM:SS,mmm', () => {
  assert.equal(msToSrtTimestamp(0), '00:00:00,000');
  assert.equal(msToSrtTimestamp(4500), '00:00:04,500');
  assert.equal(msToSrtTimestamp(3723456), '01:02:03,456');
});

test('parseSrtContent handles UTF-8 BOM, CRLF, Spanish accents, and multi-line cues', () => {
  const srt =
    '\uFEFF1\r\n' +
    '00:00:01,000 --> 00:00:04,000\r\n' +
    '¡Hola, música con acentos y ñ!\r\n' +
    'Segunda línea de canción.\r\n' +
    '\r\n' +
    '2\r\n' +
    '00:00:04,500 --> 00:00:07,250\r\n' +
    '¿Escuchas el ritmo en 16 bits?\r\n';

  const result = parseSrtContent(srt);
  assert.equal(result.hadBom, true);
  assert.equal(result.errorCount, 0);
  assert.equal(result.warningCount, 0);
  assert.equal(result.blocks.length, 2);
  assert.equal(result.blocks[0].startMs, 1000);
  assert.equal(result.blocks[0].endMs, 4000);
  assert.equal(
    result.blocks[0].text,
    '¡Hola, música con acentos y ñ!\nSegunda línea de canción.',
  );
  assert.equal(result.blocks[1].startMs, 4500);
  assert.equal(result.blocks[1].endMs, 7250);
  assert.equal(result.blocks[1].text, '¿Escuchas el ritmo en 16 bits?');
});

test('parseSrtContent preserves malformed blocks with explicit errors instead of deleting them', () => {
  const srt = [
    '1',
    '00:00:05,000 --> 00:00:03,000',
    'Inicio mayor que fin',
    '',
    '2',
    '00:00:06,000 --> 00:00:08,000',
    '',
    '',
    '3',
    '00:99:00,000 --> 00:00:10,000',
    'Formato inválido',
    '',
    '4',
    '00:00:02,000 --> 00:00:04,000',
    'Fuera de orden cronológico',
  ].join('\n');

  const result = parseSrtContent(srt);
  assert.equal(result.blocks.length, 4);
  assert.equal(result.blocks[0].validationStatus, 'error');
  assert.ok(result.blocks[0].issues.some((i) => i.code === 'START_AFTER_OR_EQUAL_END'));
  assert.equal(result.blocks[1].validationStatus, 'error');
  assert.ok(result.blocks[1].issues.some((i) => i.code === 'EMPTY_TEXT'));
  assert.equal(result.blocks[2].validationStatus, 'error');
  assert.ok(result.blocks[2].issues.some((i) => i.code === 'INVALID_TIMESTAMP_FORMAT'));
  assert.equal(result.blocks[3].validationStatus, 'warning');
  assert.ok(result.blocks[3].issues.some((i) => i.code === 'OUT_OF_ORDER'));
});

test('serializeToSrt preserves valid SubRip format and line breaks', () => {
  const input = [
    '1',
    '00:00:01,000 --> 00:00:04,000',
    'Primera línea',
    'Segunda línea',
    '',
    '2',
    '00:00:04,500 --> 00:00:07,000',
    'Coro final con corazón',
    '',
  ].join('\n');

  const parsed = parseSrtContent(input);
  const revalidated = validateSubtitleBlocks(parsed.blocks);
  const exported = serializeToSrt(revalidated);
  assert.equal(exported, input);
});

test('buildEditedSrtFilename follows nombre_original_editado.srt convention', () => {
  assert.equal(buildEditedSrtFilename('mi_cancion.srt'), 'mi_cancion_editado.srt');
  assert.equal(buildEditedSrtFilename('mi_cancion.SRT'), 'mi_cancion_editado.srt');
  assert.equal(buildEditedSrtFilename('mi_cancion_editado.srt'), 'mi_cancion_editado.srt');
  assert.equal(buildEditedSrtFilename(null), 'subtitulos_editado.srt');
});
