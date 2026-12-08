import { Star } from 'lucide-react';

interface SliderControlProps {
  id: string;
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  onChange: (value: number) => void;
}

export function SliderControl({
  id,
  label,
  value,
  min,
  max,
  step = 1,
  unit = '',
  onChange,
}: SliderControlProps) {
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-xs">
        <label htmlFor={id} className="font-medium text-[#cbd5e1]">
          {label}
        </label>
        <span className="font-mono-tabular text-[11px] text-[#9fb0cb]">
          {Number.isInteger(step) ? Math.round(value) : value.toFixed(step < 0.1 ? 2 : 1)}
          {unit}
        </span>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number.parseFloat(e.target.value))}
        className="studio-range w-full"
      />
    </div>
  );
}

interface ColorInputControlProps {
  id: string;
  label: string;
  value: string;
  onChange: (hex: string) => void;
  isFavorite?: boolean;
  onToggleFavorite?: (hex: string) => void;
}

export function ColorInputControl({
  id,
  label,
  value,
  onChange,
  isFavorite,
  onToggleFavorite,
}: ColorInputControlProps) {
  const safeHex = /^#[0-9a-fA-F]{6}$/.test(value) ? value : '#ffffff';

  return (
    <div className="flex items-center justify-between gap-2">
      <label htmlFor={`${id}-hex`} className="text-xs font-medium text-[#cbd5e1]">
        {label}
      </label>
      <div className="flex items-center gap-1.5">
        <input
          id={`${id}-picker`}
          type="color"
          aria-label={`Selector visual de ${label}`}
          value={safeHex}
          onChange={(e) => onChange(e.target.value)}
          className="h-7 w-7 shrink-0 cursor-pointer rounded border border-[#324464] bg-[#0d1321] p-0.5"
        />
        <input
          id={`${id}-hex`}
          type="text"
          value={value}
          onChange={(e) => {
            const next = e.target.value;
            if (/^#?[0-9a-fA-F]{0,6}$/.test(next)) {
              onChange(next.startsWith('#') ? next : `#${next}`);
            }
          }}
          maxLength={7}
          className="w-20 rounded border border-[#233048] bg-[#0d1321] px-2 py-1 font-mono-tabular text-xs text-[#eef3fb] focus:border-[#38bdf8] focus:outline-none"
        />
        {onToggleFavorite && (
          <button
            type="button"
            onClick={() => onToggleFavorite(safeHex)}
            title={isFavorite ? 'Quitar de favoritos' : 'Guardar en colores favoritos'}
            aria-label={isFavorite ? `Quitar ${safeHex} de favoritos` : `Guardar ${safeHex} en favoritos`}
            className={`inline-flex h-7 w-7 items-center justify-center rounded border transition-colors ${
              isFavorite
                ? 'border-amber-400/50 bg-amber-400/15 text-amber-300'
                : 'border-[#233048] bg-[#0d1321] text-[#6b7d99] hover:text-amber-300'
            }`}
          >
            <Star className={`h-3.5 w-3.5 ${isFavorite ? 'fill-current' : ''}`} aria-hidden="true" />
          </button>
        )}
      </div>
    </div>
  );
}

interface ToggleSwitchProps {
  id: string;
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}

export function ToggleSwitch({ id, label, checked, onChange }: ToggleSwitchProps) {
  return (
    <label htmlFor={id} className="flex cursor-pointer items-center justify-between gap-2">
      <span className="text-xs font-semibold text-[#eef3fb]">{label}</span>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors focus-visible:outline-2 focus-visible:outline-[#38bdf8] ${
          checked
            ? 'border-[#22c55e] bg-[#22c55e]/30'
            : 'border-[#324464] bg-[#0d1321]'
        }`}
      >
        <span
          className={`inline-block h-3.5 w-3.5 rounded-full transition-transform ${
            checked ? 'translate-x-4 bg-[#4ade80]' : 'translate-x-0.5 bg-[#6b7d99]'
          }`}
        />
      </button>
    </label>
  );
}
