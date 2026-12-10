import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  applyEasing,
  deleteClipKeyframe,
  duplicateClipKeyframe,
  evaluateClipPropertyAtTime,
  moveClipKeyframe,
  toggleClipKeyframeTrackEnabled,
  upsertClipKeyframe,
} from './KeyframeEngine';
import {
  alignClipsToEnd,
  alignClipsToStart,
  computeSnappedTime,
  distributeClipsEvenly,
  shiftClipsPreservingGaps,
} from './TimelineSnapEngine';
import { evaluateClipTransitionAtTime } from './TimelineTransitionEngine';
import { evaluateTimelineAtTime } from './TimelineCompositionEngine';
import {
  adaptSingleClipToAudioDuration,
  adaptTimelineClipsToAudioDuration,
  buildDemoTestComposition,
  computeClipVisualLanes,
  computeEffectiveTimelineDuration,
  computeTimelineCanvasSpan,
  createAudioClip,
  createCharacterClip,
  createEffectClip,
  createEmptyTimelineData,
  createSceneClip,
  createSubtitleClip,
  duplicateClips,
  duplicateTimelineTrack,
  insertTrackOfTypeGrouped,
  normalizeTimelineData,
  pasteClipsAtTime,
  reorderTimelineTrack,
  resolveNonOverlappingTrackForClip,
  separateOverlappingTrackClips,
  setTimelineVideoEnd,
  splitClipAtTime,
  trimClipLeft,
  trimClipRight,
} from '../services/timelineService';
import {
  computeWaveformPeaksFromChannelData,
  detectBeatMarkersFromPeaks,
} from '../services/waveformService';
import {
  createEmptyProject,
  LocalStorageProjectRepository,
  PROJECT_SCHEMA_VERSION,
  type StorageLike,
} from '../services/projectService';
import type { SubtitleBlock } from '../types/subtitle';
import type { ClipTransitionType } from '../types/timeline';

class MemoryStorage implements StorageLike {
  private map = new Map<string, string>();
  getItem(key: string) {
    return this.map.get(key) ?? null;
  }
  setItem(key: string, value: string) {
    this.map.set(key, value);
  }
  removeItem(key: string) {
    this.map.delete(key);
  }
}

describe('Stage 5 — KeyframeEngine', () => {
  it('interpolates linear, ease-in, ease-out, ease-in-out, and constant deterministically', () => {
    assert.equal(applyEasing(0.5, 'linear'), 0.5);
    assert.equal(applyEasing(0.5, 'ease-in'), 0.25);
    assert.equal(applyEasing(0.5, 'ease-out'), 0.75);
    assert.equal(applyEasing(0.5, 'ease-in-out'), 0.5);
    assert.equal(applyEasing(0.5, 'constant'), 0);
    assert.equal(applyEasing(1, 'constant'), 1);

    let clip = createCharacterClip({
      trackId: 'track_character_1',
      libraryId: 'demo_marcelo',
      name: 'MARCELO',
      startSec: 2,
      durationSec: 6,
      x: 20,
    });

    clip = upsertClipKeyframe(clip, 'x', 0, 10, 'linear');
    clip = upsertClipKeyframe(clip, 'x', 4, 90, 'linear');

    // Global 2s -> local 0s -> 10
    assert.equal(evaluateClipPropertyAtTime(clip, 'x', 2, 20), 10);
    // Global 4s -> local 2s -> midpoint 50
    assert.equal(evaluateClipPropertyAtTime(clip, 'x', 4, 20), 50);
    // Global 6s -> local 4s -> 90
    assert.equal(evaluateClipPropertyAtTime(clip, 'x', 6, 20), 90);
    // Clamped past last keyframe -> 90
    assert.equal(evaluateClipPropertyAtTime(clip, 'x', 7.5, 20), 90);

    // Disable keyframe track reverts to static fallback
    const disabled = toggleClipKeyframeTrackEnabled(clip, 'x', false);
    assert.equal(evaluateClipPropertyAtTime(disabled, 'x', 4, 20), 20);
  });

  it('supports moving, duplicating, and deleting keyframes', () => {
    let clip = createCharacterClip({
      trackId: 'track_character_1',
      libraryId: 'demo_lili',
      name: 'LILI',
      startSec: 0,
      durationSec: 5,
    });
    clip = upsertClipKeyframe(clip, 'scale', 1, 1.5, 'ease-out');
    const kfId = clip.keyframes[0].keyframes[0].id;

    clip = moveClipKeyframe(clip, 'scale', kfId, 2.5);
    assert.equal(clip.keyframes[0].keyframes[0].timeSec, 2.5);

    clip = duplicateClipKeyframe(clip, 'scale', kfId, 1);
    assert.equal(clip.keyframes[0].keyframes.length, 2);

    clip = deleteClipKeyframe(clip, 'scale', kfId);
    assert.equal(clip.keyframes[0].keyframes.length, 1);
  });
});

