import { useState } from 'react';
import {
  Layers,
  Mic2,
  Move,
  Palette,
  RotateCcw,
  Sparkles,
  Square,
  SwatchBook,
  Type,
  Wand2,
} from 'lucide-react';
import type {
  CustomFontRecord,
  StyleInspectorTab,
  SubtitleScopeMode,
  SubtitleStyle,
  SubtitleStylePreset,
  WordTiming,
} from '../../types/style';
import type { SubtitleBlock } from '../../types/subtitle';
import { TextTab } from './TextTab';
import { ColorTab } from './ColorTab';
import { OutlineShadowTab } from './OutlineShadowTab';
import { BackgroundTab } from './BackgroundTab';
import { PositionTab } from './PositionTab';
import { AnimationTab } from './AnimationTab';
import { KaraokeTab } from './KaraokeTab';
import { StylePresetsLibrary } from './StylePresetsLibrary';

interface StyleInspectorPanelProps {
  scopeMode: SubtitleScopeMode;
  onChangeScopeMode: (mode: SubtitleScopeMode) => void;
  targetBlock: SubtitleBlock | null;
  effectiveStyle: SubtitleStyle;
  customFonts: CustomFontRecord[];
  favoriteColors: string[];
  customPresets: SubtitleStylePreset[];
  isPreviewingAnimation: boolean;
  onStylePatch: (patch: Partial<SubtitleStyle>) => void;
  onResetTypography: () => void;
  onApplyCurrentToAll: () => void;
  onResetIndividualToGlobal: () => void;
  onImportFontFile: (file: File) => void;
  onRemoveCustomFont: (id: string) => void;
  onToggleFavoriteColor: (hex: string) => void;
  onApplyPreset: (preset: SubtitleStylePreset) => void;
  onSaveCustomPreset: (name: string) => void;
  onDuplicatePreset: (preset: SubtitleStylePreset) => void;
  onRenameCustomPreset: (id: string, nextName: string) => void;
  onDeleteCustomPreset: (id: string) => void;
  onTogglePreviewAnimation: () => void;
  onUpdateWordTimings: (blockId: string, timings: WordTiming[] | undefined) => void;
}

const INSPECTOR_TABS: { id: StyleInspectorTab; label: string; Icon: typeof Type }[] = [
  { id: 'text', label: 'Texto', Icon: Type },
  { id: 'color', label: 'Color', Icon: Palette },
  { id: 'outline', label: 'Contorno', Icon: Sparkles },
  { id: 'background', label: 'Fondo', Icon: Square },
  { id: 'position', label: 'Posición', Icon: Move },
  { id: 'animation', label: 'Animación', Icon: Wand2 },
  { id: 'karaoke', label: 'Karaoke', Icon: Mic2 },
];

