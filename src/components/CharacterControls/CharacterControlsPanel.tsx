import { useState } from 'react';
import {
  Activity,
  Clock,
  FlipHorizontal2,
  Info,
  Layers,
  Move,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { formatAudioTime } from '../../services/audioService';
import {
  ALL_ANIMATION_CATEGORIES,
  ANIMATION_LABELS_ES,
  type AnimationCategory,
} from '../../types/animation';
import type {
  CharacterControlMode,
  CharacterLiveSnapshot,
  DanceSyncMode,
  StageCharacterInstance,
} from '../../types/character';
import type { CharacterTimedAction } from '../../types/characterAction';
import type { CharacterLibraryItem } from '../../types/spritesheet';
import { AnimationSelectorGrid } from '../AnimationSelector/AnimationSelectorGrid';
import { CharacterLayersTab } from '../CharacterLayers/CharacterLayersTab';
import { SliderControl, ToggleSwitch } from '../StyleInspector/StyleControlPrimitives';

type ControlTabId = 'transform' | 'animation' | 'behavior' | 'layers';

interface CharacterControlsPanelProps {
  characters: StageCharacterInstance[];
  selectedCharacter: StageCharacterInstance;
  libraryItem: CharacterLibraryItem | undefined;
  liveSnapshots: Record<string, CharacterLiveSnapshot>;
  timedActions: CharacterTimedAction[];
  currentTimeSec: number;
  durationSec: number;
  onSelectCharacter: (instanceId: string) => void;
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

const CONTROL_TABS: { id: ControlTabId; label: string; ariaLabel: string; icon: typeof Move }[] = [
  { id: 'transform', label: 'Transformar', ariaLabel: 'Transformación', icon: Move },
  { id: 'animation', label: 'Animación', ariaLabel: 'Animación', icon: Sparkles },
  { id: 'behavior', label: 'Ritmo/Sync', ariaLabel: 'Comportamiento y sincronización', icon: Activity },
  { id: 'layers', label: 'Capas', ariaLabel: 'Capas y orden', icon: Layers },
];

const DANCE_MODES: { value: DanceSyncMode; label: string }[] = [
  { value: 'soft', label: 'Suave' },
  { value: 'normal', label: 'Normal' },
  { value: 'energetic', label: 'Energético' },
  { value: 'party', label: 'Fiesta' },
];

const MOUTH_LABELS_ES = {
  closed: 'Cerrada',
  half: 'Media',
  open: 'Abierta',
};

function parseMmSsToMs(raw: string): number | null {
  const trimmed = raw.trim();
  const match = /^(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?$/.exec(trimmed);
  if (!match) return null;
  const mins = Number.parseInt(match[1], 10);
  const secs = Number.parseInt(match[2], 10);
  const ms = match[3] ? Number.parseInt(match[3].padEnd(3, '0'), 10) : 0;
  if (secs > 59) return null;
  return (mins * 60 + secs) * 1000 + ms;
}

export function CharacterControlsPanel({
  characters,
  selectedCharacter,
  libraryItem,
  liveSnapshots,
  timedActions,
  currentTimeSec,
  durationSec,
  onSelectCharacter,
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
}: CharacterControlsPanelProps) {
  const [activeTab, setActiveTab] = useState<ControlTabId>('transform');

  // Timed Action form state
  const [actionStartText, setActionStartText] = useState('00:00');
  const [actionEndText, setActionEndText] = useState('00:05');
  const [actionAnim, setActionAnim] = useState<AnimationCategory>('SINGING');
  const [actionSpeed, setActionSpeed] = useState(1);
  const [actionPriority, setActionPriority] = useState(1);
  const [actionFormError, setActionFormError] = useState<string | null>(null);

  const live = liveSnapshots[selectedCharacter.id];
  const resolvedAnim = live?.resolvedAnimation ?? selectedCharacter.currentAnimation;
  const charTimedActions = timedActions.filter(
    (a) => a.characterInstanceId === selectedCharacter.id,
  );

  const handleCreateTimedAction = () => {
    const startMs = parseMmSsToMs(actionStartText);
    const endMs = parseMmSsToMs(actionEndText);
    if (startMs === null || endMs === null) {
      setActionFormError('Usa el formato MM:SS (ej. 00:02 a 00:08).');
      return;
    }
    if (endMs <= startMs) {
      setActionFormError('El tiempo final debe ser mayor que el inicial.');
      return;
    }
    setActionFormError(null);
    onAddTimedAction({
      characterInstanceId: selectedCharacter.id,
      startMs,
      endMs,
      animation: actionAnim,
      speed: actionSpeed,
      priority: actionPriority,
    });
  };

  return (
    <div className="space-y-3">
      {/* 4 Control Tabs */}
      <div
        role="tablist"
        aria-label="Pestañas de control de personaje"
        className="grid grid-cols-4 gap-1 rounded border border-[#233048] bg-[#0a0e17] p-1"
      >
        {CONTROL_TABS.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              aria-label={tab.ariaLabel}
              onClick={() => setActiveTab(tab.id)}
              className={`flex flex-col items-center justify-center gap-0.5 rounded px-1 py-1.5 text-[10px] font-medium transition-colors whitespace-nowrap ${
                isActive
                  ? 'bg-[#1e2c45] text-[#eef3fb]'
                  : 'text-[#9fb0cb] hover:text-[#eef3fb]'
              }`}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: TRANSFORMACIÓN */}
      {activeTab === 'transform' && (
        <div className="space-y-3">
          <SliderControl
            id="char-pos-x"
            label="Posición X"
            value={selectedCharacter.x}
            min={6}
            max={94}
            step={0.5}
            unit="%"
            onChange={(x) => onUpdateCharacter(selectedCharacter.id, { x })}
          />
          <SliderControl
            id="char-pos-y"
            label="Posición Y"
            value={selectedCharacter.y}
            min={10}
            max={90}
            step={0.5}
            unit="%"
            onChange={(y) => onUpdateCharacter(selectedCharacter.id, { y })}
          />
          <SliderControl
            id="char-scale"
            label="Escala"
            value={selectedCharacter.scale}
            min={0.35}
            max={3.5}
            step={0.05}
            unit="x"
            onChange={(scale) => onUpdateCharacter(selectedCharacter.id, { scale })}
          />
          <SliderControl
            id="char-rotation"
            label="Rotación"
            value={selectedCharacter.rotation}
            min={-180}
            max={180}
            step={1}
            unit="°"
            onChange={(rotation) => onUpdateCharacter(selectedCharacter.id, { rotation })}
          />
          <SliderControl
            id="char-opacity"
            label="Opacidad"
            value={Math.round(selectedCharacter.opacity * 100)}
            min={10}
            max={100}
            step={1}
            unit="%"
            onChange={(pct) => onUpdateCharacter(selectedCharacter.id, { opacity: pct / 100 })}
          />

          <div className="flex items-center justify-between gap-2 border-t border-[#1c283f] pt-2.5">
            <button
              type="button"
              onClick={() =>
                onUpdateCharacter(selectedCharacter.id, { flipX: !selectedCharacter.flipX })
              }
              aria-pressed={selectedCharacter.flipX}
              className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                selectedCharacter.flipX
                  ? 'border-[#38bdf8] bg-[#0c2438] text-[#7dd3fc]'
                  : 'border-[#233048] bg-[#0d1321] text-[#cbd5e1] hover:border-[#324464]'
              }`}
            >
              <FlipHorizontal2 className="h-3.5 w-3.5" aria-hidden="true" />
              Voltear horizontal
            </button>
            <button
              type="button"
              onClick={() =>
                onUpdateCharacter(selectedCharacter.id, {
                  x: 50,
                  y: 54,
                  scale: libraryItem?.defaultScale ?? 1.4,
                  rotation: 0,
                  flipX: false,
                  opacity: 1,
                })
              }
              title="Restablecer transformación"
              className="inline-flex items-center gap-1 rounded border border-[#233048] bg-[#0d1321] px-2.5 py-1.5 text-xs text-[#9fb0cb] hover:text-[#eef3fb]"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Reset
            </button>
          </div>

          {/* Quick Alignment */}
          <div className="space-y-1.5">
            <span className="text-[11px] font-medium text-[#9fb0cb]">Alineación rápida</span>
            <div className="grid grid-cols-3 gap-1.5">
              <button
                type="button"
                onClick={() => onUpdateCharacter(selectedCharacter.id, { x: 20 })}
                className="rounded border border-[#233048] bg-[#0d1321] py-1 text-[11px] text-[#cbd5e1] hover:border-[#324464]"
              >
                Izquierda
              </button>
              <button
                type="button"
                onClick={() => onUpdateCharacter(selectedCharacter.id, { x: 50, y: 54 })}
                className="rounded border border-[#233048] bg-[#0d1321] py-1 text-[11px] text-[#cbd5e1] hover:border-[#324464]"
              >
                Centrar
              </button>
              <button
                type="button"
                onClick={() => onUpdateCharacter(selectedCharacter.id, { x: 80 })}
                className="rounded border border-[#233048] bg-[#0d1321] py-1 text-[11px] text-[#cbd5e1] hover:border-[#324464]"
              >
                Derecha
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: ANIMACIÓN */}
      {activeTab === 'animation' && (
        <div className="space-y-3.5">
          {/* Live Status Summary */}
          <div className="flex items-center justify-between rounded border border-[#233048] bg-[#0a0e17] px-2.5 py-2 text-[11px]">
            <span className="text-[#9fb0cb]">
              Activa:{' '}
              <strong className="text-[#4ade80]" data-testid="character-active-anim-label">
                {ANIMATION_LABELS_ES[resolvedAnim]}
              </strong>
            </span>
            <span className="font-mono-tabular text-[#7dd3fc]">
              Cuadro #{live?.currentFrame ?? 0} · {live?.effectiveSpeed ?? selectedCharacter.animationSpeed}x
            </span>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#eef3fb]">Seleccionar animación</span>
              {selectedCharacter.manualOverrideAnimation && (
                <button
                  type="button"
                  onClick={() => onClearManualOverride(selectedCharacter.id)}
                  className="text-[11px] text-[#38bdf8] hover:underline"
                >
                  Volver a automático
                </button>
              )}
            </div>
            <AnimationSelectorGrid
              libraryItem={libraryItem}
              activeAnimation={resolvedAnim}
              onSelectAnimation={(cat) => onTriggerManualAnimation(selectedCharacter.id, cat)}
            />
          </div>

          <SliderControl
            id="char-anim-speed"
            label="Velocidad de animación"
            value={selectedCharacter.animationSpeed}
            min={0.25}
            max={3}
            step={0.05}
            unit="x"
            onChange={(animationSpeed) =>
              onUpdateCharacter(selectedCharacter.id, { animationSpeed })
            }
          />

          <ToggleSwitch
            id="char-anim-loop"
            label="Repetición en bucle"
            checked={selectedCharacter.loop}
            onChange={(loop) => onUpdateCharacter(selectedCharacter.id, { loop })}
          />

          <div className="flex items-center gap-2 border-t border-[#1c283f] pt-2.5">
            <button
              type="button"
              onClick={() =>
                onUpdateCharacter(selectedCharacter.id, {
                  isPlaying: !selectedCharacter.isPlaying,
                })
              }
              data-testid="toggle-character-anim-play"
              className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded border px-3 py-1.5 text-xs font-medium transition-colors ${
                selectedCharacter.isPlaying
                  ? 'border-[#38bdf8]/60 bg-[#0c2438] text-[#7dd3fc]'
                  : 'border-[#22c55e] bg-[#0f2419] text-[#4ade80]'
              }`}
            >
              {selectedCharacter.isPlaying ? (
                <>
                  <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                  Pausar animación
                </>
              ) : (
                <>
                  <Play className="h-3.5 w-3.5" aria-hidden="true" />
                  Reproducir animación
                </>
              )}
            </button>
          </div>
        </div>
      )}

      {/* TAB 3: COMPORTAMIENTO (Automático / Manual / LipSync / DanceSync / Acciones Temporales) */}
      {activeTab === 'behavior' && (
        <div className="space-y-4">
          {/* Control Mode Selector */}
          <div className="space-y-1.5">
            <span className="text-xs font-semibold text-[#eef3fb]">Modo de control</span>
            <div className="grid grid-cols-3 gap-1 rounded border border-[#233048] bg-[#0a0e17] p-1">
              {(
                [
                  { value: 'auto', label: 'Automático' },
                  { value: 'manual', label: 'Manual' },
                  { value: 'audio-sync', label: 'Sinc. audio' },
                ] as { value: CharacterControlMode; label: string }[]
              ).map((m) => (
                <button
                  key={m.value}
                  type="button"
                  onClick={() =>
                    onUpdateCharacter(selectedCharacter.id, {
                      controlMode: m.value,
                      autoSyncEnabled: m.value !== 'manual',
                      manualOverrideAnimation: m.value === 'manual' ? null : selectedCharacter.manualOverrideAnimation,
                    })
                  }
                  aria-pressed={selectedCharacter.controlMode === m.value}
                  className={`rounded py-1 text-[11px] font-medium transition-colors ${
                    selectedCharacter.controlMode === m.value
                      ? 'bg-[#1e2c45] text-[#eef3fb]'
                      : 'text-[#9fb0cb] hover:text-[#eef3fb]'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          <ToggleSwitch
            id="char-auto-sync"
            label="Sincronización automática con la música"
            checked={selectedCharacter.autoSyncEnabled}
            onChange={(autoSyncEnabled) =>
              onUpdateCharacter(selectedCharacter.id, {
                autoSyncEnabled,
                controlMode: autoSyncEnabled
                  ? selectedCharacter.controlMode === 'manual'
                    ? 'auto'
                    : selectedCharacter.controlMode
                  : 'manual',
              })
            }
          />

          {/* Quick Manual Override Triggers */}
          <div className="space-y-1.5 border-t border-[#1c283f] pt-2.5">
            <span className="text-[11px] font-medium text-[#9fb0cb]">
              Disparo manual rápido (tiene prioridad mientras está activo)
            </span>
            <AnimationSelectorGrid
              compact
              libraryItem={libraryItem}
              activeAnimation={resolvedAnim}
              onSelectAnimation={(cat) => onTriggerManualAnimation(selectedCharacter.id, cat)}
            />
          </div>

          {/* LipSyncEngine Controls */}
          <div className="space-y-2.5 border-t border-[#1c283f] pt-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#eef3fb]">
                Sincronización labial (LipSync)
              </span>
              <span className="font-mono-tabular text-[10px] text-[#7dd3fc]">
                Boca: {MOUTH_LABELS_ES[live?.mouthState ?? 'closed']} · {live?.vocalEnergy ?? 0}%
              </span>
            </div>

            <div className="flex items-start gap-2 rounded border border-[#233048] bg-[#0a0e17] p-2 text-[10px] leading-relaxed text-[#9fb0cb]">
              <Info className="mt-0.5 h-3 w-3 shrink-0 text-[#38bdf8]" aria-hidden="true" />
              <span>
                Simulación visual aproximada basada en energía y amplitud del audio (Web Audio API);
                no realiza reconocimiento de voz ni fonemas.
              </span>
            </div>

            <ToggleSwitch
              id="char-lipsync-enabled"
              label="Activar sincronización labial"
              checked={selectedCharacter.lipSync.enabled}
              onChange={(enabled) => onUpdateLipSync(selectedCharacter.id, { enabled })}
            />

            {selectedCharacter.lipSync.enabled && (
              <div className="space-y-2">
                <SliderControl
                  id="lipsync-threshold"
                  label="Umbral de activación"
                  value={selectedCharacter.lipSync.threshold}
                  min={0.01}
                  max={0.4}
                  step={0.01}
                  onChange={(threshold) => onUpdateLipSync(selectedCharacter.id, { threshold })}
                />
                <SliderControl
                  id="lipsync-sensitivity"
                  label="Sensibilidad"
                  value={selectedCharacter.lipSync.sensitivity}
                  min={0.5}
                  max={3}
                  step={0.1}
                  unit="x"
                  onChange={(sensitivity) => onUpdateLipSync(selectedCharacter.id, { sensitivity })}
                />
                <SliderControl
                  id="lipsync-smoothing"
                  label="Suavizado"
                  value={selectedCharacter.lipSync.smoothing}
                  min={0.1}
                  max={0.9}
                  step={0.05}
                  onChange={(smoothing) => onUpdateLipSync(selectedCharacter.id, { smoothing })}
                />
                <SliderControl
                  id="lipsync-min-change"
                  label="Tiempo mín. entre cambios"
                  value={selectedCharacter.lipSync.minChangeMs}
                  min={45}
                  max={350}
                  step={5}
                  unit="ms"
                  onChange={(minChangeMs) => onUpdateLipSync(selectedCharacter.id, { minChangeMs })}
                />
                <SliderControl
                  id="lipsync-release"
                  label="Tiempo de relajación"
                  value={selectedCharacter.lipSync.releaseMs}
                  min={60}
                  max={500}
                  step={10}
                  unit="ms"
                  onChange={(releaseMs) => onUpdateLipSync(selectedCharacter.id, { releaseMs })}
                />
              </div>
            )}
          </div>

          {/* DanceSyncEngine Controls */}
          <div className="space-y-2.5 border-t border-[#1c283f] pt-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#eef3fb]">
                Sincronización de baile (DanceSync)
              </span>
              <span className="font-mono-tabular text-[10px] text-[#4ade80]">
                Ritmo: {live?.danceEnergy ?? 0}% · Pulso: {live?.beatPulse ?? 0}%
              </span>
            </div>

            <ToggleSwitch
              id="char-dancesync-enabled"
              label="Activar reacción al ritmo"
              checked={selectedCharacter.danceSync.enabled}
              onChange={(enabled) => onUpdateDanceSync(selectedCharacter.id, { enabled })}
            />

            {selectedCharacter.danceSync.enabled && (
              <div className="space-y-2">
                <div className="grid grid-cols-4 gap-1">
                  {DANCE_MODES.map((dm) => (
                    <button
                      key={dm.value}
                      type="button"
                      onClick={() => onUpdateDanceSync(selectedCharacter.id, { mode: dm.value })}
                      aria-pressed={selectedCharacter.danceSync.mode === dm.value}
                      className={`rounded border py-1 text-[10px] font-medium transition-colors ${
                        selectedCharacter.danceSync.mode === dm.value
                          ? 'border-[#22c55e] bg-[#0f2419] text-[#4ade80]'
                          : 'border-[#233048] bg-[#0d1321] text-[#9fb0cb]'
                      }`}
                    >
                      {dm.label}
                    </button>
                  ))}
                </div>
                <SliderControl
                  id="dancesync-sensitivity"
                  label="Sensibilidad rítmica"
                  value={selectedCharacter.danceSync.sensitivity}
                  min={0.5}
                  max={3}
                  step={0.1}
                  unit="x"
                  onChange={(sensitivity) =>
                    onUpdateDanceSync(selectedCharacter.id, { sensitivity })
                  }
                />
                <SliderControl
                  id="dancesync-intensity"
                  label="Intensidad de movimiento"
                  value={selectedCharacter.danceSync.intensity}
                  min={0.2}
                  max={2}
                  step={0.1}
                  unit="x"
                  onChange={(intensity) => onUpdateDanceSync(selectedCharacter.id, { intensity })}
                />
                <SliderControl
                  id="dancesync-speed"
                  label="Velocidad de baile"
                  value={selectedCharacter.danceSync.speed}
                  min={0.5}
                  max={2}
                  step={0.1}
                  unit="x"
                  onChange={(speed) => onUpdateDanceSync(selectedCharacter.id, { speed })}
                />
                <SliderControl
                  id="dancesync-threshold"
                  label="Umbral de activación"
                  value={selectedCharacter.danceSync.threshold}
                  min={0.02}
                  max={0.4}
                  step={0.01}
                  onChange={(threshold) => onUpdateDanceSync(selectedCharacter.id, { threshold })}
                />
              </div>
            )}
          </div>

          {/* Timed Actions Section (Prepared for Stage 4+ Multi-Track Timeline) */}
          <div className="space-y-2 border-t border-[#1c283f] pt-3">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#eef3fb]">
                <Clock className="h-3.5 w-3.5 text-[#a78bfa]" aria-hidden="true" />
                Acciones temporales
              </span>
              <button
                type="button"
                onClick={() => {
                  const start = Math.floor(currentTimeSec);
                  const end = Math.min(
                    Math.max(start + 4, Math.floor(durationSec || start + 4)),
                    start + 5,
                  );
                  setActionStartText(formatAudioTime(start));
                  setActionEndText(formatAudioTime(end));
                }}
                className="text-[10px] text-[#38bdf8] hover:underline"
              >
                Usar tiempo actual
              </button>
            </div>

            {actionFormError && (
              <p className="text-[11px] text-red-400">{actionFormError}</p>
            )}

            <div className="grid grid-cols-2 gap-1.5">
              <input
                type="text"
                value={actionStartText}
                onChange={(e) => setActionStartText(e.target.value)}
                placeholder="00:00"
                aria-label="Inicio de acción temporal"
                className="rounded border border-[#233048] bg-[#0d1321] px-2 py-1 font-mono-tabular text-xs text-[#eef3fb]"
              />
              <input
                type="text"
                value={actionEndText}
                onChange={(e) => setActionEndText(e.target.value)}
                placeholder="00:05"
                aria-label="Fin de acción temporal"
                className="rounded border border-[#233048] bg-[#0d1321] px-2 py-1 font-mono-tabular text-xs text-[#eef3fb]"
              />
              <select
                aria-label="Animación de la acción temporal"
                value={actionAnim}
                onChange={(e) => setActionAnim(e.target.value as AnimationCategory)}
                className="rounded border border-[#233048] bg-[#0d1321] px-2 py-1 text-xs text-[#eef3fb]"
              >
                {ALL_ANIMATION_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {ANIMATION_LABELS_ES[cat]}
                  </option>
                ))}
              </select>
              <div className="flex gap-1">
                <input
                  type="number"
                  min={0.5}
                  max={2.5}
                  step={0.1}
                  value={actionSpeed}
                  onChange={(e) => setActionSpeed(Number(e.target.value) || 1)}
                  aria-label="Velocidad de acción temporal"
                  title="Velocidad"
                  className="w-1/2 rounded border border-[#233048] bg-[#0d1321] px-1.5 py-1 font-mono-tabular text-xs text-[#eef3fb]"
                />
                <input
                  type="number"
                  min={1}
                  max={10}
                  value={actionPriority}
                  onChange={(e) => setActionPriority(Number(e.target.value) || 1)}
                  aria-label="Prioridad de acción temporal"
                  title="Prioridad"
                  className="w-1/2 rounded border border-[#233048] bg-[#0d1321] px-1.5 py-1 font-mono-tabular text-xs text-[#eef3fb]"
                />
              </div>
            </div>

            <button
              type="button"
              onClick={handleCreateTimedAction}
              data-testid="add-timed-action-btn"
              className="inline-flex w-full items-center justify-center gap-1 rounded border border-[#8b5cf6]/60 bg-[#1e1538] py-1.5 text-xs font-medium text-[#c4b5fd] hover:bg-[#2a1d4f]"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Programar intervalo de animación
            </button>

            {charTimedActions.length > 0 && (
              <div className="space-y-1">
                {charTimedActions.map((act) => (
                  <div
                    key={act.id}
                    className="flex items-center justify-between gap-2 rounded border border-[#233048] bg-[#0d1321] px-2 py-1.5 text-[11px]"
                  >
                    <div className="min-w-0">
                      <span className="font-mono-tabular text-[#7dd3fc]">
                        {formatAudioTime(act.startMs / 1000)}–{formatAudioTime(act.endMs / 1000)}
                      </span>{' '}
                      <span className="font-medium text-[#eef3fb]">
                        {ANIMATION_LABELS_ES[act.animation]}
                      </span>{' '}
                      <span className="font-mono-tabular text-[#6b7d99]">({act.speed}x)</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => onDeleteTimedAction(act.id)}
                      aria-label="Eliminar acción temporal"
                      className="rounded p-0.5 text-[#6b7d99] hover:text-red-400"
                    >
                      <Trash2 className="h-3 w-3" aria-hidden="true" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 4: CAPAS */}
      {activeTab === 'layers' && (
        <CharacterLayersTab
          characters={characters}
          selectedCharacter={selectedCharacter}
          liveSnapshots={liveSnapshots}
          onSelectCharacter={onSelectCharacter}
          onMoveLayer={onMoveLayer}
          onUpdateCharacter={onUpdateCharacter}
          onDuplicate={onDuplicate}
          onDelete={onDelete}
        />
      )}
    </div>
  );
}
