/**
 * VideoExportPipeline — Real, deterministic frame-by-frame MP4/WebM export orchestrator.
 *
 * Strategy:
 * 1. Primary (MP4 / WebM via WebCodecs + mp4-muxer / webm-muxer loaded on demand):
 *    - Encodes every single deterministic frame in strict chronological order (zero dropped frames)
 *    - Integrates sample-accurate stereo AAC or Opus audio from AudioMixEngine
 *    - Enforces encoder queue backpressure and immediately closes every VideoFrame & AudioData
 *    - Yields to the event loop between frame chunks so the UI, progress bar, and Cancel stay responsive
 * 2. Transparent fallback (MediaRecorder ONLY if WebCodecs VideoEncoder is unavailable):
 *    - Never claims MP4 when only WebM is supported; reports actual format & codec truthfully.
 */

import {
  extractOfflineAudioEnvelope,
  renderMixedAudioTrack,
} from './AudioMixEngine';
import { OfflineVideoRenderer } from './VideoFrameRenderEngine';
import {
  buildExportFileName,
  calculateExactFrameCount,
  computeFrameTimestampSec,
  detectExportCapabilities,
  normalizeAudioEncoderBitrateBps,
  normalizeExportDimensions,
  resolveSupportedAudioEncoderConfig,
  validateExportProjectSnapshot,
} from '../services/exportConfigService';
import { encodePcmToWavBytes } from '../services/ffmpegCommandBuilder';
import {
  abortLocalFfmpegSession,
  downloadLocalFfmpegVideoBlob,
  fetchLocalFfmpegCapabilities,
  finishLocalFfmpegSession,
  pushLocalFfmpegFrameBatch,
  startLocalFfmpegSession,
  uploadLocalFfmpegAudioWav,
} from '../services/localFfmpegService';
import {
  EXPORT_STATUS_LABELS_ES,
  type CodecSupportReport,
  type ExportCompositionSnapshot,
  type ExportContainerFormat,
  type ExportJobStatus,
  type ExportProgressState,
  type ExportVideoConfig,
  type ExportVideoResult,
} from '../types/export';

export interface VideoExportCallbacks {
  onProgress: (progress: ExportProgressState) => void;
  /** Optional periodic live thumbnail preview during export */
  onPreviewCanvasFrame?: (sourceCanvas: HTMLCanvasElement, frameIdx: number) => void;
}

function yieldToMainThread(): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, 0);
  });
}

function throwIfAborted(signal: AbortSignal): void {
  if (signal.aborted) {
    throw new DOMException('Exportación cancelada por el usuario.', 'AbortError');
  }
}

async function waitForEncoderDrain(
  encoder: { encodeQueueSize: number; state: CodecState },
  maxQueue: number,
  signal: AbortSignal,
  getError: () => Error | null,
): Promise<void> {
  while (encoder.encodeQueueSize >= maxQueue) {
    throwIfAborted(signal);
    const err = getError();
    if (err) throw err;
    if (encoder.state !== 'configured') return;
    await new Promise((r) => window.setTimeout(r, 8));
  }
}

function buildProgress(
  status: ExportJobStatus,
  detail: string,
  currentFrame: number,
  totalFrames: number,
  percent: number,
  startedAtMs: number,
): ExportProgressState {
  const elapsedMs = Math.max(0, performance.now() - startedAtMs);
  let estimatedRemainingMs: number | null = null;
  if (status === 'rendering-frames' && currentFrame >= 3 && totalFrames > currentFrame) {
    const msPerFrame = elapsedMs / currentFrame;
    estimatedRemainingMs = Math.max(0, Math.round(msPerFrame * (totalFrames - currentFrame)));
  } else if (status === 'completed') {
    estimatedRemainingMs = 0;
  }

  return {
    status,
    statusLabel: EXPORT_STATUS_LABELS_ES[status],
    detail,
    currentFrame,
    totalFrames,
    percent: Math.max(0, Math.min(100, Math.round(percent * 10) / 10)),
    elapsedMs,
    estimatedRemainingMs,
    errorMessage: null,
  };
}

/**
 * Feeds a mixed stereo AudioBuffer into a WebCodecs AudioEncoder in 4096-sample chunks,
 * closing every AudioData immediately to keep memory flat.
 */
