/**
 * useVideoExport — Manages the Stage 6 Export Video modal lifecycle, immutable project
 * snapshots, real browser codec probing, live pre-export frame inspection, 3-second sample
 * export, full deterministic MP4/WebM export, cancellation, and clean ObjectURL disposal.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { runVideoExportPipeline } from '../engines/VideoExportPipeline';
import { OfflineVideoRenderer } from '../engines/VideoFrameRenderEngine';
import {
  buildExportFileName,
  buildReviewCheckpoints,
  calculateExactFrameCount,
  computeDefaultVideoBitrateBps,
  createDefaultExportConfig,
  detectExportCapabilities,
  estimateExportFileSize,
  estimateExportMemory,
  normalizeExportDimensions,
  validateExportProjectSnapshot,
} from '../services/exportConfigService';
import { fetchLocalFfmpegCapabilities } from '../services/localFfmpegService';
import {
  EXPORT_STATUS_LABELS_ES,
  QUALITY_PROFILES,
  type CodecSupportReport,
  type ExportAspectCategory,
  type ExportCompositionSnapshot,
  type ExportContainerFormat,
  type ExportFps,
  type ExportHardwarePreference,
  type ExportProgressState,
  type ExportQualityProfileId,
  type ExportRenderEngineMode,
  type ExportReviewCheckpoint,
  type ExportVideoConfig,
  type ExportVideoResult,
  type FfmpegEncoderId,
  type LocalFfmpegCapabilities,
  type ResolutionPresetOption,
  type SocialExportPreset,
} from '../types/export';

export type ExportModalView = 'config' | 'exporting' | 'completed';

export interface UseVideoExportOptions {
  buildSnapshot: () => ExportCompositionSnapshot;
  onBeforeOpen?: () => void;
  onExportCompleted?: (result: ExportVideoResult) => void;
  onExportCancelled?: () => void;
  onExportError?: (message: string) => void;
}

const INITIAL_PROGRESS: ExportProgressState = {
  status: 'idle',
  statusLabel: EXPORT_STATUS_LABELS_ES.idle,
  detail: '',
  currentFrame: 0,
  totalFrames: 0,
  percent: 0,
  elapsedMs: 0,
  estimatedRemainingMs: null,
  errorMessage: null,
};

function deepCloneSnapshot(raw: ExportCompositionSnapshot): ExportCompositionSnapshot {
  const clone = <T,>(val: T): T => {
    if (typeof structuredClone === 'function') {
      return structuredClone(val);
    }
    return JSON.parse(JSON.stringify(val)) as T;
  };

  return {
    projectName: raw.projectName,
    durationSec: raw.durationSec,
    sourceAspectRatio: raw.sourceAspectRatio,
    timeline: clone(raw.timeline),
    subtitles: clone(raw.subtitles),
    globalSubtitleStyle: clone(raw.globalSubtitleStyle),
    sceneComposition: clone(raw.sceneComposition),
    sceneLibrary: clone(raw.sceneLibrary),
    characterLibrary: clone(raw.characterLibrary),
    // Read-only references to already-decoded in-memory canvases/images & local audio file
    sceneAssetSources: { ...raw.sceneAssetSources },
    characterAssetSources: { ...raw.characterAssetSources },
    mainAudioFile: raw.mainAudioFile,
    mainAudioFileName: raw.mainAudioFileName,
  };
}

export function useVideoExport(options: UseVideoExportOptions) {
  const { buildSnapshot, onBeforeOpen, onExportCompleted, onExportCancelled, onExportError } =
    options;

  const [isOpen, setIsOpen] = useState(false);
  const [snapshot, setSnapshot] = useState<ExportCompositionSnapshot | null>(null);
  const [config, setConfig] = useState<ExportVideoConfig>(() =>
    createDefaultExportConfig('Mi_Videoclip_Pixel', '16:9'),
  );
  const [capabilities, setCapabilities] = useState<CodecSupportReport | null>(null);
  const [isProbingCapabilities, setIsProbingCapabilities] = useState(false);
  const [localFfmpegCapabilities, setLocalFfmpegCapabilities] =
    useState<LocalFfmpegCapabilities | null>(null);
  const [isProbingLocalFfmpeg, setIsProbingLocalFfmpeg] = useState(false);
  const [progress, setProgress] = useState<ExportProgressState>(INITIAL_PROGRESS);
  const [fullResult, setFullResult] = useState<ExportVideoResult | null>(null);
  const [sampleResult, setSampleResult] = useState<ExportVideoResult | null>(null);
  const [activeJobKind, setActiveJobKind] = useState<'none' | 'full' | 'sample'>('none');
  const [previewTimeSec, setPreviewTimeSec] = useState(0.5);
  const [lastBannerNotice, setLastBannerNotice] = useState<{
    type: 'cancelled' | 'error';
    message: string;
  } | null>(null);

  const isExportingRef = useRef(false);
  const abortControllerRef = useRef<AbortController | null>(null);
  const liveProgressCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const previewRendererRef = useRef<{
    key: string;
    renderer: OfflineVideoRenderer;
  } | null>(null);
  const fullResultUrlRef = useRef<string | null>(null);
  const sampleResultUrlRef = useRef<string | null>(null);

  const revokeUrl = useCallback((ref: React.MutableRefObject<string | null>) => {
    if (ref.current) {
      try {
        URL.revokeObjectURL(ref.current);
      } catch {
        // ignore
      }
      ref.current = null;
    }
  }, []);

  const disposePreviewRenderer = useCallback(() => {
    if (previewRendererRef.current) {
      previewRendererRef.current.renderer.dispose();
      previewRendererRef.current = null;
    }
  }, []);

  // Cleanup everything on unmount
  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
      disposePreviewRenderer();
      revokeUrl(fullResultUrlRef);
      revokeUrl(sampleResultUrlRef);
    };
  }, [disposePreviewRenderer, revokeUrl]);

  // Derived modal view
  const isExporting = activeJobKind !== 'none';
  const view: ExportModalView = useMemo(() => {
    if (activeJobKind === 'full') return 'exporting';
    if (fullResult) return 'completed';
    return 'config';
  }, [activeJobKind, fullResult]);

  // Checkpoints derived from immutable snapshot
  const checkpoints: ExportReviewCheckpoint[] = useMemo(() => {
    if (!snapshot) return [];
    return buildReviewCheckpoints(snapshot);
  }, [snapshot]);

  // Exact frame count, validation, size estimate, memory assessment
  const durationSec = snapshot?.durationSec ?? 1;
  const exactTotalFrames = useMemo(
    () => calculateExactFrameCount(durationSec, config.fps),
    [durationSec, config.fps],
  );

  const hasUnmutedAudio = useMemo(() => {
    if (!snapshot) return false;
    const unmutedTracks = new Set(
      snapshot.timeline.tracks.filter((t) => t.visible && !t.muted).map((t) => t.id),
    );
    return (
      Boolean(snapshot.mainAudioFile) &&
      snapshot.timeline.clips.some(
        (c) =>
          c.visible &&
          c.type === 'audio' &&
          unmutedTracks.has(c.trackId) &&
          !c.audioConfig?.muted,
      )
    );
  }, [snapshot]);

  const sizeEstimate = useMemo(
    () => estimateExportFileSize(config, durationSec, hasUnmutedAudio),
    [config, durationSec, hasUnmutedAudio],
  );

  const memoryAssessment = useMemo(
    () => estimateExportMemory(config, durationSec),
    [config, durationSec],
  );

  const validationIssues = useMemo(() => {
    if (!snapshot) return [];
    return validateExportProjectSnapshot(snapshot, config, capabilities, localFfmpegCapabilities);
  }, [snapshot, config, capabilities, localFfmpegCapabilities]);

  const hasBlockingValidationError = useMemo(
    () => validationIssues.some((issue) => issue.severity === 'error'),
    [validationIssues],
  );

  // Re-probe real browser codecs whenever open and resolution/fps/bitrate/format/hardware changes
  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    setIsProbingCapabilities(true);

    void detectExportCapabilities(
      config.width,
      config.height,
      config.fps,
      config.videoBitrateBps,
      config.format,
      config.hardwareAcceleration,
    )
      .then((report) => {
        if (!cancelled) {
          setCapabilities(report);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setIsProbingCapabilities(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [
    isOpen,
    config.width,
    config.height,
    config.fps,
    config.videoBitrateBps,
    config.format,
    config.hardwareAcceleration,
  ]);

  const refreshLocalFfmpegCapabilities = useCallback((forceRefresh = false) => {
    setIsProbingLocalFfmpeg(true);
    void fetchLocalFfmpegCapabilities(forceRefresh)
      .then((report) => {
        setLocalFfmpegCapabilities(report);
      })
      .finally(() => {
        setIsProbingLocalFfmpeg(false);
      });
  }, []);

  // Probe local FFmpeg server capabilities whenever modal opens
  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    setIsProbingLocalFfmpeg(true);
    void fetchLocalFfmpegCapabilities(false)
      .then((report) => {
        if (!cancelled) {
          setLocalFfmpegCapabilities(report);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setIsProbingLocalFfmpeg(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [isOpen]);

  const openExportModal = useCallback(() => {
    if (isExportingRef.current) return;
    onBeforeOpen?.();
    disposePreviewRenderer();
    revokeUrl(fullResultUrlRef);
    revokeUrl(sampleResultUrlRef);
    setFullResult(null);
    setSampleResult(null);
    setLastBannerNotice(null);
    setProgress(INITIAL_PROGRESS);

    const captured = deepCloneSnapshot(buildSnapshot());
    setSnapshot(captured);
    setConfig(createDefaultExportConfig(captured.projectName, captured.sourceAspectRatio));
    const initialCheckpoints = buildReviewCheckpoints(captured);
    setPreviewTimeSec(initialCheckpoints[0]?.timeSec ?? Math.min(0.5, captured.durationSec * 0.1));
    setIsOpen(true);
  }, [buildSnapshot, disposePreviewRenderer, onBeforeOpen, revokeUrl]);

  const closeExportModal = useCallback(() => {
    if (isExportingRef.current) return;
    disposePreviewRenderer();
    revokeUrl(fullResultUrlRef);
    revokeUrl(sampleResultUrlRef);
    setFullResult(null);
    setSampleResult(null);
    setLastBannerNotice(null);
    setIsOpen(false);
  }, [disposePreviewRenderer, revokeUrl]);

  const resetToConfig = useCallback(() => {
    if (isExportingRef.current) return;
    revokeUrl(fullResultUrlRef);
    setFullResult(null);
    setProgress(INITIAL_PROGRESS);
    setLastBannerNotice(null);
  }, [revokeUrl]);

  const updateConfig = useCallback((patch: Partial<ExportVideoConfig>) => {
    setConfig((prev) => {
      const merged: ExportVideoConfig = { ...prev, ...patch };
      const shouldRecalcBitrate =
        !merged.customBitrateEnabled &&
        (patch.width !== undefined ||
          patch.height !== undefined ||
          patch.fps !== undefined ||
          patch.quality !== undefined);
      if (shouldRecalcBitrate) {
        merged.videoBitrateBps = computeDefaultVideoBitrateBps(
          merged.width,
          merged.height,
          merged.fps,
          merged.quality,
        );
      }
      return merged;
    });
  }, []);

  const applyResolutionPreset = useCallback((preset: ResolutionPresetOption) => {
    setConfig((prev) => {
      const nextBitrate = prev.customBitrateEnabled
        ? prev.videoBitrateBps
        : computeDefaultVideoBitrateBps(preset.width, preset.height, prev.fps, prev.quality);
      return {
        ...prev,
        aspectCategory: preset.category,
        width: preset.width,
        height: preset.height,
        framingMode:
          preset.category === '16:9'
            ? prev.framingMode === 'extended-bg'
              ? 'fill'
              : prev.framingMode
            : prev.framingMode,
        videoBitrateBps: nextBitrate,
      };
    });
  }, []);

  const setAspectCategory = useCallback((category: ExportAspectCategory) => {
    setConfig((prev) => {
      if (category === 'custom') {
        return { ...prev, aspectCategory: 'custom' };
      }
      const nextDims =
        category === '16:9'
          ? { width: 1920, height: 1080 }
          : category === '9:16'
            ? { width: 1080, height: 1920 }
            : { width: 1080, height: 1080 };
      const nextBitrate = prev.customBitrateEnabled
        ? prev.videoBitrateBps
        : computeDefaultVideoBitrateBps(nextDims.width, nextDims.height, prev.fps, prev.quality);
      return {
        ...prev,
        aspectCategory: category,
        width: nextDims.width,
        height: nextDims.height,
        framingMode: category === '16:9' ? 'fill' : 'extended-bg',
        videoBitrateBps: nextBitrate,
      };
    });
  }, []);

  const setCustomDimensions = useCallback((rawWidth: number, rawHeight: number) => {
    const norm = normalizeExportDimensions(rawWidth, rawHeight);
    setConfig((prev) => ({
      ...prev,
      aspectCategory: 'custom',
      width: norm.width,
      height: norm.height,
      videoBitrateBps: prev.customBitrateEnabled
        ? prev.videoBitrateBps
        : computeDefaultVideoBitrateBps(norm.width, norm.height, prev.fps, prev.quality),
    }));
  }, []);

  const applyQualityProfile = useCallback((quality: ExportQualityProfileId) => {
    setConfig((prev) => ({
      ...prev,
      quality,
      customBitrateEnabled: false,
      videoBitrateBps: computeDefaultVideoBitrateBps(prev.width, prev.height, prev.fps, quality),
      audioBitrateKbps: QUALITY_PROFILES[quality].defaultAudioBitrateKbps,
    }));
  }, []);

  const applySocialPreset = useCallback((preset: SocialExportPreset) => {
    setConfig((prev) => ({
      ...prev,
      aspectCategory: preset.aspectCategory,
      width: preset.width,
      height: preset.height,
      fps: preset.fps,
      quality: preset.quality,
      format: preset.preferredFormat,
      framingMode: preset.framingMode,
      customBitrateEnabled: false,
      videoBitrateBps: computeDefaultVideoBitrateBps(
        preset.width,
        preset.height,
        preset.fps,
        preset.quality,
      ),
      audioBitrateKbps: QUALITY_PROFILES[preset.quality].defaultAudioBitrateKbps,
    }));
  }, []);

  const setFps = useCallback((fps: ExportFps) => {
    updateConfig({ fps });
  }, [updateConfig]);

  const setFormat = useCallback((format: ExportContainerFormat) => {
    updateConfig({ format });
  }, [updateConfig]);

  const setRenderEngine = useCallback((renderEngine: ExportRenderEngineMode) => {
    updateConfig({ renderEngine });
  }, [updateConfig]);

  const setHardwareAcceleration = useCallback((hardwareAcceleration: ExportHardwarePreference) => {
    updateConfig({ hardwareAcceleration });
  }, [updateConfig]);

  const setFfmpegEncoder = useCallback((ffmpegEncoder: FfmpegEncoderId) => {
    updateConfig({ ffmpegEncoder });
  }, [updateConfig]);

  /**
   * Renders a deterministic single frame into the Pre-Export Preview `<canvas>` using the
   * exact same `OfflineVideoRenderer` used by the real video export pipeline (scaled to a
   * snappy preview resolution preserving exact aspect ratio).
   */
  const renderPreviewFrameToCanvas = useCallback(
    (targetCanvas: HTMLCanvasElement, timeSec: number) => {
      if (!snapshot) return;
      const norm = normalizeExportDimensions(config.width, config.height);
      const maxEdge = 640;
      const scale = Math.min(1, maxEdge / Math.max(norm.width, norm.height));
      const previewW = Math.max(160, Math.round((norm.width * scale) / 2) * 2);
      const previewH = Math.max(160, Math.round((norm.height * scale) / 2) * 2);

      if (targetCanvas.width !== previewW || targetCanvas.height !== previewH) {
        targetCanvas.width = previewW;
        targetCanvas.height = previewH;
      }

      const cacheKey = `${previewW}x${previewH}:${config.fps}:${config.framingMode}:${config.pixelScalingMode}`;
      if (!previewRendererRef.current || previewRendererRef.current.key !== cacheKey) {
        disposePreviewRenderer();
        previewRendererRef.current = {
          key: cacheKey,
          renderer: new OfflineVideoRenderer(snapshot, {
            width: previewW,
            height: previewH,
            fps: config.fps,
            framingMode: config.framingMode,
            pixelScalingMode: config.pixelScalingMode,
            audioEnvelope: null,
          }),
        };
      }

      previewRendererRef.current.renderer.renderPreviewTo(targetCanvas, timeSec);
    },
    [
      config.fps,
      config.framingMode,
      config.height,
      config.pixelScalingMode,
      config.width,
      disposePreviewRenderer,
      snapshot,
    ],
  );

  const registerLiveProgressCanvas = useCallback((canvas: HTMLCanvasElement | null) => {
    liveProgressCanvasRef.current = canvas;
  }, []);

  const executeExportJob = useCallback(
    async (kind: 'full' | 'sample', jobConfig: ExportVideoConfig) => {
      if (!snapshot || isExportingRef.current) return;

      isExportingRef.current = true;
      setActiveJobKind(kind);
      setLastBannerNotice(null);

      if (kind === 'full') {
        revokeUrl(fullResultUrlRef);
        setFullResult(null);
      } else {
        revokeUrl(sampleResultUrlRef);
        setSampleResult(null);
      }

      const controller = new AbortController();
      abortControllerRef.current = controller;

      try {
        const result = await runVideoExportPipeline(
          snapshot,
          jobConfig,
          {
            onProgress: (p) => {
              setProgress(p);
            },
            onPreviewCanvasFrame: (sourceCanvas) => {
              const target = liveProgressCanvasRef.current;
              if (!target) return;
              const tCtx = target.getContext('2d');
              if (!tCtx) return;
              tCtx.clearRect(0, 0, target.width, target.height);
              tCtx.imageSmoothingEnabled = jobConfig.pixelScalingMode === 'bilinear';
              tCtx.drawImage(sourceCanvas, 0, 0, target.width, target.height);
            },
          },
          controller.signal,
        );

        if (kind === 'full') {
          fullResultUrlRef.current = result.objectUrl;
          setFullResult(result);
        } else {
          sampleResultUrlRef.current = result.objectUrl;
          setSampleResult(result);
        }
        onExportCompleted?.(result);
      } catch (err) {
        const isAbort =
          controller.signal.aborted ||
          (err instanceof DOMException && err.name === 'AbortError');
        if (isAbort) {
          setProgress({
            ...INITIAL_PROGRESS,
            status: 'cancelled',
            statusLabel: EXPORT_STATUS_LABELS_ES.cancelled,
            detail: 'La exportación fue cancelada y los recursos fueron liberados.',
          });
          setLastBannerNotice({
            type: 'cancelled',
            message: 'Exportación cancelada correctamente. Puedes ajustar parámetros e intentarlo de nuevo.',
          });
          onExportCancelled?.();
        } else {
          const msg =
            err instanceof Error
              ? err.message
              : 'Ocurrió un error inesperado al exportar el video.';
          setProgress({
            ...INITIAL_PROGRESS,
            status: 'error',
            statusLabel: EXPORT_STATUS_LABELS_ES.error,
            detail: msg,
            errorMessage: msg,
          });
          setLastBannerNotice({
            type: 'error',
            message: msg,
          });
          onExportError?.(msg);
        }
      } finally {
        abortControllerRef.current = null;
        isExportingRef.current = false;
        setActiveJobKind('none');
      }
    },
    [onExportCancelled, onExportCompleted, onExportError, revokeUrl, snapshot],
  );

  const startFullExport = useCallback(() => {
    const jobConfig: ExportVideoConfig = {
      ...config,
      rangeStartSec: 0,
      rangeDurationSec: undefined,
      isSample: false,
    };
    void executeExportJob('full', jobConfig);
  }, [config, executeExportJob]);

  const startSampleExport = useCallback(
    (startSec?: number, sampleDurSec = 3) => {
      if (!snapshot) return;
      const safeDur = Math.min(sampleDurSec, Math.max(0.5, snapshot.durationSec));
      const maxStart = Math.max(0, snapshot.durationSec - safeDur);
      const chosenStart = Math.max(0, Math.min(maxStart, startSec ?? previewTimeSec));

      const jobConfig: ExportVideoConfig = {
        ...config,
        rangeStartSec: chosenStart,
        rangeDurationSec: safeDur,
        isSample: true,
      };
      void executeExportJob('sample', jobConfig);
    },
    [config, executeExportJob, previewTimeSec, snapshot],
  );

  const cancelExport = useCallback(() => {
    abortControllerRef.current?.abort();
  }, []);

  const downloadExportResult = useCallback(
    (targetResult: ExportVideoResult, overrideBaseName?: string) => {
      const downloadName = overrideBaseName
        ? buildExportFileName(overrideBaseName, targetResult.format, targetResult.isSample)
        : targetResult.fileName;

      const link = document.createElement('a');
      link.href = targetResult.objectUrl;
      link.download = downloadName;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      return downloadName;
    },
    [],
  );

  return {
    isOpen,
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
    setPreviewTimeSec,
    checkpoints,
    exactTotalFrames,
    sizeEstimate,
    memoryAssessment,
    validationIssues,
    hasBlockingValidationError,
    lastBannerNotice,
    openExportModal,
    closeExportModal,
    resetToConfig,
    updateConfig,
    applyResolutionPreset,
    setAspectCategory,
    setCustomDimensions,
    applyQualityProfile,
    applySocialPreset,
    setFps,
    setFormat,
    setRenderEngine,
    setHardwareAcceleration,
    setFfmpegEncoder,
    refreshLocalFfmpegCapabilities,
    renderPreviewFrameToCanvas,
    registerLiveProgressCanvas,
    startFullExport,
    startSampleExport,
    cancelExport,
    downloadExportResult,
  };
}
