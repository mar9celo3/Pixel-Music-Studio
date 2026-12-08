import { useCallback, useEffect, useRef, useState } from 'react';
import { FlipHorizontal2 } from 'lucide-react';
import {
  CharacterSceneEngine,
  type SceneRenderCharacterInput,
} from '../../engines/CharacterSceneEngine';
import { clampCharacterPosition } from '../../services/characterService';
import type { StageCharacterInstance } from '../../types/character';
import type { CharacterLibraryItem, SpritesheetMetadata } from '../../types/spritesheet';

interface CharacterPreviewLayerProps {
  characters: StageCharacterInstance[];
  library: CharacterLibraryItem[];
  selectedCharacterId: string | null;
  assetSources: Record<
    string,
    { source: HTMLCanvasElement | HTMLImageElement; meta: SpritesheetMetadata }
  >;
  stageWidthPx: number;
  stageHeightPx: number;
  onSelectCharacter: (instanceId: string | null) => void;
  onUpdateCharacter: (instanceId: string, patch: Partial<StageCharacterInstance>) => void;
  onRegisterRenderSink: (sink: (inputs: SceneRenderCharacterInput[]) => void) => void;
}

/**
 * Composes two crisp PixiJS character layers (behind-subtitles & front-subtitles)
 * plus an interactive pointer-isolated selection & transformation frame overlay.
 *
 * Dragging or scaling a character strictly calls stopPropagation() so subtitles are
 * never accidentally selected or moved.
 */
