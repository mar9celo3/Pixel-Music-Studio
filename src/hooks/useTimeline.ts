/**
 * useTimeline — Master Studio Timeline state, clip/track operations, waveform extraction,
 * bi-directional Stage 2 subtitle sync, and unified single-master-clock playback controller.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getAudioEngine } from '../services/audioService';
import { decodeAudioFileWaveform } from '../services/waveformService';
import {
  adaptSingleClipToAudioDuration,
  adaptTimelineClipsToAudioDuration,
  buildDemoTestComposition,
  computeEffectiveTimelineDuration,
  computeTimelineCanvasSpan,
  createAudioClip,
  createCharacterClip,
  createEffectClip,
  createEmptyTimelineData,
  createOverlayClip,
  createSceneClip,
  createSubtitleClip,
  duplicateClips,
  duplicateTimelineTrack,
  generateClipId,
  generateTrackId,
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
  alignClipsToEnd,
  alignClipsToStart,
  computeSnappedTime,
  distributeClipsEvenly,
  shiftClipsPreservingGaps,
} from '../engines/TimelineSnapEngine';
import {
  deleteClipKeyframe,
  duplicateClipKeyframe,
  moveClipKeyframe,
  toggleClipKeyframeTrackEnabled,
  upsertClipKeyframe,
} from '../engines/KeyframeEngine';
import { evaluateTimelineAtTime } from '../engines/TimelineCompositionEngine';
import { useTimelineHistory } from './useTimelineHistory';
import type { AnimationCategory } from '../types/animation';
import type { AudioTrackMetadata } from '../types/audio';
import type { EnvironmentEffectType, RenderQualityLevel } from '../types/environmentEffect';
import type { LightingVariantId } from '../types/lighting';
import type { SubtitleBlock } from '../types/subtitle';
import {
  TRACK_TYPE_META,
  type ClipTransitionConfig,
  type KeyframeInterpolation,
  type KeyframeProperty,
  type OverlayShapeType,
  type TimelineClip,
  type TimelineProjectData,
  type TimelineSnapMode,
  type TimelineTrack,
  type TimelineTrackType,
  type WaveformData,
} from '../types/timeline';

export interface UseTimelineOptions {
  audioTrack: AudioTrackMetadata | null;
  subtitles: SubtitleBlock[];
  onUpdateSubtitleText: (id: string, text: string) => void;
  onUpdateSubtitleTimesMs: (id: string, startMs: number, endMs: number) => void;
  onReplaceSubtitles: (blocks: SubtitleBlock[], fileName?: string) => void;
  onChanged?: () => void;
  isTimelineActive: boolean;
}

const FRAME_STEP_SEC = 1 / 30;

export function useTimeline(options: UseTimelineOptions) {
  const history = useTimelineHistory(createEmptyTimelineData(), options.onChanged);
  const timeline = history.present;

  const [playheadSec, setPlayheadSec] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [selectedClipIds, setSelectedClipIds] = useState<string[]>([]);
  const [activeTrackId, setActiveTrackId] = useState<string>('track_scene_1');
  const [copiedClips, setCopiedClips] = useState<TimelineClip[]>([]);
  const [pxPerSec, setPxPerSec] = useState(48);
  const [autoAdaptNewClipsToAudio, setAutoAdaptNewClipsToAudio] = useState(false);
  const [waveform, setWaveform] = useState<WaveformData | null>(null);

  const playheadRef = useRef(0);
  playheadRef.current = playheadSec;
  const isPlayingRef = useRef(false);
  isPlayingRef.current = isPlaying;
  const timelineRef = useRef(timeline);
  timelineRef.current = timeline;

  const audioEngine = getAudioEngine();

  const effectiveDurationSec = useMemo(
    () => computeEffectiveTimelineDuration(timeline),
    [timeline],
  );
  const canvasDurationSec = useMemo(
    () => computeTimelineCanvasSpan(timeline),
    [timeline],
  );

  const subtitleBlocksById = useMemo(() => {
    const map = new Map<string, SubtitleBlock>();
    for (const b of options.subtitles) {
      map.set(b.id, b);
    }
    return map;
  }, [options.subtitles]);

  // Extract real audio waveform & beat markers whenever the loaded MP3 file changes
  useEffect(() => {
    const track = options.audioTrack;
    if (!track) {
      setWaveform(null);
      return;
    }
    const file = audioEngine.getLastLoadedFile();
    if (!file) return;

    let cancelled = false;
    void decodeAudioFileWaveform(file, track.durationSec, 280).then((data) => {
      if (cancelled) return;
      setWaveform(data);
      // Store detected beat markers without polluting undo stack if empty
      if (data.beatMarkersSec.length > 0 && timelineRef.current.beatMarkersSec.length === 0) {
        history.updateGesture((prev) => ({
          ...prev,
          beatMarkersSec: data.beatMarkersSec,
        }));
      }
    });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [options.audioTrack?.loadedAt]);

  // Keep subtitle clips mirrored in text when edited from Stage 2 SubtitleEditorPanel
  useEffect(() => {
    if (options.subtitles.length === 0) return;
    const currentClips = timelineRef.current.clips;
    let changed = false;
    const nextClips = currentClips.map((clip) => {
      if (clip.type !== 'subtitle' || !clip.subtitleConfig) return clip;
      const linked = subtitleBlocksById.get(clip.subtitleConfig.subtitleBlockId);
      if (!linked) return clip;
      const nextStart = Math.round(Math.max(0, linked.startMs) ) / 1000;
      const nextEnd = Math.round(Math.max(linked.startMs + 200, linked.endMs)) / 1000;
      const cleanName = linked.text.replace(/<[^>]+>/g, '').trim().slice(0, 34) || clip.name;
      if (
        linked.text !== clip.subtitleConfig.text ||
        Math.abs(nextStart - clip.startSec) > 0.015 ||
        Math.abs(nextEnd - clip.endSec) > 0.015
      ) {
        changed = true;
        return {
          ...clip,
          name: cleanName,
          startSec: nextStart,
          durationSec: Math.max(0.2, Math.round((nextEnd - nextStart) * 1000) / 1000),
          endSec: nextEnd,
          subtitleConfig: {
            ...clip.subtitleConfig,
            text: linked.text,
          },
        };
      }
      return clip;
    });

    if (changed) {
      history.updateGesture((prev) => ({ ...prev, clips: nextClips }));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [options.subtitles]);

  // Deterministic live frame evaluation at current playheadSec
  const evaluatedFrame = useMemo(
    () => evaluateTimelineAtTime(timeline, playheadSec, subtitleBlocksById),
    [playheadSec, subtitleBlocksById, timeline],
  );

  // Stop timeline playback if user switches back to Classic Studio mode
  useEffect(() => {
    if (!options.isTimelineActive && isPlayingRef.current) {
      setIsPlaying(false);
      audioEngine.pause();
      audioEngine.setTimelineAudioModulation(1, false);
    }
  }, [audioEngine, options.isTimelineActive]);

  // Master single playback clock (syncs real HTMLAudioElement when audio clip active, else rAF clock)
  useEffect(() => {
    if (!isPlaying) return;

    let rafId = 0;
    let lastPerf = performance.now();
    const audioEl = audioEngine.getElement();

    const syncAudioForTime = (tSec: number, shouldPlay: boolean) => {
      const frame = evaluateTimelineAtTime(timelineRef.current, tSec, subtitleBlocksById);
      const mainClip =
        frame.activeAudioClips.find((c) => c.config.audioRole === 'main') ??
        frame.activeAudioClips[0] ??
        null;

      if (mainClip && audioEl.src && !mainClip.muted) {
        audioEngine.setTimelineAudioModulation(mainClip.effectiveVolume, false);
        const drift = Math.abs(audioEngine.getCurrentTimeSec() - mainClip.sourceTimeSec);
        if (drift > 0.14) {
          audioEngine.seek(mainClip.sourceTimeSec);
        }
        if (shouldPlay && audioEl.paused && mainClip.sourceTimeSec < audioEngine.getDurationSec() - 0.05) {
          void audioEngine.play().catch(() => {});
        }
      } else {
        audioEngine.setTimelineAudioModulation(0, true);
        if (!audioEl.paused) {
          audioEngine.pause();
        }
      }
    };

    syncAudioForTime(playheadRef.current, true);

    const tick = (now: number) => {
      const dtSec = Math.max(0, Math.min(0.08, (now - lastPerf) / 1000));
      lastPerf = now;

      const curDur = computeEffectiveTimelineDuration(timelineRef.current);
      const nextTime = playheadRef.current + dtSec;

      if (nextTime >= curDur) {
        playheadRef.current = curDur;
        setPlayheadSec(curDur);
        setIsPlaying(false);
        audioEngine.pause();
        audioEngine.setTimelineAudioModulation(1, false);
        return;
      }

      playheadRef.current = nextTime;
      setPlayheadSec(nextTime);
      syncAudioForTime(nextTime, true);
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      if (!audioEl.paused) {
        audioEngine.pause();
      }
      audioEngine.setTimelineAudioModulation(1, false);
    };
  }, [audioEngine, isPlaying, subtitleBlocksById]);

  const seek = useCallback(
    (rawSec: number) => {
      const maxSeek = Math.max(effectiveDurationSec, canvasDurationSec);
      const clamped = Math.max(0, Math.min(maxSeek, Math.round(rawSec * 1000) / 1000));
      playheadRef.current = clamped;
      setPlayheadSec(clamped);

      const frame = evaluateTimelineAtTime(timelineRef.current, clamped, subtitleBlocksById);
      const mainClip = frame.activeAudioClips[0];
      if (mainClip && audioEngine.getElement().src) {
        audioEngine.seek(mainClip.sourceTimeSec);
      }
    },
    [audioEngine, canvasDurationSec, effectiveDurationSec, subtitleBlocksById],
  );

  const play = useCallback(() => {
    if (playheadRef.current >= effectiveDurationSec - 0.05) {
      playheadRef.current = 0;
      setPlayheadSec(0);
    }
    setIsPlaying(true);
  }, [effectiveDurationSec]);

  const pause = useCallback(() => {
    setIsPlaying(false);
    audioEngine.pause();
  }, [audioEngine]);

  const togglePlayPause = useCallback(() => {
    if (isPlayingRef.current) {
      pause();
    } else {
      play();
    }
  }, [pause, play]);

  const stop = useCallback(() => {
    setIsPlaying(false);
    audioEngine.pause();
    audioEngine.setTimelineAudioModulation(1, false);
    seek(0);
  }, [audioEngine, seek]);

  const stepFrame = useCallback(
    (direction: -1 | 1) => {
      pause();
      seek(playheadRef.current + direction * FRAME_STEP_SEC);
    },
    [pause, seek],
  );

  const jumpToStart = useCallback(() => seek(0), [seek]);
  const jumpToEnd = useCallback(() => seek(effectiveDurationSec), [effectiveDurationSec, seek]);

  const jumpToAdjacentClip = useCallback(
    (direction: -1 | 1) => {
      const points = Array.from(
        new Set([
          0,
          ...timelineRef.current.clips.flatMap((c) => [c.startSec, c.endSec]),
          effectiveDurationSec,
        ]),
      ).sort((a, b) => a - b);

      const cur = playheadRef.current;
      if (direction === 1) {
        const next = points.find((p) => p > cur + 0.02);
        seek(next ?? effectiveDurationSec);
      } else {
        const prev = [...points].reverse().find((p) => p < cur - 0.02);
        seek(prev ?? 0);
      }
    },
    [effectiveDurationSec, seek],
  );

  // Track operations
  const findOrCreateTrackByType = useCallback(
    (type: TimelineTrackType, data: TimelineProjectData): { trackId: string; tracks: TimelineTrack[] } => {
      const existing = data.tracks.find((t) => t.type === type && !t.locked);
      if (existing) return { trackId: existing.id, tracks: data.tracks };
      const fallback = data.tracks.find((t) => t.type === type);
      if (fallback) return { trackId: fallback.id, tracks: data.tracks };

      const meta = TRACK_TYPE_META[type];
      const created: TimelineTrack = {
        id: generateTrackId(type),
        name: meta.shortLabel,
        type,
        color: meta.color,
        visible: true,
        locked: false,
        muted: false,
        volume: 1,
        collapsed: false,
        order: data.tracks.length,
      };
      return { trackId: created.id, tracks: [...data.tracks, created] };
    },
    [],
  );

  const addTrack = useCallback(
    (type: TimelineTrackType, customName?: string) => {
      const newId = generateTrackId(type);
      history.commit((prev) => {
        const { tracks } = insertTrackOfTypeGrouped(prev.tracks, type, customName, newId);
        return { ...prev, tracks };
      });
      setActiveTrackId(newId);
      return newId;
    },
    [history],
  );

  const updateTrack = useCallback(
    (trackId: string, patch: Partial<TimelineTrack>) => {
      history.commit((prev) => ({
        ...prev,
        tracks: prev.tracks.map((t) => (t.id === trackId ? { ...t, ...patch } : t)),
      }));
    },
    [history],
  );

  const reorderTrack = useCallback(
    (trackId: string, direction: 'up' | 'down') => {
      history.commit((prev) => ({
        ...prev,
        tracks: reorderTimelineTrack(prev.tracks, trackId, direction),
      }));
    },
    [history],
  );

  const duplicateTrack = useCallback(
    (trackId: string) => {
      history.commit((prev) => duplicateTimelineTrack(prev, trackId));
    },
    [history],
  );

  const deleteTrack = useCallback(
    (trackId: string) => {
      history.commit((prev) => {
        if (prev.tracks.length <= 1) return prev;
        const remainingTracks = prev.tracks
          .filter((t) => t.id !== trackId)
          .map((t, order) => ({ ...t, order }));
        const remainingClips = prev.clips.filter((c) => c.trackId !== trackId);
        return { ...prev, tracks: remainingTracks, clips: remainingClips };
      });
      setSelectedClipIds((prev) =>
        prev.filter((id) => {
          const clip = timelineRef.current.clips.find((c) => c.id === id);
          return clip ? clip.trackId !== trackId : false;
        }),
      );
    },
    [history],
  );

  // Resource insertion helpers (both drag-and-drop & "Agregar a línea de tiempo")
  const addAudioResourceToTimeline = useCallback(
    (fileName: string, durationSec: number, startSec?: number, targetTrackId?: string) => {
      let createdId = '';
      history.commit((prev) => {
        const { trackId, tracks } = targetTrackId
          ? { trackId: targetTrackId, tracks: prev.tracks }
          : findOrCreateTrackByType('audio', prev);
        const track = tracks.find((t) => t.id === trackId);
        if (track?.locked) return prev;
        const hasMain = prev.clips.some(
          (c) => c.type === 'audio' && c.audioConfig?.audioRole === 'main',
        );
        const clip = createAudioClip({
          trackId,
          fileName,
          startSec: startSec ?? 0,
          durationSec: Math.max(1, durationSec),
          audioRole: hasMain ? 'extra' : 'main',
        });
        createdId = clip.id;
        return {
          ...prev,
          durationSec: Math.max(prev.durationSec, Math.ceil(clip.endSec + 2)),
          tracks,
          clips: [...prev.clips, clip],
        };
      });
      if (createdId) setSelectedClipIds([createdId]);
      return createdId;
    },
    [findOrCreateTrackByType, history],
  );

  const addSceneResourceToTimeline = useCallback(
    (
      sceneId: string,
      name: string,
      variant: LightingVariantId,
      startSec?: number,
      targetTrackId?: string,
    ) => {
      let createdId = '';
      const audioDur = options.audioTrack?.durationSec ?? 0;
      const shouldAdapt = autoAdaptNewClipsToAudio && audioDur > 0;
      history.commit((prev) => {
        const { trackId, tracks } = targetTrackId
          ? { trackId: targetTrackId, tracks: prev.tracks }
          : findOrCreateTrackByType('scene', prev);
        const track = tracks.find((t) => t.id === trackId);
        if (track?.locked) return prev;
        const existingOnTrack = prev.clips.filter((c) => c.trackId === trackId);
        const defaultStart = shouldAdapt
          ? (startSec ?? 0)
          : startSec !== undefined
            ? startSec
            : existingOnTrack.length > 0
              ? Math.max(...existingOnTrack.map((c) => c.endSec))
              : playheadRef.current;
        const clip = createSceneClip({
          trackId,
          sceneId,
          name,
          variant,
          startSec: defaultStart,
          durationSec: shouldAdapt ? Math.round(audioDur * 1000) / 1000 : 6,
        });
        createdId = clip.id;
        return {
          ...prev,
          durationSec: Math.max(prev.durationSec, Math.ceil(clip.endSec + 2)),
          tracks,
          clips: [...prev.clips, clip],
        };
      });
      if (createdId) setSelectedClipIds([createdId]);
      return createdId;
    },
    [autoAdaptNewClipsToAudio, findOrCreateTrackByType, history, options.audioTrack?.durationSec],
  );

  const addCharacterResourceToTimeline = useCallback(
    (
      libraryId: string,
      name: string,
      startSec?: number,
      targetTrackId?: string,
      animation: AnimationCategory = 'SINGING',
      defaultPosition?: { x: number; y: number },
    ) => {
      let createdId = '';
      const audioDur = options.audioTrack?.durationSec ?? 0;
      const shouldAdapt = autoAdaptNewClipsToAudio && audioDur > 0;
      history.commit((prev) => {
        const resolvedStart = shouldAdapt ? (startSec ?? 0) : (startSec ?? playheadRef.current);
        const resolvedDur = shouldAdapt ? Math.round(audioDur * 1000) / 1000 : 6;
        const resolvedEnd = Math.round((resolvedStart + resolvedDur) * 1000) / 1000;

        // Place each character on a free non-overlapping Character level (N1, N2, N3...)
        const { trackId, tracks } = resolveNonOverlappingTrackForClip(
          prev,
          'character',
          resolvedStart,
          resolvedEnd,
          targetTrackId,
        );
        const track = tracks.find((t) => t.id === trackId);
        if (track?.locked) return prev;
        const existingCharCount = prev.clips.filter((c) => c.type === 'character').length;
        const xSpread = [35, 65, 50, 25, 75][existingCharCount % 5];
        const isLasLilisLogo = libraryId.startsWith('demo_las_lilis');
        const resolvedX = defaultPosition?.x ?? (isLasLilisLogo ? 50 : xSpread);
        const resolvedY = defaultPosition?.y ?? (isLasLilisLogo ? 50 : 66);
        const clip = createCharacterClip({
          trackId,
          libraryId,
          name,
          startSec: resolvedStart,
          durationSec: resolvedDur,
          animation,
          x: resolvedX,
          y: resolvedY,
          zIndex: existingCharCount + 1,
        });
        createdId = clip.id;
        return {
          ...prev,
          durationSec: Math.max(prev.durationSec, Math.ceil(clip.endSec + 2)),
          tracks,
          clips: [...prev.clips, clip],
        };
      });
      if (createdId) setSelectedClipIds([createdId]);
      return createdId;
    },
    [autoAdaptNewClipsToAudio, history, options.audioTrack?.durationSec],
  );

  const syncSubtitlesToTimeline = useCallback(
    (blocks: SubtitleBlock[], targetTrackId?: string) => {
      if (blocks.length === 0) return 0;
      let addedCount = 0;
      history.commit((prev) => {
        const { trackId, tracks } = targetTrackId
          ? { trackId: targetTrackId, tracks: prev.tracks }
          : findOrCreateTrackByType('subtitle', prev);
        const track = tracks.find((t) => t.id === trackId);
        if (track?.locked) return prev;

        const existingBlockIds = new Set(
          prev.clips
            .filter((c) => c.type === 'subtitle' && c.subtitleConfig)
            .map((c) => c.subtitleConfig!.subtitleBlockId),
        );
        const newClips = blocks
          .filter((b) => !existingBlockIds.has(b.id))
          .map((block) => createSubtitleClip({ trackId, block }));

        addedCount = newClips.length;
        if (newClips.length === 0) return prev;

        const maxEnd = Math.max(...newClips.map((c) => c.endSec), prev.durationSec);
        return {
          ...prev,
          durationSec: Math.max(prev.durationSec, Math.ceil(maxEnd + 2)),
          tracks,
          clips: [...prev.clips, ...newClips],
        };
      });
      return addedCount;
    },
    [findOrCreateTrackByType, history],
  );

  const addSingleSubtitleBlockToTimeline = useCallback(
    (block: SubtitleBlock, targetTrackId?: string) => {
      let createdId = '';
      history.commit((prev) => {
        const { trackId, tracks } = targetTrackId
          ? { trackId: targetTrackId, tracks: prev.tracks }
          : findOrCreateTrackByType('subtitle', prev);
        const track = tracks.find((t) => t.id === trackId);
        if (track?.locked) return prev;

        const existing = prev.clips.find(
          (c) => c.type === 'subtitle' && c.subtitleConfig?.subtitleBlockId === block.id,
        );
        if (existing) {
          createdId = existing.id;
          return prev;
        }
        const clip = createSubtitleClip({ trackId, block });
        createdId = clip.id;
        return {
          ...prev,
          durationSec: Math.max(prev.durationSec, Math.ceil(clip.endSec + 2)),
          tracks,
          clips: [...prev.clips, clip],
        };
      });
      if (createdId) setSelectedClipIds([createdId]);
      return createdId;
    },
    [findOrCreateTrackByType, history],
  );

  const addEffectResourceToTimeline = useCallback(
    (effectType: EnvironmentEffectType, startSec?: number, targetTrackId?: string) => {
      const nextClipId = generateClipId('effect');
      const audioDur = options.audioTrack?.durationSec ?? 0;
      const shouldAdapt = autoAdaptNewClipsToAudio && audioDur > 0;
      let committed = false;
      history.commit((prev) => {
        const resolvedStart = shouldAdapt ? (startSec ?? 0) : (startSec ?? playheadRef.current);
        const resolvedDur = shouldAdapt ? Math.round(audioDur * 1000) / 1000 : 5;
        const resolvedEnd = Math.round((resolvedStart + resolvedDur) * 1000) / 1000;

        // Place each visual effect on a free non-overlapping Visual Effect level (N1, N2, N3...)
        const { trackId, tracks } = resolveNonOverlappingTrackForClip(
          prev,
          'effect',
          resolvedStart,
          resolvedEnd,
          targetTrackId,
        );
        const track = tracks.find((t) => t.id === trackId);
        if (track?.locked) return prev;
        const clip = createEffectClip({
          id: nextClipId,
          trackId,
          effectType,
          startSec: resolvedStart,
          durationSec: resolvedDur,
        });
        committed = true;
        return {
          ...prev,
          durationSec: Math.max(prev.durationSec, Math.ceil(clip.endSec + 2)),
          tracks,
          clips: [...prev.clips, clip],
        };
      });
      setSelectedClipIds([nextClipId]);
      return committed ? nextClipId : nextClipId;
    },
    [autoAdaptNewClipsToAudio, history, options.audioTrack?.durationSec],
  );

  const addOverlayResourceToTimeline = useCallback(
    (shape: OverlayShapeType, label: string, color: string, startSec?: number, targetTrackId?: string) => {
      const nextClipId = generateClipId('overlay');
      history.commit((prev) => {
        const { trackId, tracks } = targetTrackId
          ? { trackId: targetTrackId, tracks: prev.tracks }
          : findOrCreateTrackByType('overlay', prev);
        const track = tracks.find((t) => t.id === trackId);
        if (track?.locked) return prev;
        const clip = createOverlayClip({
          id: nextClipId,
          trackId,
          shape,
          label,
          color,
          startSec: startSec ?? playheadRef.current,
          durationSec: 4,
        });
        return {
          ...prev,
          durationSec: Math.max(prev.durationSec, Math.ceil(clip.endSec + 2)),
          tracks,
          clips: [...prev.clips, clip],
        };
      });
      setSelectedClipIds([nextClipId]);
      return nextClipId;
    },
    [findOrCreateTrackByType, history],
  );

  // Clip editing operations
  const updateClip = useCallback(
    (clipId: string, updater: (clip: TimelineClip) => TimelineClip) => {
      const current = timelineRef.current;
      const existingClip = current.clips.find((c) => c.id === clipId);
      const existingTrack = existingClip
        ? current.tracks.find((t) => t.id === existingClip.trackId)
        : undefined;
      let syncedSub: { id: string; startMs: number; endMs: number; text?: string } | null = null;
      if (existingClip && !existingTrack?.locked) {
        const previewUpdated = updater(existingClip);
        if (previewUpdated.type === 'subtitle' && previewUpdated.subtitleConfig) {
          syncedSub = {
            id: previewUpdated.subtitleConfig.subtitleBlockId,
            startMs: Math.round(previewUpdated.startSec * 1000),
            endMs: Math.round(previewUpdated.endSec * 1000),
            text: previewUpdated.subtitleConfig.text,
          };
        }
      }

      history.commit((prev) => {
        const nextClips = prev.clips.map((c) => {
          if (c.id !== clipId) return c;
          const track = prev.tracks.find((t) => t.id === c.trackId);
          if (track?.locked) return c;
          return updater(c);
        });
        return { ...prev, clips: nextClips };
      });

      if (syncedSub) {
        options.onUpdateSubtitleTimesMs(syncedSub.id, syncedSub.startMs, syncedSub.endMs);
        if (syncedSub.text !== undefined) {
          options.onUpdateSubtitleText(syncedSub.id, syncedSub.text);
        }
      }
    },
    [history, options],
  );

  // Gesture-based drag/trim (high frequency, commits once on endGesture)
  const beginClipGesture = useCallback(() => history.beginGesture(), [history]);

  const moveSelectedClipsTransient = useCallback(
    (
      dragClipIds: string[],
      deltaSec: number,
      initialPositions: Record<string, { startSec: number; trackId: string }>,
      targetTrackId?: string,
    ) => {
      const idSet = new Set(dragClipIds);
      history.updateGesture((prev) => {
        const lockedTrackIds = new Set(prev.tracks.filter((t) => t.locked).map((t) => t.id));
        const otherClips = prev.clips.filter((c) => !idSet.has(c.id));
        const anchorId = dragClipIds[0];
        const anchorInitial = initialPositions[anchorId];
        if (!anchorInitial) return prev;

        const rawAnchorStart = Math.max(0, anchorInitial.startSec + deltaSec);
        const snap = computeSnappedTime(rawAnchorStart, {
          snapEnabled: prev.snapEnabled,
          snapMode: prev.snapMode,
          playheadSec: playheadRef.current,
          beatMarkersSec: prev.beatMarkersSec,
          otherClips,
        });

        let appliedDelta = snap.snappedTimeSec - anchorInitial.startSec;
        // Clamp so no dragged clip crosses below 0
        for (const id of dragClipIds) {
          const init = initialPositions[id];
          if (init && init.startSec + appliedDelta < 0) {
            appliedDelta = -init.startSec;
          }
        }

        const nextClips = prev.clips.map((c) => {
          if (!idSet.has(c.id) || c.locked || lockedTrackIds.has(c.trackId)) return c;
          const init = initialPositions[c.id];
          if (!init) return c;
          const nextStart = Math.round(Math.max(0, init.startSec + appliedDelta) * 1000) / 1000;
          let nextTrackId = init.trackId;
          if (targetTrackId && dragClipIds.length === 1) {
            const targetTrack = prev.tracks.find((t) => t.id === targetTrackId);
            if (targetTrack && !targetTrack.locked && targetTrack.type === c.type) {
              nextTrackId = targetTrack.id;
            }
          }
          return {
            ...c,
            trackId: nextTrackId,
            startSec: nextStart,
            endSec: Math.round((nextStart + c.durationSec) * 1000) / 1000,
          };
        });

        return { ...prev, clips: nextClips };
      });
    },
    [history],
  );

  const trimClipTransient = useCallback(
    (clipId: string, edge: 'left' | 'right', rawTimeSec: number) => {
      history.updateGesture((prev) => {
        const target = prev.clips.find((c) => c.id === clipId);
        if (!target || target.locked) return prev;
        const track = prev.tracks.find((t) => t.id === target.trackId);
        if (track?.locked) return prev;

        const snap = computeSnappedTime(rawTimeSec, {
          snapEnabled: prev.snapEnabled,
          snapMode: prev.snapMode,
          playheadSec: playheadRef.current,
          beatMarkersSec: prev.beatMarkersSec,
          otherClips: prev.clips.filter((c) => c.id !== clipId),
        });

        const nextClips = prev.clips.map((c) => {
          if (c.id !== clipId) return c;
          return edge === 'left'
            ? trimClipLeft(c, snap.snappedTimeSec)
            : trimClipRight(c, snap.snappedTimeSec);
        });
        return { ...prev, clips: nextClips };
      });
    },
    [history],
  );

  const endClipGesture = useCallback(() => {
    history.endGesture();
    // Sync moved/trimmed subtitle clips back into Stage 2 shared blocks
    for (const clip of timelineRef.current.clips) {
      if (clip.type === 'subtitle' && clip.subtitleConfig) {
        const linked = subtitleBlocksById.get(clip.subtitleConfig.subtitleBlockId);
        if (linked) {
          const nextStartMs = Math.round(clip.startSec * 1000);
          const nextEndMs = Math.round(clip.endSec * 1000);
          if (Math.abs(linked.startMs - nextStartMs) > 10 || Math.abs(linked.endMs - nextEndMs) > 10) {
            options.onUpdateSubtitleTimesMs(linked.id, nextStartMs, nextEndMs);
          }
        }
      }
    }
  }, [history, options, subtitleBlocksById]);

  // Split selected clips (or clips under playhead) at playheadSec
  const splitAtPlayhead = useCallback((): number => {
    let splitCount = 0;
    const newlySelected: string[] = [];
    history.commit((prev) => {
      const lockedTrackIds = new Set(prev.tracks.filter((t) => t.locked).map((t) => t.id));
      const selectedSet = new Set(selectedClipIds);
      const t = playheadRef.current;

      const targetIds = new Set<string>();
      for (const c of prev.clips) {
        if (c.locked || lockedTrackIds.has(c.trackId)) continue;
        const underPlayhead = t > c.startSec + 0.2 && t < c.endSec - 0.2;
        if (underPlayhead && (selectedSet.size === 0 || selectedSet.has(c.id))) {
          targetIds.add(c.id);
        }
      }
      if (targetIds.size === 0) return prev;

      const nextClips: TimelineClip[] = [];
      for (const c of prev.clips) {
        if (!targetIds.has(c.id)) {
          nextClips.push(c);
          continue;
        }
        const pair = splitClipAtTime(c, t);
        if (pair) {
          nextClips.push(pair[0], pair[1]);
          newlySelected.push(pair[1].id);
          splitCount += 1;
        } else {
          nextClips.push(c);
        }
      }
      return { ...prev, clips: nextClips };
    });

    if (newlySelected.length > 0) {
      setSelectedClipIds(newlySelected);
    }
    return splitCount;
  }, [history, selectedClipIds]);

  const copySelectedClips = useCallback(() => {
    const idSet = new Set(selectedClipIds);
    const clipsToCopy = timelineRef.current.clips.filter((c) => idSet.has(c.id));
    if (clipsToCopy.length === 0) return 0;
    setCopiedClips(structuredClone(clipsToCopy));
    return clipsToCopy.length;
  }, [selectedClipIds]);

  const pasteCopiedClips = useCallback(() => {
    if (copiedClips.length === 0) return 0;
    const validTracks = new Set(
      timelineRef.current.tracks.filter((t) => !t.locked).map((t) => t.id),
    );
    const preview = pasteClipsAtTime(
      timelineRef.current.clips,
      copiedClips,
      playheadRef.current,
      validTracks,
    );
    if (preview.pastedIds.length === 0) return 0;
    history.commit((prev) => {
      const vt = new Set(prev.tracks.filter((t) => !t.locked).map((t) => t.id));
      const res = pasteClipsAtTime(prev.clips, copiedClips, playheadRef.current, vt);
      return separateOverlappingTrackClips({ ...prev, clips: res.nextClips }, ['character', 'effect']);
    });
    setSelectedClipIds(preview.pastedIds);
    return preview.pastedIds.length;
  }, [copiedClips, history]);

  const duplicateSelectedClips = useCallback(() => {
    if (selectedClipIds.length === 0) return 0;
    const preview = duplicateClips(timelineRef.current.clips, new Set(selectedClipIds));
    if (preview.createdIds.length === 0) return 0;
    history.commit((prev) => {
      const res = duplicateClips(prev.clips, new Set(selectedClipIds));
      return separateOverlappingTrackClips({ ...prev, clips: res.nextClips }, ['character', 'effect']);
    });
    setSelectedClipIds(preview.createdIds);
    return preview.createdIds.length;
  }, [history, selectedClipIds]);

  const deleteSelectedClips = useCallback(() => {
    if (selectedClipIds.length === 0) return 0;
    const idSet = new Set(selectedClipIds);
    let removed = 0;
    history.commit((prev) => {
      const lockedTrackIds = new Set(prev.tracks.filter((t) => t.locked).map((t) => t.id));
      const nextClips = prev.clips.filter((c) => {
        if (!idSet.has(c.id)) return true;
        if (c.locked || lockedTrackIds.has(c.trackId)) return true;
        removed += 1;
        return false;
      });
      return { ...prev, clips: nextClips };
    });
    if (removed > 0) setSelectedClipIds([]);
    return removed;
  }, [history, selectedClipIds]);

  // Alignment, distribution, select-all, fit duration
  const alignSelectedStart = useCallback(() => {
    history.commit((prev) => ({
      ...prev,
      clips: alignClipsToStart(prev.clips, new Set(selectedClipIds)),
    }));
  }, [history, selectedClipIds]);

  const alignSelectedEnd = useCallback(() => {
    history.commit((prev) => ({
      ...prev,
      clips: alignClipsToEnd(prev.clips, new Set(selectedClipIds)),
    }));
  }, [history, selectedClipIds]);

  const distributeSelected = useCallback(() => {
    history.commit((prev) => ({
      ...prev,
      clips: distributeClipsEvenly(prev.clips, new Set(selectedClipIds)),
    }));
  }, [history, selectedClipIds]);

  const shiftSelectedClips = useCallback(
    (deltaSec: number) => {
      history.commit((prev) => ({
        ...prev,
        clips: shiftClipsPreservingGaps(prev.clips, new Set(selectedClipIds), deltaSec),
      }));
    },
    [history, selectedClipIds],
  );

  const selectAllInActiveTrack = useCallback(() => {
    const ids = timelineRef.current.clips
      .filter((c) => c.trackId === activeTrackId)
      .map((c) => c.id);
    setSelectedClipIds(ids);
    return ids.length;
  }, [activeTrackId]);

  const fitDurationToAudio = useCallback(() => {
    const audioDur = options.audioTrack?.durationSec ?? 0;
    const maxClipEnd = timelineRef.current.clips.reduce((acc, c) => Math.max(acc, c.endSec), 0);
    const targetDur = Math.max(10, Math.ceil(audioDur > 0 ? audioDur : maxClipEnd));
    history.commit((prev) => ({ ...prev, durationSec: targetDur }));
    return targetDur;
  }, [history, options.audioTrack?.durationSec]);

  const adaptClipsToAudio = useCallback(
    (targetTypes: TimelineTrackType[] = ['scene', 'character', 'effect']) => {
      const audioDur = options.audioTrack?.durationSec ?? 0;
      if (audioDur <= 0) return { adaptedCount: 0, durationSec: 0 };
      const preview = adaptTimelineClipsToAudioDuration(timelineRef.current, audioDur, targetTypes);
      if (preview.adaptedCount > 0) {
        history.commit((prev) => adaptTimelineClipsToAudioDuration(prev, audioDur, targetTypes).timeline);
      }
      return { adaptedCount: preview.adaptedCount, durationSec: audioDur };
    },
    [history, options.audioTrack?.durationSec],
  );

  const adaptSingleClipToAudio = useCallback(
    (clipId: string) => {
      const audioDur = options.audioTrack?.durationSec ?? 0;
      if (audioDur <= 0) return false;
      const current = timelineRef.current;
      const targetClip = current.clips.find((c) => c.id === clipId);
      const targetTrack = targetClip
        ? current.tracks.find((t) => t.id === targetClip.trackId)
        : undefined;
      if (!targetClip || targetClip.locked || targetTrack?.locked) return false;

      history.commit((prev) => {
        const nextClips = prev.clips.map((c) => {
          if (c.id !== clipId) return c;
          const track = prev.tracks.find((t) => t.id === c.trackId);
          if (track?.locked || c.locked) return c;
          return adaptSingleClipToAudioDuration(c, audioDur);
        });
        return {
          ...prev,
          durationSec: Math.max(prev.durationSec, Math.ceil(audioDur)),
          clips: nextClips,
        };
      });
      return true;
    },
    [history, options.audioTrack?.durationSec],
  );

  // Snap & resolution settings
  const setSnapEnabled = useCallback(
    (snapEnabled: boolean) => {
      history.commit((prev) => ({ ...prev, snapEnabled }));
    },
    [history],
  );

  const setSnapMode = useCallback(
    (snapMode: TimelineSnapMode) => {
      history.commit((prev) => ({ ...prev, snapMode }));
    },
    [history],
  );

  const setPreviewResolution = useCallback(
    (previewResolution: RenderQualityLevel) => {
      history.commit((prev) => ({ ...prev, previewResolution }));
    },
    [history],
  );

  // Transitions & Keyframes
  const setClipTransition = useCallback(
    (clipId: string, edge: 'in' | 'out', config: ClipTransitionConfig) => {
      updateClip(clipId, (c) =>
        edge === 'in' ? { ...c, transitionIn: config } : { ...c, transitionOut: config },
      );
    },
    [updateClip],
  );

  const upsertKeyframe = useCallback(
    (
      clipId: string,
      property: KeyframeProperty,
      localTimeSec: number,
      value: number,
      interpolation: KeyframeInterpolation = 'linear',
    ) => {
      updateClip(clipId, (c) =>
        upsertClipKeyframe(c, property, localTimeSec, value, interpolation),
      );
    },
    [updateClip],
  );

  const removeKeyframe = useCallback(
    (clipId: string, property: KeyframeProperty, keyframeId: string) => {
      updateClip(clipId, (c) => deleteClipKeyframe(c, property, keyframeId));
    },
    [updateClip],
  );

  const moveKeyframe = useCallback(
    (clipId: string, property: KeyframeProperty, keyframeId: string, nextLocalTimeSec: number) => {
      updateClip(clipId, (c) => moveClipKeyframe(c, property, keyframeId, nextLocalTimeSec));
    },
    [updateClip],
  );

  const duplicateKeyframe = useCallback(
    (clipId: string, property: KeyframeProperty, keyframeId: string) => {
      updateClip(clipId, (c) => duplicateClipKeyframe(c, property, keyframeId, 0.5));
    },
    [updateClip],
  );

  const toggleKeyframeTrack = useCallback(
    (clipId: string, property: KeyframeProperty, enabled: boolean) => {
      updateClip(clipId, (c) => toggleClipKeyframeTrackEnabled(c, property, enabled));
    },
    [updateClip],
  );

  // Real Demo Test Composition
  const loadDemoTestComposition = useCallback(() => {
    pause();
    const { timeline: demoTimeline, generatedSubtitles } = buildDemoTestComposition({
      audioFileName: options.audioTrack?.fileName ?? null,
      audioDurationSec: options.audioTrack?.durationSec ?? 0,
      existingSubtitles: options.subtitles,
    });
    if (generatedSubtitles) {
      options.onReplaceSubtitles(generatedSubtitles, 'composicion_prueba.srt');
    }
    history.commit(() => demoTimeline);
    setPlayheadSec(0);
    playheadRef.current = 0;
    setSelectedClipIds(demoTimeline.clips[0] ? [demoTimeline.clips[0].id] : []);
  }, [history, options, pause]);

  const restoreProjectTimeline = useCallback(
    (raw?: Partial<TimelineProjectData> | null) => {
      pause();
      const normalized = normalizeTimelineData(raw);
      history.reset(normalized);
      setPlayheadSec(0);
      playheadRef.current = 0;
      setSelectedClipIds([]);
    },
    [history, pause],
  );

  const resetTimeline = useCallback(() => {
    pause();
    history.reset(createEmptyTimelineData());
    setPlayheadSec(0);
    playheadRef.current = 0;
    setSelectedClipIds([]);
    setCopiedClips([]);
  }, [history, pause]);

  // Zoom controls (purely visual — never mutates real clip timestamps!)
  const setZoomPxPerSec = useCallback((nextPx: number) => {
    const clamped = Math.max(12, Math.min(200, Math.round(nextPx)));
    setPxPerSec(clamped);
  }, []);
  const zoomIn = useCallback(() => setPxPerSec((z) => Math.min(200, Math.round(z * 1.28))), []);
  const zoomOut = useCallback(() => setPxPerSec((z) => Math.max(12, Math.round(z / 1.28))), []);
  const setVideoEndSec = useCallback(
    (rawSec: number | null) => {
      if (rawSec === null) {
        history.commit((prev) => setTimelineVideoEnd(prev, null));
        return null;
      }
      const cur = timelineRef.current;
      const snap = computeSnappedTime(rawSec, {
        snapEnabled: cur.snapEnabled,
        snapMode: cur.snapMode,
        playheadSec: playheadRef.current,
        beatMarkersSec: cur.beatMarkersSec,
        otherClips: cur.clips,
      });
      const finalSec = Math.max(0.5, Math.round(snap.snappedTimeSec * 1000) / 1000);
      history.commit((prev) => setTimelineVideoEnd(prev, finalSec));
      if (playheadRef.current > finalSec) {
        playheadRef.current = finalSec;
        setPlayheadSec(finalSec);
      }
      return finalSec;
    },
    [history],
  );

  const setVideoEndSecTransient = useCallback(
    (rawSec: number) => {
      const cur = timelineRef.current;
      const snap = computeSnappedTime(rawSec, {
        snapEnabled: cur.snapEnabled,
        snapMode: cur.snapMode,
        playheadSec: playheadRef.current,
        beatMarkersSec: cur.beatMarkersSec,
        otherClips: cur.clips,
      });
      const finalSec = Math.max(0.5, Math.round(snap.snappedTimeSec * 1000) / 1000);
      history.updateGesture((prev) => setTimelineVideoEnd(prev, finalSec));
    },
    [history],
  );

  const fitZoomToWidth = useCallback(
    (containerWidthPx: number) => {
      const avail = Math.max(260, containerWidthPx - 40);
      const fitted = Math.max(12, Math.min(180, Math.floor(avail / Math.max(10, canvasDurationSec))));
      setPxPerSec(fitted);
    },
    [canvasDurationSec],
  );

  const selectedClips = useMemo(() => {
    const idSet = new Set(selectedClipIds);
    return timeline.clips.filter((c) => idSet.has(c.id));
  }, [selectedClipIds, timeline.clips]);

  const primarySelectedClip = selectedClips[0] ?? null;

  return {
    timeline,
    effectiveDurationSec,
    canvasDurationSec,
    playheadSec,
    isPlaying,
    selectedClipIds,
    setSelectedClipIds,
    selectedClips,
    primarySelectedClip,
    activeTrackId,
    setActiveTrackId,
    hasCopiedClips: copiedClips.length > 0,
    pxPerSec,
    setPxPerSec: setZoomPxPerSec,
    zoomIn,
    zoomOut,
    fitZoomToWidth,
    autoAdaptNewClipsToAudio,
    setAutoAdaptNewClipsToAudio,
    waveform,
    evaluatedFrame,
    canUndo: history.canUndo,
    canRedo: history.canRedo,
    undo: history.undo,
    redo: history.redo,
    play,
    pause,
    togglePlayPause,
    stop,
    seek,
    stepFrame,
    jumpToStart,
    jumpToEnd,
    jumpToAdjacentClip,
    addTrack,
    updateTrack,
    reorderTrack,
    duplicateTrack,
    deleteTrack,
    addAudioResourceToTimeline,
    addSceneResourceToTimeline,
    addCharacterResourceToTimeline,
    syncSubtitlesToTimeline,
    addSingleSubtitleBlockToTimeline,
    addEffectResourceToTimeline,
    addOverlayResourceToTimeline,
    updateClip,
    beginClipGesture,
    moveSelectedClipsTransient,
    trimClipTransient,
    endClipGesture,
    splitAtPlayhead,
    copySelectedClips,
    pasteCopiedClips,
    duplicateSelectedClips,
    deleteSelectedClips,
    alignSelectedStart,
    alignSelectedEnd,
    distributeSelected,
    shiftSelectedClips,
    selectAllInActiveTrack,
    fitDurationToAudio,
    setVideoEndSec,
    setVideoEndSecTransient,
    adaptClipsToAudio,
    adaptSingleClipToAudio,
    setSnapEnabled,
    setSnapMode,
    setPreviewResolution,
    setClipTransition,
    upsertKeyframe,
    removeKeyframe,
    moveKeyframe,
    duplicateKeyframe,
    toggleKeyframeTrack,
    loadDemoTestComposition,
    restoreProjectTimeline,
    resetTimeline,
  };
}
