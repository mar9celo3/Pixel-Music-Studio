/**
 * TimelineSnapEngine — Pure magnetic snapping, alignment, and distribution algorithms
 * for Studio Timeline clips and playhead.
 */

import type { TimelineClip, TimelineSnapMode } from '../types/timeline';

export interface SnapContext {
  snapEnabled: boolean;
  snapMode: TimelineSnapMode;
  playheadSec: number;
  beatMarkersSec: number[];
  otherClips: TimelineClip[];
  /** Threshold in seconds within which magnetic edges snap */
  thresholdSec?: number;
}

export interface SnapResult {
  snappedTimeSec: number;
  didSnap: boolean;
  snapSource: 'grid' | 'beat' | 'clip-edge' | 'playhead' | 'none';
}

function roundMs(sec: number): number {
  return Math.round(Math.max(0, sec) * 1000) / 1000;
}

/**
 * Computes the magnetically snapped timeline position in seconds.
 */
export function computeSnappedTime(rawTimeSec: number, ctx: SnapContext): SnapResult {
  const safeRaw = Math.max(0, rawTimeSec);
  if (!ctx.snapEnabled) {
    return { snappedTimeSec: roundMs(safeRaw), didSnap: false, snapSource: 'none' };
  }

  const threshold = ctx.thresholdSec ?? 0.22;

  // Candidate magnetic targets (playhead + other clip edges always assist in clips/beats mode and near edges)
  let bestDist = Infinity;
  let bestTarget = safeRaw;
  let bestSource: SnapResult['snapSource'] = 'none';

  const consider = (target: number, source: SnapResult['snapSource'], maxDist: number) => {
    const dist = Math.abs(safeRaw - target);
    if (dist <= maxDist && dist < bestDist) {
      bestDist = dist;
      bestTarget = target;
      bestSource = source;
    }
  };

  // Playhead snap
  consider(ctx.playheadSec, 'playhead', threshold * 0.85);

  if (ctx.snapMode === 'clips') {
    for (const c of ctx.otherClips) {
      consider(c.startSec, 'clip-edge', threshold);
      consider(c.endSec, 'clip-edge', threshold);
    }
    consider(0, 'grid', threshold);
  } else if (ctx.snapMode === 'beats') {
    for (const beat of ctx.beatMarkersSec) {
      consider(beat, 'beat', threshold);
    }
    // Also snap to clip edges softly
    for (const c of ctx.otherClips) {
      consider(c.startSec, 'clip-edge', threshold * 0.7);
      consider(c.endSec, 'clip-edge', threshold * 0.7);
    }
    if (ctx.beatMarkersSec.length === 0) {
      // Fallback 0.5s beat grid when no audio beats are detected
      const nearest = Math.round(safeRaw / 0.5) * 0.5;
      consider(nearest, 'beat', threshold);
    }
  } else {
    const step = ctx.snapMode === '1s' ? 1 : ctx.snapMode === '0.5s' ? 0.5 : 0.25;
    const gridTarget = Math.round(safeRaw / step) * step;
    consider(gridTarget, 'grid', step * 0.51);

    // Clip edges take priority if even closer
    for (const c of ctx.otherClips) {
      consider(c.startSec, 'clip-edge', Math.min(threshold * 0.65, step * 0.35));
      consider(c.endSec, 'clip-edge', Math.min(threshold * 0.65, step * 0.35));
    }
  }

  if (bestSource !== 'none') {
    return {
      snappedTimeSec: roundMs(bestTarget),
      didSnap: true,
      snapSource: bestSource,
    };
  }

  return { snappedTimeSec: roundMs(safeRaw), didSnap: false, snapSource: 'none' };
}

/**
 * Aligns all selected clips to the earliest startSec among them.
 */
export function alignClipsToStart(clips: TimelineClip[], selectedIds: Set<string>): TimelineClip[] {
  const selected = clips.filter((c) => selectedIds.has(c.id) && !c.locked);
  if (selected.length < 2) return clips;

  const anchorStart = Math.min(...selected.map((c) => c.startSec));
  return clips.map((c) => {
    if (!selectedIds.has(c.id) || c.locked) return c;
    return {
      ...c,
      startSec: roundMs(anchorStart),
      endSec: roundMs(anchorStart + c.durationSec),
    };
  });
}

/**
 * Aligns all selected clips so they end at the latest endSec among them.
 */
export function alignClipsToEnd(clips: TimelineClip[], selectedIds: Set<string>): TimelineClip[] {
  const selected = clips.filter((c) => selectedIds.has(c.id) && !c.locked);
  if (selected.length < 2) return clips;

  const anchorEnd = Math.max(...selected.map((c) => c.endSec));
  return clips.map((c) => {
    if (!selectedIds.has(c.id) || c.locked) return c;
    const startSec = Math.max(0, roundMs(anchorEnd - c.durationSec));
    return {
      ...c,
      startSec,
      endSec: roundMs(startSec + c.durationSec),
    };
  });
}

/**
 * Distributes 3+ selected clips evenly between the first startSec and the last endSec.
 */
export function distributeClipsEvenly(
  clips: TimelineClip[],
  selectedIds: Set<string>,
): TimelineClip[] {
  const selected = clips
    .filter((c) => selectedIds.has(c.id) && !c.locked)
    .sort((a, b) => a.startSec - b.startSec);

  if (selected.length < 3) return clips;

  const firstStart = selected[0].startSec;
  const lastEnd = Math.max(...selected.map((c) => c.endSec));
  const totalClipDur = selected.reduce((acc, c) => acc + c.durationSec, 0);
  const gap = Math.max(0, (lastEnd - firstStart - totalClipDur) / (selected.length - 1));

  const nextStartById = new Map<string, number>();
  let cursor = firstStart;
  for (const c of selected) {
    nextStartById.set(c.id, roundMs(cursor));
    cursor += c.durationSec + gap;
  }

  return clips.map((c) => {
    const startSec = nextStartById.get(c.id);
    if (startSec === undefined) return c;
    return {
      ...c,
      startSec,
      endSec: roundMs(startSec + c.durationSec),
    };
  });
}

/**
 * Shifts multiple selected clips by deltaSec while preserving exact relative distances between them.
 */
export function shiftClipsPreservingGaps(
  clips: TimelineClip[],
  selectedIds: Set<string>,
  deltaSec: number,
): TimelineClip[] {
  const movable = clips.filter((c) => selectedIds.has(c.id) && !c.locked);
  if (movable.length === 0 || Math.abs(deltaSec) < 0.0001) return clips;

  const minStart = Math.min(...movable.map((c) => c.startSec));
  const clampedDelta = minStart + deltaSec < 0 ? -minStart : deltaSec;

  return clips.map((c) => {
    if (!selectedIds.has(c.id) || c.locked) return c;
    const nextStart = roundMs(c.startSec + clampedDelta);
    return {
      ...c,
      startSec: nextStart,
      endSec: roundMs(nextStart + c.durationSec),
    };
  });
}
