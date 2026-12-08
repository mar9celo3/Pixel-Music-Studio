import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BUILT_IN_STYLE_PRESETS,
  COLOR_COMBINATION_PRESETS,
  DEFAULT_SUBTITLE_STYLE,
  buildSubtitleBackgroundStyle,
  buildSubtitleTextShadow,
  clampSubtitlePosition,
  hexToRgba,
  resolveEffectiveStyle,
} from './subtitleStyleService';
import type { SubtitleBlock } from '../types/subtitle';

test('built-in style presets and color presets include all 8 required entries', () => {
  assert.equal(BUILT_IN_STYLE_PRESETS.length, 8);
  assert.equal(COLOR_COMBINATION_PRESETS.length, 8);
  const names = BUILT_IN_STYLE_PRESETS.map((p) => p.name);
  assert.ok(names.includes('CLASSIC WHITE'));
  assert.ok(names.includes('RETRO ARCADE'));
  assert.ok(names.includes('NEON CYBER'));
  assert.ok(names.includes('KARAOKE GOLD'));
  assert.ok(names.includes('SYNTHWAVE'));
  assert.ok(names.includes('16 BIT GAME'));
  assert.ok(names.includes('CINEMATIC'));
  assert.ok(names.includes('ARCADE PARTY'));
});

test('resolveEffectiveStyle inherits globalStyle and applies individual overrides without mutating global', () => {
  const block: SubtitleBlock = {
    id: 'b1',
    index: 1,
    startMs: 1000,
    endMs: 4000,
    text: 'Coro especial',
    validationStatus: 'valid',
    issues: [],
    styleOverride: {
      fontColor: '#facc15',
      fontSize: 40,
    },
  };

  const merged = resolveEffectiveStyle(DEFAULT_SUBTITLE_STYLE, block);
  assert.equal(merged.fontColor, '#facc15');
  assert.equal(merged.fontSize, 40);
  assert.equal(merged.outlineColor, DEFAULT_SUBTITLE_STYLE.outlineColor);
  assert.equal(DEFAULT_SUBTITLE_STYLE.fontColor, '#ffffff');
});

test('clampSubtitlePosition enforces safe margins when enabled and viewport bounds otherwise', () => {
  const safe = clampSubtitlePosition(2, 99, true);
  assert.equal(safe.positionX, 10);
  assert.equal(safe.positionY, 90);

  const free = clampSubtitlePosition(2, 99, false);
  assert.equal(free.positionX, 4);
  assert.equal(free.positionY, 96);
});

test('buildSubtitleTextShadow and buildSubtitleBackgroundStyle generate valid CSS strings', () => {
  assert.equal(hexToRgba('#ffffff', 0.5), 'rgba(255, 255, 255, 0.500)');

  const shadowCss = buildSubtitleTextShadow({
    ...DEFAULT_SUBTITLE_STYLE,
    outlineEnabled: true,
    shadowEnabled: true,
    glowEnabled: true,
    glowColor: '#38bdf8',
    glowRadius: 14,
  });
  assert.ok(shadowCss.includes('rgba('));
  assert.notEqual(shadowCss, 'none');

  const noEffects = buildSubtitleTextShadow({
    ...DEFAULT_SUBTITLE_STYLE,
    outlineEnabled: false,
    shadowEnabled: false,
    glowEnabled: false,
  });
  assert.equal(noEffects, 'none');

  const pixelBg = buildSubtitleBackgroundStyle({
    ...DEFAULT_SUBTITLE_STYLE,
    backgroundMode: 'pixel',
    backgroundAutoWidth: false,
    backgroundCustomWidth: 75,
  });
  assert.equal(pixelBg.width, '75%');
  assert.equal(pixelBg.borderRadius, '0px');
  assert.ok(pixelBg.boxShadow.includes('4px 4px 0 0'));
});
