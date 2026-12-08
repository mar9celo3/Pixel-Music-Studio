import type { AudioTrackMetadata } from '../types/audio';

const ACCEPTED_AUDIO_EXTENSIONS = ['.mp3'];
const ACCEPTED_AUDIO_MIMES = ['audio/mpeg', 'audio/mp3', 'audio/x-mpeg'];

/**
 * Validates that an uploaded file is an MP3 audio track.
 * Returns null if valid, or a clear Spanish user-facing error message.
 */
export function validateAudioFile(file: File): string | null {
  const lowerName = file.name.toLowerCase();
  const hasValidExt = ACCEPTED_AUDIO_EXTENSIONS.some((ext) => lowerName.endsWith(ext));
  const hasValidMime = file.type ? ACCEPTED_AUDIO_MIMES.includes(file.type.toLowerCase()) : false;

  if (!hasValidExt && !hasValidMime) {
    return `Formato no compatible ("${file.name}"). En esta etapa debes importar un archivo de audio MP3 (.mp3).`;
  }

  if (file.size === 0) {
    return `El archivo "${file.name}" está vacío y no puede reproducirse.`;
  }

  return null;
}

/**
 * Formats seconds into MM:SS or HH:MM:SS when duration >= 1 hour.
 */
export function formatAudioTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) {
    return '00:00';
  }
  const totalSec = Math.floor(seconds);
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;

  const mm = String(mins).padStart(2, '0');
  const ss = String(secs).padStart(2, '0');

  if (hrs > 0) {
    return `${String(hrs).padStart(2, '0')}:${mm}:${ss}`;
  }
  return `${mm}:${ss}`;
}

/**
 * Formats byte size into human-readable B / KB / MB.
 */
export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export interface AudioAnalysisSnapshot {
  timeDomain: Uint8Array;
  frequency: Uint8Array;
}

/**
 * Single-instance HTML5 Audio engine manager.
 * Guarantees only one active audio element exists, handles ObjectURL cleanup,
 * and attaches a single lazy Web Audio API AnalyserNode for Stage 3 LipSync & DanceSync.
 */
export class AudioEngineService {
  private audio: HTMLAudioElement;
  private currentObjectUrl: string | null = null;
  private lastLoadedFile: File | null = null;
  private masterVolume = 0.85;
  private timelineGainMultiplier = 1;
  private masterMuted = false;
  private timelineMuted = false;
  private audioContext: AudioContext | null = null;
  private mediaSource: MediaElementAudioSourceNode | null = null;
  private analyser: AnalyserNode | null = null;
  private timeDomainBuffer: Uint8Array<ArrayBuffer> | null = null;
  private frequencyBuffer: Uint8Array<ArrayBuffer> | null = null;

  constructor() {
    this.audio = new Audio();
    this.audio.preload = 'metadata';
  }

  private applyEffectiveVolume(): void {
    this.audio.volume = Math.max(0, Math.min(1, this.masterVolume * this.timelineGainMultiplier));
    this.audio.muted = this.masterMuted || this.timelineMuted;
  }

  public getLastLoadedFile(): File | null {
    return this.lastLoadedFile;
  }

  public getElement(): HTMLAudioElement {
    return this.audio;
  }

  public getCurrentTimeSec(): number {
    return Number.isFinite(this.audio.currentTime) ? this.audio.currentTime : 0;
  }

  public getDurationSec(): number {
    return Number.isFinite(this.audio.duration) ? this.audio.duration : 0;
  }

