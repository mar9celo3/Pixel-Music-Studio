/**
 * Project domain types for Pixel Music Studio.
 * Includes extension points for Stage 2+ (PixiJS scenes, spritesheets, timeline tracks, FFmpeg export).
 */

import type { SubtitleBlock, SubtitleVisualSettings } from './subtitle';
import type { PreviewAspectRatio, SubtitleStyle, SubtitleStylePreset } from './style';
import type { CharacterAssetManifestEntry, StageCharacterInstance } from './character';
import type { CharacterTimedAction } from './characterAction';
import type { ActiveSceneComposition, SceneAssetManifestEntry } from './scene';
import type { TimelineProjectData } from './timeline';

export type ProjectSaveStatus = 'unsaved' | 'saved' | 'modified' | 'saving';

export interface StageFutureExtensions {
  /** Stage 4+ active pixel art scenario preset ID */
  sceneId?: string | null;
  /** Reserved for Stage 4+: Ambient environment effects config */
  ambientEffects?: unknown[];
  /** Reserved for Stage 5+: Multi-track timeline markers */
  timelineVersion?: number;
}

export interface ProjectData {
  id: string;
  schemaVersion: number;
  name: string;
  createdAt: string;
  updatedAt: string;
  /** Audio file metadata only — never store raw MP3 blobs in localStorage */
  audioFileName: string | null;
  audioDurationSec: number;
  /** Subtitle metadata and blocks */
  subtitleFileName: string | null;
  subtitles: SubtitleBlock[];
  /** Stage 1 legacy basic visual settings (kept synced for compatibility) */
  visualSettings: SubtitleVisualSettings;
  /** Stage 2 advanced global subtitle style */
  globalStyle: SubtitleStyle;
  /** Stage 2 preview aspect ratio (16:9, 9:16, 1:1) */
  previewAspectRatio: PreviewAspectRatio;
  /** Stage 2 safe-area guides visibility */
  showSafeGuides: boolean;
  /** Stage 2 user favorite hex colors */
  favoriteColors: string[];
  /** Stage 2 user saved custom style presets */
  customPresets: SubtitleStylePreset[];
  /** Stage 3 stage character instances (metadata only — spritesheet images live in IndexedDB) */
  characters: StageCharacterInstance[];
  /** Stage 3 timed character animation actions */
  characterActions: CharacterTimedAction[];
  /** Stage 3 lightweight asset manifest for detecting missing custom spritesheets on project open */
  characterAssetManifest: CharacterAssetManifestEntry[];
  /** Stage 4 scenario composition (lightweight JSON only — custom images live in IndexedDB) */
  sceneComposition?: ActiveSceneComposition;
  /** Stage 4 lightweight asset manifest for detecting missing custom scene images */
  sceneAssetManifest?: SceneAssetManifestEntry[];
  /** Stage 5 multi-track Studio Timeline composition (lightweight JSON only) */
  timeline?: TimelineProjectData;
  /** Playback state persisted across sessions */
  playbackPositionSec: number;
  volume: number;
  /** Future-stage architecture hook (Stage 6 Export) */
  extensions?: StageFutureExtensions;
}

export interface SavedProjectSummary {
  id: string;
  name: string;
  audioFileName: string | null;
  subtitleFileName: string | null;
  subtitleCount: number;
  updatedAt: string;
}

export type ToastType = 'success' | 'error' | 'warning' | 'info';

export interface ToastMessage {
  id: string;
  type: ToastType;
  title: string;
  detail?: string;
}