async function encodeAudioBufferToWebCodecs(
  audioBuffer: AudioBuffer,
  audioEncoder: AudioEncoder,
  signal: AbortSignal,
  getError: () => Error | null,
): Promise<void> {
  const sampleRate = audioBuffer.sampleRate;
  const numChannels = Math.min(2, audioBuffer.numberOfChannels);
  const totalSamples = audioBuffer.length;
  const chunkFrames = 4096;

  const ch0 = audioBuffer.getChannelData(0);
  const ch1 = numChannels > 1 ? audioBuffer.getChannelData(1) : ch0;

  for (let offset = 0; offset < totalSamples; offset += chunkFrames) {
    throwIfAborted(signal);
    const err = getError();
    if (err) throw err;
    const frames = Math.min(chunkFrames, totalSamples - offset);
    // f32-planar layout: [left samples..., right samples...]
    const planar = new Float32Array(frames * 2);
    planar.set(ch0.subarray(offset, offset + frames), 0);
    planar.set(ch1.subarray(offset, offset + frames), frames);

    await waitForEncoderDrain(audioEncoder, 24, signal, getError);
    throwIfAborted(signal);
    const errAfterWait = getError();
    if (errAfterWait) throw errAfterWait;

    const timestampUs = Math.round((offset / sampleRate) * 1_000_000);
    const audioData = new AudioData({
      format: 'f32-planar',
      sampleRate,
      numberOfFrames: frames,
      numberOfChannels: 2,
      timestamp: timestampUs,
      data: planar,
    });

    try {
      audioEncoder.encode(audioData);
    } finally {
      audioData.close();
    }

    if ((offset / chunkFrames) % 16 === 0) {
      await yieldToMainThread();
    }
  }
}

/**
 * Primary deterministic WebCodecs export engine (MP4 via mp4-muxer OR WebM via webm-muxer).
 */
