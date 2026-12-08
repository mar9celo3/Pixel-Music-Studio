import { useMemo, useState } from 'react';
import {
  Copy,
  Diamond,
  Eye,
  EyeOff,
  Lock,
  Music,
  Plus,
  Sliders,
  Sparkles,
  Trash2,
  Unlock,
} from 'lucide-react';
import {
  evaluateClipPropertyAtTime,
  getAnimatablePropertiesForClip,
  getClipBasePropertyValue,
} from '../../engines/KeyframeEngine';
import { ENVIRONMENT_EFFECT_CATALOG, isSmoothVectorEffect } from '../../engines/ParticleEngine';
import {
  ALL_ANIMATION_CATEGORIES,
  ANIMATION_LABELS_ES,
  type AnimationCategory,
} from '../../types/animation';
import type { EnvironmentEffectPlacement, EnvironmentEffectType } from '../../types/environmentEffect';
import { LIGHTING_VARIANT_LABELS_ES, type LightingVariantId } from '../../types/lighting';
import {
  CLIP_TRANSITION_LABELS_ES,
  KEYFRAME_INTERPOLATION_LABELS_ES,
  KEYFRAME_PROPERTY_LABELS_ES,
  MIN_CLIP_DURATION_SEC,
  TRACK_TYPE_META,
  type ClipTransitionConfig,
  type ClipTransitionType,
  type KeyframeInterpolation,
  type KeyframeProperty,
  type OverlayShapeType,
  type TimelineClip,
} from '../../types/timeline';

interface ClipPropertiesPanelProps {
  clip: TimelineClip | null;
  selectedCount: number;
  playheadSec: number;
  onUpdateClip: (clipId: string, updater: (clip: TimelineClip) => TimelineClip) => void;
  onSetTransition: (clipId: string, edge: 'in' | 'out', config: ClipTransitionConfig) => void;
  onUpsertKeyframe: (
    clipId: string,
    property: KeyframeProperty,
    localTimeSec: number,
    value: number,
    interpolation: KeyframeInterpolation,
  ) => void;
  onDeleteKeyframe: (clipId: string, property: KeyframeProperty, keyframeId: string) => void;
  onMoveKeyframe: (
    clipId: string,
    property: KeyframeProperty,
    keyframeId: string,
    nextLocalTimeSec: number,
  ) => void;
  onDuplicateKeyframe: (clipId: string, property: KeyframeProperty, keyframeId: string) => void;
  onToggleKeyframeTrack: (clipId: string, property: KeyframeProperty, enabled: boolean) => void;
  onSeekToSec: (sec: number) => void;
  onShiftSelectedClips: (deltaSec: number) => void;
  audioDurationSec?: number;
  onAdaptClipToAudio?: (clipId: string) => void;
}

const LIGHTING_VARIANTS: LightingVariantId[] = [
  'morning',
  'day',
  'sunset',
  'night',
  'storm',
  'concert',
  'neon',
  'party',
];

const TRANSITION_TYPES: ClipTransitionType[] = [
  'cut',
  'fade-black',
  'fade-from-black',
  'dissolve',
  'crossfade',
  'slide-horizontal',
  'slide-vertical',
  'zoom-in',
  'zoom-out',
  'flash',
];

const INTERPOLATIONS: KeyframeInterpolation[] = [
  'linear',
  'ease-in',
  'ease-out',
  'ease-in-out',
  'constant',
];

const PROPERTY_BOUNDS: Record<KeyframeProperty, { min: number; max: number; step: number }> = {
  x: { min: 0, max: 100, step: 1 },
  y: { min: 0, max: 100, step: 1 },
  scale: { min: 0.3, max: 3.5, step: 0.05 },
  rotation: { min: -180, max: 180, step: 1 },
  opacity: { min: 0, max: 1, step: 0.02 },
  volume: { min: 0, max: 1, step: 0.02 },
  effectIntensity: { min: 0.1, max: 2, step: 0.05 },
};

