/**
 * backgroundImporter — Validation, image decoding, and pixel-crisp thumbnail generation
 * for user-imported backgrounds (PNG / JPG / WEBP) and multi-layer PNG scenarios.
 */

export const SUPPORTED_BACKGROUND_MIME_TYPES = [
  'image/png',
  'image/jpeg',
  'image/webp',
] as const;

export const MAX_BACKGROUND_FILE_BYTES = 18 * 1024 * 1024; // 18 MB

export interface BackgroundFileValidation {
  valid: boolean;
  error?: string;
}

export function validateBackgroundImageFile(file: File): BackgroundFileValidation {
  const lower = file.name.toLowerCase();
  const hasSupportedExt =
    lower.endsWith('.png') ||
    lower.endsWith('.jpg') ||
    lower.endsWith('.jpeg') ||
    lower.endsWith('.webp');
  const hasSupportedMime =
    file.type === '' ||
    SUPPORTED_BACKGROUND_MIME_TYPES.includes(
      file.type as (typeof SUPPORTED_BACKGROUND_MIME_TYPES)[number],
    );

  if (!hasSupportedExt && !hasSupportedMime) {
    return {
      valid: false,
      error: 'Formato no compatible. Selecciona una imagen PNG, JPG o WEBP.',
    };
  }
  if (file.size <= 0) {
    return { valid: false, error: 'El archivo seleccionado está vacío.' };
  }
  if (file.size > MAX_BACKGROUND_FILE_BYTES) {
    return {
      valid: false,
      error: 'La imagen supera el límite recomendado de 18 MB.',
    };
  }
  return { valid: true };
}

export function loadBackgroundImageFromBlob(blob: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('No se pudo decodificar la imagen de fondo.'));
    };
    img.src = url;
  });
}

/**
 * Generates a lightweight 160x90 thumbnail data URL for the Scene Library grid.
 * Full-resolution image blobs stay strictly inside IndexedDB (never localStorage).
 */
export function buildBackgroundThumbnailDataUrl(
  sources: Array<HTMLImageElement | HTMLCanvasElement>,
): string {
  if (typeof document === 'undefined' || sources.length === 0) return '';
  const canvas = document.createElement('canvas');
  canvas.width = 160;
  canvas.height = 90;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = '#070a12';
  ctx.fillRect(0, 0, 160, 90);

  for (const src of sources) {
    const sw = src instanceof HTMLCanvasElement ? src.width : src.naturalWidth || src.width || 160;
    const sh = src instanceof HTMLCanvasElement ? src.height : src.naturalHeight || src.height || 90;
    const ratio = Math.max(160 / Math.max(1, sw), 90 / Math.max(1, sh));
    const dw = sw * ratio;
    const dh = sh * ratio;
    ctx.drawImage(src, (160 - dw) / 2, (90 - dh) / 2, dw, dh);
  }

  return canvas.toDataURL('image/png');
}

export function guessLayerRoleFromFilename(
  fileName: string,
  index: number,
): 'sky' | 'far' | 'mid' | 'foreground' {
  const lower = fileName.toLowerCase();
  if (lower.includes('sky') || lower.includes('cielo') || lower.includes('bg_0')) return 'sky';
  if (lower.includes('far') || lower.includes('lejano') || lower.includes('mountain') || lower.includes('montana')) {
    return 'far';
  }
  if (lower.includes('fore') || lower.includes('front') || lower.includes('primer') || lower.includes('fg')) {
    return 'foreground';
  }
  if (lower.includes('mid') || lower.includes('city') || lower.includes('ciudad') || lower.includes('intermedio')) {
    return 'mid';
  }
  const order: Array<'sky' | 'far' | 'mid' | 'foreground'> = ['sky', 'far', 'mid', 'foreground'];
  return order[Math.min(order.length - 1, index)];
}
