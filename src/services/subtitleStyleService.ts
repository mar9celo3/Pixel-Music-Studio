import type {
  ColorCombinationPreset,
  FontOption,
  SubtitleStyle,
  SubtitleStylePreset,
} from '../types/style';
import type { SubtitleBlock } from '../types/subtitle';

export const BUILT_IN_FONTS: FontOption[] = [
  { id: 'silkscreen', label: 'Silkscreen (Pixel Art)', cssFamily: "'Silkscreen', monospace", category: 'pixel' },
  { id: 'press-start-2p', label: 'Press Start 2P (Pixel Art)', cssFamily: "'Press Start 2P', monospace", category: 'pixel' },
  { id: 'vt323', label: 'VT323 (Pixel Retro)', cssFamily: "'VT323', monospace", category: 'pixel' },
  { id: 'arial', label: 'Arial', cssFamily: 'Arial, Helvetica, sans-serif', category: 'sans' },
  { id: 'roboto', label: 'Roboto', cssFamily: "'Roboto', sans-serif", category: 'sans' },
  { id: 'montserrat', label: 'Montserrat', cssFamily: "'Montserrat', sans-serif", category: 'sans' },
  { id: 'open-sans', label: 'Open Sans', cssFamily: "'Open Sans', sans-serif", category: 'sans' },
  { id: 'poppins', label: 'Poppins', cssFamily: "'Poppins', sans-serif", category: 'sans' },
  { id: 'oswald', label: 'Oswald', cssFamily: "'Oswald', sans-serif", category: 'display' },
  { id: 'bebas-neue', label: 'Bebas Neue', cssFamily: "'Bebas Neue', sans-serif", category: 'display' },
  { id: 'courier-new', label: 'Courier New', cssFamily: "'Courier New', Courier, monospace", category: 'mono' },
  { id: 'monospace', label: 'Monospace', cssFamily: 'ui-monospace, SFMono-Regular, monospace', category: 'mono' },
];

export const DEFAULT_FAVORITE_COLORS: string[] = [
  '#ffffff',
  '#facc15',
  '#4ade80',
  '#38bdf8',
  '#f472b6',
  '#a78bfa',
  '#fb923c',
  '#000000',
];

export const DEFAULT_SUBTITLE_STYLE: SubtitleStyle = {
  // Typography
  fontFamily: "'Silkscreen', monospace",
  fontSize: 28,
  fontWeight: 700,
  bold: false,
  italic: false,
  textTransform: 'none',
  letterSpacing: 0,
  lineHeight: 1.3,
  alignment: 'center',

  // Color
  fontColor: '#ffffff',
  fontOpacity: 1,

  // Outline
  outlineEnabled: true,
  outlineColor: '#000000',
  outlineWidth: 2,
  outlineIntensity: 100,

  // Drop Shadow
  shadowEnabled: true,
  shadowColor: '#000000',
  shadowOffsetX: 0,
  shadowOffsetY: 4,
  shadowBlur: 10,
  shadowOpacity: 0.75,

  // Glow
  glowEnabled: false,
  glowColor: '#38bdf8',
  glowIntensity: 60,
  glowRadius: 12,

  // Background
  backgroundMode: 'none',
  backgroundColor: '#0a0e17',
  backgroundOpacity: 0.7,
  backgroundRadius: 8,
  backgroundPaddingX: 16,
  backgroundPaddingY: 8,
  backgroundAutoWidth: true,
  backgroundCustomWidth: 80,

  // Position
  positionX: 50,
  positionY: 86,
  scale: 1,
  safeMarginEnabled: true,

  // Animations
  entranceAnimation: 'none',
  entranceDurationMs: 350,
  exitAnimation: 'none',
  exitDurationMs: 300,
  continuousEffect: 'none',
  animationIntensity: 1,
  animationSpeed: 1,
  animationDelayMs: 0,
  animationRepeat: true,

  // Karaoke
  karaokeMode: 'off',
  karaokeBaseColor: '#cbd5e1',
  karaokeHighlightColor: '#facc15',
  karaokeSpeed: 1,
  karaokeDirection: 'ltr',
  karaokeTransition: 'smooth',
};

