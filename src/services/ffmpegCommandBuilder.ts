/**
 * ffmpegCommandBuilder — Pure, strictly-allowlisted FFmpeg capability parser,
 * AMD AMF / NVENC / QSV / CPU encoder resolver, CLI argument builder, and
 * 16-bit stereo WAV encoder shared by `server.ts`, the browser export client,
 * and deterministic unit tests.
 */

import type {
  ExportAudioBitrateKbps,
  ExportContainerFormat,
  ExportFps,
  ExportQualityProfileId,
  FfmpegEncoderId,
  LocalFfmpegCapabilities,
} from '../types/export.ts';

export const ALLOWED_FFMPEG_ENCODERS: readonly FfmpegEncoderId[] = [
  'auto',
  'h264_amf',
  'hevc_amf',
  'h264_nvenc',
  'h264_qsv',
  'libx264',
  'libvpx-vp9',
] as const;

export const ALLOWED_FFMPEG_FPS: readonly ExportFps[] = [24, 25, 30, 50, 60] as const;

export const ALLOWED_FFMPEG_AUDIO_KBPS: readonly ExportAudioBitrateKbps[] = [
  96, 128, 192, 256, 320,
] as const;

export const ALLOWED_FFMPEG_QUALITIES: readonly ExportQualityProfileId[] = [
  'economic',
  'standard',
  'high',
  'maximum',
] as const;

export const FFMPEG_ENCODER_LABELS: Record<FfmpegEncoderId, string> = {
  auto: 'Automático (Prioriza AMD AMF GPU)',
  h264_amf: 'AMD GPU — H.264 AMF (Windows)',
  hevc_amf: 'AMD GPU — H.265 / HEVC AMF (Windows)',
  h264_nvenc: 'NVIDIA GPU — H.264 NVENC',
  h264_qsv: 'Intel GPU — H.264 QuickSync',
  libx264: 'CPU — H.264 (libx264)',
  'libvpx-vp9': 'CPU — VP9 WebM (libvpx-vp9)',
};

export interface FfmpegSessionRequest {
  width: number;
  height: number;
  fps: ExportFps;
  format: ExportContainerFormat;
  videoBitrateBps: number;
  audioBitrateKbps: ExportAudioBitrateKbps;
  includeAudio: boolean;
  encoder: FfmpegEncoderId;
  quality: ExportQualityProfileId;
}

export type ResolvedConcreteEncoder = Exclude<FfmpegEncoderId, 'auto'>;

export function parseFfmpegVersionLine(stdout: string): string | null {
  const firstLine = stdout.split(/\r?\n/).find((line) => line.trim().length > 0);
  if (!firstLine) return null;
  const match = firstLine.match(/ffmpeg version\s+([^\s]+)/i);
  return match ? match[1] : firstLine.trim().slice(0, 64);
}

export function computeRecommendedFfmpegEncoders(
  encoders: LocalFfmpegCapabilities['encoders'],
): {
  recommendedMp4Encoder: ResolvedConcreteEncoder | null;
  recommendedWebmEncoder: ResolvedConcreteEncoder | null;
  recommendedLabel: string;
} {
  // Priority order for MP4: AMD AMF first (explicitly requested for AMD Windows!),
  // then NVIDIA NVENC, Intel QSV, then universal CPU libx264.
  let recommendedMp4Encoder: ResolvedConcreteEncoder | null = null;
  if (encoders.h264_amf) recommendedMp4Encoder = 'h264_amf';
  else if (encoders.hevc_amf) recommendedMp4Encoder = 'hevc_amf';
  else if (encoders.h264_nvenc) recommendedMp4Encoder = 'h264_nvenc';
  else if (encoders.h264_qsv) recommendedMp4Encoder = 'h264_qsv';
  else if (encoders.libx264) recommendedMp4Encoder = 'libx264';

  const recommendedWebmEncoder: ResolvedConcreteEncoder | null = encoders.libvpx_vp9
    ? 'libvpx-vp9'
    : null;

  const recommendedLabel = recommendedMp4Encoder
    ? FFMPEG_ENCODER_LABELS[recommendedMp4Encoder]
    : recommendedWebmEncoder
      ? FFMPEG_ENCODER_LABELS[recommendedWebmEncoder]
      : 'Sin codificador de video compatible';

  return {
    recommendedMp4Encoder,
    recommendedWebmEncoder,
    recommendedLabel,
  };
}

/**
 * Parses `ffmpeg -hide_banner -encoders` output to detect AMD AMF, NVENC, QSV,
 * libx264, libvpx-vp9, AAC, and libopus availability.
 */
