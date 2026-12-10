/**
 * exportConfigService — Pure deterministic calculations for frame counts, aspect ratios,
 * bitrates, file size estimation, memory assessment, pre-flight validation, review checkpoints,
 * and real browser WebCodecs / MediaRecorder codec probing.
 */

import { getDemoLayerAssetKey, isHdDemoScene } from './demoScenarios';
import { formatFileSize } from './audioService';
import {
  QUALITY_PROFILES,
  type CodecSupportReport,
  type ExportCompositionSnapshot,
  type ExportContainerFormat,
  type ExportFileSizeEstimate,
  type ExportFps,
  type ExportHardwarePreference,
  type ExportMemoryAssessment,
  type ExportQualityProfileId,
  type ExportReviewCheckpoint,
  type ExportValidationIssue,
  type ExportVideoConfig,
  type LocalFfmpegCapabilities,
} from '../types/export';
import type { PreviewAspectRatio } from '../types/style';

export const MIN_EXPORT_DIMENSION = 256;
export const MAX_EXPORT_DIMENSION = 3840;

/**
 * Computes exact deterministic frame count for a given duration and FPS.
 * Example: 60s at 30 FPS => 1800 frames.
 */
export function calculateExactFrameCount(durationSec: number, fps: number): number {
  const safeDur = Math.max(0.1, Number.isFinite(durationSec) ? durationSec : 1);
  const safeFps = Math.max(1, Math.min(120, Math.round(Number.isFinite(fps) ? fps : 30)));
  return Math.max(1, Math.round(safeDur * safeFps));
}

/**
 * Computes the exact deterministic timestamp (seconds) for frameIndex within [rangeStartSec, rangeStartSec + durationSec].
 */
export function computeFrameTimestampSec(
  frameIndex: number,
  totalFrames: number,
  durationSec: number,
  fps: number,
  rangeStartSec = 0,
): number {
  const clampedIdx = Math.max(0, Math.min(Math.max(0, totalFrames - 1), frameIndex));
  if (totalFrames <= 1) return Math.max(0, rangeStartSec);
  const nominal = clampedIdx / Math.max(1, fps);
  const clampedLocal = Math.min(Math.max(0, durationSec), nominal);
  return Math.round((Math.max(0, rangeStartSec) + clampedLocal) * 1_000_000) / 1_000_000;
}

/**
 * Normalizes custom or preset dimensions to even integers within safe video encoder limits.
 */
export function normalizeExportDimensions(
  width: number,
  height: number,
): { width: number; height: number } {
  const clampEven = (val: number, fallback: number) => {
    const safe = Number.isFinite(val) ? val : fallback;
    const clamped = Math.max(MIN_EXPORT_DIMENSION, Math.min(MAX_EXPORT_DIMENSION, Math.round(safe)));
    return clamped % 2 === 0 ? clamped : clamped - 1;
  };
  return {
    width: clampEven(width, 1920),
    height: clampEven(height, 1080),
  };
}

function gcd(a: number, b: number): number {
  let x = Math.abs(Math.round(a));
  let y = Math.abs(Math.round(b));
  while (y !== 0) {
    const t = y;
    y = x % y;
    x = t;
  }
  return Math.max(1, x);
}

/**
 * Computes a human-friendly aspect ratio label (e.g. "16:9", "9:16", "1:1", "4:3", or "2.35:1").
 */
export function computeAspectRatioLabel(width: number, height: number): string {
  const w = Math.max(1, Math.round(width));
  const h = Math.max(1, Math.round(height));
  const d = gcd(w, h);
  const rw = w / d;
  const rh = h / d;
  if (rw <= 21 && rh <= 21) {
    return `${rw}:${rh}`;
  }
  const ratio = w / h;
  return ratio >= 1 ? `${ratio.toFixed(2)}:1` : `1:${(1 / ratio).toFixed(2)}`;
}

/**
 * Sanitizes a user-editable export filename and appends the proper extension.
 */
