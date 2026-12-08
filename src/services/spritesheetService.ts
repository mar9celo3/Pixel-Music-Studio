/**
 * Spritesheet validation, grid calculation, thumbnail extraction, and default animation mapping.
 */

import type { AnimationCategory, CharacterAnimationDef } from '../types/animation';
import { ANIMATION_LABELS_ES } from '../types/animation';
import type { SpritesheetMetadata } from '../types/spritesheet';

const ALLOWED_EXTENSIONS = ['.png', '.webp'];
const ALLOWED_MIMES = ['image/png', 'image/webp'];
const MAX_SPRITESHEET_BYTES = 15 * 1024 * 1024; // 15 MB

/**
 * Validates that an uploaded spritesheet file is a valid PNG or WEBP image within size limits.
 */
export function validateSpritesheetFile(file: File): string | null {
  const lower = file.name.toLowerCase();
  const hasExt = ALLOWED_EXTENSIONS.some((ext) => lower.endsWith(ext));
  const hasMime = file.type ? ALLOWED_MIMES.includes(file.type.toLowerCase()) : false;

  if (!hasExt && !hasMime) {
    return `Formato no compatible ("${file.name}"). Importa un spritesheet en formato PNG o WEBP.`;
  }
  if (file.size === 0) {
    return `El archivo "${file.name}" está vacío.`;
  }
  if (file.size > MAX_SPRITESHEET_BYTES) {
    return `El archivo "${file.name}" supera el límite de 15 MB para spritesheets.`;
  }
  return null;
}

/**
 * Computes clean grid dimensions (columns, rows, totalFrames) from image size and frame size.
 */
export function computeSpritesheetGrid(
  imageWidth: number,
  imageHeight: number,
  frameWidth: number,
  frameHeight: number,
): { columns: number; rows: number; totalFrames: number } {
  const safeImgW = Math.max(1, Math.floor(imageWidth));
  const safeImgH = Math.max(1, Math.floor(imageHeight));
  const safeFW = Math.max(8, Math.min(safeImgW, Math.floor(frameWidth)));
  const safeFH = Math.max(8, Math.min(safeImgH, Math.floor(frameHeight)));
  const columns = Math.max(1, Math.floor(safeImgW / safeFW));
  const rows = Math.max(1, Math.floor(safeImgH / safeFH));
  return {
    columns,
    rows,
    totalFrames: columns * rows,
  };
}

/**
 * Suggests an initial grid configuration for an imported spritesheet based on its natural dimensions.
 */
export function suggestSpritesheetGrid(imageWidth: number, imageHeight: number): {
  frameWidth: number;
  frameHeight: number;
  columns: number;
  rows: number;
} {
  // Common pixel-art frame sizes (prefer clean divisors)
  const candidates = [64, 48, 32, 96, 128, 16, 24];
  for (const size of candidates) {
    if (
      imageWidth >= size &&
      imageHeight >= size &&
      imageWidth % size === 0 &&
      imageHeight % size === 0 &&
      imageWidth / size <= 16 &&
      imageHeight / size <= 16
    ) {
      return {
        frameWidth: size,
        frameHeight: size,
        columns: imageWidth / size,
        rows: imageHeight / size,
      };
    }
  }

  // Fallback: guess 4 columns for horizontal strips, or square frames based on height
  if (imageWidth >= imageHeight * 2) {
    const columns = Math.max(2, Math.min(8, Math.round(imageWidth / imageHeight)));
    const frameWidth = Math.max(8, Math.floor(imageWidth / columns));
    return { frameWidth, frameHeight: imageHeight, columns, rows: 1 };
  }

  const columns = Math.max(1, Math.min(4, Math.floor(imageWidth / 64) || 1));
  const rows = Math.max(1, Math.min(4, Math.floor(imageHeight / 64) || 1));
  return {
    frameWidth: Math.max(8, Math.floor(imageWidth / columns)),
    frameHeight: Math.max(8, Math.floor(imageHeight / rows)),
    columns,
    rows,
  };
}

