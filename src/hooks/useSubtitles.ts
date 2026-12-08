import { useCallback, useMemo, useState } from 'react';
import {
  downloadSrtFile,
  generateSubtitleId,
  parseSrtContent,
  parseSrtTimestamp,
  validateSrtFile,
  validateSubtitleBlocks,
} from '../services/subtitleParser';
import { findActiveSubtitle, sortBlocksChronologically } from '../services/subtitleSync';
import type {
  SubtitleBlock,
  SubtitleFileMetadata,
  SubtitleLoadStatus,
} from '../types/subtitle';

interface UseSubtitlesOptions {
  onChanged?: () => void;
}

export function useSubtitles(currentTimeMs: number, options: UseSubtitlesOptions = {}) {
  const [blocks, setBlocks] = useState<SubtitleBlock[]>([]);
  const [fileMeta, setFileMeta] = useState<SubtitleFileMetadata | null>(null);
  const [loadStatus, setLoadStatus] = useState<SubtitleLoadStatus>('idle');
  const [error, setError] = useState<string | null>(null);
  const [selectedBlockId, setSelectedBlockId] = useState<string | null>(null);

  const activeBlock = useMemo(
    () => findActiveSubtitle(blocks, currentTimeMs),
    [blocks, currentTimeMs],
  );

  const errorCount = useMemo(
    () => blocks.filter((b) => b.validationStatus === 'error').length,
    [blocks],
  );

  const warningCount = useMemo(
    () => blocks.filter((b) => b.validationStatus === 'warning').length,
    [blocks],
  );

  const importSrtFile = useCallback(
    async (file: File) => {
      const validationError = validateSrtFile(file);
      if (validationError) {
        setError(validationError);
        setLoadStatus((prev) => (prev === 'ready' ? 'ready' : 'error'));
        return { ok: false as const, error: validationError };
      }

      setLoadStatus('loading');
      setError(null);

      try {
        const buffer = await file.arrayBuffer();
        const decoder = new TextDecoder('utf-8', { fatal: false });
        const content = decoder.decode(buffer);
        const parsed = parseSrtContent(content);

        if (parsed.blocks.length === 0 && parsed.fileErrors.length > 0) {
          const msg = parsed.fileErrors[0];
          setError(msg);
          setLoadStatus('error');
          return { ok: false as const, error: msg };
        }

        setBlocks(parsed.blocks);
        setFileMeta({
          fileName: file.name,
          fileSizeBytes: file.size,
          importedAt: Date.now(),
          totalBlocks: parsed.blocks.length,
        });
        setSelectedBlockId(parsed.blocks[0]?.id ?? null);
        setLoadStatus('ready');
        setError(null);
        options.onChanged?.();

        return {
          ok: true as const,
          count: parsed.blocks.length,
          errorCount: parsed.errorCount,
          warningCount: parsed.warningCount,
        };
      } catch {
        const msg = `No se pudo leer el archivo "${file.name}". Comprueba que tenga codificación UTF-8.`;
        setError(msg);
        setLoadStatus('error');
        return { ok: false as const, error: msg };
      }
    },
    [options],
  );

  const removeSubtitles = useCallback(() => {
    setBlocks([]);
    setFileMeta(null);
    setSelectedBlockId(null);
    setLoadStatus('idle');
    setError(null);
    options.onChanged?.();
  }, [options]);

  const updateBlockText = useCallback(
    (id: string, text: string) => {
      setBlocks((prev) =>
        validateSubtitleBlocks(prev.map((block) => (block.id === id ? { ...block, text } : block))),
      );
      options.onChanged?.();
    },
    [options],
  );

  const updateBlockStartTime = useCallback(
    (id: string, rawStartInput: string) => {
      const parsedMs = parseSrtTimestamp(rawStartInput);
      setBlocks((prev) =>
        validateSubtitleBlocks(
          prev.map((block) => {
            if (block.id !== id) return block;
            if (parsedMs === null) {
              return { ...block, startMs: Number.NaN, rawStart: rawStartInput };
            }
            return { ...block, startMs: parsedMs, rawStart: undefined };
          }),
        ),
      );
      options.onChanged?.();
    },
    [options],
  );

  const updateBlockEndTime = useCallback(
    (id: string, rawEndInput: string) => {
      const parsedMs = parseSrtTimestamp(rawEndInput);
      setBlocks((prev) =>
        validateSubtitleBlocks(
          prev.map((block) => {
            if (block.id !== id) return block;
            if (parsedMs === null) {
              return { ...block, endMs: Number.NaN, rawEnd: rawEndInput };
            }
            return { ...block, endMs: parsedMs, rawEnd: undefined };
          }),
        ),
      );
      options.onChanged?.();
    },
    [options],
  );

  const addBlock = useCallback(
    (atTimeMs?: number) => {
      let startMs: number;
      if (typeof atTimeMs === 'number' && Number.isFinite(atTimeMs)) {
        startMs = Math.max(0, Math.round(atTimeMs));
      } else if (blocks.length > 0) {
        const last = blocks[blocks.length - 1];
        startMs = Number.isFinite(last.endMs) ? last.endMs + 250 : 0;
      } else {
        startMs = 0;
      }

      const endMs = startMs + 3000;
      const newBlock: SubtitleBlock = {
        id: generateSubtitleId(),
        index: blocks.length + 1,
        startMs,
        endMs,
        text: 'Nuevo subtítulo',
        validationStatus: 'valid',
        issues: [],
      };

      setBlocks((prev) => {
        const next = validateSubtitleBlocks([...prev, newBlock]);
        setFileMeta((meta) =>
          meta
            ? { ...meta, totalBlocks: next.length }
            : {
                fileName: 'subtitulos.srt',
                fileSizeBytes: 0,
                importedAt: Date.now(),
                totalBlocks: next.length,
              },
        );
        return next;
      });
      setSelectedBlockId(newBlock.id);
      setLoadStatus('ready');
      setError(null);
      options.onChanged?.();
      return newBlock;
    },
    [blocks, options],
  );

  const duplicateBlock = useCallback(
    (id: string) => {
      let duplicatedId: string | null = null;
      setBlocks((prev) => {
        const idx = prev.findIndex((b) => b.id === id);
        if (idx === -1) return prev;
        const source = prev[idx];
        const duration =
          Number.isFinite(source.startMs) && Number.isFinite(source.endMs) && source.endMs > source.startMs
            ? source.endMs - source.startMs
            : 2500;
        const startMs = Number.isFinite(source.endMs) ? source.endMs + 100 : 0;
        const copy: SubtitleBlock = {
          ...source,
          id: generateSubtitleId(),
          startMs,
          endMs: startMs + duration,
          rawStart: undefined,
          rawEnd: undefined,
        };
        duplicatedId = copy.id;
        const next = [...prev.slice(0, idx + 1), copy, ...prev.slice(idx + 1)];
        const validated = validateSubtitleBlocks(next);
        setFileMeta((meta) => (meta ? { ...meta, totalBlocks: validated.length } : meta));
        return validated;
      });
      if (duplicatedId) {
        setSelectedBlockId(duplicatedId);
      }
      options.onChanged?.();
      return duplicatedId;
    },
    [options],
  );

  const deleteBlock = useCallback(
    (id: string) => {
      setBlocks((prev) => {
        const filtered = prev.filter((b) => b.id !== id);
        const validated = validateSubtitleBlocks(filtered);
        setFileMeta((meta) => (meta ? { ...meta, totalBlocks: validated.length } : meta));
        if (selectedBlockId === id) {
          setSelectedBlockId(validated[0]?.id ?? null);
        }
        if (validated.length === 0 && !fileMeta) {
          setLoadStatus('idle');
        }
        return validated;
      });
      options.onChanged?.();
    },
    [fileMeta, options, selectedBlockId],
  );

  const sortChronologically = useCallback(() => {
    setBlocks((prev) => sortBlocksChronologically(prev));
    options.onChanged?.();
  }, [options]);

  const exportSrt = useCallback(() => {
    if (blocks.length === 0) {
      return null;
    }
    return downloadSrtFile(blocks, fileMeta?.fileName ?? null);
  }, [blocks, fileMeta]);

  const loadBlocksFromProject = useCallback(
    (projectBlocks: SubtitleBlock[], fileName: string | null) => {
      const validated = validateSubtitleBlocks(projectBlocks);
      setBlocks(validated);
      if (fileName || validated.length > 0) {
        setFileMeta({
          fileName: fileName || 'subtitulos.srt',
          fileSizeBytes: 0,
          importedAt: Date.now(),
          totalBlocks: validated.length,
        });
        setLoadStatus('ready');
      } else {
        setFileMeta(null);
        setLoadStatus('idle');
      }
      setSelectedBlockId(validated[0]?.id ?? null);
      setError(null);
    },
    [],
  );

  // Stage 2: Update individual style override on a specific subtitle block (preserves timestamps)
  const updateBlockStyleOverride = useCallback(
    (id: string, patch: Partial<import('../types/style').SubtitleStyle>) => {
      setBlocks((prev) =>
        prev.map((block) =>
          block.id === id
            ? {
                ...block,
                styleOverride: {
                  ...(block.styleOverride ?? {}),
                  ...patch,
                },
              }
            : block,
        ),
      );
      options.onChanged?.();
    },
    [options],
  );

  const replaceBlockStyleOverride = useCallback(
    (id: string, override: Partial<import('../types/style').SubtitleStyle> | null) => {
      setBlocks((prev) =>
        prev.map((block) =>
          block.id === id
            ? {
                ...block,
                styleOverride: override ? { ...override } : null,
              }
            : block,
        ),
      );
      options.onChanged?.();
    },
    [options],
  );

  const clearAllIndividualOverrides = useCallback(() => {
    setBlocks((prev) => prev.map((block) => ({ ...block, styleOverride: null })));
    options.onChanged?.();
  }, [options]);

  const updateBlockSectionTag = useCallback(
    (id: string, sectionTag: import('../types/style').SubtitleSectionTag) => {
      setBlocks((prev) =>
        prev.map((block) => (block.id === id ? { ...block, sectionTag } : block)),
      );
      options.onChanged?.();
    },
    [options],
  );

  const updateBlockWordTimings = useCallback(
    (id: string, wordTimings: import('../types/style').WordTiming[] | undefined) => {
      setBlocks((prev) =>
        prev.map((block) => (block.id === id ? { ...block, wordTimings } : block)),
      );
      options.onChanged?.();
    },
    [options],
  );

  /** Stage 5: Direct ms timing update from Studio Timeline clip drag/trim */
  const updateBlockTimesMs = useCallback(
    (id: string, startMs: number, endMs: number) => {
      const safeStart = Math.max(0, Math.round(startMs));
      const safeEnd = Math.max(safeStart + 200, Math.round(endMs));
      setBlocks((prev) =>
        validateSubtitleBlocks(
          prev.map((block) =>
            block.id === id
              ? { ...block, startMs: safeStart, endMs: safeEnd, rawStart: undefined, rawEnd: undefined }
              : block,
          ),
        ),
      );
      options.onChanged?.();
    },
    [options],
  );

  /** Stage 5: Replace subtitle blocks cleanly (e.g. from Demo Test Composition) */
  const replaceBlocks = useCallback(
    (nextBlocks: SubtitleBlock[], fileName = 'subtitulos_estudio.srt') => {
      const validated = validateSubtitleBlocks(nextBlocks);
      setBlocks(validated);
      setFileMeta({
        fileName,
        fileSizeBytes: 0,
        importedAt: Date.now(),
        totalBlocks: validated.length,
      });
      setSelectedBlockId(validated[0]?.id ?? null);
      setLoadStatus(validated.length > 0 ? 'ready' : 'idle');
      setError(null);
      options.onChanged?.();
    },
    [options],
  );

  return {
    blocks,
    fileMeta,
    loadStatus,
    error,
    selectedBlockId,
    setSelectedBlockId,
    activeBlock,
    errorCount,
    warningCount,
    importSrtFile,
    removeSubtitles,
    updateBlockText,
    updateBlockStartTime,
    updateBlockEndTime,
    updateBlockTimesMs,
    replaceBlocks,
    addBlock,
    duplicateBlock,
    deleteBlock,
    sortChronologically,
    exportSrt,
    loadBlocksFromProject,
    updateBlockStyleOverride,
    replaceBlockStyleOverride,
    clearAllIndividualOverrides,
    updateBlockSectionTag,
    updateBlockWordTimings,
  };
}
