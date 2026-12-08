import { useRef } from 'react';
import {
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  Square,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { formatAudioTime } from '../../services/audioService';
import type { AudioPlayerState } from '../../types/audio';
import type { SubtitleBlock } from '../../types/subtitle';

interface AudioPlayerBarProps {
  playerState: AudioPlayerState;
  subtitles: SubtitleBlock[];
  onPlay: () => void;
  onPause: () => void;
  onStop: () => void;
  onSkipBackward: () => void;
  onSkipForward: () => void;
  onSeek: (seconds: number) => void;
  onVolumeChange: (volume: number) => void;
  onToggleMute: () => void;
}

const PLAYBACK_LABELS = {
  playing: { label: 'Reproduciendo', colorClass: 'text-emerald-400' },
  paused: { label: 'Pausado', colorClass: 'text-[#38bdf8]' },
  stopped: { label: 'Detenido', colorClass: 'text-[#9fb0cb]' },
};

export function AudioPlayerBar({
  playerState,
  subtitles,
  onPlay,
  onPause,
  onStop,
  onSkipBackward,
  onSkipForward,
  onSeek,
  onVolumeChange,
  onToggleMute,
}: AudioPlayerBarProps) {
  const trackBarRef = useRef<HTMLDivElement | null>(null);
  const { track, playbackStatus, currentTimeSec, durationSec, volume, isMuted } = playerState;
  const hasAudio = track !== null;

  // Allow scrubbing across song duration, or across subtitle span if only subtitles are loaded
  const maxSubtitleSec = subtitles.reduce((max, b) => {
    if (Number.isFinite(b.endMs)) {
      return Math.max(max, b.endMs / 1000);
    }
    return max;
  }, 0);
  const effectiveDuration = durationSec > 0 ? durationSec : maxSubtitleSec;
  const canSeek = effectiveDuration > 0;
  const progressPercent =
    effectiveDuration > 0 ? Math.min(100, Math.max(0, (currentTimeSec / effectiveDuration) * 100)) : 0;

  const seekFromClientX = (clientX: number) => {
    if (!canSeek || !trackBarRef.current) return;
    const rect = trackBarRef.current.getBoundingClientRect();
    if (rect.width <= 0) return;
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    onSeek(ratio * effectiveDuration);
  };

  const handleBarPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!canSeek) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    seekFromClientX(event.clientX);
  };

  const handleBarPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!canSeek || event.buttons !== 1) return;
    seekFromClientX(event.clientX);
  };

  const handleBarKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (!canSeek) return;
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      onSeek(Math.max(0, currentTimeSec - 5));
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      onSeek(Math.min(effectiveDuration, currentTimeSec + 5));
    } else if (event.key === 'Home') {
      event.preventDefault();
      onSeek(0);
    } else if (event.key === 'End') {
      event.preventDefault();
      onSeek(effectiveDuration);
    }
  };

  const statusInfo = hasAudio
    ? PLAYBACK_LABELS[playbackStatus]
    : { label: 'Sin canción', colorClass: 'text-[#6b7d99]' };

  return (
    <section
      aria-label="Reproductor musical"
      className="bg-[#0d1321] px-4 py-3 lg:px-5"
    >
      <div className="mx-auto flex max-w-[1680px] flex-col gap-2.5">
        {/* Interactive Scrub Progress Bar */}
        <div className="flex items-center gap-3">
          <span
            data-testid="player-current-time"
            className="w-16 shrink-0 text-right font-mono-tabular text-xs font-medium text-[#eef3fb]"
          >
            {formatAudioTime(currentTimeSec)}
          </span>

          <div
            ref={trackBarRef}
            role="slider"
            tabIndex={canSeek ? 0 : -1}
            aria-label="Barra de progreso de la canción"
            aria-valuemin={0}
            aria-valuemax={Math.round(effectiveDuration)}
            aria-valuenow={Math.round(currentTimeSec)}
            aria-valuetext={`${formatAudioTime(currentTimeSec)} de ${formatAudioTime(effectiveDuration)}`}
            data-testid="player-progress-bar"
            onPointerDown={handleBarPointerDown}
            onPointerMove={handleBarPointerMove}
            onKeyDown={handleBarKeyDown}
            className={`group relative flex h-6 flex-1 select-none items-center ${
              canSeek ? 'cursor-pointer' : 'cursor-not-allowed opacity-50'
            }`}
          >
            {/* Base track */}
            <div className="relative h-2 w-full overflow-hidden rounded-sm bg-[#1a253a]">
              {/* Subtle subtitle cue ticks mapped onto the timeline */}
              {effectiveDuration > 0 &&
                subtitles.map((block) => {
                  if (!Number.isFinite(block.startMs) || !Number.isFinite(block.endMs) || block.endMs <= block.startMs) {
                    return null;
                  }
                  const leftPct = Math.min(100, Math.max(0, (block.startMs / 1000 / effectiveDuration) * 100));
                  const widthPct = Math.max(
                    0.4,
                    Math.min(100 - leftPct, ((block.endMs - block.startMs) / 1000 / effectiveDuration) * 100),
                  );
                  return (
                    <span
                      key={block.id}
                      aria-hidden="true"
                      style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                      className="absolute top-0 bottom-0 bg-[#8b5cf6]/35"
                    />
                  );
                })}

              {/* Played fill */}
              <div
                style={{ width: `${progressPercent}%` }}
                className="relative z-10 h-full bg-gradient-to-r from-[#22c55e] to-[#38bdf8]"
              />
            </div>

            {/* Playhead thumb */}
            {canSeek && (
              <div
                style={{ left: `${progressPercent}%` }}
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 z-20 h-4 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-[2px] border border-[#0a0e17] bg-[#eef3fb] shadow transition-transform group-hover:scale-110"
              />
            )}
          </div>

          <span
            data-testid="player-total-duration"
            className="w-16 shrink-0 font-mono-tabular text-xs text-[#9fb0cb]"
          >
            {formatAudioTime(effectiveDuration)}
          </span>
        </div>

        {/* Transport Controls + Playback State + Volume */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Left: Playback Status & Active Track Name */}
          <div className="flex min-w-0 items-center gap-2 text-xs">
            <span
              data-testid="player-status"
              className={`shrink-0 font-semibold whitespace-nowrap ${statusInfo.colorClass}`}
            >
              {statusInfo.label}
            </span>
            {track && (
              <>
                <span aria-hidden="true" className="text-[#324464]">
                  ·
                </span>
                <span className="max-w-[180px] truncate text-[#9fb0cb] sm:max-w-[260px]">
                  {track.fileName}
                </span>
              </>
            )}
          </div>

          {/* Center: Transport Buttons */}
          <div className="flex items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={onSkipBackward}
              disabled={!canSeek}
              title="Retroceder 5 segundos (Flecha izquierda)"
              aria-label="Retroceder 5 segundos"
              className="inline-flex h-10 items-center gap-1 rounded-md border border-[#233048] bg-[#111827] px-2.5 text-xs font-medium text-[#e6edf7] transition-colors hover:border-[#324464] hover:bg-[#172033] disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-[#38bdf8] whitespace-nowrap"
            >
              <RotateCcw className="h-3.5 w-3.5 text-[#38bdf8]" aria-hidden="true" />
              <span>-5s</span>
            </button>

            <button
              type="button"
              onClick={onPlay}
              disabled={!hasAudio || playbackStatus === 'playing'}
              title="Reproducir audio (Espacio)"
              aria-label="Reproducir"
              className="inline-flex h-10 items-center gap-1.5 rounded-md bg-[#22c55e] px-3.5 text-xs font-semibold text-[#06130b] transition-colors hover:bg-[#4ade80] disabled:bg-[#1a2c24] disabled:text-[#5d876d] focus-visible:outline-2 focus-visible:outline-[#38bdf8] whitespace-nowrap"
            >
              <Play className="h-4 w-4 fill-current" aria-hidden="true" />
              <span className="hidden sm:inline">Reproducir</span>
            </button>

            <button
              type="button"
              onClick={onPause}
              disabled={!hasAudio || playbackStatus !== 'playing'}
              title="Pausar reproducción (Espacio)"
              aria-label="Pausar"
              className="inline-flex h-10 items-center gap-1.5 rounded-md border border-[#324464] bg-[#172033] px-3 text-xs font-semibold text-[#eef3fb] transition-colors hover:bg-[#202d47] disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-[#38bdf8] whitespace-nowrap"
            >
              <Pause className="h-4 w-4" aria-hidden="true" />
              <span className="hidden sm:inline">Pausar</span>
            </button>

            <button
              type="button"
              onClick={onStop}
              disabled={!hasAudio && currentTimeSec === 0}
              title="Detener y volver al inicio"
              aria-label="Detener"
              className="inline-flex h-10 items-center gap-1.5 rounded-md border border-[#233048] bg-[#111827] px-2.5 text-xs font-medium text-[#e6edf7] transition-colors hover:border-[#324464] hover:bg-[#172033] disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-[#38bdf8] whitespace-nowrap"
            >
              <Square className="h-3.5 w-3.5 text-red-400" aria-hidden="true" />
              <span className="hidden md:inline">Detener</span>
            </button>

            <button
              type="button"
              onClick={onSkipForward}
              disabled={!canSeek}
              title="Adelantar 5 segundos (Flecha derecha)"
              aria-label="Adelantar 5 segundos"
              className="inline-flex h-10 items-center gap-1 rounded-md border border-[#233048] bg-[#111827] px-2.5 text-xs font-medium text-[#e6edf7] transition-colors hover:border-[#324464] hover:bg-[#172033] disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-[#38bdf8] whitespace-nowrap"
            >
              <span>+5s</span>
              <RotateCw className="h-3.5 w-3.5 text-[#38bdf8]" aria-hidden="true" />
            </button>
          </div>

          {/* Right: Volume & Mute */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onToggleMute}
              title={isMuted ? 'Activar sonido' : 'Silenciar audio'}
              aria-label={isMuted ? 'Activar sonido' : 'Silenciar'}
              className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-[#233048] bg-[#111827] text-[#9fb0cb] transition-colors hover:border-[#324464] hover:text-white focus-visible:outline-2 focus-visible:outline-[#38bdf8]"
            >
              {isMuted || volume === 0 ? (
                <VolumeX className="h-4 w-4 text-red-400" aria-hidden="true" />
              ) : (
                <Volume2 className="h-4 w-4 text-[#38bdf8]" aria-hidden="true" />
              )}
            </button>

            <label htmlFor="player-volume-slider" className="sr-only">
              Control de volumen
            </label>
            <input
              id="player-volume-slider"
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={isMuted ? 0 : volume}
              onChange={(e) => onVolumeChange(Number.parseFloat(e.target.value))}
              title={`Volumen: ${Math.round((isMuted ? 0 : volume) * 100)}%`}
              className="studio-range w-24 sm:w-28"
            />
            <span className="w-9 text-right font-mono-tabular text-xs text-[#9fb0cb]">
              {Math.round((isMuted ? 0 : volume) * 100)}%
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}
