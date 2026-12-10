import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Cpu,
  Download,
  Eye,
  Film,
  HardDrive,
  Loader2,
  Play,
  RefreshCw,
  Sliders,
  Sparkles,
  Terminal,
  Volume2,
  X,
  XCircle,
  Zap,
} from 'lucide-react';
import { formatFileSize } from '../../services/audioService';
import { computeAspectRatioLabel } from '../../services/exportConfigService';
import {
  ALLOWED_FFMPEG_ENCODERS,
  FFMPEG_ENCODER_LABELS,
} from '../../services/ffmpegCommandBuilder';
import {
  EXPORT_AUDIO_BITRATE_OPTIONS,
  EXPORT_FPS_OPTIONS,
  FRAMING_MODE_META,
  PIXEL_SCALING_META,
  QUALITY_PROFILES,
  RESOLUTION_PRESETS,
  SOCIAL_EXPORT_PRESETS,
  type CodecSupportReport,
  type ExportAspectCategory,
  type ExportAudioBitrateKbps,
  type ExportCompositionSnapshot,
  type ExportContainerFormat,
  type ExportFileSizeEstimate,
  type ExportFps,
  type ExportFramingMode,
  type ExportHardwarePreference,
  type ExportMemoryAssessment,
  type ExportProgressState,
  type ExportQualityProfileId,
  type ExportRenderEngineMode,
  type ExportReviewCheckpoint,
  type ExportValidationIssue,
  type ExportVideoConfig,
  type ExportVideoResult,
  type FfmpegEncoderId,
  type LocalFfmpegCapabilities,
  type PixelScalingMode,
  type ResolutionPresetOption,
  type SocialExportPreset,
} from '../../types/export';
import type { ExportModalView } from '../../hooks/useVideoExport';
import { ExportCompleteView } from './ExportCompleteView';
import { ExportProgressView } from './ExportProgressView';

interface ExportVideoModalProps {
  open: boolean;
  view: ExportModalView;
  snapshot: ExportCompositionSnapshot | null;
  config: ExportVideoConfig;
  capabilities: CodecSupportReport | null;
  isProbingCapabilities: boolean;
  localFfmpegCapabilities: LocalFfmpegCapabilities | null;
  isProbingLocalFfmpeg: boolean;
  progress: ExportProgressState;
  fullResult: ExportVideoResult | null;
  sampleResult: ExportVideoResult | null;
  activeJobKind: 'none' | 'full' | 'sample';
  isExporting: boolean;
  previewTimeSec: number;
  checkpoints: ExportReviewCheckpoint[];
  exactTotalFrames: number;
  sizeEstimate: ExportFileSizeEstimate;
  memoryAssessment: ExportMemoryAssessment;
  validationIssues: ExportValidationIssue[];
  hasBlockingValidationError: boolean;
  lastBannerNotice: { type: 'cancelled' | 'error'; message: string } | null;
  onClose: () => void;
  onResetToConfig: () => void;
  onChangePreviewTime: (sec: number) => void;
  onUpdateConfig: (patch: Partial<ExportVideoConfig>) => void;
  onApplyResolutionPreset: (preset: ResolutionPresetOption) => void;
  onSelectAspectCategory: (category: ExportAspectCategory) => void;
  onSetCustomDimensions: (width: number, height: number) => void;
  onApplyQualityProfile: (quality: ExportQualityProfileId) => void;
  onApplySocialPreset: (preset: SocialExportPreset) => void;
  onSelectFps: (fps: ExportFps) => void;
  onSelectFormat: (format: ExportContainerFormat) => void;
  onSelectRenderEngine: (engine: ExportRenderEngineMode) => void;
  onSelectHardwareAcceleration: (pref: ExportHardwarePreference) => void;
  onSelectFfmpegEncoder: (encoder: FfmpegEncoderId) => void;
  onRefreshLocalFfmpeg: () => void;
  onRenderPreviewFrame: (canvas: HTMLCanvasElement, timeSec: number) => void;
  onRegisterLiveProgressCanvas: (canvas: HTMLCanvasElement | null) => void;
  onStartFullExport: () => void;
  onStartSampleExport: (startSec?: number, durationSec?: number) => void;
  onCancelExport: () => void;
  onDownloadResult: (result: ExportVideoResult, overrideBaseName?: string) => string;
}

const ASPECT_TABS: Array<{ id: ExportAspectCategory; label: string }> = [
  { id: '16:9', label: 'Horizontal 16:9' },
  { id: '9:16', label: 'Vertical 9:16' },
  { id: '1:1', label: 'Cuadrado 1:1' },
  { id: 'custom', label: 'Personalizada' },
];

const QUALITY_ORDER: ExportQualityProfileId[] = ['economic', 'standard', 'high', 'maximum'];
const FRAMING_ORDER: ExportFramingMode[] = ['fit', 'fill', 'preserve', 'crop', 'extended-bg'];
const SCALING_ORDER: PixelScalingMode[] = ['nearest', 'bilinear', 'auto'];

const HARDWARE_ACCEL_OPTIONS: Array<{
  id: ExportHardwarePreference;
  label: string;
  hint: string;
}> = [
  { id: 'prefer-hardware', label: 'GPU (Hardware)', hint: 'Prioriza tarjeta gráfica (AMD / NVIDIA / Intel)' },
  { id: 'prefer-software', label: 'CPU (Software)', hint: 'Codificación por procesador (máxima compatibilidad)' },
  { id: 'no-preference', label: 'Automático', hint: 'El navegador elige GPU o CPU según disponibilidad' },
];

