import {
  AlignEndHorizontal,
  AlignHorizontalSpaceAround,
  AlignStartHorizontal,
  ClipboardPaste,
  Copy,
  CopyPlus,
  Crosshair,
  Film,
  Flag,
  Magnet,
  Maximize2,
  Music,
  Redo2,
  Scissors,
  Sparkles,
  Trash2,
  Undo2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { formatAudioTime } from '../../services/audioService';
import { SNAP_MODE_LABELS_ES, type TimelineSnapMode } from '../../types/timeline';

interface TimelineToolbarProps {
  canUndo: boolean;
  canRedo: boolean;
  selectedCount: number;
  selectionDurationSec: number;
  hasCopiedClips: boolean;
  snapEnabled: boolean;
  snapMode: TimelineSnapMode;
  pxPerSec: number;
  hasAudio: boolean;
  autoAdaptNewClipsToAudio: boolean;
  playheadSec: number;
  videoEndSec: number | null;
  isPickingFinalCut: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onSplit: () => void;
  onTogglePickFinalCut: () => void;
  onSetFinalCutAtPlayhead: () => void;
  onClearFinalCut: () => void;
  onCopy: () => void;
  onPaste: () => void;
  onDuplicate: () => void;
  onRequestDelete: () => void;
  onAlignStart: () => void;
  onAlignEnd: () => void;
  onDistribute: () => void;
  onToggleSnap: () => void;
  onChangeSnapMode: (mode: TimelineSnapMode) => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onSetZoomPxPerSec: (px: number) => void;
  onFitZoom: () => void;
  onCenterPlayhead: () => void;
  onFitDurationToAudio: () => void;
  onAdaptClipsToAudio: () => void;
  onToggleAutoAdaptNewClipsToAudio: () => void;
  onLoadDemoComposition: () => void;
  onOpenExportModal: () => void;
}

const SNAP_MODES: TimelineSnapMode[] = ['1s', '0.5s', '0.25s', 'beats', 'clips'];

export function TimelineToolbar({
  canUndo,
  canRedo,
  selectedCount,
  selectionDurationSec,
  hasCopiedClips,
  snapEnabled,
  snapMode,
  pxPerSec,
  hasAudio,
  autoAdaptNewClipsToAudio,
  playheadSec,
  videoEndSec,
  isPickingFinalCut,
  onUndo,
  onRedo,
  onSplit,
  onTogglePickFinalCut,
  onSetFinalCutAtPlayhead,
  onClearFinalCut,
  onCopy,
  onPaste,
  onDuplicate,
  onRequestDelete,
  onAlignStart,
  onAlignEnd,
  onDistribute,
  onToggleSnap,
  onChangeSnapMode,
  onZoomIn,
  onZoomOut,
  onSetZoomPxPerSec,
  onFitZoom,
  onCenterPlayhead,
  onFitDurationToAudio,
  onAdaptClipsToAudio,
  onToggleAutoAdaptNewClipsToAudio,
  onLoadDemoComposition,
  onOpenExportModal,
}: TimelineToolbarProps) {
  const btnBase =
    'inline-flex items-center gap-1 rounded border border-[#233048] bg-[#111827] px-2 py-1 text-[11px] font-medium text-[#d8e3f4] transition-colors hover:border-[#3b5278] hover:bg-[#1a253b] disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap';

  return (
    <div
      data-testid="timeline-toolbar"
      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#233048] bg-[#0d1321] px-2.5 py-2"
    >
      {/* Left editing actions */}
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={onUndo}
          disabled={!canUndo}
          title="Deshacer (Ctrl+Z)"
          data-testid="timeline-undo-btn"
          className={btnBase}
        >
          <Undo2 className="h-3.5 w-3.5 text-[#38bdf8]" aria-hidden="true" />
          <span className="hidden xl:inline">Deshacer</span>
        </button>
        <button
          type="button"
          onClick={onRedo}
          disabled={!canRedo}
          title="Rehacer (Ctrl+Shift+Z)"
          data-testid="timeline-redo-btn"
          className={btnBase}
        >
          <Redo2 className="h-3.5 w-3.5 text-[#38bdf8]" aria-hidden="true" />
          <span className="hidden xl:inline">Rehacer</span>
        </button>

        <span className="mx-0.5 hidden h-5 w-px bg-[#233048] sm:inline-block" aria-hidden="true" />

        <button
          type="button"
          onClick={onSplit}
          title="Dividir clip en el cabezal (S)"
          data-testid="timeline-split-btn"
          className={btnBase}
        >
          <Scissors className="h-3.5 w-3.5 text-[#f59e0b]" aria-hidden="true" />
          <span>Dividir</span>
        </button>

        {/* Final Video Cut (Out Point) Control */}
        <div className="inline-flex items-center">
          <button
            type="button"
            onClick={onTogglePickFinalCut}
            aria-pressed={isPickingFinalCut}
            title={
              isPickingFinalCut
                ? 'Haz clic en la línea de tiempo para elegir el corte final (Esc para cancelar)'
                : 'Seleccionar el corte final del video en la línea de tiempo (define la duración final)'
            }
            data-testid="timeline-final-cut-btn"
            className={`inline-flex items-center gap-1 border px-2 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap ${
              videoEndSec !== null ? 'rounded-l' : 'rounded'
            } ${
              isPickingFinalCut
                ? 'border-[#fb923c] bg-[#431407] text-[#fed7aa] ring-1 ring-[#fb923c]/70'
                : videoEndSec !== null
                  ? 'border-[#f59e0b]/80 bg-[#2a1a08] text-[#fde68a] hover:bg-[#3a240b]'
                  : 'border-[#233048] bg-[#111827] text-[#d8e3f4] hover:border-[#f59e0b]/70 hover:bg-[#1f1a14]'
            }`}
          >
            <Flag
              className={`h-3.5 w-3.5 ${
                isPickingFinalCut || videoEndSec !== null ? 'text-[#fb923c]' : 'text-[#fbbf24]'
              }`}
              aria-hidden="true"
            />
            <span>
              {isPickingFinalCut
                ? 'Elige corte final...'
                : videoEndSec !== null
                  ? `Corte final · ${formatAudioTime(videoEndSec)}`
                  : 'Corte final'}
            </span>
          </button>
          {isPickingFinalCut && playheadSec >= 0.5 && (
            <button
              type="button"
              onClick={onSetFinalCutAtPlayhead}
              data-testid="timeline-final-cut-at-playhead-btn"
              title={`Fijar el corte final en la posición actual del cabezal (${formatAudioTime(playheadSec)})`}
              className="ml-1 inline-flex items-center gap-1 rounded border border-[#fb923c]/80 bg-[#7c2d12] px-2 py-1 text-[11px] font-semibold text-[#ffedd5] hover:bg-[#9a3412] whitespace-nowrap"
            >
              <span>En cabezal ({formatAudioTime(playheadSec)})</span>
            </button>
          )}
          {videoEndSec !== null && (
            <button
              type="button"
              onClick={onClearFinalCut}
              aria-label="Quitar corte final del video"
              title="Quitar corte final y restaurar duración completa"
              data-testid="timeline-clear-final-cut-btn"
              className="inline-flex items-center justify-center rounded-r border border-l-0 border-[#f59e0b]/80 bg-[#2a1a08] px-1.5 py-1 text-[#fde68a] transition-colors hover:bg-[#7c2d12] hover:text-white"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
        <button
          type="button"
          onClick={onCopy}
          disabled={selectedCount === 0}
          title="Copiar clips seleccionados (Ctrl+C)"
          data-testid="timeline-copy-btn"
          className={btnBase}
        >
          <Copy className="h-3.5 w-3.5" aria-hidden="true" />
          <span className="hidden lg:inline">Copiar</span>
        </button>
        <button
          type="button"
          onClick={onPaste}
          disabled={!hasCopiedClips}
          title="Pegar en el cabezal (Ctrl+V)"
          data-testid="timeline-paste-btn"
          className={btnBase}
        >
          <ClipboardPaste className="h-3.5 w-3.5" aria-hidden="true" />
          <span className="hidden lg:inline">Pegar</span>
        </button>
        <button
          type="button"
          onClick={onDuplicate}
          disabled={selectedCount === 0}
          title="Duplicar clips seleccionados (Ctrl+D)"
          data-testid="timeline-duplicate-btn"
          className={btnBase}
        >
          <CopyPlus className="h-3.5 w-3.5 text-[#4ade80]" aria-hidden="true" />
          <span className="hidden md:inline">Duplicar</span>
        </button>
        <button
          type="button"
          onClick={onRequestDelete}
          disabled={selectedCount === 0}
          title="Eliminar clips seleccionados (Supr)"
          data-testid="timeline-delete-btn"
          className={`${btnBase} hover:border-[#ef4444]/60 hover:text-[#fca5a5]`}
        >
          <Trash2 className="h-3.5 w-3.5 text-[#f87171]" aria-hidden="true" />
          <span className="hidden md:inline">Eliminar</span>
        </button>

        {selectedCount >= 2 && (
          <>
            <span className="mx-0.5 h-5 w-px bg-[#233048]" aria-hidden="true" />
            <button
              type="button"
              onClick={onAlignStart}
              title="Alinear inicio de clips seleccionados"
              data-testid="timeline-align-start-btn"
              className={btnBase}
            >
              <AlignStartHorizontal className="h-3.5 w-3.5 text-[#38bdf8]" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={onAlignEnd}
              title="Alinear fin de clips seleccionados"
              data-testid="timeline-align-end-btn"
              className={btnBase}
            >
              <AlignEndHorizontal className="h-3.5 w-3.5 text-[#38bdf8]" aria-hidden="true" />
            </button>
            {selectedCount >= 3 && (
              <button
                type="button"
                onClick={onDistribute}
                title="Distribuir clips uniformemente"
                data-testid="timeline-distribute-btn"
                className={btnBase}
              >
                <AlignHorizontalSpaceAround className="h-3.5 w-3.5 text-[#38bdf8]" aria-hidden="true" />
              </button>
            )}
          </>
        )}
      </div>

      {/* Right snap, zoom, duration & demo composition */}
      <div className="flex flex-wrap items-center gap-1.5">
        {selectedCount > 0 && (
          <span
            data-testid="timeline-selection-summary"
            className="rounded border border-[#233048] bg-[#111827] px-2 py-1 font-mono-tabular text-[10px] text-[#9fb0cb]"
          >
            {selectedCount} sel. · {selectionDurationSec.toFixed(1)}s
          </span>
        )}

        <button
          type="button"
          onClick={onToggleSnap}
          aria-pressed={snapEnabled}
          title="Activar/desactivar ajuste magnético (Snap)"
          data-testid="timeline-snap-toggle"
          className={`inline-flex items-center gap-1 rounded border px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
            snapEnabled
              ? 'border-[#38bdf8]/70 bg-[#0c243a] text-[#7dd3fc]'
              : 'border-[#233048] bg-[#111827] text-[#9fb0cb]'
          }`}
        >
          <Magnet className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Snap</span>
        </button>

        {snapEnabled && (
          <select
            aria-label="Modo de ajuste magnético"
            value={snapMode}
            onChange={(e) => onChangeSnapMode(e.target.value as TimelineSnapMode)}
            data-testid="timeline-snap-mode"
            className="rounded border border-[#233048] bg-[#111827] px-1.5 py-1 text-[11px] text-[#d8e3f4] focus:border-[#38bdf8] focus:outline-none"
          >
            {SNAP_MODES.map((m) => (
              <option key={m} value={m}>
                {SNAP_MODE_LABELS_ES[m]}
              </option>
            ))}
          </select>
        )}

        <span className="mx-0.5 hidden h-5 w-px bg-[#233048] sm:inline-block" aria-hidden="true" />

        <div className="inline-flex items-center gap-1 rounded border border-[#233048] bg-[#111827] px-1">
          <button
            type="button"
            onClick={onZoomOut}
            title="Alejar línea de tiempo"
            data-testid="timeline-zoom-out"
            className="p-1 text-[#9fb0cb] hover:bg-[#1a253b] hover:text-[#eef3fb]"
          >
            <ZoomOut className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <input
            type="range"
            min={12}
            max={200}
            step={2}
            value={Math.round(pxPerSec)}
            onChange={(e) => onSetZoomPxPerSec(Number(e.target.value))}
            aria-label="Zoom de línea de tiempo"
            title="Acercar o alejar la línea de tiempo"
            data-testid="timeline-zoom-slider"
            className="h-1.5 w-20 cursor-pointer accent-[#38bdf8] sm:w-24"
          />
          <button
            type="button"
            onClick={onZoomIn}
            title="Acercar línea de tiempo"
            data-testid="timeline-zoom-in"
            className="p-1 text-[#9fb0cb] hover:bg-[#1a253b] hover:text-[#eef3fb]"
          >
            <ZoomIn className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <span
            data-testid="timeline-zoom-readout"
            className="min-w-[42px] text-right font-mono-tabular text-[10px] text-[#9fb0cb]"
          >
            {Math.round(pxPerSec)}px/s
          </span>
        </div>

        <button
          type="button"
          onClick={onFitZoom}
          title="Ajustar zoom para ver todo el proyecto"
          data-testid="timeline-fit-zoom"
          className={btnBase}
        >
          <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={onCenterPlayhead}
          title="Centrar vista en el cabezal"
          data-testid="timeline-center-playhead"
          className={btnBase}
        >
          <Crosshair className="h-3.5 w-3.5" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={onAdaptClipsToAudio}
          disabled={!hasAudio}
          title={
            hasAudio
              ? 'Adaptar escenarios, personajes y efectos visuales a la duración total del audio'
              : 'Importa un archivo de audio MP3 primero para adaptar los clips a su duración'
          }
          data-testid="timeline-adapt-clips-audio-btn"
          className="inline-flex items-center gap-1 rounded border border-[#22c55e]/60 bg-[#0d2419] px-2 py-1 text-[11px] font-semibold text-[#86efac] transition-colors hover:bg-[#143726] disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap"
        >
          <Music className="h-3.5 w-3.5 text-[#4ade80]" aria-hidden="true" />
          <span>Adaptar al audio</span>
        </button>

        <button
          type="button"
          onClick={onToggleAutoAdaptNewClipsToAudio}
          aria-pressed={autoAdaptNewClipsToAudio}
          title="Al agregar nuevos escenarios, personajes o efectos, ajustar automáticamente su duración al audio cargado"
          data-testid="timeline-auto-adapt-audio-toggle"
          className={`inline-flex items-center gap-1 rounded border px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
            autoAdaptNewClipsToAudio
              ? 'border-[#22c55e] bg-[#143726] text-[#86efac]'
              : 'border-[#233048] bg-[#111827] text-[#9fb0cb] hover:text-[#eef3fb]'
          }`}
        >
          <span>Auto-audio</span>
        </button>

        {hasAudio && (
          <button
            type="button"
            onClick={onFitDurationToAudio}
            title="Ajustar únicamente la duración total de la línea de tiempo al audio principal"
            data-testid="timeline-fit-audio-btn"
            className="hidden"
          >
            Ajustar proyecto
          </button>
        )}

        <button
          type="button"
          onClick={onLoadDemoComposition}
          data-testid="timeline-demo-composition-btn"
          title="Cargar una composición de prueba real con escenarios, personajes, subtítulos y efectos"
          className="inline-flex items-center gap-1.5 rounded border border-[#8b5cf6]/70 bg-[#23144a] px-2.5 py-1 text-[11px] font-semibold text-[#e9d5ff] transition-colors hover:bg-[#311c66] whitespace-nowrap"
        >
          <Sparkles className="h-3.5 w-3.5 text-[#c084fc]" aria-hidden="true" />
          <span>Composición de prueba</span>
        </button>

        <button
          type="button"
          onClick={onOpenExportModal}
          data-testid="timeline-export-video-btn"
          title="Renderizar y exportar videoclip final en formato MP4 / WebM"
          className="inline-flex items-center gap-1.5 rounded border border-[#34d399]/80 bg-[#059669] px-3 py-1 text-[11px] font-bold tracking-wide text-white shadow-sm transition-colors hover:bg-[#10b981] whitespace-nowrap"
        >
          <Film className="h-3.5 w-3.5" aria-hidden="true" />
          <span>EXPORTAR VIDEO</span>
        </button>
      </div>
    </div>
  );
}
