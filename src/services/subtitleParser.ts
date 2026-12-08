import type {
  SubtitleBlock,
  SubtitleParseResult,
  SubtitleValidationIssue,
  SubtitleValidationStatus,
} from '../types/subtitle';
import { stripSubtitleMarkup } from './subtitleMarkupParser';

const SRT_TIMESTAMP_REGEX = /^(\d{2,}):(\d{2}):(\d{2})[,.](\d{3})$/;
const SRT_TIMELINE_ARROW_REGEX = /^(.+?)\s*-->\s*(.+?)(?:\s+.*)?$/;

let blockIdCounter = 0;

export function generateSubtitleId(): string {
  blockIdCounter += 1;
  return `sub_${Date.now().toString(36)}_${blockIdCounter.toString(36)}_${Math.random()
    .toString(36)
    .slice(2, 6)}`;
}

/**
 * Parses a SubRip timestamp (HH:MM:SS,mmm or HH:MM:SS.mmm) into milliseconds.
 * Returns null if invalid format or out-of-range minutes/seconds.
 */
export function parseSrtTimestamp(raw: string): number | null {
  const trimmed = raw.trim();
  const match = SRT_TIMESTAMP_REGEX.exec(trimmed);
  if (!match) {
    return null;
  }

  const hours = Number.parseInt(match[1], 10);
  const minutes = Number.parseInt(match[2], 10);
  const seconds = Number.parseInt(match[3], 10);
  const millis = Number.parseInt(match[4], 10);

  if (
    Number.isNaN(hours) ||
    Number.isNaN(minutes) ||
    Number.isNaN(seconds) ||
    Number.isNaN(millis)
  ) {
    return null;
  }

  if (minutes < 0 || minutes > 59 || seconds < 0 || seconds > 59 || millis < 0 || millis > 999) {
    return null;
  }

  return ((hours * 3600 + minutes * 60 + seconds) * 1000) + millis;
}

/**
 * Converts milliseconds to standard SubRip timestamp HH:MM:SS,mmm.
 */
export function msToSrtTimestamp(ms: number): string {
  const safeMs = Number.isFinite(ms) ? Math.max(0, Math.round(ms)) : 0;
  const totalSeconds = Math.floor(safeMs / 1000);
  const millis = safeMs % 1000;
  const seconds = totalSeconds % 60;
  const totalMinutes = Math.floor(totalSeconds / 60);
  const minutes = totalMinutes % 60;
  const hours = Math.floor(totalMinutes / 60);

  const hh = String(hours).padStart(2, '0');
  const mm = String(minutes).padStart(2, '0');
  const ss = String(seconds).padStart(2, '0');
  const mmm = String(millis).padStart(3, '0');

  return `${hh}:${mm}:${ss},${mmm}`;
}

/**
 * Computes validation status from a list of issues.
 */
function resolveValidationStatus(issues: SubtitleValidationIssue[]): SubtitleValidationStatus {
  if (issues.some((issue) => issue.severity === 'error')) {
    return 'error';
  }
  if (issues.some((issue) => issue.severity === 'warning')) {
    return 'warning';
  }
  return 'valid';
}

/**
 * Validates an array of subtitle blocks in place (returns new re-indexed array).
 * Never silently deletes blocks with errors; attaches explicit issues so users can fix them.
 */
