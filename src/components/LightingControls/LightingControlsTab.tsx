import { Moon, RotateCcw, Sun, Sunset } from 'lucide-react';
import {
  LIGHTING_TRANSITION_LABELS_ES,
  type LightingSettings,
  type LightingTransitionType,
  type LightingVariantId,
  type LightingVariantOption,
} from '../../types/lighting';
import { ColorInputControl, SliderControl } from '../StyleInspector/StyleControlPrimitives';

interface LightingControlsTabProps {
  lighting: LightingSettings;
  variants: LightingVariantOption[];
  onSelectVariant: (variant: LightingVariantId) => void;
  onUpdateLighting: (patch: Partial<LightingSettings>) => void;
  onResetLighting: () => void;
}

const TRANSITION_TYPES: LightingTransitionType[] = [
  'fade',
  'instant',
  'color-fade',
  'luminous',
];

export function LightingControlsTab({
  lighting,
  variants,
  onSelectVariant,
  onUpdateLighting,
  onResetLighting,
}: LightingControlsTabProps) {
  const effectiveVariants: LightingVariantOption[] =
    variants.length > 0
      ? variants
      : [
          { id: 'day', label: 'Día', group: 'day', hasDedicatedArt: false },
          { id: 'sunset', label: 'Atardecer', group: 'sunset', hasDedicatedArt: false },
          { id: 'night', label: 'Noche', group: 'night', hasDedicatedArt: false },
        ];

  // Quick 3-pillar helper buttons (Día / Atardecer / Noche) mapping to matching scenario variant
  const pickPillarVariant = (group: 'day' | 'sunset' | 'night') => {
    const match = effectiveVariants.find((v) => v.group === group);
    onSelectVariant(match?.id ?? group);
  };

  return (
    <div className="space-y-3.5" data-testid="lighting-controls-tab">
      {/* Quick Visual Pillar Selector (Día / Atardecer / Noche) */}
      <div className="space-y-1.5">
        <span className="text-xs font-semibold text-[#eef3fb]">Iluminación rápida</span>
        <div className="grid grid-cols-3 gap-1.5">
          {(
            [
              { group: 'day', label: 'Día', Icon: Sun },
              { group: 'sunset', label: 'Atardecer', Icon: Sunset },
              { group: 'night', label: 'Noche', Icon: Moon },
            ] as const
          ).map(({ group, label, Icon }) => {
            const activeGroup =
              effectiveVariants.find((v) => v.id === lighting.variant)?.group ?? 'day';
            const isActive = activeGroup === group;
            return (
              <button
                key={group}
                type="button"
                onClick={() => pickPillarVariant(group)}
                aria-pressed={isActive}
                data-testid={`lighting-pillar-${group}`}
                className={`flex items-center justify-center gap-1 rounded border py-1.5 text-[11px] font-medium transition-colors ${
                  isActive
                    ? 'border-[#38bdf8] bg-[#0c2438] text-[#7dd3fc]'
                    : 'border-[#233048] bg-[#0d1321] text-[#9fb0cb] hover:text-[#eef3fb]'
                }`}
              >
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Scenario-specific variants */}
      <div className="space-y-1.5">
        <span className="text-[11px] font-medium text-[#9fb0cb]">
          Variantes del escenario
        </span>
        <div className="grid grid-cols-2 gap-1.5">
          {effectiveVariants.map((v) => (
            <button
              key={v.id}
              type="button"
              onClick={() => onSelectVariant(v.id)}
              aria-pressed={lighting.variant === v.id}
              data-testid={`lighting-variant-${v.id}`}
              className={`rounded border px-2 py-1 text-[11px] font-medium transition-colors ${
                lighting.variant === v.id
                  ? 'border-[#22c55e] bg-[#0f2419] text-[#4ade80]'
                  : 'border-[#233048] bg-[#0d1321] text-[#cbd5e1] hover:border-[#324464]'
              }`}
            >
              {v.label}
            </button>
          ))}
        </div>
      </div>

      {/* Variant Transition Config */}
      <div className="space-y-2 border-t border-[#1c283f] pt-2.5">
        <div className="grid grid-cols-2 gap-2">
          <label className="space-y-1 text-[11px]">
            <span className="text-[#9fb0cb]">Transición</span>
            <select
              value={lighting.transitionType}
              onChange={(e) =>
                onUpdateLighting({ transitionType: e.target.value as LightingTransitionType })
              }
              className="w-full rounded border border-[#233048] bg-[#0a0e17] px-2 py-1 text-xs text-[#eef3fb]"
            >
              {TRANSITION_TYPES.map((tt) => (
                <option key={tt} value={tt}>
                  {LIGHTING_TRANSITION_LABELS_ES[tt]}
                </option>
              ))}
            </select>
          </label>
          <SliderControl
            id="lighting-trans-dur"
            label="Duración"
            value={lighting.transitionDurationMs}
            min={150}
            max={2000}
            step={50}
            unit="ms"
            onChange={(transitionDurationMs) => onUpdateLighting({ transitionDurationMs })}
          />
        </div>
      </div>

      {/* Fine Lighting Sliders */}
      <div className="space-y-2.5 border-t border-[#1c283f] pt-2.5">
        <SliderControl
          id="light-intensity"
          label="Intensidad de iluminación"
          value={lighting.intensity}
          min={0.3}
          max={1.8}
          step={0.05}
          unit="x"
          onChange={(intensity) => onUpdateLighting({ intensity })}
        />
        <SliderControl
          id="light-brightness"
          label="Brillo"
          value={lighting.brightness}
          min={0.4}
          max={1.7}
          step={0.05}
          unit="x"
          onChange={(brightness) => onUpdateLighting({ brightness })}
        />
        <SliderControl
          id="light-contrast"
          label="Contraste"
          value={lighting.contrast}
          min={0.5}
          max={1.7}
          step={0.05}
          unit="x"
          onChange={(contrast) => onUpdateLighting({ contrast })}
        />
        <SliderControl
          id="light-saturation"
          label="Saturación"
          value={lighting.saturation}
          min={0}
          max={2}
          step={0.05}
          unit="x"
          onChange={(saturation) => onUpdateLighting({ saturation })}
        />
        <SliderControl
          id="light-temperature"
          label="Temperatura de color"
          value={lighting.temperature}
          min={-100}
          max={100}
          step={5}
          onChange={(temperature) => onUpdateLighting({ temperature })}
        />
        <SliderControl
          id="light-darkening"
          label="Oscurecimiento"
          value={Math.round(lighting.darkening * 100)}
          min={0}
          max={80}
          step={2}
          unit="%"
          onChange={(pct) => onUpdateLighting({ darkening: pct / 100 })}
        />
        <ColorInputControl
          id="light-ambient-tint"
          label="Tinte ambiental"
          value={lighting.ambientTintColor}
          onChange={(ambientTintColor) => onUpdateLighting({ ambientTintColor })}
        />
        <SliderControl
          id="light-tint-opacity"
          label="Intensidad del tinte"
          value={Math.round(lighting.ambientTintOpacity * 100)}
          min={0}
          max={65}
          step={1}
          unit="%"
          onChange={(pct) => onUpdateLighting({ ambientTintOpacity: pct / 100 })}
        />
      </div>

      <button
        type="button"
        onClick={onResetLighting}
        className="inline-flex w-full items-center justify-center gap-1.5 rounded border border-[#233048] bg-[#0d1321] py-1.5 text-xs font-medium text-[#cbd5e1] hover:border-[#324464]"
      >
        <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
        Restablecer iluminación
      </button>
    </div>
  );
}
