import type { SubtitleBlock } from '../types/subtitle';
import { stripSubtitleMarkup } from './subtitleMarkupParser';
import { validateSubtitleBlocks } from './subtitleParser';

/**
 * Returns whether a block has usable numeric timing and non-empty text for live stage sync.
 */
export function isBlockSyncable(block: SubtitleBlock): boolean {
  if (!Number.isFinite(block.startMs) || !Number.isFinite(block.endMs)) {
    return false;
  }
  if (block.startMs < 0 || block.endMs <= block.startMs) {
    return false;
  }
  if (stripSubtitleMarkup(block.text).trim().length === 0) {
    return false;
  }
  if (block.issues.some((issue) => issue.severity === 'error')) {
    return false;
  }
  return true;
}

/**
 * Finds the active subtitle block for the authoritative audio position in milliseconds.
 * Rule: [startMs, endMs) interval so consecutive cues transition cleanly without double flicker.
 * Never relies on an independent timer; always derives state directly from audio time.
 */
export function findActiveSubtitle(
  blocks: SubtitleBlock[],
  currentTimeMs: number,
): SubtitleBlock | null {
  if (!Number.isFinite(currentTimeMs) || currentTimeMs < 0 || blocks.length === 0) {
    return null;
  }

  let matched: SubtitleBlock | null = null;

  for (let i = 0; i < blocks.length; i += 1) {
    const block = blocks[i];
    if (!isBlockSyncable(block)) {
      continue;
    }

    if (currentTimeMs >= block.startMs && currentTimeMs < block.endMs) {
      // If overlapping blocks exist, prefer the one that started most recently
      if (!matched || block.startMs >= matched.startMs) {
        matched = block;
      }
    }
  }

  return matched;
}

/**
 * Returns the next upcoming valid subtitle block after currentTimeMs (useful for studio preview cues).
 */
export function findNextSubtitle(
  blocks: SubtitleBlock[],
  currentTimeMs: number,
): SubtitleBlock | null {
  let nextBlock: SubtitleBlock | null = null;

  for (let i = 0; i < blocks.length; i += 1) {
    const block = blocks[i];
    if (!isBlockSyncable(block)) {
      continue;
    }
    if (block.startMs > currentTimeMs) {
      if (!nextBlock || block.startMs < nextBlock.startMs) {
        nextBlock = block;
      }
    }
  }

  return nextBlock;
}

/**
 * Sorts blocks chronologically by startMs (keeping invalid-time blocks at the end)
 * and re-validates the full list.
 */
export function sortBlocksChronologically(blocks: SubtitleBlock[]): SubtitleBlock[] {
  const sorted = [...blocks].sort((a, b) => {
    const aValid = Number.isFinite(a.startMs);
    const bValid = Number.isFinite(b.startMs);
    if (!aValid && !bValid) return 0;
    if (!aValid) return 1;
    if (!bValid) return -1;
    if (a.startMs !== b.startMs) return a.startMs - b.startMs;
    const aEnd = Number.isFinite(a.endMs) ? a.endMs : Number.MAX_SAFE_INTEGER;
    const bEnd = Number.isFinite(b.endMs) ? b.endMs : Number.MAX_SAFE_INTEGER;
    return aEnd - bEnd;
  });

  return validateSubtitleBlocks(sorted);
}
