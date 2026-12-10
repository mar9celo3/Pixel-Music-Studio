/**
 * Stage 6 — Render Engine & Video Export types, resolution presets, quality profiles,
 * social media presets, capability detection structures, and export lifecycle states.
 */

import type { ActiveSceneComposition, SceneLibraryItem } from './scene';
import type { CharacterLibraryItem, SpritesheetMetadata } from './spritesheet';
import type { PreviewAspectRatio, SubtitleStyle } from './style';
import type { SubtitleBlock } from './subtitle';
import type { TimelineProjectData } from './timeline';

export type ExportFps = 24 | 25 | 30 | 50 | 60;

export type ExportAspectCategory = '16:9' | '9:16' | '1:1' | 'custom';

export type ExportFramingMode =
  | 'fit'
  | 'fill'
  | 'preserve'
  | 'crop'
  | 'extended-bg';

export type ExportQualityProfileId = 'economic' | 'standard' | 'high' | 'maximum';

export type PixelScalingMode = 'nearest' | 'bilinear' | 'auto';

export type ExportContainerFormat = 'mp4' | 'webm';

export type ExportAudioBitrateKbps = 96 | 128 | 192 | 256 | 320;

export type ExportHardwarePreference = 'prefer-hardware' | 'prefer-software' | 'no-preference';

export type ExportRenderEngineMode = 'webcodecs' | 'local-ffmpeg';

export type FfmpegEncoderId =
  | 'auto'
  | 'h264_amf'
  | 'hevc_amf'
  | 'h264_nvenc'
  | 'h264_qsv'
  | 'libx264'
  | 'libvpx-vp9';

export interface LocalFfmpegCapabilities {
  serverReachable: boolean;
  ffmpegAvailable: boolean;
  ffmpegVersion: string | null;
  platform: string | null;
  encoders: {
    h264_amf: boolean;
    hevc_amf: boolean;
    h264_nvenc: boolean;
    h264_qsv: boolean;
    libx264: boolean;
    libvpx_vp9: boolean;
    aac: boolean;
    libopus: boolean;
  };
  recommendedMp4Encoder: Exclude<FfmpegEncoderId, 'auto'> | null;
  recommendedWebmEncoder: Exclude<FfmpegEncoderId, 'auto'> | null;
  recommendedLabel: string;
  installHint: string | null;
}

export type ExportJobStatus =
  | 'idle'
  | 'preparing'
  | 'loading-resources'
  | 'processing-audio'
  | 'rendering-frames'
  | 'encoding'
  | 'finalizing'
  | 'completed'
  | 'cancelled'
  | 'error';

export interface ResolutionPresetOption {
  id: string;
  category: Exclude<ExportAspectCategory, 'custom'>;
  label: string;
  width: number;
  height: number;
  badge: string;
}

export interface SocialExportPreset {
  id: string;
  name: string;
  subtitle: string;
  aspectCategory: Exclude<ExportAspectCategory, 'custom'>;
  width: number;
  height: number;
  fps: ExportFps;
  quality: ExportQualityProfileId;
  preferredFormat: ExportContainerFormat;
  framingMode: ExportFramingMode;
}

export interface QualityProfileMeta {
  id: ExportQualityProfileId;
  label: string;
  description: string;
  bitrateMultiplier: number;
  defaultAudioBitrateKbps: ExportAudioBitrateKbps;
}