export function StyleInspectorPanel({
  scopeMode,
  onChangeScopeMode,
  targetBlock,
  effectiveStyle,
  customFonts,
  favoriteColors,
  customPresets,
  isPreviewingAnimation,
  onStylePatch,
  onResetTypography,
  onApplyCurrentToAll,
  onResetIndividualToGlobal,
  onImportFontFile,
  onRemoveCustomFont,
  onToggleFavoriteColor,
  onApplyPreset,
  onSaveCustomPreset,
  onDuplicatePreset,
  onRenameCustomPreset,
  onDeleteCustomPreset,
  onTogglePreviewAnimation,
  onUpdateWordTimings,
}: StyleInspectorPanelProps) {
  const [activeTab, setActiveTab] = useState<StyleInspectorTab>('text');
  const [showPresetsLibrary, setShowPresetsLibrary] = useState(false);

  const hasIndividualOverride = Boolean(
    targetBlock?.styleOverride && Object.keys(targetBlock.styleOverride).length > 0,
  );

  return (
    <section
      aria-label="Panel lateral de personalización de subtítulos"
      className="flex flex-col rounded-lg border border-[#233048] bg-[#111827] lg:h-[520px]"
    >
      {/* Inspector Header: Global/Individual Scope + Style Presets Library Switch */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#233048] px-3.5 py-2.5">
        <div
          role="group"
          aria-label="Modo de aplicación de estilos"
          className="flex items-center gap-0.5 rounded-md border border-[#233048] bg-[#0d1321] p-0.5"
        >
          <button
            type="button"
            onClick={() => onChangeScopeMode('global')}
            aria-pressed={scopeMode === 'global'}
            title="Aplicar los cambios a todos los subtítulos"
            className={`inline-flex items-center gap-1 rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
              scopeMode === 'global'
                ? 'bg-[#1e2c45] text-[#4ade80]'
                : 'text-[#9fb0cb] hover:text-white'
            }`}
          >
            <Layers className="h-3 w-3" aria-hidden="true" />
            Global
          </button>
          <button
            type="button"
            onClick={() => onChangeScopeMode('individual')}
            aria-pressed={scopeMode === 'individual'}
            title="Aplicar los cambios solo al subtítulo seleccionado"
            className={`rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
              scopeMode === 'individual'
                ? 'bg-[#1e2c45] text-[#a78bfa]'
                : 'text-[#9fb0cb] hover:text-white'
            }`}
          >
            Individual
          </button>
        </div>

        <button
          type="button"
          onClick={() => setShowPresetsLibrary((prev) => !prev)}
          aria-pressed={showPresetsLibrary}
          title="Abrir biblioteca de estilos predefinidos y personalizados"
          className={`inline-flex h-7 items-center gap-1.5 rounded-md border px-2.5 text-xs font-semibold transition-colors whitespace-nowrap ${
            showPresetsLibrary
              ? 'border-[#8b5cf6] bg-[#8b5cf6]/20 text-[#c4b5fd]'
              : 'border-[#324464] bg-[#172033] text-[#eef3fb] hover:border-[#8b5cf6]'
          }`}
        >
          <SwatchBook className="h-3.5 w-3.5 text-[#a78bfa]" aria-hidden="true" />
          Estilos
        </button>
      </div>

      {/* Individual Scope Contextual Notice */}
      {scopeMode === 'individual' && (
        <div className="flex items-center justify-between gap-2 border-b border-[#1c283f] bg-[#15182d] px-3.5 py-1.5 text-[11px]">
          <span className="truncate text-[#c4b5fd]">
            {targetBlock
              ? `Editando bloque #${targetBlock.index}${hasIndividualOverride ? ' (estilo propio)' : ' (heredado)'}`
              : 'Selecciona un subtítulo abajo para editarlo'}
          </span>
          {targetBlock && hasIndividualOverride && (
            <button
              type="button"
              onClick={onResetIndividualToGlobal}
              title="Quitar personalización individual y volver al estilo global"
              className="inline-flex shrink-0 items-center gap-1 text-[#9fb0cb] hover:text-white whitespace-nowrap"
            >
              <RotateCcw className="h-3 w-3" aria-hidden="true" />
              Heredar global
            </button>
          )}
        </div>
      )}

      {/* 7-Tab Navigation Bar */}
      {!showPresetsLibrary && (
        <div
          role="tablist"
          aria-label="Categorías de personalización"
          className="grid grid-cols-4 gap-1 border-b border-[#233048] bg-[#0d1321] p-1.5 sm:grid-cols-7 lg:grid-cols-4"
        >
          {INSPECTOR_TABS.map(({ id, label, Icon }) => {
            const isActive = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setActiveTab(id)}
                className={`inline-flex items-center justify-center gap-1 rounded px-1.5 py-1.5 text-[11px] font-medium transition-colors whitespace-nowrap ${
                  isActive
                    ? 'bg-[#1e2c45] text-[#eef3fb] shadow-sm'
                    : 'text-[#9fb0cb] hover:bg-[#141d2e] hover:text-[#eef3fb]'
                }`}
              >
                <Icon
                  className={`h-3 w-3 shrink-0 ${isActive ? 'text-[#38bdf8]' : 'text-[#6b7d99]'}`}
                  aria-hidden="true"
                />
                <span>{label}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Scrollable Tab Body */}
      <div className="studio-scroll flex-1 overflow-y-auto p-3.5">
        {showPresetsLibrary ? (
          <StylePresetsLibrary
            currentStyle={effectiveStyle}
            customPresets={customPresets}
            onApplyPreset={(preset) => {
              onApplyPreset(preset);
              setShowPresetsLibrary(false);
            }}
            onSaveCurrentAsPreset={onSaveCustomPreset}
            onDuplicatePreset={onDuplicatePreset}
            onRenameCustomPreset={onRenameCustomPreset}
            onDeleteCustomPreset={onDeleteCustomPreset}
          />
        ) : (
          <>
            {activeTab === 'text' && (
              <TextTab
                style={effectiveStyle}
                customFonts={customFonts}
                onChange={onStylePatch}
                onResetTypography={onResetTypography}
                onApplyToAll={onApplyCurrentToAll}
                onImportFontFile={onImportFontFile}
                onRemoveCustomFont={onRemoveCustomFont}
              />
            )}

            {activeTab === 'color' && (
              <ColorTab
                style={effectiveStyle}
                favoriteColors={favoriteColors}
                onChange={onStylePatch}
                onToggleFavoriteColor={onToggleFavoriteColor}
                onSaveAsCustomPreset={onSaveCustomPreset}
              />
            )}

            {activeTab === 'outline' && (
              <OutlineShadowTab style={effectiveStyle} onChange={onStylePatch} />
            )}

            {activeTab === 'background' && (
              <BackgroundTab style={effectiveStyle} onChange={onStylePatch} />
            )}

            {activeTab === 'position' && (
              <PositionTab style={effectiveStyle} onChange={onStylePatch} />
            )}

            {activeTab === 'animation' && (
              <AnimationTab
                style={effectiveStyle}
                isPreviewingAnimation={isPreviewingAnimation}
                canPreviewAnimation={targetBlock !== null}
                onChange={onStylePatch}
                onTogglePreviewAnimation={onTogglePreviewAnimation}
              />
            )}

            {activeTab === 'karaoke' && (
              <KaraokeTab
                style={effectiveStyle}
                targetBlock={targetBlock}
                onChange={onStylePatch}
                onUpdateWordTimings={onUpdateWordTimings}
              />
            )}
          </>
        )}
      </div>
    </section>
  );
}
