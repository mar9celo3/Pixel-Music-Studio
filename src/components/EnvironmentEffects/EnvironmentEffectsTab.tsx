import { useState } from 'react';
import { Sparkles, Trash2, Wand2 } from 'lucide-react';
import { ENVIRONMENT_EFFECT_CATALOG, isSmoothVectorEffect } from '../../engines/ParticleEngine';
import {
  ENVIRONMENT_CATEGORY_LABELS_ES,
  RENDER_QUALITY_LABELS_ES,
  type EnvironmentEffectCategory,
  type EnvironmentEffectConfig,
  type EnvironmentEffectPlacement,
  type EnvironmentEffectType,
  type RenderQualityLevel,
} from '../../types/environmentEffect';
import { SliderControl, ToggleSwitch } from '../StyleInspector/StyleControlPrimitives';

interface EnvironmentEffectsTabProps {
  effects: EnvironmentEffectConfig[];
  quality: RenderQualityLevel;
  suggestedEffects?: string[];
  onToggleEffectType: (type: EnvironmentEffectType) => void;
  onUpdateEffect: (effectId: string, patch: Partial<EnvironmentEffectConfig>) => void;
  onRemoveEffect: (effectId: string) => void;
  onClearAllEffects: () => void;
  onApplySuggestedEffects: (types: EnvironmentEffectType[]) => void;
  onChangeQuality: (quality: RenderQualityLevel) => void;
}

const CATEGORIES: Array<EnvironmentEffectCategory | 'all'> = [
  'all',
  'climate',
  'nature',
  'sky',
  'marine',
  'music',
];

const QUALITY_LEVELS: RenderQualityLevel[] = ['low', 'medium', 'high'];

