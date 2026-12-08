/**
 * useTimelineHistory — Undo/Redo stack with gesture grouping so smooth 60fps drag/trim
 * operations produce a single atomic history entry.
 */

import { useCallback, useRef, useState } from 'react';
import type { TimelineProjectData } from '../types/timeline';

const MAX_HISTORY_ENTRIES = 80;

interface HistoryState {
  past: TimelineProjectData[];
  present: TimelineProjectData;
  future: TimelineProjectData[];
}

export function useTimelineHistory(
  initialData: TimelineProjectData,
  onMutated?: () => void,
) {
  const [history, setHistory] = useState<HistoryState>({
    past: [],
    present: initialData,
    future: [],
  });

  const gestureStartSnapshotRef = useRef<TimelineProjectData | null>(null);
  const onMutatedRef = useRef(onMutated);
  onMutatedRef.current = onMutated;

  const commit = useCallback(
    (updater: (prev: TimelineProjectData) => TimelineProjectData) => {
      setHistory((curr) => {
        const next = updater(curr.present);
        if (next === curr.present) return curr;
        const nextPast = [...curr.past, curr.present].slice(-MAX_HISTORY_ENTRIES);
        return {
          past: nextPast,
          present: next,
          future: [],
        };
      });
      onMutatedRef.current?.();
    },
    [],
  );

  /** Starts a continuous pointer drag/trim gesture without pushing intermediate history states. */
  const beginGesture = useCallback(() => {
    setHistory((curr) => {
      gestureStartSnapshotRef.current = curr.present;
      return curr;
    });
  }, []);

  /** Updates present state live during a drag/trim gesture. */
  const updateGesture = useCallback(
    (updater: (prev: TimelineProjectData) => TimelineProjectData) => {
      setHistory((curr) => {
        const next = updater(curr.present);
        if (next === curr.present) return curr;
        return {
          ...curr,
          present: next,
        };
      });
    },
    [],
  );

  /** Commits the entire drag/trim gesture as a single undoable step. */
  const endGesture = useCallback(() => {
    const startSnap = gestureStartSnapshotRef.current;
    gestureStartSnapshotRef.current = null;
    if (!startSnap) return;

    setHistory((curr) => {
      if (curr.present === startSnap) return curr;
      const nextPast = [...curr.past, startSnap].slice(-MAX_HISTORY_ENTRIES);
      return {
        past: nextPast,
        present: curr.present,
        future: [],
      };
    });
    onMutatedRef.current?.();
  }, []);

  const undo = useCallback((): boolean => {
    let didUndo = false;
    setHistory((curr) => {
      if (curr.past.length === 0) return curr;
      didUndo = true;
      const previous = curr.past[curr.past.length - 1];
      return {
        past: curr.past.slice(0, -1),
        present: previous,
        future: [curr.present, ...curr.future].slice(0, MAX_HISTORY_ENTRIES),
      };
    });
    if (didUndo) onMutatedRef.current?.();
    return didUndo;
  }, []);

  const redo = useCallback((): boolean => {
    let didRedo = false;
    setHistory((curr) => {
      if (curr.future.length === 0) return curr;
      didRedo = true;
      const next = curr.future[0];
      return {
        past: [...curr.past, curr.present].slice(-MAX_HISTORY_ENTRIES),
        present: next,
        future: curr.future.slice(1),
      };
    });
    if (didRedo) onMutatedRef.current?.();
    return didRedo;
  }, []);

  const reset = useCallback((data: TimelineProjectData) => {
    gestureStartSnapshotRef.current = null;
    setHistory({
      past: [],
      present: data,
      future: [],
    });
  }, []);

  return {
    present: history.present,
    canUndo: history.past.length > 0,
    canRedo: history.future.length > 0,
    undoCount: history.past.length,
    redoCount: history.future.length,
    commit,
    beginGesture,
    updateGesture,
    endGesture,
    undo,
    redo,
    reset,
  };
}
