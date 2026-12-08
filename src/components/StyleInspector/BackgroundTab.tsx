import type { BackgroundStyleMode, SubtitleStyle } from '../../types/style';
import { ColorInputControl, SliderControl, ToggleSwitch } from './StyleControlPrimitives';

interface BackgroundTabProps {
  style: SubtitleStyle;
  onChange: (patch: Partial<SubtitleStyle>) => void;
}

const BACKGROUND_MODES: { value: BackgroundStyleMode; label: string }[] = [
  { value: 'none', label: 'Sin fondo' },
  { value: 'black', label: 'Negro' },
  { value: 'translucent', label: 'Semitransp.' },
  { value: 'custom', label: 'Personalizado' },
  { value: 'rounded', label: 'Redondeado' },
  { value: 'box', label: 'Rectangular' },
  { value: 'pixel', label: 'Caja Pixel Art' },
];

export function BackgroundTab({ style, onChange }: BackgroundTabProps) {
  const hasBackground = style.backgroundMode !== 'none';

  return (
    <div className="space-y-4">
      {/* Background Mode Grid */}
      <div className="space-y-2">
        <p className="text-xs font-semibold text-[#eef3fb]">Estilo de fondo</p>
        <div className="grid grid-cols-2 gap-1.5">
          {BACKGROUND_MODES.map((mode) => (
            <button
              key={mode.value}
              type="button"
              onClick={() => onChange({ backgroundMode: mode.value })}
              aria-pressed={style.backgroundMode === mode.value}
              className={`rounded border px-2.5 py-1.5 text-left text-xs font-medium transition-colors ${
                style.backgroundMode === mode.value
                  ? 'border-[#38bdf8] bg-[#132138] text-[#eef3fb]'
                  : 'border-[#233048] bg-[#0d1321] text-[#9fb0cb] hover:border-[#324464] hover:text-[#eef3fb]'
              }`}
            >
              {mode.label}
            </button>
          ))}
        </div>
      </div>

      {/* Controls when a background mode is active */}
      {hasBackground && (
        <div className="space-y-3 border-t border-[#1c283f] pt-3">
          {style.backgroundMode !== 'black' && (
            <ColorInputControl
              id="bg-custom-color"
              label="Color de fondo"
              value={style.backgroundColor}
              onChange={(backgroundColor) => onChange({ backgroundColor })}
            />
          )}

          <SliderControl
            id="bg-opacity"
            label="Opacidad"
            value={Math.round(style.backgroundOpacity * 100)}
            min={10}
            max={100}
            step={5}
            unit="%"
            onChange={(pct) => onChange({ backgroundOpacity: pct / 100 })}
          />

          {style.backgroundMode !== 'box' && style.backgroundMode !== 'pixel' && (
            <SliderControl
              id="bg-radius"
              label="Radio de esquinas"
              value={style.backgroundRadius}
              min={0}
              max={32}
              step={1}
              unit="px"
              onChange={(backgroundRadius) => onChange({ backgroundRadius })}
            />
          )}

          <div className="grid grid-cols-2 gap-3">
            <SliderControl
              id="bg-pad-x"
              label="Relleno horiz."
              value={style.backgroundPaddingX}
              min={4}
              max={48}
              step={2}
              unit="px"
              onChange={(backgroundPaddingX) => onChange({ backgroundPaddingX })}
            />
            <SliderControl
              id="bg-pad-y"
              label="Relleno vert."
              value={style.backgroundPaddingY}
              min={2}
              max={32}
              step={2}
              unit="px"
              onChange={(backgroundPaddingY) => onChange({ backgroundPaddingY })}
            />
          </div>

          <div className="space-y-2.5 border-t border-[#1c283f] pt-3">
            <ToggleSwitch
              id="bg-auto-width"
              label="Ajustar ancho al texto"
              checked={style.backgroundAutoWidth}
              onChange={(backgroundAutoWidth) => onChange({ backgroundAutoWidth })}
            />

            {!style.backgroundAutoWidth && (
              <SliderControl
                id="bg-custom-width"
                label="Ancho personalizado"
                value={style.backgroundCustomWidth}
                min={20}
                max={100}
                step={2}
                unit="%"
                onChange={(backgroundCustomWidth) => onChange({ backgroundCustomWidth })}
              />
            )}
          </div>
        </div>
      )}
    </div>
  );
}
