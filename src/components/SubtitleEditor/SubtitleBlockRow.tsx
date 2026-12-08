import { useEffect, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ClipboardCopy,
  ClipboardPaste,
  Copy,
  Play,
  Trash2,
} from 'lucide-react';
import { extractInlineFontColors } from '../../services/subtitleMarkupParser';
import { msToSrtTimestamp, parseSrtTimestamp } from '../../services/subtitleParser';
import type { SubtitleSectionTag } from '../../types/style';
import type { SubtitleBlock } from '../../types/subtitle';

interface SubtitleBlockRowProps {
  block: SubtitleBlock;
  isSelected: boolean;
  isActive: boolean;
  hasCopiedStyle: boolean;
  onSelectAndJump: (block: SubtitleBlock) => void;
  onUpdateText: (id: string, text: string) => void;
  onUpdateStartTime: (id: string, rawStart: string) => void;
  onUpdateEndTime: (id: string, rawEnd: string) => void;
  onDuplicate: (id: string) => void;
  onRequestDelete: (block: SubtitleBlock) => void;
  onUpdateSectionTag: (id: string, tag: SubtitleSectionTag) => void;
  onCopyStyle: (block: SubtitleBlock) => void;
  onPasteStyle: (block: SubtitleBlock) => void;
}

const SECTION_TAGS: { value: SubtitleSectionTag; label: string }[] = [
  { value: 'none', label: 'Sección' },
  { value: 'intro', label: 'Intro' },
  { value: 'verse', label: 'Verso' },
  { value: 'chorus', label: 'Coro' },
  { value: 'bridge', label: 'Puente' },
  { value: 'outro', label: 'Final' },
];