export function ExportVideoModal(props: ExportVideoModalProps) {
  const {
    open,
    view,
    snapshot,
    config,
    capabilities,
    isProbingCapabilities,
    localFfmpegCapabilities,
    isProbingLocalFfmpeg,
    progress,
    fullResult,
    sampleResult,
    activeJobKind,
    isExporting,
    previewTimeSec,
    checkpoints,
    exactTotalFrames,
    sizeEstimate,
    memoryAssessment,
    validationIssues,
    hasBlockingValidationError,
    lastBannerNotice,
    onClose,
    onResetToConfig,
    onChangePreviewTime,
    onUpdateConfig,
    onApplyResolutionPreset,
    onSelectAspectCategory,
    onSetCustomDimensions,
    onApplyQualityProfile,
    onApplySocialPreset,
    onSelectFps,
    onSelectFormat,
    onSelectRenderEngine,
    onSelectHardwareAcceleration,
    onSelectFfmpegEncoder,
    onRefreshLocalFfmpeg,
    onRenderPreviewFrame,
    onRegisterLiveProgressCanvas,
    onStartFullExport,
    onStartSampleExport,
    onCancelExport,
    onDownloadResult,
  } = props;

  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [customWidthInput, setCustomWidthInput] = useState(String(config.width));
  const [customHeightInput, setCustomHeightInput] = useState(String(config.height));
  const [activeSocialPresetId, setActiveSocialPresetId] = useState<string | null>(null);

  useEffect(() => {
    setCustomWidthInput(String(config.width));
    setCustomHeightInput(String(config.height));
  }, [config.width, config.height]);

  // Render live pre-export preview frame whenever modal is in config view or preview parameters change
  useEffect(() => {
    if (!open || view !== 'config' || !snapshot) return;
    const canvas = previewCanvasRef.current;
    if (!canvas) return;
    onRenderPreviewFrame(canvas, previewTimeSec);
  }, [
    open,
    view,
    snapshot,
    previewTimeSec,
    config.width,
    config.height,
    config.fps,
    config.framingMode,
    config.pixelScalingMode,
    onRenderPreviewFrame,
  ]);

  const aspectLabel = useMemo(
    () => computeAspectRatioLabel(config.width, config.height),
    [config.width, config.height],
  );

  const visibleResolutionPresets = useMemo(
    () =>
      config.aspectCategory === 'custom'
        ? []
        : RESOLUTION_PRESETS.filter((p) => p.category === config.aspectCategory),
    [config.aspectCategory],
  );

  if (!open || !snapshot) return null;

  const durationSec = snapshot.durationSec;
  const bitrateMbps = Number((config.videoBitrateBps / 1_000_000).toFixed(1));
  const isGeneratingSample = activeJobKind === 'sample';
  const isLocalFfmpegMode = config.renderEngine === 'local-ffmpeg';
  const isActiveEngineProbing = isLocalFfmpegMode ? isProbingLocalFfmpeg : isProbingCapabilities;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-video-modal-title"
      data-testid="export-video-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#03060c]/85 p-2 backdrop-blur-sm sm:p-4"
    >
      <div className="flex max-h-[95vh] w-full max-w-[1220px] flex-col overflow-hidden rounded-xl border border-[#2a3b58] bg-[#0a0f1c] shadow-2xl">
        {/* Top Modal Header */}
        <header className="flex flex-wrap items-center justify-between gap-2 border-b border-[#233048] bg-[#0d1424] px-4 py-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-md border border-[#10b981]/50 bg-[#0b2a22]">
              <Film className="h-4 w-4 text-[#34d399]" aria-hidden="true" />
            </div>
            <div>
              <h2
                id="export-video-modal-title"
                className="font-pixel text-xs tracking-wide text-[#eef3fb] sm:text-sm"
              >
                EXPORTAR VIDEO
              </h2>
              <p className="text-[11px] text-[#9fb0cb]">
                {snapshot.projectName} ·{' '}
                <span data-testid="export-header-duration" className="font-mono-tabular text-[#eef3fb]">
                  {durationSec.toFixed(1)}s
                </span>
                {typeof snapshot.timeline.videoEndSec === 'number' && (
                  <span
                    data-testid="export-final-cut-badge"
                    className="ml-1.5 rounded border border-[#f59e0b]/60 bg-[#2a1a08] px-1.5 py-0.5 text-[10px] font-semibold text-[#fde68a]"
                  >
                    Corte final
                  </span>
                )}{' '}
                ·{' '}
                <span data-testid="export-header-frame-count" className="font-mono-tabular text-[#7dd3fc]">
                  {exactTotalFrames} fotogramas @ {config.fps} FPS
                </span>
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={isExporting}
            title={isExporting ? 'Cancela la exportación antes de cerrar' : 'Cerrar ventana'}
            data-testid="export-modal-close-btn"
            className="rounded border border-[#233048] bg-[#111827] p-1.5 text-[#9fb0cb] transition-colors hover:border-[#3b5278] hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </header>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto p-3.5 sm:p-4">
          {view === 'exporting' ? (
            <ExportProgressView
              projectName={snapshot.projectName}
              config={config}
              durationSec={durationSec}
              progress={progress}
              onRegisterPreviewCanvas={onRegisterLiveProgressCanvas}
              onCancel={onCancelExport}
            />
          ) : view === 'completed' && fullResult ? (
            <ExportCompleteView
              result={fullResult}
              initialFileName={config.fileName}
              onDownload={onDownloadResult}
              onExportAgain={onResetToConfig}
              onBackToEditor={onClose}
            />
          ) : (
            <div className="flex flex-col gap-4">
              {/* Optional Cancelled / Error banner */}
              {lastBannerNotice && (
                <div
                  role="alert"
                  data-testid="export-banner-notice"
                  className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-xs ${
                    lastBannerNotice.type === 'error'
                      ? 'border-[#ef4444]/60 bg-[#351319] text-[#fecaca]'
                      : 'border-[#f59e0b]/60 bg-[#2a1c0a] text-[#fde68a]'
                  }`}
                >
                  {lastBannerNotice.type === 'error' ? (
                    <XCircle className="h-4 w-4 shrink-0 text-[#f87171]" aria-hidden="true" />
                  ) : (
                    <AlertTriangle className="h-4 w-4 shrink-0 text-[#fbbf24]" aria-hidden="true" />
                  )}
                  <span>{lastBannerNotice.message}</span>
                </div>
              )}

              {/* Quick Social Media Presets Strip (100% editable afterwards) */}
              <section
                aria-label="Presets rápidos de redes sociales"
                className="rounded-lg border border-[#233048] bg-[#0d1321] p-3"
              >
                <div className="mb-2 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-[11px] font-bold tracking-wide text-[#cbd5e1] uppercase">
                    <Sparkles className="h-3.5 w-3.5 text-[#c084fc]" aria-hidden="true" />
                    <span>Presets rápidos para redes sociales</span>
                  </div>
                  <span className="text-[10px] text-[#7c90b2]">
                    Todos los valores se pueden ajustar después
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3 lg:grid-cols-6">
                  {SOCIAL_EXPORT_PRESETS.map((preset) => {
                    const isSelected =
                      activeSocialPresetId === preset.id &&
                      config.width === preset.width &&
                      config.height === preset.height &&
                      config.fps === preset.fps;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => {
                          setActiveSocialPresetId(preset.id);
                          onApplySocialPreset(preset);
                        }}
                        data-testid={`export-social-preset-${preset.id}`}
                        className={`flex flex-col items-start rounded border px-2.5 py-2 text-left transition-colors ${
                          isSelected
                            ? 'border-[#38bdf8] bg-[#0c243a] text-[#eef3fb]'
                            : 'border-[#233048] bg-[#111827] text-[#cbd5e1] hover:border-[#3b5278] hover:bg-[#162033]'
                        }`}
                      >
                        <span className="text-[11px] font-bold">{preset.name}</span>
                        <span className="mt-0.5 text-[10px] text-[#8ca0c2]">
                          {preset.width}×{preset.height} · {preset.fps}fps
                        </span>
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* Main 2-Column Export Workspace */}
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.02fr)_minmax(0,1.15fr)]">
                {/* LEFT COLUMN: Pre-Export Frame Preview + Checkpoints + 3s Sample Export */}
                <div className="flex flex-col gap-3">
                  <section
                    aria-label="Previsualización antes de exportar"
                    className="flex flex-col gap-2.5 rounded-lg border border-[#233048] bg-[#0d1321] p-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 text-xs font-bold text-[#eef3fb]">
                        <Eye className="h-3.5 w-3.5 text-[#38bdf8]" aria-hidden="true" />
                        <span>Previsualización de salida</span>
                      </div>
                      <span
                        data-testid="export-preview-meta"
                        className="font-mono-tabular text-[11px] text-[#7dd3fc]"
                      >
                        {config.width}×{config.height} ({aspectLabel}) · {previewTimeSec.toFixed(2)}s
                      </span>
                    </div>

                    {/* Clean render canvas (Zero editor UI overlays) */}
                    <div className="flex h-[260px] items-center justify-center overflow-hidden rounded border border-[#1e2c45] bg-[#04070e] p-2 sm:h-[300px]">
                      <canvas
                        ref={previewCanvasRef}
                        data-testid="export-preview-canvas"
                        className="max-h-full max-w-full rounded-sm shadow-lg [image-rendering:pixelated]"
                      />
                    </div>

                    {/* Time scrubber */}
                    <div className="flex items-center gap-2.5">
                      <span className="font-mono-tabular text-[10px] text-[#7c90b2]">0.0s</span>
                      <input
                        type="range"
                        aria-label="Tiempo de previsualización antes de exportar"
                        min={0}
                        max={Math.max(0.1, durationSec)}
                        step={0.05}
                        value={Math.min(durationSec, previewTimeSec)}
                        onChange={(e) => onChangePreviewTime(Number(e.target.value))}
                        data-testid="export-preview-scrubber"
                        className="h-1.5 flex-1 cursor-pointer accent-[#38bdf8]"
                      />
                      <span className="font-mono-tabular text-[10px] text-[#7c90b2]">
                        {durationSec.toFixed(1)}s
                      </span>
                    </div>

                    {/* Review Checkpoints */}
                    <div className="flex flex-wrap items-center gap-1.5">
                      {checkpoints.map((cp) => {
                        const isNear = Math.abs(previewTimeSec - cp.timeSec) < 0.08;
                        return (
                          <button
                            key={cp.id}
                            type="button"
                            onClick={() => onChangePreviewTime(cp.timeSec)}
                            title={`${cp.description} (${cp.timeSec.toFixed(2)}s)`}
                            data-testid={`export-checkpoint-${cp.id}`}
                            className={`rounded border px-2 py-1 text-[10px] font-semibold transition-colors ${
                              isNear
                                ? 'border-[#38bdf8] bg-[#0c243a] text-[#e0f2fe]'
                                : 'border-[#233048] bg-[#111827] text-[#9fb0cb] hover:border-[#3b5278] hover:text-white'
                            }`}
                          >
                            {cp.label}
                          </button>
                        );
                      })}
                    </div>
                  </section>

                  {/* 3-Second Sample Export Card */}
                  <section
                    aria-label="Exportación de muestra rápida"
                    className="flex flex-col gap-2.5 rounded-lg border border-[#233048] bg-[#0d1321] p-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="text-xs font-bold text-[#eef3fb]">
                          Muestra de prueba (3 segundos)
                        </h3>
                        <p className="text-[11px] text-[#8ca0c2]">
                          Genera un clip real de 3s desde {previewTimeSec.toFixed(1)}s con estos mismos ajustes sin modificar tu proyecto.
                        </p>
                      </div>

                      {isGeneratingSample ? (
                        <button
                          type="button"
                          onClick={onCancelExport}
                          data-testid="export-sample-cancel-btn"
                          className="inline-flex items-center gap-1.5 rounded border border-[#ef4444]/60 bg-[#351319] px-2.5 py-1.5 text-[11px] font-semibold text-[#fecaca]"
                        >
                          <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Cancelar muestra</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onStartSampleExport(previewTimeSec, 3)}
                          disabled={isExporting || hasBlockingValidationError || isActiveEngineProbing}
                          data-testid="export-sample-btn"
                          className="inline-flex items-center gap-1.5 rounded border border-[#38bdf8]/60 bg-[#0c243a] px-3 py-1.5 text-[11px] font-semibold text-[#e0f2fe] transition-colors hover:bg-[#133554] disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          <Play className="h-3.5 w-3.5 text-[#38bdf8]" aria-hidden="true" />
                          <span>Generar muestra</span>
                        </button>
                      )}
                    </div>

                    {isGeneratingSample && (
                      <div
                        data-testid="export-sample-progress"
                        className="flex flex-col gap-1.5 rounded border border-[#1e2c45] bg-[#080d18] p-2.5"
                      >
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="flex items-center gap-1.5 text-[#7dd3fc]">
                            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                            <span>{progress.statusLabel}</span>
                          </span>
                          <span className="font-mono-tabular font-semibold text-[#eef3fb]">
                            {progress.currentFrame}/{progress.totalFrames} ({progress.percent.toFixed(0)}%)
                          </span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded bg-[#111827]">
                          <div
                            className="h-full bg-[#38bdf8] transition-[width] duration-150"
                            style={{ width: `${Math.max(2, progress.percent)}%` }}
                          />
                        </div>
                      </div>
                    )}

                    {sampleResult && !isGeneratingSample && (
                      <div
                        data-testid="export-sample-result"
                        className="flex flex-col gap-2 rounded border border-[#10b981]/40 bg-[#071514] p-2.5"
                      >
                        <div className="flex items-center justify-between gap-2 text-[11px]">
                          <span className="flex items-center gap-1.5 font-semibold text-[#a7f3d0]">
                            <CheckCircle2 className="h-3.5 w-3.5 text-[#34d399]" aria-hidden="true" />
                            <span>
                              Muestra lista · {sampleResult.width}×{sampleResult.height} ·{' '}
                              {sampleResult.durationSec.toFixed(1)}s ·{' '}
                              {formatFileSize(sampleResult.fileSizeBytes)}
                              {sampleResult.accelerationLabel
                                ? ` · ${sampleResult.accelerationLabel}`
                                : ''}
                            </span>
                          </span>
                          <button
                            type="button"
                            onClick={() => onDownloadResult(sampleResult)}
                            data-testid="export-sample-download-btn"
                            className="inline-flex items-center gap-1 rounded border border-[#34d399]/50 bg-[#0b2a22] px-2 py-0.5 text-[10px] font-semibold text-[#a7f3d0] hover:bg-[#114034]"
                          >
                            <Download className="h-3 w-3" aria-hidden="true" />
                            <span>Descargar</span>
                          </button>
                        </div>
                        <video
                          key={sampleResult.objectUrl}
                          src={sampleResult.objectUrl}
                          controls
                          playsInline
                          preload="auto"
                          data-testid="export-sample-video"
                          className="min-h-[120px] max-h-[175px] w-full rounded bg-black object-contain"
                        />
                      </div>
                    )}
                  </section>
                </div>

                {/* RIGHT COLUMN: Complete Export Configuration */}
                <div className="flex flex-col gap-3">
                  {/* Filename + Format & Detected Codec */}
                  <section className="grid grid-cols-1 gap-3 rounded-lg border border-[#233048] bg-[#0d1321] p-3 sm:grid-cols-[minmax(0,1fr)_170px]">
                    <div>
                      <label
                        htmlFor="export-filename-input"
                        className="mb-1 block text-[11px] font-semibold text-[#cbd5e1]"
                      >
                        Nombre del archivo
                      </label>
                      <input
                        id="export-filename-input"
                        type="text"
                        value={config.fileName}
                        onChange={(e) => onUpdateConfig({ fileName: e.target.value })}
                        data-testid="export-filename-input"
                        className="w-full rounded border border-[#2a3b58] bg-[#080d18] px-2.5 py-1.5 text-xs text-[#eef3fb] focus:border-[#38bdf8] focus:outline-none"
                      />
                    </div>

                    <div>
                      <span className="mb-1 block text-[11px] font-semibold text-[#cbd5e1]">
                        Formato de salida
                      </span>
                      <div className="grid grid-cols-2 gap-1">
                        {(['mp4', 'webm'] as ExportContainerFormat[]).map((fmt) => (
                          <button
                            key={fmt}
                            type="button"
                            onClick={() => onSelectFormat(fmt)}
                            data-testid={`export-format-${fmt}`}
                            className={`rounded border px-2 py-1.5 text-xs font-bold uppercase transition-colors ${
                              config.format === fmt
                                ? 'border-[#38bdf8] bg-[#0c243a] text-[#e0f2fe]'
                                : 'border-[#233048] bg-[#111827] text-[#9fb0cb] hover:text-white'
                            }`}
                          >
                            {fmt}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Render Engine & GPU / CPU Hardware Acceleration Controls */}
                    <div className="sm:col-span-2 flex flex-col gap-2.5 border-t border-[#1d283d] pt-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="flex items-center gap-1.5 text-[11px] font-bold tracking-wide text-[#cbd5e1] uppercase">
                          <Zap className="h-3.5 w-3.5 text-[#34d399]" aria-hidden="true" />
                          <span>Motor y aceleración (GPU / CPU)</span>
                        </span>
                        {localFfmpegCapabilities?.encoders.h264_amf && (
                          <span className="rounded border border-[#10b981]/50 bg-[#0b2a22] px-1.5 py-0.5 text-[10px] font-semibold text-[#6ee7b7]">
                            AMD AMF disponible
                          </span>
                        )}
                      </div>

                      {/* Engine Switcher: WebCodecs Browser vs Local FFmpeg (AMD Windows) */}
                      <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                        <button
                          type="button"
                          onClick={() => onSelectRenderEngine('webcodecs')}
                          data-testid="export-engine-webcodecs"
                          className={`flex items-start gap-2 rounded border px-2.5 py-2 text-left transition-colors ${
                            !isLocalFfmpegMode
                              ? 'border-[#38bdf8] bg-[#0c243a] text-[#eef3fb]'
                              : 'border-[#233048] bg-[#111827] text-[#9fb0cb] hover:border-[#3b5278] hover:text-white'
                          }`}
                        >
                          <Zap
                            className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${
                              !isLocalFfmpegMode ? 'text-[#38bdf8]' : 'text-[#64748b]'
                            }`}
                            aria-hidden="true"
                          />
                          <div className="min-w-0">
                            <div className="text-[11px] font-bold">Navegador (WebCodecs)</div>
                            <div className="text-[10px] text-[#8ca0c2]">
                              Aceleración GPU/CPU directa sin instalar nada
                            </div>
                          </div>
                        </button>

                        <button
                          type="button"
                          onClick={() => onSelectRenderEngine('local-ffmpeg')}
                          data-testid="export-engine-local-ffmpeg"
                          className={`flex items-start gap-2 rounded border px-2.5 py-2 text-left transition-colors ${
                            isLocalFfmpegMode
                              ? 'border-[#34d399] bg-[#0b2a22] text-[#ecfdf5]'
                              : 'border-[#233048] bg-[#111827] text-[#9fb0cb] hover:border-[#3b5278] hover:text-white'
                          }`}
                        >
                          <Terminal
                            className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${
                              isLocalFfmpegMode ? 'text-[#34d399]' : 'text-[#64748b]'
                            }`}
                            aria-hidden="true"
                          />
                          <div className="min-w-0">
                            <div className="text-[11px] font-bold">
                              FFmpeg local (GPU AMD Windows)
                            </div>
                            <div className="text-[10px] text-[#8ca0c2]">
                              Usa h264_amf / hevc_amf en tu PC o CPU local
                            </div>
                          </div>
                        </button>
                      </div>

                      {!isLocalFfmpegMode ? (
                        <>
                          {/* WebCodecs GPU / CPU / Auto selector */}
                          <div>
                            <span className="mb-1 block text-[10px] font-semibold text-[#9fb0cb]">
                              Preferencia de aceleración WebCodecs
                            </span>
                            <div className="grid grid-cols-3 gap-1">
                              {HARDWARE_ACCEL_OPTIONS.map((opt) => {
                                const isSelected = config.hardwareAcceleration === opt.id;
                                return (
                                  <button
                                    key={opt.id}
                                    type="button"
                                    title={opt.hint}
                                    onClick={() => onSelectHardwareAcceleration(opt.id)}
                                    data-testid={`export-hw-${opt.id}`}
                                    className={`rounded border px-2 py-1.5 text-[11px] font-semibold transition-colors ${
                                      isSelected
                                        ? 'border-[#38bdf8] bg-[#0c243a] text-[#e0f2fe]'
                                        : 'border-[#233048] bg-[#111827] text-[#9fb0cb] hover:border-[#3b5278] hover:text-white'
                                    }`}
                                  >
                                    {opt.label}
                                  </button>
                                );
                              })}
                            </div>
                          </div>

                          {/* Live probed WebCodecs transparency strip */}
                          <div
                            data-testid="export-codec-status"
                            className="flex flex-wrap items-center justify-between gap-2 rounded border border-[#1d283d] bg-[#080d18] px-2.5 py-1.5 text-[11px]"
                          >
                            <div className="flex items-center gap-1.5 text-[#cbd5e1]">
                              <Cpu className="h-3.5 w-3.5 shrink-0 text-[#38bdf8]" aria-hidden="true" />
                              {isProbingCapabilities ? (
                                <span className="text-[#9fb0cb]">
                                  Verificando códecs y aceleración GPU/CPU...
                                </span>
                              ) : capabilities ? (
                                <span>
                                  <strong className="text-[#eef3fb]">
                                    {capabilities.resolvedFormat?.toUpperCase() ?? 'No compatible'}
                                  </strong>{' '}
                                  · {capabilities.resolvedVideoCodecLabel} ·{' '}
                                  <strong className="text-[#7dd3fc]">
                                    {capabilities.resolvedAccelerationLabel}
                                  </strong>{' '}
                                  · {capabilities.resolvedAudioCodecLabel}
                                </span>
                              ) : null}
                            </div>
                          </div>
                        </>
                      ) : (
                        <>
                          {/* Local FFmpeg AMD Windows encoder selector & live status */}
                          <div className="flex flex-col gap-2 rounded border border-[#1d283d] bg-[#080d18] p-2.5">
                            <div className="flex items-center justify-between gap-2">
                              <div
                                data-testid="export-ffmpeg-status"
                                className="flex min-w-0 flex-1 items-center gap-1.5 text-[11px] text-[#cbd5e1]"
                              >
                                <Terminal
                                  className={`h-3.5 w-3.5 shrink-0 ${
                                    localFfmpegCapabilities?.ffmpegAvailable
                                      ? 'text-[#34d399]'
                                      : 'text-[#fbbf24]'
                                  }`}
                                  aria-hidden="true"
                                />
                                {isProbingLocalFfmpeg ? (
                                  <span className="truncate text-[#9fb0cb]">
                                    Detectando FFmpeg local y GPU AMD AMF...
                                  </span>
                                ) : localFfmpegCapabilities?.ffmpegAvailable ? (
                                  <span className="truncate">
                                    FFmpeg{' '}
                                    <strong className="font-mono-tabular text-[#eef3fb]">
                                      {(localFfmpegCapabilities.ffmpegVersion ?? 'listo').split('-')[0]}
                                    </strong>{' '}
                                    · Recomendado:{' '}
                                    <strong className="text-[#6ee7b7]">
                                      {localFfmpegCapabilities.recommendedLabel}
                                    </strong>
                                  </span>
                                ) : (
                                  <span className="truncate text-[#fde68a]">
                                    {localFfmpegCapabilities?.serverReachable
                                      ? 'FFmpeg no encontrado (instala: winget install Gyan.FFmpeg)'
                                      : 'Servidor local no detectado (abre con INICIAR.bat)'}
                                  </span>
                                )}
                              </div>

                              <button
                                type="button"
                                onClick={onRefreshLocalFfmpeg}
                                disabled={isProbingLocalFfmpeg}
                                data-testid="export-ffmpeg-refresh-btn"
                                className="inline-flex shrink-0 items-center gap-1 rounded border border-[#233048] bg-[#111827] px-2 py-0.5 text-[10px] font-semibold text-[#cbd5e1] transition-colors hover:border-[#38bdf8] hover:text-white disabled:opacity-40"
                              >
                                <RefreshCw
                                  className={`h-3 w-3 ${isProbingLocalFfmpeg ? 'animate-spin' : ''}`}
                                  aria-hidden="true"
                                />
                                <span>Detectar</span>
                              </button>
                            </div>

                            <div>
                              <label
                                htmlFor="export-ffmpeg-encoder-select"
                                className="mb-1 block text-[10px] font-semibold text-[#9fb0cb]"
                              >
                                Codificador FFmpeg local (AMD AMF / GPU / CPU)
                              </label>
                              <select
                                id="export-ffmpeg-encoder-select"
                                value={config.ffmpegEncoder}
                                onChange={(e) =>
                                  onSelectFfmpegEncoder(e.target.value as FfmpegEncoderId)
                                }
                                data-testid="export-ffmpeg-encoder-select"
                                className="w-full rounded border border-[#2a3b58] bg-[#0d1321] px-2 py-1.5 text-xs text-[#eef3fb] focus:border-[#34d399] focus:outline-none"
                              >
                                {ALLOWED_FFMPEG_ENCODERS.map((encId) => {
                                  const available =
                                    encId === 'auto'
                                      ? Boolean(localFfmpegCapabilities?.ffmpegAvailable)
                                      : encId === 'h264_amf'
                                        ? Boolean(localFfmpegCapabilities?.encoders.h264_amf)
                                        : encId === 'hevc_amf'
                                          ? Boolean(localFfmpegCapabilities?.encoders.hevc_amf)
                                          : encId === 'h264_nvenc'
                                            ? Boolean(localFfmpegCapabilities?.encoders.h264_nvenc)
                                            : encId === 'h264_qsv'
                                              ? Boolean(localFfmpegCapabilities?.encoders.h264_qsv)
                                              : encId === 'libx264'
                                                ? Boolean(localFfmpegCapabilities?.encoders.libx264)
                                                : Boolean(
                                                    localFfmpegCapabilities?.encoders.libvpx_vp9,
                                                  );
                                  const suffix =
                                    encId !== 'auto' &&
                                    localFfmpegCapabilities?.ffmpegAvailable &&
                                    !available
                                      ? ' (no detectado aquí)'
                                      : '';
                                  return (
                                    <option key={encId} value={encId}>
                                      {FFMPEG_ENCODER_LABELS[encId]}
                                      {suffix}
                                    </option>
                                  );
                                })}
                              </select>
                              <p className="mt-1 text-[10px] text-[#8ca0c2]">
                                En Windows con GPU AMD Radeon y FFmpeg instalado (Gyan.FFmpeg),{' '}
                                <strong className="text-[#cbd5e1]">Automático</strong> activa{' '}
                                <code className="font-mono-tabular text-[#6ee7b7]">h264_amf</code>{' '}
                                por hardware automáticamente.
                              </p>
                            </div>
                          </div>
                        </>
                      )}
                    </div>
                  </section>

                  {/* Resolution, Custom Dimensions & Framing Mode */}
                  <section className="flex flex-col gap-2.5 rounded-lg border border-[#233048] bg-[#0d1321] p-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold tracking-wide text-[#cbd5e1] uppercase">
                        Resolución y encuadre
                      </span>
                      <span className="font-mono-tabular text-[11px] text-[#7dd3fc]">
                        Relación {aspectLabel}
                      </span>
                    </div>

                    {/* Category Tabs */}
                    <div className="grid grid-cols-2 gap-1 sm:grid-cols-4">
                      {ASPECT_TABS.map((tab) => (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => {
                            setActiveSocialPresetId(null);
                            onSelectAspectCategory(tab.id);
                          }}
                          data-testid={`export-aspect-tab-${tab.id}`}
                          className={`rounded border px-2 py-1.5 text-[11px] font-semibold transition-colors ${
                            config.aspectCategory === tab.id
                              ? 'border-[#38bdf8] bg-[#0c243a] text-[#e0f2fe]'
                              : 'border-[#233048] bg-[#111827] text-[#9fb0cb] hover:text-white'
                          }`}
                        >
                          {tab.label}
                        </button>
                      ))}
                    </div>

                    {/* Preset Resolution Buttons OR Custom Width/Height Inputs */}
                    {config.aspectCategory === 'custom' ? (
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label
                            htmlFor="export-custom-width"
                            className="mb-1 block text-[10px] text-[#9fb0cb]"
                          >
                            Ancho (px)
                          </label>
                          <input
                            id="export-custom-width"
                            type="number"
                            min={256}
                            max={3840}
                            step={2}
                            value={customWidthInput}
                            onChange={(e) => {
                              setCustomWidthInput(e.target.value);
                              const num = Number(e.target.value);
                              if (Number.isFinite(num) && num >= 256) {
                                onSetCustomDimensions(num, config.height);
                              }
                            }}
                            data-testid="export-custom-width-input"
                            className="w-full rounded border border-[#2a3b58] bg-[#080d18] px-2.5 py-1.5 font-mono-tabular text-xs text-[#eef3fb]"
                          />
                        </div>
                        <div>
                          <label
                            htmlFor="export-custom-height"
                            className="mb-1 block text-[10px] text-[#9fb0cb]"
                          >
                            Alto (px)
                          </label>
                          <input
                            id="export-custom-height"
                            type="number"
                            min={256}
                            max={3840}
                            step={2}
                            value={customHeightInput}
                            onChange={(e) => {
                              setCustomHeightInput(e.target.value);
                              const num = Number(e.target.value);
                              if (Number.isFinite(num) && num >= 256) {
                                onSetCustomDimensions(config.width, num);
                              }
                            }}
                            data-testid="export-custom-height-input"
                            className="w-full rounded border border-[#2a3b58] bg-[#080d18] px-2.5 py-1.5 font-mono-tabular text-xs text-[#eef3fb]"
                          />
                        </div>
                      </div>
                    ) : (
                      <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                        {visibleResolutionPresets.map((preset) => {
                          const isSelected =
                            config.width === preset.width && config.height === preset.height;
                          return (
                            <button
                              key={preset.id}
                              type="button"
                              onClick={() => {
                                setActiveSocialPresetId(null);
                                onApplyResolutionPreset(preset);
                              }}
                              data-testid={`export-res-${preset.id}`}
                              className={`flex flex-col items-start rounded border px-2 py-1.5 text-left transition-colors ${
                                isSelected
                                  ? 'border-[#38bdf8] bg-[#0c243a] text-[#eef3fb]'
                                  : 'border-[#233048] bg-[#111827] text-[#cbd5e1] hover:border-[#3b5278]'
                              }`}
                            >
                              <span className="font-mono-tabular text-[11px] font-bold">
                                {preset.label}
                              </span>
                              <span className="text-[10px] text-[#8ca0c2]">{preset.badge}</span>
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {/* Framing Mode Selector */}
                    <div>
                      <label
                        htmlFor="export-framing-select"
                        className="mb-1 block text-[11px] font-semibold text-[#cbd5e1]"
                      >
                        Modo de adaptación de encuadre
                      </label>
                      <select
                        id="export-framing-select"
                        value={config.framingMode}
                        onChange={(e) =>
                          onUpdateConfig({ framingMode: e.target.value as ExportFramingMode })
                        }
                        data-testid="export-framing-select"
                        className="w-full rounded border border-[#2a3b58] bg-[#080d18] px-2.5 py-1.5 text-xs text-[#eef3fb] focus:border-[#38bdf8] focus:outline-none"
                      >
                        {FRAMING_ORDER.map((mode) => (
                          <option key={mode} value={mode}>
                            {FRAMING_MODE_META[mode].label}
                          </option>
                        ))}
                      </select>
                      <p className="mt-1 text-[10px] text-[#8ca0c2]">
                        {FRAMING_MODE_META[config.framingMode].description}
                      </p>
                    </div>
                  </section>

                  {/* FPS + Quality Profile + Adjustable Bitrate + Pixel Scaling */}
                  <section className="flex flex-col gap-3 rounded-lg border border-[#233048] bg-[#0d1321] p-3">
                    {/* FPS Selector */}
                    <div>
                      <div className="mb-1 flex items-center justify-between text-[11px]">
                        <span className="font-semibold text-[#cbd5e1]">
                          Fotogramas por segundo (FPS)
                        </span>
                        <span className="font-mono-tabular text-[10px] text-[#7dd3fc]">
                          {exactTotalFrames} fotogramas totales
                        </span>
                      </div>
                      <div className="grid grid-cols-5 gap-1">
                        {EXPORT_FPS_OPTIONS.map((fpsOpt) => (
                          <button
                            key={fpsOpt}
                            type="button"
                            onClick={() => onSelectFps(fpsOpt)}
                            data-testid={`export-fps-${fpsOpt}`}
                            className={`rounded border py-1.5 font-mono-tabular text-xs font-bold transition-colors ${
                              config.fps === fpsOpt
                                ? 'border-[#38bdf8] bg-[#0c243a] text-[#e0f2fe]'
                                : 'border-[#233048] bg-[#111827] text-[#9fb0cb] hover:text-white'
                            }`}
                          >
                            {fpsOpt}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Quality Profile Cards */}
                    <div>
                      <span className="mb-1 block text-[11px] font-semibold text-[#cbd5e1]">
                        Calidad de video
                      </span>
                      <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                        {QUALITY_ORDER.map((qId) => {
                          const meta = QUALITY_PROFILES[qId];
                          const isSelected = config.quality === qId;
                          return (
                            <button
                              key={qId}
                              type="button"
                              onClick={() => onApplyQualityProfile(qId)}
                              data-testid={`export-quality-${qId}`}
                              className={`rounded border px-2 py-1.5 text-left transition-colors ${
                                isSelected
                                  ? 'border-[#38bdf8] bg-[#0c243a] text-[#eef3fb]'
                                  : 'border-[#233048] bg-[#111827] text-[#cbd5e1] hover:border-[#3b5278]'
                              }`}
                            >
                              <div className="text-[11px] font-bold">{meta.label}</div>
                            </button>
                          );
                        })}
                      </div>
                      <p className="mt-1 text-[10px] text-[#8ca0c2]">
                        {QUALITY_PROFILES[config.quality].description}
                      </p>
                    </div>

                    {/* Adjustable Video Bitrate Slider */}
                    <div>
                      <div className="mb-1 flex items-center justify-between text-[11px]">
                        <span className="flex items-center gap-1 font-semibold text-[#cbd5e1]">
                          <Sliders className="h-3 w-3 text-[#38bdf8]" aria-hidden="true" />
                          <span>Bitrate de video</span>
                        </span>
                        <span className="font-mono-tabular text-[#7dd3fc]">
                          {bitrateMbps.toFixed(1)} Mbps
                          {config.customBitrateEnabled ? ' (manual)' : ' (auto)'}
                        </span>
                      </div>
                      <input
                        type="range"
                        aria-label="Bitrate de video en Mbps"
                        min={1}
                        max={35}
                        step={0.5}
                        value={Math.min(35, Math.max(1, bitrateMbps))}
                        onChange={(e) =>
                          onUpdateConfig({
                            customBitrateEnabled: true,
                            videoBitrateBps: Math.round(Number(e.target.value) * 1_000_000),
                          })
                        }
                        data-testid="export-bitrate-slider"
                        className="h-1.5 w-full cursor-pointer accent-[#38bdf8]"
                      />
                    </div>

                    {/* Pixel Art Scaling + Audio Settings Row */}
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      <div>
                        <label
                          htmlFor="export-pixel-scaling"
                          className="mb-1 block text-[11px] font-semibold text-[#cbd5e1]"
                        >
                          Escalado Pixel Art
                        </label>
                        <select
                          id="export-pixel-scaling"
                          value={config.pixelScalingMode}
                          onChange={(e) =>
                            onUpdateConfig({
                              pixelScalingMode: e.target.value as PixelScalingMode,
                            })
                          }
                          data-testid="export-pixel-scaling-select"
                          className="w-full rounded border border-[#2a3b58] bg-[#080d18] px-2 py-1.5 text-xs text-[#eef3fb] focus:border-[#38bdf8] focus:outline-none"
                        >
                          {SCALING_ORDER.map((mode) => (
                            <option key={mode} value={mode}>
                              {PIXEL_SCALING_META[mode].label}
                            </option>
                          ))}
                        </select>
                        <p className="mt-1 text-[10px] text-[#8ca0c2]">
                          {PIXEL_SCALING_META[config.pixelScalingMode].description}
                        </p>
                      </div>

                      <div className="flex flex-col gap-1.5 rounded border border-[#1d283d] bg-[#080d18] p-2">
                        <label className="flex cursor-pointer items-center justify-between gap-2 text-[11px] font-semibold text-[#cbd5e1]">
                          <span className="flex items-center gap-1.5">
                            <Volume2 className="h-3.5 w-3.5 text-[#34d399]" aria-hidden="true" />
                            <span>Incluir audio (48 kHz Estéreo)</span>
                          </span>
                          <input
                            type="checkbox"
                            checked={config.includeAudio}
                            onChange={(e) => onUpdateConfig({ includeAudio: e.target.checked })}
                            data-testid="export-include-audio-checkbox"
                            className="h-3.5 w-3.5 accent-[#34d399]"
                          />
                        </label>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10px] text-[#8ca0c2]">Calidad de audio</span>
                          <select
                            aria-label="Bitrate de audio en kbps"
                            value={config.audioBitrateKbps}
                            disabled={!config.includeAudio}
                            onChange={(e) =>
                              onUpdateConfig({
                                audioBitrateKbps: Number(e.target.value) as ExportAudioBitrateKbps,
                              })
                            }
                            data-testid="export-audio-bitrate-select"
                            className="rounded border border-[#2a3b58] bg-[#111827] px-2 py-0.5 font-mono-tabular text-[11px] text-[#eef3fb] disabled:opacity-40"
                          >
                            {EXPORT_AUDIO_BITRATE_OPTIONS.map((kbps) => (
                              <option key={kbps} value={kbps}>
                                {kbps} kbps
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                    </div>
                  </section>

                  {/* File Size Estimate, Memory Check & Pre-Flight Validation */}
                  <section className="flex flex-col gap-2 rounded-lg border border-[#233048] bg-[#0d1321] p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-1.5 text-[#cbd5e1]">
                        <HardDrive className="h-3.5 w-3.5 text-[#38bdf8]" aria-hidden="true" />
                        <span>Tamaño estimado:</span>
                        <strong
                          data-testid="export-size-estimate"
                          className="font-mono-tabular text-[#eef3fb]"
                        >
                          {sizeEstimate.formattedExpected}
                        </strong>
                        <span className="font-mono-tabular text-[10px] text-[#8ca0c2]">
                          ({sizeEstimate.formattedRange})
                        </span>
                      </div>

                      <span
                        className={`font-mono-tabular text-[10px] font-semibold ${
                          memoryAssessment.level === 'heavy'
                            ? 'text-[#f87171]'
                            : memoryAssessment.level === 'caution'
                              ? 'text-[#fbbf24]'
                              : 'text-[#34d399]'
                        }`}
                      >
                        RAM est. ~{memoryAssessment.estimatedWorkingMb} MB
                      </span>
                    </div>

                    {validationIssues.length > 0 && (
                      <div className="flex flex-col gap-1.5" data-testid="export-validation-list">
                        {validationIssues.map((issue) => (
                          <div
                            key={issue.id}
                            className={`flex items-start gap-2 rounded border px-2.5 py-1.5 text-[11px] ${
                              issue.severity === 'error'
                                ? 'border-[#ef4444]/60 bg-[#351319] text-[#fecaca]'
                                : 'border-[#f59e0b]/50 bg-[#2a1c0a] text-[#fde68a]'
                            }`}
                          >
                            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                            <div>
                              <strong className="font-semibold">{issue.title}:</strong> {issue.detail}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </section>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer CTA Bar (visible only in config view) */}
        {view === 'config' && (
          <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-[#233048] bg-[#0d1424] px-4 py-3">
            <p className="text-[11px] text-[#8ca0c2]">
              {isLocalFfmpegMode
                ? 'Codificación local con FFmpeg (AMD AMF / GPU / CPU) · Sin marca de agua · Proyecto original protegido'
                : 'Renderizado determinista con WebCodecs (GPU/CPU) · Sin marca de agua · Proyecto original protegido'}
            </p>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                disabled={isExporting}
                className="rounded border border-[#233048] bg-[#111827] px-3.5 py-2 text-xs font-semibold text-[#cbd5e1] transition-colors hover:border-[#3b5278] hover:text-white disabled:opacity-40"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={onStartFullExport}
                disabled={isExporting || hasBlockingValidationError || isActiveEngineProbing}
                data-testid="export-start-btn"
                className="inline-flex items-center gap-2 rounded border border-[#34d399]/70 bg-[#059669] px-5 py-2 text-xs font-bold tracking-wide text-white shadow-sm transition-colors hover:bg-[#10b981] disabled:cursor-not-allowed disabled:opacity-40"
              >
                <Film className="h-4 w-4" aria-hidden="true" />
                <span>INICIAR EXPORTACIÓN</span>
              </button>
            </div>
          </footer>
        )}
      </div>
    </div>
  );
}