async function runWebCodecsExport(params: {
  snapshot: ExportCompositionSnapshot;
  config: ExportVideoConfig;
  capabilities: CodecSupportReport;
  width: number;
  height: number;
  rangeStartSec: number;
  durationSec: number;
  totalFrames: number;
  mixedAudio: AudioBuffer | null;
  startedAtMs: number;
  callbacks: VideoExportCallbacks;
  signal: AbortSignal;
}): Promise<ExportVideoResult> {
  const {
    snapshot,
    config,
    capabilities,
    width,
    height,
    rangeStartSec,
    durationSec,
    totalFrames,
    mixedAudio,
    startedAtMs,
    callbacks,
    signal,
  } = params;

  const isMp4 = capabilities.recommendedEngine === 'webcodecs-mp4';
  const format: ExportContainerFormat = isMp4 ? 'mp4' : 'webm';
  const mimeType = isMp4 ? 'video/mp4' : 'video/webm';

  // Determine exact video codec config
  let videoEncoderCodec: string;
  let mp4MuxerVideoCodec: 'avc' | 'vp9' = 'avc';
  let webmMuxerVideoCodec = 'V_VP9';
  let videoCodecLabel: string;

  if (isMp4) {
    if (capabilities.mp4H264Supported && capabilities.mp4H264CodecString) {
      videoEncoderCodec = capabilities.mp4H264CodecString;
      mp4MuxerVideoCodec = 'avc';
      videoCodecLabel = `H.264 (${capabilities.mp4H264CodecString})`;
    } else {
      videoEncoderCodec = 'vp09.00.10.08';
      mp4MuxerVideoCodec = 'vp9';
      videoCodecLabel = 'VP9 (MP4)';
    }
  } else if (capabilities.webmVp9Supported) {
    videoEncoderCodec = 'vp09.00.10.08';
    webmMuxerVideoCodec = 'V_VP9';
    videoCodecLabel = 'VP9 (WebM)';
  } else {
    videoEncoderCodec = 'vp8';
    webmMuxerVideoCodec = 'V_VP8';
    videoCodecLabel = 'VP8 (WebM)';
  }

  // Determine exact audio codec config & platform-safe bitrate (Windows MediaFoundation AAC only accepts 96/128/160/192 kbps)
  let useAudioTrack = false;
  let audioEncoderCodec: 'mp4a.40.2' | 'opus' | null = null;
  let audioBitrateBps = 192_000;
  let mp4MuxerAudioCodec: 'aac' | 'opus' = 'aac';
  let audioCodecLabel = 'Sin audio';

  if (mixedAudio && config.includeAudio) {
    if (isMp4) {
      if (capabilities.mp4AacSupported) {
        const negotiatedAac = await resolveSupportedAudioEncoderConfig(
          'mp4a.40.2',
          mixedAudio.sampleRate,
          2,
          config.audioBitrateKbps,
        );
        if (negotiatedAac) {
          useAudioTrack = true;
          audioEncoderCodec = 'mp4a.40.2';
          audioBitrateBps = negotiatedAac.bitrateBps;
          mp4MuxerAudioCodec = 'aac';
          audioCodecLabel = `AAC ${negotiatedAac.bitrateKbps} kbps (48 kHz)`;
        }
      }
      if (!useAudioTrack && capabilities.mp4OpusSupported) {
        const negotiatedOpus = await resolveSupportedAudioEncoderConfig(
          'opus',
          mixedAudio.sampleRate,
          2,
          config.audioBitrateKbps,
        );
        if (negotiatedOpus) {
          useAudioTrack = true;
          audioEncoderCodec = 'opus';
          audioBitrateBps = negotiatedOpus.bitrateBps;
          mp4MuxerAudioCodec = 'opus';
          audioCodecLabel = `Opus ${negotiatedOpus.bitrateKbps} kbps (48 kHz)`;
        }
      }
    } else if (capabilities.webmOpusSupported) {
      const negotiatedOpus = await resolveSupportedAudioEncoderConfig(
        'opus',
        mixedAudio.sampleRate,
        2,
        config.audioBitrateKbps,
      );
      if (negotiatedOpus) {
        useAudioTrack = true;
        audioEncoderCodec = 'opus';
        audioBitrateBps = negotiatedOpus.bitrateBps;
        audioCodecLabel = `Opus ${negotiatedOpus.bitrateKbps} kbps (48 kHz)`;
      }
    }
  }

  // Lazy-load the appropriate muxer only when exporting
  let addVideoChunkFn: (chunk: EncodedVideoChunk, meta?: EncodedVideoChunkMetadata) => void;
  let addAudioChunkFn: (chunk: EncodedAudioChunk, meta?: EncodedAudioChunkMetadata) => void;
  let finalizeMuxerFn: () => ArrayBuffer;

  if (isMp4) {
    const mp4Mod = await import('mp4-muxer');
    const target = new mp4Mod.ArrayBufferTarget();
    const muxer = new mp4Mod.Muxer({
      target,
      video: {
        codec: mp4MuxerVideoCodec,
        width,
        height,
        frameRate: config.fps,
      },
      audio: useAudioTrack
        ? {
            codec: mp4MuxerAudioCodec,
            numberOfChannels: 2,
            sampleRate: mixedAudio!.sampleRate,
          }
        : undefined,
      fastStart: 'in-memory',
      firstTimestampBehavior: 'offset',
    });
    addVideoChunkFn = (chunk, meta) => muxer.addVideoChunk(chunk, meta);
    addAudioChunkFn = (chunk, meta) => muxer.addAudioChunk(chunk, meta);
    finalizeMuxerFn = () => {
      muxer.finalize();
      return target.buffer;
    };
  } else {
    const webmMod = await import('webm-muxer');
    const target = new webmMod.ArrayBufferTarget();
    const muxer = new webmMod.Muxer({
      target,
      video: {
        codec: webmMuxerVideoCodec,
        width,
        height,
        frameRate: config.fps,
      },
      audio: useAudioTrack
        ? {
            codec: 'A_OPUS',
            numberOfChannels: 2,
            sampleRate: mixedAudio!.sampleRate,
          }
        : undefined,
      firstTimestampBehavior: 'offset',
    });
    addVideoChunkFn = (chunk, meta) => muxer.addVideoChunk(chunk, meta);
    addAudioChunkFn = (chunk, meta) => muxer.addAudioChunk(chunk, meta);
    finalizeMuxerFn = () => {
      muxer.finalize();
      return target.buffer;
    };
  }

  let encoderError: Error | null = null;
  let videoEncoder: VideoEncoder | null = null;
  let audioEncoder: AudioEncoder | null = null;
  let renderer: OfflineVideoRenderer | null = null;

  try {
    videoEncoder = new VideoEncoder({
      output: (chunk, meta) => {
        addVideoChunkFn(chunk, meta);
      },
      error: (err) => {
        encoderError = err instanceof Error ? err : new Error(String(err));
      },
    });

    const videoConfig: VideoEncoderConfig = {
      codec: videoEncoderCodec,
      width,
      height,
      bitrate: config.videoBitrateBps,
      framerate: config.fps,
      latencyMode: 'quality',
      hardwareAcceleration: capabilities.hardwareAccelerationUsed,
      ...(mp4MuxerVideoCodec === 'avc' && isMp4 ? { avc: { format: 'avc' as const } } : {}),
    };
    videoEncoder.configure(videoConfig);

    if (useAudioTrack && audioEncoderCodec && mixedAudio) {
      audioEncoder = new AudioEncoder({
        output: (chunk, meta) => {
          addAudioChunkFn(chunk, meta);
        },
        error: (err) => {
          encoderError = err instanceof Error ? err : new Error(String(err));
        },
      });
      const safeBitrateBps = normalizeAudioEncoderBitrateBps(
        Math.round(audioBitrateBps / 1000),
        audioEncoderCodec,
      );
      audioEncoder.configure({
        codec: audioEncoderCodec,
        sampleRate: mixedAudio.sampleRate,
        numberOfChannels: 2,
        bitrate: safeBitrateBps,
      });
    }

    // Extract deterministic per-frame audio envelope for rhythm-locked characters
    const audioEnvelope = extractOfflineAudioEnvelope(
      mixedAudio,
      config.fps,
      totalFrames,
      rangeStartSec,
    );

    renderer = new OfflineVideoRenderer(snapshot, {
      width,
      height,
      fps: config.fps,
      framingMode: config.framingMode,
      pixelScalingMode: config.pixelScalingMode,
      audioEnvelope,
    });

    const frameDurationUs = Math.round(1_000_000 / config.fps);
    const keyFrameInterval = Math.max(15, config.fps * 2);
    const canvas = renderer.getCanvas();
    let lastProgressEmitMs = 0;
    let lastYieldMs = performance.now();

    // Render and encode every single frame in strict chronological order (12% -> 84%)
    for (let frameIdx = 0; frameIdx < totalFrames; frameIdx += 1) {
      throwIfAborted(signal);
      if (encoderError) throw encoderError;

      const timeSec = computeFrameTimestampSec(
        frameIdx,
        totalFrames,
        durationSec,
        config.fps,
        rangeStartSec,
      );

      renderer.renderAt(timeSec);

      await waitForEncoderDrain(videoEncoder, 4, signal, () => encoderError);
      throwIfAborted(signal);
      if (encoderError) throw encoderError;

      const timestampUs = Math.round((frameIdx / config.fps) * 1_000_000);
      const videoFrame = new VideoFrame(canvas, {
        timestamp: timestampUs,
        duration: frameDurationUs,
      });

      try {
        videoEncoder.encode(videoFrame, {
          keyFrame: frameIdx === 0 || frameIdx % keyFrameInterval === 0,
        });
      } finally {
        videoFrame.close();
      }

      // Throttle React progress updates to ~7 Hz so the full editor tree isn't reconciled every frame,
      // while still emitting first, periodic, and final frames and yielding cleanly for Cancel responsiveness.
      const now = performance.now();
      const isLast = frameIdx === totalFrames - 1;
      if (frameIdx === 0 || isLast || now - lastProgressEmitMs >= 140) {
        lastProgressEmitMs = now;
        const frameFrac = (frameIdx + 1) / totalFrames;
        const pct = 12 + frameFrac * 72;
        callbacks.onProgress(
          buildProgress(
            'rendering-frames',
            `Renderizando fotograma ${frameIdx + 1} de ${totalFrames} (${timeSec.toFixed(2)}s)`,
            frameIdx + 1,
            totalFrames,
            pct,
            startedAtMs,
          ),
        );
        if (callbacks.onPreviewCanvasFrame) {
          callbacks.onPreviewCanvasFrame(canvas, frameIdx);
        }
      }
      if (now - lastYieldMs >= 45 || isLast) {
        lastYieldMs = now;
        await yieldToMainThread();
      }
    }

    throwIfAborted(signal);
    if (encoderError) throw encoderError;

    // Encode mixed audio track cleanly (84% -> 92%)
    if (audioEncoder && mixedAudio) {
      callbacks.onProgress(
        buildProgress(
          'encoding',
          `Codificando pista de audio (${audioCodecLabel})...`,
          totalFrames,
          totalFrames,
          86,
          startedAtMs,
        ),
      );
      await encodeAudioBufferToWebCodecs(mixedAudio, audioEncoder, signal, () => encoderError);
    }

    // Flush both encoders (92% -> 97%)
    callbacks.onProgress(
      buildProgress(
        'encoding',
        'Vaciando búferes del codificador de video y audio...',
        totalFrames,
        totalFrames,
        93,
        startedAtMs,
      ),
    );
    await videoEncoder.flush();
    if (audioEncoder) {
      await audioEncoder.flush();
    }
    if (encoderError) throw encoderError;
    throwIfAborted(signal);

    // Finalize container file (97% -> 100%)
    callbacks.onProgress(
      buildProgress(
        'finalizing',
        `Empaquetando archivo ${format.toUpperCase()}...`,
        totalFrames,
        totalFrames,
        97,
        startedAtMs,
      ),
    );
    await yieldToMainThread();

    const buffer = finalizeMuxerFn();
    const blob = new Blob([buffer], { type: mimeType });
    if (blob.size < 256) {
      throw new Error('No se pudo finalizar el archivo de video (resultado vacío).');
    }

    const fileName = buildExportFileName(config.fileName, format, Boolean(config.isSample));
    const objectUrl = URL.createObjectURL(blob);

    callbacks.onProgress(
      buildProgress(
        'completed',
        `Archivo ${fileName} listo para descargar.`,
        totalFrames,
        totalFrames,
        100,
        startedAtMs,
      ),
    );

    return {
      blob,
      objectUrl,
      fileName,
      mimeType,
      format,
      engineUsed: capabilities.recommendedEngine,
      videoCodecLabel,
      audioCodecLabel: useAudioTrack ? audioCodecLabel : 'Sin audio',
      accelerationLabel: capabilities.resolvedAccelerationLabel,
      width,
      height,
      fps: config.fps,
      durationSec,
      totalFrames,
      fileSizeBytes: blob.size,
      hasAudioTrack: useAudioTrack,
      isSample: Boolean(config.isSample),
      createdAt: Date.now(),
    };
  } finally {
    if (videoEncoder && videoEncoder.state !== 'closed') {
      try {
        videoEncoder.close();
      } catch {
        // ignore cleanup error
      }
    }
    if (audioEncoder && audioEncoder.state !== 'closed') {
      try {
        audioEncoder.close();
      } catch {
        // ignore cleanup error
      }
    }
    renderer?.dispose();
  }
}

