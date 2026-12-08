/**
 * Built-in 16-bit & 32-bit Pixel Art Spritesheet Generator for Characters:
 * - MARCELO (16-bit & 32-bit — teal leaf cap, beard, olive 4-pocket vest, black leaf tee, smartwatch, dark pants w/ knee patch)
 * - LILI (16-bit & 32-bit — black messy updo, red/white beaded earrings, red pendant, black zip hoodie, charcoal apron-skirt w/ blue cloths)
 * - DUKE (16-bit & 32-bit — ginger tabby pixel cat with collar bell)
 * - LAS LILIS (16-bit & 32-bit — official Las Lilis botanical circular logo loaded from /assets/aistudio/Lilis_41e8ed47.png, centered by default)
 *
 * All built-in characters produce transparent 4-column x 9-row spritesheets covering all 9
 * animation categories (IDLE, SINGING, DANCING, HAPPY, JUMP, CLAP, CELEBRATION, WALK, INSTRUMENT).
 * 16-bit sheets use 64x64 frames (32x32 logical retro grid x2).
 * 32-bit sheets use 128x128 frames (64x64 hi-bit detailed pixel grid x2, or crisp 128x128 logo frames).
 */

import type { AnimationCategory, CharacterAnimationDef } from '../types/animation';
import { ANIMATION_LABELS_ES } from '../types/animation';
import type { CharacterLibraryItem } from '../types/spritesheet';

export const DEMO_FRAME_SIZE = 64;
export const DEMO_FRAME_SIZE_32BIT = 128;
export const DEMO_FRAME_SIZE_HD = 256;
export const DEMO_COLUMNS = 4;
export const DEMO_ROWS = 9;

export const LAS_LILIS_LOGO_URL = '/assets/aistudio/Lilis_41e8ed47.png';
export const MARCELO_HD_URL = '/assets/aistudio/Marcelo_3c729c1e.png';
export const LILI_HD_URL = '/assets/aistudio/Lili_c2b1a63c.png';
export const DUKE_HD_URL = '/assets/hd/duke_hd_1796737796506.jpg';

