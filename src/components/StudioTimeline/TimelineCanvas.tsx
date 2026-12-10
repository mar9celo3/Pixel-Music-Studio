import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronRight,
  CopyPlus,
  Eye,
  EyeOff,
  FileText,
  Flag,
  Image as ImageIcon,
  Layers,
  Lock,
  Maximize2,
  Music,
  Plus,
  Sparkles,
  Trash2,
  Unlock,
  Users,
  Volume2,
  VolumeX,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { formatAudioTime } from '../../services/audioService';
import { computeClipVisualLanes } from '../../services/timelineService';
import {
  TRACK_TYPE_META,
  type TimelineClip,
  type TimelineProjectData,
  type TimelineTrack,
  type TimelineTrackType,
  type WaveformData,
} from '../../types/timeline';
import { TIMELINE_DRAG_MIME, type DraggedTimelineResource } from './ResourceLibraryPanel';

interface TimelineCanvasProps {
  timeline: TimelineProjectData;
  effectiveDurationSec: number;
  canvasDurationSec: number;
  playheadSec: number;
  pxPerSec: number;
  selectedClipIds: string[];
  activeTrackId: string;
  waveform: WaveformData | null;
  scrollContainerRef: React.RefObject<HTMLDivElement | null>;
  isPickingFinalCut: boolean;
  onPickFinalCutSec: (sec: number) => void;
  onDragFinalCutSec: (sec: number) => void;
  onSeek: (sec: number) => void;
  onSelectClips: (ids: string[]) => void;
  onSelectTrack: (trackId: string) => void;
  onAddTrack: (type: TimelineTrackType) => void;
  onUpdateTrack: (trackId: string, patch: Partial<TimelineTrack>) => void;
  onReorderTrack: (trackId: string, dir: 'up' | 'down') => void;
  onDuplicateTrack: (trackId: string) => void;
  onDeleteTrack: (trackId: string) => void;
  onBeginGesture: () => void;
  onMoveClipsTransient: (
    dragClipIds: string[],
    deltaSec: number,
    initialPositions: Record<string, { startSec: number; trackId: string }>,
    targetTrackId?: string,
  ) => void;
  onTrimClipTransient: (clipId: string, edge: 'left' | 'right', rawTimeSec: number) => void;
  onEndGesture: () => void;
  onDropResourceOnTrack: (
    resource: DraggedTimelineResource,
    trackId: string,
    timeSec: number,
  ) => void;
  onSetZoomPxPerSec?: (px: number) => void;
  onZoomIn?: () => void;
  onZoomOut?: () => void;
  onFitZoom?: () => void;
}

const TRACK_ICONS: Record<TimelineTrackType, typeof Music> = {
  audio: Music,
  scene: ImageIcon,
  character: Users,
  subtitle: FileText,
  effect: Sparkles,
  overlay: Layers,
};

const RULER_HEIGHT = 28;
const TRACK_HEIGHT_EXPANDED = 54;
const TRACK_HEIGHT_COLLAPSED = 30;

function WaveformStrip({
  waveform,
  trimStartSec,
  durationSec,
  widthPx,
  muted,
}: {
  waveform: WaveformData | null;
  trimStartSec: number;
  durationSec: number;
  widthPx: number;
  muted: boolean;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const w = Math.max(24, Math.min(2400, Math.round(widthPx)));
    const h = 34;
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, w, h);
    const peaks = waveform?.peaks;
    const sourceDur = waveform?.durationSec || durationSec || 1;
    const barCount = Math.max(12, Math.floor(w / 3));
    const midY = h / 2;

    ctx.fillStyle = muted ? 'rgba(148, 163, 184, 0.35)' : 'rgba(134, 239, 172, 0.78)';
    for (let i = 0; i < barCount; i += 1) {
      const localSec = trimStartSec + (i / barCount) * durationSec;
      const ratio = sourceDur > 0 ? Math.max(0, Math.min(0.999, (localSec % sourceDur) / sourceDur)) : 0;
      const amp =
        peaks && peaks.length > 0
          ? peaks[Math.floor(ratio * peaks.length)] ?? 0.25
          : 0.2 + 0.55 * Math.abs(Math.sin(i * 0.45));
      const barH = Math.max(2, amp * (h - 6));
      const x = Math.floor((i / barCount) * w);
      ctx.fillRect(x, Math.round(midY - barH / 2), 2, Math.round(barH));
    }
  }, [durationSec, muted, trimStartSec, waveform, widthPx]);

  return (
    <canvas
      ref={canvasRef}
      data-testid="audio-clip-waveform"
      aria-hidden="true"
      className="pointer-events-none absolute inset-x-1 bottom-1 h-[34px] w-[calc(100%-8px)] opacity-90"
    />
  );
}

