import { useRef } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Bold,
  CheckCheck,
  Italic,
  RotateCcw,
  Trash2,
  Upload,
} from 'lucide-react';
import { BUILT_IN_FONTS } from '../../services/subtitleStyleService';
import type { CustomFontRecord, SubtitleStyle } from '../../types/style';
import { SliderControl } from './StyleControlPrimitives';

interface TextTabProps {
  style: SubtitleStyle;
  customFonts: CustomFontRecord[];
  onChange: (patch: Partial<SubtitleStyle>) => void;
  onResetTypography: () => void;
  onApplyToAll: () => void;
  onImportFontFile: (file: File) => void;
  onRemoveCustomFont: (id: string) => void;
}

export function TextTab({
  style,
  customFonts,
  onChange,
  onResetTypography,
  onApplyToAll,
  onImportFontFile,
  onRemoveCustomFont,
}: TextTabProps) {
  const fontInputRef = useRef<HTMLInputElement | null>(null);

  const handleFontFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      onImportFontFile(file);
    }
    event.target.value = '';
  };

  return (
    <div className="space-y-4">
      {/* Font Selector with live font preview */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <label htmlFor="style-font-family" className="text-xs font-semibold text-[#eef3fb]">
            Tipografía
          </label>
          <button
            type="button"
            onClick={() => fontInputRef.current?.click()}
            title="Importar fuente local (.ttf, .otf, .woff2)"
            className="inline-flex items-center gap-1 rounded border border-[#324464] bg-[#172033] px-2 py-1 text-[11px] font-medium text-[#38bdf8] transition-colors hover:border-[#38bdf8] whitespace-nowrap"
          >
            <Upload className="h-3 w-3" aria-hidden="true" />
            Importar fuente
          </button>
          <input
            ref={fontInputRef}
            data-testid="custom-font-input"
            type="file"
            accept=".ttf,.otf,.woff2"
            onChange={handleFontFileChange}
            className="sr-only"
            aria-label="Importar archivo de fuente TTF, OTF o WOFF2"
          />
        </div>

        <select
          id="style-font-family"
          aria-label="Selector de fuente"
          value={style.fontFamily}
          onChange={(e) => onChange({ fontFamily: e.target.value })}
          className="w-full rounded border border-[#233048] bg-[#0d1321] px-2.5 py-2 text-xs text-[#eef3fb] focus:border-[#38bdf8] focus:outline-none"
        >
          <optgroup label="Pixel Art y Retro">
            {BUILT_IN_FONTS.filter((f) => f.category === 'pixel').map((font) => (
              <option key={font.id} value={font.cssFamily}>
                {font.label}
              </option>
            ))}
          </optgroup>
          <optgroup label="Modernas y Display">
            {BUILT_IN_FONTS.filter((f) => f.category === 'sans' || f.category === 'display').map(
              (font) => (
                <option key={font.id} value={font.cssFamily}>
                  {font.label}
                </option>
              ),
            )}
          </optgroup>
          <optgroup label="Monoespaciadas">
            {BUILT_IN_FONTS.filter((f) => f.category === 'mono').map((font) => (
              <option key={font.id} value={font.cssFamily}>
                {font.label}
              </option>
            ))}
          </optgroup>
          {customFonts.length > 0 && (
            <optgroup label="Fuentes importadas">
              {customFonts.map((font) => (
                <option key={font.id} value={font.cssFamily}>
                  {font.name} ({font.format.toUpperCase()})
                </option>
              ))}
            </optgroup>
          )}
        </select>

        {/* Live Font Name Preview Box */}
        <div className="rounded border border-[#233048] bg-[#0a0e17] px-3 py-2 text-center">
          <p
            style={{
              fontFamily: style.fontFamily,
              fontWeight: style.bold ? Math.max(700, style.fontWeight) : style.fontWeight,
              fontStyle: style.italic ? 'italic' : 'normal',
              textTransform: style.textTransform,
            }}
            className="truncate text-sm text-[#eef3fb]"
          >
            Aa Bb Cc · Música 16-Bit ¡Ñ!
          </p>
        </div>

        {/* Custom Fonts List */}
        {customFonts.length > 0 && (
          <ul className="space-y-1">
            {customFonts.map((font) => (
              <li
                key={font.id}
                className="flex items-center justify-between rounded border border-[#233048] bg-[#0d1321] px-2.5 py-1 text-[11px]"
              >
                <span className="truncate text-[#cbd5e1]">
                  {font.name} · {font.format.toUpperCase()}
                </span>
                <button
                  type="button"
                  onClick={() => onRemoveCustomFont(font.id)}
                  aria-label={`Eliminar fuente ${font.name}`}
                  className="text-[#9fb0cb] hover:text-red-400"
                >
                  <Trash2 className="h-3 w-3" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Size & Weight */}
      <div className="space-y-3 border-t border-[#1c283f] pt-3">
        <SliderControl
          id="style-font-size"
          label="Tamaño de fuente"
          value={style.fontSize}
          min={14}
          max={72}
          step={1}
          unit="px"
          onChange={(fontSize) => onChange({ fontSize })}
        />

        <div className="flex items-center justify-between gap-2">
          <label htmlFor="style-font-weight" className="text-xs font-medium text-[#cbd5e1]">
            Grosor
          </label>
          <select
            id="style-font-weight"
            value={style.fontWeight}
            onChange={(e) => onChange({ fontWeight: Number.parseInt(e.target.value, 10) })}
            className="rounded border border-[#233048] bg-[#0d1321] px-2.5 py-1 font-mono-tabular text-xs text-[#eef3fb] focus:border-[#38bdf8] focus:outline-none"
          >
            <option value={400}>400 Regular</option>
            <option value={600}>600 SemiBold</option>
            <option value={700}>700 Bold</option>
            <option value={800}>800 ExtraBold</option>
            <option value={900}>900 Black</option>
          </select>
        </div>

        {/* Format Buttons: Bold, Italic, Case, Alignment */}
        <div className="grid grid-cols-2 gap-2">
          <div className="flex items-center gap-1 rounded border border-[#233048] bg-[#0d1321] p-1">
            <button
              type="button"
              onClick={() => onChange({ bold: !style.bold })}
              aria-pressed={style.bold}
              title="Negrita"
              aria-label="Negrita"
              className={`flex h-7 flex-1 items-center justify-center rounded text-xs font-semibold transition-colors ${
                style.bold ? 'bg-[#1e2c45] text-[#4ade80]' : 'text-[#9fb0cb] hover:text-white'
              }`}
            >
              <Bold className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => onChange({ italic: !style.italic })}
              aria-pressed={style.italic}
              title="Cursiva"
              aria-label="Cursiva"
              className={`flex h-7 flex-1 items-center justify-center rounded text-xs transition-colors ${
                style.italic ? 'bg-[#1e2c45] text-[#4ade80]' : 'text-[#9fb0cb] hover:text-white'
              }`}
            >
              <Italic className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() =>
                onChange({
                  textTransform: style.textTransform === 'uppercase' ? 'none' : 'uppercase',
                })
              }
              aria-pressed={style.textTransform === 'uppercase'}
              title="Mayúsculas"
              className={`flex h-7 flex-1 items-center justify-center rounded font-mono-tabular text-[11px] font-semibold transition-colors ${
                style.textTransform === 'uppercase'
                  ? 'bg-[#1e2c45] text-[#38bdf8]'
                  : 'text-[#9fb0cb] hover:text-white'
              }`}
            >
              AA
            </button>
            <button
              type="button"
              onClick={() =>
                onChange({
                  textTransform: style.textTransform === 'lowercase' ? 'none' : 'lowercase',
                })
              }
              aria-pressed={style.textTransform === 'lowercase'}
              title="Minúsculas"
              className={`flex h-7 flex-1 items-center justify-center rounded font-mono-tabular text-[11px] font-semibold transition-colors ${
                style.textTransform === 'lowercase'
                  ? 'bg-[#1e2c45] text-[#38bdf8]'
                  : 'text-[#9fb0cb] hover:text-white'
              }`}
            >
              aa
            </button>
          </div>

          <div
            role="group"
            aria-label="Alineación horizontal del texto"
            className="flex items-center gap-1 rounded border border-[#233048] bg-[#0d1321] p-1"
          >
            <button
              type="button"
              onClick={() => onChange({ alignment: 'left' })}
              aria-pressed={style.alignment === 'left'}
              aria-label="Alinear a la izquierda"
              title="Alinear a la izquierda"
              className={`flex h-7 flex-1 items-center justify-center rounded transition-colors ${
                style.alignment === 'left'
                  ? 'bg-[#1e2c45] text-[#38bdf8]'
                  : 'text-[#9fb0cb] hover:text-white'
              }`}
            >
              <AlignLeft className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => onChange({ alignment: 'center' })}
              aria-pressed={style.alignment === 'center'}
              aria-label="Centrar texto"
              title="Centrar texto"
              className={`flex h-7 flex-1 items-center justify-center rounded transition-colors ${
                style.alignment === 'center'
                  ? 'bg-[#1e2c45] text-[#38bdf8]'
                  : 'text-[#9fb0cb] hover:text-white'
              }`}
            >
              <AlignCenter className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => onChange({ alignment: 'right' })}
              aria-pressed={style.alignment === 'right'}
              aria-label="Alinear a la derecha"
              title="Alinear a la derecha"
              className={`flex h-7 flex-1 items-center justify-center rounded transition-colors ${
                style.alignment === 'right'
                  ? 'bg-[#1e2c45] text-[#38bdf8]'
                  : 'text-[#9fb0cb] hover:text-white'
              }`}
            >
              <AlignRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>

      {/* Spacing & Line Height */}
      <div className="space-y-3 border-t border-[#1c283f] pt-3">
        <SliderControl
          id="style-letter-spacing"
          label="Espaciado entre letras"
          value={style.letterSpacing}
          min={-2}
          max={12}
          step={0.5}
          unit="px"
          onChange={(letterSpacing) => onChange({ letterSpacing })}
        />

        <SliderControl
          id="style-line-height"
          label="Altura de línea"
          value={style.lineHeight}
          min={0.9}
          max={2.2}
          step={0.05}
          onChange={(lineHeight) => onChange({ lineHeight })}
        />
      </div>

      {/* Actions: Reset Typography & Apply to All */}
      <div className="flex flex-wrap items-center gap-2 border-t border-[#1c283f] pt-3">
        <button
          type="button"
          onClick={onResetTypography}
          className="inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded border border-[#324464] bg-[#172033] px-2.5 text-xs font-medium text-[#e6edf7] transition-colors hover:bg-[#1f2c44] whitespace-nowrap"
        >
          <RotateCcw className="h-3.5 w-3.5 text-[#9fb0cb]" aria-hidden="true" />
          Restablecer tipografía
        </button>

        <button
          type="button"
          onClick={onApplyToAll}
          title="Aplicar este estilo a todos los subtítulos del proyecto"
          className="inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded bg-[#22c55e]/20 border border-[#22c55e]/45 px-2.5 text-xs font-semibold text-[#4ade80] transition-colors hover:bg-[#22c55e]/30 whitespace-nowrap"
        >
          <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
          Aplicar a todos
        </button>
      </div>
    </div>
  );
}
