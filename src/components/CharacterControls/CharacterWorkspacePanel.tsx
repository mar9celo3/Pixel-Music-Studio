import { useMemo, useState } from 'react';
import { Sliders, Users } from 'lucide-react';
import type { MissingCharacterAssetNotice } from '../../hooks/useCharacters';
import type { AnimationCategory } from '../../types/animation';
import type {
  CharacterLiveSnapshot,
  StageCharacterInstance,
} from '../../types/character';
import type { CharacterTimedAction } from '../../types/characterAction';
import type { CharacterLibraryItem } from '../../types/spritesheet';
import { CharacterLibraryPanel } from '../CharacterLibrary/CharacterLibraryPanel';
import { CharacterControlsPanel } from './CharacterControlsPanel';

interface CharacterWorkspacePanelProps {
  library: CharacterLibraryItem[];
  stageCharacters: StageCharacterInstance[];
  selectedCharacterId: string | null;
  liveSnapshots: Record<string, CharacterLiveSnapshot>;
  timedActions: CharacterTimedAction[];
  missingAssets: MissingCharacterAssetNotice[];
  currentTimeSec: number;
  durationSec: number;
  onSelectCharacter: (instanceId: string | null) => void;
  onAddToStage: (libraryId: string) => void;
  onOpenImporter: () => void;
  onDeleteCustomCharacter: (libraryId: string) => void;
  onRelinkAsset: (libraryId: string, file: File) => void;
  onUpdateCharacter: (instanceId: string, patch: Partial<StageCharacterInstance>) => void;
  onUpdateLipSync: (
    instanceId: string,
    patch: Partial<StageCharacterInstance['lipSync']>,
  ) => void;
  onUpdateDanceSync: (
    instanceId: string,
    patch: Partial<StageCharacterInstance['danceSync']>,
  ) => void;
  onTriggerManualAnimation: (instanceId: string, animation: AnimationCategory) => void;
  onClearManualOverride: (instanceId: string) => void;
  onMoveLayer: (
    instanceId: string,
    direction: 'front' | 'back' | 'forward' | 'backward',
  ) => void;
  onDuplicate: (instanceId: string) => void;
  onDelete: (instanceId: string) => void;
  onAddTimedAction: (action: Omit<CharacterTimedAction, 'id'>) => void;
  onDeleteTimedAction: (actionId: string) => void;
}

