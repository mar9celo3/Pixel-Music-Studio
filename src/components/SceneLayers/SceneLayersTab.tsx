import { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ChevronsDown,
  ChevronsUp,
  Eye,
  EyeOff,
  Layers,
} from 'lucide-react';
import {
  IMAGE_FIT_MODE_LABELS_ES,
  SCENE_LAYER_ROLE_LABELS_ES,
  type ImageFitMode,
  type SceneLayerItem,
} from '../../types/sceneLayer';
import { SliderControl } from '../StyleInspector/StyleControlPrimitives';

interface SceneLayersTabProps {
  layers: SceneLayerItem[];
  onUpdateLayer: (layerId: string, patch: Partial<SceneLayerItem>) => void;
  onReorderLayer: (layerId: string, direction: 'up' | 'down' | 'top' | 'bottom') => void;
}

const FIT_MODES: ImageFitMode[] = ['contain', 'cover', 'stretch', 'original'];

export function SceneLayersTab({
  layers,
  onUpdateLayer,
  onReorderLayer,
}: SceneLayersTabProps) {
  const [selectedLayerId, setSelectedLayerId] = useState<string | null>(null);

  if (layers.length === 0) {
    return (
      <div
        data-testid="scene-layers-tab"
        className="rounded border border-dashed border-[#233048] bg-[#0a0e17] px-3 py-6 text-center"
      >
        <Layers className="mx-auto mb-2 h-5 w-5 text-[#6b7d99]" aria-hidden="true" />
        <p className="text-xs font-medium text-[#cbd5e1]">Sin capas activas</p>
        <p className="mt-1 text-[11px] text-[#6b7d99]">
          Selecciona un escenario de la biblioteca o importa un fondo propio para editar sus capas.
        </p>
      </div>
    );
  }

  // Render front-most layer at top of list (highest order first) for intuitive editor stacking
  const orderedTopDown = [...layers].sort((a, b) => b.order - a.order);
  const effectiveSelected =
    layers.find((l) => l.id === selectedLayerId) ?? orderedTopDown[0] ?? null;

  return (
    <div className="space-y-3" data-testid="scene-layers-tab">
      <div className="flex items-center justify-between text-[11px] text-[#9fb0cb]">
        <span>Orden visual (arriba = más cerca)</span>
        <span className="font-mono-tabular text-[#7dd3fc]">{layers.length} capas</span>
      </div>

      {/* Stack List */}
      <div className="space-y-1.5">
        {orderedTopDown.map((layer, displayIdx) => {
          const isSelected = effectiveSelected?.id === layer.id;
          const isTop = displayIdx === 0;
          const isBottom = displayIdx === orderedTopDown.length - 1;

          return (
            <div
              key={layer.id}
              data-testid={`scene-layer-row-${layer.id}`}
              className={`rounded border p-2 transition-colors ${
                isSelected
                  ? 'border-[#38bdf8] bg-[#0c2438]/55'
                  : 'border-[#233048] bg-[#0d1321] hover:border-[#324464]'
              }`}
            >
              <div className="flex items-center justify-between gap-1.5">
                <button
                  type="button"
                  onClick={() => setSelectedLayerId(layer.id)}
                  className="min-w-0 flex-1 text-left"
                >
                  <div className="flex items-center gap-1.5">
                    <span className="rounded bg-[#0a0e17] px-1 py-0.5 font-mono-tabular text-[9px] text-[#7dd3fc]">
                      #{layer.order + 1}
                    </span>
                    <span
                      className={`truncate text-xs font-semibold ${
                        layer.visible ? 'text-[#eef3fb]' : 'text-[#6b7d99] line-through'
                      }`}
                    >
                      {layer.name}
                    </span>
                  </div>
                  <p className="mt-0.5 truncate text-[10px] text-[#9fb0cb]">
                    {SCENE_LAYER_ROLE_LABELS_ES[layer.role]} · Parallax {layer.parallaxFactor.toFixed(2)}x
                  </p>
                </button>

                <div className="flex shrink-0 items-center gap-0.5">
                  <button
                    type="button"
                    onClick={() => onUpdateLayer(layer.id, { visible: !layer.visible })}
                    aria-label={layer.visible ? `Ocultar ${layer.name}` : `Mostrar ${layer.name}`}
                    data-testid={`toggle-layer-visible-${layer.id}`}
                    title={layer.visible ? 'Ocultar capa' : 'Mostrar capa'}
                    className={`rounded border p-1 transition-colors ${
                      layer.visible
                        ? 'border-[#233048] bg-[#0a0e17] text-[#4ade80]'
                        : 'border-[#233048] bg-[#0a0e17] text-[#6b7d99]'
                    }`}
                  >
                    {layer.visible ? (
                      <Eye className="h-3 w-3" aria-hidden="true" />
                    ) : (
                      <EyeOff className="h-3 w-3" aria-hidden="true" />
                    )}
                  </button>
                  <button
                    type="button"
                    disabled={isTop}
                    onClick={() => onReorderLayer(layer.id, 'up')}
                    aria-label={`Subir capa ${layer.name}`}
                    data-testid={`layer-move-up-${layer.id}`}
                    title="Subir capa hacia el frente"
                    className="rounded border border-[#233048] bg-[#0a0e17] p-1 text-[#cbd5e1] hover:text-[#eef3fb] disabled:opacity-35"
                  >
                    <ArrowUp className="h-3 w-3" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    disabled={isBottom}
                    onClick={() => onReorderLayer(layer.id, 'down')}
                    aria-label={`Bajar capa ${layer.name}`}
                    data-testid={`layer-move-down-${layer.id}`}
                    title="Bajar capa hacia el fondo"
                    className="rounded border border-[#233048] bg-[#0a0e17] p-1 text-[#cbd5e1] hover:text-[#eef3fb] disabled:opacity-35"
                  >
                    <ArrowDown className="h-3 w-3" aria-hidden="true" />
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Selected Layer Fine Controls */}
      {effectiveSelected && (
        <div className="space-y-2.5 rounded-md border border-[#233048] bg-[#0a0e17] p-2.5">
          <div className="flex items-center justify-between gap-2 border-b border-[#1c283f] pb-2">
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold text-[#eef3fb]">
                {effectiveSelected.name}
              </p>
              <p className="text-[10px] text-[#9fb0cb]">
                {SCENE_LAYER_ROLE_LABELS_ES[effectiveSelected.role]}
              </p>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => onReorderLayer(effectiveSelected.id, 'top')}
                title="Enviar al frente de fondo"
                aria-label="Enviar capa al frente"
                className="rounded border border-[#233048] bg-[#0d1321] p-1 text-[#9fb0cb] hover:text-[#eef3fb]"
              >
                <ChevronsUp className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => onReorderLayer(effectiveSelected.id, 'bottom')}
                title="Enviar al fondo"
                aria-label="Enviar capa al fondo"
                className="rounded border border-[#233048] bg-[#0d1321] p-1 text-[#9fb0cb] hover:text-[#eef3fb]"
              >
                <ChevronsDown className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Fit Mode Selector */}
          <div className="space-y-1">
            <span className="text-[11px] font-medium text-[#cbd5e1]">Modo de encuadre</span>
            <div className="grid grid-cols-4 gap-1">
              {FIT_MODES.map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => onUpdateLayer(effectiveSelected.id, { fitMode: mode })}
                  aria-pressed={effectiveSelected.fitMode === mode}
                  data-testid={`layer-fit-${mode}`}
                  className={`rounded border py-1 text-[10px] font-medium transition-colors ${
                    effectiveSelected.fitMode === mode
                      ? 'border-[#38bdf8] bg-[#0c2438] text-[#7dd3fc]'
                      : 'border-[#233048] bg-[#0d1321] text-[#9fb0cb] hover:text-[#eef3fb]'
                  }`}
                >
                  {IMAGE_FIT_MODE_LABELS_ES[mode]}
                </button>
              ))}
            </div>
          </div>

          <SliderControl
            id="layer-opacity"
            label="Opacidad"
            value={Math.round(effectiveSelected.opacity * 100)}
            min={0}
            max={100}
            step={2}
            unit="%"
            onChange={(pct) => onUpdateLayer(effectiveSelected.id, { opacity: pct / 100 })}
          />
          <SliderControl
            id="layer-scale"
            label="Escala"
            value={effectiveSelected.scale}
            min={0.5}
            max={2.5}
            step={0.05}
            unit="x"
            onChange={(scale) => onUpdateLayer(effectiveSelected.id, { scale })}
          />
          <div className="grid grid-cols-2 gap-2">
            <SliderControl
              id="layer-offset-x"
              label="Desplaz. X"
              value={effectiveSelected.offsetX}
              min={-40}
              max={40}
              step={1}
              unit="%"
              onChange={(offsetX) => onUpdateLayer(effectiveSelected.id, { offsetX })}
            />
            <SliderControl
              id="layer-offset-y"
              label="Desplaz. Y"
              value={effectiveSelected.offsetY}
              min={-40}
              max={40}
              step={1}
              unit="%"
              onChange={(offsetY) => onUpdateLayer(effectiveSelected.id, { offsetY })}
            />
          </div>
          <SliderControl
            id="layer-parallax"
            label="Profundidad Parallax"
            value={effectiveSelected.parallaxFactor}
            min={0}
            max={1.8}
            step={0.05}
            unit="x"
            onChange={(parallaxFactor) =>
              onUpdateLayer(effectiveSelected.id, { parallaxFactor })
            }
          />
        </div>
      )}

      {/* Layer hierarchy reminder */}
      <p className="text-[10px] leading-relaxed text-[#6b7d99]">
        Jerarquía fija del escenario: Fondo (Capas 1–4) → Personajes (Capa 5) → Efectos ambientales (Capa 6) → Subtítulos siempre legibles al frente (Capa 7).
      </p>
    </div>
  );
}
