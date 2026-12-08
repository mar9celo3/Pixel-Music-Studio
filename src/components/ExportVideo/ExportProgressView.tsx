import { useEffect, useRef } from 'react';
import { Clock, Film, Loader2, XCircle } from 'lucide-react';
import { formatAudioTime } from '../../services/audioService';
import type { ExportProgressState, ExportVideoConfig } from '../../types/export';

interface ExportProgressViewProps {
  projectName: string;
  config: ExportVideoConfig;
  durationSec: number;
  progress: ExportProgressState;
  onRegisterPreviewCanvas: (canvas: HTMLCanvasElement | null) => void;
  onCancel: () => void;
}

function formatDurationMs(ms: number | null): string {
  if (ms === null || !Number.isFinite(ms)) return 'Calculando...';
  const totalSec = Math.max(0, Math.round(ms / 1000));
  return formatAudioTime(totalSec);
}

export function ExportProgressView({
  projectName,
  config,
  durationSec,
  progress,
  onRegisterPreviewCanvas,
  onCancel,
}: ExportProgressViewProps) {
  const thumbCanvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = thumbCanvasRef.current;
    if (canvas) {
      const aspect = config.width / Math.max(1, config.height);
      const targetW = aspect >= 1 ? 320 : Math.max(120, Math.round(180 * aspect));
      const targetH = aspect >= 1 ? Math.max(120, Math.round(320 / aspect)) : 180;
      canvas.width = targetW;
      canvas.height = targetH;
    }
    onRegisterPreviewCanvas(canvas);
    return () => onRegisterPreviewCanvas(null);
  }, [config.height, config.width, onRegisterPreviewCanvas]);

  const clampedPercent = Math.max(0, Math.min(100, progress.percent));

  return (
    <div
      data-testid="export-progress-view"
      className="mx-auto flex w-full max-w-2xl flex-col gap-5 py-4"
    >
      {/* Top status & live thumbnail */}
      <div className="grid grid-cols-1 items-center gap-4 rounded-lg border border-[#233048] bg-[#0b101d] p-4 sm:grid-cols-[220px_minmax(0,1fr)]">
        <div className="flex flex-col items-center justify-center rounded border border-[#1e2c45] bg-[#050811] p-2">
          <canvas
            ref={thumbCanvasRef}
            data-testid="export-progress-thumbnail"
            className="max-h-[150px] max-w-full rounded object-contain [image-rendering:pixelated]"
          />
          <span className="mt-1.5 font-mono-tabular text-[10px] text-[#7c90b2]">
            Fotograma en renderizado
          </span>
        </div>

        <div className="flex flex-col gap-2">
          <div className="flex items-center gap-2">
            <Loader2 className="h-4 w-4 animate-spin text-[#38bdf8]" aria-hidden="true" />
            <h3
              data-testid="export-progress-status"
              className="text-sm font-bold text-[#eef3fb]"
            >
              {progress.statusLabel}
            </h3>
          </div>

          <p className="text-xs text-[#9fb0cb]" data-testid="export-progress-detail">
            {progress.detail || 'Procesando fotogramas deterministas de la composición...'}
          </p>

          <div className="mt-1 grid grid-cols-2 gap-2 text-[11px]">
            <div className="rounded border border-[#1d283d] bg-[#111827] px-2.5 py-1.5">
              <div className="text-[10px] text-[#7c90b2]">Proyecto</div>
              <div className="truncate font-semibold text-[#e2e8f0]">{projectName}</div>
            </div>
            <div className="rounded border border-[#1d283d] bg-[#111827] px-2.5 py-1.5">
              <div className="text-[10px] text-[#7c90b2]">Salida</div>
              <div className="font-mono-tabular font-semibold text-[#e2e8f0]">
                {config.width}×{config.height} · {config.fps} FPS
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Progress Bar & Frame Counter */}
      <div className="flex flex-col gap-2.5 rounded-lg border border-[#233048] bg-[#0d1321] p-4">
        <div className="flex items-baseline justify-between gap-2">
          <div className="flex items-center gap-2 text-xs text-[#cbd5e1]">
            <Film className="h-3.5 w-3.5 text-[#38bdf8]" aria-hidden="true" />
            <span data-testid="export-progress-frames" className="font-mono-tabular font-semibold">
              Fotograma {progress.currentFrame} / {progress.totalFrames}
            </span>
          </div>
          <span
            data-testid="export-progress-percent"
            className="font-mono-tabular text-base font-bold text-[#38bdf8]"
          >
            {clampedPercent.toFixed(1)}%
          </span>
        </div>

        <div
          role="progressbar"
          aria-valuenow={Math.round(clampedPercent)}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Progreso de exportación de video"
          className="h-3.5 w-full overflow-hidden rounded border border-[#233048] bg-[#070b14]"
        >
          <div
            className="h-full bg-gradient-to-r from-[#0284c7] via-[#38bdf8] to-[#34d399] transition-[width] duration-150"
            style={{ width: `${clampedPercent}%` }}
          />
        </div>

        <div className="mt-1 grid grid-cols-3 gap-2 text-[11px]">
          <div className="flex items-center gap-1.5 text-[#9fb0cb]">
            <Clock className="h-3.5 w-3.5 text-[#7c90b2]" aria-hidden="true" />
            <span>
              Transcurrido:{' '}
              <strong className="font-mono-tabular text-[#eef3fb]">
                {formatDurationMs(progress.elapsedMs)}
              </strong>
            </span>
          </div>
          <div className="text-center text-[#9fb0cb]">
            Restante:{' '}
            <strong className="font-mono-tabular text-[#eef3fb]">
              {progress.estimatedRemainingMs !== null
                ? `~${formatDurationMs(progress.estimatedRemainingMs)}`
                : 'Calculando...'}
            </strong>
          </div>
          <div className="text-right text-[#9fb0cb]">
            Duración:{' '}
            <strong className="font-mono-tabular text-[#eef3fb]">
              {durationSec.toFixed(1)}s
            </strong>
          </div>
        </div>
      </div>

      {/* Cancel button */}
      <div className="flex items-center justify-between gap-3 rounded-lg border border-[#233048] bg-[#0b101d] px-4 py-3">
        <p className="text-[11px] text-[#9fb0cb]">
          Tu proyecto original permanece intacto. Puedes cancelar en cualquier momento sin perder cambios.
        </p>
        <button
          type="button"
          onClick={onCancel}
          data-testid="export-cancel-btn"
          className="inline-flex shrink-0 items-center gap-1.5 rounded border border-[#ef4444]/60 bg-[#351319] px-3.5 py-2 text-xs font-semibold text-[#fecaca] transition-colors hover:bg-[#4c1820]"
        >
          <XCircle className="h-4 w-4 text-[#f87171]" aria-hidden="true" />
          <span>Cancelar exportación</span>
        </button>
      </div>
    </div>
  );
}
