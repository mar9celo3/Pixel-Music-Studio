import test from 'node:test';
import assert from 'node:assert/strict';
import { computeLayerParallaxOffset, DEFAULT_PARALLAX_SETTINGS } from './ParallaxEngine';
import {
  computeLightingVisual,
  DEFAULT_LIGHTING_SETTINGS,
  evaluateLightingTransition,
} from './LightingEngine';
import {
  ENVIRONMENT_EFFECT_CATALOG,
  QUALITY_PARTICLE_MULTIPLIER,
  computeAudioBarLevels,
  computeAudioWaveSamples,
  getEffectiveParticleCount,
  isSmoothVectorEffect,
  stepEffectRuntime,
  type EffectRuntimeState,
} from './ParticleEngine';
import {
  computeSceneTransitionVisual,
  resolveActiveSceneTransition,
} from './SceneTransitionEngine';
import { computeImageFitRect } from './SceneEngine';
import { createCustomLayerItem, moveLayerOrder, updateLayerItem } from '../services/layerService';
import {
  buildSceneAssetManifest,
  createDefaultSceneComposition,
  filterAndSortScenes,
} from '../services/sceneService';
import {
  getBuiltInDemoSceneMetadata,
  getHdSceneAssetKey,
  isHdDemoScene,
} from '../services/demoScenarios';
import {
  createEmptyProject,
  LocalStorageProjectRepository,
  PROJECT_SCHEMA_VERSION,
  type StorageLike,
} from '../services/projectService';
import { createEffectClip, createOverlayClip } from '../services/timelineService';
import type { EnvironmentEffectConfig, EnvironmentEffectType } from '../types/environmentEffect';
import type { SceneTimedTransition } from '../types/scene';

test('Demo scenarios cover all 9 pixel-art themes (16-bit & 32-bit) plus 5 Alta Calidad (HD) illustrations', () => {
  const demos = getBuiltInDemoSceneMetadata();
  const categories = new Set(demos.map((d) => d.category));
  const pixelDemos = demos.filter((d) => d.bitDepth !== 'hd');
  const hdDemos = demos.filter((d) => d.bitDepth === 'hd');

  assert.equal(demos.length, 23);
  assert.equal(demos.filter((d) => d.bitDepth === '16bit').length, 9);
  assert.equal(demos.filter((d) => d.bitDepth === '32bit').length, 9);
  assert.equal(hdDemos.length, 5);
  for (const cat of [
    'ports',
    'festive',
    'mountains',
    'beaches',
    'cities',
    'nature',
    'space',
    'theaters',
    'music_stages',
  ] as const) {
    assert.ok(categories.has(cat), `Missing required category: ${cat}`);
  }
  assert.ok(
    demos.some((d) => d.id === 'demo_valparaiso_port' && d.bitDepth === '16bit' && d.name.includes('Valparaíso')),
    'Expected Puerto de Valparaíso 16-bit scenario',
  );
  assert.ok(
    demos.some((d) => d.id === 'demo_valparaiso_port_32bit' && d.bitDepth === '32bit' && d.name.includes('Valparaíso')),
    'Expected Puerto de Valparaíso 32-bit scenario',
  );
  assert.ok(
    demos.some((d) => d.id === 'demo_christmas_village' && d.category === 'festive' && d.bitDepth === '16bit'),
    'Expected Christmas Village 16-bit scenario',
  );
  assert.ok(
    demos.some((d) => d.id === 'demo_christmas_village_32bit' && d.category === 'festive' && d.bitDepth === '32bit'),
    'Expected Christmas Village 32-bit scenario',
  );
  assert.ok(
    demos.some((d) => d.id === 'demo_valparaiso_avenue' && d.name.includes('Valparaíso')),
    'Expected Avenida Comercial de Valparaíso scenario',
  );
  assert.ok(
    pixelDemos.every((d) => d.isDemo && d.assetStatus === 'demo' && d.layers.length === 4),
    'All pixel-art built-in scenarios should be marked demo with 4 layers',
  );
  for (const hdId of [
    'demo_valparaiso_port_hd',
    'demo_christmas_village_hd',
    'demo_tropical_beach_hd',
    'demo_neon_music_stage_hd',
    'demo_andes_mountains_hd',
  ]) {
    const found = hdDemos.find((d) => d.id === hdId);
    assert.ok(found, `Missing HD scenario: ${hdId}`);
    assert.equal(isHdDemoScene(found), true);
    assert.ok(found.hdImageUrl && found.hdImageUrl.startsWith('/assets/hd/'));
    assert.equal(found.layers[0]?.assetKey, getHdSceneAssetKey(hdId));
  }
});

