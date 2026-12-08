import { useState } from 'react';
import { BookmarkPlus } from 'lucide-react';
import { COLOR_COMBINATION_PRESETS } from '../../services/subtitleStyleService';
import type { SubtitleStyle } from '../../types/style';
import { ColorInputControl, SliderControl } from './StyleControlPrimitives';

interface ColorTabProps {
  style: SubtitleStyle;
  favoriteColors: string[];
  onChange: (patch: Partial<SubtitleStyle>) => void;
  onToggleFavoriteColor: (hex: string) => void;
  onSaveAsCustomPreset: (name: string) => void;
}

export function ColorTab({
  style,
  favoriteColors,
  onChange,
  onToggleFavoriteColor,
  onSaveAsCustomPreset,
}: ColorTabProps) {
  const [customStyleName, setCustomStyleName] = useState('');

  const handleSaveCustom = (event: React.FormEvent) => {
    event.preventDefault();
    const trimmed = customStyleName.trim();
    if (!trimmed) return;
    onSaveAsCustomPreset(trimmed);
    setCustomStyleName('');
  };

  return (
    <div className="space-y-4">
      {/* Main Color Pickers */}
      <div className="space-y-2.5">
        <ColorInputControl
          id="color-font"
          label="Color del texto"
          value={style.fontColor}
          onChange={(fontColor) => onChange({ fontColor })}
          isFavorite={favoriteColors.includes(style.fontColor.toLowerCase())}
          onToggleFavorite={onToggleFavoriteColor}
        />

        <SliderControl
          id="color-font-opacity"
          label="Opacidad del texto"
          value={Math.round(style.fontOpacity * 100)}
          min={10}
          max={100}
          step={1}
          unit="%"
          onChange={(pct) => onChange({ fontOpacity: pct / 100 })}
        />

        <ColorInputControl
          id="color-outline"
          label="Color del contorno"
          value={style.outlineColor}
          onChange={(outlineColor) => onChange({ outlineColor, outlineEnabled: true })}
          isFavorite={favoriteColors.includes(style.outlineColor.toLowerCase())}
          onToggleFavorite={onToggleFavoriteColor}
        />

        <ColorInputControl
          id="color-shadow"
          label="Color de la sombra"
          value={style.shadowColor}
          onChange={(shadowColor) => onChange({ shadowColor, shadowEnabled: true })}
          isFavorite={favoriteColors.includes(style.shadowColor.toLowerCase())}
          onToggleFavorite={onToggleFavoriteColor}
        />

        <ColorInputControl
          id="color-background"
          label="Color de fondo"
          value={style.backgroundColor}
          onChange={(backgroundColor) =>
            onChange({
              backgroundColor,
              backgroundMode: style.backgroundMode === 'none' ? 'custom' : style.backgroundMode,
            })
          }
          isFavorite={favoriteColors.includes(style.backgroundColor.toLowerCase())}
          onToggleFavorite={onToggleFavoriteColor}
        />
      </div>

      {/* Favorite Swatches */}
      <div className="space-y-2 border-t border-[#1c283f] pt-3">
        <p className="text-xs font-semibold text-[#eef3fb]">Colores favoritos</p>
        <div className="flex flex-wrap gap-1.5">
          {favoriteColors.map((hex) => (
            <button
              key={hex}
              type="button"
              onClick={() => onChange({ fontColor: hex })}
              title={`Aplicar ${hex} al texto`}
              aria-label={`Aplicar color favorito ${hex} al texto`}
              style={{ backgroundColor: hex }}
              className="h-6 w-6 rounded border border-[#324464] transition-transform hover:scale-110 focus-visible:outline-2 focus-visible:outline-[#38bdf8]"
            />
          ))}
        </div>
      </div>

      {/* 8 Color Presets */}
      <div className="space-y-2 border-t border-[#1c283f] pt-3">
        <p className="text-xs font-semibold text-[#eef3fb]">Paletas predefinidas</p>
        <div className="grid grid-cols-2 gap-1.5">
          {COLOR_COMBINATION_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() =>
                onChange({
                  fontColor: preset.fontColor,
                  outlineColor: preset.outlineColor,
                  outlineEnabled: true,
                  shadowColor: preset.shadowColor,
                  backgroundColor: preset.backgroundColor,
                  glowEnabled: preset.glowEnabled ?? false,
                  glowColor: preset.glowColor ?? style.glowColor,
                  karaokeHighlightColor:
                    preset.karaokeHighlightColor ?? style.karaokeHighlightColor,
                })
              }
              className="flex items-center gap-2 rounded border border-[#233048] bg-[#0d1321] px-2 py-1.5 text-left transition-colors hover:border-[#38bdf8]"
            >
              <span
                aria-hidden="true"
                className="flex h-5 w-5 shrink-0 items-center justify-center rounded border text-[10px] font-bold"
                style={{
                  color: preset.fontColor,
                  backgroundColor: preset.backgroundColor,
                  borderColor: preset.outlineColor,
                }}
              >
                A
              </span>
              <span className="truncate text-[11px] font-medium text-[#cbd5e1]">
                {preset.name}
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* Save Combination as Custom Style */}
      <form
        onSubmit={handleSaveCustom}
        className="space-y-2 border-t border-[#1c283f] pt-3"
      >
        <label htmlFor="save-custom-style-name" className="block text-xs font-semibold text-[#eef3fb]">
          Guardar combinación como estilo personalizado
        </label>
        <div className="flex gap-1.5">
          <input
            id="save-custom-style-name"
            type="text"
            value={customStyleName}
            onChange={(e) => setCustomStyleName(e.target.value)}
            placeholder="Ej. Coro Neón"
            maxLength={36}
            className="min-w-0 flex-1 rounded border border-[#233048] bg-[#0d1321] px-2.5 py-1.5 text-xs text-[#eef3fb] placeholder:text-[#6b7d99] focus:border-[#38bdf8] focus:outline-none"
          />
          <button
            type="submit"
            disabled={!customStyleName.trim()}
            className="inline-flex h-8 items-center gap-1 rounded bg-[#8b5cf6] px-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#7c3aed] disabled:opacity-40 whitespace-nowrap"
          >
            <BookmarkPlus className="h-3.5 w-3.5" aria-hidden="true" />
            Guardar
          </button>
        </div>
      </form>
    </div>
  );
}
