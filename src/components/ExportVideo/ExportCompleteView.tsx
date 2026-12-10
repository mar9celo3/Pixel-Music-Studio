import { useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Download,
  FileVideo,
  RotateCcw,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { formatFileSize } from '../../services/audioService';
import { buildExportFileName } from '../../services/exportConfigService';
import type { ExportVideoResult } from '../../types/export';

interface ExportCompleteViewProps {
  result: ExportVideoResult;
  initialFileName: string;
  onDownload: (result: ExportVideoResult, overrideBaseName?: string) => string;
  onExportAgain: () => void;
  onBackToEditor: () => void;
}

export function ExportCompleteView({
  result,
  initialFileName,
  onDownload,
  onExportAgain,
  onBackToEditor,
}: ExportCompleteViewProps) {
  const [editableBaseName, setEditableBaseName] = useState(
    initialFileName.replace(/\.(mp4|webm)$/i, ''),
  );
  const [downloadedNotice, setDownloadedNotice] = useState<string | null>(null);

  const previewFileName = buildExportFileName(editableBaseName, result.format, result.isSample);
  const formatUpper = result.format.toUpperCase();

  const handleDownloadClick = () => {
    const finalName = onDownload(result, editableBaseName);
    setDownloadedNotice(`Descargado "${finalName}" (${formatFileSize(result.fileSizeBytes)}).`);
  };

  return (
    <div
      data-testid="export-complete-view"
      className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,0.9fr)]"
    >
      {/* Left: Real Playable Video Preview */}
      <div className="flex flex-col gap-2.5 rounded-lg border border-[#233048] bg-[#0b101d] p-3.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-[#34d399]" aria-hidden="true" />
            <h3 className="text-xs font-bold tracking-wide text-[#ecfdf5] uppercase">
              Video generado listo para reproducir
            </h3>
          </div>
          <span className="font-mono-tabular text-[11px] font-semibold text-[#34d399]">
            {formatUpper} · {formatFileSize(result.fileSizeBytes)}
          </span>
        </div>

        <div className="flex min-h-[240px] items-center justify-center overflow-hidden rounded border border-[#1e2c45] bg-[#04070e]">
          <video
            key={result.objectUrl}
            src={result.objectUrl}
            controls
            playsInline
            preload="auto"
            data-testid="export-result-video"
            className="max-h-[400px] w-full object-contain"
          />
        </div>

        <p className="text-[11px] text-[#9fb0cb]">
          Este archivo fue renderizado fotograma a fotograma directamente desde tu composición.
          Reprodúcelo aquí para comprobar sincronización de audio, personajes, efectos y subtítulos.
        </p>
      </div>

      {/* Right: Real File Summary, Editable Filename & Actions */}
      <div className="flex flex-col justify-between gap-4 rounded-lg border border-[#233048] bg-[#0d1321] p-4">
        <div className="flex flex-col gap-3.5">
          <div>
            <label
              htmlFor="export-complete-filename"
              className="mb-1 block text-[11px] font-semibold text-[#cbd5e1]"
            >
              Nombre del archivo al descargar
            </label>
            <div className="flex items-center gap-1.5">
              <input
                id="export-complete-filename"
                type="text"
                value={editableBaseName}
                onChange={(e) => setEditableBaseName(e.target.value)}
                data-testid="export-complete-filename-input"
                className="w-full rounded border border-[#2a3b58] bg-[#080d18] px-2.5 py-1.5 text-xs text-[#eef3fb] focus:border-[#38bdf8] focus:outline-none"
              />
              <span className="rounded border border-[#233048] bg-[#111827] px-2 py-1.5 font-mono-tabular text-xs font-semibold text-[#38bdf8]">
                .{result.format}
              </span>
            </div>
            <div className="mt-1 truncate font-mono-tabular text-[10px] text-[#7c90b2]">
              Archivo final: {previewFileName}
            </div>
          </div>

          {/* Exact Real Metadata Grid */}
          <div className="grid grid-cols-2 gap-2 text-[11px]">
            <div className="rounded border border-[#1d283d] bg-[#111827] px-2.5 py-2">
              <div className="text-[10px] text-[#7c90b2]">Resolución</div>
              <div
                data-testid="export-result-resolution"
                className="font-mono-tabular font-semibold text-[#eef3fb]"
              >
                {result.width} × {result.height} px
              </div>
            </div>
            <div className="rounded border border-[#1d283d] bg-[#111827] px-2.5 py-2">
              <div className="text-[10px] text-[#7c90b2]">FPS / Fotogramas</div>
              <div
                data-testid="export-result-fps"
                className="font-mono-tabular font-semibold text-[#eef3fb]"
              >
                {result.fps} FPS · {result.totalFrames} fr
              </div>
            </div>
            <div className="rounded border border-[#1d283d] bg-[#111827] px-2.5 py-2">
              <div className="text-[10px] text-[#7c90b2]">Duración</div>
              <div
                data-testid="export-result-duration"
                className="font-mono-tabular font-semibold text-[#eef3fb]"
              >
                {result.durationSec.toFixed(2)} s
              </div>
            </div>
            <div className="rounded border border-[#1d283d] bg-[#111827] px-2.5 py-2">
              <div className="text-[10px] text-[#7c90b2]">Tamaño real</div>
              <div
                data-testid="export-result-filesize"
                className="font-mono-tabular font-semibold text-[#34d399]"
              >
                {formatFileSize(result.fileSizeBytes)}
              </div>
            </div>
            <div className="col-span-2 rounded border border-[#1d283d] bg-[#111827] px-2.5 py-2">
              <div className="flex items-center gap-1.5 text-[10px] text-[#7c90b2]">
                <FileVideo className="h-3 w-3 text-[#38bdf8]" aria-hidden="true" />
                <span>Formato, códecs y aceleración reales</span>
              </div>
              <div
                data-testid="export-result-codecs"
                className="mt-0.5 text-xs font-semibold text-[#eef3fb]"
              >
                {formatUpper} · Video: {result.videoCodecLabel}
              </div>
              {result.accelerationLabel && (
                <div
                  data-testid="export-result-acceleration"
                  className="mt-0.5 text-[11px] font-medium text-[#7dd3fc]"
                >
                  Aceleración: {result.accelerationLabel}
                </div>
              )}
              <div className="mt-0.5 flex items-center gap-1 text-[11px] text-[#9fb0cb]">
                {result.hasAudioTrack ? (
                  <Volume2 className="h-3 w-3 text-[#34d399]" aria-hidden="true" />
                ) : (
                  <VolumeX className="h-3 w-3 text-[#94a3b8]" aria-hidden="true" />
                )}
                <span>Audio: {result.audioCodecLabel}</span>
              </div>
            </div>
          </div>

          {downloadedNotice && (
            <div
              role="status"
              data-testid="export-downloaded-notice"
              className="rounded border border-[#10b981]/50 bg-[#0b2a22] px-3 py-2 text-[11px] text-[#a7f3d0]"
            >
              {downloadedNotice}
            </div>
          )}
        </div>

        {/* Primary & Secondary Action Buttons */}
        <div className="flex flex-col gap-2 pt-2">
          <button
            type="button"
            onClick={handleDownloadClick}
            data-testid="export-download-btn"
            className="inline-flex w-full items-center justify-center gap-2 rounded border border-[#34d399]/70 bg-[#059669] px-4 py-2.5 text-xs font-bold tracking-wide text-white shadow-sm transition-colors hover:bg-[#10b981]"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            <span>DESCARGAR {formatUpper}</span>
          </button>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={onExportAgain}
              data-testid="export-again-btn"
              className="inline-flex items-center justify-center gap-1.5 rounded border border-[#2a3b58] bg-[#111827] px-3 py-2 text-xs font-semibold text-[#d8e3f4] transition-colors hover:border-[#38bdf8] hover:bg-[#1a253b]"
            >
              <RotateCcw className="h-3.5 w-3.5 text-[#38bdf8]" aria-hidden="true" />
              <span>EXPORTAR OTRA VEZ</span>
            </button>

            <button
              type="button"
              onClick={onBackToEditor}
              data-testid="export-back-editor-btn"
              className="inline-flex items-center justify-center gap-1.5 rounded border border-[#233048] bg-[#0a0f1c] px-3 py-2 text-xs font-semibold text-[#cbd5e1] transition-colors hover:border-[#475e85] hover:text-white"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>VOLVER AL EDITOR</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
