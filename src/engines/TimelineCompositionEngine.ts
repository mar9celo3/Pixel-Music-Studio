/**
 * TimelineCompositionEngine — Pure deterministic frame evaluator for Studio Timeline.
 *
 * Given a TimelineProjectData and an exact timestamp globalTimeSec, computes every active
 * audio, scene, character, subtitle, effect, and overlay layer strictly respecting:
 * - Track visibility, track ordering, track mute/volume
 * - Clip startSec / endSec bounds and clip visibility
 * - Keyframe interpolation at globalTimeSec
 * - Clip transitions (in / out) and audio fadeIn / fadeOut envelopes
 *
 * Completely decoupled from DOM/React so Stage 6 MP4 Video Export can reconstruct any frame t
 * deterministically without running a live UI.
 */

import type { StageCharacterInstance } from '../types/character';
import type { EnvironmentEffectConfig } from '../types/environmentEffect';
import type { LightingVariantId } from '../types/lighting';
import type { SubtitleBlock } from '../types/subtitle';
import type {
  AudioClipConfig,
  OverlayClipConfig,
  TimelineClip,
  TimelineProjectData,
  TimelineTrack,
} from '../types/timeline';
import {
  evaluateClipPropertyAtTime,
  getClipBasePropertyValue,
} from './KeyframeEngine';
import {
  evaluateClipTransitionAtTime,
  type EvaluatedTransitionVisual,
} from './TimelineTransitionEngine';
import { DEFAULT_DANCE_SYNC_SETTINGS } from './DanceSyncEngine';
import { DEFAULT_LIP_SYNC_SETTINGS } from './LipSyncEngine';
import { ENVIRONMENT_EFFECT_CATALOG } from './ParticleEngine';

export interface EvaluatedAudioClip {
  clipId: string;
  trackId: string;
  config: AudioClipConfig;
  /** Effective volume 0..1 after track volume, mute, keyframe volume, and fade-in/out */
  effectiveVolume: number;
  /** Target source playback timestamp in seconds */
  sourceTimeSec: number;
  muted: boolean;
}

export interface EvaluatedSceneLayer {
  clipId: string;
  sceneId: string;
  variant: LightingVariantId;
  parallaxEnabled: boolean;
  parallaxIntensity: number;
  animationEnabled: boolean;
  opacity: number;
  transition: EvaluatedTransitionVisual;
}

export interface EvaluatedOverlayLayer {
  clipId: string;
  name: string;
  config: OverlayClipConfig;
  x: number;
  y: number;
  scale: number;
  rotation: number;
  opacity: number;
  transition: EvaluatedTransitionVisual;
}

export interface EvaluatedTimelineFrame {
  timeSec: number;
  activeAudioClips: EvaluatedAudioClip[];
  /** Effective main audio gain multiplier (0..1) and mute flag for AudioEngineService */
  mainAudioGain: number;
  mainAudioMuted: boolean;
  /** Primary active scenario clip (highest priority visible scene track at timeSec) */
  activeScene: EvaluatedSceneLayer | null;
  /** Active characters mapped directly to StageCharacterInstance for PixiJS CharacterPreviewLayer */
  activeCharacters: StageCharacterInstance[];
  /** Active subtitle block (synced with Stage 2 blocks) + opacity multiplier */
  activeSubtitle: {
    clipId: string;
    block: SubtitleBlock;
    opacity: number;
    transition: EvaluatedTransitionVisual;
  } | null;
  /** Active ambient effects mapped directly to Stage 4 EnvironmentEffectConfig */
  activeEffects: EnvironmentEffectConfig[];
  /** Layer 8 extra visual overlays */
  activeOverlays: EvaluatedOverlayLayer[];
}

function isClipActiveAtTime(clip: TimelineClip, timeSec: number): boolean {
  if (!clip.visible) return false;
  return timeSec >= clip.startSec - 0.0005 && timeSec <= clip.endSec + 0.0005;
}

function computeAudioFadeMultiplier(clip: TimelineClip, localTimeSec: number): number {
  const cfg = clip.audioConfig;
  if (!cfg) return 1;
  let mul = 1;
  if (cfg.fadeInSec > 0.01 && localTimeSec < cfg.fadeInSec) {
    mul = Math.min(mul, Math.max(0, localTimeSec / cfg.fadeInSec));
  }
  const remaining = clip.durationSec - localTimeSec;
  if (cfg.fadeOutSec > 0.01 && remaining < cfg.fadeOutSec) {
    mul = Math.min(mul, Math.max(0, remaining / cfg.fadeOutSec));
  }
  return Math.max(0, Math.min(1, mul));
}

/**
 * Deterministically evaluates all 8 composition layers of the Studio Timeline at globalTimeSec.
 */
