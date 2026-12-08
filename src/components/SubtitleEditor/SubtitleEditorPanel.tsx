import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpDown,
  ListMusic,
  Plus,
  Search,
} from 'lucide-react';
import { stripSubtitleMarkup } from '../../services/subtitleMarkupParser';
import type { SubtitleSectionTag } from '../../types/style';
import type { SubtitleBlock } from '../../types/subtitle';
import { SubtitleBlockRow } from './SubtitleBlockRow';

interface SubtitleEditorPanelProps {
  blocks: SubtitleBlock[];
  selectedBlockId: string | null;
  activeBlockId: string | null;
  errorCount: number;
  warningCount: number;
  hasCopiedStyle: boolean;
  onSelectAndJump: (block: SubtitleBlock) => void;
  onUpdateText: (id: string, text: string) => void;
  onUpdateStartTime: (id: string, rawStart: string) => void;
  onUpdateEndTime: (id: string, rawEnd: string) => void;
  onAddBlock: () => void;
  onDuplicateBlock: (id: string) => void;
  onRequestDeleteBlock: (block: SubtitleBlock) => void;
  onSortChronologically: () => void;
  onUpdateSectionTag: (id: string, tag: SubtitleSectionTag) => void;
  onCopyStyle: (block: SubtitleBlock) => void;
  onPasteStyle: (block: SubtitleBlock) => void;
}

type FilterMode = 'all' | 'issues';