export function SubtitleBlockRow({
  block,
  isSelected,
  isActive,
  hasCopiedStyle,
  onSelectAndJump,
  onUpdateText,
  onUpdateStartTime,
  onUpdateEndTime,
  onDuplicate,
  onRequestDelete,
  onUpdateSectionTag,
  onCopyStyle,
  onPasteStyle,
}: SubtitleBlockRowProps) {
  const formattedStart =
    typeof block.rawStart === 'string'
      ? block.rawStart
      : Number.isFinite(block.startMs)
        ? msToSrtTimestamp(block.startMs)
        : '';

  const formattedEnd =
    typeof block.rawEnd === 'string'
      ? block.rawEnd
      : Number.isFinite(block.endMs)
        ? msToSrtTimestamp(block.endMs)
        : '';

  const [startDraft, setStartDraft] = useState(formattedStart);
  const [endDraft, setEndDraft] = useState(formattedEnd);

  useEffect(() => {
    setStartDraft(formattedStart);
  }, [formattedStart]);

  useEffect(() => {
    setEndDraft(formattedEnd);
  }, [formattedEnd]);

  const handleStartChange = (value: string) => {
    setStartDraft(value);
    if (parseSrtTimestamp(value) !== null) {
      onUpdateStartTime(block.id, value);
    }
  };

  const handleStartBlur = () => {
    if (startDraft !== formattedStart) {
      onUpdateStartTime(block.id, startDraft);
    }
  };

  const handleEndChange = (value: string) => {
    setEndDraft(value);
    if (parseSrtTimestamp(value) !== null) {
      onUpdateEndTime(block.id, value);
    }
  };

  const handleEndBlur = () => {
    if (endDraft !== formattedEnd) {
      onUpdateEndTime(block.id, endDraft);
    }
  };

  const hasCustomStyle = Boolean(
    block.styleOverride && Object.keys(block.styleOverride).length > 0,
  );
  const inlineFontColors = extractInlineFontColors(block.text);

  const borderClass = isActive
    ? 'border-[#38bdf8] bg-[#132138]'
    : isSelected
      ? 'border-[#8b5cf6] bg-[#161e31]'
      : block.validationStatus === 'error'
        ? 'border-red-500/45 bg-[#19141f]'
        : block.validationStatus === 'warning'
          ? 'border-amber-500/35 bg-[#181a24]'
          : 'border-[#233048] bg-[#0d1321] hover:border-[#324464]';

  return (
    <article
      data-testid={`subtitle-block-${block.index}`}
      data-active={isActive ? 'true' : 'false'}
      data-has-custom-style={hasCustomStyle ? 'true' : 'false'}
      className={`rounded-md border p-3 transition-colors ${borderClass}`}
    >
      {/* Row top bar: block number, status/custom style text, section tag, and quick actions */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <button
            type="button"
            onClick={() => onSelectAndJump(block)}
            title={`Seleccionar y saltar al inicio del subtítulo #${block.index}`}
            className="inline-flex items-center gap-1.5 text-left text-xs font-semibold text-[#eef3fb] transition-colors hover:text-[#38bdf8] focus-visible:outline-2 focus-visible:outline-[#38bdf8]"
          >
            <span className="font-mono-tabular text-[#38bdf8]">#{block.index}</span>
            {isActive && (
              <>
                <span aria-hidden="true" className="text-[#324464]">
                  ·
                </span>
                <span className="text-emerald-400">Activo en pantalla</span>
              </>
            )}
            {hasCustomStyle && (
              <>
                <span aria-hidden="true" className="text-[#324464]">
                  ·
                </span>
                <span className="text-[#c4b5fd]">Estilo propio</span>
              </>
            )}
            {inlineFontColors.length > 0 && (
              <>
                <span aria-hidden="true" className="text-[#324464]">
                  ·
                </span>
                <span
                  className="inline-flex items-center gap-1 text-[#9fb0cb]"
                  title={`Colores <font> detectados: ${inlineFontColors.join(', ')}`}
                >
                  {inlineFontColors.map((color) => (
                    <span
                      key={color}
                      aria-hidden="true"
                      className="inline-block h-2.5 w-2.5 rounded-[2px] border border-white/25"
                      style={{ backgroundColor: color }}
                    />
                  ))}
                </span>
              </>
            )}
            {!isActive && block.validationStatus === 'error' && (
              <>
                <span aria-hidden="true" className="text-[#324464]">
                  ·
                </span>
                <span className="text-red-400">Revisar error</span>
              </>
            )}
            {!isActive && block.validationStatus === 'warning' && (
              <>
                <span aria-hidden="true" className="text-[#324464]">
                  ·
                </span>
                <span className="text-amber-400">Aviso de tiempo</span>
              </>
            )}
          </button>

          <select
            aria-label={`Sección musical bloque ${block.index}`}
            value={block.sectionTag ?? 'none'}
            onChange={(e) => onUpdateSectionTag(block.id, e.target.value as SubtitleSectionTag)}
            className="rounded border border-[#233048] bg-[#111827] px-1.5 py-0.5 text-[11px] text-[#cbd5e1] focus:border-[#38bdf8] focus:outline-none"
          >
            {SECTION_TAGS.map((tag) => (
              <option key={tag.value} value={tag.value}>
                {tag.label}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => onSelectAndJump(block)}
            title={`Saltar a la posición del subtítulo #${block.index}`}
            aria-label={`Saltar al subtítulo #${block.index}`}
            className="inline-flex h-7 w-7 items-center justify-center rounded border border-[#233048] bg-[#111827] text-[#38bdf8] transition-colors hover:border-[#38bdf8] hover:bg-[#172033] focus-visible:outline-2 focus-visible:outline-[#38bdf8]"
          >
            <Play className="h-3 w-3 fill-current" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => onCopyStyle(block)}
            title={`Copiar estilo del subtítulo #${block.index}`}
            aria-label={`Copiar estilo bloque #${block.index}`}
            className="inline-flex h-7 w-7 items-center justify-center rounded border border-[#233048] bg-[#111827] text-[#a78bfa] transition-colors hover:border-[#8b5cf6] hover:bg-[#172033] focus-visible:outline-2 focus-visible:outline-[#38bdf8]"
          >
            <ClipboardCopy className="h-3 w-3" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => onPasteStyle(block)}
            disabled={!hasCopiedStyle}
            title={`Pegar estilo copiado en el subtítulo #${block.index}`}
            aria-label={`Pegar estilo bloque #${block.index}`}
            className="inline-flex h-7 w-7 items-center justify-center rounded border border-[#233048] bg-[#111827] text-[#4ade80] transition-colors hover:border-[#22c55e] hover:bg-[#172033] disabled:opacity-35 focus-visible:outline-2 focus-visible:outline-[#38bdf8]"
          >
            <ClipboardPaste className="h-3 w-3" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => onDuplicate(block.id)}
            title={`Duplicar subtítulo #${block.index}`}
            aria-label={`Duplicar subtítulo #${block.index}`}
            className="inline-flex h-7 w-7 items-center justify-center rounded border border-[#233048] bg-[#111827] text-[#9fb0cb] transition-colors hover:border-[#324464] hover:text-white focus-visible:outline-2 focus-visible:outline-[#38bdf8]"
          >
            <Copy className="h-3 w-3" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => onRequestDelete(block)}
            title={`Eliminar subtítulo #${block.index}`}
            aria-label={`Eliminar subtítulo #${block.index}`}
            className="inline-flex h-7 w-7 items-center justify-center rounded border border-[#233048] bg-[#111827] text-[#9fb0cb] transition-colors hover:border-red-500/45 hover:bg-red-500/10 hover:text-red-300 focus-visible:outline-2 focus-visible:outline-red-400"
          >
            <Trash2 className="h-3 w-3" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Start and End Timecode Fields */}
      <div className="mt-2.5 grid grid-cols-2 gap-2">
        <div>
          <label
            htmlFor={`start-time-${block.id}`}
            className="mb-1 block text-[11px] font-medium text-[#9fb0cb]"
          >
            Inicio
          </label>
          <input
            id={`start-time-${block.id}`}
            type="text"
            value={startDraft}
            onChange={(e) => handleStartChange(e.target.value)}
            onBlur={handleStartBlur}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.currentTarget.blur();
              }
            }}
            placeholder="00:00:00,000"
            aria-label={`Tiempo de inicio bloque ${block.index}`}
            className="w-full rounded border border-[#233048] bg-[#111827] px-2 py-1.5 font-mono-tabular text-xs text-[#eef3fb] transition-colors focus:border-[#38bdf8] focus:outline-none"
          />
        </div>

        <div>
          <label
            htmlFor={`end-time-${block.id}`}
            className="mb-1 block text-[11px] font-medium text-[#9fb0cb]"
          >
            Fin
          </label>
          <input
            id={`end-time-${block.id}`}
            type="text"
            value={endDraft}
            onChange={(e) => handleEndChange(e.target.value)}
            onBlur={handleEndBlur}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.currentTarget.blur();
              }
            }}
            placeholder="00:00:03,000"
            aria-label={`Tiempo de finalización bloque ${block.index}`}
            className="w-full rounded border border-[#233048] bg-[#111827] px-2 py-1.5 font-mono-tabular text-xs text-[#eef3fb] transition-colors focus:border-[#38bdf8] focus:outline-none"
          />
        </div>
      </div>

      {/* Multi-line Subtitle Text Editor */}
      <div className="mt-2.5">
        <label
          htmlFor={`subtitle-text-${block.id}`}
          className="mb-1 block text-[11px] font-medium text-[#9fb0cb]"
        >
          Texto del subtítulo
        </label>
        <textarea
          id={`subtitle-text-${block.id}`}
          rows={Math.min(4, Math.max(2, block.text.split('\n').length))}
          value={block.text}
          onChange={(e) => onUpdateText(block.id, e.target.value)}
          placeholder="Escribe la letra o diálogo..."
          aria-label={`Texto bloque ${block.index}`}
          className="w-full resize-y rounded border border-[#233048] bg-[#111827] px-2.5 py-1.5 text-xs leading-relaxed text-[#eef3fb] transition-colors focus:border-[#38bdf8] focus:outline-none"
        />
      </div>

      {/* Inline Validation Issues (never silently deleted) */}
      {block.issues.length > 0 && (
        <ul className="mt-2 space-y-1">
          {block.issues.map((issue, idx) => (
            <li
              key={`${issue.code}-${idx}`}
              className={`flex items-start gap-1.5 text-[11px] leading-snug ${
                issue.severity === 'error' ? 'text-red-300' : 'text-amber-300'
              }`}
            >
              {issue.severity === 'error' ? (
                <AlertCircle className="mt-0.5 h-3 w-3 shrink-0 text-red-400" aria-hidden="true" />
              ) : (
                <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0 text-amber-400" aria-hidden="true" />
              )}
              <span>{issue.message}</span>
            </li>
          ))}
        </ul>
      )}
    </article>
  );
}