test('ParallaxEngine snaps offsets to integers and scales deeper layers more than sky', () => {
  const settings = { ...DEFAULT_PARALLAX_SETTINGS, enabled: true, intensity: 1.0, speed: 1.0 };
  const sky = computeLayerParallaxOffset({ role: 'sky', parallaxFactor: 0.1 }, settings, 2.0, 800, 450);
  const fg = computeLayerParallaxOffset({ role: 'foreground', parallaxFactor: 1.1 }, settings, 2.0, 800, 450);

  assert.equal(Number.isInteger(sky.dxPx), true);
  assert.equal(Number.isInteger(fg.dxPx), true);
  assert.ok(Math.abs(fg.dxPx) > Math.abs(sky.dxPx));
  assert.ok(fg.overscanScale >= 1);

  const disabled = computeLayerParallaxOffset(
    { role: 'foreground', parallaxFactor: 1.1 },
    { ...settings, enabled: false },
    2.0,
    800,
    450,
  );
  assert.deepEqual(disabled, { dxPx: 0, dyPx: 0, overscanScale: 1 });
});

test('LightingEngine simulates night lighting on single custom image without double-darkening dedicated art', () => {
  const nightSettings = { ...DEFAULT_LIGHTING_SETTINGS, variant: 'night' as const };
  const simulated = computeLightingVisual(nightSettings, false);
  const dedicated = computeLightingVisual(nightSettings, true);

  assert.ok(simulated.darkeningAlpha > dedicated.darkeningAlpha);
  assert.ok(simulated.tintAlpha > 0);
  assert.match(simulated.cssFilter, /brightness\(0\.620\)/);
  assert.match(dedicated.cssFilter, /brightness\(1\.000\)/);

  const midFade = evaluateLightingTransition('luminous', 300, 600, '#38bdf8');
  assert.equal(midFade.active, true);
  assert.ok(midFade.brightnessBoost > 1.2);
  const doneFade = evaluateLightingTransition('luminous', 600, 600, '#38bdf8');
  assert.equal(doneFade.active, false);
});

test('ParticleEngine catalog covers all 5 families and respects quality scaling', () => {
  const families = new Set(ENVIRONMENT_EFFECT_CATALOG.map((e) => e.category));
  assert.deepEqual([...families].sort(), ['climate', 'marine', 'music', 'nature', 'sky']);

  const rainFx: EnvironmentEffectConfig = {
    id: 'fx_1',
    type: 'rain',
    category: 'climate',
    enabled: true,
    intensity: 1,
    speed: 1,
    amount: 80,
    size: 1,
    opacity: 0.8,
    placement: 'front-characters',
  };

  const countLow = getEffectiveParticleCount(rainFx, 'low');
  const countHigh = getEffectiveParticleCount(rainFx, 'high');
  assert.ok(countLow < countHigh);
  assert.equal(
    countLow,
    Math.max(3, Math.round(rainFx.amount * rainFx.intensity * QUALITY_PARTICLE_MULTIPLIER.low)),
  );

  const runtime: EffectRuntimeState = {
    effectId: rainFx.id,
    type: rainFx.type,
    particles: [],
    flashTimer: 1,
    flashIntensity: 0,
  };
  const populated = stepEffectRuntime(runtime, rainFx, 'high', 0.05, 720, 405);
  assert.equal(populated.particles.length, countHigh);
  const prevY = populated.particles[0].y;
  stepEffectRuntime(populated, rainFx, 'high', 0.05, 720, 405);
  assert.notEqual(populated.particles[0].y, prevY);
});

test('SceneTransitionEngine deterministically resolves transitions on play, seek forward, and seek backward', () => {
  const transitions: SceneTimedTransition[] = [
    {
      id: 'tr_1',
      sceneId: 'demo_space_lunar',
      sceneName: 'Estación Lunar Retro',
      variant: 'eclipse',
      startMs: 5000,
      endMs: 12000,
      transitionType: 'slide-horizontal',
      durationMs: 1000,
      transitionColor: '#000000',
    },
  ];

  // Before transition
  const before = resolveActiveSceneTransition('demo_valparaiso_port', 'day', transitions, 2000);
  assert.equal(before.activeSceneId, 'demo_valparaiso_port');
  assert.equal(before.isTransitioning, false);

  // Mid-transition at 5500ms (progress 0.5)
  const mid = resolveActiveSceneTransition('demo_valparaiso_port', 'day', transitions, 5500);
  assert.equal(mid.activeSceneId, 'demo_space_lunar');
  assert.equal(mid.activeVariant, 'eclipse');
  assert.equal(mid.isTransitioning, true);
  assert.equal(mid.progress, 0.5);
  const visual = computeSceneTransitionVisual(mid);
  assert.match(visual.transform, /translateX/);

  // Seek backward before startMs restores original base scenario deterministically
  const rewound = resolveActiveSceneTransition('demo_valparaiso_port', 'day', transitions, 1000);
  assert.equal(rewound.activeSceneId, 'demo_valparaiso_port');
  assert.equal(rewound.activeVariant, 'day');
});