export function evaluateTimelineAtTime(
  timeline: TimelineProjectData,
  globalTimeSec: number,
  subtitleBlocksById: ReadonlyMap<string, SubtitleBlock>,
): EvaluatedTimelineFrame {
  const safeTime = Math.max(0, globalTimeSec);
  const trackMap = new Map<string, TimelineTrack>();
  for (const t of timeline.tracks) {
    trackMap.set(t.id, t);
  }

  // Sort tracks by vertical order (higher index or earlier order -> deterministic layering)
  const visibleClips = timeline.clips.filter((clip) => {
    const track = trackMap.get(clip.trackId);
    if (!track || !track.visible) return false;
    return isClipActiveAtTime(clip, safeTime);
  });

  // 1. AUDIO CLIPS
  const activeAudioClips: EvaluatedAudioClip[] = [];
  for (const clip of visibleClips) {
    if (clip.type !== 'audio' || !clip.audioConfig) continue;
    const track = trackMap.get(clip.trackId)!;
    const localTime = Math.max(0, safeTime - clip.startSec);
    const muted = track.muted || clip.audioConfig.muted;
    const kfVolume = evaluateClipPropertyAtTime(
      clip,
      'volume',
      safeTime,
      getClipBasePropertyValue(clip, 'volume'),
    );
    const fadeMul = computeAudioFadeMultiplier(clip, localTime);
    const effectiveVolume = muted
      ? 0
      : Math.max(0, Math.min(1, kfVolume * track.volume * fadeMul));

    let sourceTimeSec = clip.audioConfig.trimStartSec + localTime;
    if (clip.audioConfig.loop && clip.audioConfig.sourceDurationSec > 0.1) {
      sourceTimeSec =
        clip.audioConfig.trimStartSec +
        (localTime % Math.max(0.1, clip.audioConfig.sourceDurationSec - clip.audioConfig.trimStartSec));
    }

    activeAudioClips.push({
      clipId: clip.id,
      trackId: clip.trackId,
      config: clip.audioConfig,
      effectiveVolume: Number(effectiveVolume.toFixed(3)),
      sourceTimeSec: Number(sourceTimeSec.toFixed(3)),
      muted,
    });
  }

  const mainAudio =
    activeAudioClips.find((a) => a.config.audioRole === 'main') ?? activeAudioClips[0] ?? null;

  // 2. SCENARIO CLIPS (pick top-most / latest-starting active scene clip)
  const sceneClips = visibleClips
    .filter((c) => c.type === 'scene' && c.sceneConfig)
    .sort((a, b) => {
      const ta = trackMap.get(a.trackId)?.order ?? 0;
      const tb = trackMap.get(b.trackId)?.order ?? 0;
      if (ta !== tb) return tb - ta;
      return b.startSec - a.startSec;
    });

  let activeScene: EvaluatedSceneLayer | null = null;
  if (sceneClips.length > 0) {
    const primary = sceneClips[0];
    const cfg = primary.sceneConfig!;
    const kfOpacity = evaluateClipPropertyAtTime(primary, 'opacity', safeTime, cfg.opacity);
    const transition = evaluateClipTransitionAtTime(primary, safeTime);
    activeScene = {
      clipId: primary.id,
      sceneId: cfg.sceneId,
      variant: cfg.variant,
      parallaxEnabled: cfg.parallaxEnabled,
      parallaxIntensity: cfg.parallaxIntensity,
      animationEnabled: cfg.animationEnabled,
      opacity: Math.max(0, Math.min(1, kfOpacity * transition.opacity)),
      transition,
    };
  }

  // 3. CHARACTER CLIPS -> StageCharacterInstance[] (reuses Stage 3 PixiJS CharacterPreviewLayer!)
  const characterClips = visibleClips
    .filter((c) => c.type === 'character' && c.characterConfig)
    .sort((a, b) => (a.characterConfig!.zIndex ?? 0) - (b.characterConfig!.zIndex ?? 0));

  const activeCharacters: StageCharacterInstance[] = characterClips.map((clip, idx) => {
    const cfg = clip.characterConfig!;
    const transition = evaluateClipTransitionAtTime(clip, safeTime);
    const x = evaluateClipPropertyAtTime(clip, 'x', safeTime, cfg.x);
    const y = evaluateClipPropertyAtTime(clip, 'y', safeTime, cfg.y);
    const scale = evaluateClipPropertyAtTime(clip, 'scale', safeTime, cfg.scale);
    const rotation = evaluateClipPropertyAtTime(clip, 'rotation', safeTime, cfg.rotation);
    const opacity =
      evaluateClipPropertyAtTime(clip, 'opacity', safeTime, cfg.opacity) * transition.opacity;

    return {
      id: clip.id,
      libraryId: cfg.libraryId,
      name: clip.name,
      x: Math.max(0, Math.min(100, x)),
      y: Math.max(0, Math.min(100, y)),
      scale: Math.max(0.2, Math.min(4, scale)),
      rotation: Math.max(-180, Math.min(180, rotation)),
      flipX: cfg.flipX,
      opacity: Math.max(0, Math.min(1, opacity)),
      zIndex: cfg.zIndex ?? idx,
      subtitleLayer: 'behind-subtitles',
      currentAnimation: cfg.animation,
      animationSpeed: cfg.animationSpeed,
      loop: true,
      isPlaying: true,
      startFrameOffset: 0,
      controlMode: cfg.autoSyncEnabled ? 'audio-sync' : 'manual',
      autoSyncEnabled: cfg.autoSyncEnabled,
      manualOverrideAnimation: cfg.autoSyncEnabled ? null : cfg.animation,
      lipSync: { ...DEFAULT_LIP_SYNC_SETTINGS, enabled: cfg.autoSyncEnabled },
      danceSync: { ...DEFAULT_DANCE_SYNC_SETTINGS, enabled: cfg.autoSyncEnabled },
    };
  });

  // 4. SUBTITLE CLIPS (1:1 synced with Stage 2 blocks!)
  const subtitleClips = visibleClips
    .filter((c) => c.type === 'subtitle' && c.subtitleConfig)
    .sort((a, b) => b.startSec - a.startSec);

  let activeSubtitle: EvaluatedTimelineFrame['activeSubtitle'] = null;
  if (subtitleClips.length > 0) {
    const subClip = subtitleClips[0];
    const cfg = subClip.subtitleConfig!;
    const transition = evaluateClipTransitionAtTime(subClip, safeTime);
    const kfOpacity = evaluateClipPropertyAtTime(subClip, 'opacity', safeTime, cfg.opacity);
    const linked = subtitleBlocksById.get(cfg.subtitleBlockId);
    const resolvedBlock: SubtitleBlock = linked
      ? {
          ...linked,
          startMs: Math.round(subClip.startSec * 1000),
          endMs: Math.round(subClip.endSec * 1000),
        }
      : {
          id: cfg.subtitleBlockId || subClip.id,
          index: 1,
          startMs: Math.round(subClip.startSec * 1000),
          endMs: Math.round(subClip.endSec * 1000),
          text: cfg.text,
          validationStatus: 'valid',
          issues: [],
        };

    activeSubtitle = {
      clipId: subClip.id,
      block: resolvedBlock,
      opacity: Math.max(0, Math.min(1, kfOpacity * transition.opacity)),
      transition,
    };
  }

  // 5. AMBIENT EFFECT CLIPS -> EnvironmentEffectConfig[] (reuses Stage 4 EnvironmentEngine!)
  const activeEffects: EnvironmentEffectConfig[] = visibleClips
    .filter((c) => c.type === 'effect' && c.effectConfig)
    .map((clip) => {
      const cfg = clip.effectConfig!;
      const transition = evaluateClipTransitionAtTime(clip, safeTime);
      const intensity = evaluateClipPropertyAtTime(clip, 'effectIntensity', safeTime, cfg.intensity);
      const opacity =
        evaluateClipPropertyAtTime(clip, 'opacity', safeTime, cfg.opacity) * transition.opacity;
      const catalogEntry = ENVIRONMENT_EFFECT_CATALOG.find((e) => e.type === cfg.effectType);

      return {
        id: clip.id,
        type: cfg.effectType,
        category: catalogEntry?.category ?? 'climate',
        enabled: true,
        intensity: Math.max(0.1, Math.min(2, intensity)),
        speed: cfg.speed,
        amount: cfg.amount,
        size: cfg.size,
        opacity: Math.max(0.02, Math.min(1, opacity)),
        placement: cfg.placement,
        titleText: cfg.titleText ?? catalogEntry?.defaultConfig.titleText,
        titleColor: cfg.titleColor ?? catalogEntry?.defaultConfig.titleColor,
        positionX: cfg.positionX ?? catalogEntry?.defaultConfig.positionX,
        positionY: cfg.positionY ?? catalogEntry?.defaultConfig.positionY,
      };
    });

  // 6. EXTRA VISUAL OVERLAYS (Layer 8)
  const activeOverlays: EvaluatedOverlayLayer[] = visibleClips
    .filter((c) => c.type === 'overlay' && c.overlayConfig)
    .map((clip) => {
      const cfg = clip.overlayConfig!;
      const transition = evaluateClipTransitionAtTime(clip, safeTime);
      return {
        clipId: clip.id,
        name: clip.name,
        config: cfg,
        x: evaluateClipPropertyAtTime(clip, 'x', safeTime, cfg.x),
        y: evaluateClipPropertyAtTime(clip, 'y', safeTime, cfg.y),
        scale: evaluateClipPropertyAtTime(clip, 'scale', safeTime, cfg.scale),
        rotation: evaluateClipPropertyAtTime(clip, 'rotation', safeTime, cfg.rotation),
        opacity: Math.max(
          0,
          Math.min(1, evaluateClipPropertyAtTime(clip, 'opacity', safeTime, cfg.opacity) * transition.opacity),
        ),
        transition,
      };
    });

  return {
    timeSec: safeTime,
    activeAudioClips,
    mainAudioGain: mainAudio ? mainAudio.effectiveVolume : 1,
    mainAudioMuted: mainAudio ? mainAudio.muted : false,
    activeScene,
    activeCharacters,
    activeSubtitle,
    activeEffects,
    activeOverlays,
  };
}
