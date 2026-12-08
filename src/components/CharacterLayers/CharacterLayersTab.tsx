import {
  ArrowDown,
  ArrowDownToLine,
  ArrowUp,
  ArrowUpToLine,
  Copy,
  Layers,
  Trash2,
} from 'lucide-react';
import { ANIMATION_LABELS_ES } from '../../types/animation';
import type {
  CharacterLiveSnapshot,
  StageCharacterInstance,
} from '../../types/character';

interface CharacterLayersTabProps {
  characters: StageCharacterInstance[];
  selectedCharacter: StageCharacterInstance;
  liveSnapshots: Record<string, CharacterLiveSnapshot>;
  onSelectCharacter: (instanceId: string) => void;
  onMoveLayer: (
    instanceId: string,
    direction: 'front' | 'back' | 'forward' | 'backward',
  ) => void;
  onUpdateCharacter: (instanceId: string, patch: Partial<StageCharacterInstance>) => void;
  onDuplicate: (instanceId: string) => void;
  onDelete: (instanceId: string) => void;
}

export function CharacterLayersTab({
  characters,
  selectedCharacter,
  liveSnapshots,
  onSelectCharacter,
  onMoveLayer,
  onUpdateCharacter,
  onDuplicate,
  onDelete,
}: CharacterLayersTabProps) {
  // Show highest zIndex at top (standard NLE/editor layer order)
  const orderedTopDown = [...characters].sort((a, b) => b.zIndex - a.zIndex);

  return (
    <div className="space-y-3.5">
      {/* Quick Layer Actions for Selected Character */}
      <div className="space-y-2">
        <p className="text-xs font-semibold text-[#eef3fb]">
          Acciones de capa ({selectedCharacter.name})
        </p>
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() => onMoveLayer(selectedCharacter.id, 'front')}
            className="inline-flex items-center justify-center gap-1.5 rounded border border-[#233048] bg-[#0d1321] px-2.5 py-1.5 text-[11px] font-medium text-[#cbd5e1] hover:border-[#324464] hover:text-[#eef3fb]"
          >
            <ArrowUpToLine className="h-3.5 w-3.5 text-[#38bdf8]" aria-hidden="true" />
            Traer al frente
          </button>
          <button
            type="button"
            onClick={() => onMoveLayer(selectedCharacter.id, 'back')}
            className="inline-flex items-center justify-center gap-1.5 rounded border border-[#233048] bg-[#0d1321] px-2.5 py-1.5 text-[11px] font-medium text-[#cbd5e1] hover:border-[#324464] hover:text-[#eef3fb]"
          >
            <ArrowDownToLine className="h-3.5 w-3.5 text-[#38bdf8]" aria-hidden="true" />
            Enviar atrás
          </button>
          <button
            type="button"
            onClick={() => onMoveLayer(selectedCharacter.id, 'forward')}
            className="inline-flex items-center justify-center gap-1.5 rounded border border-[#233048] bg-[#0d1321] px-2.5 py-1.5 text-[11px] font-medium text-[#cbd5e1] hover:border-[#324464] hover:text-[#eef3fb]"
          >
            <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
            Subir capa
          </button>
          <button
            type="button"
            onClick={() => onMoveLayer(selectedCharacter.id, 'backward')}
            className="inline-flex items-center justify-center gap-1.5 rounded border border-[#233048] bg-[#0d1321] px-2.5 py-1.5 text-[11px] font-medium text-[#cbd5e1] hover:border-[#324464] hover:text-[#eef3fb]"
          >
            <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
            Bajar capa
          </button>
        </div>

        {/* Depth relative to Stage 2 Subtitles */}
        <div className="space-y-1.5 border-t border-[#1c283f] pt-2.5">
          <span className="text-xs font-medium text-[#cbd5e1]">Profundidad con subtítulos</span>
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() =>
                onUpdateCharacter(selectedCharacter.id, { subtitleLayer: 'behind-subtitles' })
              }
              aria-pressed={selectedCharacter.subtitleLayer === 'behind-subtitles'}
              className={`rounded border px-2 py-1.5 text-[11px] font-medium transition-colors ${
                selectedCharacter.subtitleLayer === 'behind-subtitles'
                  ? 'border-[#38bdf8] bg-[#0c2438] text-[#7dd3fc]'
                  : 'border-[#233048] bg-[#0d1321] text-[#9fb0cb]'
              }`}
            >
              Detrás de subtítulos
            </button>
            <button
              type="button"
              onClick={() =>
                onUpdateCharacter(selectedCharacter.id, { subtitleLayer: 'front-subtitles' })
              }
              aria-pressed={selectedCharacter.subtitleLayer === 'front-subtitles'}
              className={`rounded border px-2 py-1.5 text-[11px] font-medium transition-colors ${
                selectedCharacter.subtitleLayer === 'front-subtitles'
                  ? 'border-[#38bdf8] bg-[#0c2438] text-[#7dd3fc]'
                  : 'border-[#233048] bg-[#0d1321] text-[#9fb0cb]'
              }`}
            >
              Delante de subtítulos
            </button>
          </div>
        </div>

        {/* Duplicate & Delete */}
        <div className="grid grid-cols-2 gap-1.5 pt-1">
          <button
            type="button"
            onClick={() => onDuplicate(selectedCharacter.id)}
            data-testid="duplicate-selected-character"
            className="inline-flex items-center justify-center gap-1.5 rounded border border-[#233048] bg-[#0d1321] px-2.5 py-1.5 text-xs font-medium text-[#cbd5e1] hover:border-[#8b5cf6] hover:text-[#eef3fb]"
          >
            <Copy className="h-3.5 w-3.5 text-[#a78bfa]" aria-hidden="true" />
            Duplicar
          </button>
          <button
            type="button"
            onClick={() => onDelete(selectedCharacter.id)}
            data-testid="delete-selected-character"
            className="inline-flex items-center justify-center gap-1.5 rounded border border-red-500/40 bg-red-950/30 px-2.5 py-1.5 text-xs font-medium text-red-300 hover:bg-red-950/60"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            Eliminar
          </button>
        </div>
      </div>

      {/* Stage Characters Stack List */}
      <div className="space-y-1.5 border-t border-[#1c283f] pt-3">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-[#eef3fb]">
          <Layers className="h-3.5 w-3.5 text-[#38bdf8]" aria-hidden="true" />
          <span>Personajes en escenario ({characters.length})</span>
        </div>

        <div className="space-y-1.5">
          {orderedTopDown.map((char) => {
            const isSel = char.id === selectedCharacter.id;
            const live = liveSnapshots[char.id];
            const activeAnimLabel =
              ANIMATION_LABELS_ES[live?.resolvedAnimation ?? char.currentAnimation];

            return (
              <button
                key={char.id}
                type="button"
                onClick={() => onSelectCharacter(char.id)}
                className={`flex w-full items-center justify-between gap-2 rounded border px-2.5 py-2 text-left transition-colors ${
                  isSel
                    ? 'border-[#22c55e] bg-[#0f2419]'
                    : 'border-[#233048] bg-[#0d1321] hover:border-[#324464]'
                }`}
              >
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-[#eef3fb]">{char.name}</p>
                  <p className="font-mono-tabular text-[10px] text-[#9fb0cb]">
                    Capa #{char.zIndex} · {activeAnimLabel} ·{' '}
                    {char.subtitleLayer === 'front-subtitles' ? 'Frente' : 'Detrás subt.'}
                  </p>
                </div>
                <span className="shrink-0 font-mono-tabular text-[10px] text-[#7dd3fc]">
                  {Math.round(char.scale * 100)}%
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