export const COLOR_COMBINATION_PRESETS: ColorCombinationPreset[] = [
  {
    id: 'color-classic-white',
    name: 'Blanco clásico con contorno negro',
    fontColor: '#ffffff',
    outlineColor: '#000000',
    shadowColor: '#000000',
    backgroundColor: '#0a0e17',
    glowEnabled: false,
    karaokeHighlightColor: '#38bdf8',
  },
  {
    id: 'color-karaoke-yellow',
    name: 'Amarillo karaoke',
    fontColor: '#fde047',
    outlineColor: '#1e1b4b',
    shadowColor: '#000000',
    backgroundColor: '#090d16',
    glowColor: '#facc15',
    glowEnabled: true,
    karaokeHighlightColor: '#fde047',
  },
  {
    id: 'color-neon-green',
    name: 'Verde neón',
    fontColor: '#4ade80',
    outlineColor: '#052e16',
    shadowColor: '#000000',
    backgroundColor: '#06150e',
    glowColor: '#22c55e',
    glowEnabled: true,
    karaokeHighlightColor: '#4ade80',
  },
  {
    id: 'color-electric-cyan',
    name: 'Celeste eléctrico',
    fontColor: '#38bdf8',
    outlineColor: '#082f49',
    shadowColor: '#020617',
    backgroundColor: '#071524',
    glowColor: '#38bdf8',
    glowEnabled: true,
    karaokeHighlightColor: '#7dd3fc',
  },
  {
    id: 'color-bright-pink',
    name: 'Rosa brillante',
    fontColor: '#f472b6',
    outlineColor: '#3b0764',
    shadowColor: '#1e1b4b',
    backgroundColor: '#1f0b24',
    glowColor: '#ec4899',
    glowEnabled: true,
    karaokeHighlightColor: '#f9a8d4',
  },
  {
    id: 'color-retro-violet',
    name: 'Violeta retro',
    fontColor: '#c4b5fd',
    outlineColor: '#2e1065',
    shadowColor: '#09071a',
    backgroundColor: '#140c2b',
    glowColor: '#8b5cf6',
    glowEnabled: true,
    karaokeHighlightColor: '#a78bfa',
  },
  {
    id: 'color-arcade-orange',
    name: 'Naranja arcade',
    fontColor: '#fb923c',
    outlineColor: '#431407',
    shadowColor: '#000000',
    backgroundColor: '#1c0f08',
    glowColor: '#f97316',
    glowEnabled: true,
    karaokeHighlightColor: '#fdba74',
  },
  {
    id: 'color-pixel-white-green',
    name: 'Pixel blanco y verde',
    fontColor: '#f8fafc',
    outlineColor: '#14532d',
    shadowColor: '#052e16',
    backgroundColor: '#071a10',
    glowColor: '#22c55e',
    glowEnabled: false,
    karaokeHighlightColor: '#4ade80',
  },
];