export function TimelineCanvas({
  timeline,
  effectiveDurationSec,
  canvasDurationSec,
  playheadSec,
  pxPerSec,
  selectedClipIds,
  activeTrackId,
  waveform,
  scrollContainerRef,
  isPickingFinalCut,
  onPickFinalCutSec,
  onDragFinalCutSec,
  onSeek,
  onSelectClips,
  onSelectTrack,
  onAddTrack,
  onUpdateTrack,
  onReorderTrack,
  onDuplicateTrack,
  onDeleteTrack,
  onBeginGesture,
  onMoveClipsTransient,
  onTrimClipTransient,
  onEndGesture,
  onDropResourceOnTrack,
  onSetZoomPxPerSec,
  onZoomIn,
  onZoomOut,
  onFitZoom,
}: TimelineCanvasProps) {
  const [renamingTrackId, setRenamingTrackId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [addTrackMenuOpen, setAddTrackMenuOpen] = useState(false);
  const [dragOverTrackId, setDragOverTrackId] = useState<string | null>(null);
  const [hoverFinalCutSec, setHoverFinalCutSec] = useState<number | null>(null);
  const [marqueeBox, setMarqueeBox] = useState<{
    startX: number;
    startY: number;
    curX: number;
    curY: number;
  } | null>(null);

  const lanesContainerRef = useRef<HTMLDivElement | null>(null);
  const headersScrollRef = useRef<HTMLDivElement | null>(null);
  const syncingScrollRef = useRef<'headers' | 'lanes' | null>(null);
  const selectedSet = useMemo(() => new Set(selectedClipIds), [selectedClipIds]);
  const sortedTracks = useMemo(
    () => [...timeline.tracks].sort((a, b) => a.order - b.order),
    [timeline.tracks],
  );

  // Precompute per-track clips, sub-lane stacking fallback, dynamic heights, and level metadata
  const trackLayoutById = useMemo(() => {
    const clipsByTrack = new Map<string, TimelineClip[]>();
    for (const clip of timeline.clips) {
      const list = clipsByTrack.get(clip.trackId);
      if (list) list.push(clip);
      else clipsByTrack.set(clip.trackId, [clip]);
    }

    const lastIndexByType = new Map<TimelineTrackType, number>();
    sortedTracks.forEach((track, idx) => {
      lastIndexByType.set(track.type, idx);
    });

    const runningCountByType = new Map<TimelineTrackType, number>();
    const map = new Map<
      string,
      {
        clips: TimelineClip[];
        laneByClipId: Record<string, number>;
        laneCount: number;
        heightPx: number;
        levelNumber: number;
        isLastOfType: boolean;
      }
    >();

    sortedTracks.forEach((track, idx) => {
      const nextCount = (runningCountByType.get(track.type) ?? 0) + 1;
      runningCountByType.set(track.type, nextCount);
      const trackClips = clipsByTrack.get(track.id) ?? [];
      const { laneByClipId, laneCount } = computeClipVisualLanes(trackClips);
      const heightPx = track.collapsed
        ? TRACK_HEIGHT_COLLAPSED
        : laneCount > 1
          ? laneCount * 36 + 10
          : TRACK_HEIGHT_EXPANDED;
      map.set(track.id, {
        clips: trackClips,
        laneByClipId,
        laneCount,
        heightPx,
        levelNumber: nextCount,
        isLastOfType: lastIndexByType.get(track.type) === idx,
      });
    });

    return map;
  }, [sortedTracks, timeline.clips]);

  const handleHeadersScroll = useCallback(() => {
    if (syncingScrollRef.current === 'lanes') return;
    const headersEl = headersScrollRef.current;
    const lanesEl = scrollContainerRef.current;
    if (!headersEl || !lanesEl) return;
    syncingScrollRef.current = 'headers';
    const maxLanesTop = Math.max(0, lanesEl.scrollHeight - lanesEl.clientHeight);
    lanesEl.scrollTop = Math.min(headersEl.scrollTop, maxLanesTop);
    requestAnimationFrame(() => {
      if (syncingScrollRef.current === 'headers') syncingScrollRef.current = null;
    });
  }, [scrollContainerRef]);

  const handleLanesScroll = useCallback(() => {
    if (syncingScrollRef.current === 'headers') return;
    const headersEl = headersScrollRef.current;
    const lanesEl = scrollContainerRef.current;
    if (!headersEl || !lanesEl) return;
    syncingScrollRef.current = 'lanes';
    headersEl.scrollTop = lanesEl.scrollTop;
    requestAnimationFrame(() => {
      if (syncingScrollRef.current === 'lanes') syncingScrollRef.current = null;
    });
  }, [scrollContainerRef]);

  const spanSec = Math.max(canvasDurationSec, effectiveDurationSec);
  const totalWidthPx = Math.max(640, Math.ceil(spanSec * pxPerSec) + 80);
  const videoEndSec =
    typeof timeline.videoEndSec === 'number' && Number.isFinite(timeline.videoEndSec)
      ? timeline.videoEndSec
      : null;

  // Compute smart ruler tick step based on pxPerSec
  const majorTickSec = pxPerSec >= 90 ? 1 : pxPerSec >= 40 ? 2 : pxPerSec >= 22 ? 5 : 10;
  const ticks = useMemo(() => {
    const arr: number[] = [];
    for (let s = 0; s <= spanSec; s += majorTickSec) {
      arr.push(s);
    }
    return arr;
  }, [spanSec, majorTickSec]);

  const xToTimeSec = useCallback(
    (clientX: number) => {
      const container = lanesContainerRef.current;
      if (!container) return 0;
      const rect = container.getBoundingClientRect();
      const relX = Math.max(0, clientX - rect.left);
      return Math.max(0, Math.min(spanSec, relX / pxPerSec));
    },
    [spanSec, pxPerSec],
  );

  // Ruler scrubbing (click + drag) or direct Final Cut placement when in picking mode
  const handleRulerPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (isPickingFinalCut) {
      e.stopPropagation();
      onPickFinalCutSec(Math.max(0.5, xToTimeSec(e.clientX)));
      setHoverFinalCutSec(null);
      return;
    }
    onSeek(xToTimeSec(e.clientX));
    const onMove = (mv: PointerEvent) => onSeek(xToTimeSec(mv.clientX));
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  // Dragging the active Final Cut handle on the ruler
  const handleFinalCutHandlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    onBeginGesture();
    const onMove = (mv: PointerEvent) => {
      onDragFinalCutSec(Math.max(0.5, xToTimeSec(mv.clientX)));
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      onEndGesture();
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  // Clip drag-move (single or multi-select)
  const handleClipPointerDown = (
    e: React.PointerEvent<HTMLDivElement>,
    clip: TimelineClip,
    track: TimelineTrack,
  ) => {
    e.stopPropagation();
    onSelectTrack(track.id);

    const isMultiKey = e.ctrlKey || e.metaKey || e.shiftKey;
    let nextSelected: string[];
    if (isMultiKey) {
      if (selectedSet.has(clip.id)) {
        nextSelected = selectedClipIds.filter((id) => id !== clip.id);
      } else {
        nextSelected = [...selectedClipIds, clip.id];
      }
      onSelectClips(nextSelected);
    } else if (!selectedSet.has(clip.id)) {
      nextSelected = [clip.id];
      onSelectClips(nextSelected);
    } else {
      nextSelected = selectedClipIds;
    }

    if (clip.locked || track.locked) return;

    const dragIds = nextSelected.includes(clip.id) ? nextSelected : [clip.id];
    const startClientX = e.clientX;
    const initialPositions: Record<string, { startSec: number; trackId: string }> = {};
    for (const c of timeline.clips) {
      if (dragIds.includes(c.id)) {
        initialPositions[c.id] = { startSec: c.startSec, trackId: c.trackId };
      }
    }

    let moved = false;
    onBeginGesture();

    const onMove = (mv: PointerEvent) => {
      const dxPx = mv.clientX - startClientX;
      if (!moved && Math.abs(dxPx) < 3) return;
      moved = true;
      const deltaSec = dxPx / pxPerSec;

      // Detect hovered track lane under pointer
      const elUnder = document.elementFromPoint(mv.clientX, mv.clientY);
      const trackLane = elUnder?.closest('[data-timeline-track-id]') as HTMLElement | null;
      const hoveredTrackId = trackLane?.dataset.timelineTrackId;

      onMoveClipsTransient(dragIds, deltaSec, initialPositions, hoveredTrackId);
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      onEndGesture();
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  // Clip edge trim handle (left or right)
  const handleTrimPointerDown = (
    e: React.PointerEvent<HTMLDivElement>,
    clip: TimelineClip,
    track: TimelineTrack,
    edge: 'left' | 'right',
  ) => {
    e.stopPropagation();
    if (clip.locked || track.locked) return;
    onSelectClips([clip.id]);
    onSelectTrack(track.id);
    onBeginGesture();

    const onMove = (mv: PointerEvent) => {
      onTrimClipTransient(clip.id, edge, xToTimeSec(mv.clientX));
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      onEndGesture();
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  // Marquee multi-select on empty lane background (or direct Final Cut click when picking)
  const handleLanesBackgroundPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (isPickingFinalCut) {
      e.preventDefault();
      e.stopPropagation();
      onPickFinalCutSec(Math.max(0.5, xToTimeSec(e.clientX)));
      setHoverFinalCutSec(null);
      return;
    }
    if ((e.target as HTMLElement).closest('[data-clip-id]')) return;
    const container = lanesContainerRef.current;
    if (!container) return;
    const rect = container.getBoundingClientRect();
    const startX = e.clientX - rect.left;
    const startY = e.clientY - rect.top;

    if (!e.ctrlKey && !e.metaKey) {
      onSelectClips([]);
    }

    const onMove = (mv: PointerEvent) => {
      const curX = mv.clientX - rect.left;
      const curY = mv.clientY - rect.top;
      setMarqueeBox({ startX, startY, curX, curY });

      const minX = Math.min(startX, curX);
      const maxX = Math.max(startX, curX);
      const minY = Math.min(startY, curY);
      const maxY = Math.max(startY, curY);

      if (maxX - minX < 5 && maxY - minY < 5) return;

      // Compute track vertical offsets to match marquee Y bounds
      let yCursor = RULER_HEIGHT;
      const hitIds: string[] = [];
      for (const track of sortedTracks) {
        const layout = trackLayoutById.get(track.id);
        const h = layout?.heightPx ?? (track.collapsed ? TRACK_HEIGHT_COLLAPSED : TRACK_HEIGHT_EXPANDED);
        const laneTop = yCursor;
        const laneBot = yCursor + h;
        yCursor = laneBot;
        if (laneBot < minY || laneTop > maxY) continue;
        for (const c of layout?.clips ?? []) {
          const cx1 = c.startSec * pxPerSec;
          const cx2 = c.endSec * pxPerSec;
          if (cx2 >= minX && cx1 <= maxX) {
            hitIds.push(c.id);
          }
        }
      }
      onSelectClips(hitIds);
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      setMarqueeBox(null);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  return (
    <section
      data-testid="studio-timeline-canvas"
      className="flex flex-col overflow-hidden rounded-lg border border-[#233048] bg-[#0b101d]"
    >
      <div className="flex min-h-[320px] max-h-[480px] overflow-hidden">
        {/* LEFT COLUMN: Track Headers */}
        <div className="flex w-[154px] shrink-0 flex-col border-r border-[#233048] bg-[#0d1321] sm:w-[228px]">
          {/* Ruler corner header */}
          <div
            style={{ height: `${RULER_HEIGHT}px` }}
            className="flex items-center justify-between border-b border-[#233048] px-2 text-[10px] font-semibold uppercase tracking-wide text-[#8ea1be]"
          >
            <span>Pistas ({sortedTracks.length})</span>
            <div className="relative">
              <button
                type="button"
                onClick={() => setAddTrackMenuOpen((o) => !o)}
                data-testid="timeline-add-track-btn"
                title="Agregar nueva pista"
                className="inline-flex items-center gap-0.5 rounded border border-[#233048] bg-[#111827] px-1.5 py-0.5 text-[10px] text-[#7dd3fc] hover:border-[#38bdf8]"
              >
                <Plus className="h-3 w-3" />
                <span className="hidden sm:inline">Pista</span>
              </button>
              {addTrackMenuOpen && (
                <div className="absolute top-full right-0 z-40 mt-1 w-40 rounded border border-[#2d3e5e] bg-[#0f172a] p-1 shadow-xl">
                  {(Object.keys(TRACK_TYPE_META) as TimelineTrackType[]).map((type) => (
                    <button
                      key={type}
                      type="button"
                      onClick={() => {
                        onAddTrack(type);
                        setAddTrackMenuOpen(false);
                      }}
                      data-testid={`add-track-option-${type}`}
                      className="flex w-full items-center gap-2 rounded px-2 py-1 text-left text-[11px] text-[#e2e8f0] hover:bg-[#1e293b]"
                    >
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{ backgroundColor: TRACK_TYPE_META[type].color }}
                      />
                      <span>{TRACK_TYPE_META[type].label}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Track Headers List */}
          <div
            ref={headersScrollRef}
            onScroll={handleHeadersScroll}
            className="flex-1 overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            {sortedTracks.map((track, idx) => {
              const Icon = TRACK_ICONS[track.type];
              const isActive = activeTrackId === track.id;
              const layout = trackLayoutById.get(track.id);
              const trackClips = layout?.clips ?? [];
              const trackMaxEnd = trackClips.reduce((acc, c) => Math.max(acc, c.endSec), 0);
              const h = layout?.heightPx ?? (track.collapsed ? TRACK_HEIGHT_COLLAPSED : TRACK_HEIGHT_EXPANDED);
              const supportsLevels = track.type === 'character' || track.type === 'effect';
              const isLastOfLevelGroup = supportsLevels && Boolean(layout?.isLastOfType);

              return (
                <div
                  key={track.id}
                  onClick={() => onSelectTrack(track.id)}
                  data-testid={`track-header-${track.id}`}
                  data-track-type={track.type}
                  style={{ height: `${h}px` }}
                  className={`group flex flex-col justify-center border-b border-[#1a2438] px-2 transition-colors ${
                    isActive ? 'bg-[#152036]' : 'bg-[#0d1321] hover:bg-[#11192b]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <div className="flex items-center gap-1 min-w-0">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onUpdateTrack(track.id, { collapsed: !track.collapsed });
                        }}
                        className="text-[#64748b] hover:text-[#cbd5e1]"
                        aria-label={track.collapsed ? 'Expandir pista' : 'Colapsar pista'}
                      >
                        {track.collapsed ? (
                          <ChevronRight className="h-3 w-3" />
                        ) : (
                          <ChevronDown className="h-3 w-3" />
                        )}
                      </button>
                      <span
                        className="h-2.5 w-1 shrink-0 rounded-full"
                        style={{ backgroundColor: track.color }}
                      />
                      <Icon
                        className="hidden h-3 w-3 shrink-0 sm:inline-block"
                        style={{ color: track.color }}
                      />
                      {renamingTrackId === track.id ? (
                        <input
                          type="text"
                          value={renameDraft}
                          autoFocus
                          onChange={(e) => setRenameDraft(e.target.value)}
                          onBlur={() => {
                            if (renameDraft.trim()) {
                              onUpdateTrack(track.id, { name: renameDraft.trim() });
                            }
                            setRenamingTrackId(null);
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              if (renameDraft.trim()) {
                                onUpdateTrack(track.id, { name: renameDraft.trim() });
                              }
                              setRenamingTrackId(null);
                            } else if (e.key === 'Escape') {
                              setRenamingTrackId(null);
                            }
                          }}
                          className="w-24 rounded border border-[#38bdf8] bg-[#0b101d] px-1 text-[10px] text-[#eef3fb]"
                        />
                      ) : (
                        <span
                          onDoubleClick={() => {
                            setRenamingTrackId(track.id);
                            setRenameDraft(track.name);
                          }}
                          title="Doble clic para renombrar pista"
                          className="truncate text-[10px] font-semibold text-[#e2e8f0]"
                        >
                          {track.name}
                        </span>
                      )}
                    </div>

                    {/* Quick controls: Visible, Lock, Mute */}
                    <div className="flex items-center gap-0.5 shrink-0">
                      {track.type === 'audio' && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onUpdateTrack(track.id, { muted: !track.muted });
                          }}
                          title={track.muted ? 'Activar sonido de pista' : 'Silenciar pista'}
                          data-testid={`track-mute-${track.id}`}
                          className={`rounded p-0.5 ${
                            track.muted ? 'text-[#f87171]' : 'text-[#86efac] hover:bg-[#1e2c45]'
                          }`}
                        >
                          {track.muted ? (
                            <VolumeX className="h-3 w-3" />
                          ) : (
                            <Volume2 className="h-3 w-3" />
                          )}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onUpdateTrack(track.id, { visible: !track.visible });
                        }}
                        title={track.visible ? 'Ocultar pista' : 'Mostrar pista'}
                        data-testid={`track-visible-${track.id}`}
                        className={`rounded p-0.5 ${
                          track.visible ? 'text-[#9fb0cb] hover:bg-[#1e2c45]' : 'text-[#f87171]'
                        }`}
                      >
                        {track.visible ? (
                          <Eye className="h-3 w-3" />
                        ) : (
                          <EyeOff className="h-3 w-3" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onUpdateTrack(track.id, { locked: !track.locked });
                        }}
                        title={track.locked ? 'Desbloquear pista' : 'Bloquear pista'}
                        data-testid={`track-lock-${track.id}`}
                        className={`rounded p-0.5 ${
                          track.locked ? 'text-[#fbbf24]' : 'text-[#9fb0cb] hover:bg-[#1e2c45]'
                        }`}
                      >
                        {track.locked ? (
                          <Lock className="h-3 w-3" />
                        ) : (
                          <Unlock className="h-3 w-3" />
                        )}
                      </button>
                    </div>
                  </div>

                  {/* Secondary track row (volume / duration / reorder / duplicate / delete) */}
                  {!track.collapsed && (
                    <div className="mt-1 flex items-center justify-between gap-1 text-[9px] text-[#64748b]">
                      {track.type === 'audio' ? (
                        <input
                          type="range"
                          min="0"
                          max="1"
                          step="0.05"
                          value={track.volume}
                          aria-label={`Volumen de pista ${track.name}`}
                          onClick={(e) => e.stopPropagation()}
                          onChange={(e) =>
                            onUpdateTrack(track.id, { volume: Number(e.target.value) })
                          }
                          className="h-1 w-16 accent-[#22c55e]"
                        />
                      ) : (
                        <span className="font-mono-tabular">
                          {trackClips.length} clip{trackClips.length === 1 ? '' : 's'}
                          {trackMaxEnd > 0 ? ` · ${trackMaxEnd.toFixed(1)}s` : ''}
                        </span>
                      )}

                      <div className="flex items-center gap-0.5">
                        {isLastOfLevelGroup && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onAddTrack(track.type);
                            }}
                            data-testid={`add-level-${track.type}`}
                            aria-label={
                              track.type === 'character'
                                ? 'Agregar nivel de personajes'
                                : 'Agregar nivel de efectos visuales'
                            }
                            title={
                              track.type === 'character'
                                ? 'Agregar un nuevo nivel para otro personaje'
                                : 'Agregar un nuevo nivel para otro efecto visual'
                            }
                            className="mr-0.5 inline-flex items-center gap-0.5 rounded border border-[#2b3c5c] bg-[#111b30] px-1.5 py-0.5 text-[9px] font-semibold text-[#7dd3fc] hover:border-[#38bdf8] hover:bg-[#182847] hover:text-[#f8fafc]"
                          >
                            <Plus className="h-2.5 w-2.5" aria-hidden="true" />
                            <span>Nivel</span>
                          </button>
                        )}
                        <div className="hidden items-center gap-0.5 sm:flex">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={(e) => {
                              e.stopPropagation();
                              onReorderTrack(track.id, 'up');
                            }}
                            title="Subir pista"
                            className="rounded p-0.5 hover:bg-[#1e2c45] hover:text-[#cbd5e1] disabled:opacity-30"
                          >
                            <ArrowUp className="h-2.5 w-2.5" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === sortedTracks.length - 1}
                            onClick={(e) => {
                              e.stopPropagation();
                              onReorderTrack(track.id, 'down');
                            }}
                            title="Bajar pista"
                            className="rounded p-0.5 hover:bg-[#1e2c45] hover:text-[#cbd5e1] disabled:opacity-30"
                          >
                            <ArrowDown className="h-2.5 w-2.5" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onDuplicateTrack(track.id);
                            }}
                            title="Duplicar pista"
                            className="rounded p-0.5 hover:bg-[#1e2c45] hover:text-[#cbd5e1]"
                          >
                            <CopyPlus className="h-2.5 w-2.5" />
                          </button>
                          {sortedTracks.length > 1 && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onDeleteTrack(track.id);
                              }}
                              title="Eliminar pista"
                              className="rounded p-0.5 hover:bg-[#3b151a] hover:text-[#f87171]"
                            >
                              <Trash2 className="h-2.5 w-2.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
            {/* Spacer to match horizontal scrollbar height on the right lanes pane */}
            <div className="h-4 shrink-0" aria-hidden="true" />
          </div>
        </div>

        {/* RIGHT SCROLLABLE AREA: Time Ruler + Multi-Track Lanes + Playhead */}
        <div
          ref={scrollContainerRef}
          onScroll={handleLanesScroll}
          onWheel={(e) => {
            if ((e.ctrlKey || e.metaKey) && onSetZoomPxPerSec) {
              e.preventDefault();
              const factor = e.deltaY < 0 ? 1.14 : 1 / 1.14;
              onSetZoomPxPerSec(pxPerSec * factor);
            }
          }}
          className="relative flex-1 overflow-auto bg-[#080d18]"
        >
          <div
            ref={lanesContainerRef}
            style={{ width: `${totalWidthPx}px` }}
            onPointerDownCapture={(e) => {
              if (!isPickingFinalCut) return;
              e.preventDefault();
              e.stopPropagation();
              onPickFinalCutSec(Math.max(0.5, xToTimeSec(e.clientX)));
              setHoverFinalCutSec(null);
            }}
            onPointerMove={(e) => {
              if (!isPickingFinalCut) return;
              setHoverFinalCutSec(Math.max(0.5, xToTimeSec(e.clientX)));
            }}
            onPointerLeave={() => {
              if (hoverFinalCutSec !== null) setHoverFinalCutSec(null);
            }}
            onPointerDown={handleLanesBackgroundPointerDown}
            className={`relative min-h-full select-none ${
              isPickingFinalCut ? 'cursor-crosshair' : ''
            }`}
          >
            {/* STICKY TIME RULER */}
            <div
              onPointerDown={handleRulerPointerDown}
              data-testid="timeline-ruler"
              style={{ height: `${RULER_HEIGHT}px` }}
              className={`sticky top-0 z-30 border-b border-[#233048] bg-[#0e1526] ${
                isPickingFinalCut ? 'cursor-crosshair ring-1 ring-inset ring-[#fb923c]/60' : 'cursor-ew-resize'
              }`}
            >
              {ticks.map((sec) => (
                <div
                  key={sec}
                  style={{ left: `${sec * pxPerSec}px` }}
                  className="pointer-events-none absolute top-0 bottom-0 border-l border-[#293855]"
                >
                  <span className="ml-1 font-mono-tabular text-[10px] text-[#8ea1be]">
                    {formatAudioTime(sec)}
                  </span>
                </div>
              ))}

              {/* Beat marker dots */}
              {timeline.beatMarkersSec.map((beatSec, idx) => (
                <span
                  key={`${beatSec}-${idx}`}
                  style={{ left: `${beatSec * pxPerSec}px` }}
                  className="pointer-events-none absolute bottom-0 h-1.5 w-0.5 bg-[#f59e0b]/60"
                />
              ))}
            </div>

            {/* TRACK LANES */}
            {sortedTracks.map((track) => {
              const layout = trackLayoutById.get(track.id);
              const trackClips = layout?.clips ?? [];
              const laneCount = layout?.laneCount ?? 1;
              const laneByClipId = layout?.laneByClipId ?? {};
              const h = layout?.heightPx ?? (track.collapsed ? TRACK_HEIGHT_COLLAPSED : TRACK_HEIGHT_EXPANDED);
              const isDropTarget = dragOverTrackId === track.id;
              const isMultiLane = laneCount > 1 && !track.collapsed;

              return (
                <div
                  key={track.id}
                  data-timeline-track-id={track.id}
                  data-track-type={track.type}
                  data-testid={`timeline-lane-${track.id}`}
                  onDragOver={(e) => {
                    if (track.locked) return;
                    e.preventDefault();
                    e.dataTransfer.dropEffect = 'copy';
                    setDragOverTrackId(track.id);
                  }}
                  onDragLeave={() => {
                    if (dragOverTrackId === track.id) setDragOverTrackId(null);
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragOverTrackId(null);
                    if (track.locked) return;
                    const raw = e.dataTransfer.getData(TIMELINE_DRAG_MIME);
                    if (!raw) return;
                    try {
                      const resource = JSON.parse(raw) as DraggedTimelineResource;
                      onDropResourceOnTrack(resource, track.id, xToTimeSec(e.clientX));
                    } catch {
                      // Ignore malformed drops
                    }
                  }}
                  style={{
                    height: `${h}px`,
                    backgroundImage: `repeating-linear-gradient(90deg, rgba(35,48,72,0.22) 0 1px, transparent 1px ${majorTickSec * pxPerSec}px)`,
                  }}
                  className={`relative border-b border-[#162033] transition-colors ${
                    !track.visible
                      ? 'opacity-40'
                      : isDropTarget
                        ? 'bg-[#172742]/70'
                        : activeTrackId === track.id
                          ? 'bg-[#0e1629]/60'
                          : 'bg-[#080d18]'
                  }`}
                >
                  {trackClips.length === 0 &&
                    !track.collapsed &&
                    (track.type === 'character' || track.type === 'effect') && (
                      <div className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-[10px] text-[#334155]">
                        Nivel {layout?.levelNumber ?? 1} libre · arrastra o agrega un{' '}
                        {track.type === 'character' ? 'personaje' : 'efecto visual'}
                      </div>
                    )}

                  {trackClips.map((clip) => {
                    const leftPx = clip.startSec * pxPerSec;
                    const widthPx = Math.max(18, clip.durationSec * pxPerSec);
                    const isSelected = selectedSet.has(clip.id);
                    const meta = TRACK_TYPE_META[clip.type];
                    const laneIdx = laneByClipId[clip.id] ?? 0;
                    const hasTransitionIn =
                      clip.transitionIn && clip.transitionIn.type !== 'cut';
                    const hasTransitionOut =
                      clip.transitionOut && clip.transitionOut.type !== 'cut';
                    const allKeyframes = clip.keyframes.flatMap((kTrack) =>
                      kTrack.enabled ? kTrack.keyframes : [],
                    );

                    return (
                      <div
                        key={clip.id}
                        data-clip-id={clip.id}
                        data-clip-type={clip.type}
                        data-clip-track-id={track.id}
                        data-testid={`timeline-clip-${clip.id}`}
                        onPointerDown={(e) => handleClipPointerDown(e, clip, track)}
                        style={{
                          left: `${leftPx}px`,
                          width: `${widthPx}px`,
                          top: isMultiLane
                            ? `${4 + laneIdx * 36}px`
                            : track.collapsed
                              ? '3px'
                              : '5px',
                          ...(isMultiLane
                            ? { height: '32px' }
                            : { bottom: track.collapsed ? '3px' : '5px' }),
                          backgroundColor: meta.accentBg,
                          borderColor: isSelected ? '#f8fafc' : meta.color,
                        }}
                        className={`group/clip absolute overflow-hidden rounded border transition-shadow ${
                          clip.locked || track.locked ? 'cursor-not-allowed opacity-75' : 'cursor-grab active:cursor-grabbing'
                        } ${!clip.visible ? 'opacity-35' : ''} ${
                          isSelected ? 'z-20 ring-2 ring-[#38bdf8]/80 shadow-lg' : 'z-10'
                        }`}
                      >
                        {/* Real Audio Waveform Canvas */}
                        {clip.type === 'audio' && !track.collapsed && clip.audioConfig && (
                          <WaveformStrip
                            waveform={waveform}
                            trimStartSec={clip.audioConfig.trimStartSec}
                            durationSec={clip.durationSec}
                            widthPx={widthPx}
                            muted={track.muted || clip.audioConfig.muted}
                          />
                        )}

                        {/* Transition In / Out visual markers */}
                        {hasTransitionIn && (
                          <div
                            title={`Entrada: ${clip.transitionIn?.type}`}
                            style={{
                              width: `${Math.min(widthPx * 0.45, (clip.transitionIn?.durationSec ?? 0.5) * pxPerSec)}px`,
                            }}
                            className="pointer-events-none absolute top-0 bottom-0 left-0 bg-gradient-to-r from-[#f8fafc]/35 to-transparent"
                          />
                        )}
                        {hasTransitionOut && (
                          <div
                            title={`Salida: ${clip.transitionOut?.type}`}
                            style={{
                              width: `${Math.min(widthPx * 0.45, (clip.transitionOut?.durationSec ?? 0.5) * pxPerSec)}px`,
                            }}
                            className="pointer-events-none absolute top-0 right-0 bottom-0 bg-gradient-to-l from-[#f8fafc]/35 to-transparent"
                          />
                        )}

                        {/* Clip Label */}
                        <div className="relative z-10 flex items-center justify-between gap-1 px-2 pt-0.5">
                          <span className="truncate text-[10px] font-semibold text-[#f8fafc] drop-shadow">
                            {clip.name}
                          </span>
                          {!track.collapsed && widthPx > 72 && (
                            <span className="shrink-0 font-mono-tabular text-[9px] text-[#cbd5e1]">
                              {clip.durationSec.toFixed(1)}s
                            </span>
                          )}
                        </div>

                        {/* Secondary tag (e.g., character animation or scene variant) */}
                        {!track.collapsed && !isMultiLane && widthPx > 60 && (
                          <div className="relative z-10 px-2 text-[9px] text-[#cbd5e1]/85 truncate">
                            {clip.type === 'character' && clip.characterConfig
                              ? `Anim: ${clip.characterConfig.animation}`
                              : clip.type === 'scene' && clip.sceneConfig
                                ? `Luz: ${clip.sceneConfig.variant}`
                                : clip.type === 'effect' && clip.effectConfig
                                  ? `Int: ${clip.effectConfig.intensity.toFixed(1)}`
                                  : null}
                          </div>
                        )}

                        {/* Keyframe diamond markers along bottom of clip */}
                        {allKeyframes.map((kf) => (
                          <span
                            key={kf.id}
                            title={`Keyframe @ ${kf.timeSec.toFixed(2)}s`}
                            style={{ left: `${Math.max(4, Math.min(widthPx - 6, kf.timeSec * pxPerSec))}px` }}
                            className="pointer-events-none absolute bottom-1 z-20 h-2 w-2 -translate-x-1/2 rotate-45 border border-[#0a0e17] bg-[#facc15]"
                          />
                        ))}

                        {/* Left Trim Handle */}
                        {!clip.locked && !track.locked && (
                          <div
                            data-testid={`trim-left-${clip.id}`}
                            onPointerDown={(e) => handleTrimPointerDown(e, clip, track, 'left')}
                            className="absolute top-0 bottom-0 left-0 z-30 w-2 cursor-ew-resize bg-white/0 hover:bg-white/40"
                            title="Recortar inicio del clip"
                          />
                        )}

                        {/* Right Trim Handle */}
                        {!clip.locked && !track.locked && (
                          <div
                            data-testid={`trim-right-${clip.id}`}
                            onPointerDown={(e) => handleTrimPointerDown(e, clip, track, 'right')}
                            className="absolute top-0 right-0 bottom-0 z-30 w-2 cursor-ew-resize bg-white/0 hover:bg-white/40"
                            title="Recortar fin del clip"
                          />
                        )}
                      </div>
                    );
                  })}
                </div>
              );
            })}

            {/* MARQUEE SELECTION RECTANGLE */}
            {marqueeBox && (
              <div
                aria-hidden="true"
                style={{
                  left: `${Math.min(marqueeBox.startX, marqueeBox.curX)}px`,
                  top: `${Math.min(marqueeBox.startY, marqueeBox.curY)}px`,
                  width: `${Math.abs(marqueeBox.curX - marqueeBox.startX)}px`,
                  height: `${Math.abs(marqueeBox.curY - marqueeBox.startY)}px`,
                }}
                className="pointer-events-none absolute z-30 border border-[#38bdf8] bg-[#38bdf8]/15"
              />
            )}

            {/* SHADED REGION AFTER FINAL VIDEO CUT */}
            {videoEndSec !== null && (
              <div
                aria-hidden="true"
                data-testid="timeline-final-cut-shaded"
                style={{
                  left: `${videoEndSec * pxPerSec}px`,
                  top: `${RULER_HEIGHT}px`,
                  right: 0,
                  bottom: 0,
                  backgroundImage:
                    'repeating-linear-gradient(-45deg, rgba(15, 23, 42, 0.72) 0 6px, rgba(245, 158, 11, 0.08) 6px 12px)',
                }}
                className="pointer-events-none absolute z-20 border-l border-[#f59e0b]/40 bg-[#050811]/65"
              />
            )}

            {/* ACTIVE FINAL VIDEO CUT LINE & DRAGGABLE HANDLE */}
            {videoEndSec !== null && (
              <div
                data-testid="timeline-final-cut-marker"
                style={{ left: `${videoEndSec * pxPerSec}px` }}
                className="pointer-events-none absolute top-0 bottom-0 z-30 w-0.5 bg-[#fb923c] shadow-[0_0_8px_rgba(251,146,60,0.7)]"
              >
                <div
                  data-testid="timeline-final-cut-handle"
                  onPointerDown={handleFinalCutHandlePointerDown}
                  title={`Corte final del video: ${formatAudioTime(videoEndSec)} (arrastra para ajustar)`}
                  className="pointer-events-auto absolute top-0.5 -left-1 inline-flex -translate-x-1/2 cursor-ew-resize items-center gap-1 rounded border border-[#fed7aa]/80 bg-[#c2410c] px-1.5 py-0.5 font-mono-tabular text-[9px] font-bold text-white shadow-md hover:bg-[#ea580c] whitespace-nowrap"
                >
                  <Flag className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
                  <span>FIN {formatAudioTime(videoEndSec)}</span>
                </div>
              </div>
            )}

            {/* LIVE HOVER GUIDE WHILE PICKING FINAL CUT */}
            {isPickingFinalCut && hoverFinalCutSec !== null && (
              <div
                aria-hidden="true"
                style={{ left: `${hoverFinalCutSec * pxPerSec}px` }}
                className="pointer-events-none absolute top-0 bottom-0 z-40 w-0.5 border-l border-dashed border-[#fbbf24] bg-[#fbbf24]/80"
              >
                <div className="absolute top-0.5 left-1.5 rounded bg-[#f59e0b] px-1.5 py-0.5 font-mono-tabular text-[9px] font-bold text-[#0a0e17] shadow whitespace-nowrap">
                  Corte final: {formatAudioTime(hoverFinalCutSec)}
                </div>
              </div>
            )}

            {/* PLAYHEAD VERTICAL INDICATOR */}
            <div
              data-testid="timeline-playhead"
              style={{ left: `${playheadSec * pxPerSec}px` }}
              className="pointer-events-none absolute top-0 bottom-0 z-30 w-0.5 bg-[#ef4444]"
            >
              <div className="absolute -top-0.5 -left-1.5 h-3 w-3.5 rounded-b-sm bg-[#ef4444]" />
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Timeline Zoom Bar */}
      {onSetZoomPxPerSec && (
        <div
          data-testid="timeline-bottom-zoom-bar"
          className="flex flex-wrap items-center justify-between gap-2 border-t border-[#1c263b] bg-[#0a0f1c] px-3 py-1.5 text-[10px] text-[#8ea1be]"
        >
          <span className="font-mono-tabular">
            {isPickingFinalCut ? (
              <strong className="text-[#fbbf24]">
                Modo Corte Final: haz clic en la línea de tiempo donde termina el video (Esc para cancelar)
              </strong>
            ) : videoEndSec !== null ? (
              <>
                Duración final del video:{' '}
                <strong data-testid="timeline-final-duration-readout" className="text-[#fbbf24]">
                  {formatAudioTime(effectiveDurationSec)}
                </strong>{' '}
                <span className="text-[#fb923c]">(corte final activo)</span> · Ctrl+Rueda para zoom
              </>
            ) : (
              <>
                Duración total:{' '}
                <strong data-testid="timeline-final-duration-readout" className="text-[#eef3fb]">
                  {formatAudioTime(effectiveDurationSec)}
                </strong>{' '}
                · Ctrl+Rueda para zoom
              </>
            )}
          </span>
          <div className="flex items-center gap-1.5">
            <span className="text-[#9fb0cb]">Zoom</span>
            <button
              type="button"
              onClick={onZoomOut}
              title="Alejar barra de tiempo"
              data-testid="timeline-bar-zoom-out"
              className="rounded border border-[#233048] bg-[#111827] p-1 text-[#9fb0cb] hover:border-[#38bdf8] hover:text-[#eef3fb]"
            >
              <ZoomOut className="h-3 w-3" aria-hidden="true" />
            </button>
            <input
              type="range"
              min={12}
              max={200}
              step={2}
              value={Math.round(pxPerSec)}
              onChange={(e) => onSetZoomPxPerSec(Number(e.target.value))}
              aria-label="Control deslizante de zoom de la barra de tiempo"
              data-testid="timeline-bar-zoom-slider"
              className="h-1.5 w-28 cursor-pointer accent-[#38bdf8] sm:w-36"
            />
            <button
              type="button"
              onClick={onZoomIn}
              title="Acercar barra de tiempo"
              data-testid="timeline-bar-zoom-in"
              className="rounded border border-[#233048] bg-[#111827] p-1 text-[#9fb0cb] hover:border-[#38bdf8] hover:text-[#eef3fb]"
            >
              <ZoomIn className="h-3 w-3" aria-hidden="true" />
            </button>
            <span className="min-w-[44px] text-right font-mono-tabular text-[#cbd5e1]">
              {Math.round(pxPerSec)}px/s
            </span>
            {onFitZoom && (
              <button
                type="button"
                onClick={onFitZoom}
                title="Ajustar vista a toda la línea de tiempo"
                className="inline-flex items-center gap-1 rounded border border-[#233048] bg-[#111827] px-1.5 py-0.5 text-[10px] text-[#9fb0cb] hover:border-[#38bdf8] hover:text-[#eef3fb]"
              >
                <Maximize2 className="h-2.5 w-2.5" aria-hidden="true" />
                <span>Ajustar</span>
              </button>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
