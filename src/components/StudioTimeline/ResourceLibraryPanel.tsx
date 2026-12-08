import { useMemo, useRef, useState } from 'react';
import {
  FileText,
  FolderHeart,
  Image as ImageIcon,
  Layers,
  Music,
  Plus,
  Search,
  Sparkles,
  Upload,
  Users,
} from 'lucide-react';
import { ENVIRONMENT_EFFECT_CATALOG, isSmoothVectorEffect } from '../../engines/ParticleEngine';
import { formatAudioTime } from '../../services/audioService';
import { stripSubtitleMarkup } from '../../services/subtitleMarkupParser';
import type { AudioTrackMetadata } from '../../types/audio';
import {
  ENVIRONMENT_CATEGORY_LABELS_ES,
  type EnvironmentEffectType,
} from '../../types/environmentEffect';
import type { LightingVariantId } from '../../types/lighting';
import type { SceneLibraryItem } from '../../types/scene';
import type { CharacterLibraryItem } from '../../types/spritesheet';
import type { SubtitleBlock } from '../../types/subtitle';
import type { OverlayShapeType } from '../../types/timeline';

export type ResourceLibraryTab =
  | 'audio'
  | 'characters'
  | 'scenes'
  | 'subtitles'
  | 'effects'
  | 'custom';

export interface DraggedTimelineResource {
  kind: 'audio' | 'scene' | 'character' | 'subtitle' | 'effect' | 'overlay';
  id: string;
  name: string;
  durationSec?: number;
  variant?: LightingVariantId;
  shape?: OverlayShapeType;
  color?: string;
  defaultPosition?: { x: number; y: number };
}

export const TIMELINE_DRAG_MIME = 'application/x-pms-timeline-resource';

interface ResourceLibraryPanelProps {
  audioTrack: AudioTrackMetadata | null;
  characterLibrary: CharacterLibraryItem[];
  sceneLibrary: SceneLibraryItem[];
  subtitles: SubtitleBlock[];
  onImportAudioFile: (file: File) => void;
  onImportSrtFile: (file: File) => void;
  onOpenCharacterImporter: () => void;
  onOpenBackgroundImporter: () => void;
  onAddAudioToTimeline: (fileName: string, durationSec: number) => void;
  onAddSceneToTimeline: (sceneId: string, name: string, variant: LightingVariantId) => void;
  onAddCharacterToTimeline: (
    libraryId: string,
    name: string,
    defaultPosition?: { x: number; y: number },
  ) => void;
  onAddAllSubtitlesToTimeline: () => void;
  onAddSubtitleBlockToTimeline: (block: SubtitleBlock) => void;
  onAddEffectToTimeline: (effectType: EnvironmentEffectType) => void;
  onAddOverlayToTimeline: (shape: OverlayShapeType, label: string, color: string) => void;
}

const OVERLAY_PRESETS: { shape: OverlayShapeType; label: string; color: string }[] = [
  { shape: 'top-title', label: 'Título superior central', color: '#f8fafc' },
  { shape: 'badge', label: 'Etiqueta 16-Bit', color: '#38bdf8' },
  { shape: 'banner', label: 'Título de sección', color: '#f59e0b' },
  { shape: 'frame', label: 'Marco arcade retro', color: '#ec4899' },
  { shape: 'neon-line', label: 'Línea neón pulso', color: '#4ade80' },
];