export function CharacterPreviewLayer({
  characters,
  library,
  selectedCharacterId,
  assetSources,
  stageWidthPx,
  stageHeightPx,
  onSelectCharacter,
  onUpdateCharacter,
  onRegisterRenderSink,
}: CharacterPreviewLayerProps) {
  const behindMountRef = useRef<HTMLDivElement | null>(null);
  const frontMountRef = useRef<HTMLDivElement | null>(null);
  const behindEngineRef = useRef<CharacterSceneEngine | null>(null);
  const frontEngineRef = useRef<CharacterSceneEngine | null>(null);

  const [dragState, setDragState] = useState<{
    instanceId: string;
    mode: 'move' | 'scale';
    startClientX: number;
    startClientY: number;
    startX: number;
    startY: number;
    startScale: number;
  } | null>(null);

  // Initialize both PixiJS engines once (behind-subtitles z-15 & front-subtitles z-25)
  useEffect(() => {
    const behindEl = behindMountRef.current;
    const frontEl = frontMountRef.current;
    if (!behindEl || !frontEl) return;

    const behindEngine = new CharacterSceneEngine(behindEl);
    const frontEngine = new CharacterSceneEngine(frontEl);
    behindEngineRef.current = behindEngine;
    frontEngineRef.current = frontEngine;

    void behindEngine.init(stageWidthPx || 720, stageHeightPx || 405);
    void frontEngine.init(stageWidthPx || 720, stageHeightPx || 405);

    onRegisterRenderSink((inputs) => {
      const behind = inputs.filter((i) => i.instance.subtitleLayer !== 'front-subtitles');
      const front = inputs.filter((i) => i.instance.subtitleLayer === 'front-subtitles');
      behindEngine.render(behind);
      frontEngine.render(front);
    });

    return () => {
      onRegisterRenderSink(() => {});
      behindEngine.destroy();
      frontEngine.destroy();
      behindEngineRef.current = null;
      frontEngineRef.current = null;
    };
    // Mount once; resize and assets sync via dedicated effects below
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Resize engines when stage aspect ratio or viewport resizes
  useEffect(() => {
    if (stageWidthPx > 0 && stageHeightPx > 0) {
      behindEngineRef.current?.resize(stageWidthPx, stageHeightPx);
      frontEngineRef.current?.resize(stageWidthPx, stageHeightPx);
    }
  }, [stageWidthPx, stageHeightPx]);

  // Register newly loaded spritesheets into both PixiJS renderers
  useEffect(() => {
    for (const [libraryId, entry] of Object.entries(assetSources)) {
      behindEngineRef.current?.registerSpritesheet(libraryId, entry.source, entry.meta);
      frontEngineRef.current?.registerSpritesheet(libraryId, entry.source, entry.meta);
    }
  }, [assetSources]);

  const computeHitBox = useCallback(
    (inst: StageCharacterInstance) => {
      const lib = library.find((l) => l.id === inst.libraryId);
      const fw = lib?.spritesheet.frameWidth ?? 64;
      const fh = lib?.spritesheet.frameHeight ?? 64;
      const stageRef = Math.min(stageWidthPx || 720, stageHeightPx || 405);
      const baseH = Math.max(48, stageRef * 0.28);
      const heightPx = baseH * Math.max(0.25, inst.scale);
      const widthPx = heightPx * (fw / Math.max(1, fh));
      return { widthPx, heightPx };
    },
    [library, stageHeightPx, stageWidthPx],
  );

  const handlePointerDownMove = (
    event: React.PointerEvent<HTMLDivElement>,
    inst: StageCharacterInstance,
  ) => {
    event.preventDefault();
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    onSelectCharacter(inst.id);
    setDragState({
      instanceId: inst.id,
      mode: 'move',
      startClientX: event.clientX,
      startClientY: event.clientY,
      startX: inst.x,
      startY: inst.y,
      startScale: inst.scale,
    });
  };

  const handlePointerDownScale = (
    event: React.PointerEvent<HTMLButtonElement>,
    inst: StageCharacterInstance,
  ) => {
    event.preventDefault();
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    onSelectCharacter(inst.id);
    setDragState({
      instanceId: inst.id,
      mode: 'scale',
      startClientX: event.clientX,
      startClientY: event.clientY,
      startX: inst.x,
      startY: inst.y,
      startScale: inst.scale,
    });
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLElement>) => {
    if (!dragState) return;
    event.preventDefault();
    event.stopPropagation();

    const dx = event.clientX - dragState.startClientX;
    const dy = event.clientY - dragState.startClientY;

    if (dragState.mode === 'move') {
      const safeW = Math.max(120, stageWidthPx);
      const safeH = Math.max(120, stageHeightPx);
      const nextX = dragState.startX + (dx / safeW) * 100;
      const nextY = dragState.startY + (dy / safeH) * 100;
      const clamped = clampCharacterPosition(nextX, nextY);
      onUpdateCharacter(dragState.instanceId, clamped);
    } else {
      const deltaScale = (dx - dy) / 140;
      const nextScale = Math.round(Math.max(0.35, Math.min(3.5, dragState.startScale + deltaScale)) * 100) / 100;
      onUpdateCharacter(dragState.instanceId, { scale: nextScale });
    }
  };

  const handlePointerUp = (event: React.PointerEvent<HTMLElement>) => {
    if (!dragState) return;
    event.stopPropagation();
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    setDragState(null);
  };

  const sortedByZ = [...characters].sort((a, b) => a.zIndex - b.zIndex);

  return (
    <>
      {/* Layer 1: PixiJS Canvas BEHIND Subtitles (z-15) */}
      <div
        ref={behindMountRef}
        data-stage-layer="characters-behind-subtitles"
        className="pointer-events-none absolute inset-0 z-[15]"
      />

      {/* Layer 2: PixiJS Canvas IN FRONT OF Subtitles (z-25) */}
      <div
        ref={frontMountRef}
        data-stage-layer="characters-front-subtitles"
        className="pointer-events-none absolute inset-0 z-[25]"
      />

      {/* Interactive Pointer Hitboxes & Transform Selection Frames */}
      {sortedByZ.map((inst) => {
        const isSelected = inst.id === selectedCharacterId;
        const { widthPx, heightPx } = computeHitBox(inst);
        const isDraggingThis = dragState?.instanceId === inst.id;
        // Behind-subtitles hitboxes sit at z-16 (below subtitle z-20); front-subtitles hitboxes sit at z-26
        const boxZClass =
          inst.subtitleLayer === 'front-subtitles'
            ? isSelected
              ? 'z-[28]'
              : 'z-[26]'
            : isSelected
              ? 'z-[18]'
              : 'z-[16]';

        return (
          <div
            key={inst.id}
            data-testid={`stage-character-${inst.id}`}
            data-character-name={inst.name}
            data-selected={isSelected ? 'true' : 'false'}
            data-pos-x={inst.x}
            data-pos-y={inst.y}
            data-scale={inst.scale}
            role="button"
            tabIndex={0}
            aria-label={`Personaje ${inst.name} en escenario`}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onSelectCharacter(inst.id);
              }
            }}
            onPointerDown={(e) => handlePointerDownMove(e, inst)}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            style={{
              left: `${inst.x}%`,
              top: `${inst.y}%`,
              width: `${Math.max(44, Math.round(widthPx))}px`,
              height: `${Math.max(44, Math.round(heightPx))}px`,
              transform: `translate(-50%, -50%) rotate(${inst.rotation}deg)`,
              touchAction: 'none',
            }}
            className={`absolute select-none ${boxZClass} ${
              isDraggingThis ? 'cursor-grabbing' : 'cursor-grab'
            } ${
              isSelected
                ? 'border border-dashed border-[#22c55e] bg-[#22c55e]/5'
                : 'border border-transparent hover:border-[#38bdf8]/50'
            }`}
          >
            {isSelected && (
              <>
                {/* Top label + quick horizontal flip button */}
                <div
                  onPointerDown={(e) => e.stopPropagation()}
                  className="absolute -top-6 left-1/2 flex -translate-x-1/2 items-center gap-1.5 rounded border border-[#22c55e]/70 bg-[#0d1321]/95 px-2 py-0.5 text-[10px] font-medium whitespace-nowrap text-[#eef3fb]"
                >
                  <span className="font-mono-tabular text-[#4ade80]">{inst.name}</span>
                  <button
                    type="button"
                    aria-label={`Voltear horizontalmente a ${inst.name}`}
                    title="Voltear horizontalmente"
                    onClick={(e) => {
                      e.stopPropagation();
                      onUpdateCharacter(inst.id, { flipX: !inst.flipX });
                    }}
                    className="rounded p-0.5 text-[#9fb0cb] hover:bg-[#1e2c45] hover:text-[#eef3fb]"
                  >
                    <FlipHorizontal2 className="h-3 w-3" aria-hidden="true" />
                  </button>
                </div>

                {/* 4 Corner Transformation Scale Handles */}
                {(['tl', 'tr', 'bl', 'br'] as const).map((corner) => {
                  const posClass =
                    corner === 'tl'
                      ? '-top-1.5 -left-1.5 cursor-nwse-resize'
                      : corner === 'tr'
                        ? '-top-1.5 -right-1.5 cursor-nesw-resize'
                        : corner === 'bl'
                          ? '-bottom-1.5 -left-1.5 cursor-nesw-resize'
                          : '-right-1.5 -bottom-1.5 cursor-nwse-resize';

                  return (
                    <button
                      key={corner}
                      type="button"
                      aria-label={`Escalar ${inst.name}`}
                      title="Arrastra para cambiar escala manteniendo proporciones"
                      onPointerDown={(e) => handlePointerDownScale(e, inst)}
                      onPointerMove={handlePointerMove}
                      onPointerUp={handlePointerUp}
                      onPointerCancel={handlePointerUp}
                      className={`absolute h-3 w-3 rounded-[2px] border border-[#0a0e17] bg-[#22c55e] ${posClass}`}
                    />
                  );
                })}
              </>
            )}
          </div>
        );
      })}

      {/* Live coordinate & scale readout while dragging/scaling */}
      {dragState && (
        <div className="pointer-events-none absolute bottom-2.5 left-1/2 z-30 -translate-x-1/2 rounded border border-[#22c55e]/70 bg-[#0d1321]/95 px-2.5 py-0.5 font-mono-tabular text-[11px] text-[#4ade80]">
          {(() => {
            const active = characters.find((c) => c.id === dragState.instanceId);
            if (!active) return null;
            return `${active.name} · X: ${active.x}% · Y: ${active.y}% · Escala: ${Math.round(active.scale * 100)}%`;
          })()}
        </div>
      )}
    </>
  );
}
