import { useState } from 'react';
import {
  Film,
  Image,
  Layers,
  Move,
  Sparkles,
  Sun,
} from 'lucide-react';
import {
  RENDER_QUALITY_LABELS_ES,
  type EnvironmentEffectConfig,
  type EnvironmentEffectType,
  type RenderQualityLevel,
} from '../../types/environmentEffect';
import type { LightingSettings, LightingVariantId } from '../../types/lighting';
import {
  SCENE_CATEGORY_LABELS_ES,
  type ActiveSceneComposition,
  type ParallaxDirection,
  type ParallaxSettings,
  type SceneAnimationSettings,
  type SceneLibraryItem,
  type SceneTimedTransition,
} from '../../types/scene';
import type { SceneLayerItem } from '../../types/sceneLayer';
import { EnvironmentEffectsTab } from '../EnvironmentEffects/EnvironmentEffectsTab';
import { LightingControlsTab } from '../LightingControls/LightingControlsTab';
import { SceneLayersTab } from '../SceneLayers/SceneLayersTab';
import { SceneTransitionsTab } from '../SceneTransitions/SceneTransitionsTab';
import { SliderControl, ToggleSwitch } from '../StyleInspector/StyleControlPrimitives';

export type SceneControlTabId =
  | 'scenario'
  | 'lighting'
  | 'layers'
  | 'environment'
  | 'motion'
  | 'animation';

interface SceneControlsPanelProps {
  library: SceneLibraryItem[];
  activeScene: SceneLibraryItem | null;
  composition: ActiveSceneComposition;
  activeTransitionId: string | null;
  currentTimeSec: number;
  durationSec: number;
  onOpenLibrary: () => void;
  onClearScenario: () => void;
  onSelectVariant: (variant: LightingVariantId) => void;
  onUpdateLighting: (patch: Partial<LightingSettings>) => void;
  onResetLighting: () => void;
  onUpdateLayer: (layerId: string, patch: Partial<SceneLayerItem>) => void;
  onReorderLayer: (layerId: string, direction: 'up' | 'down' | 'top' | 'bottom') => void;
  onToggleEffectType: (type: EnvironmentEffectType) => void;
  onUpdateEffect: (effectId: string, patch: Partial<EnvironmentEffectConfig>) => void;
  onRemoveEffect: (effectId: string) => void;
  onClearAllEffects: () => void;
  onApplySuggestedEffects: (types: EnvironmentEffectType[]) => void;
  onChangeQuality: (quality: RenderQualityLevel) => void;
  onUpdateParallax: (patch: Partial<ParallaxSettings>) => void;
  onUpdateAnimation: (patch: Partial<SceneAnimationSettings>) => void;
  onSetShowCharacterSafeZone: (show: boolean) => void;
  onAddTransition: (input: Omit<SceneTimedTransition, 'id'>) => void;
  onDeleteTransition: (id: string) => void;
}

const TABS: Array<{ id: SceneControlTabId; label: string; Icon: typeof Image }> = [
  { id: 'scenario', label: 'Escenario', Icon: Image },
  { id: 'lighting', label: 'Iluminación', Icon: Sun },
  { id: 'layers', label: 'Capas', Icon: Layers },
  { id: 'environment', label: 'Ambiente', Icon: Sparkles },
  { id: 'motion', label: 'Movimiento', Icon: Move },
  { id: 'animation', label: 'Animación', Icon: Film },
];

const PARALLAX_DIRECTIONS: Array<{ id: ParallaxDirection; label: string }> = [
  { id: 'left', label: 'Izquierda' },
  { id: 'right', label: 'Derecha' },
  { id: 'sway', label: 'Vaivén' },
];

const QUALITY_LEVELS: RenderQualityLevel[] = ['low', 'medium', 'high'];