export function parseFfmpegEncodersOutput(
  encodersStdout: string,
  versionStdout: string,
  platform: string,
): LocalFfmpegCapabilities {
  const hasEncoder = (name: string): boolean => {
    const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(`^\\s*[VAS][.A-Z]{5}\\s+${escaped}\\b`, 'm');
    return regex.test(encodersStdout);
  };

  const encoders = {
    h264_amf: hasEncoder('h264_amf'),
    hevc_amf: hasEncoder('hevc_amf'),
    h264_nvenc: hasEncoder('h264_nvenc'),
    h264_qsv: hasEncoder('h264_qsv'),
    libx264: hasEncoder('libx264'),
    libvpx_vp9: hasEncoder('libvpx-vp9'),
    aac: hasEncoder('aac'),
    libopus: hasEncoder('libopus'),
  };

  const recommended = computeRecommendedFfmpegEncoders(encoders);

  return {
    serverReachable: true,
    ffmpegAvailable: true,
    ffmpegVersion: parseFfmpegVersionLine(versionStdout),
    platform,
    encoders,
    ...recommended,
    installHint: null,
  };
}

/**
 * Updates parsed FFmpeg capabilities with real runtime GPU initialization probe results
 * so compiled-in GPU encoders without physical hardware/drivers are never falsely selected.
 */
export function applyVerifiedHardwareEncoders(
  caps: LocalFfmpegCapabilities,
  verified: Partial<Pick<LocalFfmpegCapabilities['encoders'], 'h264_amf' | 'hevc_amf' | 'h264_nvenc' | 'h264_qsv'>>,
): LocalFfmpegCapabilities {
  const encoders: LocalFfmpegCapabilities['encoders'] = {
    ...caps.encoders,
    h264_amf: verified.h264_amf ?? caps.encoders.h264_amf,
    hevc_amf: verified.hevc_amf ?? caps.encoders.hevc_amf,
    h264_nvenc: verified.h264_nvenc ?? caps.encoders.h264_nvenc,
    h264_qsv: verified.h264_qsv ?? caps.encoders.h264_qsv,
  };
  const recommended = computeRecommendedFfmpegEncoders(encoders);
  return {
    ...caps,
    encoders,
    ...recommended,
  };
}

export function isEncoderAvailableInReport(
  encoder: ResolvedConcreteEncoder,
  caps: LocalFfmpegCapabilities,
): boolean {
  switch (encoder) {
    case 'h264_amf':
      return caps.encoders.h264_amf;
    case 'hevc_amf':
      return caps.encoders.hevc_amf;
    case 'h264_nvenc':
      return caps.encoders.h264_nvenc;
    case 'h264_qsv':
      return caps.encoders.h264_qsv;
    case 'libx264':
      return caps.encoders.libx264;
    case 'libvpx-vp9':
      return caps.encoders.libvpx_vp9;
  }
}

/**
 * Resolves the concrete FFmpeg video encoder to run, prioritizing AMD AMF on Windows
 * when `requestedEncoder === 'auto'`, and safely falling back when a specific GPU
 * encoder is unavailable on the host machine.
 */
export function resolveFfmpegVideoEncoder(
  requestedEncoder: FfmpegEncoderId,
  format: ExportContainerFormat,
  caps: LocalFfmpegCapabilities,
): {
  encoder: ResolvedConcreteEncoder;
  label: string;
  isGpuHardware: boolean;
  fallbackNote: string | null;
} {
  if (format === 'webm') {
    if (caps.encoders.libvpx_vp9) {
      return {
        encoder: 'libvpx-vp9',
        label: FFMPEG_ENCODER_LABELS['libvpx-vp9'],
        isGpuHardware: false,
        fallbackNote:
          requestedEncoder !== 'auto' && requestedEncoder !== 'libvpx-vp9'
            ? 'El contenedor WebM usa VP9 (libvpx-vp9); para GPU AMD AMF selecciona formato MP4.'
            : null,
      };
    }
    throw new Error('FFmpeg local no tiene soporte para libvpx-vp9 (WebM). Cambia el formato a MP4.');
  }

  // MP4 container
  if (
    requestedEncoder !== 'auto' &&
    requestedEncoder !== 'libvpx-vp9' &&
    isEncoderAvailableInReport(requestedEncoder, caps)
  ) {
    return {
      encoder: requestedEncoder,
      label: FFMPEG_ENCODER_LABELS[requestedEncoder],
      isGpuHardware: requestedEncoder !== 'libx264',
      fallbackNote: null,
    };
  }

  if (caps.recommendedMp4Encoder) {
    const fellBack =
      requestedEncoder !== 'auto' && requestedEncoder !== caps.recommendedMp4Encoder;
    return {
      encoder: caps.recommendedMp4Encoder,
      label: FFMPEG_ENCODER_LABELS[caps.recommendedMp4Encoder],
      isGpuHardware: caps.recommendedMp4Encoder !== 'libx264',
      fallbackNote: fellBack
        ? `El codificador ${requestedEncoder} no está disponible en este equipo; se usará ${FFMPEG_ENCODER_LABELS[caps.recommendedMp4Encoder]}.`
        : null,
    };
  }

  throw new Error(
    'No se encontró un codificador H.264/HEVC compatible en tu instalación local de FFmpeg.',
  );
}

