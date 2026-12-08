import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_SUBTITLE_STYLE } from './subtitleStyleService';
import { applyTypewriterReveal, computeAnimationFrame } from './subtitleAnimationEngine';

test('computeAnimationFrame computes deterministic entrance, steady, and exit states', () => {
  const style = {
    ...DEFAULT_SUBTITLE_STYLE,
    entranceAnimation: 'slide-up' as const,
    entranceDurationMs: 400,
    exitAnimation: 'fade' as const,
    exitDurationMs: 400,
    continuousEffect: 'none' as const,
  };

  // Start of entrance
  const start = computeAnimationFrame(style, 0, 3000);
  assert.equal(start.opacity, 0);
  assert.ok(start.translateY > 20);

  // Mid entrance
  const midEnter = computeAnimationFrame(style, 200, 3000);
  assert.ok(midEnter.opacity > 0.5 && midEnter.opacity < 1);
  assert.ok(midEnter.translateY > 0 && midEnter.translateY < start.translateY);

  // Steady state mid-cue
  const steady = computeAnimationFrame(style, 1500, 3000);
  assert.equal(steady.opacity, 1);
  assert.equal(steady.translateY, 0);

  // Exit phase near block end (2800ms out of 3000ms -> 200ms left of 400ms exit)
  const exiting = computeAnimationFrame(style, 2800, 3000);
  assert.ok(exiting.opacity > 0 && exiting.opacity < 1);

  // Calling again with identical elapsedMs returns identical output (no drift/restart)
  const steadyAgain = computeAnimationFrame(style, 1500, 3000);
  assert.deepEqual(steady, steadyAgain);
});

test('typewriter entrance reveals characters progressively and honors animationDelayMs', () => {
  const style = {
    ...DEFAULT_SUBTITLE_STYLE,
    entranceAnimation: 'typewriter' as const,
    entranceDurationMs: 500,
    animationDelayMs: 200,
  };

  const duringDelay = computeAnimationFrame(style, 100, 3000);
  assert.equal(duringDelay.opacity, 0);
  assert.equal(duringDelay.visibleCharRatio, 0);
  assert.equal(applyTypewriterReveal('Hola mundo', duringDelay.visibleCharRatio), '');

  const halfReveal = computeAnimationFrame(style, 450, 3000);
  assert.equal(halfReveal.opacity, 1);
  assert.equal(halfReveal.visibleCharRatio, 0.5);
  assert.equal(applyTypewriterReveal('Hola mundo', halfReveal.visibleCharRatio), 'Hola ');

  const done = computeAnimationFrame(style, 1000, 3000);
  assert.equal(done.visibleCharRatio, 1);
  assert.equal(applyTypewriterReveal('Hola mundo', done.visibleCharRatio), 'Hola mundo');
});

test('continuous float effect modulates translateY and respects repeat flag', () => {
  const repeating = {
    ...DEFAULT_SUBTITLE_STYLE,
    continuousEffect: 'float' as const,
    animationRepeat: true,
    animationSpeed: 1,
  };
  const frameQuarter = computeAnimationFrame(repeating, 300, 4000);
  assert.ok(Math.abs(frameQuarter.translateY) > 5);

  const singleCycle = {
    ...repeating,
    animationRepeat: false,
  };
  const afterOneCycle = computeAnimationFrame(singleCycle, 2000, 4000);
  assert.equal(afterOneCycle.translateY, 0);
});
