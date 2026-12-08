/**
 * Spritesheet metadata and Character Library item types.
 */

import type { AnimationCategory, CharacterAnimationDef } from './animation';

export interface SpritesheetMetadata {
  frameWidth: number;
  frameHeight: number;
  columns: number;
  rows: number;
  imageWidth: number;
  imageHeight: number;
  totalFrames: number;
  mimeType: string;
  fileName: string;
}

export interface CharacterLibraryItem {
  id: string;
  name: string;
  description: string;
  /** Clearly marks provisional demo characters vs user-imported characters */
  isDemo: boolean;
  isCustom: boolean;
  available: boolean;
  /** Set when a project references a custom spritesheet not found in local IndexedDB */
  missingAsset?: boolean;
  spritesheet: SpritesheetMetadata;
  defaultScale: number;
  defaultFps: number;
  animations: Partial<Record<AnimationCategory, CharacterAnimationDef>>;
  /** Art fidelity tier for built-in or tagged characters ('16bit', '32bit', or 'hd' Alta Calidad) */
  bitDepth?: '16bit' | '32bit' | 'hd';
  /** Optional default stage coordinates (e.g. centered logo at { x: 50, y: 50 }) */
  defaultPosition?: { x: number; y: number };
  /** Small preview thumbnail data URL (single frame only — never full sheet in localStorage) */
  thumbnailDataUrl?: string;
  createdAt: string;
}

export interface CustomSpritesheetAssetRecord {
  libraryId: string;
  blob: Blob;
  fileName: string;
  mimeType: string;
  updatedAt: string;
}