export const BUILT_IN_STYLE_PRESETS: SubtitleStylePreset[] = [
  {
    id: 'preset-classic-white',
    name: 'CLASSIC WHITE',
    description: 'Texto blanco, contorno negro y sombra suave',
    builtIn: true,
    style: {
      ...DEFAULT_SUBTITLE_STYLE,
      fontFamily: "'Montserrat', sans-serif",
      fontSize: 30,
      fontWeight: 700,
      fontColor: '#ffffff',
      outlineEnabled: true,
      outlineColor: '#000000',
      outlineWidth: 2,
      shadowEnabled: true,
      shadowBlur: 8,
      shadowOpacity: 0.7,
      backgroundMode: 'none',
    },
  },
  {
    id: 'preset-retro-arcade',
    name: 'RETRO ARCADE',
    description: 'Texto pixel art verde brillante con contorno oscuro',
    builtIn: true,
    style: {
      ...DEFAULT_SUBTITLE_STYLE,
      fontFamily: "'Press Start 2P', monospace",
      fontSize: 22,
      fontWeight: 700,
      fontColor: '#4ade80',
      outlineEnabled: true,
      outlineColor: '#052e16',
      outlineWidth: 3,
      shadowEnabled: true,
      shadowOffsetY: 3,
      shadowBlur: 0,
      shadowOpacity: 0.9,
      glowEnabled: true,
      glowColor: '#22c55e',
      glowIntensity: 55,
      glowRadius: 10,
      backgroundMode: 'none',
      entranceAnimation: 'pixel-in',
    },
  },
  {
    id: 'preset-neon-cyber',
    name: 'NEON CYBER',
    description: 'Texto celeste y violeta con brillo',
    builtIn: true,
    style: {
      ...DEFAULT_SUBTITLE_STYLE,
      fontFamily: "'Oswald', sans-serif",
      fontSize: 34,
      fontWeight: 700,
      textTransform: 'uppercase',
      letterSpacing: 2,
      fontColor: '#38bdf8',
      outlineEnabled: true,
      outlineColor: '#4c1d95',
      outlineWidth: 2,
      glowEnabled: true,
      glowColor: '#8b5cf6',
      glowIntensity: 85,
      glowRadius: 18,
      shadowEnabled: true,
      shadowColor: '#2e1065',
      shadowOffsetY: 3,
      shadowBlur: 12,
      backgroundMode: 'none',
      continuousEffect: 'blink-glow',
    },
  },
  {
    id: 'preset-karaoke-gold',
    name: 'KARAOKE GOLD',
    description: 'Texto blanco con resaltado amarillo progresivo',
    builtIn: true,
    style: {
      ...DEFAULT_SUBTITLE_STYLE,
      fontFamily: "'Poppins', sans-serif",
      fontSize: 32,
      fontWeight: 800,
      fontColor: '#ffffff',
      outlineEnabled: true,
      outlineColor: '#111827',
      outlineWidth: 3,
      shadowEnabled: true,
      shadowBlur: 10,
      karaokeMode: 'word',
      karaokeBaseColor: '#e2e8f0',
      karaokeHighlightColor: '#facc15',
      karaokeTransition: 'smooth',
    },
  },
  {
    id: 'preset-synthwave',
    name: 'SYNTHWAVE',
    description: 'Texto rosa y violeta con sombra luminosa',
    builtIn: true,
    style: {
      ...DEFAULT_SUBTITLE_STYLE,
      fontFamily: "'Bebas Neue', sans-serif",
      fontSize: 40,
      fontWeight: 700,
      letterSpacing: 2.5,
      fontColor: '#f472b6',
      outlineEnabled: true,
      outlineColor: '#3b0764',
      outlineWidth: 2,
      shadowEnabled: true,
      shadowColor: '#7c3aed',
      shadowOffsetX: 2,
      shadowOffsetY: 4,
      shadowBlur: 14,
      shadowOpacity: 0.9,
      glowEnabled: true,
      glowColor: '#ec4899',
      glowIntensity: 75,
      glowRadius: 16,
      entranceAnimation: 'slide-up',
      continuousEffect: 'float',
    },
  },
  {
    id: 'preset-16bit-game',
    name: '16 BIT GAME',
    description: 'Texto pixel art blanco con contorno negro y fondo discreto',
    builtIn: true,
    style: {
      ...DEFAULT_SUBTITLE_STYLE,
      fontFamily: "'Silkscreen', monospace",
      fontSize: 24,
      fontWeight: 700,
      fontColor: '#ffffff',
      outlineEnabled: true,
      outlineColor: '#000000',
      outlineWidth: 2,
      shadowEnabled: false,
      backgroundMode: 'pixel',
      backgroundColor: '#0d1321',
      backgroundOpacity: 0.85,
      backgroundPaddingX: 18,
      backgroundPaddingY: 10,
      entranceAnimation: 'typewriter',
    },
  },
  {
    id: 'preset-cinematic',
    name: 'CINEMATIC',
    description: 'Texto blanco, elegante y centrado',
    builtIn: true,
    style: {
      ...DEFAULT_SUBTITLE_STYLE,
      fontFamily: "'Open Sans', sans-serif",
      fontSize: 26,
      fontWeight: 400,
      letterSpacing: 1,
      lineHeight: 1.45,
      fontColor: '#f8fafc',
      outlineEnabled: false,
      shadowEnabled: true,
      shadowColor: '#000000',
      shadowOffsetX: 0,
      shadowOffsetY: 2,
      shadowBlur: 12,
      shadowOpacity: 0.85,
      backgroundMode: 'translucent',
      backgroundColor: '#000000',
      backgroundOpacity: 0.45,
      backgroundRadius: 4,
      backgroundPaddingX: 20,
      backgroundPaddingY: 8,
      entranceAnimation: 'fade',
      exitAnimation: 'fade',
    },
  },
  {
    id: 'preset-arcade-party',
    name: 'ARCADE PARTY',
    description: 'Texto vibrante con efecto de rebote rítmico',
    builtIn: true,
    style: {
      ...DEFAULT_SUBTITLE_STYLE,
      fontFamily: "'Silkscreen', monospace",
      fontSize: 27,
      fontWeight: 700,
      fontColor: '#fb923c',
      outlineEnabled: true,
      outlineColor: '#1e1b4b',
      outlineWidth: 3,
      glowEnabled: true,
      glowColor: '#f472b6',
      glowIntensity: 70,
      glowRadius: 14,
      backgroundMode: 'rounded',
      backgroundColor: '#1e1b4b',
      backgroundOpacity: 0.65,
      backgroundRadius: 12,
      entranceAnimation: 'bounce',
      continuousEffect: 'rhythmic-bounce',
      karaokeMode: 'progressive',
      karaokeBaseColor: '#38bdf8',
      karaokeHighlightColor: '#fde047',
    },
  },
];