  /**
   * Lazily connects a single Web Audio API AnalyserNode to the existing HTMLAudioElement.
   * Never creates a second Audio element; routes source -> analyser -> destination.
   */
  public ensureAnalyser(): AnalyserNode | null {
    if (this.analyser) return this.analyser;
    if (typeof window === 'undefined') return null;

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;

    try {
      const ctx = new AudioCtx();
      const source = ctx.createMediaElementSource(this.audio);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 512;
      analyser.smoothingTimeConstant = 0.72;

      source.connect(analyser);
      analyser.connect(ctx.destination);

      this.audioContext = ctx;
      this.mediaSource = source;
      this.analyser = analyser;
      this.timeDomainBuffer = new Uint8Array(new ArrayBuffer(analyser.fftSize));
      this.frequencyBuffer = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));
      return analyser;
    } catch {
      return null;
    }
  }

  /**
   * Reads live time-domain and frequency-domain buffers from the shared AnalyserNode.
   * Returns null if Web Audio is unavailable or audio is not playing.
   */
  public getAudioAnalysisBuffers(): AudioAnalysisSnapshot | null {
    if (this.audio.paused || this.audio.ended || !this.audio.src) {
      return null;
    }
    const analyser = this.ensureAnalyser();
    if (!analyser || !this.timeDomainBuffer || !this.frequencyBuffer) {
      return null;
    }
    if (this.audioContext && this.audioContext.state === 'suspended') {
      void this.audioContext.resume().catch(() => {});
    }
    analyser.getByteTimeDomainData(this.timeDomainBuffer);
    analyser.getByteFrequencyData(this.frequencyBuffer);
    return {
      timeDomain: this.timeDomainBuffer,
      frequency: this.frequencyBuffer,
    };
  }

  /**
   * Loads a local MP3 file via URL.createObjectURL, revoking any previous temporary URL first.
   */
  public loadFile(file: File): Promise<AudioTrackMetadata> {
    return new Promise((resolve, reject) => {
      const validationError = validateAudioFile(file);
      if (validationError) {
        reject(new Error(validationError));
        return;
      }

      // Stop current playback and release previous ObjectURL before loading replacement
      this.audio.pause();
      if (this.currentObjectUrl) {
        URL.revokeObjectURL(this.currentObjectUrl);
        this.currentObjectUrl = null;
      }

      const objectUrl = URL.createObjectURL(file);
      this.currentObjectUrl = objectUrl;
      this.lastLoadedFile = file;

      const onLoadedMetadata = () => {
        cleanupListeners();
        const durationSec = Number.isFinite(this.audio.duration) ? this.audio.duration : 0;
        resolve({
          fileName: file.name,
          fileSizeBytes: file.size,
          mimeType: file.type || 'audio/mpeg',
          durationSec,
          objectUrl,
          loadedAt: Date.now(),
        });
      };

      const onError = () => {
        cleanupListeners();
        if (this.currentObjectUrl === objectUrl) {
          URL.revokeObjectURL(objectUrl);
          this.currentObjectUrl = null;
        }
        this.lastLoadedFile = null;
        this.audio.removeAttribute('src');
        this.audio.load();
        reject(
          new Error(
            `No se pudo decodificar "${file.name}". Comprueba que sea un archivo MP3 válido y no esté dañado.`,
          ),
        );
      };

      const cleanupListeners = () => {
        this.audio.removeEventListener('loadedmetadata', onLoadedMetadata);
        this.audio.removeEventListener('error', onError);
      };

      this.audio.addEventListener('loadedmetadata', onLoadedMetadata, { once: true });
      this.audio.addEventListener('error', onError, { once: true });
      this.audio.src = objectUrl;
      this.audio.currentTime = 0;
      this.audio.load();
    });
  }

  public async play(): Promise<void> {
    if (!this.audio.src) {
      throw new Error('No hay ninguna canción cargada para reproducir.');
    }
    this.ensureAnalyser();
    if (this.audioContext && this.audioContext.state === 'suspended') {
      await this.audioContext.resume().catch(() => {});
    }
    await this.audio.play();
  }

  public pause(): void {
    this.audio.pause();
  }

  public stop(): void {
    this.audio.pause();
    if (this.audio.src) {
      this.audio.currentTime = 0;
    }
  }

  public seek(seconds: number): number {
    if (!this.audio.src) return 0;
    const duration = this.getDurationSec();
    const clamped = duration > 0 ? Math.max(0, Math.min(seconds, duration)) : Math.max(0, seconds);
    this.audio.currentTime = clamped;
    return clamped;
  }

  public skip(deltaSeconds: number): number {
    return this.seek(this.getCurrentTimeSec() + deltaSeconds);
  }

  public setVolume(volume: number): void {
    this.masterVolume = Math.max(0, Math.min(1, volume));
    this.applyEffectiveVolume();
  }

  public setMuted(muted: boolean): void {
    this.masterMuted = muted;
    this.applyEffectiveVolume();
  }

  /** Stage 5: Non-destructive gain/mute modulation from Studio Timeline audio track & clip fades */
  public setTimelineAudioModulation(gainMultiplier: number, muted: boolean): void {
    this.timelineGainMultiplier = Math.max(0, Math.min(1, gainMultiplier));
    this.timelineMuted = muted;
    this.applyEffectiveVolume();
  }

  /**
   * Stops playback, clears the audio source, and revokes the active ObjectURL.
   */
  public unload(): void {
    this.audio.pause();
    if (this.currentObjectUrl) {
      URL.revokeObjectURL(this.currentObjectUrl);
      this.currentObjectUrl = null;
    }
    this.lastLoadedFile = null;
    this.timelineGainMultiplier = 1;
    this.timelineMuted = false;
    this.applyEffectiveVolume();
    this.audio.removeAttribute('src');
    this.audio.load();
  }

  public hasMediaSource(): boolean {
    return this.mediaSource !== null;
  }
}

let sharedAudioEngine: AudioEngineService | null = null;

/**
 * Returns the singleton AudioEngineService so multiple simultaneous players are never created.
 */
export function getAudioEngine(): AudioEngineService {
  if (!sharedAudioEngine) {
    sharedAudioEngine = new AudioEngineService();
  }
  return sharedAudioEngine;
}