/**
 * Fallback exporter using MediaRecorder ONLY when WebCodecs VideoEncoder is not available in the browser.
 */
async function runMediaRecorderFallbackExport(params: {
  snapshot: ExportCompositionSnapshot;
  config: ExportVideoConfig;
  capabilities: CodecSupportReport;
  width: number;
  height: number;
  rangeStartSec: number;
  durationSec: number;
  totalFrames: number;
  mixedAudio: AudioBuffer | null;
  startedAtMs: number;
  callbacks: VideoExportCallbacks;
  signal: AbortSignal;
}): Promise<ExportVideoResult> {
  const {
    snapshot,
    config,
    capabilities,
    width,
    height,
    rangeStartSec,
    durationSec,
    totalFrames,
    mixedAudio,
    startedAtMs,
    callbacks,
    signal,
  } = params;

  const isMp4 = capabilities.recommendedEngine === 'mediarecorder-mp4';
  const format: ExportContainerFormat = isMp4 ? 'mp4' : 'webm';
  const mimeType =
    (isMp4 ? capabilities.mediaRecorderMp4Mime : capabilities.mediaRecorderWebmMime) ??
    (isMp4 ? 'video/mp4' : 'video/webm');

  const audioEnvelope = extractOfflineAudioEnvelope(
    mixedAudio,
    config.fps,
    totalFrames,
    rangeStartSec,
  );
  const renderer = new OfflineVideoRenderer(snapshot, {
    width,
    height,
    fps: config.fps,
    framingMode: config.framingMode,
    pixelScalingMode: config.pixelScalingMode,
    audioEnvelope,
  });

  const canvas = renderer.getCanvas();
  const videoStream = canvas.captureStream(config.fps);
  const tracks: MediaStreamTrack[] = [...videoStream.getVideoTracks()];

  let playCtx: AudioContext | null = null;
  let audioSource: AudioBufferSourceNode | null = null;
  let hasAudioTrack = false;

  if (mixedAudio && config.includeAudio) {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (AudioCtx) {
      playCtx = new AudioCtx();
      const dest = playCtx.createMediaStreamDestination();
      audioSource = playCtx.createBufferSource();
      audioSource.buffer = mixedAudio;
      audioSource.connect(dest);
      tracks.push(...dest.stream.getAudioTracks());
      hasAudioTrack = true;
    }
  }

  const combinedStream = new MediaStream(tracks);
  const chunks: BlobPart[] = [];

  try {
    const recorder = new MediaRecorder(combinedStream, {
      mimeType,
      videoBitsPerSecond: config.videoBitrateBps,
      audioBitsPerSecond: config.audioBitrateKbps * 1000,
    });

    const stoppedPromise = new Promise<void>((resolve, reject) => {
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunks.push(ev.data);
      };
      recorder.onerror = () => reject(new Error('Error durante la grabación con MediaRecorder.'));
      recorder.onstop = () => resolve();
    });

    recorder.start(250);
    if (audioSource && playCtx) {
      await playCtx.resume().catch(() => {});
      audioSource.start(0);
    }

    const frameIntervalMs = 1000 / config.fps;
    const wallStart = performance.now();

    for (let frameIdx = 0; frameIdx < totalFrames; frameIdx += 1) {
      if (signal.aborted) {
        if (recorder.state !== 'inactive') recorder.stop();
        throw new DOMException('Exportación cancelada por el usuario.', 'AbortError');
      }

      const timeSec = computeFrameTimestampSec(
        frameIdx,
        totalFrames,
        durationSec,
        config.fps,
        rangeStartSec,
      );
      renderer.renderAt(timeSec);

      if (frameIdx % 4 === 0 || frameIdx === totalFrames - 1) {
        callbacks.onProgress(
          buildProgress(
            'rendering-frames',
            `Renderizando fotograma ${frameIdx + 1} de ${totalFrames}`,
            frameIdx + 1,
            totalFrames,
            14 + ((frameIdx + 1) / totalFrames) * 80,
            startedAtMs,
          ),
        );
        if (callbacks.onPreviewCanvasFrame) {
          callbacks.onPreviewCanvasFrame(canvas, frameIdx);
        }
      }

      const nextTargetMs = wallStart + (frameIdx + 1) * frameIntervalMs;
      const waitMs = Math.max(0, nextTargetMs - performance.now());
      await new Promise((r) => window.setTimeout(r, waitMs));
    }

    callbacks.onProgress(
      buildProgress(
        'finalizing',
        `Finalizando archivo ${format.toUpperCase()}...`,
        totalFrames,
        totalFrames,
        96,
        startedAtMs,
      ),
    );

    if (recorder.state !== 'inactive') recorder.stop();
    await stoppedPromise;

    const blob = new Blob(chunks, { type: mimeType });
    if (blob.size < 256) {
      throw new Error('No se pudo finalizar el archivo de video.');
    }

    const fileName = buildExportFileName(config.fileName, format, Boolean(config.isSample));
    const objectUrl = URL.createObjectURL(blob);

    callbacks.onProgress(
      buildProgress(
        'completed',
        `Archivo ${fileName} listo para descargar.`,
        totalFrames,
        totalFrames,
        100,
        startedAtMs,
      ),
    );

    return {
      blob,
      objectUrl,
      fileName,
      mimeType,
      format,
      engineUsed: capabilities.recommendedEngine,
      videoCodecLabel: capabilities.resolvedVideoCodecLabel,
      audioCodecLabel: hasAudioTrack ? capabilities.resolvedAudioCodecLabel : 'Sin audio',
      width,
      height,
      fps: config.fps,
      durationSec,
      totalFrames,
      fileSizeBytes: blob.size,
      hasAudioTrack,
      isSample: Boolean(config.isSample),
      createdAt: Date.now(),
    };
  } finally {
    try {
      audioSource?.stop();
    } catch {
      // ignore
    }
    await playCtx?.close().catch(() => {});
    combinedStream.getTracks().forEach((t) => t.stop());
    renderer.dispose();
  }
}