describe('Stage 5 — TimelineSnapEngine', () => {
  it('snaps to grid, beats, playhead, and clip edges', () => {
    const other = createSceneClip({
      trackId: 'track_scene_1',
      sceneId: 'demo_valparaiso_port',
      name: 'Valpo',
      variant: 'sunset',
      startSec: 4,
      durationSec: 4,
    });

    const gridSnap = computeSnappedTime(2.46, {
      snapEnabled: true,
      snapMode: '0.5s',
      playheadSec: 0,
      beatMarkersSec: [],
      otherClips: [other],
    });
    assert.equal(gridSnap.snappedTimeSec, 2.5);
    assert.equal(gridSnap.didSnap, true);

    const edgeSnap = computeSnappedTime(7.92, {
      snapEnabled: true,
      snapMode: 'clips',
      playheadSec: 0,
      beatMarkersSec: [],
      otherClips: [other],
    });
    assert.equal(edgeSnap.snappedTimeSec, 8);
    assert.equal(edgeSnap.snapSource, 'clip-edge');

    const beatSnap = computeSnappedTime(3.15, {
      snapEnabled: true,
      snapMode: 'beats',
      playheadSec: 0,
      beatMarkersSec: [1.1, 3.2, 5.3],
      otherClips: [],
    });
    assert.equal(beatSnap.snappedTimeSec, 3.2);
    assert.equal(beatSnap.snapSource, 'beat');
  });

  it('aligns start/end, distributes evenly, and shifts preserving gaps', () => {
    const c1 = createCharacterClip({ trackId: 't', libraryId: 'a', name: 'A', startSec: 1, durationSec: 2 });
    const c2 = createCharacterClip({ trackId: 't', libraryId: 'b', name: 'B', startSec: 5, durationSec: 2 });
    const c3 = createCharacterClip({ trackId: 't', libraryId: 'c', name: 'C', startSec: 11, durationSec: 2 });
    const ids = new Set([c1.id, c2.id, c3.id]);

    const alignedStart = alignClipsToStart([c1, c2, c3], ids);
    assert.deepEqual(alignedStart.map((c) => c.startSec), [1, 1, 1]);

    const alignedEnd = alignClipsToEnd([c1, c2, c3], ids);
    assert.deepEqual(alignedEnd.map((c) => c.endSec), [13, 13, 13]);

    const distributed = distributeClipsEvenly([c1, c2, c3], ids);
    // Span 1..13 = 12s, clips sum = 6s, 2 gaps = 3s each -> starts 1, 6, 11
    assert.deepEqual(distributed.map((c) => c.startSec), [1, 6, 11]);

    const shifted = shiftClipsPreservingGaps([c1, c2, c3], ids, -5);
    // Clamped so earliest clip stops at 0 while preserving exact relative distances (0, 4, 10)
    assert.deepEqual(shifted.map((c) => c.startSec), [0, 4, 10]);
  });
});

