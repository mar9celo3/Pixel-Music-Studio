import { Info, RotateCcw } from 'lucide-react';
import { resolveWordTimings } from '../../services/karaokeEngine';
import type {
  KaraokeDirection,
  KaraokeMode,
  KaraokeTransition,
  SubtitleStyle,
  WordTiming,
} from '../../types/style';
import type { SubtitleBlock } from '../../types/subtitle';
import { ColorInputControl, SliderControl } from './StyleControlPrimitives';

interface KaraokeTabProps {
  style: SubtitleStyle;
  targetBlock: SubtitleBlock | null;
  onChange: (patch: Partial<SubtitleStyle>) => void;
  onUpdateWordTimings: (blockId: string, timings: WordTiming[] | undefined) => void;
}

const KARAOKE_MODES: { value: KaraokeMode; label: string; hint: string }[] = [
  { value: 'off', label: 'Desactivado', hint: 'Color uniforme normal' },
  { value: 'line', label: 'Línea completa', hint: 'Toda la línea cambia al iniciar' },
  { value: 'word', label: 'Palabra por palabra', hint: 'Cada palabra se ilumina progresivamente' },
  { value: 'progressive', label: 'Resaltado progresivo', hint: 'Barrido horizontal continuo por el texto' },
];

export function KaraokeTab({
  style,
  targetBlock,
  onChange,
  onUpdateWordTimings,
}: KaraokeTabProps) {
  const effectiveTimings = targetBlock ? resolveWordTimings(targetBlock) : [];

  const handleWordDurationChange = (wordIndex: number, newDurationMs: number) => {
    if (!targetBlock) return;
    const clamped = Math.max(80, Math.min(10000, Math.round(newDurationMs)));
    let cursor = 0;
    const updated: WordTiming[] = effectiveTimings.map((item, idx) => {
      const durationMs = idx === wordIndex ? clamped : item.durationMs;
      const next: WordTiming = {
        wordIndex: idx,
        text: item.text,
        startOffsetMs: cursor,
        durationMs,
      };
      cursor += durationMs;
      return next;
    });
    onUpdateWordTimings(targetBlock.id, updated);
  };

  return (
    <div className="space-y-4">
      {/* Mode Selection */}
      <div className="space-y-1.5">
        <p className="text-xs font-semibold text-[#eef3fb]">Modo Karaoke</p>
        <div className="space-y-1.5">
          {KARAOKE_MODES.map((mode) => (
            <button
              key={mode.value}
              type="button"
              onClick={() => onChange({ karaokeMode: mode.value })}
              aria-pressed={style.karaokeMode === mode.value}
              className={`flex w-full flex-col rounded border px-3 py-2 text-left transition-colors ${
                style.karaokeMode === mode.value
                  ? 'border-[#22c55e] bg-[#0f2419] text-[#eef3fb]'
                  : 'border-[#233048] bg-[#0d1321] text-[#cbd5e1] hover:border-[#324464]'
              }`}
            >
              <span className="text-xs font-semibold">{mode.label}</span>
              <span className="text-[11px] text-[#9fb0cb]">{mode.hint}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Karaoke Parameters */}
      {style.karaokeMode !== 'off' && (
        <div className="space-y-3 border-t border-[#1c283f] pt-3">
          <ColorInputControl
            id="karaoke-base"
            label="Color original"
            value={style.karaokeBaseColor}
            onChange={(karaokeBaseColor) => onChange({ karaokeBaseColor })}
          />

          <ColorInputControl
            id="karaoke-highlight"
            label="Color resaltado"
            value={style.karaokeHighlightColor}
            onChange={(karaokeHighlightColor) => onChange({ karaokeHighlightColor })}
          />

          <SliderControl
            id="karaoke-speed"
            label="Velocidad de avance"
            value={style.karaokeSpeed}
            min={0.5}
            max={2}
            step={0.05}
            unit="x"
            onChange={(karaokeSpeed) => onChange({ karaokeSpeed })}
          />

          {/* Direction */}
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-[#cbd5e1]">Dirección</span>
            <div className="flex rounded border border-[#233048] bg-[#0d1321] p-0.5">
              {(
                [
                  { value: 'ltr', label: 'Izq → Der' },
                  { value: 'rtl', label: 'Der → Izq' },
                ] as { value: KaraokeDirection; label: string }[]
              ).map((dir) => (
                <button
                  key={dir.value}
                  type="button"
                  onClick={() => onChange({ karaokeDirection: dir.value })}
                  className={`rounded px-2 py-1 text-[11px] font-medium whitespace-nowrap ${
                    style.karaokeDirection === dir.value
                      ? 'bg-[#1e2c45] text-[#eef3fb]'
                      : 'text-[#9fb0cb]'
                  }`}
                >
                  {dir.label}
                </button>
              ))}
            </div>
          </div>

          {/* Transition */}
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-[#cbd5e1]">Transición</span>
            <div className="flex rounded border border-[#233048] bg-[#0d1321] p-0.5">
              {(
                [
                  { value: 'smooth', label: 'Suave' },
                  { value: 'instant', label: 'Instantánea' },
                ] as { value: KaraokeTransition; label: string }[]
              ).map((tr) => (
                <button
                  key={tr.value}
                  type="button"
                  onClick={() => onChange({ karaokeTransition: tr.value })}
                  className={`rounded px-2 py-1 text-[11px] font-medium whitespace-nowrap ${
                    style.karaokeTransition === tr.value
                      ? 'bg-[#1e2c45] text-[#eef3fb]'
                      : 'text-[#9fb0cb]'
                  }`}
                >
                  {tr.label}
                </button>
              ))}
            </div>
          </div>

          {/* Honest proportional timing disclosure + manual per-word timing adjustment */}
          <div className="flex items-start gap-2 rounded border border-[#233048] bg-[#0a0e17] p-2.5 text-[11px] leading-relaxed text-[#9fb0cb]">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#38bdf8]" aria-hidden="true" />
            <p>
              Los archivos SRT solo incluyen marcas por línea; el avance entre palabras se estima
              proporcionalmente y puede ajustarse manualmente aquí (arquitectura lista para LRC).
            </p>
          </div>

          {style.karaokeMode === 'word' && targetBlock && effectiveTimings.length > 0 && (
            <div className="space-y-2 border-t border-[#1c283f] pt-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-[#eef3fb]">
                  Duración por palabra (Bloque #{targetBlock.index})
                </p>
                {targetBlock.wordTimings && (
                  <button
                    type="button"
                    onClick={() => onUpdateWordTimings(targetBlock.id, undefined)}
                    title="Restablecer distribución proporcional automática"
                    className="inline-flex items-center gap-1 text-[11px] text-[#38bdf8] hover:underline"
                  >
                    <RotateCcw className="h-3 w-3" aria-hidden="true" />
                    Auto
                  </button>
                )}
              </div>

              <div className="max-h-40 space-y-1.5 overflow-y-auto pr-1 studio-scroll">
                {effectiveTimings.map((wt) => (
                  <div
                    key={wt.wordIndex}
                    className="flex items-center justify-between gap-2 rounded border border-[#233048] bg-[#0d1321] px-2.5 py-1.5"
                  >
                    <span className="truncate text-xs text-[#eef3fb]">{wt.text}</span>
                    <div className="flex shrink-0 items-center gap-1">
                      <input
                        type="number"
                        aria-label={`Duración en milisegundos para ${wt.text}`}
                        min={80}
                        max={10000}
                        step={50}
                        value={wt.durationMs}
                        onChange={(e) => {
                          const val = Number.parseInt(e.target.value, 10);
                          if (Number.isFinite(val)) {
                            handleWordDurationChange(wt.wordIndex, val);
                          }
                        }}
                        className="w-16 rounded border border-[#233048] bg-[#111827] px-1.5 py-0.5 text-right font-mono-tabular text-[11px] text-[#eef3fb] focus:border-[#38bdf8] focus:outline-none"
                      />
                      <span className="font-mono-tabular text-[10px] text-[#6b7d99]">ms</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