export function SceneControlsPanel({
  library,
  activeScene,
  composition,
  activeTransitionId,
  currentTimeSec,
  durationSec,
  onOpenLibrary,
  onClearScenario,
  onSelectVariant,
  onUpdateLighting,
  onResetLighting,
  onUpdateLayer,
  onReorderLayer,
  onToggleEffectType,
  onUpdateEffect,
  onRemoveEffect,
  onClearAllEffects,
  onApplySuggestedEffects,
  onChangeQuality,
  onUpdateParallax,
  onUpdateAnimation,
  onSetShowCharacterSafeZone,
  onAddTransition,
  onDeleteTransition,
}: SceneControlsPanelProps) {
  const [activeTab, setActiveTab] = useState<SceneControlTabId>('scenario');

  return (
    <div className="space-y-3" data-testid="scene-controls-panel">
      {/* 6-Tab Navigation (3x2 crisp grid — zero label truncation on 396px sidebar) */}
      <div
        role="tablist"
        aria-label="Pestañas de control de escenarios"
        className="grid grid-cols-3 gap-1 rounded-md border border-[#233048] bg-[#0a0e17] p-1"
      >
        {TABS.map(({ id, label, Icon }) => {
          const isActive = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={isActive}
              data-testid={`scene-tab-${id}`}
              onClick={() => setActiveTab(id)}
              className={`inline-flex items-center justify-center gap-1 rounded px-2 py-1.5 text-[11px] font-medium transition-colors whitespace-nowrap ${
                isActive
                  ? 'bg-[#1e2c45] text-[#eef3fb]'
                  : 'text-[#9fb0cb] hover:text-[#eef3fb]'
              }`}
            >
              <Icon className="h-3 w-3 shrink-0" aria-hidden="true" />
              <span>{label}</span>
            </button>
          );
        })}
      </div>

      {/* Tab 1: Escenario */}
      {activeTab === 'scenario' && (
        <div className="space-y-3" data-testid="scene-tab-panel-scenario">
          {activeScene ? (
            <div className="overflow-hidden rounded-md border border-[#233048] bg-[#0a0e17]">
              <div className="relative aspect-video w-full border-b border-[#1c283f] bg-[#050810]">
                {activeScene.thumbnailDataUrl && (
                  <img
                    src={activeScene.thumbnailDataUrl}
                    alt={activeScene.name}
                    className="h-full w-full object-cover"
                    style={{ imageRendering: 'pixelated' }}
                  />
                )}
                <span
                  className={`absolute top-1.5 left-1.5 rounded border px-1.5 py-0.5 text-[9px] font-semibold uppercase ${
                    activeScene.isDemo
                      ? 'border-amber-400/50 bg-[#0a0e17]/90 text-amber-300'
                      : 'border-[#22c55e]/60 bg-[#0a0e17]/90 text-[#4ade80]'
                  }`}
                >
                  {activeScene.isDemo ? 'Demo provisional' : 'Fondo personalizado'}
                </span>
              </div>
              <div className="space-y-2 p-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h4 className="truncate text-xs font-semibold text-[#eef3fb]">
                      {activeScene.name}
                    </h4>
                    <p className="text-[10px] text-[#9fb0cb]">
                      {SCENE_CATEGORY_LABELS_ES[activeScene.category]} · {composition.layers.length}{' '}
                      {composition.layers.length === 1 ? 'capa' : 'capas'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={onOpenLibrary}
                    className="shrink-0 rounded border border-[#38bdf8]/60 bg-[#0c2438] px-2 py-1 text-[10px] font-medium text-[#7dd3fc] hover:bg-[#10304a]"
                  >
                    Cambiar
                  </button>
                </div>
                <p className="text-[11px] leading-relaxed text-[#9fb0cb]">
                  {activeScene.description}
                </p>
                <div className="flex flex-wrap gap-1 pt-0.5">
                  {activeScene.variants.map((v) => (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => onSelectVariant(v.id)}
                      aria-pressed={composition.lighting.variant === v.id}
                      className={`rounded border px-2 py-0.5 text-[10px] font-medium transition-colors ${
                        composition.lighting.variant === v.id
                          ? 'border-[#22c55e] bg-[#0f2419] text-[#4ade80]'
                          : 'border-[#233048] bg-[#0d1321] text-[#9fb0cb] hover:text-[#eef3fb]'
                      }`}
                    >
                      {v.label}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={onClearScenario}
                  className="w-full rounded border border-[#233048] bg-[#0d1321] py-1 text-[11px] font-medium text-[#9fb0cb] hover:border-rose-500/60 hover:text-rose-300"
                >
                  Quitar escenario del fondo
                </button>
              </div>
            </div>
          ) : (
            <div className="rounded border border-dashed border-[#233048] bg-[#0a0e17] p-4 text-center">
              <p className="text-xs font-medium text-[#cbd5e1]">Ningún escenario seleccionado</p>
              <p className="mt-1 text-[11px] text-[#6b7d99]">
                Abre la biblioteca para elegir uno de los 8 escenarios pixel art o importar tus propios fondos.
              </p>
              <button
                type="button"
                onClick={onOpenLibrary}
                className="mt-2.5 rounded border border-[#22c55e]/60 bg-[#0f2419] px-3 py-1 text-xs font-semibold text-[#4ade80] hover:bg-[#163625]"
              >
                Explorar biblioteca
              </button>
            </div>
          )}

          {/* Character Safe Framing Guide + Quality */}
          <div className="space-y-2.5 rounded-md border border-[#233048] bg-[#0a0e17] p-2.5">
            <ToggleSwitch
              id="scene-character-safe-zone"
              label="Zona segura de personajes"
              checked={composition.showCharacterSafeZone}
              onChange={onSetShowCharacterSafeZone}
            />
            <div className="flex items-center justify-between gap-2 border-t border-[#1c283f] pt-2">
              <span className="text-xs font-medium text-[#cbd5e1]">Rendimiento efectos</span>
              <div className="flex items-center gap-1">
                {QUALITY_LEVELS.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => onChangeQuality(q)}
                    aria-pressed={composition.quality === q}
                    className={`rounded border px-2 py-0.5 text-[10px] font-medium transition-colors ${
                      composition.quality === q
                        ? 'border-[#38bdf8] bg-[#0c2438] text-[#7dd3fc]'
                        : 'border-[#233048] bg-[#0d1321] text-[#9fb0cb]'
                    }`}
                  >
                    {RENDER_QUALITY_LABELS_ES[q]}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Tab 2: Iluminación */}
      {activeTab === 'lighting' && (
        <LightingControlsTab
          lighting={composition.lighting}
          variants={activeScene?.variants ?? []}
          onSelectVariant={onSelectVariant}
          onUpdateLighting={onUpdateLighting}
          onResetLighting={onResetLighting}
        />
      )}

      {/* Tab 3: Capas */}
      {activeTab === 'layers' && (
        <SceneLayersTab
          layers={composition.layers}
          onUpdateLayer={onUpdateLayer}
          onReorderLayer={onReorderLayer}
        />
      )}

      {/* Tab 4: Ambiente */}
      {activeTab === 'environment' && (
        <EnvironmentEffectsTab
          effects={composition.effects}
          quality={composition.quality}
          suggestedEffects={activeScene?.suggestedEffects}
          onToggleEffectType={onToggleEffectType}
          onUpdateEffect={onUpdateEffect}
          onRemoveEffect={onRemoveEffect}
          onClearAllEffects={onClearAllEffects}
          onApplySuggestedEffects={onApplySuggestedEffects}
          onChangeQuality={onChangeQuality}
        />
      )}

      {/* Tab 5: Movimiento (Parallax) */}
      {activeTab === 'motion' && (
        <div className="space-y-3" data-testid="scene-tab-panel-motion">
          <div className="space-y-2.5 rounded-md border border-[#233048] bg-[#0a0e17] p-2.5">
            <ToggleSwitch
              id="parallax-enabled"
              label="Activar efecto Parallax"
              checked={composition.parallax.enabled}
              onChange={(enabled) => onUpdateParallax({ enabled })}
            />
            <ToggleSwitch
              id="parallax-camera-sway"
              label="Movimiento suave de cámara"
              checked={composition.parallax.cameraSway}
              onChange={(cameraSway) => onUpdateParallax({ cameraSway })}
            />
          </div>

          <div className="space-y-1.5">
            <span className="text-[11px] font-medium text-[#cbd5e1]">Dirección de desplazamiento</span>
            <div className="grid grid-cols-3 gap-1.5">
              {PARALLAX_DIRECTIONS.map((dir) => (
                <button
                  key={dir.id}
                  type="button"
                  onClick={() => onUpdateParallax({ direction: dir.id })}
                  aria-pressed={composition.parallax.direction === dir.id}
                  data-testid={`parallax-dir-${dir.id}`}
                  className={`rounded border py-1.5 text-[11px] font-medium transition-colors ${
                    composition.parallax.direction === dir.id
                      ? 'border-[#38bdf8] bg-[#0c2438] text-[#7dd3fc]'
                      : 'border-[#233048] bg-[#0d1321] text-[#9fb0cb] hover:text-[#eef3fb]'
                  }`}
                >
                  {dir.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2.5">
            <SliderControl
              id="parallax-intensity"
              label="Intensidad"
              value={composition.parallax.intensity}
              min={0}
              max={2.0}
              step={0.05}
              unit="x"
              onChange={(intensity) => onUpdateParallax({ intensity })}
            />
            <SliderControl
              id="parallax-speed"
              label="Velocidad"
              value={composition.parallax.speed}
              min={0.1}
              max={3.0}
              step={0.1}
              unit="x"
              onChange={(speed) => onUpdateParallax({ speed })}
            />
            <SliderControl
              id="parallax-depth"
              label="Profundidad entre capas"
              value={composition.parallax.depth}
              min={0.2}
              max={2.0}
              step={0.05}
              unit="x"
              onChange={(depth) => onUpdateParallax({ depth })}
            />
          </div>
        </div>
      )}

      {/* Tab 6: Animación + Transiciones entre escenarios */}
      {activeTab === 'animation' && (
        <div className="space-y-3.5" data-testid="scene-tab-panel-animation">
          <div className="space-y-2.5 rounded-md border border-[#233048] bg-[#0a0e17] p-2.5">
            <ToggleSwitch
              id="scene-anim-enabled"
              label="Fondo animado"
              checked={composition.animation.enabled}
              onChange={(enabled) => onUpdateAnimation({ enabled })}
            />
            <SliderControl
              id="scene-anim-speed"
              label="Velocidad de animación"
              value={composition.animation.speed}
              min={0.25}
              max={3.0}
              step={0.1}
              unit="x"
              onChange={(speed) => onUpdateAnimation({ speed })}
            />
            <div className="space-y-2 border-t border-[#1c283f] pt-2">
              <ToggleSwitch
                id="scene-anim-sky"
                label="Cielo y nubes en movimiento"
                checked={composition.animation.animatedSky}
                onChange={(animatedSky) => onUpdateAnimation({ animatedSky })}
              />
              <ToggleSwitch
                id="scene-anim-water"
                label="Agua, olas y reflejos"
                checked={composition.animation.animatedWater}
                onChange={(animatedWater) => onUpdateAnimation({ animatedWater })}
              />
              <ToggleSwitch
                id="scene-anim-props"
                label="Elementos móviles y barcos"
                checked={composition.animation.animatedProps}
                onChange={(animatedProps) => onUpdateAnimation({ animatedProps })}
              />
              <ToggleSwitch
                id="scene-anim-lights"
                label="Luces, ventanas y neones"
                checked={composition.animation.animatedLights}
                onChange={(animatedLights) => onUpdateAnimation({ animatedLights })}
              />
            </div>
          </div>

          {/* Timed Scenario Transitions (Stage 5 timeline-ready) */}
          <div className="border-t border-[#1c283f] pt-3">
            <SceneTransitionsTab
              library={library}
              transitions={composition.transitions}
              activeTransitionId={activeTransitionId}
              currentTimeSec={currentTimeSec}
              durationSec={durationSec}
              onAddTransition={onAddTransition}
              onDeleteTransition={onDeleteTransition}
            />
          </div>
        </div>
      )}
    </div>
  );
}