export function SubtitleEditorPanel({
  blocks,
  selectedBlockId,
  activeBlockId,
  errorCount,
  warningCount,
  hasCopiedStyle,
  onSelectAndJump,
  onUpdateText,
  onUpdateStartTime,
  onUpdateEndTime,
  onAddBlock,
  onDuplicateBlock,
  onRequestDeleteBlock,
  onSortChronologically,
  onUpdateSectionTag,
  onCopyStyle,
  onPasteStyle,
}: SubtitleEditorPanelProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [filterMode, setFilterMode] = useState<FilterMode>('all');

  const hasOrderWarning = useMemo(
    () => blocks.some((b) => b.issues.some((i) => i.code === 'OUT_OF_ORDER')),
    [blocks],
  );

  const filteredBlocks = useMemo(() => {
    const normalizedQuery = searchQuery.trim().toLowerCase();
    return blocks.filter((block) => {
      if (filterMode === 'issues' && block.validationStatus === 'valid') {
        return false;
      }
      if (!normalizedQuery) return true;
      const plainText = stripSubtitleMarkup(block.text).toLowerCase();
      return (
        plainText.includes(normalizedQuery) ||
        block.text.toLowerCase().includes(normalizedQuery) ||
        String(block.index).includes(normalizedQuery)
      );
    });
  }, [blocks, filterMode, searchQuery]);

  const totalIssues = errorCount + warningCount;

  return (
    <section
      aria-label="Editor básico de subtítulos"
      className="flex min-h-[320px] flex-col rounded-lg border border-[#233048] bg-[#111827] lg:max-h-[420px]"
    >
      {/* Editor Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#233048] px-4 py-3">
        <div className="flex items-center gap-2">
          <ListMusic className="h-4 w-4 text-[#38bdf8]" aria-hidden="true" />
          <h2 className="text-sm font-semibold text-[#eef3fb]">Editor de subtítulos</h2>
          <span aria-hidden="true" className="text-[#324464]">
            ·
          </span>
          <span className="font-mono-tabular text-xs text-[#9fb0cb]">{blocks.length}</span>
          {hasCopiedStyle && (
            <>
              <span aria-hidden="true" className="text-[#324464]">
                ·
              </span>
              <span className="text-xs text-[#a78bfa]">Estilo en portapapeles</span>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={onAddBlock}
          title="Crear un nuevo bloque de subtítulo"
          className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[#324464] bg-[#1d2b44] px-2.5 text-xs font-semibold text-[#eef3fb] transition-colors hover:border-[#38bdf8] hover:bg-[#243656] focus-visible:outline-2 focus-visible:outline-[#38bdf8] whitespace-nowrap"
        >
          <Plus className="h-3.5 w-3.5 text-[#38bdf8]" aria-hidden="true" />
          Nuevo bloque
        </button>
      </div>

      {/* Validation summary banner if errors or warnings exist */}
      {totalIssues > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-500/25 bg-amber-500/10 px-4 py-2 text-xs text-amber-200">
          <div className="flex items-center gap-1.5">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-400" aria-hidden="true" />
            <span>
              {errorCount > 0 && `${errorCount} con error`}
              {errorCount > 0 && warningCount > 0 && ' · '}
              {warningCount > 0 && `${warningCount} con aviso`}
            </span>
          </div>
          {hasOrderWarning && (
            <button
              type="button"
              onClick={onSortChronologically}
              title="Ordenar todos los bloques por tiempo de inicio"
              className="inline-flex items-center gap-1 rounded border border-amber-400/40 bg-amber-500/15 px-2 py-1 text-[11px] font-semibold text-amber-100 transition-colors hover:bg-amber-500/25 whitespace-nowrap"
            >
              <ArrowUpDown className="h-3 w-3" aria-hidden="true" />
              Ordenar por tiempo
            </button>
          )}
        </div>
      )}

      {/* Search & Filter Bar (visible when blocks exist) */}
      {blocks.length > 0 && (
        <div className="flex items-center gap-2 border-b border-[#1c283f] px-4 py-2.5">
          <div className="relative min-w-0 flex-1">
            <Search
              className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#6b7d99]"
              aria-hidden="true"
            />
            <label htmlFor="subtitle-search-input" className="sr-only">
              Buscar subtítulos
            </label>
            <input
              id="subtitle-search-input"
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar texto o número..."
              className="w-full rounded border border-[#233048] bg-[#0d1321] py-1.5 pr-2.5 pl-8 text-xs text-[#eef3fb] placeholder:text-[#6b7d99] focus:border-[#38bdf8] focus:outline-none"
            />
          </div>

          {totalIssues > 0 && (
            <div
              role="group"
              aria-label="Filtrar bloques"
              className="flex shrink-0 items-center rounded border border-[#233048] bg-[#0d1321] p-0.5"
            >
              <button
                type="button"
                onClick={() => setFilterMode('all')}
                className={`rounded px-2 py-1 text-[11px] font-medium whitespace-nowrap ${
                  filterMode === 'all' ? 'bg-[#1e2c45] text-[#eef3fb]' : 'text-[#9fb0cb]'
                }`}
              >
                Todos
              </button>
              <button
                type="button"
                onClick={() => setFilterMode('issues')}
                className={`rounded px-2 py-1 text-[11px] font-medium whitespace-nowrap ${
                  filterMode === 'issues' ? 'bg-[#1e2c45] text-amber-300' : 'text-[#9fb0cb]'
                }`}
              >
                Avisos ({totalIssues})
              </button>
            </div>
          )}
        </div>
      )}

      {/* Subtitle Blocks List or Empty State */}
      <div className="studio-scroll flex-1 overflow-y-auto p-3.5">
        {blocks.length === 0 ? (
          <div className="flex h-full min-h-[200px] flex-col items-center justify-center px-4 text-center">
            <ListMusic className="h-8 w-8 text-[#324464]" aria-hidden="true" />
            <p className="mt-3 text-sm font-semibold text-[#eef3fb]">
              Todavía no hay subtítulos
            </p>
            <p className="mt-1 max-w-xs text-xs leading-relaxed text-[#9fb0cb]">
              Importa un archivo .srt desde el panel de archivos o crea tu primer bloque manualmente
              para sincronizarlo y personalizarlo.
            </p>
            <button
              type="button"
              onClick={onAddBlock}
              className="mt-4 inline-flex h-9 items-center gap-1.5 rounded-md border border-[#324464] bg-[#172033] px-3.5 text-xs font-semibold text-[#eef3fb] transition-colors hover:border-[#38bdf8] hover:bg-[#1f2c44] whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5 text-[#38bdf8]" aria-hidden="true" />
              Crear primer subtítulo
            </button>
          </div>
        ) : filteredBlocks.length === 0 ? (
          <div className="py-10 text-center text-xs text-[#9fb0cb]">
            No se encontraron bloques que coincidan con el filtro actual.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-2.5 xl:grid-cols-2">
            {filteredBlocks.map((block) => (
              <SubtitleBlockRow
                key={block.id}
                block={block}
                isSelected={selectedBlockId === block.id}
                isActive={activeBlockId === block.id}
                hasCopiedStyle={hasCopiedStyle}
                onSelectAndJump={onSelectAndJump}
                onUpdateText={onUpdateText}
                onUpdateStartTime={onUpdateStartTime}
                onUpdateEndTime={onUpdateEndTime}
                onDuplicate={onDuplicateBlock}
                onRequestDelete={onRequestDeleteBlock}
                onUpdateSectionTag={onUpdateSectionTag}
                onCopyStyle={onCopyStyle}
                onPasteStyle={onPasteStyle}
              />
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
