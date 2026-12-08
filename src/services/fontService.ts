import type { CustomFontRecord } from '../types/style';

const ALLOWED_FONT_EXTENSIONS = ['.ttf', '.otf', '.woff2'] as const;

export function validateFontFile(file: File): string | null {
  const lower = file.name.toLowerCase();
  const isAllowed = ALLOWED_FONT_EXTENSIONS.some((ext) => lower.endsWith(ext));
  if (!isAllowed) {
    return `Formato de fuente no admitido ("${file.name}"). Usa archivos .ttf, .otf o .woff2.`;
  }
  if (file.size === 0) {
    return `El archivo de fuente "${file.name}" está vacío.`;
  }
  if (file.size > 15 * 1024 * 1024) {
    return `La fuente "${file.name}" supera el límite máximo de 15 MB.`;
  }
  return null;
}

function getFontFormat(fileName: string): 'ttf' | 'otf' | 'woff2' {
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.woff2')) return 'woff2';
  if (lower.endsWith('.otf')) return 'otf';
  return 'ttf';
}

function sanitizeFontName(fileName: string): string {
  const base = fileName.replace(/\.(ttf|otf|woff2)$/i, '').replace(/[_-]+/g, ' ').trim();
  return base || 'Fuente personalizada';
}

/**
 * Loads a local .ttf, .otf, or .woff2 font file via the browser FontFace API
 * and registers it in document.fonts for immediate live preview.
 */
export async function loadCustomFontFile(file: File): Promise<CustomFontRecord> {
  const validationError = validateFontFile(file);
  if (validationError) {
    throw new Error(validationError);
  }

  const id = `font_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  const displayName = sanitizeFontName(file.name);
  const internalFamily = `PMSCustom_${id}`;
  const format = getFontFormat(file.name);
  const objectUrl = URL.createObjectURL(file);

  try {
    const arrayBuffer = await file.arrayBuffer();
    const fontFace = new FontFace(internalFamily, arrayBuffer);
    const loadedFace = await fontFace.load();
    document.fonts.add(loadedFace);

    return {
      id,
      name: displayName,
      fileName: file.name,
      format,
      cssFamily: `'${internalFamily}', sans-serif`,
      objectUrl,
    };
  } catch {
    URL.revokeObjectURL(objectUrl);
    throw new Error(
      `No se pudo cargar la fuente "${file.name}". Comprueba que el archivo TTF, OTF o WOFF2 sea válido.`,
    );
  }
}

export function unloadCustomFont(record: CustomFontRecord): void {
  if (record.objectUrl) {
    URL.revokeObjectURL(record.objectUrl);
  }
}
