import { useEffect, useRef, useState } from 'react';
import { ImagePlus, Upload, X } from 'lucide-react';
import type { SaveSingleBackgroundInput } from '../../hooks/useScenes';
import { validateBackgroundImageFile } from '../../services/backgroundImporter';
import {
  ALL_SCENE_CATEGORIES,
  SCENE_CATEGORY_LABELS_ES,
  type SceneCategoryId,
} from '../../types/scene';
import { IMAGE_FIT_MODE_LABELS_ES, type ImageFitMode } from '../../types/sceneLayer';
import { SliderControl } from '../StyleInspector/StyleControlPrimitives';

interface BackgroundImporterModalProps {
  open: boolean;
  onClose: () => void;
  onSave: (input: SaveSingleBackgroundInput, applyImmediately: boolean) => Promise<void>;
}

const FIT_MODES: ImageFitMode[] = ['contain', 'cover', 'stretch', 'original'];

export function BackgroundImporterModal({
  open,
  onClose,
  onSave,
}: BackgroundImporterModalProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [dimensions, setDimensions] = useState<{ w: number; h: number } | null>(null);
  const [name, setName] = useState('');
  const [category, setCategory] = useState<SceneCategoryId>('custom');
  const [fitMode, setFitMode] = useState<ImageFitMode>('cover');
  const [scale, setScale] = useState(1);
  const [offsetX, setOffsetX] = useState(0);
  const [offsetY, setOffsetY] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [isDraggingOver, setIsDraggingOver] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (!open) {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      setFile(null);
      setPreviewUrl(null);
      setDimensions(null);
      setName('');
      setCategory('custom');
      setFitMode('cover');
      setScale(1);
      setOffsetX(0);
      setOffsetY(0);
      setError(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  if (!open) return null;

  const handleSelectFile = (chosen: File) => {
    const check = validateBackgroundImageFile(chosen);
    if (!check.valid) {
      setError(check.error ?? 'Imagen no válida.');
      return;
    }
    setError(null);
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    const url = URL.createObjectURL(chosen);
    setFile(chosen);
    setPreviewUrl(url);
    setName((prev) => prev || chosen.name.replace(/\.[^.]+$/, ''));

    const img = new Image();
    img.onload = () => setDimensions({ w: img.naturalWidth, h: img.naturalHeight });
    img.src = url;
  };

  const handleConfirm = async (applyImmediately: boolean) => {
    if (!file) {
      setError('Selecciona primero una imagen PNG, JPG o WEBP.');
      return;
    }
    setIsSaving(true);
    setError(null);
    try {
      await onSave(
        {
          name: name.trim() || file.name.replace(/\.[^.]+$/, ''),
          category,
          file,
          fitMode,
          scale,
          offsetX,
          offsetY,
        },
        applyImmediately,
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar el fondo.');
    } finally {
      setIsSaving(false);
    }
  };

  const previewObjectFit =
    fitMode === 'contain'
      ? 'object-contain'
      : fitMode === 'stretch'
        ? 'object-fill'
        : fitMode === 'original'
          ? 'object-none'
          : 'object-cover';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="bg-importer-title"
      data-testid="background-importer-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 sm:p-5"
      onClick={onClose}
    >
      <div
        className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-lg border border-[#324464] bg-[#111827] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#233048] px-4 py-3">
          <div className="flex items-center gap-2">
            <ImagePlus className="h-4 w-4 text-[#38bdf8]" aria-hidden="true" />
            <h2 id="bg-importer-title" className="text-sm font-semibold text-[#eef3fb]">
              Importar fondo propio (Mis Fondos)
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar importador de fondos"
            className="rounded p-1 text-[#9fb0cb] hover:bg-[#1e2c45] hover:text-[#eef3fb]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="space-y-4 overflow-y-auto p-4">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp"
            data-testid="background-file-input"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) handleSelectFile(f);
              e.target.value = '';
            }}
          />

          {!file ? (
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDraggingOver(true);
              }}
              onDragLeave={() => setIsDraggingOver(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDraggingOver(false);
                const dropped = e.dataTransfer.files?.[0];
                if (dropped) handleSelectFile(dropped);
              }}
              className={`flex flex-col items-center justify-center rounded-md border-2 border-dashed px-4 py-10 text-center transition-colors ${
                isDraggingOver
                  ? 'border-[#38bdf8] bg-[#0c2438]/60'
                  : 'border-[#324464] bg-[#0a0e17]'
              }`}
            >
              <Upload className="mb-2 h-7 w-7 text-[#38bdf8]" aria-hidden="true" />
              <p className="text-xs font-medium text-[#eef3fb]">
                Arrastra una imagen PNG, JPG o WEBP aquí
              </p>
              <p className="mt-1 text-[11px] text-[#9fb0cb]">
                Se almacenará localmente en IndexedDB para conservar calidad sin llenar localStorage.
              </p>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="mt-3 rounded border border-[#38bdf8] bg-[#0c2438] px-3 py-1.5 text-xs font-medium text-[#7dd3fc] hover:bg-[#12314a]"
              >
                Seleccionar archivo
              </button>
            </div>
          ) : (
            <>
              {/* Live Framing Preview */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px] text-[#9fb0cb]">
                  <span>
                    {file.name}
                    {dimensions ? ` · ${dimensions.w}×${dimensions.h}px` : ''}
                  </span>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="text-[#38bdf8] hover:underline"
                  >
                    Cambiar imagen
                  </button>
                </div>
                <div className="relative aspect-video w-full overflow-hidden rounded border border-[#233048] bg-[#050810]">
                  {previewUrl && (
                    <img
                      src={previewUrl}
                      alt="Vista previa del fondo importado"
                      className={`h-full w-full ${previewObjectFit}`}
                      style={{
                        imageRendering: 'pixelated',
                        transform: `translate(${offsetX}%, ${offsetY}%) scale(${scale})`,
                      }}
                    />
                  )}
                </div>
              </div>

              {/* Name & Category */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="space-y-1 text-xs">
                  <span className="font-medium text-[#cbd5e1]">Nombre del fondo</span>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    data-testid="background-name-input"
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
              </div>

              {/* Fit Mode Selector (Ajustar / Rellenar / Estirar / Original) */}
              <div className="space-y-1.5">
                <span className="text-xs font-medium text-[#cbd5e1]">Modo de adaptación</span>
                <div className="grid grid-cols-4 gap-1.5">
                  {FIT_MODES.map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setFitMode(m)}
                      aria-pressed={fitMode === m}
                      data-testid={`bg-fit-${m}`}
                      className={`rounded border py-1.5 text-xs font-medium transition-colors ${
                        fitMode === m
                          ? 'border-[#22c55e] bg-[#0f2419] text-[#4ade80]'
                          : 'border-[#233048] bg-[#0a0e17] text-[#9fb0cb] hover:text-[#eef3fb]'
                      }`}
                    >
                      {IMAGE_FIT_MODE_LABELS_ES[m]}
                    </button>
                  ))}
                </div>
              </div>

              {/* Framing Sliders */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <SliderControl
                  id="bg-import-scale"
                  label="Escala"
                  value={scale}
                  min={0.5}
                  max={2.5}
                  step={0.05}
                  unit="x"
                  onChange={setScale}
                />
                <SliderControl
                  id="bg-import-offset-x"
                  label="Posición X"
                  value={offsetX}
                  min={-40}
                  max={40}
                  step={1}
                  unit="%"
                  onChange={setOffsetX}
                />
                <SliderControl
                  id="bg-import-offset-y"
                  label="Posición Y"
                  value={offsetY}
                  min={-40}
                  max={40}
                  step={1}
                  unit="%"
                  onChange={setOffsetY}
                />
              </div>
            </>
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
            className="rounded border border-[#233048] bg-[#0d1321] px-3 py-1.5 text-xs font-medium text-[#cbd5e1] hover:border-[#324464]"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={!file || isSaving}
            onClick={() => void handleConfirm(false)}
            data-testid="save-background-library"
            className="rounded border border-[#38bdf8]/60 bg-[#0c2438] px-3 py-1.5 text-xs font-medium text-[#7dd3fc] hover:bg-[#12334f] disabled:opacity-40"
          >
            Guardar en biblioteca
          </button>
          <button
            type="button"
            disabled={!file || isSaving}
            onClick={() => void handleConfirm(true)}
            data-testid="save-background-and-use"
            className="rounded bg-[#22c55e] px-3.5 py-1.5 text-xs font-semibold text-[#05120a] hover:bg-[#4ade80] disabled:opacity-40"
          >
            {isSaving ? 'Guardando...' : 'Guardar y utilizar'}
          </button>
        </div>
      </div>
    </div>
  );
}