export function ClipPropertiesPanel({
  clip,
  selectedCount,
  playheadSec,
  onUpdateClip,
  onSetTransition,
  onUpsertKeyframe,
  onDeleteKeyframe,
  onMoveKeyframe,
  onDuplicateKeyframe,
  onToggleKeyframeTrack,
  onSeekToSec,
  onShiftSelectedClips,
  audioDurationSec = 0,
  onAdaptClipToAudio,
}: ClipPropertiesPanelProps) {
  const [tab, setTab] = useState<'props' | 'keyframes' | 'transitions'>('props');
  const [selectedKfProperty, setSelectedKfProperty] = useState<KeyframeProperty>('x');
  const [selectedInterp, setSelectedInterp] = useState<KeyframeInterpolation>('ease-in-out');

  const animatableProps = useMemo(
    () => (clip ? getAnimatablePropertiesForClip(clip) : []),
    [clip],
  );

  const activeKfProp: KeyframeProperty = animatableProps.includes(selectedKfProperty)
    ? selectedKfProperty
    : (animatableProps[0] ?? 'opacity');

  if (!clip) {
    return (
      <aside
        data-testid="timeline-properties-panel"
        className="flex h-full flex-col items-center justify-center rounded-lg border border-[#233048] bg-[#0d1321] p-4 text-center"
      >
        <Sliders className="mb-2 h-6 w-6 text-[#475569]" aria-hidden="true" />
        <p className="text-xs font-semibold text-[#cbd5e1]">Inspector de clip</p>
        <p className="mt-1 text-[11px] text-[#7f93b2]">
          Selecciona un clip en la línea de tiempo para editar sus propiedades, keyframes y transiciones.
        </p>
      </aside>
    );
  }

  const meta = TRACK_TYPE_META[clip.type];
  const localTimeSec = Math.max(0, Math.min(clip.durationSec, playheadSec - clip.startSec));
  const kfTrack = clip.keyframes.find((t) => t.property === activeKfProp);
  const currentEvaluatedVal = evaluateClipPropertyAtTime(
    clip,
    activeKfProp,
    playheadSec,
    getClipBasePropertyValue(clip, activeKfProp),
  );
  const bounds = PROPERTY_BOUNDS[activeKfProp];

  return (
    <aside
      data-testid="timeline-properties-panel"
      className="flex h-full flex-col overflow-hidden rounded-lg border border-[#233048] bg-[#0d1321]"
    >
      {/* Header */}
      <div className="border-b border-[#1c263b] px-3 py-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <span
              className="h-2.5 w-2.5 shrink-0 rounded-sm"
              style={{ backgroundColor: meta.color }}
            />
            <span className="truncate text-xs font-semibold text-[#eef3fb]">{clip.name}</span>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => onUpdateClip(clip.id, (c) => ({ ...c, visible: !c.visible }))}
              title={clip.visible ? 'Ocultar clip' : 'Mostrar clip'}
              className="rounded p-1 text-[#9fb0cb] hover:bg-[#1a253b] hover:text-[#eef3fb]"
            >
              {clip.visible ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5 text-[#f87171]" />}
            </button>
            <button
              type="button"
              onClick={() => onUpdateClip(clip.id, (c) => ({ ...c, locked: !c.locked }))}
              title={clip.locked ? 'Desbloquear clip' : 'Bloquear clip'}
              className="rounded p-1 text-[#9fb0cb] hover:bg-[#1a253b] hover:text-[#eef3fb]"
            >
              {clip.locked ? <Lock className="h-3.5 w-3.5 text-[#f59e0b]" /> : <Unlock className="h-3.5 w-3.5" />}
            </button>
          </div>
        </div>

        <div className="mt-1 flex items-center justify-between text-[10px] text-[#7f93b2]">
          <span>{meta.label}</span>
          <span className="font-mono-tabular">
            {clip.startSec.toFixed(2)}s → {clip.endSec.toFixed(2)}s ({clip.durationSec.toFixed(2)}s)
          </span>
        </div>

        {selectedCount > 1 && (
          <div className="mt-1.5 flex items-center justify-between rounded bg-[#111827] px-2 py-1 text-[10px] text-[#7dd3fc]">
            <span>{selectedCount} clips seleccionados</span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => onShiftSelectedClips(-0.5)}
                className="rounded border border-[#233048] px-1.5 py-0.5 hover:bg-[#1c2942]"
              >
                -0.5s
              </button>
              <button
                type="button"
                onClick={() => onShiftSelectedClips(0.5)}
                className="rounded border border-[#233048] px-1.5 py-0.5 hover:bg-[#1c2942]"
              >
                +0.5s
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Sub-tabs */}
      <div className="grid grid-cols-3 gap-1 border-b border-[#1c263b] bg-[#0a0f1c] p-1">
        <button
          type="button"
          onClick={() => setTab('props')}
          data-testid="inspector-tab-props"
          className={`flex items-center justify-center gap-1 rounded py-1 text-[10px] font-semibold ${
            tab === 'props' ? 'bg-[#1c2942] text-[#eef3fb]' : 'text-[#8ea1be] hover:text-[#eef3fb]'
          }`}
        >
          <Sliders className="h-3 w-3" />
          <span>Propiedades</span>
        </button>
        <button
          type="button"
          onClick={() => setTab('keyframes')}
          data-testid="inspector-tab-keyframes"
          className={`flex items-center justify-center gap-1 rounded py-1 text-[10px] font-semibold ${
            tab === 'keyframes'
              ? 'bg-[#1c2942] text-[#fde047]'
              : 'text-[#8ea1be] hover:text-[#eef3fb]'
          }`}
        >
          <Diamond className="h-3 w-3" />
          <span>Keyframes</span>
        </button>
        <button
          type="button"
          onClick={() => setTab('transitions')}
          data-testid="inspector-tab-transitions"
          className={`flex items-center justify-center gap-1 rounded py-1 text-[10px] font-semibold ${
            tab === 'transitions'
              ? 'bg-[#1c2942] text-[#c4b5fd]'
              : 'text-[#8ea1be] hover:text-[#eef3fb]'
          }`}
        >
          <Sparkles className="h-3 w-3" />
          <span>Transición</span>
        </button>
      </div>

      {/* Body */}
      <div className="flex-1 space-y-3 overflow-y-auto p-3 text-xs">
        {tab === 'props' && (
          <>
            {/* Universal Timing */}
            <div className="grid grid-cols-2 gap-2">
              <label className="space-y-1">
                <span className="block text-[10px] text-[#8ea1be]">Inicio (s)</span>
                <input
                  type="number"
                  step="0.1"
                  min="0"
                  value={Number(clip.startSec.toFixed(2))}
                  onChange={(e) => {
                    const val = Math.max(0, Number(e.target.value) || 0);
                    onUpdateClip(clip.id, (c) => ({
                      ...c,
                      startSec: val,
                      endSec: Math.round((val + c.durationSec) * 1000) / 1000,
                    }));
                  }}
                  data-testid="prop-clip-start"
                  className="w-full rounded border border-[#233048] bg-[#111827] px-2 py-1 font-mono-tabular text-[11px] text-[#eef3fb]"
                />
              </label>
              <label className="space-y-1">
                <span className="block text-[10px] text-[#8ea1be]">Duración (s)</span>
                <input
                  type="number"
                  step="0.1"
                  min={MIN_CLIP_DURATION_SEC}
                  value={Number(clip.durationSec.toFixed(2))}
                  onChange={(e) => {
                    const dur = Math.max(MIN_CLIP_DURATION_SEC, Number(e.target.value) || 1);
                    onUpdateClip(clip.id, (c) => ({
                      ...c,
                      durationSec: dur,
                      endSec: Math.round((c.startSec + dur) * 1000) / 1000,
                    }));
                  }}
                  data-testid="prop-clip-duration"
                  className="w-full rounded border border-[#233048] bg-[#111827] px-2 py-1 font-mono-tabular text-[11px] text-[#eef3fb]"
                />
              </label>
            </div>

            {onAdaptClipToAudio &&
              audioDurationSec > 0 &&
              (clip.type === 'scene' ||
                clip.type === 'character' ||
                clip.type === 'effect' ||
                clip.type === 'overlay') && (
                <button
                  type="button"
                  onClick={() => onAdaptClipToAudio(clip.id)}
                  disabled={clip.locked}
                  data-testid="clip-adapt-audio-btn"
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded border border-[#22c55e]/60 bg-[#0d2419] px-2.5 py-1.5 text-[11px] font-semibold text-[#86efac] transition-colors hover:bg-[#143726] disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <Music className="h-3.5 w-3.5 text-[#4ade80]" aria-hidden="true" />
                  <span>Adaptar duración al audio ({audioDurationSec.toFixed(1)}s)</span>
                </button>
              )}

            {/* AUDIO CLIP CONTROLS */}
            {clip.type === 'audio' && clip.audioConfig && (
              <div className="space-y-2.5 border-t border-[#1c263b] pt-2.5">
                <label className="block space-y-1">
                  <div className="flex justify-between text-[10px] text-[#8ea1be]">
                    <span>Volumen</span>
                    <span className="font-mono-tabular text-[#86efac]">
                      {Math.round(clip.audioConfig.volume * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="1"
                    step="0.02"
                    value={clip.audioConfig.volume}
                    onChange={(e) => {
                      const volume = Number(e.target.value);
                      onUpdateClip(clip.id, (c) => ({
                        ...c,
                        audioConfig: c.audioConfig ? { ...c.audioConfig, volume } : undefined,
                      }));
                    }}
                    className="w-full accent-[#22c55e]"
                  />
                </label>

                <div className="grid grid-cols-2 gap-2">
                  <label className="space-y-1">
                    <span className="block text-[10px] text-[#8ea1be]">Fade In (s)</span>
                    <input
                      type="number"
                      min="0"
                      max="10"
                      step="0.1"
                      value={clip.audioConfig.fadeInSec}
                      onChange={(e) => {
                        const fadeInSec = Math.max(0, Number(e.target.value) || 0);
                        onUpdateClip(clip.id, (c) => ({
                          ...c,
                          audioConfig: c.audioConfig ? { ...c.audioConfig, fadeInSec } : undefined,
                        }));
                      }}
                      className="w-full rounded border border-[#233048] bg-[#111827] px-2 py-1 font-mono-tabular text-[11px] text-[#eef3fb]"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="block text-[10px] text-[#8ea1be]">Fade Out (s)</span>
                    <input
                      type="number"
                      min="0"
                      max="10"
                      step="0.1"
                      value={clip.audioConfig.fadeOutSec}
                      onChange={(e) => {
                        const fadeOutSec = Math.max(0, Number(e.target.value) || 0);
                        onUpdateClip(clip.id, (c) => ({
                          ...c,
                          audioConfig: c.audioConfig ? { ...c.audioConfig, fadeOutSec } : undefined,
                        }));
                      }}
                      className="w-full rounded border border-[#233048] bg-[#111827] px-2 py-1 font-mono-tabular text-[11px] text-[#eef3fb]"
                    />
                  </label>
                </div>

                <label className="flex items-center justify-between text-[11px] text-[#cbd5e1]">
                  <span>Silenciar clip</span>
                  <input
                    type="checkbox"
                    checked={clip.audioConfig.muted}
                    onChange={(e) =>
                      onUpdateClip(clip.id, (c) => ({
                        ...c,
                        audioConfig: c.audioConfig
                          ? { ...c.audioConfig, muted: e.target.checked }
                          : undefined,
                      }))
                    }
                    className="accent-[#22c55e]"
                  />
                </label>

                <label className="flex items-center justify-between text-[11px] text-[#cbd5e1]">
                  <span>Repetir en bucle (Loop)</span>
                  <input
                    type="checkbox"
                    checked={clip.audioConfig.loop}
                    onChange={(e) =>
                      onUpdateClip(clip.id, (c) => ({
                        ...c,
                        audioConfig: c.audioConfig
                          ? { ...c.audioConfig, loop: e.target.checked }
                          : undefined,
                      }))
                    }
                    className="accent-[#22c55e]"
                  />
                </label>
              </div>
            )}

            {/* SCENE CLIP CONTROLS */}
            {clip.type === 'scene' && clip.sceneConfig && (
              <div className="space-y-2.5 border-t border-[#1c263b] pt-2.5">
                <label className="block space-y-1">
                  <span className="block text-[10px] text-[#8ea1be]">Variante de iluminación</span>
                  <select
                    value={clip.sceneConfig.variant}
                    onChange={(e) => {
                      const variant = e.target.value as LightingVariantId;
                      onUpdateClip(clip.id, (c) => ({
                        ...c,
                        sceneConfig: c.sceneConfig ? { ...c.sceneConfig, variant } : undefined,
                      }));
                    }}
                    data-testid="prop-scene-variant"
                    className="w-full rounded border border-[#233048] bg-[#111827] px-2 py-1 text-[11px] text-[#eef3fb]"
                  >
                    {LIGHTING_VARIANTS.map((v) => (
                      <option key={v} value={v}>
                        {LIGHTING_VARIANT_LABELS_ES[v]}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="flex items-center justify-between text-[11px] text-[#cbd5e1]">
                  <span>Parallax activo</span>
                  <input
                    type="checkbox"
                    checked={clip.sceneConfig.parallaxEnabled}
                    onChange={(e) =>
                      onUpdateClip(clip.id, (c) => ({
                        ...c,
                        sceneConfig: c.sceneConfig
                          ? { ...c.sceneConfig, parallaxEnabled: e.target.checked }
                          : undefined,
                      }))
                    }
                    className="accent-[#8b5cf6]"
                  />
                </label>

                <label className="flex items-center justify-between text-[11px] text-[#cbd5e1]">
                  <span>Animación ambiental del fondo</span>
                  <input
                    type="checkbox"
                    checked={clip.sceneConfig.animationEnabled}
                    onChange={(e) =>
                      onUpdateClip(clip.id, (c) => ({
                        ...c,
                        sceneConfig: c.sceneConfig
                          ? { ...c.sceneConfig, animationEnabled: e.target.checked }
                          : undefined,
                      }))
                    }
                    className="accent-[#8b5cf6]"
                  />
                </label>
              </div>
            )}

            {/* CHARACTER CLIP CONTROLS */}
            {clip.type === 'character' && clip.characterConfig && (
              <div className="space-y-2.5 border-t border-[#1c263b] pt-2.5">
                <label className="block space-y-1">
                  <span className="block text-[10px] text-[#8ea1be]">Animación activa</span>
                  <select
                    value={clip.characterConfig.animation}
                    onChange={(e) => {
                      const animation = e.target.value as AnimationCategory;
                      onUpdateClip(clip.id, (c) => ({
                        ...c,
                        characterConfig: c.characterConfig
                          ? { ...c.characterConfig, animation }
                          : undefined,
                      }));
                    }}
                    data-testid="prop-character-animation"
                    className="w-full rounded border border-[#233048] bg-[#111827] px-2 py-1 text-[11px] text-[#eef3fb]"
                  >
                    {ALL_ANIMATION_CATEGORIES.map((anim) => (
                      <option key={anim} value={anim}>
                        {ANIMATION_LABELS_ES[anim]}
                      </option>
                    ))}
                  </select>
                </label>

                <div className="grid grid-cols-2 gap-2">
                  <label className="space-y-1">
                    <span className="block text-[10px] text-[#8ea1be]">
                      Posición X ({Math.round(clip.characterConfig.x)}%)
                    </span>
                    <input
                      type="range"
                      min="5"
                      max="95"
                      value={clip.characterConfig.x}
                      onChange={(e) => {
                        const x = Number(e.target.value);
                        onUpdateClip(clip.id, (c) => ({
                          ...c,
                          characterConfig: c.characterConfig ? { ...c.characterConfig, x } : undefined,
                        }));
                      }}
                      className="w-full accent-[#f59e0b]"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="block text-[10px] text-[#8ea1be]">
                      Posición Y ({Math.round(clip.characterConfig.y)}%)
                    </span>
                    <input
                      type="range"
                      min="15"
                      max="95"
                      value={clip.characterConfig.y}
                      onChange={(e) => {
                        const y = Number(e.target.value);
                        onUpdateClip(clip.id, (c) => ({
                          ...c,
                          characterConfig: c.characterConfig ? { ...c.characterConfig, y } : undefined,
                        }));
                      }}
                      className="w-full accent-[#f59e0b]"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <label className="space-y-1">
                    <span className="block text-[10px] text-[#8ea1be]">
                      Escala ({clip.characterConfig.scale.toFixed(2)}x)
                    </span>
                    <input
                      type="range"
                      min="0.5"
                      max="3"
                      step="0.05"
                      value={clip.characterConfig.scale}
                      onChange={(e) => {
                        const scale = Number(e.target.value);
                        onUpdateClip(clip.id, (c) => ({
                          ...c,
                          characterConfig: c.characterConfig
                            ? { ...c.characterConfig, scale }
                            : undefined,
                        }));
                      }}
                      className="w-full accent-[#f59e0b]"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="block text-[10px] text-[#8ea1be]">
                      Rotación ({Math.round(clip.characterConfig.rotation)}°)
                    </span>
                    <input
                      type="range"
                      min="-180"
                      max="180"
                      value={clip.characterConfig.rotation}
                      onChange={(e) => {
                        const rotation = Number(e.target.value);
                        onUpdateClip(clip.id, (c) => ({
                          ...c,
                          characterConfig: c.characterConfig
                            ? { ...c.characterConfig, rotation }
                            : undefined,
                        }));
                      }}
                      className="w-full accent-[#f59e0b]"
                    />
                  </label>
                </div>

                <label className="flex items-center justify-between text-[11px] text-[#cbd5e1]">
                  <span>Voltear horizontalmente</span>
                  <input
                    type="checkbox"
                    checked={clip.characterConfig.flipX}
                    onChange={(e) =>
                      onUpdateClip(clip.id, (c) => ({
                        ...c,
                        characterConfig: c.characterConfig
                          ? { ...c.characterConfig, flipX: e.target.checked }
                          : undefined,
                      }))
                    }
                    className="accent-[#f59e0b]"
                  />
                </label>

                <label className="flex items-center justify-between text-[11px] text-[#cbd5e1]">
                  <span>Sincronizar canto/baile con audio</span>
                  <input
                    type="checkbox"
                    checked={clip.characterConfig.autoSyncEnabled}
                    onChange={(e) =>
                      onUpdateClip(clip.id, (c) => ({
                        ...c,
                        characterConfig: c.characterConfig
                          ? { ...c.characterConfig, autoSyncEnabled: e.target.checked }
                          : undefined,
                      }))
                    }
                    className="accent-[#f59e0b]"
                  />
                </label>
              </div>
            )}

            {/* SUBTITLE CLIP CONTROLS (Bi-directionally synced with Stage 2!) */}
            {clip.type === 'subtitle' && clip.subtitleConfig && (
              <div className="space-y-2 border-t border-[#1c263b] pt-2.5">
                <label className="block space-y-1">
                  <span className="block text-[10px] text-[#7dd3fc]">
                    Texto del subtítulo (sincronizado con Estudio)
                  </span>
                  <textarea
                    rows={3}
                    value={clip.subtitleConfig.text}
                    onChange={(e) => {
                      const text = e.target.value;
                      const cleanName = text.replace(/<[^>]+>/g, '').trim().slice(0, 34) || clip.name;
                      onUpdateClip(clip.id, (c) => ({
                        ...c,
                        name: cleanName,
                        subtitleConfig: c.subtitleConfig
                          ? { ...c.subtitleConfig, text }
                          : undefined,
                      }));
                    }}
                    data-testid="prop-subtitle-text"
                    className="w-full rounded border border-[#233048] bg-[#111827] p-2 text-[11px] text-[#eef3fb] focus:border-[#38bdf8] focus:outline-none"
                  />
                </label>
              </div>
            )}

            {/* EFFECT CLIP CONTROLS */}
            {clip.type === 'effect' && clip.effectConfig && (
              <div className="space-y-2.5 border-t border-[#1c263b] pt-2.5">
                <label className="block space-y-1">
                  <span className="block text-[10px] text-[#8ea1be]">Tipo de efecto</span>
                  <select
                    value={clip.effectConfig.effectType}
                    onChange={(e) => {
                      const effectType = e.target.value as EnvironmentEffectType;
                      const entry = ENVIRONMENT_EFFECT_CATALOG.find((x) => x.type === effectType);
                      const def = entry?.defaultConfig;
                      onUpdateClip(clip.id, (c) => ({
                        ...c,
                        name: entry?.label ?? effectType,
                        resourceId: effectType,
                        effectConfig: c.effectConfig
                          ? {
                              ...c.effectConfig,
                              effectType,
                              placement: def?.placement ?? c.effectConfig.placement,
                              size: def?.size ?? c.effectConfig.size,
                              amount: def?.amount ?? c.effectConfig.amount,
                              titleText: def?.titleText,
                              titleColor: def?.titleColor,
                              positionX: def?.positionX,
                              positionY: def?.positionY,
                            }
                          : undefined,
                      }));
                    }}
                    className="w-full rounded border border-[#233048] bg-[#111827] px-2 py-1 text-[11px] text-[#eef3fb]"
                  >
                    {ENVIRONMENT_EFFECT_CATALOG.map((fx) => (
                      <option key={fx.type} value={fx.type}>
                        {fx.label}
                      </option>
                    ))}
                  </select>
                </label>

                {clip.effectConfig.effectType === 'top-title' && (
                  <label className="block space-y-1">
                    <span className="block text-[10px] text-[#7dd3fc]">
                      Texto del título superior
                    </span>
                    <input
                      type="text"
                      value={clip.effectConfig.titleText ?? 'MI VIDEOCLIP'}
                      onChange={(e) => {
                        const titleText = e.target.value;
                        onUpdateClip(clip.id, (c) => ({
                          ...c,
                          name: titleText.trim() || 'Título superior',
                          effectConfig: c.effectConfig
                            ? { ...c.effectConfig, titleText }
                            : undefined,
                        }));
                      }}
                      data-testid="prop-effect-title-text"
                      placeholder="Escribe el título superior..."
                      className="w-full rounded border border-[#233048] bg-[#111827] px-2 py-1 text-[11px] text-[#eef3fb] focus:border-[#38bdf8] focus:outline-none"
                    />
                  </label>
                )}

                {isSmoothVectorEffect(clip.effectConfig.effectType) && (
                  <div className="space-y-2 rounded border border-[#1c283f] bg-[#0a0f1c] p-2">
                    <label className="flex items-center justify-between text-[11px] text-[#cbd5e1]">
                      <span>Color / acento</span>
                      <input
                        type="color"
                        value={clip.effectConfig.titleColor ?? '#38bdf8'}
                        onChange={(e) => {
                          const titleColor = e.target.value;
                          onUpdateClip(clip.id, (c) => ({
                            ...c,
                            effectConfig: c.effectConfig
                              ? { ...c.effectConfig, titleColor }
                              : undefined,
                          }));
                        }}
                        data-testid="prop-effect-color"
                        className="h-6 w-10 cursor-pointer rounded border border-[#233048] bg-transparent"
                      />
                    </label>

                    <div className="grid grid-cols-2 gap-2">
                      <label className="space-y-1">
                        <span className="block text-[10px] text-[#8ea1be]">
                          Posición X ({Math.round(clip.effectConfig.positionX ?? 50)}%)
                        </span>
                        <input
                          type="range"
                          min="5"
                          max="95"
                          value={clip.effectConfig.positionX ?? 50}
                          onChange={(e) => {
                            const positionX = Number(e.target.value);
                            onUpdateClip(clip.id, (c) => ({
                              ...c,
                              effectConfig: c.effectConfig
                                ? { ...c.effectConfig, positionX }
                                : undefined,
                            }));
                          }}
                          className="w-full accent-[#ec4899]"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="block text-[10px] text-[#8ea1be]">
                          Posición Y ({Math.round(clip.effectConfig.positionY ?? 50)}%)
                        </span>
                        <input
                          type="range"
                          min="4"
                          max="96"
                          value={clip.effectConfig.positionY ?? 50}
                          onChange={(e) => {
                            const positionY = Number(e.target.value);
                            onUpdateClip(clip.id, (c) => ({
                              ...c,
                              effectConfig: c.effectConfig
                                ? { ...c.effectConfig, positionY }
                                : undefined,
                            }));
                          }}
                          className="w-full accent-[#ec4899]"
                        />
                      </label>
                    </div>

                    <label className="block space-y-1">
                      <div className="flex justify-between text-[10px] text-[#8ea1be]">
                        <span>Tamaño</span>
                        <span className="font-mono-tabular">
                          {clip.effectConfig.size.toFixed(2)}x
                        </span>
                      </div>
                      <input
                        type="range"
                        min="0.5"
                        max="2.5"
                        step="0.05"
                        value={clip.effectConfig.size}
                        onChange={(e) => {
                          const size = Number(e.target.value);
                          onUpdateClip(clip.id, (c) => ({
                            ...c,
                            effectConfig: c.effectConfig ? { ...c.effectConfig, size } : undefined,
                          }));
                        }}
                        className="w-full accent-[#ec4899]"
                      />
                    </label>

                    {clip.effectConfig.effectType === 'audio-bars' && (
                      <label className="block space-y-1">
                        <div className="flex justify-between text-[10px] text-[#8ea1be]">
                          <span>Número de barras</span>
                          <span className="font-mono-tabular">{clip.effectConfig.amount}</span>
                        </div>
                        <input
                          type="range"
                          min="12"
                          max="48"
                          step="2"
                          value={clip.effectConfig.amount}
                          onChange={(e) => {
                            const amount = Number(e.target.value);
                            onUpdateClip(clip.id, (c) => ({
                              ...c,
                              effectConfig: c.effectConfig
                                ? { ...c.effectConfig, amount }
                                : undefined,
                            }));
                          }}
                          className="w-full accent-[#ec4899]"
                        />
                      </label>
                    )}
                  </div>
                )}

                <label className="block space-y-1">
                  <div className="flex justify-between text-[10px] text-[#8ea1be]">
                    <span>Intensidad</span>
                    <span className="font-mono-tabular">{clip.effectConfig.intensity.toFixed(2)}</span>
                  </div>
                  <input
                    type="range"
                    min="0.1"
                    max="2"
                    step="0.05"
                    value={clip.effectConfig.intensity}
                    onChange={(e) => {
                      const intensity = Number(e.target.value);
                      onUpdateClip(clip.id, (c) => ({
                        ...c,
                        effectConfig: c.effectConfig ? { ...c.effectConfig, intensity } : undefined,
                      }));
                    }}
                    className="w-full accent-[#ec4899]"
                  />
                </label>

                <label className="block space-y-1">
                  <div className="flex justify-between text-[10px] text-[#8ea1be]">
                    <span>Velocidad</span>
                    <span className="font-mono-tabular">{clip.effectConfig.speed.toFixed(2)}</span>
                  </div>
                  <input
                    type="range"
                    min="0.2"
                    max="3"
                    step="0.1"
                    value={clip.effectConfig.speed}
                    onChange={(e) => {
                      const speed = Number(e.target.value);
                      onUpdateClip(clip.id, (c) => ({
                        ...c,
                        effectConfig: c.effectConfig ? { ...c.effectConfig, speed } : undefined,
                      }));
                    }}
                    className="w-full accent-[#ec4899]"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="block text-[10px] text-[#8ea1be]">Profundidad</span>
                  <select
                    value={clip.effectConfig.placement}
                    onChange={(e) => {
                      const placement = e.target.value as EnvironmentEffectPlacement;
                      onUpdateClip(clip.id, (c) => ({
                        ...c,
                        effectConfig: c.effectConfig ? { ...c.effectConfig, placement } : undefined,
                      }));
                    }}
                    className="w-full rounded border border-[#233048] bg-[#111827] px-2 py-1 text-[11px] text-[#eef3fb]"
                  >
                    <option value="behind-characters">Detrás de personajes</option>
                    <option value="front-characters">Delante de personajes</option>
                  </select>
                </label>
              </div>
            )}

            {/* OVERLAY CLIP CONTROLS */}
            {clip.type === 'overlay' && clip.overlayConfig && (
              <div className="space-y-2.5 border-t border-[#1c263b] pt-2.5">
                <label className="block space-y-1">
                  <span className="block text-[10px] text-[#8ea1be]">Texto / Etiqueta</span>
                  <input
                    type="text"
                    value={clip.overlayConfig.label}
                    onChange={(e) => {
                      const label = e.target.value;
                      onUpdateClip(clip.id, (c) => ({
                        ...c,
                        name: label || 'Capa',
                        overlayConfig: c.overlayConfig ? { ...c.overlayConfig, label } : undefined,
                      }));
                    }}
                    className="w-full rounded border border-[#233048] bg-[#111827] px-2 py-1 text-[11px] text-[#eef3fb]"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="block text-[10px] text-[#8ea1be]">Forma</span>
                  <select
                    value={clip.overlayConfig.shape}
                    onChange={(e) => {
                      const shape = e.target.value as OverlayShapeType;
                      onUpdateClip(clip.id, (c) => ({
                        ...c,
                        overlayConfig: c.overlayConfig
                          ? {
                              ...c.overlayConfig,
                              shape,
                              ...(shape === 'top-title' ? { x: 50, y: 9 } : {}),
                            }
                          : undefined,
                      }));
                    }}
                    className="w-full rounded border border-[#233048] bg-[#111827] px-2 py-1 text-[11px] text-[#eef3fb]"
                  >
                    <option value="top-title">Título superior central</option>
                    <option value="badge">Etiqueta 16-Bit</option>
                    <option value="banner">Banner</option>
                    <option value="frame">Marco arcade</option>
                    <option value="neon-line">Línea neón</option>
                  </select>
                </label>

                <label className="flex items-center justify-between text-[11px] text-[#cbd5e1]">
                  <span>Color principal</span>
                  <input
                    type="color"
                    value={clip.overlayConfig.color}
                    onChange={(e) =>
                      onUpdateClip(clip.id, (c) => ({
                        ...c,
                        overlayConfig: c.overlayConfig
                          ? { ...c.overlayConfig, color: e.target.value }
                          : undefined,
                      }))
                    }
                    className="h-6 w-10 rounded border border-[#233048] bg-transparent"
                  />
                </label>
              </div>
            )}
          </>
        )}

        {/* KEYFRAMES EDITOR TAB */}
        {tab === 'keyframes' && (
          <div className="space-y-3">
            <label className="block space-y-1">
              <span className="block text-[10px] text-[#8ea1be]">Propiedad animable</span>
              <select
                value={activeKfProp}
                onChange={(e) => setSelectedKfProperty(e.target.value as KeyframeProperty)}
                data-testid="kf-property-select"
                className="w-full rounded border border-[#233048] bg-[#111827] px-2 py-1 text-[11px] text-[#eef3fb]"
              >
                {animatableProps.map((prop) => (
                  <option key={prop} value={prop}>
                    {KEYFRAME_PROPERTY_LABELS_ES[prop]}
                  </option>
                ))}
              </select>
            </label>

            <label className="block space-y-1">
              <span className="block text-[10px] text-[#8ea1be]">Interpolación</span>
              <select
                value={selectedInterp}
                onChange={(e) => setSelectedInterp(e.target.value as KeyframeInterpolation)}
                data-testid="kf-interpolation-select"
                className="w-full rounded border border-[#233048] bg-[#111827] px-2 py-1 text-[11px] text-[#eef3fb]"
              >
                {INTERPOLATIONS.map((interp) => (
                  <option key={interp} value={interp}>
                    {KEYFRAME_INTERPOLATION_LABELS_ES[interp]}
                  </option>
                ))}
              </select>
            </label>

            <div className="rounded border border-[#233048] bg-[#111827] p-2.5 space-y-2">
              <div className="flex items-center justify-between text-[10px]">
                <span className="text-[#8ea1be]">Tiempo local: {localTimeSec.toFixed(2)}s</span>
                <span className="font-mono-tabular font-semibold text-[#fde047]">
                  Valor: {currentEvaluatedVal.toFixed(2)}
                </span>
              </div>

              <input
                type="range"
                min={bounds.min}
                max={bounds.max}
                step={bounds.step}
                value={currentEvaluatedVal}
                data-testid="kf-value-slider"
                onChange={(e) =>
                  onUpsertKeyframe(
                    clip.id,
                    activeKfProp,
                    localTimeSec,
                    Number(e.target.value),
                    selectedInterp,
                  )
                }
                className="w-full accent-[#facc15]"
              />

              <button
                type="button"
                onClick={() =>
                  onUpsertKeyframe(
                    clip.id,
                    activeKfProp,
                    localTimeSec,
                    currentEvaluatedVal,
                    selectedInterp,
                  )
                }
                data-testid="kf-add-at-playhead-btn"
                className="inline-flex w-full items-center justify-center gap-1 rounded bg-[#713f12] px-2 py-1 text-[11px] font-semibold text-[#fef08a] hover:bg-[#854d0e]"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Agregar keyframe en cabezal</span>
              </button>
            </div>

            {kfTrack && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-semibold uppercase text-[#9fb0cb]">
                    Keyframes ({kfTrack.keyframes.length})
                  </span>
                  <label className="flex items-center gap-1 text-[10px] text-[#cbd5e1]">
                    <input
                      type="checkbox"
                      checked={kfTrack.enabled}
                      onChange={(e) =>
                        onToggleKeyframeTrack(clip.id, activeKfProp, e.target.checked)
                      }
                      className="accent-[#facc15]"
                    />
                    <span>Activa</span>
                  </label>
                </div>

                {kfTrack.keyframes.map((kf) => (
                  <div
                    key={kf.id}
                    data-testid={`kf-row-${kf.id}`}
                    className="flex items-center justify-between gap-1.5 rounded border border-[#1e2c45] bg-[#0f172a] px-2 py-1"
                  >
                    <button
                      type="button"
                      onClick={() => onSeekToSec(clip.startSec + kf.timeSec)}
                      className="flex items-center gap-1 font-mono-tabular text-[10px] text-[#fde047] hover:underline"
                      title="Saltar al keyframe"
                    >
                      <Diamond className="h-2.5 w-2.5 fill-current" />
                      <span>{kf.timeSec.toFixed(2)}s</span>
                    </button>
                    <input
                      type="number"
                      step={bounds.step}
                      value={Number(kf.value.toFixed(2))}
                      onChange={(e) =>
                        onUpsertKeyframe(
                          clip.id,
                          activeKfProp,
                          kf.timeSec,
                          Number(e.target.value),
                          kf.interpolation,
                        )
                      }
                      aria-label="Valor del keyframe"
                      className="w-16 rounded border border-[#233048] bg-[#111827] px-1 py-0.5 font-mono-tabular text-[10px] text-[#eef3fb]"
                    />
                    <div className="flex items-center gap-0.5">
                      <button
                        type="button"
                        onClick={() => onMoveKeyframe(clip.id, activeKfProp, kf.id, localTimeSec)}
                        title="Mover al tiempo actual del cabezal"
                        className="rounded px-1 py-0.5 text-[9px] text-[#7dd3fc] hover:bg-[#1c2942]"
                      >
                        Aquí
                      </button>
                      <button
                        type="button"
                        onClick={() => onDuplicateKeyframe(clip.id, activeKfProp, kf.id)}
                        title="Duplicar keyframe"
                        className="rounded p-0.5 text-[#9fb0cb] hover:bg-[#1c2942]"
                      >
                        <Copy className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteKeyframe(clip.id, activeKfProp, kf.id)}
                        title="Eliminar keyframe"
                        className="rounded p-0.5 text-[#f87171] hover:bg-[#3b151a]"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TRANSITIONS TAB */}
        {tab === 'transitions' && (
          <div className="space-y-3">
            {(['in', 'out'] as const).map((edge) => {
              const current =
                edge === 'in'
                  ? (clip.transitionIn ?? { type: 'cut' as ClipTransitionType, durationSec: 0.6 })
                  : (clip.transitionOut ?? { type: 'cut' as ClipTransitionType, durationSec: 0.6 });
              return (
                <div
                  key={edge}
                  className="space-y-2 rounded border border-[#1c263b] bg-[#111827] p-2.5"
                >
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-[#c4b5fd]">
                    {edge === 'in' ? 'Transición de entrada' : 'Transición de salida'}
                  </p>
                  <select
                    value={current.type}
                    data-testid={`transition-${edge}-select`}
                    onChange={(e) =>
                      onSetTransition(clip.id, edge, {
                        type: e.target.value as ClipTransitionType,
                        durationSec: current.durationSec,
                      })
                    }
                    className="w-full rounded border border-[#233048] bg-[#0b1120] px-2 py-1 text-[11px] text-[#eef3fb]"
                  >
                    {TRANSITION_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {CLIP_TRANSITION_LABELS_ES[t]}
                      </option>
                    ))}
                  </select>

                  {current.type !== 'cut' && (
                    <label className="block space-y-1">
                      <div className="flex justify-between text-[10px] text-[#8ea1be]">
                        <span>Duración</span>
                        <span className="font-mono-tabular text-[#c4b5fd]">
                          {current.durationSec.toFixed(2)}s
                        </span>
                      </div>
                      <input
                        type="range"
                        min="0.15"
                        max="3"
                        step="0.05"
                        value={current.durationSec}
                        data-testid={`transition-${edge}-duration`}
                        onChange={(e) =>
                          onSetTransition(clip.id, edge, {
                            type: current.type,
                            durationSec: Number(e.target.value),
                          })
                        }
                        className="w-full accent-[#8b5cf6]"
                      />
                    </label>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </aside>
  );
}
