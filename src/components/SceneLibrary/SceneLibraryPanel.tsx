import { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Eye,
  ImagePlus,
  Layers,
  Pencil,
  Search,
  Star,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { MissingSceneAssetNotice } from '../../hooks/useScenes';
import { filterAndSortScenes } from '../../services/sceneService';
import {
  ALL_SCENE_CATEGORIES,
  SCENE_CATEGORY_LABELS_ES,
  type SceneCategoryId,
  type SceneLibraryItem,
  type SceneSortMode,
} from '../../types/scene';

interface SceneLibraryPanelProps {
  library: SceneLibraryItem[];
  activeSceneId: string | null;
  previewingSceneId: string | null;
  favoriteIds: string[];
  recentIds: string[];
  missingAssets: MissingSceneAssetNotice[];
  onSelectScenario: (sceneId: string | null) => void;
  onPreviewScenario: (sceneId: string | null) => void;
  onToggleFavorite: (sceneId: string) => void;
  onOpenBackgroundImporter: () => void;
  onOpenLayeredImporter: () => void;
  onRenameCustomScene: (sceneId: string, nextName: string) => void;
  onDeleteCustomScene: (sceneId: string) => void;
  onRelinkMissingAsset: (notice: MissingSceneAssetNotice, file: File) => void;
}

export function SceneLibraryPanel({
  library,
  activeSceneId,
  previewingSceneId,
  favoriteIds,
  recentIds,
  missingAssets,
  onSelectScenario,
  onPreviewScenario,
  onToggleFavorite,
  onOpenBackgroundImporter,
  onOpenLayeredImporter,
  onRenameCustomScene,
  onDeleteCustomScene,
  onRelinkMissingAsset,
}: SceneLibraryPanelProps) {
  const [category, setCategory] = useState<SceneCategoryId | 'all'>('all');
  const [bitDepthFilter, setBitDepthFilter] = useState<'all' | '16bit' | '32bit' | 'hd'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortMode, setSortMode] = useState<SceneSortMode>('category');
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState('');
  const relinkNoticeRef = useRef<MissingSceneAssetNotice | null>(null);
  const relinkInputRef = useRef<HTMLInputElement | null>(null);

  const favSet = useMemo(() => new Set(favoriteIds), [favoriteIds]);

  const filteredScenes = useMemo(
    () =>
      filterAndSortScenes(library, {
        category,
        bitDepth: bitDepthFilter,
        searchQuery,
        onlyFavorites,
        sortMode,
        favoriteIds,
        recentIds,
      }),
    [bitDepthFilter, category, favoriteIds, library, onlyFavorites, recentIds, searchQuery, sortMode],
  );

  const handleTriggerRelink = (notice: MissingSceneAssetNotice) => {
    relinkNoticeRef.current = notice;
    relinkInputRef.current?.click();
  };

  return (
    <div className="space-y-3" data-testid="scene-library-panel">
      {/* Hidden input for relinking missing custom scene blobs */}
      <input
        ref={relinkInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp"
        className="hidden"
        aria-label="Revincular archivo de imagen faltante"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file && relinkNoticeRef.current) {
            onRelinkMissingAsset(relinkNoticeRef.current, file);
          }
          e.target.value = '';
        }}
      />

      {/* Header + Import Actions */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-xs font-semibold text-[#eef3fb]">Biblioteca de escenarios</h3>
          <p className="text-[11px] text-[#9fb0cb]">
            Ediciones 16-bit, 32-bit y Alta Calidad (HD) · Valparaíso, Navideño y más
          </p>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onOpenBackgroundImporter}
            data-testid="open-background-importer"
            title="Importar una imagen propia (PNG, JPG o WEBP)"
            className="inline-flex items-center gap-1 rounded border border-[#38bdf8]/60 bg-[#0c2438] px-2 py-1 text-[11px] font-medium text-[#7dd3fc] hover:bg-[#10304a]"
          >
            <ImagePlus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Fondo</span>
          </button>
          <button
            type="button"
            onClick={onOpenLayeredImporter}
            data-testid="open-layered-importer"
            title="Importar escenario compuesto por varias capas PNG"
            className="inline-flex items-center gap-1 rounded border border-[#8b5cf6]/60 bg-[#1e1238] px-2 py-1 text-[11px] font-medium text-[#c4b5fd] hover:bg-[#2a194d]"
          >
            <Layers className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Capas</span>
          </button>
        </div>
      </div>

      {/* Missing IndexedDB Assets Notice */}
      {missingAssets.length > 0 && (
        <div className="space-y-1.5 rounded border border-amber-500/50 bg-amber-500/10 p-2 text-[11px] text-amber-200">
          <div className="flex items-center gap-1.5 font-semibold">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-400" aria-hidden="true" />
            <span>Recursos de escenario faltantes</span>
          </div>
          {missingAssets.map((notice) => (
            <div key={notice.blobId} className="flex items-center justify-between gap-2">
              <span className="truncate text-[10px]">
                {notice.name} ({notice.fileName})
              </span>
              <button
                type="button"
                onClick={() => handleTriggerRelink(notice)}
                className="inline-flex shrink-0 items-center gap-1 rounded border border-amber-400/60 bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-medium text-amber-100 hover:bg-amber-500/30"
              >
                <Upload className="h-3 w-3" aria-hidden="true" />
                Revincular
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Search + Sort + Favorites Filter */}
      <div className="flex items-center gap-1.5">
        <div className="relative flex-1">
          <Search
            className="pointer-events-none absolute top-1/2 left-2 h-3.5 w-3.5 -translate-y-1/2 text-[#6b7d99]"
            aria-hidden="true"
          />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Buscar escenario..."
            aria-label="Buscar escenario por nombre"
            data-testid="scene-search-input"
            className="w-full rounded border border-[#233048] bg-[#0a0e17] py-1 pr-2 pl-7 text-xs text-[#eef3fb] placeholder-[#6b7d99] focus:border-[#38bdf8] focus:outline-none"
          />
        </div>
        <select
          value={sortMode}
          onChange={(e) => setSortMode(e.target.value as SceneSortMode)}
          aria-label="Ordenar escenarios"
          data-testid="scene-sort-select"
          className="rounded border border-[#233048] bg-[#0a0e17] px-2 py-1 text-[11px] text-[#cbd5e1] focus:border-[#38bdf8] focus:outline-none"
        >
          <option value="category">Categoría</option>
          <option value="name">Nombre</option>
          <option value="recent">Recientes</option>
          <option value="favorites">Favoritos</option>
        </select>
        <button
          type="button"
          onClick={() => setOnlyFavorites((v) => !v)}
          aria-pressed={onlyFavorites}
          title="Filtrar solo favoritos"
          aria-label="Filtrar escenarios favoritos"
          data-testid="scene-filter-favorites"
          className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded border transition-colors ${
            onlyFavorites
              ? 'border-amber-400/60 bg-amber-400/15 text-amber-300'
              : 'border-[#233048] bg-[#0a0e17] text-[#6b7d99] hover:text-amber-300'
          }`}
        >
          <Star className={`h-3.5 w-3.5 ${onlyFavorites ? 'fill-current' : ''}`} aria-hidden="true" />
        </button>
      </div>

      {/* 16-bit / 32-bit / Alta Calidad Filter */}
      <div
        className="grid grid-cols-4 gap-1 rounded border border-[#233048] bg-[#0a0e17] p-0.5"
        role="group"
        aria-label="Filtrar escenarios por estilo visual"
      >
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
            aria-pressed={bitDepthFilter === opt.id}
            data-testid={`scene-bitdepth-${opt.id}`}
            className={`rounded px-1.5 py-1 text-[10px] font-semibold transition-colors ${
              bitDepthFilter === opt.id
                ? opt.id === 'hd'
                  ? 'bg-[#064e3b] text-[#a7f3d0]'
                  : opt.id === '32bit'
                    ? 'bg-[#2e1065] text-[#e9d5ff]'
                    : 'bg-[#0c2438] text-[#7dd3fc]'
                : 'text-[#9fb0cb] hover:text-[#eef3fb]'
            }`}
          >
            {opt.label}
          </button>
        ))}
      </div>

      {/* Category Filter Selector */}
      <div className="flex flex-wrap gap-1" role="group" aria-label="Categorías de escenarios">
        <button
          type="button"
          onClick={() => setCategory('all')}
          aria-pressed={category === 'all'}
          data-testid="scene-cat-all"
          className={`rounded border px-2 py-0.5 text-[10px] font-medium transition-colors ${
            category === 'all'
              ? 'border-[#38bdf8] bg-[#0c2438] text-[#7dd3fc]'
              : 'border-[#233048] bg-[#0d1321] text-[#9fb0cb] hover:text-[#eef3fb]'
          }`}
        >
          Todos ({library.length})
        </button>
        {ALL_SCENE_CATEGORIES.map((cat) => {
          const count =
            cat === 'custom'
              ? library.filter((s) => s.isCustom).length
              : library.filter((s) => s.category === cat).length;
          return (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              aria-pressed={category === cat}
              data-testid={`scene-cat-${cat}`}
              className={`rounded border px-2 py-0.5 text-[10px] font-medium transition-colors ${
                category === cat
                  ? 'border-[#22c55e] bg-[#0f2419] text-[#4ade80]'
                  : 'border-[#233048] bg-[#0d1321] text-[#9fb0cb] hover:text-[#eef3fb]'
              }`}
            >
              {SCENE_CATEGORY_LABELS_ES[cat]} ({count})
            </button>
          );
        })}
      </div>

      {/* Quick Clear Background option when active */}
      {activeSceneId && (
        <div className="flex items-center justify-between rounded border border-[#233048] bg-[#0a0e17] px-2.5 py-1.5 text-[11px]">
          <span className="text-[#9fb0cb]">
            Activo:{' '}
            <strong className="text-[#4ade80]">
              {library.find((s) => s.id === activeSceneId)?.name ?? 'Escenario'}
            </strong>
          </span>
          <button
            type="button"
            onClick={() => onSelectScenario(null)}
            className="text-[11px] font-medium text-[#9fb0cb] hover:text-rose-300"
          >
            Quitar fondo
          </button>
        </div>
      )}

      {/* Scenario Cards List */}
      <div className="max-h-[420px] space-y-2.5 overflow-y-auto pr-1">
        {filteredScenes.length === 0 ? (
          <div className="rounded border border-dashed border-[#233048] bg-[#0a0e17] px-3 py-6 text-center">
            <p className="text-xs font-medium text-[#cbd5e1]">No se encontraron escenarios</p>
            <p className="mt-1 text-[11px] text-[#6b7d99]">
              Prueba otra categoría o importa un fondo propio PNG, JPG o WEBP.
            </p>
          </div>
        ) : (
          filteredScenes.map((scene) => {
            const isSelected = scene.id === activeSceneId;
            const isPreviewing = scene.id === previewingSceneId;
            const isFav = favSet.has(scene.id);
            const isEditing = editingId === scene.id;

            return (
              <div
                key={scene.id}
                data-testid={`scene-card-${scene.id}`}
                className={`overflow-hidden rounded-md border bg-[#0d1321] transition-colors ${
                  isSelected
                    ? 'border-[#22c55e] bg-[#0c1d16]'
                    : isPreviewing
                      ? 'border-[#38bdf8]'
                      : 'border-[#233048] hover:border-[#324464]'
                }`}
              >
                {/* Large Crisp Pixel Thumbnail */}
                <div className="relative aspect-video w-full overflow-hidden border-b border-[#1c283f] bg-[#050810]">
                  {scene.thumbnailDataUrl ? (
                    <img
                      src={scene.thumbnailDataUrl}
                      alt={`Miniatura de ${scene.name}`}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                      style={{ imageRendering: scene.bitDepth === 'hd' ? 'auto' : 'pixelated' }}
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-[11px] text-[#6b7d99]">
                      Sin miniatura
                    </div>
                  )}

                  {/* Top-left Status & Bit-Depth Indicators */}
                  <div className="absolute top-1.5 left-1.5 flex items-center gap-1">
                    {scene.bitDepth && (
                      <span
                        className={`rounded border px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide ${
                          scene.bitDepth === 'hd'
                            ? 'border-[#10b981]/70 bg-[#052e22]/95 text-[#a7f3d0]'
                            : scene.bitDepth === '32bit'
                              ? 'border-[#c084fc]/70 bg-[#1f0d3b]/95 text-[#e9d5ff]'
                              : 'border-[#38bdf8]/60 bg-[#081f33]/95 text-[#7dd3fc]'
                        }`}
                      >
                        {scene.bitDepth === 'hd'
                          ? 'ALTA CALIDAD'
                          : scene.bitDepth === '32bit'
                            ? '32-BIT'
                            : '16-BIT'}
                      </span>
                    )}
                    <span
                      className={`rounded border px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide ${
                        scene.bitDepth === 'hd'
                          ? 'border-[#34d399]/50 bg-[#0a0e17]/90 text-[#6ee7b7]'
                          : scene.isDemo
                            ? 'border-amber-400/50 bg-[#0a0e17]/90 text-amber-300'
                            : scene.assetStatus === 'loaded'
                              ? 'border-[#22c55e]/60 bg-[#0a0e17]/90 text-[#4ade80]'
                              : 'border-rose-500/60 bg-[#0a0e17]/90 text-rose-300'
                      }`}
                    >
                      {scene.bitDepth === 'hd'
                        ? 'Ilustración HD'
                        : scene.isDemo
                          ? 'Demo'
                          : scene.assetStatus === 'loaded'
                            ? scene.isLayered
                              ? `Cargado · ${scene.layers.length} capas`
                              : 'Fondo cargado'
                            : 'Recurso faltante'}
                    </span>
                  </div>

                  {/* Top-right Favorite Toggle */}
                  <button
                    type="button"
                    onClick={() => onToggleFavorite(scene.id)}
                    aria-label={isFav ? `Quitar ${scene.name} de favoritos` : `Marcar ${scene.name} como favorito`}
                    className={`absolute top-1.5 right-1.5 inline-flex h-6 w-6 items-center justify-center rounded border bg-[#0a0e17]/85 transition-colors ${
                      isFav
                        ? 'border-amber-400/60 text-amber-300'
                        : 'border-[#233048] text-[#9fb0cb] hover:text-amber-300'
                    }`}
                  >
                    <Star className={`h-3 w-3 ${isFav ? 'fill-current' : ''}`} aria-hidden="true" />
                  </button>

                  {scene.subTag && (
                    <span className="absolute bottom-1.5 left-1.5 rounded bg-[#0a0e17]/90 px-1.5 py-0.5 text-[10px] font-medium text-[#7dd3fc]">
                      {scene.subTag}
                    </span>
                  )}
                </div>

                {/* Card Details & Actions */}
                <div className="space-y-2 p-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      {isEditing ? (
                        <div className="flex items-center gap-1">
                          <input
                            type="text"
                            value={editDraft}
                            onChange={(e) => setEditDraft(e.target.value)}
                            aria-label="Nuevo nombre del escenario"
                            className="w-full rounded border border-[#38bdf8] bg-[#0a0e17] px-1.5 py-0.5 text-xs text-[#eef3fb] focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              onRenameCustomScene(scene.id, editDraft);
                              setEditingId(null);
                            }}
                            aria-label="Confirmar nombre"
                            className="rounded bg-[#22c55e] p-1 text-[#06110a]"
                          >
                            <Check className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingId(null)}
                            aria-label="Cancelar edición"
                            className="rounded border border-[#233048] p-1 text-[#9fb0cb]"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </div>
                      ) : (
                        <h4 className="truncate text-xs font-semibold text-[#eef3fb]">
                          {scene.name}
                        </h4>
                      )}
                      <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[10px] text-[#9fb0cb]">
                        <span>{SCENE_CATEGORY_LABELS_ES[scene.category]}</span>
                        <span aria-hidden="true">·</span>
                        <span>{scene.variants.length} variantes</span>
                      </div>
                    </div>

                    {scene.isCustom && !isEditing && (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingId(scene.id);
                            setEditDraft(scene.name);
                          }}
                          title="Cambiar nombre"
                          aria-label={`Renombrar ${scene.name}`}
                          className="rounded border border-[#233048] p-1 text-[#9fb0cb] hover:text-[#eef3fb]"
                        >
                          <Pencil className="h-3 w-3" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteCustomScene(scene.id)}
                          title="Eliminar fondo personalizado"
                          aria-label={`Eliminar ${scene.name}`}
                          className="rounded border border-[#233048] p-1 text-[#9fb0cb] hover:border-rose-500/60 hover:text-rose-300"
                        >
                          <Trash2 className="h-3 w-3" aria-hidden="true" />
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Variants List */}
                  <div className="flex flex-wrap gap-1">
                    {scene.variants.map((v) => (
                      <span
                        key={v.id}
                        className="rounded border border-[#1f2d45] bg-[#0a0e17] px-1.5 py-0.5 text-[9px] text-[#9fb0cb]"
                      >
                        {v.label}
                      </span>
                    ))}
                  </div>

                  {/* PREVISUALIZAR + UTILIZAR ESCENARIO Buttons */}
                  <div className="flex items-center gap-1.5 pt-0.5">
                    <button
                      type="button"
                      onClick={() => onPreviewScenario(scene.id)}
                      data-testid={`preview-scene-${scene.id}`}
                      aria-pressed={isPreviewing}
                      className={`inline-flex flex-1 items-center justify-center gap-1 rounded border px-2 py-1 text-[11px] font-medium transition-colors ${
                        isPreviewing
                          ? 'border-[#38bdf8] bg-[#0c2438] text-[#7dd3fc]'
                          : 'border-[#233048] bg-[#0a0e17] text-[#cbd5e1] hover:border-[#324464]'
                      }`}
                    >
                      <Eye className="h-3 w-3" aria-hidden="true" />
                      <span>{isPreviewing ? 'Previsualizando' : 'Previsualizar'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onSelectScenario(scene.id)}
                      data-testid={`use-scene-${scene.id}`}
                      className={`inline-flex flex-1 items-center justify-center gap-1 rounded border px-2 py-1 text-[11px] font-semibold transition-colors ${
                        isSelected
                          ? 'border-[#22c55e] bg-[#22c55e] text-[#05120a]'
                          : 'border-[#22c55e]/60 bg-[#0f2419] text-[#4ade80] hover:bg-[#163625]'
                      }`}
                    >
                      <Check className="h-3 w-3" aria-hidden="true" />
                      <span>{isSelected ? 'En uso' : 'Utilizar escenario'}</span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