test('computeImageFitRect and layerService handle fit modes, clamping, and layer reordering', () => {
  const contain = computeImageFitRect(400, 200, 800, 800, 'contain');
  assert.deepEqual(contain, { drawW: 800, drawH: 400 });
  const cover = computeImageFitRect(400, 200, 800, 800, 'cover');
  assert.deepEqual(cover, { drawW: 1600, drawH: 800 });
  const stretch = computeImageFitRect(400, 200, 800, 800, 'stretch');
  assert.deepEqual(stretch, { drawW: 800, drawH: 800 });
  const original = computeImageFitRect(400, 200, 800, 800, 'original');
  assert.deepEqual(original, { drawW: 400, drawH: 200 });

  const l0 = createCustomLayerItem({ id: 'a', role: 'sky', order: 0, blobId: 'b1', fileName: 'sky.png' });
  const l1 = createCustomLayerItem({ id: 'b', role: 'far', order: 1, blobId: 'b2', fileName: 'far.png' });
  const l2 = createCustomLayerItem({ id: 'c', role: 'mid', order: 2, blobId: 'b3', fileName: 'mid.png' });

  const movedUp = moveLayerOrder([l0, l1, l2], 'a', 'up');
  assert.deepEqual(movedUp.map((l) => l.id), ['b', 'a', 'c']);
  const clamped = updateLayerItem(movedUp, 'a', { opacity: 5, scale: 0.01 });
  assert.equal(clamped.find((l) => l.id === 'a')?.opacity, 1);
  assert.equal(clamped.find((l) => l.id === 'a')?.scale, 0.25);
});

test('sceneService filterAndSortScenes & projectService schema v4 persist scenario composition cleanly', () => {
  const demos = getBuiltInDemoSceneMetadata();
  const valpoResults = filterAndSortScenes(demos, {
    category: 'all',
    searchQuery: 'Valparaíso',
    onlyFavorites: false,
    sortMode: 'name',
    favoriteIds: [],
    recentIds: [],
  });
  assert.equal(valpoResults.length, 5);

  const valpo32Only = filterAndSortScenes(demos, {
    category: 'all',
    bitDepth: '32bit',
    searchQuery: 'Valparaíso',
    onlyFavorites: false,
    sortMode: 'name',
    favoriteIds: [],
    recentIds: [],
  });
  assert.equal(valpo32Only.length, 2);
  assert.ok(valpo32Only.every((s) => s.bitDepth === '32bit'));

  const hdOnly = filterAndSortScenes(demos, {
    category: 'all',
    bitDepth: 'hd',
    searchQuery: '',
    onlyFavorites: false,
    sortMode: 'name',
    favoriteIds: [],
    recentIds: [],
  });
  assert.equal(hdOnly.length, 5);
  assert.ok(hdOnly.every((s) => s.bitDepth === 'hd'));

  const store = new Map<string, string>();
  const storage: StorageLike = {
    getItem: (k) => store.get(k) ?? null,
    setItem: (k, v) => void store.set(k, v),
    removeItem: (k) => void store.delete(k),
  };
  const repo = new LocalStorageProjectRepository(storage);
  const proj = createEmptyProject('Proyecto Valparaíso');
  const comp = createDefaultSceneComposition();
  comp.sceneId = 'demo_valparaiso_port';
  comp.lighting.variant = 'sunset';
  comp.parallax.enabled = true;
  proj.sceneComposition = comp;
  proj.sceneAssetManifest = buildSceneAssetManifest(comp, demos);

  const saved = repo.saveProject(proj);
  assert.equal(saved.schemaVersion, PROJECT_SCHEMA_VERSION);
  assert.ok(saved.schemaVersion >= 4);

  const reloaded = repo.loadProject(saved.id);
  assert.ok(reloaded);
  assert.equal(reloaded.sceneComposition?.sceneId, 'demo_valparaiso_port');
  assert.equal(reloaded.sceneComposition?.lighting.variant, 'sunset');
  assert.equal(reloaded.sceneComposition?.parallax.enabled, true);
});

