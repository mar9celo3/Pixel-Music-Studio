import assert from 'node:assert/strict';
import test from 'node:test';
import {
  advanceAnimationRuntime,
  createAnimationRuntime,
  resolveActiveTimedAction,
  resolveCharacterAnimation,
  resolveEffectiveCharacterCommand,
} from './AnimationEngine.ts';
import {
  analyzeLipSyncFrame,
  createLipSyncRuntimeState,
  DEFAULT_LIP_SYNC_SETTINGS,
} from './LipSyncEngine.ts';
import {
  analyzeDanceFrame,
  createDanceSyncRuntimeState,
  DEFAULT_DANCE_SYNC_SETTINGS,
} from './DanceSyncEngine.ts';
import { getBuiltInDemoMetadata, isDemoCharacterId } from '../services/demoSpritesheets.ts';
import {
  buildDefaultAnimationsForGrid,
  computeSpritesheetGrid,
  suggestSpritesheetGrid,
} from '../services/spritesheetService.ts';
import {
  createStageCharacterInstance,
  duplicateStageCharacterInstance,
  reorderCharacterLayer,
} from '../services/characterService.ts';
import type { CharacterTimedAction } from '../types/characterAction.ts';

test('AnimationEngine advances frames independently of refresh rate and handles loop vs once', () => {
  const marcelo = getBuiltInDemoMetadata()[0];
  const danceDef = resolveCharacterAnimation(marcelo, 'DANCING');
  // 8 fps -> 125ms per frame. Two 125ms advances == twenty-five 10ms advances (250ms total -> offset 2)
  let runtime60 = createAnimationRuntime(danceDef, 0);
  for (let i = 0; i < 25; i += 1) {
    runtime60 = advanceAnimationRuntime(runtime60, danceDef, 10, 1, true, true);
  }

  let runtimeLow = createAnimationRuntime(danceDef, 0);
  runtimeLow = advanceAnimationRuntime(runtimeLow, danceDef, 125, 1, true, true);
  runtimeLow = advanceAnimationRuntime(runtimeLow, danceDef, 125, 1, true, true);

  assert.equal(runtime60.localFrameIndex, 2);
  assert.equal(runtimeLow.localFrameIndex, 2);
  assert.equal(runtime60.sheetFrameIndex, runtimeLow.sheetFrameIndex);

  // Non-looping single-shot JUMP completes cleanly on last frame
  const jumpDef = resolveCharacterAnimation(marcelo, 'JUMP');
  let jumpRt = createAnimationRuntime(jumpDef, 0);
  for (let i = 0; i < 20; i += 1) {
    jumpRt = advanceAnimationRuntime(jumpRt, jumpDef, 50, 1, false, true);
  }
  assert.equal(jumpRt.completedOnce, true);
  assert.equal(jumpRt.sheetFrameIndex, jumpDef.endFrame);
});

test('AnimationEngine falls back gracefully to IDLE when a character lacks the requested animation', () => {
  const minimalChar = {
    ...getBuiltInDemoMetadata()[0],
    animations: {
      IDLE: getBuiltInDemoMetadata()[0].animations.IDLE,
    },
  };
  const resolved = resolveCharacterAnimation(minimalChar, 'INSTRUMENT');
  assert.equal(resolved.id, 'IDLE');
});

test('resolveActiveTimedAction selects highest-priority action deterministically across seeks', () => {
  const actions: CharacterTimedAction[] = [
    { id: 'a1', characterInstanceId: 'c1', startMs: 0, endMs: 10000, animation: 'IDLE', speed: 1, priority: 1 },
    { id: 'a2', characterInstanceId: 'c1', startMs: 10000, endMs: 25000, animation: 'SINGING', speed: 1.2, priority: 1 },
    { id: 'a3', characterInstanceId: 'c1', startMs: 12000, endMs: 16000, animation: 'CELEBRATION', speed: 1.5, priority: 5 },
    { id: 'a4', characterInstanceId: 'c2', startMs: 0, endMs: 20000, animation: 'DANCING', speed: 1, priority: 1 },
  ];

  assert.equal(resolveActiveTimedAction(actions, 'c1', 5000)?.animation, 'IDLE');
  assert.equal(resolveActiveTimedAction(actions, 'c1', 11000)?.animation, 'SINGING');
  assert.equal(resolveActiveTimedAction(actions, 'c1', 13500)?.animation, 'CELEBRATION');
  // Scrubbing backward restores SINGING cleanly
  assert.equal(resolveActiveTimedAction(actions, 'c1', 10500)?.animation, 'SINGING');
  // Character c2 remains completely independent
  assert.equal(resolveActiveTimedAction(actions, 'c2', 13500)?.animation, 'DANCING');
});

test('LipSyncEngine opens mouth on high audio energy, respects debounce, and closes on silence/pause', () => {
  let state = createLipSyncRuntimeState();
  const silentBuf = new Uint8Array(256).fill(128);
  const loudBuf = new Uint8Array(256).map((_, i) => (i % 2 === 0 ? 235 : 20));

  // Silent -> closed
  const r0 = analyzeLipSyncFrame(silentBuf, DEFAULT_LIP_SYNC_SETTINGS, state, 100, true);
  state = r0.nextState;
  assert.equal(r0.mouthState, 'closed');

  // Sustained loud signal past minChangeMs -> opens mouth
  const r1 = analyzeLipSyncFrame(loudBuf, DEFAULT_LIP_SYNC_SETTINGS, state, 250, true);
  state = r1.nextState;
  const r2 = analyzeLipSyncFrame(loudBuf, DEFAULT_LIP_SYNC_SETTINGS, state, 400, true);
  state = r2.nextState;
  assert.ok(r2.mouthState === 'open' || r2.mouthState === 'half');

  // Paused audio immediately closes mouth
  const rPaused = analyzeLipSyncFrame(loudBuf, DEFAULT_LIP_SYNC_SETTINGS, state, 500, false);
  assert.equal(rPaused.mouthState, 'closed');
});

