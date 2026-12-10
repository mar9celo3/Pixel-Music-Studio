/**
 * localFfmpegService — Browser client for the same-origin local FFmpeg rendering API
 * (`/api/export/*`) supporting AMD AMF (`h264_amf`, `hevc_amf`) on Windows as well as
 * NVIDIA NVENC, Intel QSV, and CPU (`libx264` / `libvpx-vp9`) fallback.
 */

import type {
  ExportAudioBitrateKbps,
  ExportContainerFormat,
  ExportFps,
  ExportQualityProfileId,
  FfmpegEncoderId,
  LocalFfmpegCapabilities,
} from '../types/export';

export interface StartFfmpegSessionResponse {
  sessionId: string;
  resolvedEncoder: Exclude<FfmpegEncoderId, 'auto'>;
  resolvedEncoderLabel: string;
  isGpuHardware: boolean;
  fallbackNote: string | null;
}

export interface FinishFfmpegSessionResponse {
  ok: true;
  fileSizeBytes: number;
  encoderUsed: Exclude<FfmpegEncoderId, 'auto'>;
  encoderLabel: string;
  isGpuHardware: boolean;
  format: ExportContainerFormat;
  hasAudioTrack: boolean;
}

const OFFLINE_FALLBACK_CAPS: LocalFfmpegCapabilities = {
  serverReachable: false,
  ffmpegAvailable: false,
  ffmpegVersion: null,
  platform: null,
  encoders: {
    h264_amf: false,
    hevc_amf: false,
    h264_nvenc: false,
    h264_qsv: false,
    libx264: false,
    libvpx_vp9: false,
    aac: false,
    libopus: false,
  },
  recommendedMp4Encoder: null,
  recommendedWebmEncoder: null,
  recommendedLabel: 'Servidor local no detectado',
  installHint:
    'Ejecuta INICIAR.bat en tu PC Windows (con FFmpeg instalado: winget install Gyan.FFmpeg) para activar GPU AMD AMF local.',
};

async function readApiError(res: Response, fallback: string): Promise<string> {
  try {
    const data = (await res.json()) as { error?: string };
    if (data && typeof data.error === 'string' && data.error.trim().length > 0) {
      return data.error;
    }
  } catch {
    // ignore non-json
  }
  return fallback;
}

export async function fetchLocalFfmpegCapabilities(
  refresh = false,
): Promise<LocalFfmpegCapabilities> {
  if (typeof fetch !== 'function') return OFFLINE_FALLBACK_CAPS;
  try {
    const url = refresh ? '/api/export/capabilities?refresh=1' : '/api/export/capabilities';
    const res = await fetch(url, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      cache: 'no-store',
    });
    if (!res.ok) return OFFLINE_FALLBACK_CAPS;
    const data = (await res.json()) as LocalFfmpegCapabilities;
    if (typeof data !== 'object' || data === null || typeof data.ffmpegAvailable !== 'boolean') {
      return OFFLINE_FALLBACK_CAPS;
    }
    return data;
  } catch {
    return OFFLINE_FALLBACK_CAPS;
  }
}

export async function startLocalFfmpegSession(
  payload: {
    width: number;
    height: number;
    fps: ExportFps;
    format: ExportContainerFormat;
    videoBitrateBps: number;
    audioBitrateKbps: ExportAudioBitrateKbps;
    includeAudio: boolean;
    encoder: FfmpegEncoderId;
    quality: ExportQualityProfileId;
  },
  signal: AbortSignal,
): Promise<StartFfmpegSessionResponse> {
  const res = await fetch('/api/export/session/start', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    signal,
  });
  if (!res.ok) {
    throw new Error(
      await readApiError(res, 'No se pudo iniciar la sesión de codificación local FFmpeg.'),
    );
  }
  return (await res.json()) as StartFfmpegSessionResponse;
}

export async function uploadLocalFfmpegAudioWav(
  sessionId: string,
  wavBytes: Uint8Array,
  signal: AbortSignal,
): Promise<void> {
  const res = await fetch(`/api/export/session/${encodeURIComponent(sessionId)}/audio`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/octet-stream' },
    body: wavBytes as unknown as BodyInit,
    signal,
  });
  if (!res.ok) {
    throw new Error(
      await readApiError(res, 'No se pudo enviar la pista de audio mezclada a FFmpeg local.'),
    );
  }
}

export async function pushLocalFfmpegFrameBatch(
  sessionId: string,
  concatenatedPngBytes: Uint8Array,
  signal: AbortSignal,
): Promise<void> {
  const res = await fetch(`/api/export/session/${encodeURIComponent(sessionId)}/frames`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/octet-stream' },
    body: concatenatedPngBytes as unknown as BodyInit,
    signal,
  });
  if (!res.ok) {
    throw new Error(
      await readApiError(res, 'Error al enviar fotogramas al codificador FFmpeg local.'),
    );
  }
}

export async function finishLocalFfmpegSession(
  sessionId: string,
  signal: AbortSignal,
): Promise<FinishFfmpegSessionResponse> {
  const res = await fetch(`/api/export/session/${encodeURIComponent(sessionId)}/finish`, {
    method: 'POST',
    signal,
  });
  if (!res.ok) {
    throw new Error(
      await readApiError(res, 'FFmpeg local no pudo finalizar la codificación del video.'),
    );
  }
  return (await res.json()) as FinishFfmpegSessionResponse;
}

export async function downloadLocalFfmpegVideoBlob(
  sessionId: string,
  expectedMime: string,
  signal: AbortSignal,
): Promise<Blob> {
  const res = await fetch(`/api/export/session/${encodeURIComponent(sessionId)}/download`, {
    method: 'GET',
    signal,
  });
  if (!res.ok) {
    throw new Error(
      await readApiError(res, 'No se pudo descargar el video renderizado por FFmpeg local.'),
    );
  }
  const buf = await res.arrayBuffer();
  return new Blob([buf], { type: expectedMime });
}

export async function abortLocalFfmpegSession(sessionId: string): Promise<void> {
  try {
    await fetch(`/api/export/session/${encodeURIComponent(sessionId)}`, {
      method: 'DELETE',
    });
  } catch {
    // ignore cleanup failures
  }
}