function captureCanvasRgbaBytes(
  canvas: HTMLCanvasElement,
  ctx: CanvasRenderingContext2D,
): Uint8Array {
  const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  return new Uint8Array(
    imageData.data.buffer,
    imageData.data.byteOffset,
    imageData.data.byteLength,
  );
}

function concatUint8Arrays(chunks: Uint8Array[]): Uint8Array {
  if (chunks.length === 1) return chunks[0];
  let total = 0;
  for (const c of chunks) total += c.byteLength;
  const out = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.byteLength;
  }
  return out;
}

/**
 * Local FFmpeg streaming export engine (supports AMD AMF GPU `h264_amf` / `hevc_amf`
 * on Windows, NVIDIA NVENC, Intel QSV, and CPU `libx264` / `libvpx-vp9`).
 */
async function runLocalFfmpegExport(params: {
  snapshot: ExportCompositionSnapshot;
  config: ExportVideoConfig;
  width: number;
  height: number;
  rangeStartSec: number;
  durationSec: number;
  totalFrames: number;
  mixedAudio: AudioBuffer | null;
  startedAtMs: number;
  callbacks: VideoExportCallbacks;
  signal: AbortSignal;
}): Promise<ExportVideoResult> {
  const {
    snapshot,
    config,
    width,
    height,
    rangeStartSec,
    durationSec,
    totalFrames,
    mixedAudio,
    startedAtMs,
    callbacks,
    signal,
  } = params;

  const format: ExportContainerFormat = config.format;
  const mimeType = format === 'mp4' ? 'video/mp4' : 'video/webm';

  let sessionId: string | null = null;
  let renderer: OfflineVideoRenderer | null = null;
  let finishedSuccessfully = false;
  const handlePageHide = () => {
    if (sessionId && !finishedSuccessfully) {
      try {
        void fetch(`/api/export/session/${encodeURIComponent(sessionId)}`, {
          method: 'DELETE',
          keepalive: true,
        });
      } catch {
        // ignore unload cleanup error
      }
    }
  };
  if (typeof window !== 'undefined') {
    window.addEventListener('pagehide', handlePageHide);
  }

  try {
    const started = await startLocalFfmpegSession(
      {
        width,
        height,
        fps: config.fps,
        format,
        videoBitrateBps: config.videoBitrateBps,
        audioBitrateKbps: config.audioBitrateKbps,
        includeAudio: Boolean(mixedAudio && config.includeAudio),
        encoder: config.ffmpegEncoder,
        quality: config.quality,
      },
      signal,
    );
    sessionId = started.sessionId;

    // Upload lossless 16-bit PCM stereo WAV track first so FFmpeg muxes video+audio in one pass
    const hasAudioTrack = Boolean(mixedAudio && config.includeAudio);
    if (hasAudioTrack && mixedAudio) {
      callbacks.onProgress(
        buildProgress(
          'processing-audio',
          `Transfiriendo pista de audio a FFmpeg local (${started.resolvedEncoderLabel})...`,
          0,
          totalFrames,
          10,
          startedAtMs,
        ),
      );
      const ch0 = mixedAudio.getChannelData(0);
      const ch1 = mixedAudio.numberOfChannels > 1 ? mixedAudio.getChannelData(1) : ch0;
      const wavBytes = encodePcmToWavBytes(ch0, ch1, mixedAudio.sampleRate);
      await uploadLocalFfmpegAudioWav(sessionId, wavBytes, signal);
    }
    throwIfAborted(signal);

    const audioEnvelope = extractOfflineAudioEnvelope(
      mixedAudio,
      config.fps,
      totalFrames,
      rangeStartSec,
    );

    renderer = new OfflineVideoRenderer(snapshot, {
      width,
      height,
      fps: config.fps,
      framingMode: config.framingMode,
      pixelScalingMode: config.pixelScalingMode,
      audioEnvelope,
      willReadFrequently: true,
    });

    const canvas = renderer.getCanvas();
    const ctx = canvas.getContext('2d', { alpha: false, willReadFrequently: true });
    if (!ctx) {
      throw new Error('No se pudo leer el contexto 2D del lienzo de renderizado.');
    }

    const pendingBatch: Uint8Array[] = [];
    let pendingBytes = 0;
    const MAX_BATCH_BYTES = 4 * 1024 * 1024;
    const MAX_BATCH_FRAMES = 12;
    let lastProgressEmitMs = 0;

    const flushBatch = async () => {
      if (pendingBatch.length === 0 || !sessionId) return;
      const merged = concatUint8Arrays(pendingBatch);
      pendingBatch.length = 0;
      pendingBytes = 0;
      await pushLocalFfmpegFrameBatch(sessionId, merged, signal);
    };

    for (let frameIdx = 0; frameIdx < totalFrames; frameIdx += 1) {
      throwIfAborted(signal);

      const timeSec = computeFrameTimestampSec(
        frameIdx,
        totalFrames,
        durationSec,
        config.fps,
        rangeStartSec,
      );
      renderer.renderAt(timeSec);

      const rgbaBytes = captureCanvasRgbaBytes(canvas, ctx);
      pendingBatch.push(rgbaBytes);
      pendingBytes += rgbaBytes.byteLength;

      const isLast = frameIdx === totalFrames - 1;
      if (
        pendingBatch.length >= MAX_BATCH_FRAMES ||
        pendingBytes >= MAX_BATCH_BYTES ||
        isLast
      ) {
        await flushBatch();
      }

      const now = performance.now();
      if (frameIdx === 0 || isLast || now - lastProgressEmitMs >= 140) {
        lastProgressEmitMs = now;
        const pct = 12 + ((frameIdx + 1) / totalFrames) * 76;
        callbacks.onProgress(
          buildProgress(
            'rendering-frames',
            `Codificando con ${started.resolvedEncoderLabel} · fotograma ${frameIdx + 1} de ${totalFrames}`,
            frameIdx + 1,
            totalFrames,
            pct,
            startedAtMs,
          ),
        );
        if (callbacks.onPreviewCanvasFrame) {
          callbacks.onPreviewCanvasFrame(canvas, frameIdx);
        }
        await yieldToMainThread();
      }
    }

    throwIfAborted(signal);

    callbacks.onProgress(
      buildProgress(
        'encoding',
        `Finalizando codificación ${started.resolvedEncoderLabel}...`,
        totalFrames,
        totalFrames,
        91,
        startedAtMs,
      ),
    );

    const finished = await finishLocalFfmpegSession(sessionId, signal);
    throwIfAborted(signal);

    callbacks.onProgress(
      buildProgress(
        'finalizing',
        `Preparando descarga ${format.toUpperCase()} desde FFmpeg local...`,
        totalFrames,
        totalFrames,
        96,
        startedAtMs,
      ),
    );

    const blob = await downloadLocalFfmpegVideoBlob(sessionId, mimeType, signal);
    if (blob.size < 256) {
      throw new Error('FFmpeg local generó un archivo vacío.');
    }

    finishedSuccessfully = true;
    const fileName = buildExportFileName(config.fileName, format, Boolean(config.isSample));
    const objectUrl = URL.createObjectURL(blob);

    callbacks.onProgress(
      buildProgress(
        'completed',
        `Archivo ${fileName} listo (${finished.encoderLabel}).`,
        totalFrames,
        totalFrames,
        100,
        startedAtMs,
      ),
    );

    const audioCodecLabel = finished.hasAudioTrack
      ? format === 'mp4'
        ? `AAC ${config.audioBitrateKbps} kbps (48 kHz)`
        : `Opus ${config.audioBitrateKbps} kbps (48 kHz)`
      : 'Sin audio';

    return {
      blob,
      objectUrl,
      fileName,
      mimeType,
      format,
      engineUsed: 'ffmpeg-local',
      videoCodecLabel: `FFmpeg (${finished.encoderUsed})`,
      audioCodecLabel,
      accelerationLabel: finished.encoderLabel,
      width,
      height,
      fps: config.fps,
      durationSec,
      totalFrames,
      fileSizeBytes: blob.size,
      hasAudioTrack: finished.hasAudioTrack,
      isSample: Boolean(config.isSample),
      createdAt: Date.now(),
    };
  } finally {
    if (typeof window !== 'undefined') {
      window.removeEventListener('pagehide', handlePageHide);
    }
    renderer?.dispose();
    if (sessionId && !finishedSuccessfully) {
      void abortLocalFfmpegSession(sessionId);
    }
  }
}