export function validateSubtitleBlocks(blocks: SubtitleBlock[]): SubtitleBlock[] {
  let previousValidStartMs: number | null = null;
  let previousValidEndMs: number | null = null;

  return blocks.map((block, idx) => {
    const issues: SubtitleValidationIssue[] = [];

    const hasRawStartError =
      typeof block.rawStart === 'string' && parseSrtTimestamp(block.rawStart) === null;
    const hasRawEndError =
      typeof block.rawEnd === 'string' && parseSrtTimestamp(block.rawEnd) === null;

    if (hasRawStartError || !Number.isFinite(block.startMs)) {
      issues.push({
        code: 'INVALID_TIMESTAMP_FORMAT',
        severity: 'error',
        message: 'El tiempo de inicio no tiene un formato válido (HH:MM:SS,mmm).',
      });
    }

    if (hasRawEndError || !Number.isFinite(block.endMs)) {
      issues.push({
        code: 'INVALID_TIMESTAMP_FORMAT',
        severity: 'error',
        message: 'El tiempo de finalización no tiene un formato válido (HH:MM:SS,mmm).',
      });
    }

    const timestampsFormatValid = !hasRawStartError && !hasRawEndError &&
      Number.isFinite(block.startMs) && Number.isFinite(block.endMs);

    if (timestampsFormatValid && (block.startMs < 0 || block.endMs < 0)) {
      issues.push({
        code: 'NEGATIVE_TIMESTAMP',
        severity: 'error',
        message: 'Los tiempos no pueden ser negativos.',
      });
    }

    if (timestampsFormatValid && block.startMs >= block.endMs) {
      issues.push({
        code: 'START_AFTER_OR_EQUAL_END',
        severity: 'error',
        message: 'El tiempo de inicio debe ser anterior al tiempo de finalización.',
      });
    }

    if (stripSubtitleMarkup(block.text).trim().length === 0) {
      issues.push({
        code: 'EMPTY_TEXT',
        severity: 'error',
        message: 'El bloque de subtítulo no puede estar vacío.',
      });
    }

    if (timestampsFormatValid && block.startMs >= 0 && block.endMs > block.startMs) {
      if (previousValidStartMs !== null && block.startMs < previousValidStartMs) {
        issues.push({
          code: 'OUT_OF_ORDER',
          severity: 'warning',
          message: 'Este bloque no está en orden cronológico respecto al bloque anterior.',
        });
      } else if (previousValidEndMs !== null && block.startMs < previousValidEndMs) {
        issues.push({
          code: 'OVERLAPPING_BLOCK',
          severity: 'warning',
          message: 'El tiempo de inicio se superpone con el bloque anterior.',
        });
      }

      previousValidStartMs = block.startMs;
      previousValidEndMs = block.endMs;
    }

    return {
      ...block,
      index: idx + 1,
      issues,
      validationStatus: resolveValidationStatus(issues),
    };
  });
}

/**
 * Validates that an uploaded file looks like a SubRip (.srt) file.
 */
export function validateSrtFile(file: File): string | null {
  const lowerName = file.name.toLowerCase();
  const isSrtExtension = lowerName.endsWith('.srt');
  if (!isSrtExtension) {
    return `Archivo no compatible ("${file.name}"). Selecciona un archivo de subtítulos con extensión .srt.`;
  }
  if (file.size === 0) {
    return `El archivo "${file.name}" está vacío.`;
  }
  if (file.size > 10 * 1024 * 1024) {
    return `El archivo "${file.name}" supera el límite permitido de 10 MB para subtítulos.`;
  }
  return null;
}

/**
 * Parses UTF-8 SRT file content (supports BOM, CRLF/LF/CR, Spanish accents, multi-line cues,
 * consecutive blocks, blank lines). Preserves malformed blocks with explicit validation issues
 * instead of silently dropping them.
 */
