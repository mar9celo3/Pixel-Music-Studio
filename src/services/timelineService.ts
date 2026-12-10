/**
 * timelineService — Pure factory and immutable transformation operations for Studio Timeline
 * tracks, clips, split, trim, duplicate, paste, track reordering, and real demo composition.
 */

import type { AnimationCategory } from '../types/animation';
import type { EnvironmentEffectType } from '../types/environmentEffect';
import type { LightingVariantId } from '../types/lighting';
import type { SubtitleBlock } from '../types/subtitle';
import {
  DEFAULT_TIMELINE_DURATION_SEC,
  MIN_CLIP_DURATION_SEC,
  MIN_VIDEO_END_SEC,
  TRACK_TYPE_META,
  type OverlayShapeType,
  type TimelineClip,
  type TimelineProjectData,
  type TimelineTrack,
  type TimelineTrackType,
} from '../types/timeline';
import { ENVIRONMENT_EFFECT_CATALOG, isSmoothVectorEffect } from '../engines/ParticleEngine';
import { upsertClipKeyframe } from '../engines/KeyframeEngine';

function roundSec(v: number): number {
  return Math.round(Math.max(0, v) * 1000) / 1000;
}

export function generateTrackId(type: TimelineTrackType): string {
  return `trk_${type}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

export function generateClipId(type: TimelineTrackType): string {
  return `clip_${type}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

export function createDefaultTimelineTracks(): TimelineTrack[] {
  return [
    {
      id: 'track_audio_1',
      name: 'AUDIO',
      type: 'audio',
      color: TRACK_TYPE_META.audio.color,
      visible: true,
      locked: false,
      muted: false,
      volume: 1,
      collapsed: false,
      order: 0,
    },
    {
      id: 'track_scene_1',
      name: 'ESCENARIOS',
      type: 'scene',
      color: TRACK_TYPE_META.scene.color,
      visible: true,
      locked: false,
      muted: false,
      volume: 1,
      collapsed: false,
      order: 1,
    },
    {
      id: 'track_character_1',
      name: 'PERSONAJES · N1',
      type: 'character',
      color: TRACK_TYPE_META.character.color,
      visible: true,
      locked: false,
      muted: false,
      volume: 1,
      collapsed: false,
      order: 2,
    },
    {
      id: 'track_character_2',
      name: 'PERSONAJES · N2',
      type: 'character',
      color: TRACK_TYPE_META.character.color,
      visible: true,
      locked: false,
      muted: false,
      volume: 1,
      collapsed: false,
      order: 3,
    },
    {
      id: 'track_subtitle_1',
      name: 'SUBTÍTULOS',
      type: 'subtitle',
      color: TRACK_TYPE_META.subtitle.color,
      visible: true,
      locked: false,
      muted: false,
      volume: 1,
      collapsed: false,
      order: 4,
    },
    {
      id: 'track_effect_1',
      name: 'EFECTOS · N1',
      type: 'effect',
      color: TRACK_TYPE_META.effect.color,
      visible: true,
      locked: false,
      muted: false,
      volume: 1,
      collapsed: false,
      order: 5,
    },
    {
      id: 'track_effect_2',
      name: 'EFECTOS · N2',
      type: 'effect',
      color: TRACK_TYPE_META.effect.color,
      visible: true,
      locked: false,
      muted: false,
      volume: 1,
      collapsed: false,
      order: 6,
    },
    {
      id: 'track_overlay_1',
      name: 'CAPAS ADICIONALES',
      type: 'overlay',
      color: TRACK_TYPE_META.overlay.color,
      visible: true,
      locked: false,
      muted: false,
      volume: 1,
      collapsed: false,
      order: 7,
    },
  ];
}

export function createEmptyTimelineData(): TimelineProjectData {
  return {
    durationSec: DEFAULT_TIMELINE_DURATION_SEC,
    videoEndSec: null,
    tracks: createDefaultTimelineTracks(),
    clips: [],
    beatMarkersSec: [],
    snapEnabled: true,
    snapMode: '0.5s',
    previewResolution: 'medium',
  };
}

export function normalizeTimelineData(raw?: Partial<TimelineProjectData> | null): TimelineProjectData {
  const base = createEmptyTimelineData();
  if (!raw) return base;
  const tracks =
    Array.isArray(raw.tracks) && raw.tracks.length > 0
      ? raw.tracks.map((t, idx) => ({
          ...t,
          order: Number.isFinite(t.order) ? t.order : idx,
          volume: Number.isFinite(t.volume) ? Math.max(0, Math.min(1, t.volume)) : 1,
        }))
      : base.tracks;
  const clips = Array.isArray(raw.clips)
    ? raw.clips.map((c) => {
        const startSec = roundSec(c.startSec ?? 0);
        const durationSec = Math.max(MIN_CLIP_DURATION_SEC, roundSec(c.durationSec ?? 3));
        return {
          ...c,
          startSec,
          durationSec,
          endSec: roundSec(startSec + durationSec),
          keyframes: Array.isArray(c.keyframes) ? c.keyframes : [],
        };
      })
    : [];

  const normalizedVideoEnd =
    typeof raw.videoEndSec === 'number' &&
    Number.isFinite(raw.videoEndSec) &&
    raw.videoEndSec >= MIN_VIDEO_END_SEC
      ? roundSec(raw.videoEndSec)
      : null;

  return {
    durationSec: Math.max(10, Number.isFinite(raw.durationSec) ? Number(raw.durationSec) : base.durationSec),
    videoEndSec: normalizedVideoEnd,
    tracks,
    clips,
    beatMarkersSec: Array.isArray(raw.beatMarkersSec) ? raw.beatMarkersSec : [],
    snapEnabled: raw.snapEnabled ?? true,
    snapMode: raw.snapMode ?? '0.5s',
    previewResolution: raw.previewResolution ?? 'medium',
  };
}

/**
 * Full scrollable span of the timeline canvas (always includes all clips even past a final cut).
 */
export function computeTimelineCanvasSpan(timeline: TimelineProjectData): number {
  const maxClipEnd = timeline.clips.reduce((acc, c) => Math.max(acc, c.endSec), 0);
  const videoEnd =
    typeof timeline.videoEndSec === 'number' && Number.isFinite(timeline.videoEndSec)
      ? Math.ceil(timeline.videoEndSec + 2)
      : 0;
  return Math.max(timeline.durationSec, Math.ceil(maxClipEnd + 2), videoEnd);
}

/**
 * Effective final duration of the video for playback stop & Stage 6 MP4/WebM export.
 * When the user sets a Final Cut (`videoEndSec`), that exact timestamp becomes the complete video duration.
 */
export function computeEffectiveTimelineDuration(timeline: TimelineProjectData): number {
  if (
    typeof timeline.videoEndSec === 'number' &&
    Number.isFinite(timeline.videoEndSec) &&
    timeline.videoEndSec >= MIN_VIDEO_END_SEC
  ) {
    return roundSec(timeline.videoEndSec);
  }
  const maxClipEnd = timeline.clips.reduce((acc, c) => Math.max(acc, c.endSec), 0);
  return Math.max(timeline.durationSec, Math.ceil(maxClipEnd + 2));
}

/**
 * Pure immutable update for setting or clearing the final video cut point.
 */
export function setTimelineVideoEnd(
  timeline: TimelineProjectData,
  rawEndSec: number | null,
): TimelineProjectData {
  if (rawEndSec === null || !Number.isFinite(rawEndSec)) {
    return {
      ...timeline,
      videoEndSec: null,
    };
  }
  const clamped = roundSec(Math.max(MIN_VIDEO_END_SEC, rawEndSec));
  return {
    ...timeline,
    videoEndSec: clamped,
    durationSec: Math.max(timeline.durationSec, Math.ceil(clamped + 2)),
  };
}

export function createAudioClip(params: {
  trackId: string;
  fileName: string;
  startSec?: number;
  durationSec: number;
  audioRole?: 'main' | 'extra';
}): TimelineClip {
  const startSec = roundSec(params.startSec ?? 0);
  const durationSec = Math.max(MIN_CLIP_DURATION_SEC, roundSec(params.durationSec));
  return {
    id: generateClipId('audio'),
    type: 'audio',
    name: params.fileName,
    trackId: params.trackId,
    startSec,
    durationSec,
    endSec: roundSec(startSec + durationSec),
    visible: true,
    locked: false,
    resourceId: params.fileName,
    keyframes: [],
    audioConfig: {
      fileName: params.fileName,
      audioRole: params.audioRole ?? 'main',
      volume: 1,
      muted: false,
      fadeInSec: 0,
      fadeOutSec: 0,
      trimStartSec: 0,
      sourceDurationSec: durationSec,
      loop: false,
    },
  };
}

export function createSceneClip(params: {
  trackId: string;
  sceneId: string;
  name: string;
  variant: LightingVariantId;
  startSec: number;
  durationSec?: number;
}): TimelineClip {
  const startSec = roundSec(params.startSec);
  const durationSec = Math.max(MIN_CLIP_DURATION_SEC, roundSec(params.durationSec ?? 6));
  return {
    id: generateClipId('scene'),
    type: 'scene',
    name: params.name,
    trackId: params.trackId,
    startSec,
    durationSec,
    endSec: roundSec(startSec + durationSec),
    visible: true,
    locked: false,
    resourceId: params.sceneId,
    transitionIn: { type: 'cut', durationSec: 0.6 },
    transitionOut: { type: 'cut', durationSec: 0.6 },
    keyframes: [],
    sceneConfig: {
      sceneId: params.sceneId,
      variant: params.variant,
      parallaxEnabled: true,
      parallaxIntensity: 0.85,
      animationEnabled: true,
      opacity: 1,
    },
  };
}

export function createCharacterClip(params: {
  trackId: string;
  libraryId: string;
  name: string;
  startSec: number;
  durationSec?: number;
  animation?: AnimationCategory;
  x?: number;
  y?: number;
  scale?: number;
  zIndex?: number;
}): TimelineClip {
  const startSec = roundSec(params.startSec);
  const durationSec = Math.max(MIN_CLIP_DURATION_SEC, roundSec(params.durationSec ?? 5));
  return {
    id: generateClipId('character'),
    type: 'character',
    name: params.name,
    trackId: params.trackId,
    startSec,
    durationSec,
    endSec: roundSec(startSec + durationSec),
    visible: true,
    locked: false,
    resourceId: params.libraryId,
    transitionIn: { type: 'cut', durationSec: 0.4 },
    keyframes: [],
    characterConfig: {
      libraryId: params.libraryId,
      animation: params.animation ?? 'SINGING',
      x: params.x ?? 50,
      y: params.y ?? 64,
      scale: params.scale ?? 1.5,
      rotation: 0,
      opacity: 1,
      flipX: false,
      zIndex: params.zIndex ?? 1,
      animationSpeed: 1,
      autoSyncEnabled: false,
    },
  };
}

export function createSubtitleClip(params: {
  trackId: string;
  block: SubtitleBlock;
}): TimelineClip {
  const startSec = roundSec(Number.isFinite(params.block.startMs) ? params.block.startMs / 1000 : 0);
  const rawEndSec = roundSec(
    Number.isFinite(params.block.endMs) ? params.block.endMs / 1000 : startSec + 3,
  );
  const durationSec = Math.max(MIN_CLIP_DURATION_SEC, roundSec(rawEndSec - startSec));
  const cleanLabel = params.block.text.replace(/<[^>]+>/g, '').trim() || `Subtítulo #${params.block.index}`;

  return {
    id: `clip_sub_${params.block.id}`,
    type: 'subtitle',
    name: cleanLabel.slice(0, 34),
    trackId: params.trackId,
    startSec,
    durationSec,
    endSec: roundSec(startSec + durationSec),
    visible: true,
    locked: false,
    resourceId: params.block.id,
    keyframes: [],
    subtitleConfig: {
      subtitleBlockId: params.block.id,
      text: params.block.text,
      opacity: 1,
    },
  };
}

export function createEffectClip(params: {
  id?: string;
  trackId: string;
  effectType: EnvironmentEffectType;
  startSec: number;
  durationSec?: number;
}): TimelineClip {
  const entry = ENVIRONMENT_EFFECT_CATALOG.find((e) => e.type === params.effectType);
  const startSec = roundSec(params.startSec);
  const durationSec = Math.max(MIN_CLIP_DURATION_SEC, roundSec(params.durationSec ?? 5));
  const isSmoothProp = isSmoothVectorEffect(params.effectType);

  return {
    id: params.id ?? generateClipId('effect'),
    type: 'effect',
    name: entry?.label ?? params.effectType,
    trackId: params.trackId,
    startSec,
    durationSec,
    endSec: roundSec(startSec + durationSec),
    visible: true,
    locked: false,
    resourceId: params.effectType,
    transitionIn: isSmoothProp
      ? { type: 'cut', durationSec: 0 }
      : { type: 'dissolve', durationSec: 0.4 },
    transitionOut: isSmoothProp
      ? { type: 'cut', durationSec: 0 }
      : { type: 'dissolve', durationSec: 0.4 },
    keyframes: [],
    effectConfig: {
      effectType: params.effectType,
      intensity: entry?.defaultConfig.intensity ?? 1,
      speed: entry?.defaultConfig.speed ?? 1,
      amount: entry?.defaultConfig.amount ?? 55,
      size: entry?.defaultConfig.size ?? 1,
      opacity: entry?.defaultConfig.opacity ?? 0.8,
      direction: 'down',
      placement: entry?.defaultConfig.placement ?? 'front-characters',
      titleText: entry?.defaultConfig.titleText,
      titleColor: entry?.defaultConfig.titleColor,
      positionX: entry?.defaultConfig.positionX,
      positionY: entry?.defaultConfig.positionY,
    },
  };
}

export function createOverlayClip(params: {
  id?: string;
  trackId: string;
  shape: OverlayShapeType;
  label: string;
  startSec: number;
  durationSec?: number;
  color?: string;
}): TimelineClip {
  const startSec = roundSec(params.startSec);
  const durationSec = Math.max(MIN_CLIP_DURATION_SEC, roundSec(params.durationSec ?? 4));
  const isTopTitle = params.shape === 'top-title';
  return {
    id: params.id ?? generateClipId('overlay'),
    type: 'overlay',
    name: params.label,
    trackId: params.trackId,
    startSec,
    durationSec,
    endSec: roundSec(startSec + durationSec),
    visible: true,
    locked: false,
    resourceId: params.shape,
    transitionIn: isTopTitle
      ? { type: 'cut', durationSec: 0 }
      : { type: 'dissolve', durationSec: 0.35 },
    transitionOut: isTopTitle
      ? { type: 'cut', durationSec: 0 }
      : { type: 'dissolve', durationSec: 0.35 },
    keyframes: [],
    overlayConfig: {
      shape: params.shape,
      label: params.label,
      color: params.color ?? (isTopTitle ? '#f8fafc' : '#38bdf8'),
      backgroundColor: isTopTitle ? 'rgba(7, 11, 20, 0.72)' : '#0f172a',
      x: 50,
      y: isTopTitle ? 9 : 14,
      scale: 1,
      rotation: 0,
      opacity: isTopTitle ? 0.96 : 0.92,
    },
  };
}

/**
 * Pure immutable clip trim from the left edge (adjusts startSec, durationSec, and shifts keyframes cleanly).
 */
export function trimClipLeft(clip: TimelineClip, nextStartSec: number): TimelineClip {
  if (clip.locked) return clip;
  const maxStart = clip.endSec - MIN_CLIP_DURATION_SEC;
  const clampedStart = roundSec(Math.max(0, Math.min(maxStart, nextStartSec)));
  const delta = clampedStart - clip.startSec;
  const nextDuration = Math.max(MIN_CLIP_DURATION_SEC, roundSec(clip.endSec - clampedStart));

  const shiftedKeyframes = clip.keyframes.map((track) => ({
    ...track,
    keyframes: track.keyframes
      .map((kf) => ({ ...kf, timeSec: roundSec(kf.timeSec - delta) }))
      .filter((kf) => kf.timeSec >= 0 && kf.timeSec <= nextDuration),
  }));

  return {
    ...clip,
    startSec: clampedStart,
    durationSec: nextDuration,
    endSec: roundSec(clampedStart + nextDuration),
    keyframes: shiftedKeyframes,
    audioConfig: clip.audioConfig
      ? {
          ...clip.audioConfig,
          trimStartSec: roundSec(Math.max(0, clip.audioConfig.trimStartSec + delta)),
        }
      : undefined,
  };
}

/**
 * Pure immutable clip trim from the right edge (adjusts durationSec & endSec without allowing negative duration).
 */
export function trimClipRight(clip: TimelineClip, nextEndSec: number): TimelineClip {
  if (clip.locked) return clip;
  const minEnd = clip.startSec + MIN_CLIP_DURATION_SEC;
  const clampedEnd = roundSec(Math.max(minEnd, nextEndSec));
  const nextDuration = Math.max(MIN_CLIP_DURATION_SEC, roundSec(clampedEnd - clip.startSec));

  const clampedKeyframes = clip.keyframes.map((track) => ({
    ...track,
    keyframes: track.keyframes.map((kf) => ({
      ...kf,
      timeSec: Math.min(nextDuration, kf.timeSec),
    })),
  }));

  return {
    ...clip,
    durationSec: nextDuration,
    endSec: roundSec(clip.startSec + nextDuration),
    keyframes: clampedKeyframes,
  };
}

/**
 * Splits a clip at splitTimeSec into two valid clips [left, right], preserving properties and partitioning keyframes.
 * Returns null if splitTimeSec is too close to either edge or clip is locked.
 */
export function splitClipAtTime(
  clip: TimelineClip,
  splitTimeSec: number,
): [TimelineClip, TimelineClip] | null {
  if (clip.locked) return null;
  const localSplit = roundSec(splitTimeSec - clip.startSec);
  if (localSplit < MIN_CLIP_DURATION_SEC || clip.durationSec - localSplit < MIN_CLIP_DURATION_SEC) {
    return null;
  }

  const leftDuration = localSplit;
  const rightDuration = roundSec(clip.durationSec - localSplit);
  const rightStart = roundSec(clip.startSec + localSplit);

  const leftKeyframes = clip.keyframes
    .map((t) => ({
      ...t,
      keyframes: t.keyframes.filter((kf) => kf.timeSec <= leftDuration),
    }))
    .filter((t) => t.keyframes.length > 0);

  const rightKeyframes = clip.keyframes
    .map((t) => ({
      ...t,
      keyframes: t.keyframes
        .filter((kf) => kf.timeSec >= leftDuration)
        .map((kf) => ({
          ...kf,
          id: `${kf.id}_r`,
          timeSec: roundSec(kf.timeSec - leftDuration),
        })),
    }))
    .filter((t) => t.keyframes.length > 0);

  const leftClip: TimelineClip = {
    ...clip,
    durationSec: leftDuration,
    endSec: rightStart,
    keyframes: leftKeyframes,
    transitionOut: undefined,
  };

  const rightClip: TimelineClip = {
    ...clip,
    id: generateClipId(clip.type),
    name: `${clip.name} (2)`,
    startSec: rightStart,
    durationSec: rightDuration,
    endSec: roundSec(rightStart + rightDuration),
    keyframes: rightKeyframes,
    transitionIn: undefined,
    audioConfig: clip.audioConfig
      ? {
          ...clip.audioConfig,
          trimStartSec: roundSec(clip.audioConfig.trimStartSec + leftDuration),
        }
      : undefined,
  };

  return [leftClip, rightClip];
}

/**
 * Duplicates a list of clips with brand new IDs shifted slightly forward so they never silently collide.
 */
export function duplicateClips(
  clips: TimelineClip[],
  selectedIds: Set<string>,
  offsetSec = 0.5,
): { nextClips: TimelineClip[]; createdIds: string[] } {
  const created: TimelineClip[] = [];
  for (const clip of clips) {
    if (!selectedIds.has(clip.id)) continue;
    const nextStart = roundSec(clip.startSec + clip.durationSec + offsetSec);
    created.push({
      ...structuredClone(clip),
      id: generateClipId(clip.type),
      name: `${clip.name} (Copia)`,
      startSec: nextStart,
      endSec: roundSec(nextStart + clip.durationSec),
      locked: false,
    });
  }
  return {
    nextClips: [...clips, ...created],
    createdIds: created.map((c) => c.id),
  };
}

/**
 * Pastes copied clips anchored at targetStartSec, preserving relative offsets between copied clips.
 */
export function pasteClipsAtTime(
  existingClips: TimelineClip[],
  copiedClips: TimelineClip[],
  targetStartSec: number,
  validTrackIds: Set<string>,
): { nextClips: TimelineClip[]; pastedIds: string[] } {
  if (copiedClips.length === 0) {
    return { nextClips: existingClips, pastedIds: [] };
  }
  const minStart = Math.min(...copiedClips.map((c) => c.startSec));
  const pasted: TimelineClip[] = copiedClips
    .filter((c) => validTrackIds.has(c.trackId))
    .map((clip) => {
      const startSec = roundSec(Math.max(0, targetStartSec + (clip.startSec - minStart)));
      return {
        ...structuredClone(clip),
        id: generateClipId(clip.type),
        startSec,
        endSec: roundSec(startSec + clip.durationSec),
        locked: false,
      };
    });

  return {
    nextClips: [...existingClips, ...pasted],
    pastedIds: pasted.map((c) => c.id),
  };
}

export function reorderTimelineTrack(
  tracks: TimelineTrack[],
  trackId: string,
  direction: 'up' | 'down',
): TimelineTrack[] {
  const sorted = [...tracks].sort((a, b) => a.order - b.order);
  const idx = sorted.findIndex((t) => t.id === trackId);
  if (idx < 0) return tracks;
  const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
  if (swapIdx < 0 || swapIdx >= sorted.length) return tracks;

  const copy = [...sorted];
  const [moved] = copy.splice(idx, 1);
  copy.splice(swapIdx, 0, moved);
  return copy.map((t, order) => ({ ...t, order }));
}

export function duplicateTimelineTrack(
  timeline: TimelineProjectData,
  trackId: string,
): TimelineProjectData {
  const sourceTrack = timeline.tracks.find((t) => t.id === trackId);
  if (!sourceTrack) return timeline;

  const newTrackId = generateTrackId(sourceTrack.type);
  const newTrack: TimelineTrack = {
    ...sourceTrack,
    id: newTrackId,
    name: `${sourceTrack.name} (2)`,
    locked: false,
    order: sourceTrack.order + 0.5,
  };

  const nextTracks = [...timeline.tracks, newTrack]
    .sort((a, b) => a.order - b.order)
    .map((t, order) => ({ ...t, order }));

  const duplicatedClips: TimelineClip[] = timeline.clips
    .filter((c) => c.trackId === trackId)
    .map((c) => ({
      ...structuredClone(c),
      id: generateClipId(c.type),
      trackId: newTrackId,
      locked: false,
    }));

  return {
    ...timeline,
    tracks: nextTracks,
    clips: [...timeline.clips, ...duplicatedClips],
  };
}

/**
 * Generates a real, immediately playable "Composición de prueba" using genuine Stage 3 & Stage 4
 * demo resources (Puerto de Valparaíso, Playa Tropical, Escenario Musical, Marcelo, Lili, Duke,
 * Rain, Stars, Concert Lights, Keyframe movement, Transitions, and real synced subtitles).
 */
export function buildDemoTestComposition(params: {
  audioFileName: string | null;
  audioDurationSec: number;
  existingSubtitles: SubtitleBlock[];
}): { timeline: TimelineProjectData; generatedSubtitles: SubtitleBlock[] | null } {
  const tracks = createDefaultTimelineTracks();

  const audioTrackId = 'track_audio_1';
  const sceneTrackId = 'track_scene_1';
  const charTrackId = 'track_character_1';
  const charTrack2Id = 'track_character_2';
  const subTrackId = 'track_subtitle_1';
  const fxTrackId = 'track_effect_1';
  const fxTrack2Id = 'track_effect_2';
  const overlayTrackId = 'track_overlay_1';

  const totalDur = Math.max(18, Math.ceil(params.audioDurationSec || 18));
  const clips: TimelineClip[] = [];

  if (params.audioFileName && params.audioDurationSec > 0) {
    clips.push(
      createAudioClip({
        trackId: audioTrackId,
        fileName: params.audioFileName,
        startSec: 0,
        durationSec: params.audioDurationSec,
        audioRole: 'main',
      }),
    );
  }

  // 3 Real Scenarios with transitions (scene1 opens cleanly on frame 0 so preview is vivid immediately)
  const scene1 = createSceneClip({
    trackId: sceneTrackId,
    sceneId: 'demo_valparaiso_port',
    name: 'Puerto de Valparaíso',
    variant: 'sunset',
    startSec: 0,
    durationSec: 6,
  });
  scene1.transitionIn = { type: 'cut', durationSec: 0.5 };
  scene1.transitionOut = { type: 'fade-black', durationSec: 0.6 };

  const scene2 = createSceneClip({
    trackId: sceneTrackId,
    sceneId: 'demo_tropical_beach',
    name: 'Playa Retro',
    variant: 'day',
    startSec: 6,
    durationSec: 6,
  });
  scene2.transitionIn = { type: 'crossfade', durationSec: 0.7 };
  scene2.transitionOut = { type: 'dissolve', durationSec: 0.6 };

  const scene3 = createSceneClip({
    trackId: sceneTrackId,
    sceneId: 'demo_neon_music_stage',
    name: 'Escenario Musical',
    variant: 'night',
    startSec: 12,
    durationSec: 6,
  });
  scene3.transitionIn = { type: 'flash', durationSec: 0.5 };
  scene3.transitionOut = { type: 'fade-black', durationSec: 0.8 };
  clips.push(scene1, scene2, scene3);

  // Real Characters (Marcelo singing + keyframe motion on PERSONAJES, Lili dancing on PERSONAJES 2, Duke celebrating on PERSONAJES)
  let marcelo = createCharacterClip({
    trackId: charTrackId,
    libraryId: 'demo_marcelo',
    name: 'MARCELO',
    startSec: 0.5,
    durationSec: 9.5,
    animation: 'SINGING',
    x: 34,
    y: 66,
    scale: 1.55,
    zIndex: 2,
  });
  marcelo = upsertClipKeyframe(marcelo, 'x', 0, 18, 'ease-out');
  marcelo = upsertClipKeyframe(marcelo, 'x', 3.5, 42, 'ease-in-out');
  marcelo = upsertClipKeyframe(marcelo, 'x', 9.0, 34, 'linear');

  const lili = createCharacterClip({
    trackId: charTrack2Id,
    libraryId: 'demo_lili',
    name: 'LILI',
    startSec: 5.5,
    durationSec: 12,
    animation: 'DANCING',
    x: 68,
    y: 66,
    scale: 1.55,
    zIndex: 3,
  });

  const duke = createCharacterClip({
    trackId: charTrackId,
    libraryId: 'demo_duke',
    name: 'DUKE',
    startSec: 12,
    durationSec: 5.8,
    animation: 'CELEBRATION',
    x: 32,
    y: 66,
    scale: 1.5,
    zIndex: 1,
  });
  clips.push(marcelo, lili, duke);

  // Real Ambient Effects on dedicated non-overlapping levels
  const fxRain = createEffectClip({
    trackId: fxTrackId,
    effectType: 'rain',
    startSec: 2,
    durationSec: 4,
  });
  const fxStars = createEffectClip({
    trackId: fxTrack2Id,
    effectType: 'stars',
    startSec: 6.5,
    durationSec: 5,
  });
  const fxConcert = createEffectClip({
    trackId: fxTrackId,
    effectType: 'concert-lights',
    startSec: 12,
    durationSec: 6,
  });
  clips.push(fxRain, fxStars, fxConcert);

  // Layer 8 extra visual badge
  const introBanner = createOverlayClip({
    trackId: overlayTrackId,
    shape: 'badge',
    label: 'VALPARAÍSO 16-BIT',
    startSec: 0.4,
    durationSec: 4.5,
    color: '#38bdf8',
  });
  clips.push(introBanner);

  // Subtitles: use existing Stage 2 subtitles if available, else create 3 genuine synced demo blocks
  let generatedSubtitles: SubtitleBlock[] | null = null;
  const subSource =
    params.existingSubtitles.length > 0
      ? params.existingSubtitles
      : (generatedSubtitles = [
          {
            id: `sub_demo_1_${Date.now().toString(36)}`,
            index: 1,
            startMs: 500,
            endMs: 5500,
            text: '<font color="#38bdf8">Puerto de Valparaíso</font>\nenciende el ritmo',
            validationStatus: 'valid',
            issues: [],
          },
          {
            id: `sub_demo_2_${Date.now().toString(36)}`,
            index: 2,
            startMs: 6200,
            endMs: 11500,
            text: 'Brisa en la playa\nbaile de <font color="#f59e0b">16 bits</font>',
            validationStatus: 'valid',
            issues: [],
          },
          {
            id: `sub_demo_3_${Date.now().toString(36)}`,
            index: 3,
            startMs: 12200,
            endMs: 17500,
            text: '<font color="#ec4899">¡Que suene el concierto!</font>',
            validationStatus: 'valid',
            issues: [],
          },
        ]);

  for (const block of subSource) {
    clips.push(createSubtitleClip({ trackId: subTrackId, block }));
  }

  return {
    timeline: {
      durationSec: totalDur,
      tracks,
      clips,
      beatMarkersSec: [0.5, 1.5, 2.5, 3.5, 4.5, 5.5, 6.5, 7.5, 8.5, 9.5, 10.5, 11.5, 12.5, 13.5, 14.5, 15.5, 16.5],
      snapEnabled: true,
      snapMode: '0.5s',
      previewResolution: 'medium',
    },
    generatedSubtitles,
  };
}

function rescaleClipKeyframes(clip: TimelineClip, nextDurationSec: number): TimelineClip['keyframes'] {
  if (clip.keyframes.length === 0) return clip.keyframes;
  const oldDur = Math.max(MIN_CLIP_DURATION_SEC, clip.durationSec);
  const ratio = nextDurationSec / oldDur;
  return clip.keyframes.map((track) => ({
    ...track,
    keyframes: track.keyframes.map((kf) => ({
      ...kf,
      timeSec: Math.round(Math.max(0, Math.min(nextDurationSec, kf.timeSec * ratio)) * 1000) / 1000,
    })),
  }));
}

/**
 * Adapts a single clip (e.g. character, scenario, or visual effect) so it spans the full
 * audio duration (0 -> audioDurationSec), scaling any existing keyframes proportionally.
 */
export function adaptSingleClipToAudioDuration(
  clip: TimelineClip,
  audioDurationSec: number,
): TimelineClip {
  const targetDur = Math.round(Math.max(MIN_CLIP_DURATION_SEC, audioDurationSec) * 1000) / 1000;
  return {
    ...clip,
    startSec: 0,
    durationSec: targetDur,
    endSec: targetDur,
    keyframes: rescaleClipKeyframes(clip, targetDur),
  };
}

/**
 * Adapts unlocked scenario, character, and visual effect clips to match the audio duration:
 * - Single scene clip on a track -> spans 0..audioDurationSec.
 * - Multiple scene clips on the same track -> scales their spans proportionally to fill 0..audioDurationSec seamlessly.
 * - Character & visual effect clips -> span 0..audioDurationSec.
 */
export function adaptTimelineClipsToAudioDuration(
  timeline: TimelineProjectData,
  audioDurationSec: number,
  targetTypes: TimelineTrackType[] = ['scene', 'character', 'effect'],
): { timeline: TimelineProjectData; adaptedCount: number } {
  if (!Number.isFinite(audioDurationSec) || audioDurationSec <= 0) {
    return { timeline, adaptedCount: 0 };
  }

  const targetDur = Math.round(Math.max(MIN_CLIP_DURATION_SEC, audioDurationSec) * 1000) / 1000;
  const typeSet = new Set(targetTypes);
  const lockedTrackIds = new Set(timeline.tracks.filter((t) => t.locked).map((t) => t.id));

  // Precompute proportional scaling for multi-clip scene tracks
  const sceneTrackClipsByTrack = new Map<string, TimelineClip[]>();
  if (typeSet.has('scene')) {
    for (const clip of timeline.clips) {
      if (clip.type === 'scene' && !clip.locked && !lockedTrackIds.has(clip.trackId)) {
        const list = sceneTrackClipsByTrack.get(clip.trackId) ?? [];
        list.push(clip);
        sceneTrackClipsByTrack.set(clip.trackId, list);
      }
    }
  }

  const sceneOverrideById = new Map<string, { startSec: number; durationSec: number }>();
  for (const [, trackClips] of sceneTrackClipsByTrack.entries()) {
    const ordered = [...trackClips].sort((a, b) => a.startSec - b.startSec);
    if (ordered.length === 1) {
      sceneOverrideById.set(ordered[0].id, { startSec: 0, durationSec: targetDur });
    } else if (ordered.length > 1) {
      const totalSpan = ordered.reduce((sum, c) => sum + Math.max(MIN_CLIP_DURATION_SEC, c.durationSec), 0);
      let cursor = 0;
      ordered.forEach((c, idx) => {
        const weight = Math.max(MIN_CLIP_DURATION_SEC, c.durationSec) / totalSpan;
        const isLast = idx === ordered.length - 1;
        const dur = isLast
          ? Math.max(MIN_CLIP_DURATION_SEC, Math.round((targetDur - cursor) * 1000) / 1000)
          : Math.max(MIN_CLIP_DURATION_SEC, Math.round(targetDur * weight * 1000) / 1000);
        sceneOverrideById.set(c.id, {
          startSec: Math.round(cursor * 1000) / 1000,
          durationSec: dur,
        });
        cursor += dur;
      });
    }
  }

  let adaptedCount = 0;
  const nextClips = timeline.clips.map((clip) => {
    if (!typeSet.has(clip.type) || clip.locked || lockedTrackIds.has(clip.trackId)) {
      return clip;
    }

    if (clip.type === 'scene') {
      const override = sceneOverrideById.get(clip.id);
      if (!override) return clip;
      adaptedCount += 1;
      return {
        ...clip,
        startSec: override.startSec,
        durationSec: override.durationSec,
        endSec: Math.round((override.startSec + override.durationSec) * 1000) / 1000,
        keyframes: rescaleClipKeyframes(clip, override.durationSec),
      };
    }

    adaptedCount += 1;
    return adaptSingleClipToAudioDuration(clip, targetDur);
  });

  const adaptedTimeline: TimelineProjectData = {
    ...timeline,
    durationSec: Math.max(10, Math.ceil(targetDur)),
    clips: nextClips,
  };

  // Ensure characters & effects never overlap on the same level after expanding to audio duration
  const separated = separateOverlappingTrackClips(adaptedTimeline, ['character', 'effect']);

  return {
    timeline: separated,
    adaptedCount,
  };
}

export function clipsOverlapInTime(
  aStart: number,
  aEnd: number,
  bStart: number,
  bEnd: number,
): boolean {
  return aStart < bEnd - 0.001 && aEnd > bStart + 0.001;
}

export function formatTrackLevelName(type: TimelineTrackType, levelNumber: number): string {
  if (type === 'character') return `PERSONAJES · N${levelNumber}`;
  if (type === 'effect') return `EFECTOS · N${levelNumber}`;
  const meta = TRACK_TYPE_META[type];
  return levelNumber <= 1 ? meta.shortLabel : `${meta.shortLabel} ${levelNumber}`;
}

/**
 * Inserts a new track of `type` grouped immediately below the last existing track of the same
 * type so Character levels (N1, N2, N3...) and Effect levels (N1, N2, N3...) stay neatly stacked.
 */
export function insertTrackOfTypeGrouped(
  tracks: TimelineTrack[],
  type: TimelineTrackType,
  customName?: string,
  trackIdOverride?: string,
): { track: TimelineTrack; tracks: TimelineTrack[] } {
  const sorted = [...tracks].sort((a, b) => a.order - b.order);
  const sameTypeCount = sorted.filter((t) => t.type === type).length;
  const meta = TRACK_TYPE_META[type];
  const created: TimelineTrack = {
    id: trackIdOverride ?? generateTrackId(type),
    name: customName?.trim() || formatTrackLevelName(type, sameTypeCount + 1),
    type,
    color: meta.color,
    visible: true,
    locked: false,
    muted: false,
    volume: 1,
    collapsed: false,
    order: sorted.length,
  };

  let lastSameIdx = -1;
  for (let i = 0; i < sorted.length; i += 1) {
    if (sorted[i].type === type) lastSameIdx = i;
  }

  const nextTracks = [...sorted];
  if (lastSameIdx >= 0) {
    nextTracks.splice(lastSameIdx + 1, 0, created);
  } else {
    nextTracks.push(created);
  }

  return {
    track: created,
    tracks: nextTracks.map((t, order) => ({ ...t, order })),
  };
}

/**
 * Resolves a non-overlapping track level for a new or moved clip of `type` covering [startSec, endSec].
 * If every existing unlocked track of `type` already has an overlapping clip in that range,
 * automatically creates a new grouped level track right below the others so clips never stack on top of each other.
 */
export function resolveNonOverlappingTrackForClip(
  data: TimelineProjectData,
  type: TimelineTrackType,
  startSec: number,
  endSec: number,
  preferredTrackId?: string,
  excludeClipIds?: ReadonlySet<string>,
): { trackId: string; tracks: TimelineTrack[] } {
  const sorted = [...data.tracks].sort((a, b) => a.order - b.order);
  const hasConflict = (trackId: string): boolean =>
    data.clips.some(
      (c) =>
        c.trackId === trackId &&
        !(excludeClipIds && excludeClipIds.has(c.id)) &&
        clipsOverlapInTime(startSec, endSec, c.startSec, c.endSec),
    );

  if (preferredTrackId) {
    const pref = sorted.find((t) => t.id === preferredTrackId && t.type === type && !t.locked);
    if (pref && !hasConflict(pref.id)) {
      return { trackId: pref.id, tracks: data.tracks };
    }
  }

  const unlockedSameType = sorted.filter((t) => t.type === type && !t.locked);
  for (const candidate of unlockedSameType) {
    if (!hasConflict(candidate.id)) {
      return { trackId: candidate.id, tracks: data.tracks };
    }
  }

  const inserted = insertTrackOfTypeGrouped(sorted, type);
  return { trackId: inserted.track.id, tracks: inserted.tracks };
}

/**
 * Separates any overlapping clips on tracks of `targetTypes` onto dedicated non-overlapping levels,
 * automatically creating new grouped levels (N2, N3, ...) when needed.
 */
export function separateOverlappingTrackClips(
  timeline: TimelineProjectData,
  targetTypes: TimelineTrackType[] = ['character', 'effect'],
): TimelineProjectData {
  const typeSet = new Set(targetTypes);
  let tracks = [...timeline.tracks].sort((a, b) => a.order - b.order);
  const trackOrderById = () => new Map(tracks.map((t, idx) => [t.id, idx]));
  const lockedTrackIds = new Set(tracks.filter((t) => t.locked).map((t) => t.id));

  const orderMap = trackOrderById();
  const targetClips = timeline.clips
    .filter((c) => typeSet.has(c.type))
    .sort((a, b) => {
      const oa = orderMap.get(a.trackId) ?? 0;
      const ob = orderMap.get(b.trackId) ?? 0;
      if (oa !== ob) return oa - ob;
      if (a.startSec !== b.startSec) return a.startSec - b.startSec;
      return a.id.localeCompare(b.id);
    });

  const placedByTrack = new Map<string, Array<{ startSec: number; endSec: number }>>();
  const reassignedTrackByClipId = new Map<string, string>();

  const trackHasOverlap = (trackId: string, startSec: number, endSec: number): boolean => {
    const spans = placedByTrack.get(trackId);
    if (!spans) return false;
    return spans.some((s) => clipsOverlapInTime(startSec, endSec, s.startSec, s.endSec));
  };

  for (const clip of targetClips) {
    const isLocked = clip.locked || lockedTrackIds.has(clip.trackId);
    let chosenTrackId = clip.trackId;

    if (!isLocked && trackHasOverlap(clip.trackId, clip.startSec, clip.endSec)) {
      const unlockedSameType = tracks.filter((t) => t.type === clip.type && !t.locked);
      const freeTrack = unlockedSameType.find(
        (t) => !trackHasOverlap(t.id, clip.startSec, clip.endSec),
      );
      if (freeTrack) {
        chosenTrackId = freeTrack.id;
      } else {
        const inserted = insertTrackOfTypeGrouped(tracks, clip.type);
        tracks = inserted.tracks;
        chosenTrackId = inserted.track.id;
      }
      reassignedTrackByClipId.set(clip.id, chosenTrackId);
    }

    const spans = placedByTrack.get(chosenTrackId) ?? [];
    spans.push({ startSec: clip.startSec, endSec: clip.endSec });
    placedByTrack.set(chosenTrackId, spans);
  }

  if (reassignedTrackByClipId.size === 0) {
    return timeline;
  }

  return {
    ...timeline,
    tracks,
    clips: timeline.clips.map((c) => {
      const nextTrack = reassignedTrackByClipId.get(c.id);
      return nextTrack ? { ...c, trackId: nextTrack } : c;
    }),
  };
}

/**
 * Computes visual sub-lanes for clips within a single track so even if two clips share a track
 * and overlap in time (e.g. during manual dragging or from a legacy project), both remain visible
 * and individually selectable without one completely hiding the other.
 */
export function computeClipVisualLanes(
  clips: TimelineClip[],
): { laneByClipId: Record<string, number>; laneCount: number } {
  if (clips.length <= 1) {
    const single: Record<string, number> = {};
    if (clips[0]) single[clips[0].id] = 0;
    return { laneByClipId: single, laneCount: 1 };
  }

  const ordered = [...clips].sort((a, b) => {
    if (a.startSec !== b.startSec) return a.startSec - b.startSec;
    return a.id.localeCompare(b.id);
  });

  const laneEndTimes: number[] = [];
  const laneByClipId: Record<string, number> = {};

  for (const clip of ordered) {
    let assigned = -1;
    for (let i = 0; i < laneEndTimes.length; i += 1) {
      if (clip.startSec >= laneEndTimes[i] - 0.001) {
        assigned = i;
        laneEndTimes[i] = clip.endSec;
        break;
      }
    }
    if (assigned === -1) {
      assigned = laneEndTimes.length;
      laneEndTimes.push(clip.endSec);
    }
    laneByClipId[clip.id] = assigned;
  }

  return {
    laneByClipId,
    laneCount: Math.max(1, laneEndTimes.length),
  };
}


