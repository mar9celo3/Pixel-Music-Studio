import { useMemo, useState } from 'react';
import { Clock, Plus, Trash2 } from 'lucide-react';
import { formatAudioTime } from '../../services/audioService';
import type { LightingVariantId } from '../../types/lighting';
import {
  SCENE_TRANSITION_LABELS_ES,
  type SceneLibraryItem,
  type SceneTimedTransition,
  type SceneTransitionType,
} from '../../types/scene';
import { ColorInputControl, SliderControl } from '../StyleInspector/StyleControlPrimitives';

interface SceneTransitionsTabProps {
  library: SceneLibraryItem[];
  transitions: SceneTimedTransition[];
  activeTransitionId: string | null;
  currentTimeSec: number;
  durationSec: number;
  onAddTransition: (input: Omit<SceneTimedTransition, 'id'>) => void;
  onDeleteTransition: (id: string) => void;
}

const TRANSITION_TYPES: SceneTransitionType[] = [
  'fade',
  'fade-black',
  'fade-color',
  'slide-horizontal',
  'slide-vertical',
  'zoom',
  'instant',
];

export function SceneTransitionsTab({
  library,
  transitions,
  activeTransitionId,
  currentTimeSec,
  durationSec,
  onAddTransition,
  onDeleteTransition,
}: SceneTransitionsTabProps) {
  const [selectedSceneId, setSelectedSceneId] = useState<string>(() => library[0]?.id ?? '');
  const selectedScene = useMemo(
    () => library.find((s) => s.id === selectedSceneId) ?? library[0] ?? null,
    [library, selectedSceneId],
  );

  const [variant, setVariant] = useState<LightingVariantId>(
    selectedScene?.defaultVariant ?? 'day',
  );
  const [startSec, setStartSec] = useState<number>(0);
  const [endSec, setEndSec] = useState<number>(8);
  const [transitionType, setTransitionType] = useState<SceneTransitionType>('fade');
  const [durationMs, setDurationMs] = useState<number>(700);
  const [transitionColor, setTransitionColor] = useState<string>('#0a0e17');

  const handleSceneChange = (nextId: string) => {
    setSelectedSceneId(nextId);
    const found = library.find((s) => s.id === nextId);
    if (found) {
      setVariant(found.defaultVariant);
    }
  };

  const handleUseCurrentTime = () => {
    const start = Math.max(0, Math.round(currentTimeSec * 10) / 10);
    const maxSec = durationSec > 0 ? durationSec : start + 10;
    const end = Math.min(maxSec, Math.round((start + 6) * 10) / 10);
    setStartSec(start);
    setEndSec(end > start ? end : start + 4);
  };

  const handleAdd = () => {
    if (!selectedScene) return;
    const sMs = Math.max(0, Math.round(startSec * 1000));
    const eMs = Math.max(sMs + 500, Math.round(endSec * 1000));
    onAddTransition({
      sceneId: selectedScene.id,
      sceneName: selectedScene.name,
      variant,
      startMs: sMs,
      endMs: eMs,
      transitionType,
      durationMs,
      transitionColor,
    });
  };

  return (
    <div className="space-y-3" data-testid="scene-transitions-section">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-[#eef3fb]">
          Cambios de escenario por tiempo
        </span>
        <button
          type="button"
          onClick={handleUseCurrentTime}
          data-testid="scene-transition-use-now"
          className="inline-flex items-center gap-1 rounded border border-[#233048] bg-[#0d1321] px-2 py-0.5 text-[10px] font-medium text-[#7dd3fc] hover:border-[#38bdf8]"
        >
          <Clock className="h-3 w-3" aria-hidden="true" />
          Usar {formatAudioTime(currentTimeSec)}
        </button>
      </div>

      {/* Creator Form */}
      <div className="space-y-2 rounded-md border border-[#233048] bg-[#0a0e17] p-2.5">
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <label className="space-y-1 text-[11px]">
            <span className="text-[#9fb0cb]">Escenario destino</span>
            <select
              value={selectedScene?.id ?? ''}
              onChange={(e) => handleSceneChange(e.target.value)}
              data-testid="scene-transition-target-select"
              className="w-full rounded border border-[#233048] bg-[#0d1321] px-2 py-1 text-xs text-[#eef3fb]"
            >
              {library.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-1 text-[11px]">
            <span className="text-[#9fb0cb]">Variante</span>
            <select
              value={variant}
              onChange={(e) => setVariant(e.target.value as LightingVariantId)}
              data-testid="scene-transition-variant-select"
              className="w-full rounded border border-[#233048] bg-[#0d1321] px-2 py-1 text-xs text-[#eef3fb]"
            >
              {(selectedScene?.variants ?? []).map((v) => (
                <option key={v.id} value={v.id}>
                  {v.label}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <label className="space-y-1 text-[11px]">
            <span className="text-[#9fb0cb]">Inicio (seg)</span>
            <input
              type="number"
              min={0}
              step={0.5}
              value={startSec}
              onChange={(e) => setStartSec(Math.max(0, Number.parseFloat(e.target.value) || 0))}
              data-testid="scene-transition-start-input"
              className="w-full rounded border border-[#233048] bg-[#0d1321] px-2 py-1 font-mono-tabular text-xs text-[#eef3fb]"
            />
          </label>
          <label className="space-y-1 text-[11px]">
            <span className="text-[#9fb0cb]">Fin (seg)</span>
            <input
              type="number"
              min={0.5}
              step={0.5}
              value={endSec}
              onChange={(e) => setEndSec(Math.max(0.5, Number.parseFloat(e.target.value) || 1))}
              data-testid="scene-transition-end-input"
              className="w-full rounded border border-[#233048] bg-[#0d1321] px-2 py-1 font-mono-tabular text-xs text-[#eef3fb]"
            />
          </label>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <label className="space-y-1 text-[11px]">
            <span className="text-[#9fb0cb]">Transición</span>
            <select
              value={transitionType}
              onChange={(e) => setTransitionType(e.target.value as SceneTransitionType)}
              data-testid="scene-transition-type-select"
              className="w-full rounded border border-[#233048] bg-[#0d1321] px-2 py-1 text-xs text-[#eef3fb]"
            >
              {TRANSITION_TYPES.map((t) => (
                <option key={t} value={t}>
                  {SCENE_TRANSITION_LABELS_ES[t]}
                </option>
              ))}
            </select>
          </label>
          <SliderControl
            id="scene-tr-duration"
            label="Duración"
            value={durationMs}
            min={150}
            max={2500}
            step={50}
            unit="ms"
            onChange={setDurationMs}
          />
        </div>

        {transitionType === 'fade-color' && (
          <ColorInputControl
            id="scene-tr-color"
            label="Color de fundido"
            value={transitionColor}
            onChange={setTransitionColor}
          />
        )}

        <button
          type="button"
          onClick={handleAdd}
          disabled={!selectedScene}
          data-testid="scene-transition-add-btn"
          className="inline-flex w-full items-center justify-center gap-1.5 rounded border border-[#22c55e]/60 bg-[#0f2419] py-1.5 text-xs font-semibold text-[#4ade80] hover:bg-[#163625] disabled:opacity-45"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          Programar cambio de escenario
        </button>
      </div>

      {/* Scheduled Transitions List */}
      {transitions.length === 0 ? (
        <p className="text-[11px] text-[#6b7d99]">
          Programa cambios de escenario en rangos de tiempo del audio (compatible con pausa, retroceso y adelanto).
        </p>
      ) : (
        <div className="space-y-1.5">
          {transitions.map((tr) => {
            const isNow = activeTransitionId === tr.id;
            return (
              <div
                key={tr.id}
                data-testid={`scene-transition-item-${tr.id}`}
                className={`flex items-center justify-between gap-2 rounded border px-2.5 py-2 text-xs ${
                  isNow
                    ? 'border-[#22c55e] bg-[#0f2419]'
                    : 'border-[#233048] bg-[#0d1321]'
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="truncate font-semibold text-[#eef3fb]">
                      {tr.sceneName}
                    </span>
                    {isNow && (
                      <span className="rounded bg-[#22c55e]/20 px-1.5 py-0.5 text-[9px] font-semibold text-[#4ade80]">
                        ACTIVO
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 font-mono-tabular text-[10px] text-[#9fb0cb]">
                    {formatAudioTime(tr.startMs / 1000)} → {formatAudioTime(tr.endMs / 1000)} ·{' '}
                    {SCENE_TRANSITION_LABELS_ES[tr.transitionType]} ({tr.durationMs}ms)
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onDeleteTransition(tr.id)}
                  aria-label={`Eliminar transición a ${tr.sceneName}`}
                  className="rounded border border-[#233048] p-1 text-[#9fb0cb] hover:border-rose-500/60 hover:text-rose-300"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
