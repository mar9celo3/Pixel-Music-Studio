import { useRef, useState } from 'react';
import {
  AlertCircle,
  Loader2,
  Music,
  RefreshCw,
  Trash2,
  Upload,
} from 'lucide-react';
import { formatAudioTime, formatFileSize } from '../../services/audioService';
import type { AudioLoadStatus, AudioTrackMetadata } from '../../types/audio';

interface AudioImporterCardProps {
  track: AudioTrackMetadata | null;
  loadStatus: AudioLoadStatus;
  error: string | null;
  expectedAudioFileName: string | null;
  onImportFile: (file: File) => void;
  onRequestRemove: () => void;
}

const LOAD_STATUS_TEXT: Record<AudioLoadStatus, { label: string; colorClass: string }> = {
  idle: { label: 'Sin archivo', colorClass: 'text-[#6b7d99]' },
  loading: { label: 'Cargando audio...', colorClass: 'text-[#38bdf8]' },
  ready: { label: 'Listo', colorClass: 'text-emerald-400' },
  error: { label: 'Error de carga', colorClass: 'text-red-400' },
};

export function AudioImporterCard({
  track,
  loadStatus,
  error,
  expectedAudioFileName,
  onImportFile,
  onRequestRemove,
}: AudioImporterCardProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const statusMeta = LOAD_STATUS_TEXT[loadStatus];

  const handleOpenPicker = () => {
    inputRef.current?.click();
  };

  const handleInputChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      onImportFile(file);
    }
    // Reset input value so selecting the same file again still triggers onChange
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
      aria-label="Tarjeta de archivo musical"
      className="rounded-lg border border-[#233048] bg-[#111827] p-4"
    >
      {/* Card Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Music className="h-4 w-4 text-[#22c55e]" aria-hidden="true" />
          <h2 className="text-sm font-semibold text-[#eef3fb]">Archivo musical</h2>
        </div>
        <span className={`text-xs font-medium ${statusMeta.colorClass}`}>
          {statusMeta.label}
        </span>
      </div>

      {/* Hidden real File API input */}
      <input
        ref={inputRef}
        data-testid="audio-file-input"
        type="file"
        accept=".mp3,audio/mpeg"
        onChange={handleInputChange}
        className="sr-only"
        aria-label="Seleccionar archivo de audio MP3"
      />

      {/* Re-select audio reminder when opening a saved project */}
      {!track && expectedAudioFileName && (
        <div
          role="note"
          className="mt-3 rounded-md border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-xs text-amber-200"
        >
          <p className="font-medium">Vuelve a seleccionar la canción del proyecto:</p>
          <p className="mt-0.5 truncate font-mono-tabular text-amber-100/90">
            {expectedAudioFileName}
          </p>
        </div>
      )}

      {/* Dropzone or Loaded File Info */}
      <div
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={`mt-3 rounded-md border border-dashed p-3.5 transition-colors ${
          isDragging
            ? 'border-[#22c55e] bg-[#22c55e]/10'
            : 'border-[#324464] bg-[#0d1321]'
        }`}
      >
        {loadStatus === 'loading' ? (
          <div className="flex flex-col items-center justify-center py-4 text-center">
            <Loader2 className="h-5 w-5 animate-spin text-[#38bdf8]" aria-hidden="true" />
            <p className="mt-2 text-xs text-[#9fb0cb]">Leyendo metadatos del archivo MP3...</p>
          </div>
        ) : track ? (
          <div className="space-y-2.5">
            <div className="min-w-0">
              <p
                data-testid="audio-file-name"
                title={track.fileName}
                className="truncate text-sm font-semibold text-[#eef3fb]"
              >
                {track.fileName}
              </p>
              <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[#9fb0cb] font-mono-tabular">
                <span data-testid="audio-file-size">{formatFileSize(track.fileSizeBytes)}</span>
                <span aria-hidden="true" className="text-[#324464]">
                  ·
                </span>
                <span data-testid="audio-file-duration">
                  Duración {formatAudioTime(track.durationSec)}
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                onClick={handleOpenPicker}
                title="Reemplazar el archivo musical actual por otro MP3"
                className="inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded border border-[#324464] bg-[#172033] px-2.5 text-xs font-medium text-[#e6edf7] transition-colors hover:bg-[#1f2c44] focus-visible:outline-2 focus-visible:outline-[#38bdf8] whitespace-nowrap"
              >
                <RefreshCw className="h-3.5 w-3.5 text-[#38bdf8]" aria-hidden="true" />
                Reemplazar
              </button>
              <button
                type="button"
                onClick={onRequestRemove}
                title="Eliminar la canción cargada"
                aria-label="Eliminar archivo musical"
                className="inline-flex h-8 items-center justify-center gap-1.5 rounded border border-red-500/35 bg-red-500/10 px-2.5 text-xs font-medium text-red-300 transition-colors hover:bg-red-500/20 focus-visible:outline-2 focus-visible:outline-red-400 whitespace-nowrap"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                Eliminar
              </button>
            </div>
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center py-2 text-center">
            <Upload className="h-5 w-5 text-[#6b7d99]" aria-hidden="true" />
            <p className="mt-2 text-xs text-[#9fb0cb]">
              Arrastra tu archivo MP3 aquí o selecciónalo desde tu equipo
            </p>
            <button
              type="button"
              onClick={handleOpenPicker}
              title="Importar una canción MP3 desde tu computadora"
              className="mt-3 inline-flex h-9 items-center gap-1.5 rounded-md bg-[#1d2b44] px-3.5 text-xs font-semibold text-[#eef3fb] border border-[#324464] transition-colors hover:border-[#22c55e] hover:bg-[#243656] focus-visible:outline-2 focus-visible:outline-[#38bdf8] whitespace-nowrap"
            >
              <Music className="h-3.5 w-3.5 text-[#4ade80]" aria-hidden="true" />
              Importar MP3
            </button>
          </div>
        )}
      </div>

      {/* Explicit error message */}
      {error && (
        <div
          role="alert"
          data-testid="audio-import-error"
          className="mt-2.5 flex items-start gap-2 rounded-md border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-200"
        >
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-400" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}
    </section>
  );
}