export function ResourceLibraryPanel({
  audioTrack,
  characterLibrary,
  sceneLibrary,
  subtitles,
  onImportAudioFile,
  onImportSrtFile,
  onOpenCharacterImporter,
  onOpenBackgroundImporter,
  onAddAudioToTimeline,
  onAddSceneToTimeline,
  onAddCharacterToTimeline,
  onAddAllSubtitlesToTimeline,
  onAddSubtitleBlockToTimeline,
  onAddEffectToTimeline,
  onAddOverlayToTimeline,
}: ResourceLibraryPanelProps) {
  const [activeTab, setActiveTab] = useState<ResourceLibraryTab>('scenes');
  const [searchQuery, setSearchQuery] = useState('');
  const [bitDepthFilter, setBitDepthFilter] = useState<'all' | '16bit' | '32bit' | 'hd'>('all');
  const audioInputRef = useRef<HTMLInputElement | null>(null);
  const srtInputRef = useRef<HTMLInputElement | null>(null);

  const q = searchQuery.trim().toLowerCase();

  const filteredCharacters = useMemo(
    () =>
      characterLibrary.filter((c) => {
        if (bitDepthFilter !== 'all' && !c.isCustom && (c.bitDepth ?? '16bit') !== bitDepthFilter) {
          return false;
        }
        return !q || c.name.toLowerCase().includes(q) || c.description.toLowerCase().includes(q);
      }),
    [bitDepthFilter, characterLibrary, q],
  );

  const filteredScenes = useMemo(
    () =>
      sceneLibrary.filter((s) => {
        if (bitDepthFilter !== 'all' && !s.isCustom && (s.bitDepth ?? '16bit') !== bitDepthFilter) {
          return false;
        }
        return !q || s.name.toLowerCase().includes(q) || s.description.toLowerCase().includes(q);
      }),
    [bitDepthFilter, q, sceneLibrary],
  );

  const filteredEffects = useMemo(
    () =>
      ENVIRONMENT_EFFECT_CATALOG.filter(
        (e) =>
          !q ||
          e.label.toLowerCase().includes(q) ||
          e.type.toLowerCase().includes(q) ||
          ENVIRONMENT_CATEGORY_LABELS_ES[e.category].toLowerCase().includes(q),
      ).sort((a, b) => {
        const aSmooth = isSmoothVectorEffect(a.type) ? 0 : 1;
        const bSmooth = isSmoothVectorEffect(b.type) ? 0 : 1;
        return aSmooth - bSmooth;
      }),
    [q],
  );

  const customCharacters = useMemo(
    () => characterLibrary.filter((c) => c.isCustom && (!q || c.name.toLowerCase().includes(q))),
    [characterLibrary, q],
  );
  const customScenes = useMemo(
    () => sceneLibrary.filter((s) => s.isCustom && (!q || s.name.toLowerCase().includes(q))),
    [q, sceneLibrary],
  );

  const startDrag = (e: React.DragEvent, payload: DraggedTimelineResource) => {
    e.dataTransfer.setData(TIMELINE_DRAG_MIME, JSON.stringify(payload));
    e.dataTransfer.effectAllowed = 'copy';
  };

  const tabs: { id: ResourceLibraryTab; label: string; icon: typeof Music; color: string }[] = [
    { id: 'audio', label: 'Audio', icon: Music, color: 'text-[#4ade80]' },
    { id: 'scenes', label: 'Escenarios', icon: ImageIcon, color: 'text-[#a78bfa]' },
    { id: 'characters', label: 'Personajes', icon: Users, color: 'text-[#fbbf24]' },
    { id: 'subtitles', label: 'Subtítulos', icon: FileText, color: 'text-[#38bdf8]' },
    { id: 'effects', label: 'Efectos', icon: Sparkles, color: 'text-[#f472b6]' },
    { id: 'custom', label: 'Mis recursos', icon: FolderHeart, color: 'text-[#2dd4bf]' },
  ];

  return (
    <aside
      data-testid="timeline-resource-library"
      className="flex h-full flex-col overflow-hidden rounded-lg border border-[#233048] bg-[#0d1321]"
    >
      {/* Hidden native inputs for direct MP3/SRT import */}
      <input
        ref={audioInputRef}
        type="file"
        accept=".mp3,audio/mpeg"
        className="hidden"
        data-testid="timeline-audio-file-input"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) onImportAudioFile(file);
          e.target.value = '';
        }}
      />
      <input
        ref={srtInputRef}
        type="file"
        accept=".srt,text/plain"
        className="hidden"
        data-testid="timeline-srt-file-input"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) onImportSrtFile(file);
          e.target.value = '';
        }}
      />

      {/* Panel Header */}
      <div className="border-b border-[#1c263b] px-3 py-2">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-xs font-semibold tracking-wide text-[#eef3fb] uppercase">
            Biblioteca de recursos
          </h2>
          <span className="text-[10px] text-[#7f93b2]">Arrastra o agrega</span>
        </div>

        {/* Search */}
        <div className="relative mt-2">
          <Search
            className="pointer-events-none absolute top-1/2 left-2 h-3.5 w-3.5 -translate-y-1/2 text-[#64748b]"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Buscar recursos..."
            aria-label="Buscar recursos de biblioteca"
            className="w-full rounded border border-[#233048] bg-[#111827] py-1 pr-2 pl-7 text-[11px] text-[#eef3fb] placeholder-[#64748b] focus:border-[#38bdf8] focus:outline-none"
          />
        </div>
      </div>

      {/* Category tabs */}
      <div className="grid grid-cols-3 gap-1 border-b border-[#1c263b] bg-[#0a0f1c] p-1.5">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              data-testid={`resource-tab-${tab.id}`}
              className={`flex items-center justify-center gap-1 rounded px-1.5 py-1 text-[10px] font-semibold transition-colors whitespace-nowrap ${
                active
                  ? 'bg-[#1c2942] text-[#eef3fb]'
                  : 'text-[#8ea1be] hover:bg-[#131d31] hover:text-[#eef3fb]'
              }`}
            >
              <Icon className={`h-3 w-3 shrink-0 ${tab.color}`} aria-hidden="true" />
              <span className="truncate">{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Resource List */}
      <div className="flex-1 space-y-2 overflow-y-auto p-2.5">
        {activeTab === 'audio' && (
          <div className="space-y-2">
            <button
              type="button"
              onClick={() => audioInputRef.current?.click()}
              data-testid="resource-import-mp3-btn"
              className="flex w-full items-center justify-center gap-1.5 rounded border border-dashed border-[#22c55e]/60 bg-[#0d2218] px-2.5 py-2 text-xs font-medium text-[#86efac] hover:bg-[#133222]"
            >
              <Upload className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Importar archivo MP3</span>
            </button>

            {audioTrack ? (
              <div
                draggable
                onDragStart={(e) =>
                  startDrag(e, {
                    kind: 'audio',
                    id: audioTrack.fileName,
                    name: audioTrack.fileName,
                    durationSec: audioTrack.durationSec,
                  })
                }
                data-testid="resource-card-audio-main"
                className="rounded border border-[#233048] bg-[#111827] p-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-[#eef3fb]">
                      {audioTrack.fileName}
                    </p>
                    <p className="font-mono-tabular text-[10px] text-[#86efac]">
                      Duración: {formatAudioTime(audioTrack.durationSec)}
                    </p>
                  </div>
                  <Music className="h-4 w-4 shrink-0 text-[#22c55e]" aria-hidden="true" />
                </div>
                <button
                  type="button"
                  onClick={() => onAddAudioToTimeline(audioTrack.fileName, audioTrack.durationSec)}
                  data-testid="add-audio-to-timeline-btn"
                  className="mt-2 inline-flex w-full items-center justify-center gap-1 rounded bg-[#14532d] px-2 py-1 text-[11px] font-semibold text-[#dcfce7] hover:bg-[#166534]"
                >
                  <Plus className="h-3 w-3" aria-hidden="true" />
                  <span>Agregar a línea de tiempo</span>
                </button>
              </div>
            ) : (
              <p className="rounded border border-[#1c263b] bg-[#111827]/60 p-2.5 text-[11px] text-[#8ea1be]">
                Importa un archivo MP3 para colocarlo en la pista de Audio con su forma de onda real.
              </p>
            )}
          </div>
        )}

        {activeTab === 'scenes' && (
          <div className="space-y-2">
            <button
              type="button"
              onClick={onOpenBackgroundImporter}
              className="flex w-full items-center justify-center gap-1.5 rounded border border-dashed border-[#8b5cf6]/60 bg-[#1a1233] px-2.5 py-1.5 text-[11px] font-medium text-[#ddd6fe] hover:bg-[#241947]"
            >
              <Upload className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Importar fondo personalizado</span>
            </button>

            {/* 16-bit / 32-bit / Alta Calidad Filter */}
            <div className="grid grid-cols-4 gap-1 rounded border border-[#1f2c44] bg-[#0a0f1c] p-0.5">
              {(
                [
                  { id: 'all', label: 'Todos' },
                  { id: '16bit', label: '16-bit' },
                  { id: '32bit', label: '32-bit' },
                  { id: 'hd', label: 'Alta Calidad' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setBitDepthFilter(opt.id)}
                  data-testid={`resource-scene-bitdepth-${opt.id}`}
                  className={`rounded py-0.5 text-[10px] font-semibold ${
                    bitDepthFilter === opt.id
                      ? opt.id === 'hd'
                        ? 'bg-[#064e3b] text-[#a7f3d0]'
                        : opt.id === '32bit'
                          ? 'bg-[#2e1065] text-[#e9d5ff]'
                          : 'bg-[#1c2942] text-[#7dd3fc]'
                      : 'text-[#8ea1be] hover:text-[#eef3fb]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {filteredScenes.map((scene) => (
              <div
                key={scene.id}
                draggable
                onDragStart={(e) =>
                  startDrag(e, {
                    kind: 'scene',
                    id: scene.id,
                    name: scene.name,
                    variant: scene.defaultVariant,
                  })
                }
                data-testid={`resource-scene-${scene.id}`}
                className="overflow-hidden rounded border border-[#233048] bg-[#111827] hover:border-[#8b5cf6]/60"
              >
                <div className="flex items-center gap-2 p-2">
                  {scene.thumbnailDataUrl ? (
                    <img
                      src={scene.thumbnailDataUrl}
                      alt={scene.name}
                      referrerPolicy="no-referrer"
                      className="h-10 w-16 shrink-0 rounded border border-[#233048] object-cover"
                      style={{
                        imageRendering:
                          scene.bitDepth === 'hd' || scene.bitDepth === '32bit'
                            ? 'auto'
                            : 'pixelated',
                      }}
                    />
                  ) : (
                    <div className="flex h-10 w-16 shrink-0 items-center justify-center rounded bg-[#1e1b4b]">
                      <ImageIcon className="h-4 w-4 text-[#a78bfa]" />
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[11px] font-semibold text-[#eef3fb]">{scene.name}</p>
                    <p className="truncate text-[10px] text-[#8ea1be]">
                      {scene.isCustom
                        ? 'Fondo propio'
                        : scene.bitDepth === 'hd'
                          ? 'Alta Calidad (HD)'
                          : scene.bitDepth === '32bit'
                            ? 'Escenario 32-bit'
                            : 'Escenario 16-bit'}
                    </p>
                  </div>
                </div>
                <div className="border-t border-[#1c263b] bg-[#0b1120] px-2 py-1">
                  <button
                    type="button"
                    onClick={() =>
                      onAddSceneToTimeline(scene.id, scene.name, scene.defaultVariant)
                    }
                    data-testid={`add-scene-${scene.id}`}
                    className="inline-flex w-full items-center justify-center gap-1 rounded bg-[#2e1065] px-2 py-1 text-[10px] font-semibold text-[#e9d5ff] hover:bg-[#4c1d95]"
                  >
                    <Plus className="h-3 w-3" aria-hidden="true" />
                    <span>Agregar a línea de tiempo</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {activeTab === 'characters' && (
          <div className="space-y-2">
            <button
              type="button"
              onClick={onOpenCharacterImporter}
              className="flex w-full items-center justify-center gap-1.5 rounded border border-dashed border-[#f59e0b]/60 bg-[#261a09] px-2.5 py-1.5 text-[11px] font-medium text-[#fde68a] hover:bg-[#38260c]"
            >
              <Upload className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Importar spritesheet</span>
            </button>

            {/* 16-bit / 32-bit / Alta Calidad Filter */}
            <div className="grid grid-cols-4 gap-1 rounded border border-[#1f2c44] bg-[#0a0f1c] p-0.5">
              {(
                [
                  { id: 'all', label: 'Todos' },
                  { id: '16bit', label: '16-bit' },
                  { id: '32bit', label: '32-bit' },
                  { id: 'hd', label: 'Alta Calidad' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setBitDepthFilter(opt.id)}
                  data-testid={`resource-char-bitdepth-${opt.id}`}
                  className={`rounded py-0.5 text-[10px] font-semibold ${
                    bitDepthFilter === opt.id
                      ? opt.id === 'hd'
                        ? 'bg-[#064e3b] text-[#a7f3d0]'
                        : opt.id === '32bit'
                          ? 'bg-[#2e1065] text-[#e9d5ff]'
                          : 'bg-[#1c2942] text-[#7dd3fc]'
                      : 'text-[#8ea1be] hover:text-[#eef3fb]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {filteredCharacters.map((char) => (
              <div
                key={char.id}
                draggable
                onDragStart={(e) =>
                  startDrag(e, {
                    kind: 'character',
                    id: char.id,
                    name: char.name,
                    defaultPosition: char.defaultPosition,
                  })
                }
                data-testid={`resource-character-${char.id}`}
                className="rounded border border-[#233048] bg-[#111827] p-2 hover:border-[#f59e0b]/60"
              >
                <div className="flex items-center gap-2">
                  {char.thumbnailDataUrl ? (
                    <img
                      src={char.thumbnailDataUrl}
                      alt={char.name}
                      referrerPolicy="no-referrer"
                      className="h-10 w-10 shrink-0 rounded border border-[#233048] bg-[#0a0f1c] object-contain"
                      style={{
                        imageRendering:
                          char.bitDepth === 'hd' || char.bitDepth === '32bit'
                            ? 'auto'
                            : 'pixelated',
                      }}
                    />
                  ) : (
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded bg-[#261a09]">
                      <Users className="h-4 w-4 text-[#fbbf24]" />
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-semibold text-[#eef3fb]">{char.name}</p>
                    <p className="truncate text-[10px] text-[#8ea1be]">
                      {char.isCustom
                        ? 'Spritesheet propio'
                        : char.bitDepth === 'hd'
                          ? 'Alta Calidad (HD)'
                          : char.bitDepth === '32bit'
                            ? '32-bit'
                            : '16-bit'}
                      {char.defaultPosition ? ' · Centro' : ''}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onAddCharacterToTimeline(char.id, char.name, char.defaultPosition)}
                  data-testid={`add-character-${char.id}`}
                  className="mt-2 inline-flex w-full items-center justify-center gap-1 rounded bg-[#78350f] px-2 py-1 text-[10px] font-semibold text-[#fef3c7] hover:bg-[#92400e]"
                >
                  <Plus className="h-3 w-3" aria-hidden="true" />
                  <span>Agregar a línea de tiempo</span>
                </button>
              </div>
            ))}
          </div>
        )}

        {activeTab === 'subtitles' && (
          <div className="space-y-2">
            <div className="grid grid-cols-1 gap-1.5">
              <button
                type="button"
                onClick={() => srtInputRef.current?.click()}
                data-testid="resource-import-srt-btn"
                className="flex w-full items-center justify-center gap-1.5 rounded border border-dashed border-[#38bdf8]/60 bg-[#0b2034] px-2.5 py-1.5 text-[11px] font-medium text-[#bae6fd] hover:bg-[#102d49]"
              >
                <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Importar archivo SRT</span>
              </button>

              {subtitles.length > 0 && (
                <button
                  type="button"
                  onClick={onAddAllSubtitlesToTimeline}
                  data-testid="sync-all-subtitles-timeline-btn"
                  className="inline-flex w-full items-center justify-center gap-1 rounded bg-[#0369a1] px-2 py-1.5 text-[11px] font-semibold text-[#e0f2fe] hover:bg-[#0284c7]"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Agregar todos ({subtitles.length})</span>
                </button>
              )}
            </div>

            {subtitles.length === 0 ? (
              <p className="rounded border border-[#1c263b] bg-[#111827]/60 p-2.5 text-[11px] text-[#8ea1be]">
                Importa un SRT o crea bloques en la pestaña Estudio para colocarlos en la pista de Subtítulos.
              </p>
            ) : (
              subtitles.map((block) => {
                const plain = stripSubtitleMarkup(block.text) || '(Vacío)';
                return (
                  <div
                    key={block.id}
                    draggable
                    onDragStart={(e) =>
                      startDrag(e, {
                        kind: 'subtitle',
                        id: block.id,
                        name: plain.slice(0, 32),
                      })
                    }
                    className="rounded border border-[#233048] bg-[#111827] p-2"
                  >
                    <p className="line-clamp-2 text-[11px] text-[#eef3fb]">{plain}</p>
                    <div className="mt-1.5 flex items-center justify-between">
                      <span className="font-mono-tabular text-[10px] text-[#7dd3fc]">
                        {(block.startMs / 1000).toFixed(1)}s → {(block.endMs / 1000).toFixed(1)}s
                      </span>
                      <button
                        type="button"
                        onClick={() => onAddSubtitleBlockToTimeline(block)}
                        className="inline-flex items-center gap-0.5 rounded bg-[#0c4a6e] px-1.5 py-0.5 text-[10px] font-semibold text-[#e0f2fe] hover:bg-[#0369a1]"
                      >
                        <Plus className="h-2.5 w-2.5" aria-hidden="true" />
                        <span>Agregar</span>
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}

        {activeTab === 'effects' && (
          <div className="space-y-2">
            <div className="grid grid-cols-1 gap-1.5">
              {filteredEffects.map((fx) => (
                <div
                  key={fx.type}
                  draggable
                  onDragStart={(e) =>
                    startDrag(e, {
                      kind: 'effect',
                      id: fx.type,
                      name: fx.label,
                    })
                  }
                  data-testid={`resource-effect-${fx.type}`}
                  className="flex items-center justify-between gap-2 rounded border border-[#233048] bg-[#111827] px-2.5 py-1.5 hover:border-[#ec4899]/60"
                >
                  <div className="min-w-0">
                    <p className="truncate text-[11px] font-medium text-[#eef3fb]">{fx.label}</p>
                    <p className="text-[9px] uppercase text-[#f472b6]">
                      {ENVIRONMENT_CATEGORY_LABELS_ES[fx.category]}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onAddEffectToTimeline(fx.type)}
                    data-testid={`add-effect-${fx.type}`}
                    className="inline-flex shrink-0 items-center gap-1 rounded bg-[#831843] px-2 py-1 text-[10px] font-semibold text-[#fce7f3] hover:bg-[#9d174d]"
                  >
                    <Plus className="h-3 w-3" aria-hidden="true" />
                    <span>Agregar</span>
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {activeTab === 'custom' && (
          <div className="space-y-3">
            {/* Layer 8 Extra Visual Elements */}
            <div>
              <p className="mb-1.5 flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-[#2dd4bf]">
                <Layers className="h-3 w-3" aria-hidden="true" />
                Capas adicionales
              </p>
              <div className="space-y-1.5">
                {OVERLAY_PRESETS.map((ov) => (
                  <div
                    key={ov.shape}
                    draggable
                    onDragStart={(e) =>
                      startDrag(e, {
                        kind: 'overlay',
                        id: ov.shape,
                        name: ov.label,
                        shape: ov.shape,
                        color: ov.color,
                      })
                    }
                    className="flex items-center justify-between gap-2 rounded border border-[#233048] bg-[#111827] px-2.5 py-1.5"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-sm"
                        style={{ backgroundColor: ov.color }}
                      />
                      <span className="truncate text-[11px] text-[#eef3fb]">{ov.label}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => onAddOverlayToTimeline(ov.shape, ov.label, ov.color)}
                      data-testid={`add-overlay-${ov.shape}`}
                      className="inline-flex shrink-0 items-center gap-1 rounded bg-[#115e59] px-2 py-0.5 text-[10px] font-semibold text-[#ccfbf1] hover:bg-[#0f766e]"
                    >
                      <Plus className="h-3 w-3" aria-hidden="true" />
                      <span>Agregar</span>
                    </button>
                  </div>
                ))}
              </div>
            </div>

            {/* User imported spritesheets & backgrounds */}
            <div>
              <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-wide text-[#9fb0cb]">
                Importados ({customCharacters.length + customScenes.length})
              </p>
              {customCharacters.length === 0 && customScenes.length === 0 ? (
                <p className="rounded border border-[#1c263b] bg-[#111827]/60 p-2 text-[11px] text-[#8ea1be]">
                  Tus spritesheets y fondos importados en IndexedDB aparecerán aquí automáticamente.
                </p>
              ) : (
                <div className="space-y-1.5">
                  {customScenes.map((s) => (
                    <div
                      key={s.id}
                      className="flex items-center justify-between gap-2 rounded border border-[#233048] bg-[#111827] px-2 py-1.5"
                    >
                      <span className="truncate text-[11px] text-[#eef3fb]">{s.name}</span>
                      <button
                        type="button"
                        onClick={() => onAddSceneToTimeline(s.id, s.name, s.defaultVariant)}
                        className="rounded bg-[#2e1065] px-2 py-0.5 text-[10px] font-semibold text-[#e9d5ff]"
                      >
                        + Escena
                      </button>
                    </div>
                  ))}
                  {customCharacters.map((c) => (
                    <div
                      key={c.id}
                      className="flex items-center justify-between gap-2 rounded border border-[#233048] bg-[#111827] px-2 py-1.5"
                    >
                      <span className="truncate text-[11px] text-[#eef3fb]">{c.name}</span>
                      <button
                        type="button"
                        onClick={() => onAddCharacterToTimeline(c.id, c.name)}
                        className="rounded bg-[#78350f] px-2 py-0.5 text-[10px] font-semibold text-[#fef3c7]"
                      >
                        + Personaje
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}