describe('Stage 5 — TimelineTransitionEngine', () => {
  it('evaluates all 10 clip transitions deterministically', () => {
    const allTypes: ClipTransitionType[] = [
      'cut',
      'fade-black',
      'fade-from-black',
      'dissolve',
      'crossfade',
      'slide-horizontal',
      'slide-vertical',
      'zoom-in',
      'zoom-out',
      'flash',
    ];

    for (const type of allTypes) {
      const clip = createSceneClip({
        trackId: 'track_scene_1',
        sceneId: 'demo_valparaiso_port',
        name: 'Test',
        variant: 'sunset',
        startSec: 0,
        durationSec: 6,
      });
      clip.transitionIn = { type, durationSec: 1 };
      const res = evaluateClipTransitionAtTime(clip, 0.5);
      if (type === 'cut') {
        assert.equal(res.active, false);
      } else {
        assert.equal(res.active, true);
        assert.equal(res.type, type);
      }
    }
  });
});

describe('Stage 5 — TimelineCompositionEngine & timelineService', () => {
  it('evaluates tracks, clips, visibility, mute, keyframes, and effects deterministically at time t', () => {
    const { timeline, generatedSubtitles } = buildDemoTestComposition({
      audioFileName: 'test.mp3',
      audioDurationSec: 18,
      existingSubtitles: [],
    });

    const subMap = new Map<string, SubtitleBlock>();
    for (const b of generatedSubtitles ?? []) subMap.set(b.id, b);

    // At t = 3s: Valparaiso port + Marcelo + Rain effect + Subtitle 1
    const frame3 = evaluateTimelineAtTime(timeline, 3, subMap);
    assert.equal(frame3.activeScene?.sceneId, 'demo_valparaiso_port');
    assert.equal(frame3.activeCharacters.length, 1);
    assert.equal(frame3.activeCharacters[0].libraryId, 'demo_marcelo');
    assert.ok(frame3.activeCharacters[0].x > 20, 'Marcelo keyframed X should interpolate smoothly');
    assert.equal(frame3.activeEffects[0]?.type, 'rain');
    assert.ok(frame3.activeSubtitle?.block.text.includes('Valparaíso'));

    // At t = 8s: Tropical beach + Marcelo & Lili + Stars effect (Rain MUST NOT be active!)
    const frame8 = evaluateTimelineAtTime(timeline, 8, subMap);
    assert.equal(frame8.activeScene?.sceneId, 'demo_tropical_beach');
    assert.equal(frame8.activeCharacters.length, 2);
    assert.equal(frame8.activeEffects.some((e) => e.type === 'rain'), false);
    assert.equal(frame8.activeEffects.some((e) => e.type === 'stars'), true);

    // Hiding effect track removes active effects from render
    const hiddenEffectsTimeline = {
      ...timeline,
      tracks: timeline.tracks.map((t) => (t.type === 'effect' ? { ...t, visible: false } : t)),
    };
    const frame8Hidden = evaluateTimelineAtTime(hiddenEffectsTimeline, 8, subMap);
    assert.equal(frame8Hidden.activeEffects.length, 0);

    // Muting audio track drops mainAudioGain to 0
    const mutedAudioTimeline = {
      ...timeline,
      tracks: timeline.tracks.map((t) => (t.type === 'audio' ? { ...t, muted: true } : t)),
    };
    const frame3Muted = evaluateTimelineAtTime(mutedAudioTimeline, 3, subMap);
    assert.equal(frame3Muted.mainAudioMuted, true);
    assert.equal(frame3Muted.mainAudioGain, 0);
  });

  it('prevents negative durations on trim, splits clips cleanly, duplicates/pastes, and reorders tracks', () => {
    const clip = createAudioClip({
      trackId: 'track_audio_1',
      fileName: 'cancion.mp3',
      startSec: 2,
      durationSec: 6,
    });

    const trimmedL = trimClipLeft(clip, 100);
    assert.ok(trimmedL.durationSec >= 0.2);
    const trimmedR = trimClipRight(clip, -5);
    assert.ok(trimmedR.durationSec >= 0.2);

    const splitPair = splitClipAtTime(clip, 5);
    assert.ok(splitPair !== null);
    assert.equal(splitPair![0].durationSec, 3);
    assert.equal(splitPair![1].startSec, 5);
    assert.equal(splitPair![1].durationSec, 3);
    assert.equal(splitPair![1].audioConfig?.trimStartSec, 3);

    const dup = duplicateClips([clip], new Set([clip.id]));
    assert.equal(dup.nextClips.length, 2);
    assert.notEqual(dup.nextClips[0].id, dup.nextClips[1].id);

    const pasted = pasteClipsAtTime(
      [clip],
      [clip],
      10,
      new Set(['track_audio_1']),
    );
    assert.equal(pasted.nextClips.length, 2);
    assert.equal(pasted.nextClips[1].startSec, 10);

    const empty = createEmptyTimelineData();
    const reordered = reorderTimelineTrack(empty.tracks, 'track_scene_1', 'up');
    assert.equal(reordered[0].id, 'track_scene_1');

    const duplicatedTrack = duplicateTimelineTrack(
      { ...empty, clips: [createEffectClip({ trackId: 'track_effect_1', effectType: 'snow', startSec: 1 })] },
      'track_effect_1',
    );
    assert.equal(duplicatedTrack.tracks.length, empty.tracks.length + 1);
    assert.equal(duplicatedTrack.clips.length, 2);
  });

  it('computes normalized waveform peaks and beat markers from PCM channel samples', () => {
    const samples = new Float32Array(4000);
    for (let i = 0; i < samples.length; i += 1) {
      // Simulate periodic drum kicks every 500 samples
      samples[i] = i % 500 < 40 ? 0.95 : 0.1 * Math.sin(i * 0.2);
    }
    const peaks = computeWaveformPeaksFromChannelData(samples, 80);
    assert.equal(peaks.length, 80);
    assert.ok(Math.max(...peaks) <= 1);
    assert.ok(Math.min(...peaks) >= 0.04);

    const beats = detectBeatMarkersFromPeaks(peaks, 8);
    assert.ok(beats.length >= 2);
  });

  it('persists schemaVersion 5 timeline projects cleanly and supports duplicate & rename', () => {
    const repo = new LocalStorageProjectRepository(new MemoryStorage());
    const proj = createEmptyProject('Videoclip Valparaíso');
    const demo = buildDemoTestComposition({
      audioFileName: 'valpo.mp3',
      audioDurationSec: 20,
      existingSubtitles: [],
    });
    proj.timeline = demo.timeline;
    proj.subtitles = demo.generatedSubtitles ?? [];

    const saved = repo.saveProject(proj);
    assert.equal(saved.schemaVersion, PROJECT_SCHEMA_VERSION);
    assert.equal(saved.schemaVersion, 5);

    const loaded = repo.loadProject(saved.id);
    assert.ok(loaded !== null);
    assert.ok((loaded!.timeline?.tracks.length ?? 0) >= 6);
    assert.equal(loaded!.timeline?.tracks.length, demo.timeline.tracks.length);
    assert.equal(loaded!.timeline?.clips.length, demo.timeline.clips.length);

    const duplicated = repo.duplicateProject(saved.id);
    assert.ok(duplicated !== null);
    assert.notEqual(duplicated!.id, saved.id);
    assert.ok(duplicated!.name.includes('(Copia)'));

    const renamed = repo.renameProject(duplicated!.id, 'Versión Final');
    assert.equal(renamed?.name, 'Versión Final');

    // Verify subtitle clip creation links back to SubtitleBlock.id
    const subClip = createSubtitleClip({
      trackId: 'track_subtitle_1',
      block: proj.subtitles[0],
    });
    assert.equal(subClip.subtitleConfig?.subtitleBlockId, proj.subtitles[0].id);
  });

  it('adapts scenes (single & sequential), characters, and visual effects to the audio duration while respecting locked clips', () => {
    const empty = createEmptyTimelineData();
    const s1 = createSceneClip({
      trackId: 'track_scene_1',
      sceneId: 'demo_valparaiso_port_32bit',
      name: 'Valpo 32-bit',
      variant: 'sunset',
      startSec: 0,
      durationSec: 4,
    });
    const s2 = createSceneClip({
      trackId: 'track_scene_1',
      sceneId: 'demo_christmas_village_32bit',
      name: 'Navidad 32-bit',
      variant: 'night',
      startSec: 4,
      durationSec: 4,
    });
    let charClip = createCharacterClip({
      trackId: 'track_character_1',
      libraryId: 'demo_las_lilis_32bit',
      name: 'Logo Las Lilis (32-bit)',
      startSec: 1,
      durationSec: 5,
      x: 50,
      y: 50,
    });
    charClip = upsertClipKeyframe(charClip, 'scale', 2.5, 2.0, 'linear');
    const fxClip = createEffectClip({
      trackId: 'track_effect_1',
      effectType: 'snow',
      startSec: 2,
      durationSec: 5,
    });
    const lockedChar = {
      ...createCharacterClip({
        trackId: 'track_character_1',
        libraryId: 'demo_marcelo_32bit',
        name: 'Marcelo Locked',
        startSec: 2,
        durationSec: 3,
      }),
      locked: true,
    };

    const { timeline: adapted, adaptedCount } = adaptTimelineClipsToAudioDuration(
      { ...empty, clips: [s1, s2, charClip, fxClip, lockedChar] },
      24,
    );

    assert.equal(adaptedCount, 4);
    assert.equal(adapted.durationSec, 24);

    const nextS1 = adapted.clips.find((c) => c.id === s1.id)!;
    const nextS2 = adapted.clips.find((c) => c.id === s2.id)!;
    assert.equal(nextS1.startSec, 0);
    assert.equal(nextS1.durationSec, 12);
    assert.equal(nextS2.startSec, 12);
    assert.equal(nextS2.endSec, 24);

    const nextChar = adapted.clips.find((c) => c.id === charClip.id)!;
    assert.equal(nextChar.startSec, 0);
    assert.equal(nextChar.durationSec, 24);
    assert.equal(nextChar.keyframes[0].keyframes[0].timeSec, 12);

    const nextFx = adapted.clips.find((c) => c.id === fxClip.id)!;
    assert.equal(nextFx.startSec, 0);
    assert.equal(nextFx.durationSec, 24);

    const nextLocked = adapted.clips.find((c) => c.id === lockedChar.id)!;
    assert.equal(nextLocked.startSec, 2);
    assert.equal(nextLocked.durationSec, 3);

    const single = adaptSingleClipToAudioDuration(fxClip, 15.5);
    assert.equal(single.startSec, 0);
    assert.equal(single.durationSec, 15.5);
    assert.equal(single.endSec, 15.5);
  });

  it('provides dedicated Character & Effect levels, auto-assigns non-overlapping levels (N1/N2/N3), and computes visual sub-lanes', () => {
    let tl = createEmptyTimelineData();
    const charTracks = tl.tracks.filter((t) => t.type === 'character');
    const fxTracks = tl.tracks.filter((t) => t.type === 'effect');
    assert.equal(charTracks.length, 2);
    assert.equal(fxTracks.length, 2);
    assert.equal(charTracks[0].name, 'PERSONAJES · N1');
    assert.equal(charTracks[1].name, 'PERSONAJES · N2');
    assert.equal(fxTracks[0].name, 'EFECTOS · N1');
    assert.equal(fxTracks[1].name, 'EFECTOS · N2');

    // Add 3 overlapping characters at t = 0..6s -> N1, N2, and auto-created grouped N3
    const rChar1 = resolveNonOverlappingTrackForClip(tl, 'character', 0, 6);
    assert.equal(rChar1.trackId, 'track_character_1');
    assert.equal(rChar1.tracks.length, tl.tracks.length);
    const c1 = createCharacterClip({ trackId: rChar1.trackId, libraryId: 'demo_marcelo_32bit', name: 'Marcelo', startSec: 0, durationSec: 6 });
    tl = { ...tl, tracks: rChar1.tracks, clips: [...tl.clips, c1] };

    const rChar2 = resolveNonOverlappingTrackForClip(tl, 'character', 0, 6, 'track_character_1');
    assert.equal(rChar2.trackId, 'track_character_2');
    assert.equal(rChar2.tracks.length, tl.tracks.length);
    const c2 = createCharacterClip({ trackId: rChar2.trackId, libraryId: 'demo_lili_32bit', name: 'Lili', startSec: 0, durationSec: 6 });
    tl = { ...tl, tracks: rChar2.tracks, clips: [...tl.clips, c2] };

    const rChar3 = resolveNonOverlappingTrackForClip(tl, 'character', 1, 7, 'track_character_1');
    assert.equal(rChar3.tracks.length, tl.tracks.length + 1);
    const char3Track = rChar3.tracks.find((t) => t.id === rChar3.trackId);
    assert.equal(char3Track?.name, 'PERSONAJES · N3');
    // Grouped immediately after N2 and before SUBTÍTULOS
    const sortedAfterChar3 = [...rChar3.tracks].sort((a, b) => a.order - b.order);
    const idxN2 = sortedAfterChar3.findIndex((t) => t.id === 'track_character_2');
    const idxN3 = sortedAfterChar3.findIndex((t) => t.id === rChar3.trackId);
    const idxSub = sortedAfterChar3.findIndex((t) => t.id === 'track_subtitle_1');
    assert.equal(idxN3, idxN2 + 1);
    assert.ok(idxN3 < idxSub);

    const c3 = createCharacterClip({ trackId: rChar3.trackId, libraryId: 'demo_las_lilis_32bit', name: 'Las Lilis', startSec: 1, durationSec: 6 });
    tl = { ...tl, tracks: rChar3.tracks, clips: [...tl.clips, c3] };

    // Non-overlapping character at t = 10..14s reuses N1 without adding N4
    const rChar4 = resolveNonOverlappingTrackForClip(tl, 'character', 10, 14);
    assert.equal(rChar4.trackId, 'track_character_1');
    assert.equal(rChar4.tracks.length, tl.tracks.length);

    // Same auto-leveling for 3 overlapping visual effects -> N1, N2, auto-created grouped N3
    const rFx1 = resolveNonOverlappingTrackForClip(tl, 'effect', 0, 5);
    assert.equal(rFx1.trackId, 'track_effect_1');
    const fx1 = createEffectClip({ trackId: rFx1.trackId, effectType: 'snow', startSec: 0, durationSec: 5 });
    tl = { ...tl, tracks: rFx1.tracks, clips: [...tl.clips, fx1] };

    const rFx2 = resolveNonOverlappingTrackForClip(tl, 'effect', 0, 5);
    assert.equal(rFx2.trackId, 'track_effect_2');
    const fx2 = createEffectClip({ trackId: rFx2.trackId, effectType: 'rain', startSec: 0, durationSec: 5 });
    tl = { ...tl, tracks: rFx2.tracks, clips: [...tl.clips, fx2] };

    const rFx3 = resolveNonOverlappingTrackForClip(tl, 'effect', 0, 5);
    assert.equal(rFx3.tracks.length, tl.tracks.length + 1);
    const fx3Track = rFx3.tracks.find((t) => t.id === rFx3.trackId);
    assert.equal(fx3Track?.name, 'EFECTOS · N3');
    const fx3 = createEffectClip({ trackId: rFx3.trackId, effectType: 'stars', startSec: 0, durationSec: 5 });
    tl = { ...tl, tracks: rFx3.tracks, clips: [...tl.clips, fx3] };

    // Manual grouped insertion adds EFECTOS · N4 right after EFECTOS · N3
    const groupedFx4 = insertTrackOfTypeGrouped(tl.tracks, 'effect');
    assert.equal(groupedFx4.track.name, 'EFECTOS · N4');

    // Adapting sequential characters on the same track to audio duration separates them onto distinct levels
    const seqBase = createEmptyTimelineData();
    const seqCharA = createCharacterClip({ trackId: 'track_character_1', libraryId: 'demo_marcelo_32bit', name: 'Marcelo', startSec: 0, durationSec: 4 });
    const seqCharB = createCharacterClip({ trackId: 'track_character_1', libraryId: 'demo_lili_32bit', name: 'Lili', startSec: 5, durationSec: 4 });
    const { timeline: adaptedSeq } = adaptTimelineClipsToAudioDuration(
      { ...seqBase, clips: [seqCharA, seqCharB] },
      20,
    );
    const adaptedA = adaptedSeq.clips.find((c) => c.id === seqCharA.id)!;
    const adaptedB = adaptedSeq.clips.find((c) => c.id === seqCharB.id)!;
    assert.notEqual(adaptedA.trackId, adaptedB.trackId, 'Overlapping adapted characters must separate onto distinct levels');

    // separateOverlappingTrackClips separates manually stacked clips directly
    const stacked = separateOverlappingTrackClips({
      ...seqBase,
      clips: [
        createEffectClip({ trackId: 'track_effect_1', effectType: 'snow', startSec: 0, durationSec: 6 }),
        createEffectClip({ trackId: 'track_effect_1', effectType: 'rain', startSec: 2, durationSec: 6 }),
      ],
    });
    assert.notEqual(stacked.clips[0].trackId, stacked.clips[1].trackId);

    // computeClipVisualLanes fallback splits overlapping clips into sub-lanes 0, 1, 2
    const overlapClips = [
      createCharacterClip({ trackId: 't', libraryId: 'a', name: 'A', startSec: 0, durationSec: 5 }),
      createCharacterClip({ trackId: 't', libraryId: 'b', name: 'B', startSec: 2, durationSec: 5 }),
      createCharacterClip({ trackId: 't', libraryId: 'c', name: 'C', startSec: 3, durationSec: 4 }),
      createCharacterClip({ trackId: 't', libraryId: 'd', name: 'D', startSec: 6, durationSec: 3 }),
    ];
    const lanes = computeClipVisualLanes(overlapClips);
    assert.equal(lanes.laneCount, 3);
    assert.equal(lanes.laneByClipId[overlapClips[0].id], 0);
    assert.equal(lanes.laneByClipId[overlapClips[1].id], 1);
    assert.equal(lanes.laneByClipId[overlapClips[2].id], 2);
    assert.equal(lanes.laneByClipId[overlapClips[3].id], 0);
  });

  it('sets, clamps, persists, and clears the final video cut (videoEndSec) while preserving full canvas span', () => {
    const base = createEmptyTimelineData();
    const audioClip = createAudioClip({
      trackId: 'track_audio_1',
      fileName: 'cancion.mp3',
      durationSec: 40,
    });
    const tl = { ...base, durationSec: 40, clips: [audioClip] };

    // Before final cut: effective duration matches full timeline span
    assert.equal(computeEffectiveTimelineDuration(tl), 42);
    assert.equal(computeTimelineCanvasSpan(tl), 42);

    // Set final cut at 12.5s: final video duration becomes 12.5s, canvas still shows all 42s of clips
    const cut = setTimelineVideoEnd(tl, 12.5);
    assert.equal(cut.videoEndSec, 12.5);
    assert.equal(computeEffectiveTimelineDuration(cut), 12.5);
    assert.equal(computeTimelineCanvasSpan(cut), 42);

    // Clamps below minimum (0.5s)
    const tooShort = setTimelineVideoEnd(tl, 0.1);
    assert.equal(tooShort.videoEndSec, 0.5);
    assert.equal(computeEffectiveTimelineDuration(tooShort), 0.5);

    // Preserved across normalizeTimelineData & project save/reload
    const normalized = normalizeTimelineData(cut);
    assert.equal(normalized.videoEndSec, 12.5);
    assert.equal(computeEffectiveTimelineDuration(normalized), 12.5);

    const repo = new LocalStorageProjectRepository(new MemoryStorage());
    const proj = createEmptyProject('Corte Final Test');
    proj.timeline = cut;
    const saved = repo.saveProject(proj);
    const reloaded = repo.loadProject(saved.id);
    assert.equal(reloaded?.timeline?.videoEndSec, 12.5);

    // Clearing restores full automatic duration
    const cleared = setTimelineVideoEnd(cut, null);
    assert.equal(cleared.videoEndSec, null);
    assert.equal(computeEffectiveTimelineDuration(cleared), 42);
  });
});