test('DanceSyncEngine detects energy modes, enforces minStateHoldMs stability, and prioritizes manual override', () => {
  let state = createDanceSyncRuntimeState();
  const highPartyFreq = new Uint8Array(256).fill(210);
  const silentFreq = new Uint8Array(256).fill(0);

  // After minStateHoldMs elapses with high party energy -> switches cleanly to CELEBRATION
  const partySettings = { ...DEFAULT_DANCE_SYNC_SETTINGS, mode: 'party' as const, minStateHoldMs: 500 };
  let res = analyzeDanceFrame(highPartyFreq, 0.7, partySettings, true, state, 100, true);
  state = res.nextState;
  res = analyzeDanceFrame(highPartyFreq, 0.7, partySettings, true, state, 700, true);
  state = res.nextState;
  assert.equal(res.recommendedAnimation, 'CELEBRATION');

  // Brief 100ms dip must NOT flicker state before minStateHoldMs
  const dip = analyzeDanceFrame(silentFreq, 0, partySettings, true, state, 800, true);
  assert.equal(dip.recommendedAnimation, 'CELEBRATION');

  // Manual override command takes precedence over auto recommendation
  const marcelo = getBuiltInDemoMetadata()[0];
  const inst = createStageCharacterInstance(marcelo, []);
  const manualInst = { ...inst, manualOverrideAnimation: 'CLAP' as const };
  const cmd = resolveEffectiveCharacterCommand(manualInst, null, 'DANCING', true);
  assert.equal(cmd.animation, 'CLAP');
  assert.equal(cmd.source, 'manual');
});

test('spritesheetService grid math and characterService layer/duplication stay isolated', () => {
  const grid = computeSpritesheetGrid(256, 576, 64, 64);
  assert.deepEqual(grid, { columns: 4, rows: 9, totalFrames: 36 });

  const suggested = suggestSpritesheetGrid(256, 64);
  assert.equal(suggested.columns, 4);
  assert.equal(suggested.rows, 1);

  const anims = buildDefaultAnimationsForGrid(4, 3, 10);
  assert.equal(anims.IDLE?.startFrame, 0);
  assert.equal(anims.SINGING?.startFrame, 4);
  assert.equal(anims.DANCING?.startFrame, 8);

  const demos = getBuiltInDemoMetadata();
  const c1 = createStageCharacterInstance(demos[0], []);
  const c2 = duplicateStageCharacterInstance(c1, [c1]);
  assert.notEqual(c1.id, c2.id);
  // Mutating c2 settings must never mutate c1
  c2.lipSync.threshold = 0.25;
  assert.notEqual(c1.lipSync.threshold, c2.lipSync.threshold);

  const reordered = reorderCharacterLayer([c1, c2], c1.id, 'front');
  const foundC1 = reordered.find((c) => c.id === c1.id)!;
  const foundC2 = reordered.find((c) => c.id === c2.id)!;
  assert.ok(foundC1.zIndex > foundC2.zIndex);
});

test('Built-in characters include 16-bit, 32-bit, and Alta Calidad (HD) editions plus centered Las Lilis Logo', () => {
  const demos = getBuiltInDemoMetadata();
  assert.equal(demos.length, 12);

  for (const id of [
    'demo_marcelo',
    'demo_marcelo_32bit',
    'demo_marcelo_hd',
    'demo_lili',
    'demo_lili_32bit',
    'demo_lili_hd',
    'demo_las_lilis',
    'demo_las_lilis_32bit',
    'demo_las_lilis_hd',
    'demo_duke',
    'demo_duke_32bit',
    'demo_duke_hd',
  ]) {
    assert.ok(demos.some((d) => d.id === id), `Missing built-in character: ${id}`);
    assert.equal(isDemoCharacterId(id), true, `Expected isDemoCharacterId(${id}) === true`);
  }

  const bit16 = demos.filter((d) => d.bitDepth === '16bit');
  const bit32 = demos.filter((d) => d.bitDepth === '32bit');
  const hdChars = demos.filter((d) => d.bitDepth === 'hd');
  assert.equal(bit16.length, 4);
  assert.equal(bit32.length, 4);
  assert.equal(hdChars.length, 4);
  assert.ok(bit16.every((d) => d.spritesheet.frameWidth === 64 && d.spritesheet.frameHeight === 64));
  assert.ok(bit32.every((d) => d.spritesheet.frameWidth === 128 && d.spritesheet.frameHeight === 128));
  assert.ok(hdChars.every((d) => d.spritesheet.frameWidth === 256 && d.spritesheet.frameHeight === 256));

  const logo16 = demos.find((d) => d.id === 'demo_las_lilis')!;
  const logo32 = demos.find((d) => d.id === 'demo_las_lilis_32bit')!;
  const logoHd = demos.find((d) => d.id === 'demo_las_lilis_hd')!;
  assert.deepEqual(logo16.defaultPosition, { x: 50, y: 50 });
  assert.deepEqual(logo32.defaultPosition, { x: 50, y: 50 });
  assert.deepEqual(logoHd.defaultPosition, { x: 50, y: 50 });

  // Even when another character is already on stage, Las Lilis Logo defaults to exact center (50, 50)
  const marceloInst = createStageCharacterInstance(demos[0], []);
  const logoInst = createStageCharacterInstance(logoHd, [marceloInst]);
  assert.equal(logoInst.x, 50);
  assert.equal(logoInst.y, 50);
});

