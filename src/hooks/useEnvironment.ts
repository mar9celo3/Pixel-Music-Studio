import { useCallback } from 'react';
import { ENVIRONMENT_EFFECT_CATALOG } from '../engines/ParticleEngine';
import { generateEnvironmentEffectId } from '../services/sceneService';
import type {
  EnvironmentEffectConfig,
  EnvironmentEffectType,
  RenderQualityLevel,
} from '../types/environmentEffect';

export function useEnvironment(
  effects: EnvironmentEffectConfig[],
  quality: RenderQualityLevel,
  onChangeEffects: (next: EnvironmentEffectConfig[]) => void,
  onChangeQuality: (next: RenderQualityLevel) => void,
) {
  const toggleEffectType = useCallback(
    (type: EnvironmentEffectType) => {
      const existing = effects.find((e) => e.type === type);
      if (existing) {
        onChangeEffects(
          effects.map((e) => (e.id === existing.id ? { ...e, enabled: !e.enabled } : e)),
        );
        return;
      }

      const catalogEntry = ENVIRONMENT_EFFECT_CATALOG.find((c) => c.type === type);
      if (!catalogEntry) return;

      const created: EnvironmentEffectConfig = {
        id: generateEnvironmentEffectId(),
        type: catalogEntry.type,
        category: catalogEntry.category,
        enabled: true,
        ...catalogEntry.defaultConfig,
      };
      onChangeEffects([...effects, created]);
    },
    [effects, onChangeEffects],
  );

  const updateEffect = useCallback(
    (effectId: string, patch: Partial<EnvironmentEffectConfig>) => {
      onChangeEffects(
        effects.map((e) => (e.id === effectId ? { ...e, ...patch } : e)),
      );
    },
    [effects, onChangeEffects],
  );

  const removeEffect = useCallback(
    (effectId: string) => {
      onChangeEffects(effects.filter((e) => e.id !== effectId));
    },
    [effects, onChangeEffects],
  );

  const clearAllEffects = useCallback(() => {
    onChangeEffects([]);
  }, [onChangeEffects]);

  const applySuggestedEffects = useCallback(
    (types: EnvironmentEffectType[]) => {
      const next: EnvironmentEffectConfig[] = [];
      for (const type of types) {
        const existing = effects.find((e) => e.type === type);
        if (existing) {
          next.push({ ...existing, enabled: true });
        } else {
          const entry = ENVIRONMENT_EFFECT_CATALOG.find((c) => c.type === type);
          if (entry) {
            next.push({
              id: generateEnvironmentEffectId(),
              type: entry.type,
              category: entry.category,
              enabled: true,
              ...entry.defaultConfig,
            });
          }
        }
      }
      onChangeEffects(next);
    },
    [effects, onChangeEffects],
  );

  return {
    effects,
    quality,
    toggleEffectType,
    updateEffect,
    removeEffect,
    clearAllEffects,
    applySuggestedEffects,
    setQuality: onChangeQuality,
  };
}