/**
 * Converts a #rrggbb hex string and alpha (0..1) into an rgba() CSS string.
 */
export function hexToRgba(hex: string, alpha: number): string {
  const safeAlpha = Math.max(0, Math.min(1, Number.isFinite(alpha) ? alpha : 1));
  const clean = hex.replace('#', '').trim();
  if (clean.length === 3) {
    const r = Number.parseInt(clean[0] + clean[0], 16);
    const g = Number.parseInt(clean[1] + clean[1], 16);
    const b = Number.parseInt(clean[2] + clean[2], 16);
    if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) {
      return `rgba(${r}, ${g}, ${b}, ${safeAlpha.toFixed(3)})`;
    }
  }
  if (clean.length === 6) {
    const r = Number.parseInt(clean.slice(0, 2), 16);
    const g = Number.parseInt(clean.slice(2, 4), 16);
    const b = Number.parseInt(clean.slice(4, 6), 16);
    if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) {
      return `rgba(${r}, ${g}, ${b}, ${safeAlpha.toFixed(3)})`;
    }
  }
  return `rgba(0, 0, 0, ${safeAlpha.toFixed(3)})`;
}

/**
 * Resolves the effective SubtitleStyle for a block by merging globalStyle with any individual overrides.
 */
export function resolveEffectiveStyle(
  globalStyle: SubtitleStyle,
  block?: SubtitleBlock | null,
): SubtitleStyle {
  if (!block || !block.styleOverride) {
    return globalStyle;
  }
  return {
    ...globalStyle,
    ...block.styleOverride,
  };
}

/**
 * Clamps relative X/Y percentages within safe title margins (10%-90%) or viewport bounds (4%-96%).
 */
export function clampSubtitlePosition(
  xPercent: number,
  yPercent: number,
  safeMarginEnabled: boolean,
): { positionX: number; positionY: number } {
  const min = safeMarginEnabled ? 10 : 4;
  const max = safeMarginEnabled ? 90 : 96;
  return {
    positionX: Math.round(Math.max(min, Math.min(max, xPercent)) * 10) / 10,
    positionY: Math.round(Math.max(min, Math.min(max, yPercent)) * 10) / 10,
  };
}

/**
 * Builds a single high-performance CSS text-shadow string combining outline, drop shadow, and glow.
 */
