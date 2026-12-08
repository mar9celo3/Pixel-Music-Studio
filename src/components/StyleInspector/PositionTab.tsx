import {
  AlignCenter,
  AlignHorizontalJustifyCenter,
  AlignLeft,
  AlignRight,
  AlignVerticalJustifyCenter,
  ArrowDownToLine,
  ArrowUpToLine,
  Move,
} from 'lucide-react';
import { clampSubtitlePosition } from '../../services/subtitleStyleService';
import type { SubtitleStyle } from '../../types/style';
import { SliderControl, ToggleSwitch } from './StyleControlPrimitives';

interface PositionTabProps {
  style: SubtitleStyle;
  onChange: (patch: Partial<SubtitleStyle>) => void;
}

export function PositionTab({ style, onChange }: PositionTabProps) {
  const applyCoords = (x: number, y: number) => {
    const clamped = clampSubtitlePosition(x, y, style.safeMarginEnabled);
    onChange(clamped);
  };

  return (
    <div className="space-y-4">
      <div className="flex items-start gap-2 rounded border border-[#233048] bg-[#0a0e17] p-2.5 text-[11px] leading-relaxed text-[#9fb0cb]">
        <Move className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#38bdf8]" aria-hidden="true" />
        <p>
          Arrastra el subtítulo directamente en el escenario con el mouse o pantalla táctil, o
          ajusta sus coordenadas relativas (%) aquí abajo.
        </p>
      </div>

      {/* Numeric & Slider Coordinates */}
      <div className="space-y-3">
        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label htmlFor="pos-x-num" className="mb-1 block text-xs font-medium text-[#cbd5e1]">
              Posición X (%)
            </label>
            <input
              id="pos-x-num"
              type="number"
              min={style.safeMarginEnabled ? 10 : 4}
              max={style.safeMarginEnabled ? 90 : 96}
              step={0.5}
              value={style.positionX}
              onChange={(e) => {
                const val = Number.parseFloat(e.target.value);
                if (Number.isFinite(val)) applyCoords(val, style.positionY);
              }}
              className="w-full rounded border border-[#233048] bg-[#0d1321] px-2.5 py-1.5 font-mono-tabular text-xs text-[#eef3fb] focus:border-[#38bdf8] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="pos-y-num" className="mb-1 block text-xs font-medium text-[#cbd5e1]">
              Posición Y (%)
            </label>
            <input
              id="pos-y-num"
              type="number"
              min={style.safeMarginEnabled ? 10 : 4}
              max={style.safeMarginEnabled ? 90 : 96}
              step={0.5}
              value={style.positionY}
              onChange={(e) => {
                const val = Number.parseFloat(e.target.value);
                if (Number.isFinite(val)) applyCoords(style.positionX, val);
              }}
              className="w-full rounded border border-[#233048] bg-[#0d1321] px-2.5 py-1.5 font-mono-tabular text-xs text-[#eef3fb] focus:border-[#38bdf8] focus:outline-none"
            />
          </div>
        </div>

        <SliderControl
          id="pos-x-slider"
          label="Desplazamiento horizontal (X)"
          value={style.positionX}
          min={style.safeMarginEnabled ? 10 : 4}
          max={style.safeMarginEnabled ? 90 : 96}
          step={0.5}
          unit="%"
          onChange={(x) => applyCoords(x, style.positionY)}
        />

        <SliderControl
          id="pos-y-slider"
          label="Desplazamiento vertical (Y)"
          value={style.positionY}
          min={style.safeMarginEnabled ? 10 : 4}
          max={style.safeMarginEnabled ? 90 : 96}
          step={0.5}
          unit="%"
          onChange={(y) => applyCoords(style.positionX, y)}
        />

        <SliderControl
          id="pos-scale-slider"
          label="Escala"
          value={Math.round(style.scale * 100)}
          min={50}
          max={200}
          step={5}
          unit="%"
          onChange={(pct) => onChange({ scale: pct / 100 })}
        />
      </div>

      {/* Quick Alignment Actions */}
      <div className="space-y-2 border-t border-[#1c283f] pt-3">
        <p className="text-xs font-semibold text-[#eef3fb]">Alineación rápida</p>
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() => applyCoords(50, style.positionY)}
            className="inline-flex h-8 items-center justify-center gap-1.5 rounded border border-[#233048] bg-[#0d1321] px-2 text-xs font-medium text-[#cbd5e1] transition-colors hover:border-[#38bdf8] hover:text-white whitespace-nowrap"
          >
            <AlignHorizontalJustifyCenter className="h-3.5 w-3.5 text-[#38bdf8]" aria-hidden="true" />
            Centrar horizontal
          </button>

          <button
            type="button"
            onClick={() => applyCoords(style.positionX, 50)}
            className="inline-flex h-8 items-center justify-center gap-1.5 rounded border border-[#233048] bg-[#0d1321] px-2 text-xs font-medium text-[#cbd5e1] transition-colors hover:border-[#38bdf8] hover:text-white whitespace-nowrap"
          >
            <AlignVerticalJustifyCenter className="h-3.5 w-3.5 text-[#38bdf8]" aria-hidden="true" />
            Centrar vertical
          </button>

          <button
            type="button"
            onClick={() => applyCoords(style.positionX, style.safeMarginEnabled ? 14 : 10)}
            className="inline-flex h-8 items-center justify-center gap-1.5 rounded border border-[#233048] bg-[#0d1321] px-2 text-xs font-medium text-[#cbd5e1] transition-colors hover:border-[#38bdf8] hover:text-white whitespace-nowrap"
          >
            <ArrowUpToLine className="h-3.5 w-3.5 text-[#8b5cf6]" aria-hidden="true" />
            Alinear arriba
          </button>

          <button
            type="button"
            onClick={() => applyCoords(style.positionX, style.safeMarginEnabled ? 86 : 90)}
            className="inline-flex h-8 items-center justify-center gap-1.5 rounded border border-[#233048] bg-[#0d1321] px-2 text-xs font-medium text-[#cbd5e1] transition-colors hover:border-[#38bdf8] hover:text-white whitespace-nowrap"
          >
            <ArrowDownToLine className="h-3.5 w-3.5 text-[#8b5cf6]" aria-hidden="true" />
            Alinear abajo
          </button>
        </div>
      </div>

      {/* Text alignment & Safe Margins */}
      <div className="space-y-3 border-t border-[#1c283f] pt-3">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-[#cbd5e1]">Alineación del texto</span>
          <div className="flex items-center gap-1 rounded border border-[#233048] bg-[#0d1321] p-0.5">
            <button
              type="button"
              onClick={() => onChange({ alignment: 'left' })}
              aria-label="Alinear texto a la izquierda"
              className={`rounded p-1.5 ${
                style.alignment === 'left' ? 'bg-[#1e2c45] text-[#38bdf8]' : 'text-[#9fb0cb]'
              }`}
            >
              <AlignLeft className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => onChange({ alignment: 'center' })}
              aria-label="Centrar texto"
              className={`rounded p-1.5 ${
                style.alignment === 'center' ? 'bg-[#1e2c45] text-[#38bdf8]' : 'text-[#9fb0cb]'
              }`}
            >
              <AlignCenter className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => onChange({ alignment: 'right' })}
              aria-label="Alinear texto a la derecha"
              className={`rounded p-1.5 ${
                style.alignment === 'right' ? 'bg-[#1e2c45] text-[#38bdf8]' : 'text-[#9fb0cb]'
              }`}
            >
              <AlignRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>

        <ToggleSwitch
          id="toggle-safe-margins"
          label="Aplicar márgenes de seguridad (10%)"
          checked={style.safeMarginEnabled}
          onChange={(safeMarginEnabled) => {
            const clamped = clampSubtitlePosition(
              style.positionX,
              style.positionY,
              safeMarginEnabled,
            );
            onChange({ safeMarginEnabled, ...clamped });
          }}
        />
      </div>
    </div>
  );
}