export const DEMO_ANIMATION_ROW_ORDER: AnimationCategory[] = [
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

export type DemoCharacterId =
  | 'demo_marcelo'
  | 'demo_marcelo_32bit'
  | 'demo_marcelo_hd'
  | 'demo_lili'
  | 'demo_lili_32bit'
  | 'demo_lili_hd'
  | 'demo_duke'
  | 'demo_duke_32bit'
  | 'demo_duke_hd'
  | 'demo_las_lilis'
  | 'demo_las_lilis_32bit'
  | 'demo_las_lilis_hd';

export interface GeneratedDemoAsset {
  sheetCanvas: HTMLCanvasElement;
  thumbnailDataUrl: string;
}

const assetCache = new Map<DemoCharacterId, GeneratedDemoAsset>();
let loadedLogoImage: HTMLImageElement | null = null;
const loadedHdImages = new Map<string, HTMLImageElement>();
const hdCutoutCache = new Map<string, HTMLCanvasElement>();
let externalAssetsLoadPromise: Promise<void> | null = null;

export function buildDemoAnimationsMap(
  baseFps = 8,
): Record<AnimationCategory, CharacterAnimationDef> {
  const map = {} as Record<AnimationCategory, CharacterAnimationDef>;
  DEMO_ANIMATION_ROW_ORDER.forEach((category, rowIdx) => {
    const startFrame = rowIdx * DEMO_COLUMNS;
    const endFrame = startFrame + DEMO_COLUMNS - 1;
    const isOnce = category === 'JUMP';
    const fps =
      category === 'IDLE'
        ? 5
        : category === 'SINGING'
          ? 9
          : category === 'DANCING'
            ? 8
            : category === 'CELEBRATION'
              ? 9
              : category === 'CLAP'
                ? 8
                : category === 'JUMP'
                  ? 9
                  : baseFps;

    map[category] = {
      id: category,
      name: ANIMATION_LABELS_ES[category],
      startFrame,
      endFrame,
      fps,
      loop: !isOnce,
      playbackMode: isOnce ? 'once' : 'loop',
      ...(category === 'SINGING'
        ? {
            mouthFrameOffsets: {
              closed: 0,
              half: 1,
              open: 2,
            },
          }
        : {}),
    };
  });
  return map;
}

export function getBuiltInDemoMetadata(): CharacterLibraryItem[] {
  const animations = buildDemoAnimationsMap(8);
  const sheet16 = {
    frameWidth: DEMO_FRAME_SIZE,
    frameHeight: DEMO_FRAME_SIZE,
    columns: DEMO_COLUMNS,
    rows: DEMO_ROWS,
    imageWidth: DEMO_FRAME_SIZE * DEMO_COLUMNS,
    imageHeight: DEMO_FRAME_SIZE * DEMO_ROWS,
    totalFrames: DEMO_COLUMNS * DEMO_ROWS,
    mimeType: 'image/png',
  };
  const sheet32 = {
    frameWidth: DEMO_FRAME_SIZE_32BIT,
    frameHeight: DEMO_FRAME_SIZE_32BIT,
    columns: DEMO_COLUMNS,
    rows: DEMO_ROWS,
    imageWidth: DEMO_FRAME_SIZE_32BIT * DEMO_COLUMNS,
    imageHeight: DEMO_FRAME_SIZE_32BIT * DEMO_ROWS,
    totalFrames: DEMO_COLUMNS * DEMO_ROWS,
    mimeType: 'image/png',
  };
  const sheetHd = {
    frameWidth: DEMO_FRAME_SIZE_HD,
    frameHeight: DEMO_FRAME_SIZE_HD,
    columns: DEMO_COLUMNS,
    rows: DEMO_ROWS,
    imageWidth: DEMO_FRAME_SIZE_HD * DEMO_COLUMNS,
    imageHeight: DEMO_FRAME_SIZE_HD * DEMO_ROWS,
    totalFrames: DEMO_COLUMNS * DEMO_ROWS,
    mimeType: 'image/png',
  };

  return [
    {
      id: 'demo_marcelo',
      name: 'MARCELO (16-bit)',
      description:
        'Marcelo pixel art 16-bit con gorra turquesa con hoja, barba, chaleco verde oliva de 4 bolsillos y reloj inteligente.',
      isDemo: true,
      isCustom: false,
      available: true,
      bitDepth: '16bit',
      spritesheet: { ...sheet16, fileName: 'marcelo_16bit.png' },
      defaultScale: 1.55,
      defaultFps: 8,
      animations,
      createdAt: '2026-01-01T00:00:00.000Z',
    },
    {
      id: 'demo_marcelo_32bit',
      name: 'MARCELO (32-bit)',
      description:
        'Marcelo versión 32-bit hi-bit con sombreado multicapa, emblemas de hoja en gorra, polera y rodilla, y chaleco táctico detallado.',
      isDemo: true,
      isCustom: false,
      available: true,
      bitDepth: '32bit',
      spritesheet: { ...sheet32, fileName: 'marcelo_32bit.png' },
      defaultScale: 1.55,
      defaultFps: 8,
      animations,
      createdAt: '2026-01-01T00:00:00.000Z',
    },
    {
      id: 'demo_lili',
      name: 'LILI (16-bit)',
      description:
        'Lili pixel art 16-bit con moño negro, aros rojo/blanco, colgante rojo, chaqueta negra y falda-delantal con paños azules.',
      isDemo: true,
      isCustom: false,
      available: true,
      bitDepth: '16bit',
      spritesheet: { ...sheet16, fileName: 'lili_16bit.png' },
      defaultScale: 1.55,
      defaultFps: 8,
      animations,
      createdAt: '2026-01-01T00:00:00.000Z',
    },
    {
      id: 'demo_lili_32bit',
      name: 'LILI (32-bit)',
      description:
        'Lili versión 32-bit hi-bit con cabello recogido detallado, aros de cuentas rojas, polerón con cierre y delantal con bolsillos azules.',
      isDemo: true,
      isCustom: false,
      available: true,
      bitDepth: '32bit',
      spritesheet: { ...sheet32, fileName: 'lili_32bit.png' },
      defaultScale: 1.55,
      defaultFps: 8,
      animations,
      createdAt: '2026-01-01T00:00:00.000Z',
    },
    {
      id: 'demo_las_lilis',
      name: 'LOGO LAS LILIS (16-bit)',
      description:
        'Logo oficial de Las Lilis en estética pixel art 16-bit animado como personaje. Se posiciona en el centro por defecto.',
      isDemo: true,
      isCustom: false,
      available: true,
      bitDepth: '16bit',
      defaultPosition: { x: 50, y: 50 },
      spritesheet: { ...sheet16, fileName: 'las_lilis_logo_16bit.png' },
      defaultScale: 1.65,
      defaultFps: 8,
      animations,
      createdAt: '2026-01-01T00:00:00.000Z',
    },
    {
      id: 'demo_las_lilis_32bit',
      name: 'LOGO LAS LILIS (32-bit)',
      description:
        'Logo oficial de Las Lilis en alta definición 32-bit animado con pulso rítmico y destellos. Se posiciona en el centro por defecto.',
      isDemo: true,
      isCustom: false,
      available: true,
      bitDepth: '32bit',
      defaultPosition: { x: 50, y: 50 },
      spritesheet: { ...sheet32, fileName: 'las_lilis_logo_32bit.png' },
      defaultScale: 1.65,
      defaultFps: 8,
      animations,
      createdAt: '2026-01-01T00:00:00.000Z',
    },
    {
      id: 'demo_duke',
      name: 'DUKE (16-bit)',
      description: 'Gato atigrado naranja estilo 16-bit con collar verde y cascabel dorado.',
      isDemo: true,
      isCustom: false,
      available: true,
      bitDepth: '16bit',
      spritesheet: { ...sheet16, fileName: 'duke_16bit.png' },
      defaultScale: 1.35,
      defaultFps: 8,
      animations,
      createdAt: '2026-01-01T00:00:00.000Z',
    },
    {
      id: 'demo_duke_32bit',
      name: 'DUKE (32-bit)',
      description:
        'Gato atigrado naranja versión 32-bit hi-bit con pelaje sombreado, ojos esmeralda brillantes y sintetizador retro.',
      isDemo: true,
      isCustom: false,
      available: true,
      bitDepth: '32bit',
      spritesheet: { ...sheet32, fileName: 'duke_32bit.png' },
      defaultScale: 1.35,
      defaultFps: 8,
      animations,
      createdAt: '2026-01-01T00:00:00.000Z',
    },
    // --- ALTA CALIDAD (HD, NO PIXEL ART) ---
    {
      id: 'demo_marcelo_hd',
      name: 'MARCELO (Alta Calidad)',
      description:
        'Ilustración original en alta definición de Marcelo con fondo transparente y animaciones suaves de canto, baile y celebración.',
      isDemo: true,
      isCustom: false,
      available: true,
      bitDepth: 'hd',
      spritesheet: { ...sheetHd, fileName: 'marcelo_hd.png' },
      defaultScale: 1.65,
      defaultFps: 8,
      animations,
      thumbnailDataUrl: MARCELO_HD_URL,
      createdAt: '2026-01-01T00:00:00.000Z',
    },
    {
      id: 'demo_lili_hd',
      name: 'LILI (Alta Calidad)',
      description:
        'Ilustración original en alta definición de Lili con recorte transparente limpio y animaciones fluidas sincronizadas al ritmo.',
      isDemo: true,
      isCustom: false,
      available: true,
      bitDepth: 'hd',
      spritesheet: { ...sheetHd, fileName: 'lili_hd.png' },
      defaultScale: 1.65,
      defaultFps: 8,
      animations,
      thumbnailDataUrl: LILI_HD_URL,
      createdAt: '2026-01-01T00:00:00.000Z',
    },
    {
      id: 'demo_las_lilis_hd',
      name: 'LOGO LAS LILIS (Alta Calidad)',
      description:
        'Logo oficial de Las Lilis en alta resolución sin pixelar, con brillo suave y pulso rítmico. Se posiciona en el centro por defecto.',
      isDemo: true,
      isCustom: false,
      available: true,
      bitDepth: 'hd',
      defaultPosition: { x: 50, y: 50 },
      spritesheet: { ...sheetHd, fileName: 'las_lilis_logo_hd.png' },
      defaultScale: 1.7,
      defaultFps: 8,
      animations,
      thumbnailDataUrl: LAS_LILIS_LOGO_URL,
      createdAt: '2026-01-01T00:00:00.000Z',
    },
    {
      id: 'demo_duke_hd',
      name: 'DUKE (Alta Calidad)',
      description:
        'Ilustración en alta definición de Duke el gato atigrado con collar verde y cascabel dorado, sin pixel art y con animaciones fluidas.',
      isDemo: true,
      isCustom: false,
      available: true,
      bitDepth: 'hd',
      spritesheet: { ...sheetHd, fileName: 'duke_hd.png' },
      defaultScale: 1.5,
      defaultFps: 8,
      animations,
      thumbnailDataUrl: DUKE_HD_URL,
      createdAt: '2026-01-01T00:00:00.000Z',
    },
  ];
}

// ---------------------------------------------------------------------------
// Pixel drawing primitives
// ---------------------------------------------------------------------------

/** Draws on a 32x32 logical grid scaled 2x into a 64x64 frame (16-bit) */
function px16(
  ctx: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string,
) {
  ctx.fillStyle = color;
  ctx.fillRect(ox + Math.round(x) * 2, oy + Math.round(y) * 2, Math.round(w) * 2, Math.round(h) * 2);
}

/** Draws on a 64x64 native hi-bit grid scaled 2x into a 128x128 frame (32-bit) */
function px32(
  ctx: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string,
) {
  ctx.fillStyle = color;
  ctx.fillRect(ox + Math.round(x) * 2, oy + Math.round(y) * 2, Math.round(w) * 2, Math.round(h) * 2);
}

interface HumanMotion {
  bodyY: number;
  bodyX: number;
  headTiltX: number;
  leftArmY: number;
  rightArmY: number;
  armsRaised: boolean;
  clapping: boolean;
  leftLegX: number;
  rightLegX: number;
  mouth: 'closed' | 'half' | 'open' | 'smile';
  blink: boolean;
  showSparkles: boolean;
  showInstrument: boolean;
  showMic: boolean;
}

function computeHumanMotion(anim: AnimationCategory, frame: number): HumanMotion {
  const m: HumanMotion = {
    bodyY: 0,
    bodyX: 0,
    headTiltX: 0,
    leftArmY: 0,
    rightArmY: 0,
    armsRaised: false,
    clapping: false,
    leftLegX: 0,
    rightLegX: 0,
    mouth: 'smile',
    blink: false,
    showSparkles: false,
    showInstrument: false,
    showMic: false,
  };

  switch (anim) {
    case 'IDLE':
      m.bodyY = frame === 1 || frame === 2 ? -1 : 0;
      m.blink = frame === 3;
      m.mouth = 'smile';
      break;
    case 'SINGING':
      m.bodyY = frame === 2 ? -1 : 0;
      m.headTiltX = frame === 1 ? -1 : frame === 3 ? 1 : 0;
      m.mouth = frame === 0 ? 'closed' : frame === 2 ? 'open' : 'half';
      m.showMic = true;
      m.leftArmY = frame === 2 ? -2 : 0;
      break;
    case 'DANCING':
      m.bodyX = frame === 0 ? -2 : frame === 2 ? 2 : 0;
      m.bodyY = frame === 1 || frame === 3 ? -2 : 0;
      m.leftArmY = frame === 0 ? -3 : frame === 2 ? 1 : -1;
      m.rightArmY = frame === 2 ? -3 : frame === 0 ? 1 : -1;
      m.leftLegX = frame === 0 ? -1 : 0;
      m.rightLegX = frame === 2 ? 1 : 0;
      m.mouth = 'smile';
      break;
    case 'HAPPY':
      m.bodyY = frame % 2 === 1 ? -2 : 0;
      m.armsRaised = frame % 2 === 1;
      m.mouth = 'smile';
      m.showSparkles = frame === 1 || frame === 3;
      break;
    case 'JUMP':
      m.bodyY = frame === 0 ? 1 : frame === 1 ? -4 : frame === 2 ? -6 : -1;
      m.armsRaised = frame === 1 || frame === 2;
      m.mouth = frame === 1 || frame === 2 ? 'open' : 'smile';
      break;
    case 'CLAP':
      m.bodyY = frame % 2 === 1 ? -1 : 0;
      m.clapping = frame === 1 || frame === 3;
      m.mouth = 'smile';
      m.showSparkles = m.clapping;
      break;
    case 'CELEBRATION':
      m.bodyY = frame % 2 === 0 ? -3 : -1;
      m.bodyX = frame === 1 ? -1 : frame === 3 ? 1 : 0;
      m.armsRaised = true;
      m.mouth = 'open';
      m.showSparkles = true;
      break;
    case 'WALK':
      m.bodyY = frame % 2 === 1 ? -1 : 0;
      m.leftLegX = frame === 0 ? -2 : frame === 2 ? 2 : 0;
      m.rightLegX = frame === 0 ? 2 : frame === 2 ? -2 : 0;
      m.leftArmY = frame === 0 ? 1 : frame === 2 ? -2 : 0;
      m.rightArmY = frame === 0 ? -2 : frame === 2 ? 1 : 0;
      break;
    case 'INSTRUMENT':
      m.bodyY = frame % 2 === 1 ? -1 : 0;
      m.showInstrument = true;
      m.mouth = frame === 2 ? 'open' : 'smile';
      m.rightArmY = frame % 2 === 1 ? -1 : 1;
      break;
  }
  return m;
}

// ---------------------------------------------------------------------------
// MARCELO (16-bit — 32x32 logical grid, faithful to attached reference model)
// ---------------------------------------------------------------------------
function drawMarcelo16Frame(
  ctx: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  anim: AnimationCategory,
  frame: number,
) {
  const m = computeHumanMotion(anim, frame);
  const outline = '#1b1412';
  const capTeal = '#24606b';
  const capLight = '#347d8a';
  const capDark = '#174049';
  const hair = '#2e1f18';
  const hairLight = '#4a3226';
  const beard = '#261913';
  const skin = '#f7b982';
  const skinShade = '#df945d';
  const tee = '#1f2228';
  const vest = '#5b8459';
  const vestDark = '#40623f';
  const vestLight = '#739f71';
  const cream = '#f5f0dc';
  const leafGreen = '#2f7d4e';
  const pants = '#1e2128';
  const shoe = '#2c373b';
  const sole = '#e6e1cb';

  // Ground shadow
  const shadowShrink = m.bodyY < -3 ? 2 : 0;
  px16(ctx, ox, oy, 10 + shadowShrink, 29, 12 - shadowShrink * 2, 2, 'rgba(0,0,0,0.34)');

  const bx = 11 + m.bodyX;
  const by = 15 + m.bodyY;

  // Legs & dark sneakers with cream soles
  px16(ctx, ox, oy, bx + 1 + m.leftLegX, by + 8, 3, 5, pants);
  px16(ctx, ox, oy, bx + 6 + m.rightLegX, by + 8, 3, 5, pants);
  // Cream square leaf patch on Marcelo's left knee (viewer's right)
  px16(ctx, ox, oy, bx + 6 + m.rightLegX, by + 10, 3, 2, cream);
  px16(ctx, ox, oy, bx + 7 + m.rightLegX, by + 10, 1, 2, leafGreen);
  // Sneakers
  px16(ctx, ox, oy, bx + m.leftLegX, by + 13, 4, 2, shoe);
  px16(ctx, ox, oy, bx + m.leftLegX, by + 14, 4, 1, sole);
  px16(ctx, ox, oy, bx + 6 + m.rightLegX, by + 13, 4, 2, shoe);
  px16(ctx, ox, oy, bx + 6 + m.rightLegX, by + 14, 4, 1, sole);

  // Torso: black tee + centered cream square leaf logo + olive 4-pocket vest
  px16(ctx, ox, oy, bx, by, 10, 9, outline);
  px16(ctx, ox, oy, bx + 1, by + 1, 8, 7, tee);
  // Chest leaf emblem
  px16(ctx, ox, oy, bx + 3, by + 2, 4, 3, cream);
  px16(ctx, ox, oy, bx + 4, by + 2, 2, 3, leafGreen);
  // Olive green vest panels left & right with pockets
  px16(ctx, ox, oy, bx + 1, by + 1, 2, 7, vest);
  px16(ctx, ox, oy, bx + 7, by + 1, 2, 7, vest);
  px16(ctx, ox, oy, bx + 1, by + 3, 2, 1, vestDark);
  px16(ctx, ox, oy, bx + 1, by + 6, 2, 1, vestDark);
  px16(ctx, ox, oy, bx + 7, by + 3, 2, 1, vestDark);
  px16(ctx, ox, oy, bx + 7, by + 6, 2, 1, vestDark);
  px16(ctx, ox, oy, bx + 1, by + 1, 1, 1, vestLight);
  px16(ctx, ox, oy, bx + 8, by + 1, 1, 1, vestLight);

  // Arms: black t-shirt short sleeves + bare forearms + smartwatch on viewer's right wrist
  if (m.armsRaised) {
    px16(ctx, ox, oy, bx - 3, by - 2, 3, 3, tee);
    px16(ctx, ox, oy, bx - 3, by - 5, 3, 3, skin);
    px16(ctx, ox, oy, bx + 10, by - 2, 3, 3, tee);
    px16(ctx, ox, oy, bx + 11, by - 1, 1, 1, cream); // sleeve leaf patch
    px16(ctx, ox, oy, bx + 10, by - 5, 3, 3, skin);
    px16(ctx, ox, oy, bx + 10, by - 3, 3, 1, '#111827'); // smartwatch
  } else if (m.clapping) {
    px16(ctx, ox, oy, bx + 1, by + 2, 3, 4, tee);
    px16(ctx, ox, oy, bx + 6, by + 2, 3, 4, tee);
    px16(ctx, ox, oy, bx + 3, by + 2, 4, 3, skin);
  } else {
    // Left arm (viewer's left)
    px16(ctx, ox, oy, bx - 3, by + 1 + m.leftArmY, 3, 3, tee);
    px16(ctx, ox, oy, bx - 3, by + 4 + m.leftArmY, 3, 4, skin);
    // Right arm (viewer's right) with sleeve leaf emblem + smartwatch
    px16(ctx, ox, oy, bx + 10, by + 1 + m.rightArmY, 3, 3, tee);
    px16(ctx, ox, oy, bx + 11, by + 2 + m.rightArmY, 2, 1, cream);
    px16(ctx, ox, oy, bx + 10, by + 4 + m.rightArmY, 3, 4, skin);
    px16(ctx, ox, oy, bx + 10, by + 6 + m.rightArmY, 3, 1, '#111827'); // smartwatch
  }

  // Head
  const hx = bx + m.headTiltX;
  const hy = by - 9;

  // Wavy dark brown side hair peeking out below cap
  px16(ctx, ox, oy, hx - 1, hy + 2, 2, 5, hair);
  px16(ctx, ox, oy, hx + 9, hy + 2, 2, 5, hair);
  px16(ctx, ox, oy, hx + 10, hy + 4, 1, 2, hairLight);

  // Head outline & face
  px16(ctx, ox, oy, hx, hy, 10, 9, outline);
  px16(ctx, ox, oy, hx + 1, hy + 1, 8, 7, skin);
  px16(ctx, ox, oy, hx + 1, hy + 5, 8, 2, skinShade);

  // Full dark brown beard & mustache
  px16(ctx, ox, oy, hx + 1, hy + 6, 8, 3, beard);
  px16(ctx, ox, oy, hx + 2, hy + 8, 6, 1, beard);
  px16(ctx, ox, oy, hx + 1, hy + 5, 1, 2, beard);
  px16(ctx, ox, oy, hx + 8, hy + 5, 1, 2, beard);
  px16(ctx, ox, oy, hx + 3, hy + 5, 4, 1, beard); // mustache

  // Teal cap with visor brim & cream drop + green leaf emblem
  px16(ctx, ox, oy, hx + 1, hy - 3, 8, 3, capTeal);
  px16(ctx, ox, oy, hx + 2, hy - 4, 6, 1, capDark);
  px16(ctx, ox, oy, hx + 2, hy - 3, 3, 1, capLight);
  px16(ctx, ox, oy, hx - 1, hy - 1, 11, 2, capDark); // cap brim
  px16(ctx, ox, oy, hx, hy - 1, 9, 1, capTeal);
  // Cap leaf badge
  px16(ctx, ox, oy, hx + 4, hy - 3, 2, 2, cream);
  px16(ctx, ox, oy, hx + 4, hy - 2, 1, 1, leafGreen);
  // Hair bangs just below cap
  px16(ctx, ox, oy, hx + 1, hy + 1, 8, 1, hair);

  // Eyes & eyebrows
  px16(ctx, ox, oy, hx + 2, hy + 2, 2, 1, beard);
  px16(ctx, ox, oy, hx + 6, hy + 2, 2, 1, beard);
  if (m.blink) {
    px16(ctx, ox, oy, hx + 2, hy + 4, 2, 1, outline);
    px16(ctx, ox, oy, hx + 6, hy + 4, 2, 1, outline);
  } else {
    px16(ctx, ox, oy, hx + 2, hy + 3, 2, 2, outline);
    px16(ctx, ox, oy, hx + 6, hy + 3, 2, 2, outline);
    px16(ctx, ox, oy, hx + 2, hy + 3, 1, 1, '#ffffff');
    px16(ctx, ox, oy, hx + 6, hy + 3, 1, 1, '#ffffff');
  }

  // Mouth inside beard (distinct LipSync states!)
  if (m.mouth === 'closed') {
    px16(ctx, ox, oy, hx + 4, hy + 6, 2, 1, skinShade);
  } else if (m.mouth === 'smile') {
    px16(ctx, ox, oy, hx + 3, hy + 6, 4, 1, '#ffffff');
    px16(ctx, ox, oy, hx + 4, hy + 7, 2, 1, '#e16b5a');
  } else if (m.mouth === 'half') {
    px16(ctx, ox, oy, hx + 3, hy + 6, 4, 2, '#7f1d1d');
    px16(ctx, ox, oy, hx + 4, hy + 6, 2, 1, '#ffffff');
  } else {
    px16(ctx, ox, oy, hx + 3, hy + 6, 4, 2, '#691515');
    px16(ctx, ox, oy, hx + 4, hy + 6, 2, 1, '#ffffff');
    px16(ctx, ox, oy, hx + 4, hy + 7, 2, 1, '#f47272');
  }

  // Microphone during SINGING
  if (m.showMic) {
    px16(ctx, ox, oy, bx + 9, by - 1, 2, 4, '#94a3b8');
    px16(ctx, ox, oy, bx + 8, by - 3, 4, 3, '#e2e8f0');
    px16(ctx, ox, oy, bx + 9, by - 2, 2, 1, '#38bdf8');
  }
  // Guitar during INSTRUMENT
  if (m.showInstrument) {
    const strum = frame % 2 === 1 ? -1 : 0;
    px16(ctx, ox, oy, bx - 3, by + 3 + strum, 7, 4, outline);
    px16(ctx, ox, oy, bx - 2, by + 4 + strum, 5, 2, '#22c55e');
    px16(ctx, ox, oy, bx + 4, by + 2 + strum, 9, 2, '#cbd5e1');
    px16(ctx, ox, oy, bx + 12, by + 1 + strum, 2, 3, '#facc15');
  }
  if (m.showSparkles) {
    const spShift = frame % 2 === 0 ? 0 : 1;
    px16(ctx, ox, oy, hx - 3, hy - 2 + spShift, 2, 2, '#facc15');
    px16(ctx, ox, oy, hx + 11, hy - 3 - spShift, 2, 2, '#38bdf8');
    px16(ctx, ox, oy, hx + 4, hy - 6 + spShift, 2, 2, '#4ade80');
  }
}

// ---------------------------------------------------------------------------
// MARCELO (32-bit Hi-Bit — native 64x64 pixel grid scaled 2x to 128x128)
// ---------------------------------------------------------------------------
function drawMarcelo32Frame(
  ctx: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  anim: AnimationCategory,
  frame: number,
) {
  const m = computeHumanMotion(anim, frame);
  const outline = '#1b1412';
  const capTeal = '#24606b';
  const capMid = '#2d7280';
  const capLight = '#4295a3';
  const capDark = '#163e47';
  const hair = '#2e1f18';
  const hairMid = '#463024';
  const hairLight = '#5d4131';
  const beard = '#241812';
  const beardMid = '#38251c';
  const skin = '#f8b982';
  const skinLight = '#ffd3a6';
  const skinShade = '#df935b';
  const tee = '#1f2228';
  const teeFold = '#2e333c';
  const vest = '#5b8459';
  const vestLight = '#77a474';
  const vestShade = '#436641';
  const vestDark = '#2d472c';
  const cream = '#f5f0dc';
  const leafGreen = '#2f7d4e';
  const leafLight = '#55ab72';
  const pants = '#1e2128';
  const pantsMid = '#2c303a';
  const shoe = '#2b373b';
  const shoeLight = '#425359';
  const sole = '#e6e1cb';

  const sx = m.bodyX * 2;
  const sy = m.bodyY * 2;
  const bx = 22 + sx;
  const by = 30 + sy;

  // Soft 32-bit elliptical shadow
  const shShrink = m.bodyY < -3 ? 4 : 0;
  px32(ctx, ox, oy, 20 + shShrink, 59, 24 - shShrink * 2, 2, 'rgba(0,0,0,0.28)');
  px32(ctx, ox, oy, 22 + shShrink, 58, 20 - shShrink * 2, 4, 'rgba(0,0,0,0.22)');

  // Legs & Trousers
  const llx = m.leftLegX * 2;
  const rlx = m.rightLegX * 2;
  // Left leg
  px32(ctx, ox, oy, bx + 1 + llx, by + 16, 8, 10, outline);
  px32(ctx, ox, oy, bx + 2 + llx, by + 16, 6, 10, pants);
  px32(ctx, ox, oy, bx + 3 + llx, by + 17, 2, 8, pantsMid);
  // Right leg
  px32(ctx, ox, oy, bx + 11 + rlx, by + 16, 8, 10, outline);
  px32(ctx, ox, oy, bx + 12 + rlx, by + 16, 6, 10, pants);
  px32(ctx, ox, oy, bx + 13 + rlx, by + 17, 2, 8, pantsMid);
  // White hip cord detail on viewer's right hip
  px32(ctx, ox, oy, bx + 16 + rlx, by + 17, 2, 3, '#e2e8f0');
  px32(ctx, ox, oy, bx + 17 + rlx, by + 18, 1, 1, pants);
  // Cream square leaf emblem on Marcelo's left knee (viewer's right)
  px32(ctx, ox, oy, bx + 13 + rlx, by + 20, 5, 4, cream);
  px32(ctx, ox, oy, bx + 15 + rlx, by + 21, 1, 3, leafGreen);
  px32(ctx, ox, oy, bx + 14 + rlx, by + 21, 1, 2, leafLight);
  px32(ctx, ox, oy, bx + 16 + rlx, by + 21, 1, 2, leafGreen);

  // Sneakers (32-bit detailed laces + soles)
  for (const fx of [bx + llx, bx + 11 + rlx]) {
    px32(ctx, ox, oy, fx, by + 25, 9, 5, outline);
    px32(ctx, ox, oy, fx + 1, by + 26, 7, 2, shoe);
    px32(ctx, ox, oy, fx + 2, by + 26, 3, 1, shoeLight);
    px32(ctx, ox, oy, fx + 3, by + 26, 2, 1, cream); // lace strap
    px32(ctx, ox, oy, fx + 1, by + 28, 7, 1, sole);
  }

  // Torso: Black T-shirt + Centered Botanical Leaf Square + Olive 4-Pocket Tactical Vest
  px32(ctx, ox, oy, bx, by, 20, 17, outline);
  px32(ctx, ox, oy, bx + 1, by + 1, 18, 15, tee);
  px32(ctx, ox, oy, bx + 6, by + 2, 8, 13, teeFold);
  // Cream chest emblem square with 3-leaf green sprout
  px32(ctx, ox, oy, bx + 6, by + 4, 8, 6, cream);
  px32(ctx, ox, oy, bx + 9, by + 5, 2, 4, leafGreen);
  px32(ctx, ox, oy, bx + 7, by + 6, 2, 3, leafLight);
  px32(ctx, ox, oy, bx + 11, by + 6, 2, 3, leafGreen);
  px32(ctx, ox, oy, bx + 9, by + 4, 2, 1, leafLight);

  // Olive green tactical vest left & right panels
  for (const side of [0, 1]) {
    const vx = side === 0 ? bx + 1 : bx + 13;
    px32(ctx, ox, oy, vx, by + 1, 6, 15, vest);
    px32(ctx, ox, oy, vx + (side === 0 ? 1 : 4), by + 1, 1, 14, vestLight);
    px32(ctx, ox, oy, vx + (side === 0 ? 5 : 0), by + 1, 1, 15, vestDark);
    // Shoulder buckle tab
    px32(ctx, ox, oy, vx + 2, by + 1, 2, 2, vestShade);
    // Upper utility pocket + flap
    px32(ctx, ox, oy, vx + 1, by + 4, 4, 4, vestShade);
    px32(ctx, ox, oy, vx + 1, by + 4, 4, 1, vestDark);
    px32(ctx, ox, oy, vx + 2, by + 5, 2, 2, vestLight);
    // Lower utility pocket + flap
    px32(ctx, ox, oy, vx + 1, by + 10, 4, 5, vestShade);
    px32(ctx, ox, oy, vx + 1, by + 10, 4, 1, vestDark);
    px32(ctx, ox, oy, vx + 2, by + 11, 2, 3, vestLight);
  }

  // Arms (Black t-shirt short sleeves, warm skin forearms, sleeve leaf patch, black smartwatch)
  const lay = m.leftArmY * 2;
  const ray = m.rightArmY * 2;
  if (m.armsRaised) {
    // Raised arms
    px32(ctx, ox, oy, bx - 6, by - 4, 6, 7, outline);
    px32(ctx, ox, oy, bx - 5, by - 3, 4, 5, tee);
    px32(ctx, ox, oy, bx - 6, by - 11, 6, 7, outline);
    px32(ctx, ox, oy, bx - 5, by - 10, 4, 6, skin);

    px32(ctx, ox, oy, bx + 20, by - 4, 6, 7, outline);
    px32(ctx, ox, oy, bx + 21, by - 3, 4, 5, tee);
    px32(ctx, ox, oy, bx + 22, by - 2, 2, 2, cream);
    px32(ctx, ox, oy, bx + 20, by - 11, 6, 7, outline);
    px32(ctx, ox, oy, bx + 21, by - 10, 4, 6, skin);
    px32(ctx, ox, oy, bx + 20, by - 6, 6, 2, '#111827'); // smartwatch
  } else if (m.clapping) {
    px32(ctx, ox, oy, bx + 2, by + 4, 6, 7, tee);
    px32(ctx, ox, oy, bx + 12, by + 4, 6, 7, tee);
    px32(ctx, ox, oy, bx + 7, by + 5, 6, 5, skin);
    px32(ctx, ox, oy, bx + 8, by + 5, 4, 2, skinLight);
  } else {
    // Left arm (viewer's left)
    px32(ctx, ox, oy, bx - 6, by + 1 + lay, 6, 7, outline);
    px32(ctx, ox, oy, bx - 5, by + 2 + lay, 4, 5, tee);
    px32(ctx, ox, oy, bx - 6, by + 8 + lay, 6, 9, outline);
    px32(ctx, ox, oy, bx - 5, by + 8 + lay, 4, 8, skin);
    px32(ctx, ox, oy, bx - 4, by + 9 + lay, 2, 5, skinLight);
    px32(ctx, ox, oy, bx - 5, by + 14 + lay, 4, 2, skinShade);
    // Right arm (viewer's right) with leaf patch on sleeve & black smartwatch
    px32(ctx, ox, oy, bx + 20, by + 1 + ray, 6, 7, outline);
    px32(ctx, ox, oy, bx + 21, by + 2 + ray, 4, 5, tee);
    px32(ctx, ox, oy, bx + 22, by + 3 + ray, 3, 3, cream);
    px32(ctx, ox, oy, bx + 23, by + 4 + ray, 1, 2, leafGreen);
    px32(ctx, ox, oy, bx + 20, by + 8 + ray, 6, 9, outline);
    px32(ctx, ox, oy, bx + 21, by + 8 + ray, 4, 8, skin);
    px32(ctx, ox, oy, bx + 22, by + 9 + ray, 2, 5, skinLight);
    // Smartwatch on wrist
    px32(ctx, ox, oy, bx + 20, by + 12 + ray, 6, 3, '#111827');
    px32(ctx, ox, oy, bx + 23, by + 12 + ray, 3, 3, '#334155');
  }

  // Head (native 64x64 32-bit precision!)
  const hx = bx + m.headTiltX * 2;
  const hy = by - 19;

  // Neck
  px32(ctx, ox, oy, hx + 7, hy + 17, 6, 3, skinShade);

  // Wavy dark brown hair behind ears
  px32(ctx, ox, oy, hx - 3, hy + 5, 5, 10, outline);
  px32(ctx, ox, oy, hx - 2, hy + 6, 3, 8, hair);
  px32(ctx, ox, oy, hx - 1, hy + 7, 1, 5, hairMid);
  px32(ctx, ox, oy, hx + 18, hy + 5, 5, 11, outline);
  px32(ctx, ox, oy, hx + 19, hy + 6, 3, 9, hair);
  px32(ctx, ox, oy, hx + 20, hy + 8, 2, 3, hairLight);

  // Face silhouette + shading
  px32(ctx, ox, oy, hx, hy + 1, 20, 17, outline);
  px32(ctx, ox, oy, hx + 1, hy + 2, 18, 15, skin);
  px32(ctx, ox, oy, hx + 3, hy + 3, 12, 4, skinLight); // forehead highlight
  px32(ctx, ox, oy, hx + 1, hy + 10, 18, 3, skinShade); // lower cheek shade
  // Ears
  px32(ctx, ox, oy, hx - 1, hy + 9, 2, 3, skin);
  px32(ctx, ox, oy, hx + 19, hy + 9, 2, 3, skin);

  // Full dark brown beard & mustache (rounded sculpted 32-bit contour)
  px32(ctx, ox, oy, hx + 1, hy + 11, 18, 7, beard);
  px32(ctx, ox, oy, hx + 3, hy + 17, 14, 2, beard);
  px32(ctx, ox, oy, hx + 5, hy + 18, 10, 1, outline);
  px32(ctx, ox, oy, hx + 2, hy + 13, 2, 3, beardMid);
  px32(ctx, ox, oy, hx + 16, hy + 13, 2, 3, beardMid);
  px32(ctx, ox, oy, hx + 6, hy + 11, 8, 2, beard); // upper mustache bridge
  px32(ctx, ox, oy, hx + 8, hy + 9, 3, 2, skinShade); // nose bridge

  // Teal cap with curved brim & white teardrop leaf logo
  px32(ctx, ox, oy, hx + 1, hy - 6, 18, 7, outline);
  px32(ctx, ox, oy, hx + 3, hy - 7, 14, 2, outline);
  px32(ctx, ox, oy, hx + 2, hy - 5, 16, 5, capTeal);
  px32(ctx, ox, oy, hx + 4, hy - 6, 12, 2, capMid);
  px32(ctx, ox, oy, hx + 3, hy - 5, 5, 2, capLight);
  // Curved visor brim
  px32(ctx, ox, oy, hx - 2, hy - 1, 22, 3, outline);
  px32(ctx, ox, oy, hx - 1, hy, 20, 2, capDark);
  px32(ctx, ox, oy, hx + 1, hy, 16, 1, capMid);
  // Cap botanical emblem (cream teardrop + green leaf)
  px32(ctx, ox, oy, hx + 8, hy - 5, 4, 4, cream);
  px32(ctx, ox, oy, hx + 9, hy - 6, 2, 1, cream);
  px32(ctx, ox, oy, hx + 9, hy - 4, 2, 3, leafGreen);
  px32(ctx, ox, oy, hx + 9, hy - 4, 1, 1, leafLight);

  // Dark brown bangs under cap
  px32(ctx, ox, oy, hx + 1, hy + 2, 18, 2, hair);
  px32(ctx, ox, oy, hx + 4, hy + 4, 3, 1, hair);
  px32(ctx, ox, oy, hx + 13, hy + 4, 4, 1, hair);

  // Expressive thick eyebrows
  px32(ctx, ox, oy, hx + 3, hy + 5, 5, 1, beard);
  px32(ctx, ox, oy, hx + 12, hy + 5, 5, 1, beard);

  // Eyes (glossy 32-bit anime/pixel style)
  if (m.blink) {
    px32(ctx, ox, oy, hx + 4, hy + 8, 4, 1, outline);
    px32(ctx, ox, oy, hx + 12, hy + 8, 4, 1, outline);
  } else {
    px32(ctx, ox, oy, hx + 4, hy + 7, 4, 3, '#ffffff');
    px32(ctx, ox, oy, hx + 12, hy + 7, 4, 3, '#ffffff');
    px32(ctx, ox, oy, hx + 5, hy + 7, 3, 3, outline);
    px32(ctx, ox, oy, hx + 12, hy + 7, 3, 3, outline);
    px32(ctx, ox, oy, hx + 5, hy + 7, 1, 1, '#ffffff');
    px32(ctx, ox, oy, hx + 12, hy + 7, 1, 1, '#ffffff');
  }

  // Mouth inside beard
  if (m.mouth === 'closed') {
    px32(ctx, ox, oy, hx + 8, hy + 13, 4, 1, skinShade);
  } else if (m.mouth === 'smile') {
    px32(ctx, ox, oy, hx + 7, hy + 13, 6, 1, '#ffffff');
    px32(ctx, ox, oy, hx + 8, hy + 14, 4, 1, '#e16b5a');
  } else if (m.mouth === 'half') {
    px32(ctx, ox, oy, hx + 7, hy + 13, 6, 3, '#7f1d1d');
    px32(ctx, ox, oy, hx + 8, hy + 13, 4, 1, '#ffffff');
  } else {
    px32(ctx, ox, oy, hx + 6, hy + 12, 8, 4, '#691515');
    px32(ctx, ox, oy, hx + 7, hy + 12, 6, 1, '#ffffff');
    px32(ctx, ox, oy, hx + 8, hy + 15, 4, 1, '#fb7185');
  }

  if (m.showMic) {
    px32(ctx, ox, oy, bx + 19, by - 2, 3, 8, '#94a3b8');
    px32(ctx, ox, oy, bx + 17, by - 7, 7, 6, '#e2e8f0');
    px32(ctx, ox, oy, bx + 19, by - 5, 3, 2, '#38bdf8');
  }
  if (m.showInstrument) {
    const strum = frame % 2 === 1 ? -2 : 0;
    px32(ctx, ox, oy, bx - 6, by + 6 + strum, 14, 8, outline);
    px32(ctx, ox, oy, bx - 4, by + 8 + strum, 10, 4, '#22c55e');
    px32(ctx, ox, oy, bx + 8, by + 4 + strum, 16, 4, '#cbd5e1');
    px32(ctx, ox, oy, bx + 22, by + 2 + strum, 4, 6, '#facc15');
  }
  if (m.showSparkles) {
    const spShift = frame % 2 === 0 ? 0 : 2;
    px32(ctx, ox, oy, hx - 5, hy - 3 + spShift, 3, 3, '#facc15');
    px32(ctx, ox, oy, hx + 22, hy - 5 - spShift, 3, 3, '#38bdf8');
    px32(ctx, ox, oy, hx + 9, hy - 10 + spShift, 3, 3, '#4ade80');
  }
}

// ---------------------------------------------------------------------------
// LILI (16-bit — 32x32 logical grid, faithful to attached reference model)
// ---------------------------------------------------------------------------
function drawLili16Frame(
  ctx: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  anim: AnimationCategory,
  frame: number,
) {
  const m = computeHumanMotion(anim, frame);
  const outline = '#141318';
  const hair = '#1c1b22';
  const hairLight = '#383645';
  const skin = '#f7b681';
  const skinShade = '#df9259';
  const blush = '#f08b72';
  const hoodie = '#23222a';
  const hoodieLight = '#393845';
  const whiteTop = '#f5f4f0';
  const apron = '#3e4047';
  const apronDark = '#292b30';
  const blueCloth = '#2294e3';
  const leggings = '#191920';
  const redJewel = '#e02424';
  const sole = '#f1f1ef';

  const shadowShrink = m.bodyY < -3 ? 2 : 0;
  px16(ctx, ox, oy, 10 + shadowShrink, 29, 12 - shadowShrink * 2, 2, 'rgba(0,0,0,0.34)');

  const bx = 11 + m.bodyX;
  const by = 15 + m.bodyY;

  // Black leggings + black sneakers with white soles
  px16(ctx, ox, oy, bx + 1 + m.leftLegX, by + 9, 3, 4, leggings);
  px16(ctx, ox, oy, bx + 6 + m.rightLegX, by + 9, 3, 4, leggings);
  px16(ctx, ox, oy, bx + m.leftLegX, by + 13, 4, 2, '#22242a');
  px16(ctx, ox, oy, bx + m.leftLegX, by + 14, 4, 1, sole);
  px16(ctx, ox, oy, bx + 6 + m.rightLegX, by + 13, 4, 2, '#22242a');
  px16(ctx, ox, oy, bx + 6 + m.rightLegX, by + 14, 4, 1, sole);

  // Torso: Black cropped zip hoodie over white inner tee
  px16(ctx, ox, oy, bx, by, 10, 7, outline);
  px16(ctx, ox, oy, bx + 1, by + 1, 8, 5, hoodie);
  // White V-neck inner shirt + red teardrop pendant necklace
  px16(ctx, ox, oy, bx + 3, by + 1, 4, 2, whiteTop);
  px16(ctx, ox, oy, bx + 4, by, 2, 1, skin);
  px16(ctx, ox, oy, bx + 4, by + 1, 2, 1, redJewel);
  // Silver center zipper line
  px16(ctx, ox, oy, bx + 5, by + 3, 1, 3, '#6b7280');

  // Charcoal utility apron-skirt with silver clasp & bright blue pocket cloths!
  px16(ctx, ox, oy, bx - 1, by + 6, 12, 5, outline);
  px16(ctx, ox, oy, bx, by + 7, 10, 3, apron);
  px16(ctx, ox, oy, bx + 4, by + 7, 2, 1, '#d6d4cc'); // silver center clasp
  // Left & right utility pockets with blue cloths peeking out
  px16(ctx, ox, oy, bx, by + 8, 2, 2, apronDark);
  px16(ctx, ox, oy, bx, by + 7, 2, 1, blueCloth);
  px16(ctx, ox, oy, bx + 8, by + 8, 2, 2, apronDark);
  px16(ctx, ox, oy, bx + 8, by + 7, 2, 1, blueCloth);

  // Arms (black hoodie sleeves)
  if (m.armsRaised) {
    px16(ctx, ox, oy, bx - 3, by - 4, 3, 5, hoodie);
    px16(ctx, ox, oy, bx - 3, by - 5, 3, 2, skin);
    px16(ctx, ox, oy, bx + 10, by - 4, 3, 5, hoodie);
    px16(ctx, ox, oy, bx + 10, by - 5, 3, 2, skin);
  } else if (m.clapping) {
    px16(ctx, ox, oy, bx + 1, by + 2, 3, 4, hoodie);
    px16(ctx, ox, oy, bx + 6, by + 2, 3, 4, hoodie);
    px16(ctx, ox, oy, bx + 3, by + 2, 4, 3, skin);
  } else {
    px16(ctx, ox, oy, bx - 2, by + 1 + m.leftArmY, 2, 5, hoodie);
    px16(ctx, ox, oy, bx - 2, by + 5 + m.leftArmY, 2, 1, skin);
    px16(ctx, ox, oy, bx + 10, by + 1 + m.rightArmY, 2, 5, hoodie);
    px16(ctx, ox, oy, bx + 10, by + 5 + m.rightArmY, 2, 1, skin);
  }

  // Head
  const hx = bx + m.headTiltX;
  const hy = by - 9;

  // Messy black high updo hair silhouette
  px16(ctx, ox, oy, hx + 2, hy - 3, 6, 2, hair);
  px16(ctx, ox, oy, hx + 4, hy - 4, 3, 1, hair);
  px16(ctx, ox, oy, hx, hy - 1, 10, 3, hair);
  px16(ctx, ox, oy, hx + 2, hy - 2, 4, 1, hairLight);

  // Face outline & warm skin
  px16(ctx, ox, oy, hx, hy, 10, 9, outline);
  px16(ctx, ox, oy, hx + 1, hy + 1, 8, 7, skin);
  px16(ctx, ox, oy, hx + 1, hy + 7, 8, 1, skinShade);
  // Cute rosy cheeks
  px16(ctx, ox, oy, hx + 1, hy + 5, 2, 1, blush);
  px16(ctx, ox, oy, hx + 7, hy + 5, 2, 1, blush);

  // Parted side bangs framing face
  px16(ctx, ox, oy, hx, hy, 3, 4, hair);
  px16(ctx, ox, oy, hx + 7, hy, 3, 4, hair);
  px16(ctx, ox, oy, hx - 1, hy + 2, 1, 4, hair);
  px16(ctx, ox, oy, hx + 10, hy + 2, 1, 4, hair);

  // Dangling red & white beaded earrings!
  const earSwing = frame % 2 === 1 ? 1 : 0;
  px16(ctx, ox, oy, hx - 1, hy + 6 + earSwing, 1, 1, redJewel);
  px16(ctx, ox, oy, hx - 1, hy + 7 + earSwing, 1, 1, '#ffffff');
  px16(ctx, ox, oy, hx + 10, hy + 6 + earSwing, 1, 1, redJewel);
  px16(ctx, ox, oy, hx + 10, hy + 7 + earSwing, 1, 1, '#ffffff');

  // Hoodie collar highlight
  px16(ctx, ox, oy, bx + 1, by + 1, 2, 1, hoodieLight);
  px16(ctx, ox, oy, bx + 7, by + 1, 2, 1, hoodieLight);

  // Big expressive eyes
  if (m.blink) {
    px16(ctx, ox, oy, hx + 2, hy + 4, 2, 1, outline);
    px16(ctx, ox, oy, hx + 6, hy + 4, 2, 1, outline);
  } else {
    px16(ctx, ox, oy, hx + 2, hy + 3, 2, 2, outline);
    px16(ctx, ox, oy, hx + 6, hy + 3, 2, 2, outline);
    px16(ctx, ox, oy, hx + 2, hy + 3, 1, 1, '#ffffff');
    px16(ctx, ox, oy, hx + 6, hy + 3, 1, 1, '#ffffff');
  }

  // Mouth (LipSync states!)
  if (m.mouth === 'closed') {
    px16(ctx, ox, oy, hx + 4, hy + 6, 2, 1, '#8c3b28');
  } else if (m.mouth === 'smile') {
    px16(ctx, ox, oy, hx + 3, hy + 6, 4, 1, '#8c3b28');
    px16(ctx, ox, oy, hx + 4, hy + 6, 2, 1, '#c25742');
  } else if (m.mouth === 'half') {
    px16(ctx, ox, oy, hx + 3, hy + 6, 4, 2, '#7f1d1d');
    px16(ctx, ox, oy, hx + 4, hy + 6, 2, 1, '#ffffff');
  } else {
    px16(ctx, ox, oy, hx + 3, hy + 5, 4, 3, '#7f1d1d');
    px16(ctx, ox, oy, hx + 4, hy + 5, 2, 1, '#ffffff');
    px16(ctx, ox, oy, hx + 4, hy + 7, 2, 1, '#fb7185');
  }

  if (m.showMic) {
    px16(ctx, ox, oy, bx + 9, by - 1, 2, 4, '#94a3b8');
    px16(ctx, ox, oy, bx + 8, by - 3, 4, 3, '#e2e8f0');
    px16(ctx, ox, oy, bx + 9, by - 2, 2, 1, '#f43f5e');
  }
  if (m.showInstrument) {
    const strum = frame % 2 === 1 ? -1 : 0;
    px16(ctx, ox, oy, bx - 3, by + 3 + strum, 7, 4, outline);
    px16(ctx, ox, oy, bx - 2, by + 4 + strum, 5, 2, '#38bdf8');
    px16(ctx, ox, oy, bx + 4, by + 2 + strum, 9, 2, '#cbd5e1');
    px16(ctx, ox, oy, bx + 12, by + 1 + strum, 2, 3, '#facc15');
  }
  if (m.showSparkles) {
    const spShift = frame % 2 === 0 ? 0 : 1;
    px16(ctx, ox, oy, hx - 3, hy - 2 + spShift, 2, 2, '#facc15');
    px16(ctx, ox, oy, hx + 11, hy - 3 - spShift, 2, 2, '#f43f5e');
    px16(ctx, ox, oy, hx + 4, hy - 5 + spShift, 2, 2, '#38bdf8');
  }
}

// ---------------------------------------------------------------------------
// LILI (32-bit Hi-Bit — native 64x64 pixel grid scaled 2x to 128x128)
// ---------------------------------------------------------------------------
function drawLili32Frame(
  ctx: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  anim: AnimationCategory,
  frame: number,
) {
  const m = computeHumanMotion(anim, frame);
  const outline = '#141318';
  const hair = '#1c1b22';
  const hairMid = '#2e2c38';
  const hairLight = '#474557';
  const skin = '#f7b681';
  const skinLight = '#ffd1a4';
  const skinShade = '#df9259';
  const blush = '#f08970';
  const hoodie = '#23222a';
  const hoodieMid = '#33323e';
  const hoodieLight = '#474657';
  const whiteTop = '#f5f4f0';
  const apron = '#3e4047';
  const apronLight = '#54565f';
  const apronDark = '#292b30';
  const blueCloth = '#1e88e5';
  const blueLight = '#5bb8ff';
  const leggings = '#191920';
  const leggingsLight = '#2b2b36';
  const redJewel = '#e02424';
  const redLight = '#ff6b6b';
  const sole = '#f1f1ef';

  const sx = m.bodyX * 2;
  const sy = m.bodyY * 2;
  const bx = 22 + sx;
  const by = 30 + sy;

  // Soft 32-bit shadow
  const shShrink = m.bodyY < -3 ? 4 : 0;
  px32(ctx, ox, oy, 20 + shShrink, 59, 24 - shShrink * 2, 2, 'rgba(0,0,0,0.28)');
  px32(ctx, ox, oy, 22 + shShrink, 58, 20 - shShrink * 2, 4, 'rgba(0,0,0,0.22)');

  const llx = m.leftLegX * 2;
  const rlx = m.rightLegX * 2;

  // Black fitted leggings
  px32(ctx, ox, oy, bx + 2 + llx, by + 18, 6, 8, outline);
  px32(ctx, ox, oy, bx + 3 + llx, by + 18, 4, 8, leggings);
  px32(ctx, ox, oy, bx + 4 + llx, by + 19, 1, 6, leggingsLight);

  px32(ctx, ox, oy, bx + 12 + rlx, by + 18, 6, 8, outline);
  px32(ctx, ox, oy, bx + 13 + rlx, by + 18, 4, 8, leggings);
  px32(ctx, ox, oy, bx + 14 + rlx, by + 19, 1, 6, leggingsLight);

  // Black athletic sneakers with crisp white soles
  for (const fx of [bx + 1 + llx, bx + 11 + rlx]) {
    px32(ctx, ox, oy, fx, by + 25, 8, 5, outline);
    px32(ctx, ox, oy, fx + 1, by + 26, 6, 2, '#25272e');
    px32(ctx, ox, oy, fx + 2, by + 26, 2, 1, '#525766');
    px32(ctx, ox, oy, fx + 1, by + 28, 6, 1, sole);
  }

  // Torso: Black cropped zip-up hoodie over white inner tee
  px32(ctx, ox, oy, bx, by, 20, 14, outline);
  px32(ctx, ox, oy, bx + 1, by + 1, 18, 12, hoodie);
  px32(ctx, ox, oy, bx + 2, by + 2, 5, 9, hoodieMid);
  px32(ctx, ox, oy, bx + 13, by + 2, 5, 9, hoodieMid);
  // Hoodie open lapels & collar
  px32(ctx, ox, oy, bx + 3, by + 1, 4, 3, hoodieLight);
  px32(ctx, ox, oy, bx + 13, by + 1, 4, 3, hoodieLight);
  // Neck & white inner shirt
  px32(ctx, ox, oy, bx + 7, by, 6, 3, skin);
  px32(ctx, ox, oy, bx + 7, by + 3, 6, 3, whiteTop);
  // Black cord necklace & bright red teardrop pendant!
  px32(ctx, ox, oy, bx + 7, by + 1, 1, 2, outline);
  px32(ctx, ox, oy, bx + 12, by + 1, 1, 2, outline);
  px32(ctx, ox, oy, bx + 8, by + 2, 4, 1, outline);
  px32(ctx, ox, oy, bx + 9, by + 2, 2, 3, redJewel);
  px32(ctx, ox, oy, bx + 9, by + 2, 1, 1, redLight);
  // Metallic zipper down front of cropped hoodie
  px32(ctx, ox, oy, bx + 9, by + 6, 2, 1, '#cbd5e1');
  px32(ctx, ox, oy, bx + 10, by + 7, 1, 6, '#64748b');

  // Charcoal utility apron-skirt with silver clasp & bright blue pocket cloths
  px32(ctx, ox, oy, bx - 2, by + 12, 24, 9, outline);
  px32(ctx, ox, oy, bx - 1, by + 13, 22, 7, apron);
  px32(ctx, ox, oy, bx + 4, by + 13, 12, 6, apronLight);
  // Center silver clasp
  px32(ctx, ox, oy, bx + 8, by + 14, 4, 2, '#e2e0d8');
  // Left & Right side utility pockets + bright blue cloths peeking out!
  px32(ctx, ox, oy, bx - 1, by + 15, 5, 5, apronDark);
  px32(ctx, ox, oy, bx, by + 13, 4, 3, blueCloth);
  px32(ctx, ox, oy, bx + 1, by + 13, 2, 1, blueLight);
  px32(ctx, ox, oy, bx + 16, by + 15, 5, 5, apronDark);
  px32(ctx, ox, oy, bx + 16, by + 13, 4, 3, blueCloth);
  px32(ctx, ox, oy, bx + 17, by + 13, 2, 1, blueLight);

  // Arms (black cropped hoodie sleeves)
  const lay = m.leftArmY * 2;
  const ray = m.rightArmY * 2;
  if (m.armsRaised) {
    px32(ctx, ox, oy, bx - 5, by - 8, 5, 11, outline);
    px32(ctx, ox, oy, bx - 4, by - 7, 3, 9, hoodie);
    px32(ctx, ox, oy, bx - 4, by - 11, 3, 4, skin);
    px32(ctx, ox, oy, bx + 20, by - 8, 5, 11, outline);
    px32(ctx, ox, oy, bx + 21, by - 7, 3, 9, hoodie);
    px32(ctx, ox, oy, bx + 21, by - 11, 3, 4, skin);
  } else if (m.clapping) {
    px32(ctx, ox, oy, bx + 2, by + 4, 5, 7, hoodie);
    px32(ctx, ox, oy, bx + 13, by + 4, 5, 7, hoodie);
    px32(ctx, ox, oy, bx + 7, by + 5, 6, 5, skin);
  } else {
    px32(ctx, ox, oy, bx - 4, by + 1 + lay, 5, 10, outline);
    px32(ctx, ox, oy, bx - 3, by + 2 + lay, 3, 8, hoodie);
    px32(ctx, ox, oy, bx - 3, by + 10 + lay, 3, 2, skin);
    px32(ctx, ox, oy, bx + 19, by + 1 + ray, 5, 10, outline);
    px32(ctx, ox, oy, bx + 20, by + 2 + ray, 3, 8, hoodie);
    px32(ctx, ox, oy, bx + 20, by + 10 + ray, 3, 2, skin);
  }

  // Head
  const hx = bx + m.headTiltX * 2;
  const hy = by - 19;

  // Messy black updo/bun on top + wispy hair strands
  px32(ctx, ox, oy, hx + 4, hy - 7, 12, 5, outline);
  px32(ctx, ox, oy, hx + 7, hy - 9, 6, 3, hair);
  px32(ctx, ox, oy, hx + 5, hy - 6, 10, 4, hair);
  px32(ctx, ox, oy, hx + 7, hy - 6, 4, 2, hairLight);

  // Face silhouette + warm 32-bit shading
  px32(ctx, ox, oy, hx, hy, 20, 18, outline);
  px32(ctx, ox, oy, hx + 1, hy + 1, 18, 16, skin);
  px32(ctx, ox, oy, hx + 4, hy + 2, 12, 4, skinLight);
  px32(ctx, ox, oy, hx + 2, hy + 15, 16, 2, skinShade);
  // Warm rosy blush
  px32(ctx, ox, oy, hx + 2, hy + 11, 4, 2, blush);
  px32(ctx, ox, oy, hx + 14, hy + 11, 4, 2, blush);

  // Parted black bangs & face-framing side strands
  px32(ctx, ox, oy, hx - 1, hy - 2, 22, 4, hair);
  px32(ctx, ox, oy, hx + 9, hy - 1, 2, 2, skinLight); // center hair part
  px32(ctx, ox, oy, hx - 2, hy + 1, 4, 11, hair);
  px32(ctx, ox, oy, hx + 18, hy + 1, 4, 11, hair);
  px32(ctx, ox, oy, hx + 1, hy + 1, 4, 5, hair);
  px32(ctx, ox, oy, hx + 15, hy + 1, 4, 5, hair);
  px32(ctx, ox, oy, hx - 1, hy + 2, 2, 5, hairMid);
  px32(ctx, ox, oy, hx + 19, hy + 2, 2, 5, hairMid);

  // Red & white dangling beaded earrings!
  const earSwing = frame % 2 === 1 ? 1 : 0;
  for (const ex of [hx - 2, hx + 20]) {
    px32(ctx, ox, oy, ex, hy + 12 + earSwing, 2, 2, redJewel);
    px32(ctx, ox, oy, ex, hy + 14 + earSwing, 2, 1, '#ffffff');
    px32(ctx, ox, oy, ex, hy + 15 + earSwing, 2, 2, redJewel);
  }

  // Eyebrows
  px32(ctx, ox, oy, hx + 3, hy + 6, 5, 1, hair);
  px32(ctx, ox, oy, hx + 12, hy + 6, 5, 1, hair);

  // Large sparkling 32-bit eyes
  if (m.blink) {
    px32(ctx, ox, oy, hx + 4, hy + 9, 4, 1, outline);
    px32(ctx, ox, oy, hx + 12, hy + 9, 4, 1, outline);
  } else {
    px32(ctx, ox, oy, hx + 3, hy + 8, 5, 3, '#ffffff');
    px32(ctx, ox, oy, hx + 12, hy + 8, 5, 3, '#ffffff');
    px32(ctx, ox, oy, hx + 4, hy + 8, 3, 3, '#2c1810');
    px32(ctx, ox, oy, hx + 13, hy + 8, 3, 3, '#2c1810');
    px32(ctx, ox, oy, hx + 4, hy + 8, 1, 1, '#ffffff');
    px32(ctx, ox, oy, hx + 13, hy + 8, 1, 1, '#ffffff');
    // Subtle winged lash
    px32(ctx, ox, oy, hx + 2, hy + 8, 1, 1, outline);
    px32(ctx, ox, oy, hx + 17, hy + 8, 1, 1, outline);
  }

  // Cute mouth (LipSync states)
  if (m.mouth === 'closed') {
    px32(ctx, ox, oy, hx + 8, hy + 13, 4, 1, '#9c432d');
  } else if (m.mouth === 'smile') {
    px32(ctx, ox, oy, hx + 7, hy + 13, 6, 1, '#9c432d');
    px32(ctx, ox, oy, hx + 8, hy + 14, 4, 1, '#c95e49');
  } else if (m.mouth === 'half') {
    px32(ctx, ox, oy, hx + 7, hy + 12, 6, 3, '#7f1d1d');
    px32(ctx, ox, oy, hx + 8, hy + 12, 4, 1, '#ffffff');
  } else {
    px32(ctx, ox, oy, hx + 6, hy + 12, 8, 4, '#7f1d1d');
    px32(ctx, ox, oy, hx + 7, hy + 12, 6, 1, '#ffffff');
    px32(ctx, ox, oy, hx + 8, hy + 15, 4, 1, '#fb7185');
  }

  if (m.showMic) {
    px32(ctx, ox, oy, bx + 19, by - 2, 3, 8, '#94a3b8');
    px32(ctx, ox, oy, bx + 17, by - 7, 7, 6, '#e2e8f0');
    px32(ctx, ox, oy, bx + 19, by - 5, 3, 2, '#f43f5e');
  }
  if (m.showInstrument) {
    const strum = frame % 2 === 1 ? -2 : 0;
    px32(ctx, ox, oy, bx - 6, by + 6 + strum, 14, 8, outline);
    px32(ctx, ox, oy, bx - 4, by + 8 + strum, 10, 4, '#38bdf8');
    px32(ctx, ox, oy, bx + 8, by + 4 + strum, 16, 4, '#cbd5e1');
    px32(ctx, ox, oy, bx + 22, by + 2 + strum, 4, 6, '#facc15');
  }
  if (m.showSparkles) {
    const spShift = frame % 2 === 0 ? 0 : 2;
    px32(ctx, ox, oy, hx - 5, hy - 3 + spShift, 3, 3, '#facc15');
    px32(ctx, ox, oy, hx + 22, hy - 5 - spShift, 3, 3, '#f43f5e');
    px32(ctx, ox, oy, hx + 9, hy - 10 + spShift, 3, 3, '#38bdf8');
  }
}

// ---------------------------------------------------------------------------
// DUKE THE CAT (16-bit & 32-bit Hi-Bit)
// ---------------------------------------------------------------------------
function drawDukeCatFrame(
  ctx: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  anim: AnimationCategory,
  frame: number,
  is32Bit: boolean,
) {
  const outline = '#111827';
  const fur = '#f59e0b';
  const furMid = '#fbbf24';
  const furLight = '#fde68a';
  const furStripe = '#b45309';
  const belly = '#fffbeb';
  const collar = '#22c55e';
  const collarDark = '#15803d';
  const nose = '#fb7185';

  let bodyY = 0;
  let bodyX = 0;
  const tailDir = frame % 2 === 0 ? -1 : 1;
  let pawsUp = false;
  let mouth: 'closed' | 'half' | 'open' | 'smile' = 'closed';
  let blink = false;
  let sparkles = false;
  let showSynth = false;
  let stepOffset = 0;

  switch (anim) {
    case 'IDLE':
      bodyY = frame === 1 || frame === 2 ? -1 : 0;
      blink = frame === 3;
      break;
    case 'SINGING':
      bodyY = frame === 2 ? -1 : 0;
      mouth = frame === 0 ? 'closed' : frame === 2 ? 'open' : 'half';
      break;
    case 'DANCING':
      bodyX = frame === 0 ? -2 : frame === 2 ? 2 : 0;
      bodyY = frame % 2 === 1 ? -2 : 0;
      pawsUp = frame % 2 === 1;
      mouth = 'smile';
      break;
    case 'HAPPY':
      bodyY = frame % 2 === 1 ? -2 : 0;
      mouth = 'smile';
      sparkles = frame % 2 === 1;
      break;
    case 'JUMP':
      bodyY = frame === 0 ? 1 : frame === 1 ? -5 : frame === 2 ? -7 : -1;
      pawsUp = frame === 1 || frame === 2;
      mouth = frame === 1 || frame === 2 ? 'open' : 'smile';
      break;
    case 'CLAP':
      bodyY = frame % 2 === 1 ? -1 : 0;
      pawsUp = frame === 1 || frame === 3;
      sparkles = pawsUp;
      mouth = 'smile';
      break;
    case 'CELEBRATION':
      bodyY = frame % 2 === 0 ? -3 : -1;
      pawsUp = true;
      mouth = 'open';
      sparkles = true;
      break;
    case 'WALK':
      bodyY = frame % 2 === 1 ? -1 : 0;
      stepOffset = frame === 0 ? -1 : frame === 2 ? 1 : 0;
      break;
    case 'INSTRUMENT':
      bodyY = frame % 2 === 1 ? -1 : 0;
      showSynth = true;
      mouth = frame === 2 ? 'open' : 'smile';
      break;
  }

  // Unified drawing helper: 16-bit draws 1x on 32x32, 32-bit draws 2x base + hi-bit shading passes
  const d = (x: number, y: number, w: number, h: number, color: string) => {
    if (is32Bit) {
      px32(ctx, ox, oy, x * 2, y * 2, w * 2, h * 2, color);
    } else {
      px16(ctx, ox, oy, x, y, w, h, color);
    }
  };

  d(9, 29, 14, 2, 'rgba(0,0,0,0.34)');
  const cx = 10 + bodyX;
  const cy = 17 + bodyY;

  // Tail
  d(cx + 11, cy + 3, 3, 2, fur);
  d(cx + 13, cy + 1 + tailDir, 2, 4, fur);
  d(cx + 13, cy + tailDir, 2, 2, furLight);

  // Body
  d(cx + 1, cy, 10, 10, outline);
  d(cx + 2, cy + 1, 8, 8, fur);
  if (is32Bit) {
    px32(ctx, ox, oy, (cx + 2) * 2, (cy + 1) * 2, 16, 4, furMid);
    px32(ctx, ox, oy, (cx + 3) * 2, (cy + 8) * 2, 12, 2, furStripe);
  }
  d(cx + 4, cy + 3, 4, 6, belly);
  d(cx + 2, cy + 3, 2, 1, furStripe);
  d(cx + 8, cy + 3, 2, 1, furStripe);

  // Collar + golden bell
  d(cx + 2, cy + 1, 8, 2, collar);
  if (is32Bit) {
    px32(ctx, ox, oy, (cx + 2) * 2, (cy + 2) * 2 + 1, 16, 1, collarDark);
  }
  d(cx + 5, cy + 2, 2, 2, '#facc15');
  if (is32Bit) {
    px32(ctx, ox, oy, (cx + 5) * 2 + 1, (cy + 2) * 2 + 1, 1, 1, '#fef9c3');
  }

  // Paws
  if (pawsUp) {
    d(cx - 1, cy - 1, 3, 3, furLight);
    d(cx + 10, cy - 1, 3, 3, furLight);
  } else {
    d(cx + 2 + stepOffset, cy + 9, 3, 3, furLight);
    d(cx + 7 - stepOffset, cy + 9, 3, 3, furLight);
  }

  // Head + Ears
  const hx = cx;
  const hy = cy - 8;
  d(hx + 1, hy - 3, 3, 3, outline);
  d(hx + 2, hy - 2, 2, 2, nose);
  d(hx + 8, hy - 3, 3, 3, outline);
  d(hx + 8, hy - 2, 2, 2, nose);

  d(hx, hy, 12, 9, outline);
  d(hx + 1, hy + 1, 10, 7, fur);
  if (is32Bit) {
    px32(ctx, ox, oy, (hx + 2) * 2, (hy + 1) * 2, 16, 3, furMid);
    px32(ctx, ox, oy, (hx + 2) * 2, (hy + 6) * 2, 16, 2, furLight);
  }
  d(hx + 3, hy + 5, 6, 3, belly);
  d(hx + 5, hy + 1, 2, 2, furStripe);

  // Whiskers
  d(hx - 2, hy + 5, 2, 1, '#e2e8f0');
  d(hx + 12, hy + 5, 2, 1, '#e2e8f0');
  if (is32Bit) {
    px32(ctx, ox, oy, (hx - 2) * 2, (hy + 6) * 2 + 1, 4, 1, '#cbd5e1');
    px32(ctx, ox, oy, (hx + 12) * 2, (hy + 6) * 2 + 1, 4, 1, '#cbd5e1');
  }

  // Eyes
  if (blink) {
    d(hx + 3, hy + 4, 2, 1, outline);
    d(hx + 7, hy + 4, 2, 1, outline);
  } else {
    d(hx + 3, hy + 3, 2, 2, '#10b981');
    d(hx + 7, hy + 3, 2, 2, '#10b981');
    d(hx + 4, hy + 3, 1, 2, outline);
    d(hx + 8, hy + 3, 1, 2, outline);
    if (is32Bit) {
      px32(ctx, ox, oy, (hx + 3) * 2 + 1, (hy + 3) * 2 + 1, 1, 1, '#ffffff');
      px32(ctx, ox, oy, (hx + 7) * 2 + 1, (hy + 3) * 2 + 1, 1, 1, '#ffffff');
    }
  }

  d(hx + 5, hy + 5, 2, 1, nose);

  if (mouth === 'closed') {
    d(hx + 5, hy + 6, 2, 1, outline);
  } else if (mouth === 'smile') {
    d(hx + 4, hy + 6, 4, 1, outline);
  } else if (mouth === 'half') {
    d(hx + 4, hy + 6, 4, 2, '#991b1b');
  } else {
    d(hx + 4, hy + 6, 4, 3, '#7f1d1d');
    d(hx + 5, hy + 7, 2, 1, nose);
  }

  if (showSynth) {
    d(cx - 2, cy + 5, 16, 4, '#1e293b');
    d(cx - 1, cy + 6, 14, 2, '#f8fafc');
    d(cx + 1, cy + 6, 1, 1, '#0f172a');
    d(cx + 4, cy + 6, 1, 1, '#0f172a');
    d(cx + 7, cy + 6, 1, 1, '#0f172a');
    d(cx + 10, cy + 6, 1, 1, '#0f172a');
  }
  if (sparkles) {
    d(hx - 2, hy - 3, 2, 2, '#facc15');
    d(hx + 12, hy - 2, 2, 2, '#38bdf8');
  }
}

// ---------------------------------------------------------------------------
// LAS LILIS LOGO CHARACTER (16-bit quantized & 32-bit crisp HD)
// ---------------------------------------------------------------------------
function drawFallbackLasLilisBadge(
  ctx: CanvasRenderingContext2D,
  size: number,
) {
  const cx = size / 2;
  const cy = size / 2;
  const r = size * 0.44;
  ctx.fillStyle = '#faf9e8';
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = Math.max(2, size * 0.03);
  ctx.strokeStyle = '#0e2824';
  ctx.stroke();

  // Botanical accent dots around rim
  ctx.fillStyle = '#4e9172';
  ctx.fillRect(cx - r * 0.62, cy + r * 0.28, r * 0.3, r * 0.36);
  ctx.fillStyle = '#f28729';
  ctx.fillRect(cx - r * 0.14, cy - r * 0.68, r * 0.28, r * 0.34);
  ctx.fillStyle = '#eb5449';
  ctx.fillRect(cx + r * 0.42, cy - r * 0.12, r * 0.28, r * 0.34);
  ctx.fillStyle = '#8b5ea3';
  ctx.fillRect(cx - r * 0.72, cy - r * 0.35, r * 0.22, r * 0.36);

  ctx.fillStyle = '#0e2824';
  ctx.font = `bold ${Math.round(size * 0.16)}px monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('LAS LILIS', cx, cy);
}

function buildLogoSourceSprite(is32Bit: boolean): HTMLCanvasElement {
  const targetRes = is32Bit ? 116 : 44;
  const c = document.createElement('canvas');
  c.width = targetRes;
  c.height = targetRes;
  const ctx = c.getContext('2d')!;

  if (loadedLogoImage && loadedLogoImage.complete && loadedLogoImage.naturalWidth > 0) {
    ctx.imageSmoothingEnabled = is32Bit;
    ctx.imageSmoothingQuality = is32Bit ? 'high' : 'low';
    ctx.drawImage(loadedLogoImage, 0, 0, targetRes, targetRes);
  } else {
    drawFallbackLasLilisBadge(ctx, targetRes);
  }
  return c;
}

function drawLasLilisLogoFrame(
  ctx: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  frameSize: number,
  anim: AnimationCategory,
  frame: number,
  logoSprite: HTMLCanvasElement,
  is32Bit: boolean,
) {
  let dy = 0;
  let dx = 0;
  let scale = 0.84;
  let rotDeg = 0;
  let showSparkles = false;
  let glowColor: string | null = null;

  switch (anim) {
    case 'IDLE':
      dy = frame === 1 || frame === 2 ? -2 : 0;
      scale = frame === 2 ? 0.86 : 0.84;
      break;
    case 'SINGING':
      scale = frame === 0 ? 0.82 : frame === 2 ? 0.92 : 0.87;
      glowColor = frame === 2 ? 'rgba(74, 222, 128, 0.45)' : 'rgba(56, 189, 248, 0.25)';
      break;
    case 'DANCING':
      dx = frame === 0 ? -3 : frame === 2 ? 3 : 0;
      dy = frame % 2 === 1 ? -3 : 0;
      rotDeg = frame === 0 ? -6 : frame === 2 ? 6 : 0;
      scale = 0.86;
      break;
    case 'HAPPY':
      dy = frame % 2 === 1 ? -3 : 0;
      scale = frame % 2 === 1 ? 0.9 : 0.84;
      showSparkles = frame % 2 === 1;
      break;
    case 'JUMP':
      dy = frame === 0 ? 2 : frame === 1 ? -6 : frame === 2 ? -9 : -2;
      scale = frame === 0 ? 0.8 : 0.88;
      break;
    case 'CLAP':
      scale = frame === 1 || frame === 3 ? 0.93 : 0.82;
      showSparkles = frame === 1 || frame === 3;
      glowColor = frame === 1 || frame === 3 ? 'rgba(250, 204, 21, 0.4)' : null;
      break;
    case 'CELEBRATION':
      dy = frame % 2 === 0 ? -4 : -1;
      rotDeg = frame === 1 ? -5 : frame === 3 ? 5 : 0;
      scale = frame % 2 === 0 ? 0.91 : 0.86;
      showSparkles = true;
      glowColor = 'rgba(250, 204, 21, 0.35)';
      break;
    case 'WALK':
      dx = frame === 0 ? -3 : frame === 2 ? 3 : 0;
      dy = frame % 2 === 1 ? -2 : 0;
      break;
    case 'INSTRUMENT':
      scale = frame % 2 === 1 ? 0.9 : 0.84;
      rotDeg = frame % 2 === 1 ? 4 : -4;
      glowColor = 'rgba(56, 189, 248, 0.35)';
      showSparkles = true;
      break;
  }

  const unit = frameSize / 64;
  const cx = ox + frameSize / 2 + dx * unit;
  const cy = oy + frameSize / 2 + dy * unit;
  const drawSize = Math.round(frameSize * scale);

  ctx.save();
  // Clip strictly inside the cell so neighbors never bleed
  ctx.beginPath();
  ctx.rect(ox, oy, frameSize, frameSize);
  ctx.clip();

  if (glowColor) {
    ctx.fillStyle = glowColor;
    ctx.beginPath();
    ctx.arc(cx, cy, drawSize * 0.51, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.translate(cx, cy);
  if (rotDeg !== 0) {
    ctx.rotate((rotDeg * Math.PI) / 180);
  }
  ctx.imageSmoothingEnabled = is32Bit;
  ctx.drawImage(logoSprite, -drawSize / 2, -drawSize / 2, drawSize, drawSize);
  ctx.restore();

  if (showSparkles) {
    const sp = Math.max(2, Math.round(3 * unit));
    const shift = (frame % 2) * sp;
    ctx.fillStyle = '#facc15';
    ctx.fillRect(ox + Math.round(6 * unit), oy + Math.round(6 * unit) + shift, sp, sp);
    ctx.fillStyle = '#4ade80';
    ctx.fillRect(ox + frameSize - Math.round(10 * unit), oy + Math.round(8 * unit) - shift, sp, sp);
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(ox + Math.round(8 * unit), oy + frameSize - Math.round(11 * unit), sp, sp);
  }
}

// ---------------------------------------------------------------------------
// HD (Alta Calidad, Non-Pixel-Art) Cutout Extraction & Smooth Animation Engine
// ---------------------------------------------------------------------------

function buildCleanHdCutoutCanvas(
  cacheKey: string,
  img: HTMLImageElement,
  targetSize: number,
  stripBackdrop: boolean,
): HTMLCanvasElement {
  const existing = hdCutoutCache.get(cacheKey);
  if (existing) return existing;

  const c = document.createElement('canvas');
  c.width = targetSize;
  c.height = targetSize;
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  ctx.clearRect(0, 0, targetSize, targetSize);

  const natW = Math.max(1, img.naturalWidth || img.width);
  const natH = Math.max(1, img.naturalHeight || img.height);
  const pad = Math.round(targetSize * 0.04);
  const maxBox = targetSize - pad * 2;
  const scale = Math.min(maxBox / natW, maxBox / natH);
  const drawW = Math.round(natW * scale);
  const drawH = Math.round(natH * scale);
  const dx = Math.round((targetSize - drawW) / 2);
  const dy = Math.round((targetSize - drawH) / 2);

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, dx, dy, drawW, drawH);

  if (stripBackdrop) {
    try {
      const imageData = ctx.getImageData(0, 0, targetSize, targetSize);
      const data = imageData.data;
      const w = targetSize;
      const h = targetSize;

      // Sample corners of the drawn region to check if backdrop is opaque light cream/white
      const sampleCoords: Array<[number, number]> = [
        [Math.max(0, dx + 2), Math.max(0, dy + 2)],
        [Math.min(w - 1, dx + drawW - 3), Math.max(0, dy + 2)],
        [Math.max(0, dx + 2), Math.min(h - 1, dy + drawH - 3)],
        [Math.min(w - 1, dx + drawW - 3), Math.min(h - 1, dy + drawH - 3)],
      ];

      let opaqueCorners = 0;
      let sumR = 0;
      let sumG = 0;
      let sumB = 0;
      for (const [sx, sy] of sampleCoords) {
        const idx = (sy * w + sx) * 4;
        if (data[idx + 3] > 200) {
          opaqueCorners += 1;
          sumR += data[idx];
          sumG += data[idx + 1];
          sumB += data[idx + 2];
        }
      }

      if (opaqueCorners >= 3) {
        const bgR = sumR / opaqueCorners;
        const bgG = sumG / opaqueCorners;
        const bgB = sumB / opaqueCorners;

        // BFS flood-fill from image border removing uniform light background
        const visited = new Uint8Array(w * h);
        const erased = new Uint8Array(w * h);
        const queue = new Int32Array(w * h);
        let qHead = 0;
        let qTail = 0;

        const isBgPixel = (pIdx: number): boolean => {
          const i4 = pIdx * 4;
          const a = data[i4 + 3];
          if (a < 15) return true;
          const dr = data[i4] - bgR;
          const dg = data[i4 + 1] - bgG;
          const db = data[i4 + 2] - bgB;
          const distSq = dr * dr + dg * dg + db * db;
          // Standard cream/white backdrop tolerance (46^2 = 2116)
          if (distSq <= 2116) return true;
          // Also erase soft warm-beige floor shadow ellipse under shoes (which also opens leg gaps to BFS)
          const y = Math.floor(pIdx / w);
          const r = data[i4];
          const g = data[i4 + 1];
          const b = data[i4 + 2];
          if (
            y > dy + drawH * 0.88 &&
            r > 165 &&
            g > 140 &&
            b > 125 &&
            Math.abs(r - b) < 58 &&
            distSq <= 15500
          ) {
            return true;
          }
          return false;
        };

        const enqueue = (pIdx: number) => {
          if (visited[pIdx]) return;
          visited[pIdx] = 1;
          if (isBgPixel(pIdx)) {
            erased[pIdx] = 1;
            queue[qTail++] = pIdx;
          }
        };

        for (let x = 0; x < w; x += 1) {
          enqueue(x);
          enqueue((h - 1) * w + x);
        }
        for (let y = 1; y < h - 1; y += 1) {
          enqueue(y * w);
          enqueue(y * w + (w - 1));
        }

        while (qHead < qTail) {
          const cur = queue[qHead++];
          const cx = cur % w;
          const cy = Math.floor(cur / w);
          if (cx > 0) enqueue(cur - 1);
          if (cx < w - 1) enqueue(cur + 1);
          if (cy > 0) enqueue(cur - w);
          if (cy < h - 1) enqueue(cur + w);
        }

        for (let p = 0; p < w * h; p += 1) {
          if (erased[p]) {
            data[p * 4 + 3] = 0;
          }
        }

        // Soft 1-pixel edge de-fringe for clean anti-aliased outlines
        for (let y = 1; y < h - 1; y += 1) {
          for (let x = 1; x < w - 1; x += 1) {
            const p = y * w + x;
            if (erased[p]) continue;
            if (erased[p - 1] || erased[p + 1] || erased[p - w] || erased[p + w]) {
              const i4 = p * 4;
              const dr = data[i4] - bgR;
              const dg = data[i4 + 1] - bgG;
              const db = data[i4 + 2] - bgB;
              const dist = Math.sqrt(dr * dr + dg * dg + db * db);
              if (dist < 95) {
                data[i4 + 3] = Math.round(data[i4 + 3] * Math.max(0.15, (dist - 30) / 65));
              }
            }
          }
        }

        ctx.putImageData(imageData, 0, 0);
      }
    } catch {
      // Security or headless fallback — keep original image
    }
  }

  hdCutoutCache.set(cacheKey, c);
  return c;
}

function drawHdCharacterFrame(
  ctx: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  frameSize: number,
  anim: AnimationCategory,
  frame: number,
  cutout: HTMLCanvasElement,
  isLogo: boolean,
) {
  let dx = 0;
  let dy = 0;
  let scaleX = 0.88;
  let scaleY = 0.88;
  let rotDeg = 0;
  let showNotes = false;
  let showSparkles = false;
  let glowColor: string | null = null;

  switch (anim) {
    case 'IDLE':
      dy = frame === 1 || frame === 2 ? -2.5 : 0;
      scaleY = frame === 1 || frame === 2 ? 0.895 : 0.88;
      scaleX = frame === 1 || frame === 2 ? 0.872 : 0.88;
      break;
    case 'SINGING':
      dy = frame === 1 ? -3 : frame === 2 ? -5 : frame === 3 ? -2 : 0;
      scaleY = frame === 2 ? 0.92 : frame === 1 ? 0.9 : 0.875;
      scaleX = frame === 2 ? 0.865 : 0.885;
      rotDeg = frame === 1 ? -2.2 : frame === 2 ? 2.2 : 0;
      showNotes = frame === 1 || frame === 2;
      if (isLogo) {
        glowColor = frame === 2 ? 'rgba(74, 222, 128, 0.36)' : 'rgba(56, 189, 248, 0.22)';
      }
      break;
    case 'DANCING':
      dx = frame === 0 ? -6 : frame === 2 ? 6 : 0;
      dy = frame % 2 === 1 ? -7 : 0;
      rotDeg = frame === 0 ? -5.5 : frame === 2 ? 5.5 : 0;
      scaleX = frame % 2 === 1 ? 0.85 : 0.91;
      scaleY = frame % 2 === 1 ? 0.92 : 0.86;
      break;
    case 'HAPPY':
      dy = frame % 2 === 1 ? -7 : 0;
      scaleY = frame % 2 === 1 ? 0.92 : 0.87;
      scaleX = frame % 2 === 1 ? 0.87 : 0.9;
      rotDeg = frame === 1 ? -3 : frame === 3 ? 3 : 0;
      showSparkles = frame % 2 === 1;
      break;
    case 'JUMP':
      dy = frame === 0 ? 5 : frame === 1 ? -14 : frame === 2 ? -20 : -4;
      scaleX = frame === 0 ? 0.94 : frame === 1 || frame === 2 ? 0.84 : 0.89;
      scaleY = frame === 0 ? 0.82 : frame === 1 || frame === 2 ? 0.94 : 0.88;
      break;
    case 'CLAP':
      dy = frame % 2 === 1 ? -4 : 0;
      scaleX = frame % 2 === 1 ? 0.92 : 0.86;
      scaleY = frame % 2 === 1 ? 0.91 : 0.87;
      showSparkles = frame % 2 === 1;
      glowColor = frame % 2 === 1 ? 'rgba(250, 204, 21, 0.28)' : null;
      break;
    case 'CELEBRATION':
      dy = frame % 2 === 0 ? -9 : -2;
      rotDeg = frame === 1 ? -5 : frame === 3 ? 5 : 0;
      scaleX = frame % 2 === 0 ? 0.91 : 0.87;
      scaleY = frame % 2 === 0 ? 0.93 : 0.87;
      showSparkles = true;
      glowColor = 'rgba(250, 204, 21, 0.26)';
      break;
    case 'WALK':
      dx = frame === 0 ? -5 : frame === 2 ? 5 : 0;
      dy = frame % 2 === 1 ? -4 : 0;
      rotDeg = frame === 0 ? -3 : frame === 2 ? 3 : 0;
      break;
    case 'INSTRUMENT':
      dy = frame % 2 === 1 ? -4 : 0;
      rotDeg = frame % 2 === 1 ? 4 : -4;
      scaleX = 0.89;
      scaleY = frame % 2 === 1 ? 0.91 : 0.87;
      showNotes = true;
      glowColor = 'rgba(56, 189, 248, 0.24)';
      break;
  }

  const unit = frameSize / 256;
  const cx = ox + frameSize / 2 + dx * unit;
  // Anchor characters near feet (or centered for circular logo)
  const anchorY = isLogo ? oy + frameSize / 2 + dy * unit : oy + frameSize * 0.52 + dy * unit;
  const drawW = frameSize * scaleX;
  const drawH = frameSize * scaleY;

  ctx.save();
  ctx.beginPath();
  ctx.rect(ox, oy, frameSize, frameSize);
  ctx.clip();

  if (glowColor) {
    const grad = ctx.createRadialGradient(cx, anchorY, drawW * 0.1, cx, anchorY, drawW * 0.52);
    grad.addColorStop(0, glowColor);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, anchorY, drawW * 0.52, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.translate(cx, anchorY);
  if (rotDeg !== 0) {
    ctx.rotate((rotDeg * Math.PI) / 180);
  }
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(cutout, -drawW / 2, -drawH / 2, drawW, drawH);
  ctx.restore();

  if (showNotes) {
    ctx.save();
    ctx.font = `bold ${Math.round(22 * unit)}px sans-serif`;
    ctx.fillStyle = '#38bdf8';
    ctx.shadowColor = 'rgba(15, 23, 42, 0.85)';
    ctx.shadowBlur = 4;
    ctx.fillText('♪', ox + frameSize - Math.round(38 * unit), oy + Math.round((44 - frame * 6) * unit));
    ctx.fillStyle = '#facc15';
    ctx.fillText('♫', ox + Math.round(18 * unit), oy + Math.round((56 - (frame % 2) * 8) * unit));
    ctx.restore();
  }

  if (showSparkles) {
    ctx.save();
    const drawStar = (sx: number, sy: number, r: number, color: string) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(sx, sy - r);
      ctx.quadraticCurveTo(sx, sy, sx + r, sy);
      ctx.quadraticCurveTo(sx, sy, sx, sy + r);
      ctx.quadraticCurveTo(sx, sy, sx - r, sy);
      ctx.quadraticCurveTo(sx, sy, sx, sy - r);
      ctx.fill();
    };
    const shift = (frame % 2) * 8 * unit;
    drawStar(ox + 28 * unit, oy + 32 * unit + shift, 10 * unit, '#facc15');
    drawStar(ox + frameSize - 30 * unit, oy + 42 * unit - shift, 9 * unit, '#4ade80');
    drawStar(ox + 34 * unit, oy + frameSize - 42 * unit, 8 * unit, '#38bdf8');
    ctx.restore();
  }
}

// ---------------------------------------------------------------------------
// Sheet Synthesis & Async External HD / Logo Hydration
// ---------------------------------------------------------------------------

function getHdSourceUrlForId(id: DemoCharacterId): string | null {
  switch (id) {
    case 'demo_marcelo_hd':
      return MARCELO_HD_URL;
    case 'demo_lili_hd':
      return LILI_HD_URL;
    case 'demo_duke_hd':
      return DUKE_HD_URL;
    case 'demo_las_lilis_hd':
      return LAS_LILIS_LOGO_URL;
    default:
      return null;
  }
}

function buildDemoSpritesheetAsset(id: DemoCharacterId): GeneratedDemoAsset | null {
  if (typeof document === 'undefined') return null;

  const isHd = id.endsWith('_hd');
  const is32Bit = id.endsWith('_32bit');
  const frameSize = isHd
    ? DEMO_FRAME_SIZE_HD
    : is32Bit
      ? DEMO_FRAME_SIZE_32BIT
      : DEMO_FRAME_SIZE;

  const sheetCanvas = document.createElement('canvas');
  sheetCanvas.width = frameSize * DEMO_COLUMNS;
  sheetCanvas.height = frameSize * DEMO_ROWS;
  const ctx = sheetCanvas.getContext('2d');
  if (!ctx) return null;

  ctx.imageSmoothingEnabled = isHd;
  if (isHd) ctx.imageSmoothingQuality = 'high';
  ctx.clearRect(0, 0, sheetCanvas.width, sheetCanvas.height);

  if (isHd) {
    const srcUrl = getHdSourceUrlForId(id);
    const loadedImg = srcUrl ? loadedHdImages.get(srcUrl) ?? (id === 'demo_las_lilis_hd' ? loadedLogoImage : null) : null;
    const isLogo = id === 'demo_las_lilis_hd';

    if (loadedImg && loadedImg.complete && loadedImg.naturalWidth > 0) {
      const cutout = buildCleanHdCutoutCanvas(
        `${id}_cutout_${frameSize}`,
        loadedImg,
        frameSize,
        !isLogo,
      );
      DEMO_ANIMATION_ROW_ORDER.forEach((anim, rowIdx) => {
        for (let col = 0; col < DEMO_COLUMNS; col += 1) {
          drawHdCharacterFrame(
            ctx,
            col * frameSize,
            rowIdx * frameSize,
            frameSize,
            anim,
            col,
            cutout,
            isLogo,
          );
        }
      });

      const thumbCanvas = document.createElement('canvas');
      thumbCanvas.width = 128;
      thumbCanvas.height = 128;
      const tctx = thumbCanvas.getContext('2d');
      let thumbnailDataUrl = srcUrl ?? '';
      if (tctx) {
        tctx.imageSmoothingEnabled = true;
        tctx.imageSmoothingQuality = 'high';
        tctx.drawImage(cutout, 0, 0, 128, 128);
        thumbnailDataUrl = thumbCanvas.toDataURL('image/png');
      }
      return { sheetCanvas, thumbnailDataUrl };
    }

    // Lightweight placeholder until async HD image finishes loading (milliseconds)
    const fallbackCutout = document.createElement('canvas');
    fallbackCutout.width = frameSize;
    fallbackCutout.height = frameSize;
    const fctx = fallbackCutout.getContext('2d')!;
    if (isLogo) {
      drawFallbackLasLilisBadge(fctx, frameSize);
    } else {
      fctx.fillStyle = '#1e293b';
      fctx.beginPath();
      fctx.arc(frameSize / 2, frameSize / 2, frameSize * 0.35, 0, Math.PI * 2);
      fctx.fill();
    }
    DEMO_ANIMATION_ROW_ORDER.forEach((anim, rowIdx) => {
      for (let col = 0; col < DEMO_COLUMNS; col += 1) {
        drawHdCharacterFrame(ctx, col * frameSize, rowIdx * frameSize, frameSize, anim, col, fallbackCutout, isLogo);
      }
    });
    return { sheetCanvas, thumbnailDataUrl: srcUrl ?? '' };
  }

  const logoSprite =
    id === 'demo_las_lilis' || id === 'demo_las_lilis_32bit'
      ? buildLogoSourceSprite(is32Bit)
      : null;

  DEMO_ANIMATION_ROW_ORDER.forEach((anim, rowIdx) => {
    for (let col = 0; col < DEMO_COLUMNS; col += 1) {
      const ox = col * frameSize;
      const oy = rowIdx * frameSize;
      switch (id) {
        case 'demo_marcelo':
          drawMarcelo16Frame(ctx, ox, oy, anim, col);
          break;
        case 'demo_marcelo_32bit':
          drawMarcelo32Frame(ctx, ox, oy, anim, col);
          break;
        case 'demo_lili':
          drawLili16Frame(ctx, ox, oy, anim, col);
          break;
        case 'demo_lili_32bit':
          drawLili32Frame(ctx, ox, oy, anim, col);
          break;
        case 'demo_duke':
          drawDukeCatFrame(ctx, ox, oy, anim, col, false);
          break;
        case 'demo_duke_32bit':
          drawDukeCatFrame(ctx, ox, oy, anim, col, true);
          break;
        case 'demo_las_lilis':
        case 'demo_las_lilis_32bit':
          if (logoSprite) {
            drawLasLilisLogoFrame(ctx, ox, oy, frameSize, anim, col, logoSprite, is32Bit);
          }
          break;
      }
    }
  });

  // Extract frame 0 thumbnail
  const thumbCanvas = document.createElement('canvas');
  thumbCanvas.width = frameSize;
  thumbCanvas.height = frameSize;
  const tctx = thumbCanvas.getContext('2d');
  let thumbnailDataUrl = '';
  if (tctx) {
    tctx.imageSmoothingEnabled = is32Bit && id === 'demo_las_lilis_32bit';
    tctx.drawImage(sheetCanvas, 0, 0, frameSize, frameSize, 0, 0, frameSize, frameSize);
    thumbnailDataUrl = thumbCanvas.toDataURL('image/png');
  }

  return { sheetCanvas, thumbnailDataUrl };
}

export function getDemoSpritesheetAsset(id: DemoCharacterId): GeneratedDemoAsset | null {
  if (typeof document === 'undefined') return null;

  const cached = assetCache.get(id);
  if (cached) return cached;

  const asset = buildDemoSpritesheetAsset(id);
  if (asset) {
    assetCache.set(id, asset);
  }
  return asset;
}

function loadExternalImage(url: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

/**
 * Loads all external built-in PNG/JPG character assets (Las Lilis logo + HD Marcelo, Lili, Duke)
 * asynchronously and rebuilds their spritesheets so PixiJS, thumbnails, and Stage 6 Video Export
 * render crisp transparent cutouts.
 */
export function hydrateBuiltInExternalCharacterAssets(): Promise<
  Array<{ id: DemoCharacterId; asset: GeneratedDemoAsset }>
> {
  if (typeof window === 'undefined' || typeof Image === 'undefined') {
    return Promise.resolve([]);
  }

  if (!externalAssetsLoadPromise) {
    const urls = [LAS_LILIS_LOGO_URL, MARCELO_HD_URL, LILI_HD_URL, DUKE_HD_URL];
    externalAssetsLoadPromise = Promise.all(
      urls.map(async (url) => {
        const img = await loadExternalImage(url);
        if (img) {
          loadedHdImages.set(url, img);
          if (url === LAS_LILIS_LOGO_URL) {
            loadedLogoImage = img;
          }
        }
      }),
    ).then(() => undefined);
  }

  return externalAssetsLoadPromise.then(() => {
    const refreshed: Array<{ id: DemoCharacterId; asset: GeneratedDemoAsset }> = [];
    const targetIds: DemoCharacterId[] = [
      'demo_las_lilis',
      'demo_las_lilis_32bit',
      'demo_las_lilis_hd',
      'demo_marcelo_hd',
      'demo_lili_hd',
      'demo_duke_hd',
    ];
    for (const id of targetIds) {
      const rebuilt = buildDemoSpritesheetAsset(id);
      if (rebuilt) {
        assetCache.set(id, rebuilt);
        refreshed.push({ id, asset: rebuilt });
      }
    }
    return refreshed;
  });
}

export function isDemoCharacterId(id: string): id is DemoCharacterId {
  return (
    id === 'demo_marcelo' ||
    id === 'demo_marcelo_32bit' ||
    id === 'demo_marcelo_hd' ||
    id === 'demo_lili' ||
    id === 'demo_lili_32bit' ||
    id === 'demo_lili_hd' ||
    id === 'demo_duke' ||
    id === 'demo_duke_32bit' ||
    id === 'demo_duke_hd' ||
    id === 'demo_las_lilis' ||
    id === 'demo_las_lilis_32bit' ||
    id === 'demo_las_lilis_hd'
  );
}