export interface ExportVideoConfig {
  fileName: string;
  aspectCategory: ExportAspectCategory;
  width: number;
  height: number;
  framingMode: ExportFramingMode;
  fps: ExportFps;
  format: ExportContainerFormat;
  quality: ExportQualityProfileId;
  /** Target video bitrate in bits per second */
  videoBitrateBps: number;
  /** Whether user manually customized the bitrate slider */
  customBitrateEnabled: boolean;
  pixelScalingMode: PixelScalingMode;
  includeAudio: boolean;
  audioBitrateKbps: ExportAudioBitrateKbps;
  audioSampleRateHz: 48000;
  /** Browser WebCodecs vs local FFmpeg server (AMD AMF / GPU / CPU) */
  renderEngine: ExportRenderEngineMode;
  /** WebCodecs hardware acceleration selector (GPU vs CPU vs Auto) */
  hardwareAcceleration: ExportHardwarePreference;
  /** Preferred FFmpeg encoder when renderEngine === 'local-ffmpeg' */
  ffmpegEncoder: FfmpegEncoderId;
  /** Optional range export (used by 3-second preview sample without mutating the timeline) */
  rangeStartSec?: number;
  rangeDurationSec?: number;
  isSample?: boolean;
}

export interface CodecSupportReport {
  webCodecsAvailable: boolean;
  mp4H264Supported: boolean;
  mp4H264CodecString: string | null;
  mp4Vp9Supported: boolean;
  mp4AacSupported: boolean;
  mp4OpusSupported: boolean;
  webmVp9Supported: boolean;
  webmVp8Supported: boolean;
  webmOpusSupported: boolean;
  mediaRecorderAvailable: boolean;
  mediaRecorderMp4Mime: string | null;
  mediaRecorderWebmMime: string | null;
  /** Requested WebCodecs hardwareAcceleration preference */
  requestedHardwarePreference: ExportHardwarePreference;
  /** Resolved hardwareAcceleration actually accepted by VideoEncoder.isConfigSupported */
  hardwareAccelerationUsed: ExportHardwarePreference;
  /** Whether hardware-accelerated WebCodecs H.264/VP9 reported supported on this device */
  hardwareEncoderSupported: boolean;
  /** Best real encoding strategy available for the requested format */
  recommendedEngine:
    | 'webcodecs-mp4'
    | 'webcodecs-webm'
    | 'mediarecorder-mp4'
    | 'mediarecorder-webm'
    | 'ffmpeg-local'
    | 'unsupported';
  resolvedVideoCodecLabel: string;
  resolvedAudioCodecLabel: string;
  resolvedAccelerationLabel: string;
  resolvedFormat: ExportContainerFormat | null;
  warningMessage: string | null;
}

export interface ExportValidationIssue {
  id: string;
  severity: 'error' | 'warning';
  title: string;
  detail: string;
}

export interface ExportFileSizeEstimate {
  minBytes: number;
  expectedBytes: number;
  maxBytes: number;
  formattedExpected: string;
  formattedRange: string;
  note: string;
}

export interface ExportMemoryAssessment {
  level: 'ok' | 'caution' | 'heavy';
  estimatedWorkingMb: number;
  deviceMemoryGb: number | null;
  recommendation: string | null;
}

export interface ExportProgressState {
  status: ExportJobStatus;
  statusLabel: string;
  detail: string;
  currentFrame: number;
  totalFrames: number;
  percent: number;
  elapsedMs: number;
  estimatedRemainingMs: number | null;
  errorMessage: string | null;
}

export interface ExportVideoResult {
  blob: Blob;
  objectUrl: string;
  fileName: string;
  mimeType: string;
  format: ExportContainerFormat;
  engineUsed: CodecSupportReport['recommendedEngine'];
  videoCodecLabel: string;
  audioCodecLabel: string;
  accelerationLabel?: string;
  width: number;
  height: number;
  fps: ExportFps;
  durationSec: number;
  totalFrames: number;
  fileSizeBytes: number;
  hasAudioTrack: boolean;
  isSample: boolean;
  createdAt: number;
}

export interface ExportReviewCheckpoint {
  id: string;
  label: string;
  timeSec: number;
  description: string;
}

/**
 * Immutable logical snapshot of the Studio Timeline composition captured at export start
 * so the live project is never mutated during rendering or preview.
 */
