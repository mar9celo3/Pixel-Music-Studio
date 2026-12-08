/**
 * KeyframeEngine — Pure deterministic keyframe evaluation and editing engine.
 * Supports linear, ease-in, ease-out, ease-in-out, and constant interpolation.
 * Designed for real-time 60fps preview and deterministic Stage 6 video rendering.
 */

import type {
  ClipKeyframe,
  ClipKeyframeTrack,
  KeyframeInterpolation,
  KeyframeProperty,
  TimelineClip,
} from '../types/timeline';

export function generateKeyframeId(): string {
  return `kf_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

export function applyEasing(t: number, interpolation: KeyframeInterpolation): number {
  const clamped = Math.max(0, Math.min(1, t));
  switch (interpolation) {
    case 'constant':
      return clamped >= 1 ? 1 : 0;
    case 'ease-in':
      return clamped * clamped;
    case 'ease-out':
      return 1 - (1 - clamped) * (1 - clamped);
    case 'ease-in-out':
      return clamped < 0.5
        ? 2 * clamped * clamped
        : 1 - Math.pow(-2 * clamped + 2, 2) / 2;
    case 'linear':
    default:
      return clamped;
  }
}

export function sortKeyframes(keyframes: ClipKeyframe[]): ClipKeyframe[] {
  return [...keyframes].sort((a, b) => a.timeSec - b.timeSec);
}

/**
 * Evaluates a single keyframe track at a given clip-local time in seconds.
 * Returns fallbackValue if the track is disabled or has no keyframes.
 */
export function evaluateKeyframeTrack(
  track: ClipKeyframeTrack | undefined,
  localTimeSec: number,
  fallbackValue: number,
): number {
  if (!track || !track.enabled || track.keyframes.length === 0) {
    return fallbackValue;
  }

  const sorted = sortKeyframes(track.keyframes);
  if (sorted.length === 1) {
    return sorted[0].value;
  }

  if (localTimeSec <= sorted[0].timeSec) {
    return sorted[0].value;
  }

  const last = sorted[sorted.length - 1];
  if (localTimeSec >= last.timeSec) {
    return last.value;
  }

  for (let i = 0; i < sorted.length - 1; i += 1) {
    const a = sorted[i];
    const b = sorted[i + 1];
    if (localTimeSec >= a.timeSec && localTimeSec <= b.timeSec) {
      const span = b.timeSec - a.timeSec;
      if (span <= 0.0001) return b.value;
      const rawT = (localTimeSec - a.timeSec) / span;
      if (a.interpolation === 'constant') {
        return localTimeSec >= b.timeSec ? b.value : a.value;
      }
      const eased = applyEasing(rawT, a.interpolation);
      return a.value + (b.value - a.value) * eased;
    }
  }

  return last.value;
}

/**
 * Evaluates a specific property on a clip at a global timeline timestamp.
 */
export function evaluateClipPropertyAtTime(
  clip: TimelineClip,
  property: KeyframeProperty,
  globalTimeSec: number,
  fallbackValue: number,
): number {
  const localTimeSec = Math.max(0, Math.min(clip.durationSec, globalTimeSec - clip.startSec));
  const track = clip.keyframes.find((t) => t.property === property);
  return evaluateKeyframeTrack(track, localTimeSec, fallbackValue);
}

/**
 * Returns the default/base value of a property from a clip's static config.
 */
export function getClipBasePropertyValue(clip: TimelineClip, property: KeyframeProperty): number {
  switch (property) {
    case 'x':
      return clip.characterConfig?.x ?? clip.overlayConfig?.x ?? 50;
    case 'y':
      return clip.characterConfig?.y ?? clip.overlayConfig?.y ?? 60;
    case 'scale':
      return clip.characterConfig?.scale ?? clip.overlayConfig?.scale ?? 1;
    case 'rotation':
      return clip.characterConfig?.rotation ?? clip.overlayConfig?.rotation ?? 0;
    case 'opacity':
      return (
        clip.characterConfig?.opacity ??
        clip.sceneConfig?.opacity ??
        clip.subtitleConfig?.opacity ??
        clip.effectConfig?.opacity ??
        clip.overlayConfig?.opacity ??
        1
      );
    case 'volume':
      return clip.audioConfig?.volume ?? 1;
    case 'effectIntensity':
      return clip.effectConfig?.intensity ?? 1;
    default:
      return 0;
  }
}

/**
 * Returns which keyframe properties are meaningful for a given clip type.
 */
export function getAnimatablePropertiesForClip(clip: TimelineClip): KeyframeProperty[] {
  switch (clip.type) {
    case 'audio':
      return ['volume'];
    case 'scene':
      return ['opacity'];
    case 'character':
      return ['x', 'y', 'scale', 'rotation', 'opacity'];
    case 'subtitle':
      return ['opacity'];
    case 'effect':
      return ['effectIntensity', 'opacity'];
    case 'overlay':
      return ['x', 'y', 'scale', 'rotation', 'opacity'];
    default:
      return ['opacity'];
  }
}

/**
 * Upserts a keyframe at localTimeSec (merging with any existing keyframe within 0.04s).
 */
export function upsertClipKeyframe(
  clip: TimelineClip,
  property: KeyframeProperty,
  localTimeSec: number,
  value: number,
  interpolation: KeyframeInterpolation = 'linear',
): TimelineClip {
  const clampedTime = Math.round(Math.max(0, Math.min(clip.durationSec, localTimeSec)) * 1000) / 1000;
  const existingTrack = clip.keyframes.find((t) => t.property === property);

  if (!existingTrack) {
    const newTrack: ClipKeyframeTrack = {
      property,
      enabled: true,
      keyframes: [
        {
          id: generateKeyframeId(),
          timeSec: clampedTime,
          value,
          interpolation,
        },
      ],
    };
    return {
      ...clip,
      keyframes: [...clip.keyframes, newTrack],
    };
  }

  const nearIndex = existingTrack.keyframes.findIndex(
    (kf) => Math.abs(kf.timeSec - clampedTime) <= 0.04,
  );

  let nextKeyframes: ClipKeyframe[];
  if (nearIndex >= 0) {
    nextKeyframes = existingTrack.keyframes.map((kf, idx) =>
      idx === nearIndex ? { ...kf, timeSec: clampedTime, value, interpolation } : kf,
    );
  } else {
    nextKeyframes = sortKeyframes([
      ...existingTrack.keyframes,
      {
        id: generateKeyframeId(),
        timeSec: clampedTime,
        value,
        interpolation,
      },
    ]);
  }

  return {
    ...clip,
    keyframes: clip.keyframes.map((t) =>
      t.property === property ? { ...t, enabled: true, keyframes: nextKeyframes } : t,
    ),
  };
}

export function deleteClipKeyframe(
  clip: TimelineClip,
  property: KeyframeProperty,
  keyframeId: string,
): TimelineClip {
  return {
    ...clip,
    keyframes: clip.keyframes
      .map((t) =>
        t.property === property
          ? { ...t, keyframes: t.keyframes.filter((kf) => kf.id !== keyframeId) }
          : t,
      )
      .filter((t) => t.keyframes.length > 0),
  };
}

export function moveClipKeyframe(
  clip: TimelineClip,
  property: KeyframeProperty,
  keyframeId: string,
  nextLocalTimeSec: number,
): TimelineClip {
  const clampedTime =
    Math.round(Math.max(0, Math.min(clip.durationSec, nextLocalTimeSec)) * 1000) / 1000;
  return {
    ...clip,
    keyframes: clip.keyframes.map((t) =>
      t.property === property
        ? {
            ...t,
            keyframes: sortKeyframes(
              t.keyframes.map((kf) =>
                kf.id === keyframeId ? { ...kf, timeSec: clampedTime } : kf,
              ),
            ),
          }
        : t,
    ),
  };
}

export function duplicateClipKeyframe(
  clip: TimelineClip,
  property: KeyframeProperty,
  keyframeId: string,
  offsetSec = 0.5,
): TimelineClip {
  const track = clip.keyframes.find((t) => t.property === property);
  if (!track) return clip;
  const source = track.keyframes.find((kf) => kf.id === keyframeId);
  if (!source) return clip;

  const targetTime = Math.min(clip.durationSec, Math.max(0, source.timeSec + offsetSec));
  return upsertClipKeyframe(clip, property, targetTime, source.value, source.interpolation);
}

export function toggleClipKeyframeTrackEnabled(
  clip: TimelineClip,
  property: KeyframeProperty,
  enabled: boolean,
): TimelineClip {
  const exists = clip.keyframes.some((t) => t.property === property);
  if (!exists) return clip;
  return {
    ...clip,
    keyframes: clip.keyframes.map((t) => (t.property === property ? { ...t, enabled } : t)),
  };
}