test('Musical & title effects catalog, audio visualizers, and timeline clip creators work deterministically', () => {
  const newTypes: EnvironmentEffectType[] = [
    'vinyl-disc',
    'cassette-tape',
    'dvd-disc',
    'audio-wave',
    'audio-bars',
    'top-title',
  ];

  for (const type of newTypes) {
    const entry = ENVIRONMENT_EFFECT_CATALOG.find((e) => e.type === type);
    assert.ok(entry, `Missing catalog entry for ${type}`);
    assert.equal(entry.category, 'music');
    assert.equal(isSmoothVectorEffect(type), true);

    const fxCfg: EnvironmentEffectConfig = {
      id: `fx_${type}`,
      type,
      category: entry.category,
      enabled: true,
      ...entry.defaultConfig,
    };
    assert.equal(getEffectiveParticleCount(fxCfg, 'high'), 0);
  }

  // Top-center title defaults
  const topTitleEntry = ENVIRONMENT_EFFECT_CATALOG.find((e) => e.type === 'top-title');
  assert.ok(topTitleEntry);
  assert.equal(topTitleEntry.defaultConfig.positionX, 50);
  assert.ok((topTitleEntry.defaultConfig.positionY ?? 99) <= 12);
  assert.ok((topTitleEntry.defaultConfig.titleText ?? '').length > 0);

  // Audio bars visualizer math (fallback + real frequency bins)
  const barsT1 = computeAudioBarLevels(24, 0.25, 1, 1, 0.5, null);
  const barsT2 = computeAudioBarLevels(24, 0.95, 1, 1, 0.5, null);
  assert.equal(barsT1.length, 24);
  assert.ok(barsT1.every((v) => v >= 0 && v <= 1));
  assert.notDeepEqual(barsT1, barsT2);

  const loudBins = new Uint8Array(128).fill(230);
  const quietBins = new Uint8Array(128).fill(18);
  const barsLoud = computeAudioBarLevels(16, 0.5, 1, 1, 0.5, loudBins);
  const barsQuiet = computeAudioBarLevels(16, 0.5, 1, 1, 0.5, quietBins);
  const avgLoud = barsLoud.reduce((a, b) => a + b, 0) / barsLoud.length;
  const avgQuiet = barsQuiet.reduce((a, b) => a + b, 0) / barsQuiet.length;
  assert.ok(avgLoud > avgQuiet * 3, 'Live frequency bins should drive EQ bar levels');

  // Audio wave visualizer math (fallback + real timeDomain buffer)
  const waveT1 = computeAudioWaveSamples(48, 0.1, 1, 1, 0.6, null);
  const waveT2 = computeAudioWaveSamples(48, 0.7, 1, 1, 0.6, null);
  assert.equal(waveT1.length, 48);
  assert.ok(waveT1.every((v) => v >= -1 && v <= 1));
  assert.equal(waveT1[0], 0);
  assert.notDeepEqual(waveT1, waveT2);

  const highPcm = new Uint8Array(128).fill(245);
  const wavePcm = computeAudioWaveSamples(32, 0.5, 1, 1, 0.5, highPcm);
  assert.ok(wavePcm[16] > 0.5, 'Live PCM buffer should deflect center wave upward');

  // Timeline clip creators preserve top-title text, color, and top-center coordinates
  const titleEffectClip = createEffectClip({
    trackId: 'track_fx',
    effectType: 'top-title',
    startSec: 0,
    durationSec: 12,
  });
  assert.equal(titleEffectClip.effectConfig?.effectType, 'top-title');
  assert.equal(titleEffectClip.effectConfig?.positionX, 50);
  assert.ok((titleEffectClip.effectConfig?.positionY ?? 99) <= 12);
  assert.ok((titleEffectClip.effectConfig?.titleText ?? '').length > 0);

  const titleOverlayClip = createOverlayClip({
    trackId: 'track_ov',
    shape: 'top-title',
    label: 'SHOW EN VIVO',
    color: '#f8fafc',
    startSec: 0,
    durationSec: 10,
  });
  assert.equal(titleOverlayClip.overlayConfig?.shape, 'top-title');
  assert.equal(titleOverlayClip.overlayConfig?.x, 50);
  assert.equal(titleOverlayClip.overlayConfig?.y, 9);
});