/**
 * Strictly validates an untrusted JSON payload for starting a local FFmpeg session.
 */
export function validateFfmpegSessionRequest(raw: unknown): FfmpegSessionRequest {
  if (!raw || typeof raw !== 'object') {
    throw new Error('Configuración de exportación FFmpeg inválida.');
  }
  const obj = raw as Record<string, unknown>;

  const rawWidth = Number(obj.width);
  const rawHeight = Number(obj.height);
  if (
    !Number.isInteger(rawWidth) ||
    !Number.isInteger(rawHeight) ||
    rawWidth < 256 ||
    rawWidth > 3840 ||
    rawHeight < 256 ||
    rawHeight > 3840 ||
    rawWidth % 2 !== 0 ||
    rawHeight % 2 !== 0
  ) {
    throw new Error('Dimensiones de video fuera de rango (256..3840, valores pares).');
  }

  const fps = Number(obj.fps) as ExportFps;
  if (!ALLOWED_FFMPEG_FPS.includes(fps)) {
    throw new Error('FPS inválido para exportación FFmpeg.');
  }

  const format = obj.format === 'webm' ? 'webm' : obj.format === 'mp4' ? 'mp4' : null;
  if (!format) {
    throw new Error('Formato de contenedor inválido (solo mp4 o webm).');
  }

  const rawBitrate = Math.round(Number(obj.videoBitrateBps));
  if (!Number.isFinite(rawBitrate) || rawBitrate < 500_000 || rawBitrate > 50_000_000) {
    throw new Error('Bitrate de video fuera de rango seguro (0.5–50 Mbps).');
  }

  const audioBitrateKbps = Number(obj.audioBitrateKbps) as ExportAudioBitrateKbps;
  if (!ALLOWED_FFMPEG_AUDIO_KBPS.includes(audioBitrateKbps)) {
    throw new Error('Bitrate de audio inválido.');
  }

  const encoder = String(obj.encoder ?? 'auto') as FfmpegEncoderId;
  if (!ALLOWED_FFMPEG_ENCODERS.includes(encoder)) {
    throw new Error('Codificador FFmpeg no permitido.');
  }

  const quality = String(obj.quality ?? 'high') as ExportQualityProfileId;
  if (!ALLOWED_FFMPEG_QUALITIES.includes(quality)) {
    throw new Error('Perfil de calidad FFmpeg inválido.');
  }

  return {
    width: rawWidth,
    height: rawHeight,
    fps,
    format,
    videoBitrateBps: rawBitrate,
    audioBitrateKbps,
    includeAudio: Boolean(obj.includeAudio),
    encoder,
    quality,
  };
}

/**
 * Builds an injection-safe argument array for `spawn('ffmpeg', args, { shell: false })`.
 * Every value is derived strictly from validated enums and bounded integers.
 */
