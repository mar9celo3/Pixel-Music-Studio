import { useEffect, useMemo, useRef, useState } from 'react';
import { Grid3X3, ImagePlus, Play, Save, X } from 'lucide-react';
import type { SaveCustomCharacterInput } from '../../hooks/useCharacters';
import {
  buildDefaultAnimationsForGrid,
  computeSpritesheetGrid,
  loadImageFromBlob,
  suggestSpritesheetGrid,
  validateSpritesheetFile,
} from '../../services/spritesheetService';
import {
  ALL_ANIMATION_CATEGORIES,
  ANIMATION_LABELS_ES,
  type AnimationCategory,
  type CharacterAnimationDef,
} from '../../types/animation';

interface CharacterImporterModalProps {
  open: boolean;
  onClose: () => void;
  onSaveCharacter: (
    input: SaveCustomCharacterInput,
    addToStageAfterSave: boolean,
  ) => Promise<void>;
}

export function CharacterImporterModal({
  open,
  onClose,
  onSaveCharacter,
}: CharacterImporterModalProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const gridCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const [file, setFile] = useState<File | null>(null);
  const [imageEl, setImageEl] = useState<HTMLImageElement | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [frameWidth, setFrameWidth] = useState(64);
  const [frameHeight, setFrameHeight] = useState(64);
  const [columns, setColumns] = useState(4);
  const [rows, setRows] = useState(1);
  const [defaultScale, setDefaultScale] = useState(1.4);
  const [defaultFps, setDefaultFps] = useState(8);
  const [previewCategory, setPreviewCategory] = useState<AnimationCategory>('IDLE');
  const [animations, setAnimations] = useState<
    Partial<Record<AnimationCategory, CharacterAnimationDef>>
  >({});

  const totalFrames = Math.max(1, columns * rows);

  // Reset form when closed
  useEffect(() => {
    if (!open) {
      setFile(null);
      setImageEl(null);
      setError(null);
      setIsSaving(false);
      setName('');
      setDescription('');
      setAnimations({});
    }
  }, [open]);

  const handleSelectFile = async (selected: File) => {
    const validationErr = validateSpritesheetFile(selected);
    if (validationErr) {
      setError(validationErr);
      return;
    }

    try {
      const img = await loadImageFromBlob(selected);
      const suggested = suggestSpritesheetGrid(img.naturalWidth, img.naturalHeight);
      const baseName = selected.name
        .replace(/\.(png|webp)$/i, '')
        .replace(/[_-]+/g, ' ')
        .trim();

      setFile(selected);
      setImageEl(img);
      setError(null);
      setName(baseName ? baseName.toUpperCase() : 'MI PERSONAJE');
      setDescription(`Personaje importado desde ${selected.name}`);
      setFrameWidth(suggested.frameWidth);
      setFrameHeight(suggested.frameHeight);
      setColumns(suggested.columns);
      setRows(suggested.rows);
      setDefaultFps(8);
      setDefaultScale(1.4);
      setAnimations(buildDefaultAnimationsForGrid(suggested.columns, suggested.rows, 8));
      setPreviewCategory('IDLE');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo cargar la imagen.');
    }
  };

  // Sync grid when user edits frameWidth / frameHeight
  const handleFrameSizeChange = (nextW: number, nextH: number) => {
    const safeW = Math.max(8, Math.floor(nextW || 8));
    const safeH = Math.max(8, Math.floor(nextH || 8));
    setFrameWidth(safeW);
    setFrameHeight(safeH);
    if (imageEl) {
      const grid = computeSpritesheetGrid(imageEl.naturalWidth, imageEl.naturalHeight, safeW, safeH);
      setColumns(grid.columns);
      setRows(grid.rows);
      setAnimations(buildDefaultAnimationsForGrid(grid.columns, grid.rows, defaultFps));
    }
  };

  // Sync frameWidth / frameHeight when user edits columns / rows
  const handleGridCountChange = (nextCols: number, nextRows: number) => {
    const safeCols = Math.max(1, Math.min(32, Math.floor(nextCols || 1)));
    const safeRows = Math.max(1, Math.min(32, Math.floor(nextRows || 1)));
    setColumns(safeCols);
    setRows(safeRows);
    if (imageEl) {
      const fw = Math.max(8, Math.floor(imageEl.naturalWidth / safeCols));
      const fh = Math.max(8, Math.floor(imageEl.naturalHeight / safeRows));
      setFrameWidth(fw);
      setFrameHeight(fh);
    }
    setAnimations(buildDefaultAnimationsForGrid(safeCols, safeRows, defaultFps));
  };

  const activePreviewAnim = useMemo(() => {
    return (
      animations[previewCategory] ??
      animations.IDLE ?? {
        id: 'IDLE' as AnimationCategory,
        name: 'Reposo',
        startFrame: 0,
        endFrame: Math.max(0, totalFrames - 1),
        fps: defaultFps,
        loop: true,
        playbackMode: 'loop' as const,
      }
    );
  }, [animations, defaultFps, previewCategory, totalFrames]);

  // Draw spritesheet + crisp grid overlay
  useEffect(() => {
    const canvas = gridCanvasRef.current;
    if (!canvas || !imageEl) return;

    const maxDisplayW = 460;
    const maxDisplayH = 260;
    const scale = Math.min(
      maxDisplayW / Math.max(1, imageEl.naturalWidth),
      maxDisplayH / Math.max(1, imageEl.naturalHeight),
      3,
    );
    const cw = Math.max(80, Math.round(imageEl.naturalWidth * scale));
    const ch = Math.max(80, Math.round(imageEl.naturalHeight * scale));
    canvas.width = cw;
    canvas.height = ch;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, cw, ch);
    // Checkerboard background for transparency verification
    const tile = 10;
    for (let y = 0; y < ch; y += tile) {
      for (let x = 0; x < cw; x += tile) {
        ctx.fillStyle = ((x / tile + y / tile) & 1) === 0 ? '#121a2b' : '#0b101c';
        ctx.fillRect(x, y, tile, tile);
      }
    }

    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(imageEl, 0, 0, cw, ch);

    // Highlight active animation frame range
    const cellW = frameWidth * scale;
    const cellH = frameHeight * scale;
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < columns; c += 1) {
        const idx = r * columns + c;
        const x = c * cellW;
        const y = r * cellH;
        const isInAnim = idx >= activePreviewAnim.startFrame && idx <= activePreviewAnim.endFrame;
        if (isInAnim) {
          ctx.fillStyle = 'rgba(34, 197, 94, 0.16)';
          ctx.fillRect(x, y, cellW, cellH);
        }
        ctx.strokeStyle = isInAnim ? 'rgba(34, 197, 94, 0.85)' : 'rgba(56, 189, 248, 0.55)';
        ctx.lineWidth = 1;
        ctx.strokeRect(Math.floor(x) + 0.5, Math.floor(y) + 0.5, cellW, cellH);
      }
    }
  }, [activePreviewAnim, columns, frameHeight, frameWidth, imageEl, rows]);

  // Live animated single-frame preview loop inside the importer
  useEffect(() => {
    const canvas = previewCanvasRef.current;
    if (!canvas || !imageEl || !open) return;

    let rafId = 0;
    let frameOffset = 0;
    let lastMs = performance.now();
    let accMs = 0;

    const drawLoop = (nowMs: number) => {
      const dt = Math.min(100, Math.max(0, nowMs - lastMs));
      lastMs = nowMs;

      const count = Math.max(1, activePreviewAnim.endFrame - activePreviewAnim.startFrame + 1);
      const stepMs = 1000 / Math.max(1, activePreviewAnim.fps || defaultFps);
      accMs += dt;
      while (accMs >= stepMs) {
        accMs -= stepMs;
        frameOffset = (frameOffset + 1) % count;
      }

      const sheetIdx = Math.min(totalFrames - 1, activePreviewAnim.startFrame + frameOffset);
      const col = sheetIdx % Math.max(1, columns);
      const row = Math.floor(sheetIdx / Math.max(1, columns));

      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.imageSmoothingEnabled = false;
        const fit = Math.min(
          (canvas.width - 12) / Math.max(1, frameWidth),
          (canvas.height - 12) / Math.max(1, frameHeight),
        );
        const dw = Math.max(8, Math.round(frameWidth * fit));
        const dh = Math.max(8, Math.round(frameHeight * fit));
        ctx.drawImage(
          imageEl,
          col * frameWidth,
          row * frameHeight,
          frameWidth,
          frameHeight,
          Math.round((canvas.width - dw) / 2),
          Math.round((canvas.height - dh) / 2),
          dw,
          dh,
        );
      }

      rafId = requestAnimationFrame(drawLoop);
    };

    rafId = requestAnimationFrame(drawLoop);
    return () => cancelAnimationFrame(rafId);
  }, [activePreviewAnim, columns, defaultFps, frameHeight, frameWidth, imageEl, open, totalFrames]);

  if (!open) return null;

  const updateAnimRange = (patch: Partial<CharacterAnimationDef>) => {
    setAnimations((prev) => {
      const current = prev[previewCategory] ?? {
        id: previewCategory,
        name: ANIMATION_LABELS_ES[previewCategory],
        startFrame: 0,
        endFrame: Math.max(0, Math.min(columns - 1, totalFrames - 1)),
        fps: defaultFps,
        loop: previewCategory !== 'JUMP',
        playbackMode: previewCategory === 'JUMP' ? 'once' : 'loop',
      };
      const merged = { ...current, ...patch };
      merged.startFrame = Math.max(0, Math.min(totalFrames - 1, merged.startFrame));
      merged.endFrame = Math.max(merged.startFrame, Math.min(totalFrames - 1, merged.endFrame));
      merged.fps = Math.max(1, Math.min(30, merged.fps));
      return { ...prev, [previewCategory]: merged };
    });
  };

  const handleSave = async (addToStageAfterSave: boolean) => {
    if (!file || !imageEl) {
      setError('Primero selecciona una imagen PNG o WEBP de spritesheet.');
      return;
    }
    if (!name.trim()) {
      setError('Escribe un nombre para el personaje.');
      return;
    }

    setIsSaving(true);
    setError(null);
    try {
      const finalAnims =
        Object.keys(animations).length > 0
          ? animations
          : buildDefaultAnimationsForGrid(columns, rows, defaultFps);

      await onSaveCharacter(
        {
          name: name.trim(),
          description: description.trim(),
          blob: file,
          spritesheet: {
            frameWidth,
            frameHeight,
            columns,
            rows,
            imageWidth: imageEl.naturalWidth,
            imageHeight: imageEl.naturalHeight,
            totalFrames,
            mimeType: file.type || 'image/png',
            fileName: file.name,
          },
          defaultScale,
          defaultFps,
          animations: finalAnims,
        },
        addToStageAfterSave,
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar el personaje.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="spritesheet-importer-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 sm:p-5"
      onClick={onClose}
    >
      <div
        className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-lg border border-[#324464] bg-[#111827] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="flex items-center justify-between border-b border-[#233048] px-4 py-3">
          <div className="flex items-center gap-2">
            <Grid3X3 className="h-4 w-4 text-[#38bdf8]" aria-hidden="true" />
            <h2 id="spritesheet-importer-title" className="text-sm font-semibold text-[#eef3fb]">
              Importar personaje mediante Spritesheet (PNG / WEBP)
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar importador de spritesheet"
            className="rounded p-1 text-[#9fb0cb] hover:bg-[#1e2c45] hover:text-[#eef3fb]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="flex-1 space-y-4 overflow-y-auto p-4 studio-scroll">
          {error && (
            <div
              role="alert"
              className="rounded border border-red-500/50 bg-red-950/40 px-3 py-2 text-xs text-red-200"
            >
              {error}
            </div>
          )}

          {/* File Selector Dropzone */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-dashed border-[#324464] bg-[#0d1321] p-3">
            <div className="flex items-center gap-2.5">
              <ImagePlus className="h-5 w-5 text-[#38bdf8]" aria-hidden="true" />
              <div>
                <p className="text-xs font-medium text-[#eef3fb]">
                  {file ? file.name : 'Selecciona una hoja de sprites con transparencia (.png o .webp)'}
                </p>
                <p className="font-mono-tabular text-[11px] text-[#9fb0cb]">
                  {imageEl
                    ? `Imagen: ${imageEl.naturalWidth}×${imageEl.naturalHeight}px · ${columns} cols × ${rows} filas (${totalFrames} cuadros)`
                    : 'Se almacenará localmente en IndexedDB (nunca en localStorage)'}
                </p>
              </div>
            </div>
            <input
              ref={fileInputRef}
              type="file"
              accept=".png,.webp,image/png,image/webp"
              data-testid="spritesheet-file-input"
              aria-label="Seleccionar archivo spritesheet PNG o WEBP"
              className="sr-only"
              onChange={(e) => {
                const picked = e.target.files?.[0];
                if (picked) void handleSelectFile(picked);
                e.target.value = '';
              }}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="rounded border border-[#38bdf8]/60 bg-[#0c2438] px-3 py-1.5 text-xs font-medium text-[#7dd3fc] hover:bg-[#10324d]"
            >
              {file ? 'Cambiar imagen' : 'Seleccionar PNG / WEBP'}
            </button>
          </div>

          {imageEl && (
            <>
              {/* Grid Preview + Live Animated Preview */}
              <div className="grid grid-cols-1 gap-3 md:grid-cols-[minmax(0,1fr)_168px]">
                <div className="flex flex-col items-center justify-center rounded border border-[#233048] bg-[#070a12] p-2.5">
                  <p className="mb-1.5 self-start text-[11px] font-medium text-[#9fb0cb]">
                    Cuadrícula de corte ({frameWidth}×{frameHeight}px por cuadro)
                  </p>
                  <canvas
                    ref={gridCanvasRef}
                    data-testid="spritesheet-grid-canvas"
                    className="max-w-full rounded border border-[#233048]"
                  />
                </div>

                <div className="flex flex-col items-center justify-between rounded border border-[#233048] bg-[#070a12] p-2.5">
                  <div className="flex w-full items-center justify-between text-[11px] text-[#9fb0cb]">
                    <span className="inline-flex items-center gap-1">
                      <Play className="h-3 w-3 text-[#22c55e]" aria-hidden="true" />
                      Vista previa
                    </span>
                    <span className="font-mono-tabular text-[#4ade80]">
                      {activePreviewAnim.fps} FPS
                    </span>
                  </div>
                  <canvas
                    ref={previewCanvasRef}
                    width={120}
                    height={120}
                    className="my-2 rounded border border-[#233048] bg-[#0d1321]"
                    style={{ imageRendering: 'pixelated' }}
                  />
                  <p className="font-mono-tabular text-[10px] text-[#9fb0cb]">
                    Cuadros {activePreviewAnim.startFrame}–{activePreviewAnim.endFrame}
                  </p>
                </div>
              </div>

              {/* Character & Grid Parameters */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="space-y-1 text-xs">
                  <span className="font-medium text-[#cbd5e1]">Nombre del personaje</span>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Ej. MARCELO FINAL"
                    aria-label="Nombre del personaje"
                    className="w-full rounded border border-[#233048] bg-[#0d1321] px-2.5 py-1.5 text-xs text-[#eef3fb] focus:border-[#38bdf8] focus:outline-none"
                  />
                </label>

                <label className="space-y-1 text-xs">
                  <span className="font-medium text-[#cbd5e1]">Descripción</span>
                  <input
                    type="text"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Descripción corta"
                    aria-label="Descripción del personaje"
                    className="w-full rounded border border-[#233048] bg-[#0d1321] px-2.5 py-1.5 text-xs text-[#eef3fb] focus:border-[#38bdf8] focus:outline-none"
                  />
                </label>
              </div>

              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
                <label className="space-y-1 text-xs">
                  <span className="text-[11px] text-[#9fb0cb]">Ancho cuadro (px)</span>
                  <input
                    type="number"
                    min={8}
                    max={imageEl.naturalWidth}
                    value={frameWidth}
                    aria-label="Ancho del cuadro"
                    onChange={(e) => handleFrameSizeChange(Number(e.target.value), frameHeight)}
                    className="w-full rounded border border-[#233048] bg-[#0d1321] px-2 py-1 font-mono-tabular text-xs text-[#eef3fb]"
                  />
                </label>
                <label className="space-y-1 text-xs">
                  <span className="text-[11px] text-[#9fb0cb]">Alto cuadro (px)</span>
                  <input
                    type="number"
                    min={8}
                    max={imageEl.naturalHeight}
                    value={frameHeight}
                    aria-label="Alto del cuadro"
                    onChange={(e) => handleFrameSizeChange(frameWidth, Number(e.target.value))}
                    className="w-full rounded border border-[#233048] bg-[#0d1321] px-2 py-1 font-mono-tabular text-xs text-[#eef3fb]"
                  />
                </label>
                <label className="space-y-1 text-xs">
                  <span className="text-[11px] text-[#9fb0cb]">Columnas</span>
                  <input
                    type="number"
                    min={1}
                    max={32}
                    value={columns}
                    aria-label="Número de columnas"
                    onChange={(e) => handleGridCountChange(Number(e.target.value), rows)}
                    className="w-full rounded border border-[#233048] bg-[#0d1321] px-2 py-1 font-mono-tabular text-xs text-[#eef3fb]"
                  />
                </label>
                <label className="space-y-1 text-xs">
                  <span className="text-[11px] text-[#9fb0cb]">Filas</span>
                  <input
                    type="number"
                    min={1}
                    max={32}
                    value={rows}
                    aria-label="Número de filas"
                    onChange={(e) => handleGridCountChange(columns, Number(e.target.value))}
                    className="w-full rounded border border-[#233048] bg-[#0d1321] px-2 py-1 font-mono-tabular text-xs text-[#eef3fb]"
                  />
                </label>
                <label className="space-y-1 text-xs">
                  <span className="text-[11px] text-[#9fb0cb]">Escala inicial</span>
                  <input
                    type="number"
                    min={0.4}
                    max={3.5}
                    step={0.1}
                    value={defaultScale}
                    aria-label="Escala inicial"
                    onChange={(e) => setDefaultScale(Number(e.target.value) || 1)}
                    className="w-full rounded border border-[#233048] bg-[#0d1321] px-2 py-1 font-mono-tabular text-xs text-[#eef3fb]"
                  />
                </label>
                <label className="space-y-1 text-xs">
                  <span className="text-[11px] text-[#9fb0cb]">Velocidad (FPS)</span>
                  <input
                    type="number"
                    min={1}
                    max={30}
                    value={defaultFps}
                    aria-label="Velocidad de animación FPS"
                    onChange={(e) => {
                      const nextFps = Math.max(1, Math.min(30, Number(e.target.value) || 8));
                      setDefaultFps(nextFps);
                      setAnimations((prev) => {
                        const updated: typeof prev = {};
                        for (const [k, v] of Object.entries(prev)) {
                          if (v) updated[k as AnimationCategory] = { ...v, fps: nextFps };
                        }
                        return updated;
                      });
                    }}
                    className="w-full rounded border border-[#233048] bg-[#0d1321] px-2 py-1 font-mono-tabular text-xs text-[#eef3fb]"
                  />
                </label>
              </div>

              {/* Per-Animation Frame Range Configurator */}
              <div className="space-y-2 rounded border border-[#233048] bg-[#0d1321] p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#eef3fb]">
                    Configurar rangos de animación
                  </span>
                  <select
                    aria-label="Categoría de animación a configurar"
                    value={previewCategory}
                    onChange={(e) => setPreviewCategory(e.target.value as AnimationCategory)}
                    className="rounded border border-[#233048] bg-[#111827] px-2 py-1 text-xs text-[#eef3fb]"
                  >
                    {ALL_ANIMATION_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {ANIMATION_LABELS_ES[cat]} {animations[cat] ? '✓' : '(sin asignar)'}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  <label className="space-y-1 text-[11px]">
                    <span className="text-[#9fb0cb]">Cuadro inicial</span>
                    <input
                      type="number"
                      min={0}
                      max={totalFrames - 1}
                      value={activePreviewAnim.startFrame}
                      onChange={(e) => updateAnimRange({ startFrame: Number(e.target.value) })}
                      className="w-full rounded border border-[#233048] bg-[#111827] px-2 py-1 font-mono-tabular text-xs text-[#eef3fb]"
                    />
                  </label>
                  <label className="space-y-1 text-[11px]">
                    <span className="text-[#9fb0cb]">Cuadro final</span>
                    <input
                      type="number"
                      min={activePreviewAnim.startFrame}
                      max={totalFrames - 1}
                      value={activePreviewAnim.endFrame}
                      onChange={(e) => updateAnimRange({ endFrame: Number(e.target.value) })}
                      className="w-full rounded border border-[#233048] bg-[#111827] px-2 py-1 font-mono-tabular text-xs text-[#eef3fb]"
                    />
                  </label>
                  <label className="space-y-1 text-[11px]">
                    <span className="text-[#9fb0cb]">FPS</span>
                    <input
                      type="number"
                      min={1}
                      max={30}
                      value={activePreviewAnim.fps}
                      onChange={(e) => updateAnimRange({ fps: Number(e.target.value) })}
                      className="w-full rounded border border-[#233048] bg-[#111827] px-2 py-1 font-mono-tabular text-xs text-[#eef3fb]"
                    />
                  </label>
                  <label className="space-y-1 text-[11px]">
                    <span className="text-[#9fb0cb]">Modo</span>
                    <select
                      value={activePreviewAnim.loop ? 'loop' : 'once'}
                      onChange={(e) =>
                        updateAnimRange({
                          loop: e.target.value === 'loop',
                          playbackMode: e.target.value === 'loop' ? 'loop' : 'once',
                        })
                      }
                      className="w-full rounded border border-[#233048] bg-[#111827] px-2 py-1 text-xs text-[#eef3fb]"
                    >
                      <option value="loop">Bucle continuo</option>
                      <option value="once">Una sola vez</option>
                    </select>
                  </label>
                </div>
              </div>
            </>
          )}
        </div>

        {/* Modal Footer */}
        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[#233048] px-4 py-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded border border-[#233048] bg-[#0d1321] px-3 py-1.5 text-xs font-medium text-[#cbd5e1] hover:bg-[#1a2438]"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={!imageEl || isSaving}
            onClick={() => void handleSave(false)}
            data-testid="save-custom-character-library"
            className="inline-flex items-center gap-1.5 rounded border border-[#38bdf8]/60 bg-[#0c2438] px-3 py-1.5 text-xs font-medium text-[#7dd3fc] hover:bg-[#10324d] disabled:opacity-45"
          >
            <Save className="h-3.5 w-3.5" aria-hidden="true" />
            Guardar en biblioteca
          </button>
          <button
            type="button"
            disabled={!imageEl || isSaving}
            onClick={() => void handleSave(true)}
            data-testid="save-custom-character-and-add"
            className="inline-flex items-center gap-1.5 rounded bg-[#22c55e] px-3 py-1.5 text-xs font-semibold text-[#05140a] hover:bg-[#16a34a] disabled:opacity-45"
          >
            <Save className="h-3.5 w-3.5" aria-hidden="true" />
            Guardar y agregar al escenario
          </button>
        </div>
      </div>
    </div>
  );
}
