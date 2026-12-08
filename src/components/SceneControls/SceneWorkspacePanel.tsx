import { useEffect, useMemo, useRef, useState } from 'react';
import { Image, Sliders } from 'lucide-react';
import type { MissingSceneAssetNotice } from '../../hooks/useScenes';
import type {
  EnvironmentEffectConfig,
  EnvironmentEffectType,
  RenderQualityLevel,
} from '../../types/environmentEffect';
import type { LightingSettings, LightingVariantId } from '../../types/lighting';
import type {
  ActiveSceneComposition,
  ParallaxSettings,
  SceneAnimationSettings,
  SceneLibraryItem,
  SceneTimedTransition,
} from '../../types/scene';
import type { SceneLayerItem } from '../../types/sceneLayer';
import { SceneLibraryPanel } from '../SceneLibrary/SceneLibraryPanel';
import { SceneControlsPanel } from './SceneControlsPanel';

interface SceneWorkspacePanelProps {
  library: SceneLibraryItem[];
  composition: ActiveSceneComposition;
  previewingSceneId: string | null;
  favoriteIds: string[];
  recentIds: string[];
  missingAssets: MissingSceneAssetNotice[];
  activeTransitionId: string | null;
  currentTimeSec: number;
  durationSec: number;
  onSelectScenario: (sceneId: string | null) => void;
  onPreviewScenario: (sceneId: string | null) => void;
  onToggleFavorite: (sceneId: string) => void;
  onOpenBackgroundImporter: () => void;
  onOpenLayeredImporter: () => void;
  onRenameCustomScene: (sceneId: string, nextName: string) => void;
  onDeleteCustomScene: (sceneId: string) => void;
  onRelinkMissingAsset: (notice: MissingSceneAssetNotice, file: File) => void;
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

export function SceneWorkspacePanel({
  library,
  composition,
  previewingSceneId,
  favoriteIds,
  recentIds,
  missingAssets,
  activeTransitionId,
  currentTimeSec,
  durationSec,
  onSelectScenario,
  onPreviewScenario,
  onToggleFavorite,
  onOpenBackgroundImporter,
  onOpenLayeredImporter,
  onRenameCustomScene,
  onDeleteCustomScene,
  onRelinkMissingAsset,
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
}: SceneWorkspacePanelProps) {
  const [subView, setSubView] = useState<'library' | 'controls'>('library');
  const prevSceneIdRef = useRef<string | null>(composition.sceneId);

  useEffect(() => {
    if (composition.sceneId && composition.sceneId !== prevSceneIdRef.current) {
      setSubView('controls');
    }
    prevSceneIdRef.current = composition.sceneId;
  }, [composition.sceneId]);

  const activeScene = useMemo(
    () => (composition.sceneId ? library.find((s) => s.id === composition.sceneId) ?? null : null),
    [composition.sceneId, library],
  );

  const activeEffectsCount = useMemo(
    () => composition.effects.filter((e) => e.enabled).length,
    [composition.effects],
  );

  return (
    <section
      aria-label="Panel de escenarios pixel art y ambiente"
      className="flex flex-col rounded-lg border border-[#233048] bg-[#111827] lg:max-h-[600px]"
    >
      {/* Top Bar: Biblioteca vs Controles + Active Scenario Indicator */}
      <div className="space-y-2 border-b border-[#233048] px-3.5 py-2.5">
        <div
          role="group"
          aria-label="Vista del panel de escenarios"
          className="flex items-center gap-1 rounded border border-[#233048] bg-[#0a0e17] p-0.5"
        >
          <button
            type="button"
            onClick={() => setSubView('library')}
            aria-pressed={subView === 'library'}
            data-testid="scenes-subview-library"
            className={`flex flex-1 items-center justify-center gap-1.5 rounded py-1.5 text-xs font-medium transition-colors ${
              subView === 'library'
                ? 'bg-[#1e2c45] text-[#eef3fb]'
                : 'text-[#9fb0cb] hover:text-[#eef3fb]'
            }`}
          >
            <Image className="h-3.5 w-3.5" aria-hidden="true" />
            Biblioteca
          </button>
          <button
            type="button"
            onClick={() => setSubView('controls')}
            aria-pressed={subView === 'controls'}
            data-testid="scenes-subview-controls"
            className={`flex flex-1 items-center justify-center gap-1.5 rounded py-1.5 text-xs font-medium transition-colors ${
              subView === 'controls'
                ? 'bg-[#1e2c45] text-[#eef3fb]'
                : 'text-[#9fb0cb] hover:text-[#eef3fb]'
            }`}
          >
            <Sliders className="h-3.5 w-3.5" aria-hidden="true" />
            Controles{activeEffectsCount > 0 ? ` · ${activeEffectsCount} fx` : ''}
          </button>
        </div>

        {activeScene && (
          <div className="flex items-center justify-between gap-2 text-[11px]">
            <span className="truncate text-[#9fb0cb]">
              Fondo: <strong className="text-[#4ade80]">{activeScene.name}</strong>
            </span>
            <span className="shrink-0 font-mono-tabular text-[10px] text-[#7dd3fc]">
              {activeScene.variants.find((v) => v.id === composition.lighting.variant)?.label ??
                composition.lighting.variant}
            </span>
          </div>
        )}
      </div>

      {/* Scrollable Body */}
      <div className="studio-scroll flex-1 overflow-y-auto p-3.5">
        {subView === 'library' ? (
          <SceneLibraryPanel
            library={library}
            activeSceneId={composition.sceneId}
            previewingSceneId={previewingSceneId}
            favoriteIds={favoriteIds}
            recentIds={recentIds}
            missingAssets={missingAssets}
            onSelectScenario={(id) => {
              onSelectScenario(id);
              if (id) {
                setSubView('controls');
              }
            }}
            onPreviewScenario={onPreviewScenario}
            onToggleFavorite={onToggleFavorite}
            onOpenBackgroundImporter={onOpenBackgroundImporter}
            onOpenLayeredImporter={onOpenLayeredImporter}
            onRenameCustomScene={onRenameCustomScene}
            onDeleteCustomScene={onDeleteCustomScene}
            onRelinkMissingAsset={onRelinkMissingAsset}
          />
        ) : (
          <SceneControlsPanel
            library={library}
            activeScene={activeScene}
            composition={composition}
            activeTransitionId={activeTransitionId}
            currentTimeSec={currentTimeSec}
            durationSec={durationSec}
            onOpenLibrary={() => setSubView('library')}
            onClearScenario={() => onSelectScenario(null)}
            onSelectVariant={onSelectVariant}
            onUpdateLighting={onUpdateLighting}
            onResetLighting={onResetLighting}
            onUpdateLayer={onUpdateLayer}
            onReorderLayer={onReorderLayer}
            onToggleEffectType={onToggleEffectType}
            onUpdateEffect={onUpdateEffect}
            onRemoveEffect={onRemoveEffect}
            onClearAllEffects={onClearAllEffects}
            onApplySuggestedEffects={onApplySuggestedEffects}
            onChangeQuality={onChangeQuality}
            onUpdateParallax={onUpdateParallax}
            onUpdateAnimation={onUpdateAnimation}
            onSetShowCharacterSafeZone={onSetShowCharacterSafeZone}
            onAddTransition={onAddTransition}
            onDeleteTransition={onDeleteTransition}
          />
        )}
      </div>
    </section>
  );
}
