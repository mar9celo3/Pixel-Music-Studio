import { useCallback, useEffect, useRef, useState } from 'react';
import {
  DEFAULT_LIGHTING_SETTINGS,
  evaluateLightingTransition,
  type LightingTransitionOverlayState,
} from '../engines/LightingEngine';
import type { LightingSettings, LightingVariantId } from '../types/lighting';

export function useLighting(
  lighting: LightingSettings,
  onChangeLighting: (next: LightingSettings) => void,
) {
  const [transitionOverlay, setTransitionOverlay] = useState<LightingTransitionOverlayState>({
    active: false,
    overlayColor: '#000000',
    overlayOpacity: 0,
    brightnessBoost: 1,
  });
  const rafRef = useRef<number | null>(null);

  const stopTransition = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    setTransitionOverlay({
      active: false,
      overlayColor: '#000000',
      overlayOpacity: 0,
      brightnessBoost: 1,
    });
  }, []);

  useEffect(() => () => stopTransition(), [stopTransition]);

  const triggerVariantTransition = useCallback(
    (nextVariant: LightingVariantId) => {
      const next: LightingSettings = { ...lighting, variant: nextVariant };
      onChangeLighting(next);

      stopTransition();
      if (lighting.transitionType === 'instant' || lighting.transitionDurationMs <= 0) {
        return;
      }

      const startPerf = performance.now();
      const durationMs = Math.max(120, Math.min(3000, lighting.transitionDurationMs));
      const transitionType = lighting.transitionType;
      const tintColor = lighting.ambientTintColor;

      const step = (now: number) => {
        const elapsed = now - startPerf;
        const evalState = evaluateLightingTransition(transitionType, elapsed, durationMs, tintColor);
        setTransitionOverlay(evalState);
        if (evalState.active) {
          rafRef.current = requestAnimationFrame(step);
        } else {
          rafRef.current = null;
        }
      };

      rafRef.current = requestAnimationFrame(step);
    },
    [lighting, onChangeLighting, stopTransition],
  );

  const updateLighting = useCallback(
    (patch: Partial<LightingSettings>) => {
      onChangeLighting({ ...lighting, ...patch });
    },
    [lighting, onChangeLighting],
  );

  const resetLighting = useCallback(() => {
    onChangeLighting({
      ...DEFAULT_LIGHTING_SETTINGS,
      variant: lighting.variant,
    });
  }, [lighting.variant, onChangeLighting]);

  return {
    transitionOverlay,
    triggerVariantTransition,
    updateLighting,
    resetLighting,
  };
}
