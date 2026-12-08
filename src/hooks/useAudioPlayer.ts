import { useCallback, useEffect, useRef, useState } from 'react';
import { getAudioEngine } from '../services/audioService';
import type { AudioPlayerState } from '../types/audio';

interface UseAudioPlayerOptions {
  initialVolume?: number;
  onAudioError?: (message: string) => void;
  onTrackLoaded?: (fileName: string, durationSec: number) => void;
  onTrackRemoved?: () => void;
}

export function useAudioPlayer(options: UseAudioPlayerOptions = {}) {
  const engine = getAudioEngine();
  const rafRef = useRef<number | null>(null);
  const lastReportedMsRef = useRef<number>(-1);
  const optionsRef = useRef(options);
  optionsRef.current = options;

  const [state, setState] = useState<AudioPlayerState>({
    track: null,
    loadStatus: 'idle',
    playbackStatus: 'stopped',
    currentTimeSec: 0,
    currentTimeMs: 0,
    durationSec: 0,
    volume: options.initialVolume ?? 0.85,
    isMuted: false,
    error: null,
  });

  // Sync initial volume to engine
  useEffect(() => {
    engine.setVolume(options.initialVolume ?? 0.85);
  }, [engine, options.initialVolume]);

  const stopRafLoop = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  /**
   * High-precision polling of the authoritative HTMLAudioElement.currentTime
   * while playing, guaranteeing <20ms subtitle synchronization without any
   * independent timer drift.
   */
  const startRafLoop = useCallback(() => {
    stopRafLoop();
    const tick = () => {
      const audioEl = engine.getElement();
      if (audioEl.paused || audioEl.ended) {
        rafRef.current = null;
        return;
      }
      const sec = engine.getCurrentTimeSec();
      const ms = Math.round(sec * 1000);
      if (Math.abs(ms - lastReportedMsRef.current) >= 16) {
        lastReportedMsRef.current = ms;
        setState((prev) => ({
          ...prev,
          currentTimeSec: sec,
          currentTimeMs: ms,
        }));
      }
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
  }, [engine, stopRafLoop]);

  // Bind HTMLAudioElement lifecycle listeners once
  useEffect(() => {
    const audioEl = engine.getElement();

    const syncFromAudio = () => {
      const sec = engine.getCurrentTimeSec();
      const ms = Math.round(sec * 1000);
      lastReportedMsRef.current = ms;
      setState((prev) => ({
        ...prev,
        currentTimeSec: sec,
        currentTimeMs: ms,
        durationSec: engine.getDurationSec() || prev.durationSec,
      }));
    };

    const handlePlay = () => {
      setState((prev) => ({ ...prev, playbackStatus: 'playing', error: null }));
      startRafLoop();
    };

    const handlePause = () => {
      stopRafLoop();
      const sec = engine.getCurrentTimeSec();
      const ms = Math.round(sec * 1000);
      lastReportedMsRef.current = ms;
      setState((prev) => ({
        ...prev,
        playbackStatus: sec === 0 && prev.playbackStatus === 'stopped' ? 'stopped' : 'paused',
        currentTimeSec: sec,
        currentTimeMs: ms,
      }));
    };

    const handleEnded = () => {
      stopRafLoop();
      const dur = engine.getDurationSec();
      const ms = Math.round(dur * 1000);
      lastReportedMsRef.current = ms;
      setState((prev) => ({
        ...prev,
        playbackStatus: 'stopped',
        currentTimeSec: dur,
        currentTimeMs: ms,
      }));
    };

    const handleDurationChange = () => {
      const dur = engine.getDurationSec();
      if (dur > 0) {
        setState((prev) => ({ ...prev, durationSec: dur }));
      }
    };

    const handleRuntimeError = () => {
      if (!audioEl.getAttribute('src')) return;
      stopRafLoop();
      const msg = 'Error durante la reproducción del archivo de audio.';
      setState((prev) => ({
        ...prev,
        playbackStatus: 'stopped',
        error: msg,
      }));
      optionsRef.current.onAudioError?.(msg);
    };

    audioEl.addEventListener('timeupdate', syncFromAudio);
    audioEl.addEventListener('seeked', syncFromAudio);
    audioEl.addEventListener('play', handlePlay);
    audioEl.addEventListener('pause', handlePause);
    audioEl.addEventListener('ended', handleEnded);
    audioEl.addEventListener('durationchange', handleDurationChange);
    audioEl.addEventListener('error', handleRuntimeError);

    return () => {
      stopRafLoop();
      audioEl.removeEventListener('timeupdate', syncFromAudio);
      audioEl.removeEventListener('seeked', syncFromAudio);
      audioEl.removeEventListener('play', handlePlay);
      audioEl.removeEventListener('pause', handlePause);
      audioEl.removeEventListener('ended', handleEnded);
      audioEl.removeEventListener('durationchange', handleDurationChange);
      audioEl.removeEventListener('error', handleRuntimeError);
    };
  }, [engine, startRafLoop, stopRafLoop]);

  const loadAudioFile = useCallback(
    async (file: File, restorePositionSec?: number) => {
      stopRafLoop();
      setState((prev) => ({
        ...prev,
        loadStatus: 'loading',
        error: null,
      }));

      try {
        const metadata = await engine.loadFile(file);
        const startSec =
          typeof restorePositionSec === 'number' && restorePositionSec > 0
            ? engine.seek(restorePositionSec)
            : 0;
        const startMs = Math.round(startSec * 1000);
        lastReportedMsRef.current = startMs;

        setState((prev) => ({
          ...prev,
          track: metadata,
          loadStatus: 'ready',
          playbackStatus: 'stopped',
          currentTimeSec: startSec,
          currentTimeMs: startMs,
          durationSec: metadata.durationSec,
          error: null,
        }));

        optionsRef.current.onTrackLoaded?.(metadata.fileName, metadata.durationSec);
        return { ok: true as const, metadata };
      } catch (err) {
        const message =
          err instanceof Error ? err.message : 'Error inesperado al cargar el archivo MP3.';
        setState((prev) => ({
          ...prev,
          loadStatus: prev.track ? 'ready' : 'error',
          error: message,
        }));
        optionsRef.current.onAudioError?.(message);
        return { ok: false as const, error: message };
      }
    },
    [engine, stopRafLoop],
  );

  const removeAudio = useCallback(() => {
    stopRafLoop();
    engine.unload();
    lastReportedMsRef.current = 0;
    setState((prev) => ({
      ...prev,
      track: null,
      loadStatus: 'idle',
      playbackStatus: 'stopped',
      currentTimeSec: 0,
      currentTimeMs: 0,
      durationSec: 0,
      error: null,
    }));
    optionsRef.current.onTrackRemoved?.();
  }, [engine, stopRafLoop]);

  const play = useCallback(async () => {
    try {
      await engine.play();
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : 'El navegador bloqueó o falló la reproducción del audio.';
      setState((prev) => ({ ...prev, error: message }));
      optionsRef.current.onAudioError?.(message);
    }
  }, [engine]);

  const pause = useCallback(() => {
    engine.pause();
  }, [engine]);

  const togglePlayPause = useCallback(() => {
    if (!state.track) return;
    if (state.playbackStatus === 'playing') {
      pause();
    } else {
      void play();
    }
  }, [state.track, state.playbackStatus, pause, play]);

  const stop = useCallback(() => {
    stopRafLoop();
    engine.stop();
    lastReportedMsRef.current = 0;
    setState((prev) => ({
      ...prev,
      playbackStatus: 'stopped',
      currentTimeSec: 0,
      currentTimeMs: 0,
    }));
  }, [engine, stopRafLoop]);

  const seek = useCallback(
    (seconds: number) => {
      const targetSec = Math.max(0, seconds);
      const actualSec = state.track ? engine.seek(targetSec) : targetSec;
      const actualMs = Math.round(actualSec * 1000);
      lastReportedMsRef.current = actualMs;
      setState((prev) => ({
        ...prev,
        currentTimeSec: actualSec,
        currentTimeMs: actualMs,
      }));
    },
    [engine, state.track],
  );

  const skip = useCallback(
    (deltaSeconds: number) => {
      const base = state.track ? engine.getCurrentTimeSec() : state.currentTimeSec;
      seek(base + deltaSeconds);
    },
    [engine, seek, state.currentTimeSec, state.track],
  );

  const setVolume = useCallback(
    (volume: number) => {
      const clamped = Math.max(0, Math.min(1, volume));
      engine.setVolume(clamped);
      if (clamped > 0 && state.isMuted) {
        engine.setMuted(false);
      }
      setState((prev) => ({
        ...prev,
        volume: clamped,
        isMuted: clamped === 0 ? true : false,
      }));
    },
    [engine, state.isMuted],
  );

  const toggleMute = useCallback(() => {
    const nextMuted = !state.isMuted;
    engine.setMuted(nextMuted);
    setState((prev) => ({
      ...prev,
      isMuted: nextMuted,
    }));
  }, [engine, state.isMuted]);

  const restoreSessionPlaybackState = useCallback(
    (positionSec: number, volume: number) => {
      const clampedVol = Math.max(0, Math.min(1, volume));
      engine.setVolume(clampedVol);
      const safePos = Math.max(0, positionSec);
      const posMs = Math.round(safePos * 1000);
      lastReportedMsRef.current = posMs;
      setState((prev) => ({
        ...prev,
        currentTimeSec: safePos,
        currentTimeMs: posMs,
        volume: clampedVol,
        isMuted: clampedVol === 0,
      }));
    },
    [engine],
  );

  return {
    state,
    loadAudioFile,
    removeAudio,
    play,
    pause,
    togglePlayPause,
    stop,
    seek,
    skip,
    setVolume,
    toggleMute,
    restoreSessionPlaybackState,
  };
}