/**
 * Main controlled export entry point.
 * Operates exclusively on an immutable logical copy (`snapshot`) so the live project is never modified.
 */
export async function runVideoExportPipeline(
  snapshot: ExportCompositionSnapshot,
  config: ExportVideoConfig,
  callbacks: VideoExportCallbacks,
  signal: AbortSignal,
): Promise<ExportVideoResult> {
  const startedAtMs = performance.now();
  const { width, height } = normalizeExportDimensions(config.width, config.height);
  const rangeStartSec = Math.max(0, config.rangeStartSec ?? 0);
  const durationSec = Math.max(
    0.3,
    Math.min(
      Math.max(0.3, snapshot.durationSec - rangeStartSec),
      config.rangeDurationSec ?? snapshot.durationSec,
    ),
  );
  const totalFrames = calculateExactFrameCount(durationSec, config.fps);

  const isLocalFfmpeg = config.renderEngine === 'local-ffmpeg';

  // Step 1: Prepare & probe capabilities
  callbacks.onProgress(
    buildProgress(
      'preparing',
      isLocalFfmpeg
        ? 'Validando composición y conectando con FFmpeg local...'
        : 'Validando composición y verificando aceleración WebCodecs...',
      0,
      totalFrames,
      2,
      startedAtMs,
    ),
  );
  throwIfAborted(signal);

  const [capabilities, localFfmpegCaps] = await Promise.all([
    isLocalFfmpeg
      ? Promise.resolve(null)
      : detectExportCapabilities(
          width,
          height,
          config.fps,
          config.videoBitrateBps,
          config.format,
          config.hardwareAcceleration,
        ),
    isLocalFfmpeg ? fetchLocalFfmpegCapabilities(false) : Promise.resolve(null),
  ]);
  throwIfAborted(signal);

  const issues = validateExportProjectSnapshot(
    snapshot,
    { ...config, width, height },
    capabilities,
    localFfmpegCaps,
  );
  const blockingError = issues.find((i) => i.severity === 'error');
  if (blockingError) {
    throw new Error(`${blockingError.title}: ${blockingError.detail}`);
  }

  // Step 2: Ensure fonts are ready before painting any subtitle canvas frame
  callbacks.onProgress(
    buildProgress(
      'loading-resources',
      'Preparando fuentes pixel art, escenarios y spritesheets...',
      0,
      totalFrames,
      5,
      startedAtMs,
    ),
  );
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    await document.fonts.ready.catch(() => {});
  }
  throwIfAborted(signal);

  // Step 3: Offline multi-track audio mixing
  let mixedAudio: AudioBuffer | null = null;
  if (config.includeAudio) {
    callbacks.onProgress(
      buildProgress(
        'processing-audio',
        'Mezclando pistas de audio, volúmenes y fundidos...',
        0,
        totalFrames,
        8,
        startedAtMs,
      ),
    );
    const mixed = await renderMixedAudioTrack(
      snapshot,
      rangeStartSec,
      durationSec,
      config.audioSampleRateHz,
      signal,
    );
    mixedAudio = mixed.buffer;
  }
  throwIfAborted(signal);

  // Step 4A: Local FFmpeg streaming mode (AMD AMF GPU / NVENC / QSV / CPU)
  if (isLocalFfmpeg) {
    return runLocalFfmpegExport({
      snapshot,
      config: { ...config, width, height },
      width,
      height,
      rangeStartSec,
      durationSec,
      totalFrames,
      mixedAudio,
      startedAtMs,
      callbacks,
      signal,
    });
  }

  // Step 4B: Deterministic WebCodecs export (with GPU/CPU hardwareAcceleration) or MediaRecorder fallback
  if (
    capabilities &&
    (capabilities.recommendedEngine === 'webcodecs-mp4' ||
      capabilities.recommendedEngine === 'webcodecs-webm')
  ) {
    return runWebCodecsExport({
      snapshot,
      config: { ...config, width, height },
      capabilities,
      width,
      height,
      rangeStartSec,
      durationSec,
      totalFrames,
      mixedAudio,
      startedAtMs,
      callbacks,
      signal,
    });
  }

  if (
    capabilities &&
    (capabilities.recommendedEngine === 'mediarecorder-mp4' ||
      capabilities.recommendedEngine === 'mediarecorder-webm')
  ) {
    return runMediaRecorderFallbackExport({
      snapshot,
      config: { ...config, width, height },
      capabilities,
      width,
      height,
      rangeStartSec,
      durationSec,
      totalFrames,
      mixedAudio,
      startedAtMs,
      callbacks,
      signal,
    });
  }

  throw new Error(
    'El navegador no admite ninguno de los codificadores de video requeridos (WebCodecs / MediaRecorder).',
  );
}
