import { useState } from 'react';
import { BookmarkPlus, Check, Copy, Pencil, Trash2 } from 'lucide-react';
import {
  BUILT_IN_STYLE_PRESETS,
  buildSubtitleBackgroundStyle,
  buildSubtitleTextShadow,
} from '../../services/subtitleStyleService';
import type { SubtitleStyle, SubtitleStylePreset } from '../../types/style';

interface StylePresetsLibraryProps {
  currentStyle: SubtitleStyle;
  customPresets: SubtitleStylePreset[];
  onApplyPreset: (preset: SubtitleStylePreset) => void;
  onSaveCurrentAsPreset: (name: string) => void;
  onDuplicatePreset: (preset: SubtitleStylePreset) => void;
  onRenameCustomPreset: (id: string, nextName: string) => void;
  onDeleteCustomPreset: (id: string) => void;
}

export function StylePresetsLibrary({
  customPresets,
  onApplyPreset,
  onSaveCurrentAsPreset,
  onDuplicatePreset,
  onRenameCustomPreset,
  onDeleteCustomPreset,
}: StylePresetsLibraryProps) {
  const [newName, setNewName] = useState('');
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');

  const handleSaveNew = (event: React.FormEvent) => {
    event.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed) return;
    onSaveCurrentAsPreset(trimmed);
    setNewName('');
  };

  const commitRename = (id: string) => {
    if (renameDraft.trim()) {
      onRenameCustomPreset(id, renameDraft.trim());
    }
    setRenamingId(null);
    setRenameDraft('');
  };

  const renderPresetCard = (preset: SubtitleStylePreset) => {
    const bgCss = buildSubtitleBackgroundStyle(preset.style);
    const shadowCss = buildSubtitleTextShadow(preset.style);
    const isRenaming = renamingId === preset.id;

    return (
      <div
        key={preset.id}
        data-testid={`style-preset-${preset.id}`}
        className="flex flex-col overflow-hidden rounded-md border border-[#233048] bg-[#0d1321] transition-colors hover:border-[#38bdf8]"
      >
        {/* Live Miniature Thumbnail */}
        <button
          type="button"
          onClick={() => onApplyPreset(preset)}
          title={`Aplicar estilo ${preset.name}`}
          className="stage-pixel-grid flex h-16 w-full items-center justify-center bg-[#050810] px-2 text-center"
        >
          <span
            style={{
              fontFamily: preset.style.fontFamily,
              color:
                preset.style.karaokeMode !== 'off'
                  ? preset.style.karaokeHighlightColor
                  : preset.style.fontColor,
              textShadow: shadowCss,
              fontWeight: preset.style.fontWeight,
              textTransform: preset.style.textTransform,
              backgroundColor: bgCss.backgroundColor,
              borderRadius: bgCss.borderRadius,
              border: bgCss.border,
              boxShadow: bgCss.boxShadow,
              padding: preset.style.backgroundMode === 'none' ? '0px' : '2px 8px',
            }}
            className="truncate text-xs leading-tight"
          >
            Aa 16-Bit
          </span>
        </button>

        {/* Card Footer: Name + Actions */}
        <div className="flex items-center justify-between gap-1.5 border-t border-[#1b263b] px-2 py-1.5">
          {isRenaming ? (
            <div className="flex min-w-0 flex-1 items-center gap-1">
              <input
                type="text"
                value={renameDraft}
                onChange={(e) => setRenameDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') commitRename(preset.id);
                  if (e.key === 'Escape') setRenamingId(null);
                }}
                aria-label="Nuevo nombre del estilo"
                autoFocus
                className="min-w-0 flex-1 rounded border border-[#38bdf8] bg-[#111827] px-1.5 py-0.5 text-[11px] text-white focus:outline-none"
              />
              <button
                type="button"
                onClick={() => commitRename(preset.id)}
                aria-label="Confirmar nombre"
                className="text-emerald-400 hover:text-emerald-300"
              >
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => onApplyPreset(preset)}
              className="min-w-0 flex-1 text-left"
            >
              <p className="truncate text-[11px] font-semibold text-[#eef3fb]">{preset.name}</p>
            </button>
          )}

          <div className="flex shrink-0 items-center gap-0.5">
            <button
              type="button"
              onClick={() => onDuplicatePreset(preset)}
              title={`Duplicar estilo ${preset.name}`}
              aria-label={`Duplicar estilo ${preset.name}`}
              className="rounded p-1 text-[#9fb0cb] hover:bg-[#172033] hover:text-white"
            >
              <Copy className="h-3 w-3" aria-hidden="true" />
            </button>
            {!preset.builtIn && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setRenamingId(preset.id);
                    setRenameDraft(preset.name);
                  }}
                  title={`Renombrar estilo ${preset.name}`}
                  aria-label={`Renombrar estilo ${preset.name}`}
                  className="rounded p-1 text-[#9fb0cb] hover:bg-[#172033] hover:text-white"
                >
                  <Pencil className="h-3 w-3" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => onDeleteCustomPreset(preset.id)}
                  title={`Eliminar estilo ${preset.name}`}
                  aria-label={`Eliminar estilo ${preset.name}`}
                  className="rounded p-1 text-[#9fb0cb] hover:bg-red-500/15 hover:text-red-300"
                >
                  <Trash2 className="h-3 w-3" aria-hidden="true" />
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-4">
      {/* Save Current Configuration as Custom Preset */}
      <form onSubmit={handleSaveNew} className="space-y-1.5">
        <label htmlFor="preset-library-new-name" className="block text-xs font-semibold text-[#eef3fb]">
          Guardar estilo actual en biblioteca
        </label>
        <div className="flex gap-1.5">
          <input
            id="preset-library-new-name"
            type="text"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="Nombre del estilo..."
            maxLength={36}
            className="min-w-0 flex-1 rounded border border-[#233048] bg-[#0d1321] px-2.5 py-1.5 text-xs text-[#eef3fb] placeholder:text-[#6b7d99] focus:border-[#38bdf8] focus:outline-none"
          />
          <button
            type="submit"
            disabled={!newName.trim()}
            className="inline-flex h-8 items-center gap-1 rounded bg-[#22c55e] px-2.5 text-xs font-semibold text-[#06130b] transition-colors hover:bg-[#4ade80] disabled:opacity-40 whitespace-nowrap"
          >
            <BookmarkPlus className="h-3.5 w-3.5" aria-hidden="true" />
            Crear
          </button>
        </div>
      </form>

      {/* Custom Saved Presets */}
      {customPresets.length > 0 && (
        <div className="space-y-2 border-t border-[#1c283f] pt-3">
          <p className="text-xs font-semibold text-[#4ade80]">
            Mis estilos personalizados ({customPresets.length})
          </p>
          <div className="grid grid-cols-2 gap-2">
            {customPresets.map(renderPresetCard)}
          </div>
        </div>
      )}

      {/* 8 Built-in Style Presets */}
      <div className="space-y-2 border-t border-[#1c283f] pt-3">
        <p className="text-xs font-semibold text-[#eef3fb]">Estilos predefinidos (8)</p>
        <div className="grid grid-cols-2 gap-2">
          {BUILT_IN_STYLE_PRESETS.map(renderPresetCard)}
        </div>
      </div>
    </div>
  );
}