export function parseSrtContent(rawContent: string): SubtitleParseResult {
  const hadBom = rawContent.charCodeAt(0) === 0xfeff;
  const cleaned = (hadBom ? rawContent.slice(1) : rawContent)
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n');

  const trimmedAll = cleaned.trim();
  if (!trimmedAll) {
    return {
      blocks: [],
      fileErrors: ['El archivo SRT no contiene bloques de subtítulos.'],
      errorCount: 1,
      warningCount: 0,
      hadBom,
    };
  }

  // Split by one or more blank lines into candidate cue chunks
  const rawChunks = trimmedAll.split(/\n[ \t]*\n+/);
  const parsedBlocks: SubtitleBlock[] = [];
  const fileErrors: string[] = [];

  for (let i = 0; i < rawChunks.length; i += 1) {
    const chunk = rawChunks[i];
    const lines = chunk.split('\n');

    // Locate the line containing "-->"
    const arrowLineIdx = lines.findIndex((line) => line.includes('-->'));

    if (arrowLineIdx === -1) {
      // Malformed block without timing arrow — keep as editable error block rather than silently discarding
      const fallbackText = lines.join('\n').trim();
      parsedBlocks.push({
        id: generateSubtitleId(),
        index: parsedBlocks.length + 1,
        startMs: Number.NaN,
        endMs: Number.NaN,
        rawStart: '',
        rawEnd: '',
        text: fallbackText,
        validationStatus: 'error',
        issues: [],
      });
      continue;
    }

    const timingLine = lines[arrowLineIdx].trim();
    const match = SRT_TIMELINE_ARROW_REGEX.exec(timingLine);

    let rawStart = '';
    let rawEnd = '';
    let startMs = Number.NaN;
    let endMs = Number.NaN;

    if (match) {
      rawStart = match[1].trim();
      rawEnd = match[2].trim();
      const parsedStart = parseSrtTimestamp(rawStart);
      const parsedEnd = parseSrtTimestamp(rawEnd);
      if (parsedStart !== null) {
        startMs = parsedStart;
      }
      if (parsedEnd !== null) {
        endMs = parsedEnd;
      }
    }

    // Preserve multi-line text while stripping only trailing whitespace on outer edges
    const textLines = lines.slice(arrowLineIdx + 1);
    const text = textLines.join('\n').trim();

    parsedBlocks.push({
      id: generateSubtitleId(),
      index: parsedBlocks.length + 1,
      startMs,
      endMs,
      rawStart: Number.isNaN(startMs) ? rawStart : undefined,
      rawEnd: Number.isNaN(endMs) ? rawEnd : undefined,
      text,
      validationStatus: 'valid',
      issues: [],
    });
  }

  const validated = validateSubtitleBlocks(parsedBlocks);
  const errorCount = validated.filter((b) => b.validationStatus === 'error').length;
  const warningCount = validated.filter((b) => b.validationStatus === 'warning').length;

  if (validated.length === 0) {
    fileErrors.push('No se encontraron bloques válidos de subtítulos en el archivo.');
  }

  return {
    blocks: validated,
    fileErrors,
    errorCount: errorCount + fileErrors.length,
    warningCount,
    hadBom,
  };
}

/**
 * Serializes subtitle blocks into standard UTF-8 SubRip (.srt) format.
 * Sequentially renumbers blocks 1..N, formats timestamps as HH:MM:SS,mmm, and preserves line breaks.
 */
export function serializeToSrt(blocks: SubtitleBlock[]): string {
  return blocks
    .map((block, idx) => {
      const num = idx + 1;
      const startText =
        typeof block.rawStart === 'string' && !Number.isFinite(block.startMs)
          ? block.rawStart || '00:00:00,000'
          : msToSrtTimestamp(block.startMs);
      const endText =
        typeof block.rawEnd === 'string' && !Number.isFinite(block.endMs)
          ? block.rawEnd || '00:00:00,000'
          : msToSrtTimestamp(block.endMs);
      const normalizedText = block.text.replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim();
      return `${num}\n${startText} --> ${endText}\n${normalizedText}`;
    })
    .join('\n\n')
    .concat(blocks.length > 0 ? '\n' : '');
}

/**
 * Generates the default exported filename: nombre_original_editado.srt
 */
export function buildEditedSrtFilename(originalFileName: string | null): string {
  if (!originalFileName || !originalFileName.trim()) {
    return 'subtitulos_editado.srt';
  }
  const baseName = originalFileName.trim().replace(/\.srt$/i, '');
  if (baseName.toLowerCase().endsWith('_editado')) {
    return `${baseName}.srt`;
  }
  return `${baseName}_editado.srt`;
}

/**
 * Triggers a client-side UTF-8 download of the modified SRT file.
 */
export function downloadSrtFile(blocks: SubtitleBlock[], originalFileName: string | null): string {
  const content = serializeToSrt(blocks);
  const fileName = buildEditedSrtFilename(originalFileName);
  const blob = new Blob([content], { type: 'application/x-subrip;charset=utf-8' });
  const url = URL.createObjectURL(blob);

  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);

  // Release object URL safely after click dispatch
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return fileName;
}
