/**
 * Timed character action events prepared for Stage 4+ multi-track timeline.
 */

import type { AnimationCategory } from './animation';

export interface CharacterTimedAction {
  id: string;
  characterInstanceId: string;
  /** Start time in milliseconds relative to the song */
  startMs: number;
  /** End time in milliseconds relative to the song */
  endMs: number;
  animation: AnimationCategory;
  /** Speed multiplier (0.25..3.0) */
  speed: number;
  /** Higher priority wins when two timed actions overlap for the same character */
  priority: number;
}
