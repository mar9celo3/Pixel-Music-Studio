/**
 * Animation domain types for 2D pixel art spritesheet characters.
 */

export type AnimationCategory =
  | 'IDLE'
  | 'SINGING'
  | 'DANCING'
  | 'HAPPY'
  | 'JUMP'
  | 'CLAP'
  | 'CELEBRATION'
  | 'WALK'
  | 'INSTRUMENT';

export type AnimationPlaybackMode = 'loop' | 'once';

export type MouthOpenState = 'closed' | 'half' | 'open';

export interface CharacterAnimationDef {
  id: AnimationCategory;
  name: string;
  /** Inclusive zero-based start frame index in the spritesheet grid */
  startFrame: number;
  /** Inclusive zero-based end frame index in the spritesheet grid */
  endFrame: number;
  /** Native frames per second for this animation */
  fps: number;
  /** Whether animation loops continuously */
  loop: boolean;
  /** Playback mode ('loop' continuous or 'once' single-shot) */
  playbackMode: AnimationPlaybackMode;
  /** Optional lip-sync frame mapping (offsets relative to startFrame) for SINGING */
  mouthFrameOffsets?: {
    closed: number;
    half: number;
    open: number;
  };
}

export const ALL_ANIMATION_CATEGORIES: AnimationCategory[] = [
  'IDLE',
  'SINGING',
  'DANCING',
  'HAPPY',
  'JUMP',
  'CLAP',
  'CELEBRATION',
  'WALK',
  'INSTRUMENT',
];

export const ANIMATION_LABELS_ES: Record<AnimationCategory, string> = {
  IDLE: 'Reposo',
  SINGING: 'Cantar',
  DANCING: 'Bailar',
  HAPPY: 'Alegre',
  JUMP: 'Saltar',
  CLAP: 'Aplaudir',
  CELEBRATION: 'Celebrar',
  WALK: 'Caminar',
  INSTRUMENT: 'Instrumento',
};