export function buildSubtitleTextShadow(style: SubtitleStyle, glowMultiplier = 1): string {
  const shadows: string[] = [];

  if (style.outlineEnabled && style.outlineWidth > 0 && style.outlineIntensity > 0) {
    const w = Math.max(0.5, style.outlineWidth);
    const alpha = Math.max(0.05, Math.min(1, style.outlineIntensity / 100));
    const color = hexToRgba(style.outlineColor, alpha);
    const diag = +(w * 0.75).toFixed(2);
    shadows.push(
      `-${w}px 0 0 ${color}`,
      `${w}px 0 0 ${color}`,
      `0 -${w}px 0 ${color}`,
      `0 ${w}px 0 ${color}`,
      `-${diag}px -${diag}px 0 ${color}`,
      `${diag}px -${diag}px 0 ${color}`,
      `-${diag}px ${diag}px 0 ${color}`,
      `${diag}px ${diag}px 0 ${color}`,
    );
  }

  if (style.shadowEnabled && style.shadowOpacity > 0) {
    const color = hexToRgba(style.shadowColor, style.shadowOpacity);
    shadows.push(
      `${style.shadowOffsetX}px ${style.shadowOffsetY}px ${Math.max(0, style.shadowBlur)}px ${color}`,
    );
  }

  if (style.glowEnabled && style.glowIntensity > 0 && style.glowRadius > 0) {
    const alpha = Math.max(0.05, Math.min(1, (style.glowIntensity / 100) * glowMultiplier));
    const innerRadius = Math.max(2, Math.round(style.glowRadius * 0.5));
    const outerRadius = Math.max(4, Math.round(style.glowRadius));
    shadows.push(
      `0 0 ${innerRadius}px ${hexToRgba(style.glowColor, alpha)}`,
      `0 0 ${outerRadius}px ${hexToRgba(style.glowColor, alpha * 0.7)}`,
    );
  }

  return shadows.length > 0 ? shadows.join(', ') : 'none';
}

/**
 * Computes CSS styling properties for the subtitle background box.
 */
export function buildSubtitleBackgroundStyle(style: SubtitleStyle): {
  backgroundColor: string;
  borderRadius: string;
  padding: string;
  width: string;
  border: string;
  boxShadow: string;
} {
  const padY = `${Math.max(0, style.backgroundPaddingY)}px`;
  const padX = `${Math.max(0, style.backgroundPaddingX)}px`;
  const width = style.backgroundAutoWidth
    ? 'fit-content'
    : `${Math.max(20, Math.min(100, style.backgroundCustomWidth))}%`;

  if (style.backgroundMode === 'none') {
    return {
      backgroundColor: 'transparent',
      borderRadius: '0px',
      padding: '0px',
      width,
      border: 'none',
      boxShadow: 'none',
    };
  }

  if (style.backgroundMode === 'black') {
    return {
      backgroundColor: hexToRgba('#000000', Math.max(0.1, style.backgroundOpacity)),
      borderRadius: `${style.backgroundRadius}px`,
      padding: `${padY} ${padX}`,
      width,
      border: 'none',
      boxShadow: 'none',
    };
  }

  if (style.backgroundMode === 'translucent') {
    return {
      backgroundColor: hexToRgba(style.backgroundColor, Math.min(0.65, style.backgroundOpacity)),
      borderRadius: `${style.backgroundRadius}px`,
      padding: `${padY} ${padX}`,
      width,
      border: '1px solid rgba(255,255,255,0.08)',
      boxShadow: 'none',
    };
  }

  if (style.backgroundMode === 'box') {
    return {
      backgroundColor: hexToRgba(style.backgroundColor, style.backgroundOpacity),
      borderRadius: '0px',
      padding: `${padY} ${padX}`,
      width,
      border: '1px solid rgba(255,255,255,0.16)',
      boxShadow: 'none',
    };
  }

  if (style.backgroundMode === 'pixel') {
    return {
      backgroundColor: hexToRgba(style.backgroundColor, style.backgroundOpacity),
      borderRadius: '0px',
      padding: `${padY} ${padX}`,
      width,
      border: '2px solid #e2e8f0',
      boxShadow:
        '0 0 0 2px #050810, 4px 4px 0 0 rgba(0, 0, 0, 0.85)',
    };
  }

  // 'rounded' or 'custom'
  return {
    backgroundColor: hexToRgba(style.backgroundColor, style.backgroundOpacity),
    borderRadius:
      style.backgroundMode === 'rounded'
        ? `${Math.max(8, style.backgroundRadius)}px`
        : `${style.backgroundRadius}px`,
    padding: `${padY} ${padX}`,
    width,
    border: 'none',
    boxShadow: 'none',
  };
}
