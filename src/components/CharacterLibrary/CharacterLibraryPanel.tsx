import { useMemo, useRef, useState } from 'react';
import { AlertTriangle, Plus, Trash2, Upload } from 'lucide-react';
import type { MissingCharacterAssetNotice } from '../../hooks/useCharacters';
import type { CharacterLibraryItem } from '../../types/spritesheet';

interface CharacterLibraryPanelProps {
  library: CharacterLibraryItem[];
  stageCountByLibraryId: Record<string, number>;
  missingAssets: MissingCharacterAssetNotice[];
  onAddToStage: (libraryId: string) => void;
  onOpenImporter: () => void;
  onDeleteCustomCharacter: (libraryId: string) => void;
  onRelinkAsset: (libraryId: string, file: File) => void;
}

export function CharacterLibraryPanel({
  library,
  stageCountByLibraryId,
  missingAssets,
  onAddToStage,
  onOpenImporter,
  onDeleteCustomCharacter,
  onRelinkAsset,
}: CharacterLibraryPanelProps) {
  const [bitDepthFilter, setBitDepthFilter] = useState<'all' | '16bit' | '32bit' | 'hd'>('all');
  const relinkInputRefs = useRef<Record<string, HTMLInputElement | null>>({});

  const filteredLibrary = useMemo(() => {
    if (bitDepthFilter === 'all') return library;
    return library.filter((c) => c.isCustom || (c.bitDepth ?? '16bit') === bitDepthFilter);
  }, [bitDepthFilter, library]);

  return (
    <div className="space-y-3">
      {/* Header + Import Spritesheet CTA */}
      <div className="flex items-center justify-between gap-2">
        <div>
          <h3 className="text-xs font-semibold text-[#eef3fb]">Biblioteca de personajes</h3>
          <p className="text-[11px] text-[#9fb0cb]">
            Ediciones 16-bit, 32-bit y Alta Calidad (HD sin pixel art)
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenImporter}
          data-testid="open-spritesheet-importer"
          className="inline-flex h-8 items-center gap-1.5 rounded border border-[#38bdf8]/60 bg-[#0c2438] px-2.5 text-xs font-medium text-[#7dd3fc] transition-colors hover:bg-[#10324d] whitespace-nowrap"
        >
          <Upload className="h-3.5 w-3.5" aria-hidden="true" />
          Importar spritesheet
        </button>
      </div>

      {/* 16-bit / 32-bit / Alta Calidad Filter Bar */}
      <div
        role="group"
        aria-label="Filtrar personajes por estilo visual"
        className="grid grid-cols-2 gap-1 rounded border border-[#233048] bg-[#0a0e17] p-1 sm:grid-cols-4"
      >
        {(
          [
            { id: 'all', label: `Todos (${library.length})` },
            {
              id: '16bit',
              label: `16-bit (${library.filter((c) => !c.isCustom && (c.bitDepth ?? '16bit') === '16bit').length})`,
            },
            {
              id: '32bit',
              label: `32-bit (${library.filter((c) => !c.isCustom && c.bitDepth === '32bit').length})`,
            },
            {
              id: 'hd',
              label: `Alta Calidad (${library.filter((c) => !c.isCustom && c.bitDepth === 'hd').length})`,
            },
          ] as const
        ).map((opt) => (
          <button
            key={opt.id}
            type="button"
            onClick={() => setBitDepthFilter(opt.id)}
            aria-pressed={bitDepthFilter === opt.id}
            data-testid={`char-bitdepth-${opt.id}`}
            className={`rounded py-1 text-[10px] font-semibold transition-colors ${
              bitDepthFilter === opt.id
                ? opt.id === 'hd'
                  ? 'bg-[#064e3b] text-[#a7f3d0]'
                  : opt.id === '32bit'
                    ? 'bg-[#2e1065] text-[#e9d5ff]'
                    : 'bg-[#1c2942] text-[#7dd3fc]'
                : 'text-[#8ea1be] hover:text-[#eef3fb]'
            }`}
          >
            {opt.label}
          </button>
        ))}
      </div>

      {/* Missing custom asset relink banner (when reopening a saved project without its PNG in IndexedDB) */}
      {missingAssets.length > 0 && (
        <div
          role="alert"
          className="space-y-2 rounded border border-amber-500/50 bg-amber-950/30 p-2.5 text-xs text-amber-200"
        >
          <div className="flex items-start gap-2">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" aria-hidden="true" />
            <div>
              <p className="font-semibold">Recursos de spritesheet no encontrados</p>
              <p className="mt-0.5 text-[11px] text-amber-200/85">
                Vuelve a vincular los archivos PNG/WEBP originales para mostrar estos personajes.
              </p>
            </div>
          </div>
          {missingAssets.map((item) => (
            <div
              key={item.libraryId}
              className="flex items-center justify-between gap-2 rounded border border-amber-500/30 bg-[#0d1321] px-2 py-1.5"
            >
              <div className="min-w-0">
                <p className="truncate font-medium text-[#eef3fb]">{item.name}</p>
                <p className="truncate font-mono-tabular text-[10px] text-[#9fb0cb]">
                  {item.fileName}
                </p>
              </div>
              <input
                ref={(el) => {
                  relinkInputRefs.current[item.libraryId] = el;
                }}
                type="file"
                accept=".png,.webp,image/png,image/webp"
                className="sr-only"
                aria-label={`Revincular spritesheet para ${item.name}`}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) {
                    onRelinkAsset(item.libraryId, file);
                  }
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                onClick={() => relinkInputRefs.current[item.libraryId]?.click()}
                className="shrink-0 rounded border border-[#38bdf8]/60 bg-[#0c2438] px-2 py-1 text-[11px] font-medium text-[#7dd3fc] hover:bg-[#10324d]"
              >
                Revincular
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Character Cards Grid */}
      <div className="max-h-[440px] space-y-2.5 overflow-y-auto pr-1">
        {filteredLibrary.map((char) => {
          const onStageCount = stageCountByLibraryId[char.id] ?? 0;
          const animCount = Object.keys(char.animations).length;
          const is32 = char.bitDepth === '32bit';
          const isHd = char.bitDepth === 'hd';

          return (
            <article
              key={char.id}
              data-testid={`library-character-${char.id}`}
              className="flex items-start gap-3 rounded-md border border-[#233048] bg-[#0d1321] p-2.5 transition-colors hover:border-[#324464]"
            >
              {/* Preview Thumbnail */}
              <div className="relative flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded border border-[#233048] bg-[#070b14]">
                {char.thumbnailDataUrl ? (
                  <img
                    src={char.thumbnailDataUrl}
                    alt={`Vista previa de ${char.name}`}
                    referrerPolicy="no-referrer"
                    className="h-14 w-14 object-contain"
                    style={{
                      imageRendering:
                        isHd || (is32 && char.id === 'demo_las_lilis_32bit') ? 'auto' : 'pixelated',
                    }}
                  />
                ) : (
                  <span className="font-mono-tabular text-[10px] text-[#6b7d99]">Sin img</span>
                )}
              </div>

              {/* Character Metadata & Actions */}
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                    <h4 className="truncate text-xs font-bold tracking-wide text-[#eef3fb]">
                      {char.name}
                    </h4>
                    {char.bitDepth && (
                      <span
                        className={`rounded border px-1 py-0.2 text-[9px] font-bold uppercase ${
                          isHd
                            ? 'border-[#10b981]/60 bg-[#064e3b] text-[#a7f3d0]'
                            : is32
                              ? 'border-[#a855f7]/60 bg-[#2e1065] text-[#e9d5ff]'
                              : 'border-[#38bdf8]/50 bg-[#0c2438] text-[#7dd3fc]'
                        }`}
                      >
                        {isHd ? 'ALTA CALIDAD' : is32 ? '32-BIT' : '16-BIT'}
                      </span>
                    )}
                    {!char.available && (
                      <span className="text-[10px] font-medium text-amber-400">Falta archivo</span>
                    )}
                    {char.available && char.isCustom && (
                      <span className="text-[10px] font-medium text-[#4ade80]">Personalizado</span>
                    )}
                  </div>
                  {char.isCustom && (
                    <button
                      type="button"
                      onClick={() => onDeleteCustomCharacter(char.id)}
                      aria-label={`Eliminar ${char.name} de la biblioteca`}
                      title="Eliminar de la biblioteca local"
                      className="rounded p-1 text-[#6b7d99] hover:bg-red-950/50 hover:text-red-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  )}
                </div>

                <p className="line-clamp-2 text-[11px] leading-snug text-[#9fb0cb]">
                  {char.description}
                </p>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <span className="font-mono-tabular text-[10px] text-[#6b7d99]">
                    {char.spritesheet.frameWidth}×{char.spritesheet.frameHeight}px ·{' '}
                    {animCount} anims
                    {char.defaultPosition ? ' · Centro' : ''}
                    {onStageCount > 0 ? ` · ${onStageCount} en escena` : ''}
                  </span>

                  <button
                    type="button"
                    disabled={!char.available}
                    onClick={() => onAddToStage(char.id)}
                    data-testid={`add-character-${char.id}`}
                    className="inline-flex h-7 items-center gap-1 rounded bg-[#22c55e] px-2.5 text-[11px] font-semibold text-[#05140a] transition-colors hover:bg-[#16a34a] disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    Agregar al escenario
                  </button>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