export interface ExportCompositionSnapshot {
  projectName: string;
  durationSec: number;
  sourceAspectRatio: PreviewAspectRatio;
  timeline: TimelineProjectData;
  subtitles: SubtitleBlock[];
  globalSubtitleStyle: SubtitleStyle;
  sceneComposition: ActiveSceneComposition;
  sceneLibrary: SceneLibraryItem[];
  characterLibrary: CharacterLibraryItem[];
  /** Read-only references to already-decoded in-memory canvases/images */
  sceneAssetSources: Record<string, HTMLCanvasElement | HTMLImageElement>;
  characterAssetSources: Record<
    string,
    { source: HTMLCanvasElement | HTMLImageElement; meta: SpritesheetMetadata }
  >;
  /** Local audio File reference (held in memory by AudioEngineService) */
  mainAudioFile: File | null;
  mainAudioFileName: string | null;
}

export const EXPORT_FPS_OPTIONS: ExportFps[] = [24, 25, 30, 50, 60];

export const EXPORT_AUDIO_BITRATE_OPTIONS: ExportAudioBitrateKbps[] = [96, 128, 192, 256, 320];

export const RESOLUTION_PRESETS: ResolutionPresetOption[] = [
  // Horizontal 16:9
  { id: 'hd-720', category: '16:9', label: '1280 × 720', width: 1280, height: 720, badge: 'HD 720p' },
  { id: 'fhd-1080', category: '16:9', label: '1920 × 1080', width: 1920, height: 1080, badge: 'Full HD' },
  { id: 'qhd-1440', category: '16:9', label: '2560 × 1440', width: 2560, height: 1440, badge: '2K QHD' },
  { id: 'uhd-2160', category: '16:9', label: '3840 × 2160', width: 3840, height: 2160, badge: '4K UHD' },
  // Vertical 9:16
  { id: 'v-720', category: '9:16', label: '720 × 1280', width: 720, height: 1280, badge: 'HD Vertical' },
  { id: 'v-1080', category: '9:16', label: '1080 × 1920', width: 1080, height: 1920, badge: 'Full HD' },
  { id: 'v-1440', category: '9:16', label: '1440 × 2560', width: 1440, height: 2560, badge: '2K Vertical' },
  { id: 'v-2160', category: '9:16', label: '2160 × 3840', width: 2160, height: 3840, badge: '4K Vertical' },
  // Square 1:1
  { id: 'sq-720', category: '1:1', label: '720 × 720', width: 720, height: 720, badge: 'HD 1:1' },
  { id: 'sq-1080', category: '1:1', label: '1080 × 1080', width: 1080, height: 1080, badge: 'Full HD' },
  { id: 'sq-1440', category: '1:1', label: '1440 × 1440', width: 1440, height: 1440, badge: '2K 1:1' },
  { id: 'sq-2160', category: '1:1', label: '2160 × 2160', width: 2160, height: 2160, badge: '4K 1:1' },
];

export const SOCIAL_EXPORT_PRESETS: SocialExportPreset[] = [
  {
    id: 'youtube',
    name: 'YouTube',
    subtitle: '1920×1080 · 30 FPS · H.264 + AAC',
    aspectCategory: '16:9',
    width: 1920,
    height: 1080,
    fps: 30,
    quality: 'high',
    preferredFormat: 'mp4',
    framingMode: 'fill',
  },
  {
    id: 'youtube-4k',
    name: 'YouTube 4K',
    subtitle: '3840×2160 · 30 FPS · Ultra HD',
    aspectCategory: '16:9',
    width: 3840,
    height: 2160,
    fps: 30,
    quality: 'high',
    preferredFormat: 'mp4',
    framingMode: 'fill',
  },
  {
    id: 'youtube-shorts',
    name: 'YouTube Shorts',
    subtitle: '1080×1920 · 30 FPS · Vertical',
    aspectCategory: '9:16',
    width: 1080,
    height: 1920,
    fps: 30,
    quality: 'high',
    preferredFormat: 'mp4',
    framingMode: 'extended-bg',
  },
  {
    id: 'instagram-reels',
    name: 'Instagram Reels',
    subtitle: '1080×1920 · 30 FPS · Vertical',
    aspectCategory: '9:16',
    width: 1080,
    height: 1920,
    fps: 30,
    quality: 'high',
    preferredFormat: 'mp4',
    framingMode: 'extended-bg',
  },
  {
    id: 'tiktok',
    name: 'TikTok',
    subtitle: '1080×1920 · 30 FPS · Vertical',
    aspectCategory: '9:16',
    width: 1080,
    height: 1920,
    fps: 30,
    quality: 'high',
    preferredFormat: 'mp4',
    framingMode: 'extended-bg',
  },
  {
    id: 'instagram-square',
    name: 'Instagram 1:1',
    subtitle: '1080×1080 · 30 FPS · Cuadrado',
    aspectCategory: '1:1',
    width: 1080,
    height: 1080,
    fps: 30,
    quality: 'high',
    preferredFormat: 'mp4',
    framingMode: 'fill',
  },
];