export function buildFfmpegExportArgs(params: {
  request: FfmpegSessionRequest;
  resolvedEncoder: ResolvedConcreteEncoder;
  audioWavPath: string | null;
  outputPath: string;
}): string[] {
  const { request, resolvedEncoder, audioWavPath, outputPath } = params;
  const bitrateK = Math.max(500, Math.round(request.videoBitrateBps / 1000));
  const maxrateK = Math.round(bitrateK * 1.35);
  const bufsizeK = Math.round(bitrateK * 2);

  const args: string[] = [
    '-y',
    '-hide_banner',
    '-loglevel',
    'error',
    // Lossless zero-compression raw RGBA pipe straight from canvas to GPU/CPU encoder
    '-f',
    'rawvideo',
    '-pix_fmt',
    'rgba',
    '-video_size',
    `${request.width}x${request.height}`,
    '-framerate',
    String(request.fps),
    '-i',
    'pipe:0',
  ];

  if (audioWavPath) {
    args.push('-i', audioWavPath);
  }

  // Video encoder configuration
  switch (resolvedEncoder) {
    case 'h264_amf': {
      const amfQuality =
        request.quality === 'economic'
          ? 'speed'
          : request.quality === 'standard'
            ? 'balanced'
            : 'quality';
      args.push(
        '-c:v',
        'h264_amf',
        '-usage',
        'transcoding',
        '-quality',
        amfQuality,
        '-rc',
        'vbr_peak',
        '-b:v',
        `${bitrateK}k`,
        '-maxrate',
        `${maxrateK}k`,
        '-bufsize',
        `${bufsizeK}k`,
        '-pix_fmt',
        'yuv420p',
      );
      break;
    }
    case 'hevc_amf': {
      const amfQuality =
        request.quality === 'economic'
          ? 'speed'
          : request.quality === 'standard'
            ? 'balanced'
            : 'quality';
      args.push(
        '-c:v',
        'hevc_amf',
        '-usage',
        'transcoding',
        '-quality',
        amfQuality,
        '-b:v',
        `${bitrateK}k`,
        '-maxrate',
        `${maxrateK}k`,
        '-pix_fmt',
        'yuv420p',
        '-tag:v',
        'hvc1',
      );
      break;
    }
    case 'h264_nvenc': {
      const preset =
        request.quality === 'economic' ? 'p3' : request.quality === 'maximum' ? 'p6' : 'p5';
      args.push(
        '-c:v',
        'h264_nvenc',
        '-preset',
        preset,
        '-b:v',
        `${bitrateK}k`,
        '-maxrate',
        `${maxrateK}k`,
        '-pix_fmt',
        'yuv420p',
      );
      break;
    }
    case 'h264_qsv': {
      args.push(
        '-c:v',
        'h264_qsv',
        '-b:v',
        `${bitrateK}k`,
        '-maxrate',
        `${maxrateK}k`,
        '-pix_fmt',
        'nv12',
      );
      break;
    }
    case 'libvpx-vp9': {
      const cpuUsed = request.quality === 'economic' ? '6' : request.quality === 'maximum' ? '2' : '4';
      args.push(
        '-c:v',
        'libvpx-vp9',
        '-b:v',
        `${bitrateK}k`,
        '-deadline',
        'realtime',
        '-cpu-used',
        cpuUsed,
        '-pix_fmt',
        'yuv420p',
      );
      break;
    }
    case 'libx264':
    default: {
      const preset =
        request.quality === 'economic'
          ? 'veryfast'
          : request.quality === 'standard'
            ? 'fast'
            : request.quality === 'maximum'
              ? 'slow'
              : 'medium';
      args.push(
        '-c:v',
        'libx264',
        '-preset',
        preset,
        '-b:v',
        `${bitrateK}k`,
        '-maxrate',
        `${maxrateK}k`,
        '-bufsize',
        `${bufsizeK}k`,
        '-pix_fmt',
        'yuv420p',
      );
      break;
    }
  }

  // Exact output framerate & keyframe interval
  args.push('-r', String(request.fps), '-g', String(Math.max(15, request.fps * 2)));

  // Audio stream configuration
  if (audioWavPath) {
    if (request.format === 'mp4') {
      args.push(
        '-c:a',
        'aac',
        '-b:a',
        `${request.audioBitrateKbps}k`,
        '-ar',
        '48000',
        '-ac',
        '2',
        '-shortest',
      );
    } else {
      args.push(
        '-c:a',
        'libopus',
        '-b:a',
        `${request.audioBitrateKbps}k`,
        '-ar',
        '48000',
        '-ac',
        '2',
        '-shortest',
      );
    }
  } else {
    args.push('-an');
  }

  if (request.format === 'mp4') {
    args.push('-movflags', '+faststart');
  }

  args.push(outputPath);
  return args;
}

/**
 * Encodes stereo Float32 PCM channels into a standard 16-bit signed PCM RIFF/WAVE Uint8Array
 * so the mixed audio track can be streamed directly to local FFmpeg with zero quality loss.
 */
export function encodePcmToWavBytes(
  left: Float32Array,
  right: Float32Array | null,
  sampleRate: number,
): Uint8Array {
  const numFrames = left.length;
  const numChannels = 2;
  const bitsPerSample = 16;
  const blockAlign = (numChannels * bitsPerSample) / 8;
  const byteRate = sampleRate * blockAlign;
  const dataSize = numFrames * blockAlign;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  const writeAscii = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i += 1) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeAscii(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeAscii(8, 'WAVE');
  writeAscii(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // Linear PCM format
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitsPerSample, true);
  writeAscii(36, 'data');
  view.setUint32(40, dataSize, true);

  const chR = right ?? left;
  let offset = 44;
  for (let i = 0; i < numFrames; i += 1) {
    const sL = Math.max(-1, Math.min(1, left[i] ?? 0));
    const sR = Math.max(-1, Math.min(1, chR[i] ?? 0));
    view.setInt16(offset, sL < 0 ? Math.round(sL * 0x8000) : Math.round(sL * 0x7fff), true);
    view.setInt16(offset + 2, sR < 0 ? Math.round(sR * 0x8000) : Math.round(sR * 0x7fff), true);
    offset += 4;
  }

  return new Uint8Array(buffer);
}