const ROW_ASSIGNMENT_PRIORITY: AnimationCategory[] = [
  'IDLE',
  'SINGING',
  'DANCING',
  'HAPPY',
  'JUMP',
  'CLAP',
  'CELEBRATION',
  'WALK',
  'INSTRUMENT',
];

/**
 * Builds default animation definitions mapped cleanly across the available rows/frames
 * of an imported spritesheet. If a sheet has only 1 row, maps IDLE, SINGING, and DANCING
 * cleanly across those frames so the character works immediately.
 */
export function buildDefaultAnimationsForGrid(
  columns: number,
  rows: number,
  baseFps = 8,
): Partial<Record<AnimationCategory, CharacterAnimationDef>> {
  const safeCols = Math.max(1, Math.floor(columns));
  const safeRows = Math.max(1, Math.floor(rows));
  const totalFrames = safeCols * safeRows;
  const maxFrame = Math.max(0, totalFrames - 1);
  const fps = Math.max(1, Math.min(30, Math.round(baseFps)));

  const animations: Partial<Record<AnimationCategory, CharacterAnimationDef>> = {};

  if (safeRows === 1) {
    animations.IDLE = {
      id: 'IDLE',
      name: ANIMATION_LABELS_ES.IDLE,
      startFrame: 0,
      endFrame: maxFrame,
      fps: Math.max(1, Math.round(fps * 0.75)),
      loop: true,
      playbackMode: 'loop',
    };
    animations.SINGING = {
      id: 'SINGING',
      name: ANIMATION_LABELS_ES.SINGING,
      startFrame: 0,
      endFrame: maxFrame,
      fps,
      loop: true,
      playbackMode: 'loop',
      mouthFrameOffsets: {
        closed: 0,
        half: Math.min(1, maxFrame),
        open: Math.min(2, maxFrame),
      },
    };
    animations.DANCING = {
      id: 'DANCING',
      name: ANIMATION_LABELS_ES.DANCING,
      startFrame: 0,
      endFrame: maxFrame,
      fps: Math.min(24, Math.round(fps * 1.15)),
      loop: true,
      playbackMode: 'loop',
    };
    return animations;
  }

  // Assign each available row sequentially to the standard animation categories
  const rowsToMap = Math.min(safeRows, ROW_ASSIGNMENT_PRIORITY.length);
  for (let r = 0; r < rowsToMap; r += 1) {
    const cat = ROW_ASSIGNMENT_PRIORITY[r];
    const startFrame = r * safeCols;
    const endFrame = Math.min(maxFrame, startFrame + safeCols - 1);
    const isOnce = cat === 'JUMP';

    animations[cat] = {
      id: cat,
      name: ANIMATION_LABELS_ES[cat],
      startFrame,
      endFrame,
      fps,
      loop: !isOnce,
      playbackMode: isOnce ? 'once' : 'loop',
      ...(cat === 'SINGING'
        ? {
            mouthFrameOffsets: {
              closed: 0,
              half: Math.min(1, endFrame - startFrame),
              open: Math.min(2, endFrame - startFrame),
            },
          }
        : {}),
    };
  }

  return animations;
}

/**
 * Loads an image Blob or File into an HTMLImageElement cleanly (revoking temporary ObjectURL).
 */
export function loadImageFromBlob(blob: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('No se pudo decodificar la imagen del spritesheet.'));
    };
    img.src = url;
  });
}

/**
 * Extracts a crisp pixel-art single-frame thumbnail data URL (max 96px) from an HTMLImageElement.
 */
export function extractSpritesheetThumbnail(
  img: HTMLImageElement,
  meta: Pick<SpritesheetMetadata, 'frameWidth' | 'frameHeight'>,
): string {
  const maxDim = 96;
  const fw = Math.max(1, meta.frameWidth);
  const fh = Math.max(1, meta.frameHeight);
  const scale = Math.min(maxDim / fw, maxDim / fh);
  const outW = Math.max(16, Math.round(fw * scale));
  const outH = Math.max(16, Math.round(fh * scale));

  const canvas = document.createElement('canvas');
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(img, 0, 0, fw, fh, 0, 0, outW, outH);
  return canvas.toDataURL('image/png');
}