export const QUALITY_PROFILES: Record<ExportQualityProfileId, QualityProfileMeta> = {
  economic: {
    id: 'economic',
    label: 'Económico',
    description: 'Archivo liviano y rápido de compartir; ideal para borradores o pruebas.',
    bitrateMultiplier: 0.55,
    defaultAudioBitrateKbps: 128,
  },
  standard: {
    id: 'standard',
    label: 'Estándar',
    description: 'Buen equilibrio entre nitidez pixel art, velocidad y peso del archivo.',
    bitrateMultiplier: 1.0,
    defaultAudioBitrateKbps: 192,
  },
  high: {
    id: 'high',
    label: 'Alta calidad',
    description: 'Bordes pixel art muy definidos y audio limpio; recomendado para redes.',
    bitrateMultiplier: 1.6,
    defaultAudioBitrateKbps: 192,
  },
  maximum: {
    id: 'maximum',
    label: 'Máxima calidad',
    description: 'Compresión mínima para conservar cada píxel y degradado intacto.',
    bitrateMultiplier: 2.5,
    defaultAudioBitrateKbps: 320,
  },
};

export const FRAMING_MODE_META: Record<
  ExportFramingMode,
  { label: string; description: string }
> = {
  fit: {
    label: 'Ajustar contenido',
    description: 'Muestra toda la escena completa dentro del marco sin recortar bordes.',
  },
  fill: {
    label: 'Rellenar pantalla',
    description: 'Cubre toda la resolución conservando proporciones de escenarios y personajes.',
  },
  preserve: {
    label: 'Mantener proporciones',
    description: 'Conserva la relación exacta del lienzo original con márgenes limpios.',
  },
  crop: {
    label: 'Recortar bordes',
    description: 'Centra el contenido principal y recorta suavemente el exceso lateral o vertical.',
  },
  'extended-bg': {
    label: 'Fondo extendido',
    description: 'Extiende el escenario al marco completo manteniendo personajes y subtítulos centrados.',
  },
};

export const PIXEL_SCALING_META: Record<
  PixelScalingMode,
  { label: string; description: string }
> = {
  nearest: {
    label: 'Nearest Neighbor (Pixel Art)',
    description: 'Conserva píxeles nítidos y bordes definidos sin suavizado borroso.',
  },
  bilinear: {
    label: 'Bilinear (Suave)',
    description: 'Interpola suavemente fondos importados o fotografías de alta resolución.',
  },
  auto: {
    label: 'Automático',
    description: 'Aplica Nearest Neighbor en sprites/escenarios pixel art y suavizado en fondos HD.',
  },
};

export const EXPORT_STATUS_LABELS_ES: Record<ExportJobStatus, string> = {
  idle: 'Listo para exportar',
  preparing: 'Preparando proyecto',
  'loading-resources': 'Cargando recursos',
  'processing-audio': 'Procesando audio',
  'rendering-frames': 'Renderizando fotogramas',
  encoding: 'Codificando video',
  finalizing: 'Finalizando archivo',
  completed: 'Exportación completada',
  cancelled: 'Exportación cancelada',
  error: 'Error de exportación',
};