export function CharacterWorkspacePanel({
  library,
  stageCharacters,
  selectedCharacterId,
  liveSnapshots,
  timedActions,
  missingAssets,
  currentTimeSec,
  durationSec,
  onSelectCharacter,
  onAddToStage,
  onOpenImporter,
  onDeleteCustomCharacter,
  onRelinkAsset,
  onUpdateCharacter,
  onUpdateLipSync,
  onUpdateDanceSync,
  onTriggerManualAnimation,
  onClearManualOverride,
  onMoveLayer,
  onDuplicate,
  onDelete,
  onAddTimedAction,
  onDeleteTimedAction,
}: CharacterWorkspacePanelProps) {
  const [subView, setSubView] = useState<'library' | 'controls'>('library');

  const selectedCharacter = useMemo(
    () =>
      stageCharacters.find((c) => c.id === selectedCharacterId) ?? stageCharacters[0] ?? null,
    [selectedCharacterId, stageCharacters],
  );

  const selectedLibraryItem = useMemo(
    () => (selectedCharacter ? library.find((l) => l.id === selectedCharacter.libraryId) : undefined),
    [library, selectedCharacter],
  );

  const stageCountByLibraryId = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const c of stageCharacters) {
      counts[c.libraryId] = (counts[c.libraryId] ?? 0) + 1;
    }
    return counts;
  }, [stageCharacters]);

  const effectiveView = subView === 'controls' && !selectedCharacter ? 'library' : subView;

  return (
    <section
      aria-label="Panel de personajes pixel art"
      className="flex flex-col rounded-lg border border-[#233048] bg-[#111827] lg:max-h-[600px]"
    >
      {/* Top Bar: Library vs Controls + Active Character Selector */}
      <div className="space-y-2 border-b border-[#233048] px-3.5 py-2.5">
        <div className="flex items-center justify-between gap-2">
          <div
            role="group"
            aria-label="Vista del panel de personajes"
            className="flex flex-1 items-center gap-1 rounded border border-[#233048] bg-[#0a0e17] p-0.5"
          >
            <button
              type="button"
              onClick={() => setSubView('library')}
              aria-pressed={effectiveView === 'library'}
              data-testid="characters-subview-library"
              className={`flex flex-1 items-center justify-center gap-1.5 rounded py-1.5 text-xs font-medium transition-colors ${
                effectiveView === 'library'
                  ? 'bg-[#1e2c45] text-[#eef3fb]'
                  : 'text-[#9fb0cb] hover:text-[#eef3fb]'
              }`}
            >
              <Users className="h-3.5 w-3.5" aria-hidden="true" />
              Biblioteca
            </button>
            <button
              type="button"
              disabled={!selectedCharacter}
              onClick={() => setSubView('controls')}
              aria-pressed={effectiveView === 'controls'}
              data-testid="characters-subview-controls"
              className={`flex flex-1 items-center justify-center gap-1.5 rounded py-1.5 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${
                effectiveView === 'controls'
                  ? 'bg-[#1e2c45] text-[#eef3fb]'
                  : 'text-[#9fb0cb] hover:text-[#eef3fb]'
              }`}
            >
              <Sliders className="h-3.5 w-3.5" aria-hidden="true" />
              Controles ({stageCharacters.length})
            </button>
          </div>
        </div>

        {/* Active Stage Character Selector when >= 1 character exists on stage */}
        {stageCharacters.length > 0 && (
          <div className="flex items-center justify-between gap-2 text-xs">
            <label htmlFor="active-stage-char-select" className="shrink-0 text-[11px] text-[#9fb0cb]">
              En escena:
            </label>
            <select
              id="active-stage-char-select"
              value={selectedCharacter?.id ?? ''}
              onChange={(e) => {
                onSelectCharacter(e.target.value);
                setSubView('controls');
              }}
              className="min-w-0 flex-1 rounded border border-[#233048] bg-[#0d1321] px-2 py-1 text-xs text-[#eef3fb]"
            >
              {stageCharacters.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} (Capa #{c.zIndex})
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto p-3.5 studio-scroll">
        {effectiveView === 'library' || !selectedCharacter ? (
          <CharacterLibraryPanel
            library={library}
            stageCountByLibraryId={stageCountByLibraryId}
            missingAssets={missingAssets}
            onAddToStage={(libId) => {
              onAddToStage(libId);
              setSubView('controls');
            }}
            onOpenImporter={onOpenImporter}
            onDeleteCustomCharacter={onDeleteCustomCharacter}
            onRelinkAsset={onRelinkAsset}
          />
        ) : (
          <CharacterControlsPanel
            characters={stageCharacters}
            selectedCharacter={selectedCharacter}
            libraryItem={selectedLibraryItem}
            liveSnapshots={liveSnapshots}
            timedActions={timedActions}
            currentTimeSec={currentTimeSec}
            durationSec={durationSec}
            onSelectCharacter={(id) => onSelectCharacter(id)}
            onUpdateCharacter={onUpdateCharacter}
            onUpdateLipSync={onUpdateLipSync}
            onUpdateDanceSync={onUpdateDanceSync}
            onTriggerManualAnimation={onTriggerManualAnimation}
            onClearManualOverride={onClearManualOverride}
            onMoveLayer={onMoveLayer}
            onDuplicate={onDuplicate}
            onDelete={onDelete}
            onAddTimedAction={onAddTimedAction}
            onDeleteTimedAction={onDeleteTimedAction}
          />
        )}
      </div>
    </section>
  );
}
