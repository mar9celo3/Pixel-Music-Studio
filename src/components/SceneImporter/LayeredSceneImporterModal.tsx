import { useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, Eye, EyeOff, Layers, Plus, Trash2, X } from 'lucide-react';
import type { SaveLayeredSceneInput } from '../../hooks/useScenes';
import {
  guessLayerRoleFromFilename,
  validateBackgroundImageFile,
} from '../../services/backgroundImporter';
import {
  ALL_SCENE_CATEGORIES,
  SCENE_CATEGORY_LABELS_ES,
  type SceneCategoryId,
} from '../../types/scene';
import {
  SCENE_LAYER_DEFAULT_PARALLAX,
  SCENE_LAYER_ROLE_LABELS_ES,
  type SceneLayerRole,
} from '../../types/sceneLayer';

interface DraftLayer {
  tempId: string;
  name: string;
  role: SceneLayerRole;
  file: File;
  previewUrl: string;
  visible: boolean;
  opacity: number;
  scale: number;
  offsetX: number;
  offsetY: number;
  parallaxFactor: number;
}

interface LayeredSceneImporterModalProps {
  open: boolean;
  onClose: () => void;
  onSave: (input: SaveLayeredSceneInput, applyImmediately: boolean) => Promise<void>;
}

const ROLES: SceneLayerRole[] = ['sky', 'far', 'mid', 'foreground'];

