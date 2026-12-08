import { Play, Square } from 'lucide-react';
import type {
  ContinuousEffectType,
  EntranceAnimationType,
  ExitAnimationType,
  SubtitleStyle,
} from '../../types/style';
import { SliderControl, ToggleSwitch } from './StyleControlPrimitives';

interface AnimationTabProps {
  style: SubtitleStyle;
  isPreviewingAnimation: boolean;
  canPreviewAnimation: boolean;
  onChange: (patch: Partial<SubtitleStyle>) => void;
  onTogglePreviewAnimation: () => void;
}

const ENTRANCE_OPTIONS: { value: EntranceAnimationType; label: string }[] = [
  { value: 'none', label: 'Sin animación de entrada' },
  { value: 'fade', label: 'Aparecer suavemente' },
  { value: 'slide-up', label: 'Deslizar desde abajo' },
  { value: 'slide-down', label: 'Deslizar desde arriba' },
  { value: 'slide-left', label: 'Deslizar desde izquierda' },
  { value: 'slide-right', label: 'Deslizar desde derecha' },
  { value: 'zoom-in', label: 'Zoom de entrada' },
  { value: 'bounce', label: 'Rebote' },
  { value: 'typewriter', label: 'Efecto máquina de escribir' },
  { value: 'pixel-in', label: 'Aparición pixelada' },
];

const EXIT_OPTIONS: { value: ExitAnimationType; label: string }[] = [
  { value: 'none', label: 'Sin animación de salida' },
  { value: 'fade', label: 'Desvanecer' },
  { value: 'slide-down', label: 'Deslizar hacia abajo' },
  { value: 'slide-up', label: 'Deslizar hacia arriba' },
  { value: 'zoom-out', label: 'Zoom de salida' },
  { value: 'pixel-out', label: 'Desaparecer pixelado' },
];

const CONTINUOUS_OPTIONS: { value: ContinuousEffectType; label: string }[] = [
  { value: 'none', label: 'Sin efecto continuo' },
  { value: 'pulse', label: 'Pulso suave' },
  { value: 'blink-glow', label: 'Brillo intermitente' },
  { value: 'vibrate', label: 'Vibración ligera' },
  { value: 'float', label: 'Flotación' },
  { value: 'rhythmic-bounce', label: 'Rebote rítmico' },
];

export function AnimationTab({
  style,
  isPreviewingAnimation,
  canPreviewAnimation,
  onChange,
  onTogglePreviewAnimation,
}: AnimationTabProps) {
  return (
    <div className="space-y-4">
      {/* Live Animation Preview Action */}
      <button
        type="button"
        onClick={onTogglePreviewAnimation}
        disabled={!canPreviewAnimation}
        title="Previsualizar la animación completa en el escenario"
        className={`inline-flex h-9 w-full items-center justify-center gap-2 rounded-md text-xs font-semibold transition-colors disabled:opacity-40 whitespace-nowrap ${
          isPreviewingAnimation
            ? 'border border-amber-400/50 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25'
            : 'bg-[#38bdf8] text-[#05121d] hover:bg-[#7dd3fc]'
        }`}
      >
        {isPreviewingAnimation ? (
          <>
            <Square className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
            Detener vista previa
          </>
        ) : (
          <>
            <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
            Previsualizar animación
          </>
        )}
      </button>

      {/* Animation Selectors */}
      <div className="space-y-3">
        <div className="space-y-1">
          <label htmlFor="anim-entrance" className="block text-xs font-semibold text-[#eef3fb]">
            Animación de entrada
          </label>
          <select
            id="anim-entrance"
            value={style.entranceAnimation}
            onChange={(e) =>
              onChange({ entranceAnimation: e.target.value as EntranceAnimationType })
            }
            className="w-full rounded border border-[#233048] bg-[#0d1321] px-2.5 py-2 text-xs text-[#eef3fb] focus:border-[#38bdf8] focus:outline-none"
          >
            {ENTRANCE_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1">
          <label htmlFor="anim-exit" className="block text-xs font-semibold text-[#eef3fb]">
            Animación de salida
          </label>
          <select
            id="anim-exit"
            value={style.exitAnimation}
            onChange={(e) => onChange({ exitAnimation: e.target.value as ExitAnimationType })}
            className="w-full rounded border border-[#233048] bg-[#0d1321] px-2.5 py-2 text-xs text-[#eef3fb] focus:border-[#38bdf8] focus:outline-none"
          >
            {EXIT_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1">
          <label htmlFor="anim-continuous" className="block text-xs font-semibold text-[#eef3fb]">
            Efecto continuo
          </label>
          <select
            id="anim-continuous"
            value={style.continuousEffect}
            onChange={(e) =>
              onChange({ continuousEffect: e.target.value as ContinuousEffectType })
            }
            className="w-full rounded border border-[#233048] bg-[#0d1321] px-2.5 py-2 text-xs text-[#eef3fb] focus:border-[#38bdf8] focus:outline-none"
          >
            {CONTINUOUS_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Timing & Intensity Parameters */}
      <div className="space-y-3 border-t border-[#1c283f] pt-3">
        <SliderControl
          id="anim-enter-dur"
          label="Duración de entrada"
          value={style.entranceDurationMs}
          min={100}
          max={1500}
          step={50}
          unit="ms"
          onChange={(entranceDurationMs) => onChange({ entranceDurationMs })}
        />

        <SliderControl
          id="anim-exit-dur"
          label="Duración de salida"
          value={style.exitDurationMs}
          min={100}
          max={1500}
          step={50}
          unit="ms"
          onChange={(exitDurationMs) => onChange({ exitDurationMs })}
        />

        <SliderControl
          id="anim-intensity"
          label="Intensidad"
          value={style.animationIntensity}
          min={0.3}
          max={2}
          step={0.1}
          unit="x"
          onChange={(animationIntensity) => onChange({ animationIntensity })}
        />

        <SliderControl
          id="anim-speed"
          label="Velocidad"
          value={style.animationSpeed}
          min={0.5}
          max={2.5}
          step={0.1}
          unit="x"
          onChange={(animationSpeed) => onChange({ animationSpeed })}
        />

        <SliderControl
          id="anim-delay"
          label="Retardo inicial"
          value={style.animationDelayMs}
          min={0}
          max={1000}
          step={50}
          unit="ms"
          onChange={(animationDelayMs) => onChange({ animationDelayMs })}
        />

        <ToggleSwitch
          id="anim-repeat"
          label="Repetir efecto continuo"
          checked={style.animationRepeat}
          onChange={(animationRepeat) => onChange({ animationRepeat })}
        />
      </div>
    </div>
  );
}
