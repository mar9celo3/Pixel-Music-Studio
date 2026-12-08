import { useRef, useState } from 'react';
import {
  AlertCircle,
  Download,
  FileText,
  Loader2,
  RefreshCw,
  Trash2,
  Upload,
} from 'lucide-react';
import type { SubtitleFileMetadata, SubtitleLoadStatus } from '../../types/subtitle';

interface SubtitleImporterCardProps {
  fileMeta: SubtitleFileMetadata | null;
  blockCount: number;
  errorCount: number;
  warningCount: number;
  loadStatus: SubtitleLoadStatus;
  error: string | null;
  onImportFile: (file: File) => void;
  onRequestRemove: () => void;
  onExportSrt: () => void;
}

const SRT_STATUS_TEXT: Record<SubtitleLoadStatus, { label: string; colorClass: string }> = {
  idle: { label: 'Sin archivo', colorClass: 'text-[#6b7d99]' },
  loading: { label: 'Analizando SRT...', colorClass: 'text-[#38bdf8]' },
  ready: { label: 'Importado', colorClass: 'text-emerald-400' },
  error: { label: 'Error de importación', colorClass: 'text-red-400' },
};

export function SubtitleImporterCard({
  fileMeta,
  blockCount,
  errorCount,
  warningCount,
  loadStatus,
  error,
  onImportFile,
  onRequestRemove,
  onExportSrt,
}: SubtitleImporterCardProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const statusMeta = SRT_STATUS_TEXT[loadStatus];
  const hasContent = blockCount > 0 || fileMeta !== null;

  const handleOpenPicker = () => {
    inputRef.current?.click();
  };

  const handleInputChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      onImportFile(file);
    }
    event.target.value = '';
  };

  const handleDragOver = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
    if (!isDragging) setIsDragging(true);
  };

  const handleDragLeave = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
    setIsDragging(false);
  };

  const handleDrop = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
    setIsDragging(false);
    const file = event.dataTransfer.files?.[0];
    if (file) {
      onImportFile(file);
    }
  };

  return (
    <section
      aria-label="Tarjeta de archivo de subtítulos"
      className="rounded-lg border border-[#233048] bg-[#111827] p-4"
    >
      {/* Card Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <FileText className="h-4 w-4 text-[#8b5cf6]" aria-hidden="true" />
          <h2 className="text-sm font-semibold text-[#eef3fb]">Archivo de subtítulos</h2>
        </div>
        <span className={`text-xs font-medium ${statusMeta.colorClass}`}>
          {statusMeta.label}
        </span>
      </div>

      {/* Hidden File API input */}
      <input
        ref={inputRef}
        data-testid="srt-file-input"
        type="file"
        accept=".srt,application/x-subrip,text/plain"
        onChange={handleInputChange}
        className="sr-only"
        aria-label="Seleccionar archivo de subtítulos SRT"
      />

      {/* Dropzone or Loaded File Info */}
      <div
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={`mt-3 rounded-md border border-dashed p-3.5 transition-colors ${
          isDragging
            ? 'border-[#8b5cf6] bg-[#8b5cf6]/10'
            : 'border-[#324464] bg-[#0d1321]'
        }`}
      >
        {loadStatus === 'loading' ? (
          <div className="flex flex-col items-center justify-center py-4 text-center">
            <Loader2 className="h-5 w-5 animate-spin text-[#8b5cf6]" aria-hidden="true" />
            <p className="mt-2 text-xs text-[#9fb0cb]">Procesando bloques SRT en UTF-8...</p>
          </div>
        ) : hasContent ? (
          <div className="space-y-2.5">
            <div className="min-w-0">
              <p
                data-testid="srt-file-name"
                title={fileMeta?.fileName ?? 'subtitulos.srt'}
                className="truncate text-sm font-semibold text-[#eef3fb]"
              >
                {fileMeta?.fileName ?? 'subtitulos.srt'}
              </p>
              <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[#9fb0cb] font-mono-tabular">
                <span data-testid="srt-block-count">
                  {blockCount} {blockCount === 1 ? 'subtítulo' : 'subtítulos'}
                </span>
                {errorCount > 0 && (
                  <>
                    <span aria-hidden="true" className="text-[#324464]">
                      ·
                    </span>
                    <span className="text-red-400">
                      {errorCount} {errorCount === 1 ? 'error' : 'errores'}
                    </span>
                  </>
                )}
                {warningCount > 0 && (
                  <>
                    <span aria-hidden="true" className="text-[#324464]">
                      ·
                    </span>
                    <span className="text-amber-400">
                      {warningCount} {warningCount === 1 ? 'aviso' : 'avisos'}
                    </span>
                  </>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                onClick={handleOpenPicker}
                title="Reemplazar el archivo SRT actual"
                className="inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded border border-[#324464] bg-[#172033] px-2.5 text-xs font-medium text-[#e6edf7] transition-colors hover:bg-[#1f2c44] focus-visible:outline-2 focus-visible:outline-[#38bdf8] whitespace-nowrap"
              >
                <RefreshCw className="h-3.5 w-3.5 text-[#38bdf8]" aria-hidden="true" />
                Reemplazar
              </button>
              <button
                type="button"
                onClick={onRequestRemove}
                title="Eliminar todos los subtítulos cargados"
                aria-label="Eliminar archivo de subtítulos"
                className="inline-flex h-8 items-center justify-center gap-1.5 rounded border border-red-500/35 bg-red-500/10 px-2.5 text-xs font-medium text-red-300 transition-colors hover:bg-red-500/20 focus-visible:outline-2 focus-visible:outline-red-400 whitespace-nowrap"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                Eliminar
              </button>
            </div>

            <button
              type="button"
              onClick={onExportSrt}
              disabled={blockCount === 0}
              title="Descargar archivo SRT modificado con codificación UTF-8"
              className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-md bg-[#8b5cf6] px-3 text-xs font-semibold text-white transition-colors hover:bg-[#7c3aed] disabled:opacity-45 focus-visible:outline-2 focus-visible:outline-[#38bdf8] whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Exportar SRT modificado
            </button>
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center py-2 text-center">
            <Upload className="h-5 w-5 text-[#6b7d99]" aria-hidden="true" />
            <p className="mt-2 text-xs text-[#9fb0cb]">
              Arrastra tu archivo SRT aquí o impórtalo en formato SubRip (UTF-8)
            </p>
            <button
              type="button"
              onClick={handleOpenPicker}
              title="Importar archivo de subtítulos .srt desde tu equipo"
              className="mt-3 inline-flex h-9 items-center gap-1.5 rounded-md border border-[#324464] bg-[#1d2b44] px-3.5 text-xs font-semibold text-[#eef3fb] transition-colors hover:border-[#8b5cf6] hover:bg-[#243656] focus-visible:outline-2 focus-visible:outline-[#38bdf8] whitespace-nowrap"
            >
              <FileText className="h-3.5 w-3.5 text-[#a78bfa]" aria-hidden="true" />
              Importar SRT
            </button>
          </div>
        )}
      </div>

      {/* Explicit error message */}
      {error && (
        <div
          role="alert"
          data-testid="srt-import-error"
          className="mt-2.5 flex items-start gap-2 rounded-md border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-200"
        >
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-400" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}
    </section>
  );
}