export function EnvironmentEffectsTab({
  effects,
  quality,
  suggestedEffects,
  onToggleEffectType,
  onUpdateEffect,
  onRemoveEffect,
  onClearAllEffects,
  onApplySuggestedEffects,
  onChangeQuality,
}: EnvironmentEffectsTabProps) {
  const [categoryFilter, setCategoryFilter] = useState<EnvironmentEffectCategory | 'all'>('all');

  const filteredCatalog =
    categoryFilter === 'all'
      ? ENVIRONMENT_EFFECT_CATALOG
      : ENVIRONMENT_EFFECT_CATALOG.filter((e) => e.category === categoryFilter);

  const visibleCatalog = [...filteredCatalog].sort((a, b) => {
    const aSmooth = isSmoothVectorEffect(a.type) ? 0 : 1;
    const bSmooth = isSmoothVectorEffect(b.type) ? 0 : 1;
    return aSmooth - bSmooth;
  });

  const validSuggestions = (suggestedEffects ?? []).filter((t): t is EnvironmentEffectType =>
    ENVIRONMENT_EFFECT_CATALOG.some((c) => c.type === t),
  );

  return (
    <div className="space-y-3" data-testid="environment-effects-tab">
      {/* Performance Quality Selector */}
      <div className="flex items-center justify-between gap-2 rounded border border-[#233048] bg-[#0a0e17] px-2.5 py-2">
        <span className="text-[11px] font-medium text-[#cbd5e1]">Calidad de partículas</span>
        <div className="flex items-center gap-1" role="group" aria-label="Calidad de efectos">
          {QUALITY_LEVELS.map((q) => (
            <button
              key={q}
              type="button"
              onClick={() => onChangeQuality(q)}
              aria-pressed={quality === q}
              data-testid={`env-quality-${q}`}
              className={`rounded border px-2 py-0.5 text-[10px] font-medium transition-colors ${
                quality === q
                  ? 'border-[#38bdf8] bg-[#0c2438] text-[#7dd3fc]'
                  : 'border-[#233048] bg-[#0d1321] text-[#9fb0cb] hover:text-[#eef3fb]'
              }`}
            >
              {RENDER_QUALITY_LABELS_ES[q]}
            </button>
          ))}
        </div>
      </div>

      {/* Quick actions: Suggested effects & Clear all */}
      <div className="flex flex-wrap items-center justify-between gap-1.5">
        {validSuggestions.length > 0 ? (
          <button
            type="button"
            onClick={() => onApplySuggestedEffects(validSuggestions)}
            data-testid="env-apply-suggested"
            className="inline-flex items-center gap-1 rounded border border-[#8b5cf6]/60 bg-[#1e1238] px-2 py-1 text-[11px] font-medium text-[#c4b5fd] hover:bg-[#2a194d]"
          >
            <Wand2 className="h-3 w-3" aria-hidden="true" />
            Ambiente sugerido
          </button>
        ) : (
          <span className="text-[11px] text-[#9fb0cb]">Efectos ambientales y musicales</span>
        )}
        {effects.length > 0 && (
          <button
            type="button"
            onClick={onClearAllEffects}
            className="text-[11px] font-medium text-[#9fb0cb] hover:text-rose-300"
          >
            Limpiar ({effects.length})
          </button>
        )}
      </div>

      {/* Category Filter */}
      <div className="flex flex-wrap gap-1" role="group" aria-label="Categorías de efectos">
        {CATEGORIES.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setCategoryFilter(cat)}
            aria-pressed={categoryFilter === cat}
            data-testid={`env-cat-${cat}`}
            className={`rounded border px-2 py-0.5 text-[10px] font-medium transition-colors ${
              categoryFilter === cat
                ? 'border-[#22c55e] bg-[#0f2419] text-[#4ade80]'
                : 'border-[#233048] bg-[#0d1321] text-[#9fb0cb] hover:text-[#eef3fb]'
            }`}
          >
            {cat === 'all' ? 'Todos' : ENVIRONMENT_CATEGORY_LABELS_ES[cat]}
          </button>
        ))}
      </div>

      {/* Effect Catalog Grid */}
      <div className="grid max-h-[160px] grid-cols-2 gap-1.5 overflow-y-auto pr-1">
        {visibleCatalog.map((entry) => {
          const active = effects.find((e) => e.type === entry.type && e.enabled);
          return (
            <button
              key={entry.type}
              type="button"
              onClick={() => onToggleEffectType(entry.type)}
              aria-pressed={Boolean(active)}
              data-testid={`env-effect-toggle-${entry.type}`}
              className={`flex items-center justify-between gap-1 rounded border px-2 py-1.5 text-left text-[11px] font-medium transition-colors ${
                active
                  ? 'border-[#22c55e] bg-[#0f2419] text-[#4ade80]'
                  : 'border-[#233048] bg-[#0d1321] text-[#cbd5e1] hover:border-[#324464]'
              }`}
            >
              <span className="truncate">{entry.label}</span>
              <Sparkles
                className={`h-3 w-3 shrink-0 ${active ? 'text-[#4ade80]' : 'text-[#475569]'}`}
                aria-hidden="true"
              />
            </button>
          );
        })}
      </div>

      {/* Active Effects Detailed Configuration */}
      {effects.length > 0 && (
        <div className="space-y-2 border-t border-[#1c283f] pt-2.5">
          <p className="text-[11px] font-semibold text-[#eef3fb]">
            Efectos configurados ({effects.length})
          </p>
          {effects.map((fx) => {
            const label =
              ENVIRONMENT_EFFECT_CATALOG.find((c) => c.type === fx.type)?.label ?? fx.type;
            return (
              <div
                key={fx.id}
                data-testid={`env-active-card-${fx.type}`}
                className="space-y-2 rounded-md border border-[#233048] bg-[#0a0e17] p-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex-1">
                    <ToggleSwitch
                      id={`fx-enable-${fx.id}`}
                      label={label}
                      checked={fx.enabled}
                      onChange={(enabled) => onUpdateEffect(fx.id, { enabled })}
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => onRemoveEffect(fx.id)}
                    aria-label={`Quitar efecto ${label}`}
                    title="Quitar efecto"
                    className="rounded border border-[#233048] p-1 text-[#9fb0cb] hover:border-rose-500/60 hover:text-rose-300"
                  >
                    <Trash2 className="h-3 w-3" aria-hidden="true" />
                  </button>
                </div>

                {fx.enabled && (
                  <div className="space-y-2 pt-1">
                    <div className="grid grid-cols-2 gap-1">
                      {(
                        [
                          { id: 'behind-characters', label: 'Detrás de personajes' },
                          { id: 'front-characters', label: 'Delante de personajes' },
                        ] as { id: EnvironmentEffectPlacement; label: string }[]
                      ).map((pos) => (
                        <button
                          key={pos.id}
                          type="button"
                          onClick={() => onUpdateEffect(fx.id, { placement: pos.id })}
                          aria-pressed={fx.placement === pos.id}
                          className={`rounded border py-1 text-[10px] font-medium transition-colors ${
                            fx.placement === pos.id
                              ? 'border-[#38bdf8] bg-[#0c2438] text-[#7dd3fc]'
                              : 'border-[#233048] bg-[#0d1321] text-[#9fb0cb]'
                          }`}
                        >
                          {pos.label}
                        </button>
                      ))}
                    </div>

                    {fx.type === 'top-title' && (
                      <label className="block space-y-1">
                        <span className="block text-[10px] font-medium text-[#cbd5e1]">
                          Texto del título superior
                        </span>
                        <input
                          type="text"
                          value={fx.titleText ?? 'MI VIDEOCLIP'}
                          onChange={(e) => onUpdateEffect(fx.id, { titleText: e.target.value })}
                          placeholder="Escribe el título del videoclip..."
                          aria-label="Texto del título superior"
                          data-testid="env-top-title-input"
                          className="w-full rounded border border-[#233048] bg-[#111827] px-2 py-1 text-[11px] text-[#eef3fb] placeholder-[#64748b] focus:border-[#38bdf8] focus:outline-none"
                        />
                      </label>
                    )}

                    {isSmoothVectorEffect(fx.type) && (
                      <div className="space-y-2 rounded border border-[#1c283f] bg-[#0d1321] p-2">
                        <label className="flex items-center justify-between text-[10px] text-[#cbd5e1]">
                          <span>Color / acento</span>
                          <input
                            type="color"
                            value={fx.titleColor ?? '#38bdf8'}
                            onChange={(e) => onUpdateEffect(fx.id, { titleColor: e.target.value })}
                            aria-label={`Color de ${label}`}
                            data-testid={`env-color-${fx.type}`}
                            className="h-5 w-9 cursor-pointer rounded border border-[#233048] bg-transparent"
                          />
                        </label>
                        <div className="grid grid-cols-2 gap-2">
                          <SliderControl
                            id={`fx-posx-${fx.id}`}
                            label="Posición X"
                            value={Math.round(fx.positionX ?? 50)}
                            min={5}
                            max={95}
                            step={1}
                            unit="%"
                            onChange={(positionX) => onUpdateEffect(fx.id, { positionX })}
                          />
                          <SliderControl
                            id={`fx-posy-${fx.id}`}
                            label="Posición Y"
                            value={Math.round(fx.positionY ?? 50)}
                            min={4}
                            max={96}
                            step={1}
                            unit="%"
                            onChange={(positionY) => onUpdateEffect(fx.id, { positionY })}
                          />
                        </div>
                      </div>
                    )}

                    <div className="grid grid-cols-2 gap-2">
                      <SliderControl
                        id={`fx-int-${fx.id}`}
                        label="Intensidad"
                        value={fx.intensity}
                        min={0.2}
                        max={2.0}
                        step={0.1}
                        unit="x"
                        onChange={(intensity) => onUpdateEffect(fx.id, { intensity })}
                      />
                      <SliderControl
                        id={`fx-spd-${fx.id}`}
                        label="Velocidad"
                        value={fx.speed}
                        min={0.2}
                        max={3.0}
                        step={0.1}
                        unit="x"
                        onChange={(speed) => onUpdateEffect(fx.id, { speed })}
                      />
                    </div>
                    <div className="grid grid-cols-3 gap-1.5">
                      <SliderControl
                        id={`fx-amt-${fx.id}`}
                        label={fx.type === 'audio-bars' ? 'Barras' : 'Cantidad'}
                        value={fx.amount}
                        min={fx.type === 'audio-bars' ? 12 : 5}
                        max={fx.type === 'audio-bars' ? 48 : 120}
                        step={fx.type === 'audio-bars' ? 2 : 5}
                        onChange={(amount) => onUpdateEffect(fx.id, { amount })}
                      />
                      <SliderControl
                        id={`fx-sz-${fx.id}`}
                        label="Tamaño"
                        value={fx.size}
                        min={0.5}
                        max={2.5}
                        step={0.1}
                        unit="x"
                        onChange={(size) => onUpdateEffect(fx.id, { size })}
                      />
                      <SliderControl
                        id={`fx-op-${fx.id}`}
                        label="Opacidad"
                        value={Math.round(fx.opacity * 100)}
                        min={10}
                        max={100}
                        step={5}
                        unit="%"
                        onChange={(pct) => onUpdateEffect(fx.id, { opacity: pct / 100 })}
                      />
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