export function buildExportFileName(rawName: string, format: ExportContainerFormat, isSample = false): string {
  const base = rawName
    .trim()
    .replace(/\.(mp4|webm)$/i, '')
    .replace(/[<>:"/\\|?*]+/g, '_')
    .replace(/\s+/g, '_')
    .slice(0, 72);
  const clean = base || 'pixel_music_videoclip';
  return `${clean}${isSample ? '_muestra' : ''}.${format}`;
}

/**
 * Computes recommended video bitrate (bps) scaled by pixel count, FPS, and quality profile.
 */
export function computeDefaultVideoBitrateBps(
  width: number,
  height: number,
  fps: ExportFps,
  quality: ExportQualityProfileId,
): number {
  const pixels = Math.max(1, width * height);
  const referencePixels = 1920 * 1080;
  // Sub-linear scaling so 720p stays crisp and 4K doesn't blow browser memory
  const resFactor = Math.pow(pixels / referencePixels, 0.78);
  const fpsFactor = fps >= 50 ? 1.38 : fps <= 25 ? 0.9 : 1.0;
  const profileMul = QUALITY_PROFILES[quality]?.bitrateMultiplier ?? 1.0;
  const base1080p30Bps = 6_000_000; // 6 Mbps standard 1080p30
  const raw = Math.round(base1080p30Bps * resFactor * fpsFactor * profileMul);
  return Math.max(1_000_000, Math.min(45_000_000, Math.round(raw / 100_000) * 100_000));
}

/**
 * Creates sensible initial ExportVideoConfig matched to the project's current aspect ratio.
 */
export function createDefaultExportConfig(
  projectName: string,
  sourceAspectRatio: PreviewAspectRatio,
): ExportVideoConfig {
  const width =
    sourceAspectRatio === '9:16' ? 1080 : sourceAspectRatio === '1:1' ? 1080 : 1920;
  const height =
    sourceAspectRatio === '9:16' ? 1920 : sourceAspectRatio === '1:1' ? 1080 : 1080;
  const fps: ExportFps = 30;
  const quality: ExportQualityProfileId = 'high';

  return {
    fileName: projectName.trim() || 'Mi_Videoclip_Pixel',
    aspectCategory: sourceAspectRatio,
    width,
    height,
    framingMode: sourceAspectRatio === '16:9' ? 'fill' : 'extended-bg',
    fps,
    format: 'mp4',
    quality,
    videoBitrateBps: computeDefaultVideoBitrateBps(width, height, fps, quality),
    customBitrateEnabled: false,
    pixelScalingMode: 'nearest',
    includeAudio: true,
    audioBitrateKbps: QUALITY_PROFILES[quality].defaultAudioBitrateKbps,
    audioSampleRateHz: 48000,
    renderEngine: 'webcodecs',
    hardwareAcceleration: 'prefer-hardware',
    ffmpegEncoder: 'auto',
  };
}

/**
 * Estimates the resulting file size range from duration, video bitrate, audio bitrate, and container overhead.
 * Clearly marks values as estimates (±22% VBR variance).
 */
export function estimateExportFileSize(
  config: ExportVideoConfig,
  durationSec: number,
  hasAudio: boolean,
): ExportFileSizeEstimate {
  const safeDur = Math.max(0.5, Number.isFinite(durationSec) ? durationSec : 1);
  const videoBps = Math.max(500_000, config.videoBitrateBps);
  const audioBps = config.includeAudio && hasAudio ? config.audioBitrateKbps * 1000 : 0;
  // ~3% ISO-BMFF / WebM muxing overhead
  const expectedBytes = Math.round(((videoBps + audioBps) / 8) * safeDur * 1.03);
  const minBytes = Math.max(24_000, Math.round(expectedBytes * 0.72));
  const maxBytes = Math.round(expectedBytes * 1.28);

  return {
    minBytes,
    expectedBytes,
    maxBytes,
    formattedExpected: `~${formatFileSize(expectedBytes)}`,
    formattedRange: `${formatFileSize(minBytes)} – ${formatFileSize(maxBytes)}`,
    note: 'Estimación aproximada según duración, resolución, FPS y bitrate (el tamaño real varía según el movimiento del video).',
  };
}

/**
 * Estimates working RAM usage for offscreen frame rendering + muxer output buffer
 * and checks navigator.deviceMemory when exposed by the browser.
 */
export function estimateExportMemory(
  config: ExportVideoConfig,
  durationSec: number,
): ExportMemoryAssessment {
  const frameRgbaBytes = config.width * config.height * 4;
  // Offscreen render canvas + transition scratch buffer + audio mix PCM + muxed output buffer
  const estimatedOutputBytes = ((config.videoBitrateBps + config.audioBitrateKbps * 1000) / 8) * Math.max(1, durationSec);
  const audioPcmBytes = Math.max(0, durationSec) * config.audioSampleRateHz * 2 * 4;
  const workingBytes = frameRgbaBytes * 6 + estimatedOutputBytes * 1.4 + audioPcmBytes;
  const estimatedWorkingMb = Math.max(24, Math.round(workingBytes / (1024 * 1024)));

  const deviceMemoryGb =
    typeof navigator !== 'undefined' && 'deviceMemory' in navigator
      ? Number((navigator as unknown as { deviceMemory?: number }).deviceMemory) || null
      : null;

  const is4K = config.width * config.height >= 3840 * 2160 * 0.9;
  const isLongHighRes = config.width * config.height >= 2560 * 1440 && durationSec > 120;

  if (estimatedWorkingMb > 700 || (deviceMemoryGb !== null && deviceMemoryGb <= 4 && is4K)) {
    return {
      level: 'heavy',
      estimatedWorkingMb,
      deviceMemoryGb,
      recommendation:
        'Esta configuración es exigente para el navegador. Si notas lentitud o falta de memoria, prueba 1920×1080 a 30 FPS.',
    };
  }
  if (is4K || isLongHighRes || estimatedWorkingMb > 320) {
    return {
      level: 'caution',
      estimatedWorkingMb,
      deviceMemoryGb,
      recommendation:
        'Resolución alta: el renderizado fotograma por fotograma tardará más, pero conservará todo el detalle pixel art.',
    };
  }
  return {
    level: 'ok',
    estimatedWorkingMb,
    deviceMemoryGb,
    recommendation: null,
  };
}

/**
 * Extracts meaningful review checkpoints from a timeline composition so the user can inspect
 * start, middle, end, transitions, heavy effects, multi-character frames, and subtitles before exporting.
 */
export function buildReviewCheckpoints(snapshot: ExportCompositionSnapshot): ExportReviewCheckpoint[] {
  const dur = Math.max(1, snapshot.durationSec);
  const checkpoints: ExportReviewCheckpoint[] = [
    {
      id: 'start',
      label: 'Inicio',
      timeSec: Math.min(0.5, dur * 0.05),
      description: 'Apertura del videoclip',
    },
    {
      id: 'middle',
      label: 'Mitad',
      timeSec: Number((dur * 0.5).toFixed(2)),
      description: 'Punto medio de la composición',
    },
    {
      id: 'end',
      label: 'Final',
      timeSec: Number(Math.max(0, dur - Math.min(0.6, dur * 0.08)).toFixed(2)),
      description: 'Cierre de la composición',
    },
  ];

  // Find a scene clip with a real non-cut transition
  const transClip = snapshot.timeline.clips.find(
    (c) =>
      c.visible &&
      c.type === 'scene' &&
      ((c.transitionIn && c.transitionIn.type !== 'cut') ||
        (c.transitionOut && c.transitionOut.type !== 'cut')),
  );
  if (transClip) {
    const t =
      transClip.transitionIn && transClip.transitionIn.type !== 'cut'
        ? transClip.startSec + Math.min(0.3, transClip.transitionIn.durationSec * 0.5)
        : Math.max(0, transClip.endSec - (transClip.transitionOut?.durationSec ?? 0.5) * 0.5);
    checkpoints.push({
      id: 'transition',
      label: 'Transición',
      timeSec: Number(Math.min(dur, Math.max(0, t)).toFixed(2)),
      description: `Transición en "${transClip.name}"`,
    });
  }

  // Find moment with effects
  const fxClip = snapshot.timeline.clips.find((c) => c.visible && c.type === 'effect');
  if (fxClip) {
    checkpoints.push({
      id: 'effects',
      label: 'Efectos',
      timeSec: Number(Math.min(dur, fxClip.startSec + Math.min(1.2, fxClip.durationSec * 0.5)).toFixed(2)),
      description: `Efecto "${fxClip.name}"`,
    });
  }

  // Find moment with multiple characters overlapping (or first character)
  const charClips = snapshot.timeline.clips.filter((c) => c.visible && c.type === 'character');
  if (charClips.length > 0) {
    let bestTime = charClips[0].startSec + Math.min(1, charClips[0].durationSec * 0.5);
    let maxOverlap = 1;
    for (const c of charClips) {
      const probe = c.startSec + Math.min(0.8, c.durationSec * 0.5);
      const count = charClips.filter((o) => probe >= o.startSec && probe <= o.endSec).length;
      if (count > maxOverlap) {
        maxOverlap = count;
        bestTime = probe;
      }
    }
    checkpoints.push({
      id: 'characters',
      label: maxOverlap > 1 ? `Personajes (${maxOverlap})` : 'Personajes',
      timeSec: Number(Math.min(dur, bestTime).toFixed(2)),
      description: maxOverlap > 1 ? 'Varios personajes en escena' : `Personaje "${charClips[0].name}"`,
    });
  }

  // Find moment with complex subtitle (longest or with <font> tags)
  const subClips = snapshot.timeline.clips.filter((c) => c.visible && c.type === 'subtitle');
  if (subClips.length > 0) {
    const complexSub =
      subClips.find((c) => c.subtitleConfig?.text.includes('<font')) ??
      subClips.reduce((best, cur) =>
        (cur.subtitleConfig?.text.length ?? 0) > (best.subtitleConfig?.text.length ?? 0) ? cur : best,
      );
    checkpoints.push({
      id: 'subtitles',
      label: 'Subtítulos',
      timeSec: Number(Math.min(dur, complexSub.startSec + complexSub.durationSec * 0.45).toFixed(2)),
      description: 'Revisión de subtítulos y estilos',
    });
  }

  return checkpoints;
}

/**
 * Pre-flight validation before starting export. Never hides missing resources or unsupported codecs.
 */
export function validateExportProjectSnapshot(
  snapshot: ExportCompositionSnapshot,
  config: ExportVideoConfig,
  capabilities: CodecSupportReport | null,
  localFfmpegCapabilities?: LocalFfmpegCapabilities | null,
): ExportValidationIssue[] {
  const issues: ExportValidationIssue[] = [];
  const effectiveDuration = config.rangeDurationSec ?? snapshot.durationSec;

  if (!Number.isFinite(effectiveDuration) || effectiveDuration < 0.25) {
    issues.push({
      id: 'invalid-duration',
      severity: 'error',
      title: 'Duración inválida',
      detail: 'La composición debe tener una duración mínima de 0.3 segundos para exportar.',
    });
  }

  const visibleTracks = new Set(
    snapshot.timeline.tracks.filter((t) => t.visible).map((t) => t.id),
  );
  const activeClips = snapshot.timeline.clips.filter(
    (c) => c.visible && visibleTracks.has(c.trackId),
  );

  if (activeClips.length === 0) {
    issues.push({
      id: 'empty-composition',
      severity: 'error',
      title: 'La línea de tiempo está vacía',
      detail: 'Agrega al menos un escenario, personaje, subtítulo o audio antes de exportar.',
    });
  }

  // Validate dimensions
  if (
    config.width < MIN_EXPORT_DIMENSION ||
    config.height < MIN_EXPORT_DIMENSION ||
    config.width > MAX_EXPORT_DIMENSION ||
    config.height > MAX_EXPORT_DIMENSION
  ) {
    issues.push({
      id: 'invalid-resolution',
      severity: 'error',
      title: 'Resolución fuera de rango',
      detail: `Introduce dimensiones entre ${MIN_EXPORT_DIMENSION}px y ${MAX_EXPORT_DIMENSION}px.`,
    });
  }

  // Validate audio clips availability
  const audioClips = activeClips.filter((c) => c.type === 'audio' && c.audioConfig && !c.audioConfig.muted);
  const unmutedAudioClips = audioClips.filter((c) => {
    const trk = snapshot.timeline.tracks.find((t) => t.id === c.trackId);
    return trk && !trk.muted;
  });
  if (config.includeAudio && unmutedAudioClips.length > 0 && !snapshot.mainAudioFile) {
    issues.push({
      id: 'missing-audio-file',
      severity: 'warning',
      title: 'Archivo de audio no cargado en memoria',
      detail: `Los clips de audio (${snapshot.mainAudioFileName ?? unmutedAudioClips[0].name}) necesitan reimportar el MP3 para incluir sonido; puedes exportar sin audio o cargar el MP3 primero.`,
    });
  }

  // Validate character spritesheets
  const missingChars = new Set<string>();
  for (const c of activeClips) {
    if (c.type !== 'character' || !c.characterConfig) continue;
    const libId = c.characterConfig.libraryId;
    if (!snapshot.characterAssetSources[libId]) {
      missingChars.add(c.name);
    }
  }
  if (missingChars.size > 0) {
    issues.push({
      id: 'missing-character-spritesheet',
      severity: 'warning',
      title: 'Falta un spritesheet de personaje',
      detail: `No se encontró el recurso visual de: ${Array.from(missingChars).join(', ')}. Revincúlalo en Personajes o quita ese clip.`,
    });
  }

  // Validate scenario layers
  const missingScenes = new Set<string>();
  for (const c of activeClips) {
    if (c.type !== 'scene' || !c.sceneConfig) continue;
    const sceneItem = snapshot.sceneLibrary.find((s) => s.id === c.sceneConfig!.sceneId);
    if (!sceneItem) {
      missingScenes.add(c.name);
      continue;
    }
    const anyLayerAvailable = sceneItem.layers.some((layer) => {
      const key =
        sceneItem.isDemo && !isHdDemoScene(sceneItem)
          ? getDemoLayerAssetKey(sceneItem.id, c.sceneConfig!.variant, layer.role)
          : layer.assetKey;
      return Boolean(snapshot.sceneAssetSources[key] ?? snapshot.sceneAssetSources[layer.assetKey]);
    });
    if (!anyLayerAvailable) {
      missingScenes.add(sceneItem.name);
    }
  }
  if (missingScenes.size > 0) {
    issues.push({
      id: 'missing-scene-asset',
      severity: 'warning',
      title: 'Falta un recurso de escenario',
      detail: `No se encontraron capas visuales cargadas para: ${Array.from(missingScenes).join(', ')}.`,
    });
  }

  // Validate codec / local FFmpeg capabilities depending on selected render engine
  if (config.renderEngine === 'local-ffmpeg') {
    if (localFfmpegCapabilities) {
      if (!localFfmpegCapabilities.serverReachable) {
        issues.push({
          id: 'local-ffmpeg-server-unreachable',
          severity: 'error',
          title: 'Servidor local FFmpeg no disponible',
          detail:
            'El modo FFmpeg local requiere ejecutar el estudio en tu PC con INICIAR.bat (o npm run dev). Puedes cambiar al modo Navegador (WebCodecs) mientras tanto.',
        });
      } else if (!localFfmpegCapabilities.ffmpegAvailable) {
        issues.push({
          id: 'local-ffmpeg-missing',
          severity: 'error',
          title: 'FFmpeg no está instalado en tu sistema',
          detail:
            localFfmpegCapabilities.installHint ??
            'Instala FFmpeg en Windows ejecutando "winget install Gyan.FFmpeg" en PowerShell y reinicia INICIAR.bat.',
        });
      } else if (
        config.format === 'webm' &&
        !localFfmpegCapabilities.encoders.libvpx_vp9
      ) {
        issues.push({
          id: 'local-ffmpeg-no-webm',
          severity: 'error',
          title: 'FFmpeg local sin soporte WebM (libvpx-vp9)',
          detail: 'Tu instalación de FFmpeg no incluye libvpx-vp9. Selecciona formato MP4 para exportar.',
        });
      } else if (
        config.format === 'mp4' &&
        !localFfmpegCapabilities.recommendedMp4Encoder
      ) {
        issues.push({
          id: 'local-ffmpeg-no-mp4',
          severity: 'error',
          title: 'FFmpeg local sin codificador MP4',
          detail: 'No se encontró h264_amf, h264_nvenc, h264_qsv ni libx264 en tu FFmpeg local.',
        });
      } else if (
        config.ffmpegEncoder === 'h264_amf' &&
        !localFfmpegCapabilities.encoders.h264_amf
      ) {
        issues.push({
          id: 'local-ffmpeg-amf-fallback',
          severity: 'warning',
          title: 'GPU AMD AMF (h264_amf) no detectado en este equipo',
          detail: `FFmpeg usará automáticamente ${localFfmpegCapabilities.recommendedLabel}. En Windows con tarjeta AMD Radeon, usa FFmpeg de Gyan.dev con drivers Adrenalin actualizados.`,
        });
      }
    }
  } else if (capabilities) {
    if (capabilities.recommendedEngine === 'unsupported' || !capabilities.resolvedFormat) {
      issues.push({
        id: 'unsupported-codecs',
        severity: 'error',
        title: 'El navegador no admite la codificación de video',
        detail:
          'Este navegador no soporta WebCodecs ni MediaRecorder para generar archivos de video. Prueba con Chrome, Edge o Firefox actualizado.',
      });
    } else if (config.format === 'mp4' && capabilities.resolvedFormat !== 'mp4') {
      issues.push({
        id: 'mp4-fallback-notice',
        severity: 'warning',
        title: 'MP4 no admitido por este navegador',
        detail:
          capabilities.warningMessage ??
          'Este navegador no incluye codificadores MP4 nativos. Se ofrece exportación real en formato WebM compatible.',
      });
    } else if (capabilities.warningMessage) {
      issues.push({
        id: 'codec-info',
        severity: 'warning',
        title: 'Nota de compatibilidad de códec',
        detail: capabilities.warningMessage,
      });
    }
  }

  // Memory assessment warning
  const mem = estimateExportMemory(config, effectiveDuration);
  if (mem.level === 'heavy' && mem.recommendation) {
    issues.push({
      id: 'heavy-memory',
      severity: 'warning',
      title: 'Configuración de alta exigencia de memoria',
      detail: mem.recommendation,
    });
  }

  return issues;
}

/**
 * Candidate H.264 profiles ordered from High@L5.1 (4K) down to Constrained Baseline@L3.1 (720p)
 * so every resolution from 720p to 4K selects a level-compliant AVC string.
 */
function getH264CandidateCodecs(width: number, height: number): string[] {
  const pixels = width * height;
  if (pixels > 1920 * 1080) {
    // 2K / 4K requires Level 5.1 / 5.2
    return ['avc1.420033', 'avc1.4d0033', 'avc1.640033', 'avc1.640034'];
  }
  if (pixels > 1280 * 720) {
    // 1080p (landscape or 1080x1920 vertical) requires Level 4.0 / 4.2
    return ['avc1.42002a', 'avc1.420028', 'avc1.4d002a', 'avc1.64002a', 'avc1.4d0028', 'avc1.640028'];
  }
  return ['avc1.42001f', 'avc1.420028', 'avc1.4d001f', 'avc1.64001f', 'avc1.4d0028', 'avc1.640028'];
}

/**
 * Universally supported stereo 48 kHz AAC-LC bitrates across Windows MediaFoundation,
 * macOS AudioToolbox, and Android MediaCodec. Windows MediaFoundation strictly rejects
 * values outside {96000, 128000, 160000, 192000} inside AudioEncoder.configure().
 */
export const UNIVERSAL_AAC_BITRATES_BPS = [192_000, 160_000, 128_000, 96_000] as const;
export const UNIVERSAL_OPUS_BITRATES_BPS = [320_000, 256_000, 192_000, 160_000, 128_000, 96_000] as const;

/**
 * Snaps a requested audio bitrate (kbps) to the highest universally safe bps for the target codec.
 */
export function normalizeAudioEncoderBitrateBps(
  requestedKbps: number,
  codec: 'mp4a.40.2' | 'opus',
): number {
  const safeKbps = Number.isFinite(requestedKbps) ? requestedKbps : 192;
  const requestedBps = Math.round(safeKbps * 1000);
  const table = codec === 'mp4a.40.2' ? UNIVERSAL_AAC_BITRATES_BPS : UNIVERSAL_OPUS_BITRATES_BPS;
  for (const candidate of table) {
    if (requestedBps >= candidate) {
      return candidate;
    }
  }
  return table[table.length - 1];
}

/**
 * Returns an ordered fallback list of supported bitrate candidates (bps) from highest <= requested
 * down to 96 kbps so AudioEncoder negotiation never fails due to platform bitrate whitelists.
 */
export function buildAudioBitrateCandidates(
  requestedKbps: number,
  codec: 'mp4a.40.2' | 'opus',
): number[] {
  const primary = normalizeAudioEncoderBitrateBps(requestedKbps, codec);
  const table = codec === 'mp4a.40.2' ? UNIVERSAL_AAC_BITRATES_BPS : UNIVERSAL_OPUS_BITRATES_BPS;
  const out: number[] = [primary];
  for (const bps of table) {
    if (!out.includes(bps)) {
      out.push(bps);
    }
  }
  return out;
}

/**
 * Probes WebCodecs AudioEncoder.isConfigSupported across safe bitrate candidates and returns
 * the highest supported bitrate for the given codec and sample rate.
 */
export async function resolveSupportedAudioEncoderConfig(
  codec: 'mp4a.40.2' | 'opus',
  sampleRate: number,
  numberOfChannels: number,
  requestedKbps: number,
): Promise<{ bitrateBps: number; bitrateKbps: number } | null> {
  if (typeof window === 'undefined' || typeof AudioEncoder === 'undefined') {
    return null;
  }
  const candidates = buildAudioBitrateCandidates(requestedKbps, codec);
  for (const bitrateBps of candidates) {
    try {
      const res = await AudioEncoder.isConfigSupported({
        codec,
        sampleRate,
        numberOfChannels,
        bitrate: bitrateBps,
      });
      if (res.supported) {
        return { bitrateBps, bitrateKbps: Math.round(bitrateBps / 1000) };
      }
    } catch {
      // Try next bitrate candidate
    }
  }
  return null;
}

/**
 * Formats a human-readable Spanish label for WebCodecs hardwareAcceleration mode.
 */
export function formatWebCodecsAccelerationLabel(
  requested: ExportHardwarePreference,
  resolved: ExportHardwarePreference,
): string {
  if (resolved === 'prefer-hardware') {
    return 'GPU (Aceleración por hardware)';
  }
  if (resolved === 'prefer-software') {
    return requested === 'prefer-hardware'
      ? 'CPU (Respaldo software — GPU no disponible)'
      : 'CPU (Software)';
  }
  return requested === 'prefer-hardware'
    ? 'Auto (Respaldo sin GPU dedicada)'
    : 'Automático (Navegador)';
}

/**
 * Resolves the probe order of WebCodecs `hardwareAcceleration` values for a user choice
 * so selecting GPU tries `prefer-hardware` first and seamlessly falls back if unsupported.
 */
export function buildHardwarePreferenceFallbackOrder(
  requested: ExportHardwarePreference,
): ExportHardwarePreference[] {
  if (requested === 'prefer-hardware') {
    return ['prefer-hardware', 'no-preference', 'prefer-software'];
  }
  if (requested === 'prefer-software') {
    return ['prefer-software', 'no-preference'];
  }
  return ['no-preference', 'prefer-hardware', 'prefer-software'];
}

/**
 * Probes real browser WebCodecs (`VideoEncoder`, `AudioEncoder`) and `MediaRecorder` support
 * for the requested resolution, FPS, bitrate, format, and GPU/CPU hardwareAcceleration preference.
 */
export async function detectExportCapabilities(
  width: number,
  height: number,
  fps: ExportFps,
  videoBitrateBps: number,
  requestedFormat: ExportContainerFormat,
  hardwarePreference: ExportHardwarePreference = 'prefer-hardware',
): Promise<CodecSupportReport> {
  const norm = normalizeExportDimensions(width, height);
  const webCodecsAvailable =
    typeof window !== 'undefined' &&
    typeof VideoEncoder !== 'undefined' &&
    typeof VideoFrame !== 'undefined';
  const audioEncoderAvailable =
    typeof window !== 'undefined' &&
    typeof AudioEncoder !== 'undefined' &&
    typeof AudioData !== 'undefined';

  let mp4H264Supported = false;
  let mp4H264CodecString: string | null = null;
  let mp4H264Accel: ExportHardwarePreference | null = null;
  let mp4Vp9Supported = false;
  let mp4Vp9Accel: ExportHardwarePreference | null = null;
  let webmVp9Supported = false;
  let webmVp8Supported = false;
  let webmVp8Accel: ExportHardwarePreference | null = null;
  let mp4AacSupported = false;
  let mp4OpusSupported = false;
  let webmOpusSupported = false;
  let hardwareEncoderSupported = false;

  const hwOrder = buildHardwarePreferenceFallbackOrder(hardwarePreference);

  if (webCodecsAvailable) {
    // Independently check if hardware-accelerated H.264 or VP9 is supported on this device
    for (const codec of getH264CandidateCodecs(norm.width, norm.height).slice(0, 2)) {
      try {
        const hwProbe = await VideoEncoder.isConfigSupported({
          codec,
          width: norm.width,
          height: norm.height,
          bitrate: videoBitrateBps,
          framerate: fps,
          latencyMode: 'quality',
          hardwareAcceleration: 'prefer-hardware',
          avc: { format: 'avc' },
        });
        if (hwProbe.supported) {
          hardwareEncoderSupported = true;
          break;
        }
      } catch {
        // ignore
      }
    }

    // Probe H.264 candidates respecting the user's GPU/CPU hardwareAcceleration preference
    outerH264: for (const hwPref of hwOrder) {
      for (const codec of getH264CandidateCodecs(norm.width, norm.height)) {
        try {
          const res = await VideoEncoder.isConfigSupported({
            codec,
            width: norm.width,
            height: norm.height,
            bitrate: videoBitrateBps,
            framerate: fps,
            latencyMode: 'quality',
            hardwareAcceleration: hwPref,
            avc: { format: 'avc' },
          });
          if (res.supported) {
            mp4H264Supported = true;
            mp4H264CodecString = codec;
            mp4H264Accel = hwPref;
            if (hwPref === 'prefer-hardware') {
              hardwareEncoderSupported = true;
            }
            break outerH264;
          }
        } catch {
          // Try next profile or hardware preference
        }
      }
    }

    // Probe VP9 (supported in both MP4-ISOBMFF and WebM!)
    for (const hwPref of hwOrder) {
      try {
        const vp9Res = await VideoEncoder.isConfigSupported({
          codec: 'vp09.00.10.08',
          width: norm.width,
          height: norm.height,
          bitrate: videoBitrateBps,
          framerate: fps,
          latencyMode: 'quality',
          hardwareAcceleration: hwPref,
        });
        if (vp9Res.supported) {
          mp4Vp9Supported = true;
          webmVp9Supported = true;
          mp4Vp9Accel = hwPref;
          if (hwPref === 'prefer-hardware') {
            hardwareEncoderSupported = true;
          }
          break;
        }
      } catch {
        // Try next preference
      }
    }

    // Probe VP8 (WebM fallback)
    for (const hwPref of hwOrder) {
      try {
        const vp8Res = await VideoEncoder.isConfigSupported({
          codec: 'vp8',
          width: norm.width,
          height: norm.height,
          bitrate: videoBitrateBps,
          framerate: fps,
          hardwareAcceleration: hwPref,
        });
        if (vp8Res.supported) {
          webmVp8Supported = true;
          webmVp8Accel = hwPref;
          break;
        }
      } catch {
        // Try next preference
      }
    }
  }

  if (audioEncoderAvailable) {
    const aacSupported = await resolveSupportedAudioEncoderConfig('mp4a.40.2', 48000, 2, 192);
    mp4AacSupported = aacSupported !== null;

    const opusSupported = await resolveSupportedAudioEncoderConfig('opus', 48000, 2, 192);
    mp4OpusSupported = opusSupported !== null;
    webmOpusSupported = opusSupported !== null;
  }

  const mediaRecorderAvailable =
    typeof window !== 'undefined' && typeof MediaRecorder !== 'undefined';

  const probeMime = (candidates: string[]): string | null => {
    if (!mediaRecorderAvailable || typeof MediaRecorder.isTypeSupported !== 'function') return null;
    for (const mime of candidates) {
      try {
        if (MediaRecorder.isTypeSupported(mime)) return mime;
      } catch {
        // ignore
      }
    }
    return null;
  };

  const mediaRecorderMp4Mime = probeMime([
    'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
    'video/mp4;codecs=h264,aac',
    'video/mp4',
  ]);
  const mediaRecorderWebmMime = probeMime([
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp8,opus',
    'video/webm',
  ]);

  let recommendedEngine: CodecSupportReport['recommendedEngine'] = 'unsupported';
  let resolvedFormat: ExportContainerFormat | null = null;
  let resolvedVideoCodecLabel = 'No disponible';
  let resolvedAudioCodecLabel = 'Sin audio';
  let hardwareAccelerationUsed: ExportHardwarePreference = hardwarePreference;
  let warningMessage: string | null = null;

  if (requestedFormat === 'mp4') {
    if (mp4H264Supported) {
      recommendedEngine = 'webcodecs-mp4';
      resolvedFormat = 'mp4';
      resolvedVideoCodecLabel = `H.264 (${mp4H264CodecString})`;
      hardwareAccelerationUsed = mp4H264Accel ?? hardwarePreference;
      resolvedAudioCodecLabel = mp4AacSupported
        ? 'AAC-LC (48 kHz)'
        : mp4OpusSupported
          ? 'Opus en MP4 (48 kHz)'
          : 'Sin audio (codificador no disponible)';
      if (!mp4AacSupported && mp4OpusSupported) {
        warningMessage =
          'El navegador no expone codificador AAC; se integrará audio Opus dentro del contenedor MP4.';
      }
    } else if (mp4Vp9Supported) {
      recommendedEngine = 'webcodecs-mp4';
      resolvedFormat = 'mp4';
      resolvedVideoCodecLabel = 'VP9 en MP4 (WebCodecs)';
      hardwareAccelerationUsed = mp4Vp9Accel ?? hardwarePreference;
      resolvedAudioCodecLabel = mp4AacSupported
        ? 'AAC-LC (48 kHz)'
        : mp4OpusSupported
          ? 'Opus en MP4 (48 kHz)'
          : 'Sin audio';
      warningMessage =
        'Este navegador no incluye el códec H.264 nativo; el archivo MP4 se codificará con VP9 (compatible con navegadores modernos y VLC).';
    } else if (mediaRecorderMp4Mime) {
      recommendedEngine = 'mediarecorder-mp4';
      resolvedFormat = 'mp4';
      resolvedVideoCodecLabel = 'MP4 (MediaRecorder)';
      resolvedAudioCodecLabel = 'Audio integrado (MediaRecorder)';
      warningMessage =
        'WebCodecs no está disponible; se usará MediaRecorder en tiempo real para generar MP4.';
    } else if (webmVp9Supported || webmVp8Supported) {
      recommendedEngine = 'webcodecs-webm';
      resolvedFormat = 'webm';
      resolvedVideoCodecLabel = webmVp9Supported ? 'VP9 (WebM)' : 'VP8 (WebM)';
      hardwareAccelerationUsed = (webmVp9Supported ? mp4Vp9Accel : webmVp8Accel) ?? hardwarePreference;
      resolvedAudioCodecLabel = webmOpusSupported ? 'Opus (48 kHz)' : 'Sin audio';
      warningMessage =
        'Este navegador no admite codificación MP4 nativa; se generará un archivo real en formato WebM (VP9/VP8 + Opus).';
    } else if (mediaRecorderWebmMime) {
      recommendedEngine = 'mediarecorder-webm';
      resolvedFormat = 'webm';
      resolvedVideoCodecLabel = 'WebM (MediaRecorder)';
      resolvedAudioCodecLabel = 'Opus (MediaRecorder)';
      warningMessage =
        'Este navegador solo admite exportación mediante MediaRecorder en formato WebM.';
    }
  } else {
    // User explicitly chose WebM
    if (webmVp9Supported || webmVp8Supported) {
      recommendedEngine = 'webcodecs-webm';
      resolvedFormat = 'webm';
      resolvedVideoCodecLabel = webmVp9Supported ? 'VP9 (WebCodecs)' : 'VP8 (WebCodecs)';
      hardwareAccelerationUsed = (webmVp9Supported ? mp4Vp9Accel : webmVp8Accel) ?? hardwarePreference;
      resolvedAudioCodecLabel = webmOpusSupported ? 'Opus (48 kHz)' : 'Sin audio';
    } else if (mediaRecorderWebmMime) {
      recommendedEngine = 'mediarecorder-webm';
      resolvedFormat = 'webm';
      resolvedVideoCodecLabel = 'WebM (MediaRecorder)';
      resolvedAudioCodecLabel = 'Opus (MediaRecorder)';
    } else if (mp4H264Supported) {
      recommendedEngine = 'webcodecs-mp4';
      resolvedFormat = 'mp4';
      resolvedVideoCodecLabel = `H.264 (${mp4H264CodecString})`;
      hardwareAccelerationUsed = mp4H264Accel ?? hardwarePreference;
      resolvedAudioCodecLabel = mp4AacSupported ? 'AAC-LC (48 kHz)' : 'Opus';
      warningMessage = 'WebM no está soportado; se utilizará MP4 H.264 compatible.';
    }
  }

  const resolvedAccelerationLabel = formatWebCodecsAccelerationLabel(
    hardwarePreference,
    hardwareAccelerationUsed,
  );

  return {
    webCodecsAvailable,
    mp4H264Supported,
    mp4H264CodecString,
    mp4Vp9Supported,
    mp4AacSupported,
    mp4OpusSupported,
    webmVp9Supported,
    webmVp8Supported,
    webmOpusSupported,
    mediaRecorderAvailable,
    mediaRecorderMp4Mime,
    mediaRecorderWebmMime,
    requestedHardwarePreference: hardwarePreference,
    hardwareAccelerationUsed,
    hardwareEncoderSupported,
    recommendedEngine,
    resolvedVideoCodecLabel,
    resolvedAudioCodecLabel,
    resolvedAccelerationLabel,
    resolvedFormat,
    warningMessage,
  };
}