export function LayeredSceneImporterModal({
  open,
  onClose,
  onSave,
}: LayeredSceneImporterModalProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [name, setName] = useState('Mi escenario por capas');
  const [category, setCategory] = useState<SceneCategoryId>('custom');
  const [layers, setLayers] = useState<DraftLayer[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (!open) {
      layers.forEach((l) => URL.revokeObjectURL(l.previewUrl));
      setLayers([]);
      setName('Mi escenario por capas');
      setCategory('custom');
      setError(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  if (!open) return null;

  const handleAddFiles = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setError(null);
    const additions: DraftLayer[] = [];

    Array.from(fileList).forEach((file, idx) => {
      const check = validateBackgroundImageFile(file);
      if (!check.valid) {
        setError(check.error ?? `Archivo no válido: ${file.name}`);
        return;
      }
      const role = guessLayerRoleFromFilename(file.name, layers.length + idx);
      additions.push({
        tempId: `draft_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 5)}`,
        name: file.name.replace(/\.[^.]+$/, ''),
        role,
        file,
        previewUrl: URL.createObjectURL(file),
        visible: true,
        opacity: 1,
        scale: 1,
        offsetX: 0,
        offsetY: 0,
        parallaxFactor: SCENE_LAYER_DEFAULT_PARALLAX[role],
      });
    });

    if (additions.length > 0) {
      setLayers((prev) => [...prev, ...additions]);
    }
  };

  const moveDraft = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= layers.length) return;
    setLayers((prev) => {
      const next = [...prev];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  };

  const updateDraft = (tempId: string, patch: Partial<DraftLayer>) => {
    setLayers((prev) => prev.map((l) => (l.tempId === tempId ? { ...l, ...patch } : l)));
  };

  const removeDraft = (tempId: string) => {
    setLayers((prev) => {
      const target = prev.find((l) => l.tempId === tempId);
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((l) => l.tempId !== tempId);
    });
  };

  const handleConfirm = async (applyImmediately: boolean) => {
    if (layers.length === 0) {
      setError('Agrega al menos una capa PNG para crear el escenario.');
      return;
    }
    setIsSaving(true);
    setError(null);
    try {
      await onSave(
        {
          name: name.trim() || 'Escenario por capas',
          category,
          layers: layers.map((l, order) => ({
            name: l.name,
            role: l.role,
            order,
            file: l.file,
            visible: l.visible,
            opacity: l.opacity,
            scale: l.scale,
            offsetX: l.offsetX,
            offsetY: l.offsetY,
            parallaxFactor: l.parallaxFactor,
            fitMode: 'cover',
          })),
        },
        applyImmediately,
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar el escenario.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="layered-importer-title"
      data-testid="layered-importer-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 sm:p-5"
      onClick={onClose}
    >
      <div
        className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-lg border border-[#324464] bg-[#111827] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#233048] px-4 py-3">
          <div className="flex items-center gap-2">
            <Layers className="h-4 w-4 text-[#a855f7]" aria-hidden="true" />
            <h2 id="layered-importer-title" className="text-sm font-semibold text-[#eef3fb]">
              Importar escenario por capas (Parallax PNG)
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar importador de capas"
            className="rounded p-1 text-[#9fb0cb] hover:bg-[#1e2c45] hover:text-[#eef3fb]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="space-y-4 overflow-y-auto p-4">
          <input
            ref={inputRef}
            type="file"
            multiple
            accept="image/png,image/webp,image/jpeg,.png,.webp,.jpg,.jpeg"
            data-testid="layered-files-input"
            className="hidden"
            onChange={(e) => {
              handleAddFiles(e.target.files);
              e.target.value = '';
            }}
          />

          {/* Live Composited Preview */}
          <div className="relative aspect-video w-full overflow-hidden rounded border border-[#233048] bg-[#050810]">
            {layers.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center px-4 text-center">
                <p className="text-xs font-medium text-[#cbd5e1]">
                  Carga tus archivos PNG independientes (cielo, montañas, ciudad, primer plano)
                </p>
                <button
                  type="button"
                  onClick={() => inputRef.current?.click()}
                  className="mt-3 inline-flex items-center gap-1.5 rounded border border-[#8b5cf6] bg-[#1e1238] px-3 py-1.5 text-xs font-medium text-[#c4b5fd] hover:bg-[#2a194d]"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  Seleccionar capas PNG
                </button>
              </div>
            ) : (
              layers.map(
                (l, idx) =>
                  l.visible && (
                    <img
                      key={l.tempId}
                      src={l.previewUrl}
                      alt={l.name}
                      className="pointer-events-none absolute inset-0 h-full w-full object-cover"
                      style={{
                        zIndex: idx + 1,
                        opacity: l.opacity,
                        imageRendering: 'pixelated',
                        transform: `translate(${l.offsetX}%, ${l.offsetY}%) scale(${l.scale})`,
                      }}
                    />
                  ),
              )
            )}
          </div>

          {/* Name, Category & Add More Layers */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_180px_auto] sm:items-end">
            <label className="space-y-1 text-xs">
              <span className="font-medium text-[#cbd5e1]">Nombre del escenario</span>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                data-testid="layered-scene-name-input"
                className="w-full rounded border border-[#233048] bg-[#0a0e17] px-2.5 py-1.5 text-xs text-[#eef3fb] focus:border-[#38bdf8] focus:outline-none"
              />
            </label>
            <label className="space-y-1 text-xs">
              <span className="font-medium text-[#cbd5e1]">Categoría</span>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as SceneCategoryId)}
                className="w-full rounded border border-[#233048] bg-[#0a0e17] px-2.5 py-1.5 text-xs text-[#eef3fb] focus:border-[#38bdf8] focus:outline-none"
              >
                {ALL_SCENE_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {SCENE_CATEGORY_LABELS_ES[cat]}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              className="inline-flex h-8 items-center justify-center gap-1 rounded border border-[#8b5cf6]/70 bg-[#1e1238] px-3 text-xs font-medium text-[#c4b5fd] hover:bg-[#2a194d]"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Añadir PNGs
            </button>
          </div>

          {/* Ordered Layer Editor List */}
          {layers.length > 0 && (
            <div className="space-y-2">
              <span className="text-[11px] font-medium text-[#9fb0cb]">
                Capas (de fondo atrás hacia primer plano adelante)
              </span>
              {layers.map((layer, idx) => (
                <div
                  key={layer.tempId}
                  data-testid={`draft-layer-${idx}`}
                  className="grid grid-cols-1 gap-2 rounded border border-[#233048] bg-[#0a0e17] p-2.5 sm:grid-cols-[44px_1fr_140px_90px_auto] sm:items-center"
                >
                  <img
                    src={layer.previewUrl}
                    alt={layer.name}
                    className="h-8 w-11 rounded border border-[#233048] bg-[#050810] object-cover"
                    style={{ imageRendering: 'pixelated' }}
                  />
                  <div className="min-w-0">
                    <p className="truncate text-xs font-medium text-[#eef3fb]">{layer.name}</p>
                    <p className="text-[10px] text-[#6b7d99]">
                      Orden #{idx + 1} · Parallax {layer.parallaxFactor.toFixed(2)}x
                    </p>
                  </div>
                  <select
                    value={layer.role}
                    aria-label={`Rol de capa ${layer.name}`}
                    onChange={(e) => {
                      const role = e.target.value as SceneLayerRole;
                      updateDraft(layer.tempId, {
                        role,
                        parallaxFactor: SCENE_LAYER_DEFAULT_PARALLAX[role],
                      });
                    }}
                    className="rounded border border-[#233048] bg-[#111827] px-2 py-1 text-[11px] text-[#cbd5e1]"
                  >
                    {ROLES.map((r) => (
                      <option key={r} value={r}>
                        {SCENE_LAYER_ROLE_LABELS_ES[r]}
                      </option>
                    ))}
                  </select>
                  <div className="flex items-center gap-1 text-[10px] text-[#9fb0cb]">
                    <span>Op:</span>
                    <input
                      type="number"
                      min={10}
                      max={100}
                      value={Math.round(layer.opacity * 100)}
                      onChange={(e) =>
                        updateDraft(layer.tempId, {
                          opacity: Math.max(0.1, Math.min(1, Number(e.target.value) / 100)),
                        })
                      }
                      aria-label={`Opacidad de ${layer.name}`}
                      className="w-12 rounded border border-[#233048] bg-[#111827] px-1 py-0.5 font-mono-tabular text-[11px] text-[#eef3fb]"
                    />
                    <span>%</span>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => updateDraft(layer.tempId, { visible: !layer.visible })}
                      aria-label={layer.visible ? 'Ocultar capa' : 'Mostrar capa'}
                      className="rounded border border-[#233048] p-1 text-[#9fb0cb] hover:text-[#eef3fb]"
                    >
                      {layer.visible ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                    </button>
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => moveDraft(idx, -1)}
                      aria-label="Mover capa atrás"
                      className="rounded border border-[#233048] p-1 text-[#9fb0cb] hover:text-[#eef3fb] disabled:opacity-30"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === layers.length - 1}
                      onClick={() => moveDraft(idx, 1)}
                      aria-label="Mover capa adelante"
                      className="rounded border border-[#233048] p-1 text-[#9fb0cb] hover:text-[#eef3fb] disabled:opacity-30"
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => removeDraft(layer.tempId)}
                      aria-label="Quitar capa"
                      className="rounded border border-[#233048] p-1 text-[#9fb0cb] hover:text-rose-300"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {error && (
            <p className="rounded border border-rose-500/50 bg-rose-500/10 px-3 py-1.5 text-xs text-rose-300">
              {error}
            </p>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-[#233048] px-4 py-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded border border-[#233048] bg-[#0d1321] px-3 py-1.5 text-xs font-medium text-[#cbd5e1]"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={layers.length === 0 || isSaving}
            onClick={() => void handleConfirm(true)}
            data-testid="save-layered-scene-and-use"
            className="rounded bg-[#22c55e] px-3.5 py-1.5 text-xs font-semibold text-[#05120a] hover:bg-[#4ade80] disabled:opacity-40"
          >
            {isSaving ? 'Guardando...' : 'Guardar escenario y utilizar'}
          </button>
        </div>
      </div>
    </div>
  );
}
