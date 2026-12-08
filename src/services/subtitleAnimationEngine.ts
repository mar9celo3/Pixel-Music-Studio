import type { SubtitleStyle } from '../types/style';

export interface SubtitleAnimationFrame {
  opacity: number;
  translateX: number;
  translateY: number;
  scale: number;
  /** Ratio 0..1 of characters revealed (used by typewriter animation) */
  visibleCharRatio: number;
  /** Multiplier for glow intensity (used by blink-glow continuous effect) */
  glowMultiplier: number;
  /** Subtle pixel-step blur/sharpness CSS filter when pixel-in/out runs */
  filter: string;
}

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(1, value));
}

function easeOutCubic(t: number): number {
  const x = clamp01(t);
  return 1 - Math.pow(1 - x, 3);
}

function easeInCubic(t: number): number {
  const x = clamp01(t);
  return x * x * x;
}

function easeOutBack(t: number): number {
  const x = clamp01(t);
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
}

/**
 * Deterministically computes the exact visual animation frame from authoritative audio time.
 * Because output depends purely on (style, elapsedMs, blockDurationMs), animations never restart
 * on unrelated React renders and always reflect the exact playhead state on pause/seek/scrub.
 */
export function computeAnimationFrame(
  style: SubtitleStyle,
  elapsedMs: number,
  blockDurationMs: number,
): SubtitleAnimationFrame {
  const safeDuration = Math.max(100, Number.isFinite(blockDurationMs) ? blockDurationMs : 2500);
  const safeElapsed = Math.max(0, Number.isFinite(elapsedMs) ? elapsedMs : 0);
  const intensity = Math.max(0.2, Math.min(2.5, style.animationIntensity || 1));
  const speed = Math.max(0.25, Math.min(3, style.animationSpeed || 1));
  const delayMs = Math.max(0, Math.min(safeDuration * 0.5, style.animationDelayMs || 0));

  let opacity = 1;
  let translateX = 0;
  let translateY = 0;
  let scale = 1;
  let visibleCharRatio = 1;
  let glowMultiplier = 1;
  let filter = 'none';

  const effectiveElapsed = safeElapsed - delayMs;

  // 1. Entrance Animation
  if (style.entranceAnimation !== 'none') {
    const enterDur = Math.max(60, (style.entranceDurationMs || 350) / speed);

    if (effectiveElapsed < 0) {
      opacity = 0;
      if (style.entranceAnimation === 'typewriter') {
        visibleCharRatio = 0;
      }
    } else if (effectiveElapsed < enterDur) {
      const p = clamp01(effectiveElapsed / enterDur);
      const eased = easeOutCubic(p);

      switch (style.entranceAnimation) {
        case 'fade':
          opacity = eased;
          break;
        case 'slide-up':
          opacity = eased;
          translateY += (1 - eased) * 28 * intensity;
          break;
        case 'slide-down':
          opacity = eased;
          translateY -= (1 - eased) * 28 * intensity;
          break;
        case 'slide-left':
          opacity = eased;
          translateX += (1 - eased) * 44 * intensity;
          break;
        case 'slide-right':
          opacity = eased;
          translateX -= (1 - eased) * 44 * intensity;
          break;
        case 'zoom-in':
          opacity = eased;
          scale *= 0.65 + 0.35 * eased;
          break;
        case 'bounce': {
          const back = easeOutBack(p);
          opacity = clamp01(p * 2.5);
          scale *= 0.55 + 0.45 * back;
          translateY += (1 - back) * 14 * intensity;
          break;
        }
        case 'typewriter':
          opacity = 1;
          visibleCharRatio = p;
          break;
        case 'pixel-in': {
          // Stepped 5-frame retro 16-bit quantization
          const steps = 5;
          const quantized = Math.floor(p * steps) / steps;
          opacity = Math.max(0.15, quantized);
          scale *= 0.85 + 0.15 * quantized;
          const blurPx = (1 - quantized) * 3.5 * intensity;
          if (blurPx > 0.2) {
            filter = `blur(${blurPx.toFixed(1)}px)`;
          }
          break;
        }
      }
    }
  }

  // 2. Exit Animation (respecting block end time)
  const remainingMs = safeDuration - safeElapsed;
  if (style.exitAnimation !== 'none') {
    const exitDur = Math.max(60, (style.exitDurationMs || 300) / speed);
    if (remainingMs <= exitDur) {
      const exitProgress = clamp01(1 - remainingMs / exitDur);
      const easedExit = easeInCubic(exitProgress);

      switch (style.exitAnimation) {
        case 'fade':
          opacity *= 1 - easedExit;
          break;
        case 'slide-down':
          opacity *= 1 - easedExit;
          translateY += easedExit * 26 * intensity;
          break;
        case 'slide-up':
          opacity *= 1 - easedExit;
          translateY -= easedExit * 26 * intensity;
          break;
        case 'zoom-out':
          opacity *= 1 - easedExit;
          scale *= 1 - 0.35 * easedExit;
          break;
        case 'pixel-out': {
          const steps = 5;
          const quantized = Math.ceil(exitProgress * steps) / steps;
          opacity *= Math.max(0, 1 - quantized);
          const blurPx = quantized * 3.5 * intensity;
          if (blurPx > 0.2) {
            filter = `blur(${blurPx.toFixed(1)}px)`;
          }
          break;
        }
      }
    }
  }

  // 3. Continuous Effects (runs across the active cue; obeys repeat toggle)
  if (style.continuousEffect !== 'none' && effectiveElapsed >= 0) {
    const cycleMs = 1200 / speed;
    const shouldRun = style.animationRepeat || effectiveElapsed <= cycleMs;
    if (shouldRun) {
      const phase = ((effectiveElapsed % cycleMs) / cycleMs) * Math.PI * 2;

      switch (style.continuousEffect) {
        case 'pulse':
          scale *= 1 + Math.sin(phase) * 0.045 * intensity;
          break;
        case 'blink-glow':
          glowMultiplier = 0.55 + (0.5 + 0.5 * Math.sin(phase * 1.5)) * 0.9 * intensity;
          break;
        case 'vibrate': {
          const fastPhase = (effectiveElapsed / (90 / speed)) * Math.PI * 2;
          translateX += Math.sin(fastPhase) * 2.2 * intensity;
          translateY += Math.cos(fastPhase * 1.3) * 1.6 * intensity;
          break;
        }
        case 'float':
          translateY += Math.sin(phase) * 7 * intensity;
          break;
        case 'rhythmic-bounce': {
          const beat = Math.abs(Math.sin(phase));
          translateY -= beat * 9 * intensity;
          scale *= 1 + beat * 0.03 * intensity;
          break;
        }
      }
    }
  }

  return {
    opacity: clamp01(opacity),
    translateX: Math.round(translateX * 100) / 100,
    translateY: Math.round(translateY * 100) / 100,
    scale: Math.max(0.1, Math.round(scale * 1000) / 1000),
    visibleCharRatio: clamp01(visibleCharRatio),
    glowMultiplier: Math.max(0.1, Math.round(glowMultiplier * 100) / 100),
    filter,
  };
}

/**
 * Slices text cleanly for typewriter reveal while preserving line breaks.
 */
export function applyTypewriterReveal(text: string, visibleCharRatio: number): string {
  if (visibleCharRatio >= 0.999) return text;
  if (visibleCharRatio <= 0) return '';
  const chars = Array.from(text);
  const count = Math.max(1, Math.ceil(chars.length * visibleCharRatio));
  return chars.slice(0, count).join('');
}
