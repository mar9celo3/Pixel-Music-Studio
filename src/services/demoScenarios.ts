/**
 * demoScenarios — 16-bit (SNES 320x180) & 32-bit (PS1/Saturn HD 640x360) pixel-art layered
 * scenario synthesizer for PIXEL MUSIC STUDIO.
 *
 * Includes 9 distinct themes in BOTH 16-bit and 32-bit editions (18 built-in scenarios total):
 * - Puerto de Valparaíso (16-bit & 32-bit)
 * - Escenario Navideño (16-bit & 32-bit)
 * - Avenida Comercial de Valparaíso (16-bit & 32-bit)
 * - Cordillera Nevada y Lago (16-bit & 32-bit)
 * - Playa Tropical y Muelle (16-bit & 32-bit)
 * - Pradera y Molino Rural (16-bit & 32-bit)
 * - Superficie Lunar y Galaxia (16-bit & 32-bit)
 * - Gran Teatro Clásico (16-bit & 32-bit)
 * - Festival Neón (16-bit & 32-bit)
 *
 * Each scenario renders across 4 independent transparent layers (sky, far, mid, foreground)
 * with open center/lower framing so characters, logos, and subtitles remain crisp.
 */

import type { LightingVariantId, LightingVariantOption } from '../types/lighting';
import type { SceneLibraryItem } from '../types/scene';
import {
  SCENE_LAYER_DEFAULT_PARALLAX,
  type SceneLayerItem,
  type SceneLayerRole,
} from '../types/sceneLayer';

export const DEMO_INTERNAL_W = 320;
export const DEMO_INTERNAL_H = 180;
export const DEMO_INTERNAL_W_32 = 640;
export const DEMO_INTERNAL_H_32 = 360;

export interface GeneratedDemoSceneBundle {
  sceneId: string;
  variant: LightingVariantId;
  layerCanvases: Record<SceneLayerRole, HTMLCanvasElement>;
  thumbnailDataUrl: string;
}

interface VariantPalette {
  skyTop: string;
  skyMid: string;
  skyBot: string;
  sunOrMoon: string;
  sunHalo: string;
  starsVisible: boolean;
  cloud: string;
  farMain: string;
  farShadow: string;
  farSnow: string;
  midMain: string;
  midAccent: string;
  midDark: string;
  waterTop: string;
  waterBot: string;
  waterGlint: string;
  groundMain: string;
  groundDark: string;
  groundLine: string;
  windowGlow: string;
  lightsOn: boolean;
}

function getPalette(variant: LightingVariantId): VariantPalette {
  switch (variant) {
    case 'morning':
      return {
        skyTop: '#38bdf8',
        skyMid: '#7dd3fc',
        skyBot: '#fef3c7',
        sunOrMoon: '#fef08a',
        sunHalo: '#fde68a',
        starsVisible: false,
        cloud: '#f8fafc',
        farMain: '#5b7699',
        farShadow: '#3f5675',
        farSnow: '#f1f5f9',
        midMain: '#365a4e',
        midAccent: '#4ade80',
        midDark: '#1e3533',
        waterTop: '#0284c7',
        waterBot: '#0369a1',
        waterGlint: '#bae6fd',
        groundMain: '#475569',
        groundDark: '#334155',
        groundLine: '#94a3b8',
        windowGlow: '#bae6fd',
        lightsOn: false,
      };
    case 'sunset':
      return {
        skyTop: '#2e1065',
        skyMid: '#be185d',
        skyBot: '#fb923c',
        sunOrMoon: '#fde047',
        sunHalo: '#f97316',
        starsVisible: false,
        cloud: '#fda4af',
        farMain: '#4c1d4b',
        farShadow: '#2e1036',
        farSnow: '#fed7aa',
        midMain: '#3b1d38',
        midAccent: '#f59e0b',
        midDark: '#1f1024',
        waterTop: '#9d174d',
        waterBot: '#3b0764',
        waterGlint: '#fdba74',
        groundMain: '#332238',
        groundDark: '#1c1224',
        groundLine: '#fb923c',
        windowGlow: '#fde047',
        lightsOn: true,
      };
    case 'night':
    case 'dark-theater':
    case 'night-concert':
      return {
        skyTop: '#050816',
        skyMid: '#0f172a',
        skyBot: '#1e1b4b',
        sunOrMoon: '#e2e8f0',
        sunHalo: '#93c5fd',
        starsVisible: true,
        cloud: '#334155',
        farMain: '#1e293b',
        farShadow: '#0f172a',
        farSnow: '#64748b',
        midMain: '#162032',
        midAccent: '#38bdf8',
        midDark: '#090e1a',
        waterTop: '#0f172a',
        waterBot: '#020617',
        waterGlint: '#38bdf8',
        groundMain: '#111827',
        groundDark: '#070b14',
        groundLine: '#38bdf8',
        windowGlow: '#fde047',
        lightsOn: true,
      };
    case 'storm':
      return {
        skyTop: '#0f172a',
        skyMid: '#334155',
        skyBot: '#475569',
        sunOrMoon: '#cbd5e1',
        sunHalo: '#64748b',
        starsVisible: false,
        cloud: '#1e293b',
        farMain: '#1e293b',
        farShadow: '#0f172a',
        farSnow: '#94a3b8',
        midMain: '#172330',
        midAccent: '#64748b',
        midDark: '#0b111c',
        waterTop: '#1e3a5f',
        waterBot: '#0f172a',
        waterGlint: '#94a3b8',
        groundMain: '#1e293b',
        groundDark: '#0f172a',
        groundLine: '#64748b',
        windowGlow: '#fef08a',
        lightsOn: true,
      };
    case 'eclipse':
      return {
        skyTop: '#040308',
        skyMid: '#1c0f13',
        skyBot: '#431407',
        sunOrMoon: '#09090b',
        sunHalo: '#f97316',
        starsVisible: true,
        cloud: '#27272a',
        farMain: '#1c1917',
        farShadow: '#0c0a09',
        farSnow: '#78716c',
        midMain: '#292524',
        midAccent: '#fb923c',
        midDark: '#0c0a09',
        waterTop: '#1c1917',
        waterBot: '#09090b',
        waterGlint: '#fb923c',
        groundMain: '#1c1917',
        groundDark: '#0c0a09',
        groundLine: '#ea580c',
        windowGlow: '#fb923c',
        lightsOn: true,
      };
    case 'deep-space':
    case 'full-moon':
    case 'meteor-shower':
      return {
        skyTop: '#030510',
        skyMid: '#0c0a2a',
        skyBot: variant === 'meteor-shower' ? '#2e1065' : '#172554',
        sunOrMoon: variant === 'full-moon' ? '#f8fafc' : '#a78bfa',
        sunHalo: variant === 'full-moon' ? '#cbd5e1' : '#6366f1',
        starsVisible: true,
        cloud: '#312e81',
        farMain: '#312e81',
        farShadow: '#1e1b4b',
        farSnow: '#94a3b8',
        midMain: '#334155',
        midAccent: '#38bdf8',
        midDark: '#1e293b',
        waterTop: '#1e1b4b',
        waterBot: '#0f172a',
        waterGlint: '#818cf8',
        groundMain: '#475569',
        groundDark: '#1e293b',
        groundLine: '#94a3b8',
        windowGlow: '#38bdf8',
        lightsOn: true,
      };
    case 'neon':
    case 'festival':
    case 'party':
    case 'concert':
    case 'lit-theater':
    case 'ready-stage':
      return {
        skyTop: '#090418',
        skyMid: variant === 'lit-theater' ? '#3b0764' : '#1e1038',
        skyBot: variant === 'neon' ? '#0c4a6e' : '#4a044e',
        sunOrMoon: '#38bdf8',
        sunHalo: '#a855f7',
        starsVisible: true,
        cloud: '#4c1d95',
        farMain: '#2e1065',
        farShadow: '#170833',
        farSnow: '#f0abfc',
        midMain: '#1e1b4b',
        midAccent: variant === 'neon' ? '#22d3ee' : '#ec4899',
        midDark: '#0f0a24',
        waterTop: '#1e1b4b',
        waterBot: '#090418',
        waterGlint: '#22c55e',
        groundMain: '#1f1636',
        groundDark: '#0f0b1d',
        groundLine: variant === 'neon' ? '#22d3ee' : '#22c55e',
        windowGlow: '#facc15',
        lightsOn: true,
      };
    case 'day':
    default:
      return {
        skyTop: '#0284c7',
        skyMid: '#38bdf8',
        skyBot: '#bae6fd',
        sunOrMoon: '#fef08a',
        sunHalo: '#fde047',
        starsVisible: false,
        cloud: '#ffffff',
        farMain: '#47688a',
        farShadow: '#334e6b',
        farSnow: '#f8fafc',
        midMain: '#15803d',
        midAccent: '#22c55e',
        midDark: '#14532d',
        waterTop: '#0ea5e9',
        waterBot: '#0369a1',
        waterGlint: '#e0f2fe',
        groundMain: '#4d7c0f',
        groundDark: '#365314',
        groundLine: '#84cc16',
        windowGlow: '#e0f2fe',
        lightsOn: false,
      };
  }
}

function buildLayerStubs(sceneId: string, variant: LightingVariantId): SceneLayerItem[] {
  const roles: { role: SceneLayerRole; name: string; order: number }[] = [
    { role: 'sky', name: 'Cielo y horizonte', order: 0 },
    { role: 'far', name: 'Fondo lejano', order: 1 },
    { role: 'mid', name: 'Fondo intermedio', order: 2 },
    { role: 'foreground', name: 'Primer plano', order: 3 },
  ];
  return roles.map((r) => ({
    id: `${sceneId}_layer_${r.role}`,
    name: r.name,
    role: r.role,
    order: r.order,
    visible: true,
    opacity: 1,
    scale: 1,
    offsetX: 0,
    offsetY: 0,
    parallaxFactor: SCENE_LAYER_DEFAULT_PARALLAX[r.role],
    fitMode: 'cover',
    assetKey: `demo:${sceneId}:${variant}:${r.role}`,
  }));
}

export function getDemoLayerAssetKey(
  sceneId: string,
  variant: LightingVariantId,
  role: SceneLayerRole,
): string {
  return `demo:${sceneId}:${variant}:${role}`;
}

export function getHdSceneAssetKey(sceneId: string): string {
  return `hd_scene:${sceneId}`;
}

export function isHdDemoScene(
  scene: Pick<SceneLibraryItem, 'bitDepth' | 'hdImageUrl'> | null | undefined,
): boolean {
  return Boolean(scene && (scene.bitDepth === 'hd' || scene.hdImageUrl));
}

function vOpt(
  id: LightingVariantId,
  label: string,
  group: 'day' | 'sunset' | 'night',
  hasDedicatedArt = true,
): LightingVariantOption {
  return { id, label, group, hasDedicatedArt };
}

function buildHdLayerStub(sceneId: string): SceneLayerItem[] {
  return [
    {
      id: `${sceneId}_layer_hd`,
      name: 'Escenario Alta Calidad (HD)',
      role: 'far',
      order: 0,
      visible: true,
      opacity: 1,
      scale: 1,
      offsetX: 0,
      offsetY: 0,
      parallaxFactor: 0.35,
      fitMode: 'cover',
      assetKey: getHdSceneAssetKey(sceneId),
    },
  ];
}

interface BaseSceneDefinition {
  id: string;
  name: string;
  category: SceneLibraryItem['category'];
  subTag?: string;
  description: string;
  demoThemeKey: string;
  variants: LightingVariantOption[];
  defaultVariant: LightingVariantId;
  suggestedEffects: string[];
}

export function getBuiltInDemoSceneMetadata(): SceneLibraryItem[] {
  const createdAt = '2025-01-01T00:00:00.000Z';

  const baseDefinitions: BaseSceneDefinition[] = [
    {
      id: 'demo_valparaiso_port',
      name: 'Puerto de Valparaíso',
      category: 'ports',
      subTag: 'Puerto de Valparaíso',
      description:
        'Bahía porteña chilena con cerros escalonados, ascensor, casas coloridas, grúas portuarias, barcos, contenedores y muelle amplio para personajes.',
      demoThemeKey: 'valparaiso_port',
      variants: [
        vOpt('morning', 'Mañana', 'day'),
        vOpt('day', 'Día', 'day'),
        vOpt('sunset', 'Atardecer', 'sunset'),
        vOpt('night', 'Noche', 'night'),
      ],
      defaultVariant: 'sunset',
      suggestedEffects: ['waves', 'seagulls', 'water-reflections'],
    },
    {
      id: 'demo_christmas_village',
      name: 'Escenario Navideño',
      category: 'festive',
      subTag: 'Navideño',
      description:
        'Aldea invernal navideña con árboles iluminados, estrella dorada, regalos, cabañas nevadas con ventanas cálidas, guirnaldas y plaza nevada despejada.',
      demoThemeKey: 'christmas',
      variants: [
        vOpt('night', 'Nochebuena', 'night'),
        vOpt('sunset', 'Atardecer invernal', 'sunset'),
        vOpt('day', 'Mañana nevada', 'day'),
        vOpt('festival', 'Feria navideña', 'sunset'),
      ],
      defaultVariant: 'night',
      suggestedEffects: ['snow', 'sparkles', 'light-particles'],
    },
    {
      id: 'demo_valparaiso_avenue',
      name: 'Avenida Comercial de Valparaíso',
      category: 'cities',
      subTag: 'Av. Comercial Valparaíso',
      description:
        'Avenida porteña con edificios patrimoniales, vitrinas comerciales, semáforos, faroles, tránsito retro y acera amplia.',
      demoThemeKey: 'valparaiso_avenue',
      variants: [
        vOpt('day', 'Día', 'day'),
        vOpt('sunset', 'Atardecer', 'sunset'),
        vOpt('night', 'Noche', 'night'),
      ],
      defaultVariant: 'night',
      suggestedEffects: ['light-particles', 'rain'],
    },
    {
      id: 'demo_andes_mountains',
      name: 'Cordillera Nevada y Lago',
      category: 'mountains',
      description:
        'Cordillera con cumbres nevadas, bosque de pinos, lago cristalino y cascada lateral dejando el centro abierto.',
      demoThemeKey: 'mountains',
      variants: [
        vOpt('day', 'Día', 'day'),
        vOpt('sunset', 'Atardecer', 'sunset'),
        vOpt('night', 'Noche', 'night'),
      ],
      defaultVariant: 'day',
      suggestedEffects: ['clouds', 'snow', 'wind'],
    },
    {
      id: 'demo_tropical_beach',
      name: 'Playa Tropical y Muelle',
      category: 'beaches',
      description:
        'Costa pixel art con océano en capas, palmeras en los bordes, islas lejanas, muelle de madera y arena despejada.',
      demoThemeKey: 'beach',
      variants: [
        vOpt('day', 'Día soleado', 'day'),
        vOpt('sunset', 'Atardecer', 'sunset'),
        vOpt('night', 'Noche con luna', 'night'),
        vOpt('storm', 'Tormenta', 'night'),
      ],
      defaultVariant: 'day',
      suggestedEffects: ['waves', 'foam', 'seagulls'],
    },
    {
      id: 'demo_rural_meadow',
      name: 'Pradera y Molino Rural',
      category: 'nature',
      description:
        'Campos verdes con colinas, molino de viento tradicional, granero rojo, flores silvestres y camino rural.',
      demoThemeKey: 'meadow',
      variants: [
        vOpt('day', 'Día', 'day'),
        vOpt('sunset', 'Atardecer', 'sunset'),
        vOpt('night', 'Noche', 'night'),
      ],
      defaultVariant: 'day',
      suggestedEffects: ['butterflies', 'petals', 'fireflies'],
    },
    {
      id: 'demo_lunar_galaxy',
      name: 'Superficie Lunar y Galaxia',
      category: 'space',
      description:
        'Paisaje espacial con cráteres lunares, nebulosa pixel art, planeta anillado, estación orbital y cielo estrellado.',
      demoThemeKey: 'space',
      variants: [
        vOpt('deep-space', 'Espacio profundo', 'night'),
        vOpt('full-moon', 'Luna llena', 'day'),
        vOpt('eclipse', 'Eclipse', 'sunset'),
        vOpt('meteor-shower', 'Lluvia de meteoritos', 'night'),
      ],
      defaultVariant: 'deep-space',
      suggestedEffects: ['stars', 'shooting-stars', 'meteors'],
    },
    {
      id: 'demo_classic_theater',
      name: 'Gran Teatro Clásico',
      category: 'theaters',
      description:
        'Escenario teatral con telón lateral rojo, focos superiores, tarima de madera iluminada y profundidad escénica.',
      demoThemeKey: 'theater',
      variants: [
        vOpt('lit-theater', 'Teatro iluminado', 'day'),
        vOpt('dark-theater', 'Teatro oscuro', 'night'),
        vOpt('ready-stage', 'Escenario preparado', 'sunset'),
        vOpt('concert', 'Concierto', 'night'),
      ],
      defaultVariant: 'lit-theater',
      suggestedEffects: ['moving-spotlights', 'stage-smoke', 'sparkles'],
    },
    {
      id: 'demo_neon_music_stage',
      name: 'Festival Neón',
      category: 'music_stages',
      description:
        'Escenario musical de concierto con torres de parlantes, luces neón, estructuras metálicas y pista vibrante para bailar.',
      demoThemeKey: 'music_stage',
      variants: [
        vOpt('festival', 'Festival', 'sunset'),
        vOpt('neon', 'Neón', 'night'),
        vOpt('party', 'Fiesta', 'day'),
        vOpt('night-concert', 'Concierto nocturno', 'night'),
      ],
      defaultVariant: 'neon',
      suggestedEffects: ['concert-lights', 'confetti', 'light-beams'],
    },
  ];

  const items: SceneLibraryItem[] = [];

  for (const d of baseDefinitions) {
    // 16-bit SNES classic edition (preserves exact legacy scene IDs)
    items.push({
      id: d.id,
      name: `${d.name} (16-bit)`,
      category: d.category,
      subTag: d.subTag,
      description: `${d.description} Edición clásica 16-bit (320×180).`,
      bitDepth: '16bit',
      isDemo: true,
      isCustom: false,
      isLayered: true,
      assetStatus: 'demo',
      demoThemeKey: d.demoThemeKey,
      variants: d.variants,
      defaultVariant: d.defaultVariant,
      layers: buildLayerStubs(d.id, d.defaultVariant),
      suggestedEffects: d.suggestedEffects,
      thumbnailDataUrl: '',
      defaultFitMode: 'cover',
      createdAt,
    });

    // 32-bit Hi-Bit HD edition (640x360 with smooth skies, halos & high-density detail)
    const id32 = `${d.id}_32bit`;
    items.push({
      id: id32,
      name: `${d.name} (32-bit)`,
      category: d.category,
      subTag: d.subTag,
      description: `${d.description} Edición 32-bit HD (640×360) con degradados atmosféricos, halos luminosos y alto nivel de detalle.`,
      bitDepth: '32bit',
      isDemo: true,
      isCustom: false,
      isLayered: true,
      assetStatus: 'demo',
      demoThemeKey: d.demoThemeKey,
      variants: d.variants,
      defaultVariant: d.defaultVariant,
      layers: buildLayerStubs(id32, d.defaultVariant),
      suggestedEffects: d.suggestedEffects,
      thumbnailDataUrl: '',
      defaultFitMode: 'cover',
      createdAt,
    });
  }

  // --- ALTA CALIDAD (HD, NO PIXEL ART — ILUSTRACIÓN CINEMATOGRÁFICA) ---
  const hdDefinitions: Array<{
    id: string;
    name: string;
    category: SceneLibraryItem['category'];
    subTag: string;
    description: string;
    hdImageUrl: string;
    variants: LightingVariantOption[];
    defaultVariant: LightingVariantId;
    suggestedEffects: string[];
  }> = [
    {
      id: 'demo_valparaiso_port_hd',
      name: 'Puerto de Valparaíso (Alta Calidad)',
      category: 'ports',
      subTag: 'Valparaíso · Alta Calidad',
      description:
        'Ilustración cinematográfica en alta definición del Puerto de Valparaíso al atardecer con cerros coloridos, ascensor, grúas, barcos y muelle amplio sin pixel art.',
      hdImageUrl: '/assets/hd/hd_valparaiso_port_1796737801583.jpg',
      variants: [
        vOpt('sunset', 'Atardecer dorado', 'sunset', true),
        vOpt('day', 'Día luminoso', 'day', false),
        vOpt('morning', 'Mañana', 'day', false),
        vOpt('night', 'Noche porteña', 'night', false),
      ],
      defaultVariant: 'sunset',
      suggestedEffects: ['seagulls', 'water-reflections', 'sparkles'],
    },
    {
      id: 'demo_christmas_village_hd',
      name: 'Escenario Navideño (Alta Calidad)',
      category: 'festive',
      subTag: 'Navideño · Alta Calidad',
      description:
        'Ilustración en alta definición de una mágica plaza navideña nevada con árboles iluminados, cabañas cálidas, guirnaldas y espacio central libre para personajes.',
      hdImageUrl: '/assets/hd/hd_christmas_village_1796737799087.jpg',
      variants: [
        vOpt('night', 'Nochebuena', 'night', true),
        vOpt('sunset', 'Atardecer invernal', 'sunset', false),
        vOpt('day', 'Mañana nevada', 'day', false),
        vOpt('festival', 'Feria navideña', 'sunset', false),
      ],
      defaultVariant: 'night',
      suggestedEffects: ['snow', 'sparkles', 'light-particles'],
    },
    {
      id: 'demo_tropical_beach_hd',
      name: 'Playa Tropical y Muelle (Alta Calidad)',
      category: 'beaches',
      subTag: 'Playa · Alta Calidad',
      description:
        'Pintura digital en alta definición de una playa tropical con olas turquesa, palmeras, muelle de madera curvo y arena despejada para videoclips.',
      hdImageUrl: '/assets/hd/hd_tropical_beach_1796737801017.jpg',
      variants: [
        vOpt('day', 'Día soleado', 'day', true),
        vOpt('sunset', 'Atardecer tropical', 'sunset', false),
        vOpt('night', 'Noche con luna', 'night', false),
        vOpt('storm', 'Tormenta', 'night', false),
      ],
      defaultVariant: 'day',
      suggestedEffects: ['seagulls', 'sparkles', 'wind'],
    },
    {
      id: 'demo_neon_music_stage_hd',
      name: 'Festival Neón (Alta Calidad)',
      category: 'music_stages',
      subTag: 'Concierto · Alta Calidad',
      description:
        'Escenario de concierto moderno en alta definición con haces de luz neón cian y magenta, torres de sonido, pantalla LED y pista reflectante.',
      hdImageUrl: '/assets/hd/hd_neon_concert_1796737801482.jpg',
      variants: [
        vOpt('neon', 'Neón concierto', 'night', true),
        vOpt('festival', 'Festival', 'sunset', false),
        vOpt('party', 'Fiesta', 'day', false),
        vOpt('night-concert', 'Noche intensa', 'night', false),
      ],
      defaultVariant: 'neon',
      suggestedEffects: ['concert-lights', 'confetti', 'light-beams'],
    },
    {
      id: 'demo_andes_mountains_hd',
      name: 'Cordillera Nevada y Lago (Alta Calidad)',
      category: 'mountains',
      subTag: 'Cordillera · Alta Calidad',
      description:
        'Paisaje ilustrado en alta definición de la cordillera nevada reflejada en un lago turquesa con bosques de pinos y claro soleado en primer plano.',
      hdImageUrl: '/assets/hd/hd_andes_mountains_1796737800522.jpg',
      variants: [
        vOpt('day', 'Día soleado', 'day', true),
        vOpt('sunset', 'Atardecer andino', 'sunset', false),
        vOpt('night', 'Noche estrellada', 'night', false),
      ],
      defaultVariant: 'day',
      suggestedEffects: ['clouds', 'snow', 'wind'],
    },
  ];

  for (const hd of hdDefinitions) {
    items.push({
      id: hd.id,
      name: hd.name,
      category: hd.category,
      subTag: hd.subTag,
      description: hd.description,
      bitDepth: 'hd',
      hdImageUrl: hd.hdImageUrl,
      isDemo: true,
      isCustom: false,
      isLayered: false,
      assetStatus: 'loaded',
      variants: hd.variants,
      defaultVariant: hd.defaultVariant,
      layers: buildHdLayerStub(hd.id),
      suggestedEffects: hd.suggestedEffects,
      thumbnailDataUrl: hd.hdImageUrl,
      defaultFitMode: 'cover',
      createdAt,
    });
  }

  return items;
}

function makeCanvas(
  width = DEMO_INTERNAL_W,
  height = DEMO_INTERNAL_H,
): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = width;
  c.height = height;
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  return [c, ctx];
}

function rect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string,
): void {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

function drawGlowHalo(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  colorInner: string,
  colorOuter: string,
): void {
  const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius);
  grad.addColorStop(0, colorInner);
  grad.addColorStop(1, colorOuter);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fill();
}

function drawSkyBands(ctx: CanvasRenderingContext2D, pal: VariantPalette, theme: string): void {
  // Banded 16-bit SNES dithered sky gradient
  rect(ctx, 0, 0, 320, 48, pal.skyTop);
  rect(ctx, 0, 48, 320, 44, pal.skyMid);
  rect(ctx, 0, 92, 320, 88, pal.skyBot);

  // Pixel dither seam between sky bands
  for (let x = 0; x < 320; x += 4) {
    rect(ctx, x, 46, 2, 2, pal.skyMid);
    rect(ctx, x + 2, 48, 2, 2, pal.skyTop);
    rect(ctx, x, 90, 2, 2, pal.skyBot);
    rect(ctx, x + 2, 92, 2, 2, pal.skyMid);
  }

  // Winter aurora shimmer for Christmas night/festival
  if (theme === 'christmas' && pal.starsVisible) {
    rect(ctx, 36, 16, 128, 6, 'rgba(52, 211, 153, 0.25)');
    rect(ctx, 64, 12, 96, 5, 'rgba(56, 189, 248, 0.22)');
    rect(ctx, 148, 20, 108, 5, 'rgba(167, 139, 250, 0.2)');
  }

  // Stars on night / space / christmas variants
  if (pal.starsVisible || theme === 'space') {
    const starCount = theme === 'christmas' ? 54 : 42;
    for (let i = 0; i < starCount; i += 1) {
      const sx = (i * 53 + 17) % 316;
      const sy = (i * 29 + 7) % 88;
      rect(
        ctx,
        sx,
        sy,
        i % 5 === 0 ? 2 : 1,
        i % 5 === 0 ? 2 : 1,
        i % 3 === 0 ? '#fef08a' : '#e2e8f0',
      );
    }
  }

  // Celestial body (Sun, Moon, Eclipse, Christmas Star, or Ringed Planet)
  if (theme === 'space') {
    rect(ctx, 40, 22, 90, 12, '#4c1d95');
    rect(ctx, 64, 16, 56, 8, '#7c3aed');
    rect(ctx, 56, 28, 26, 26, '#6366f1');
    rect(ctx, 60, 24, 18, 34, '#818cf8');
    rect(ctx, 62, 32, 16, 4, '#a5b4fc');
    rect(ctx, 44, 39, 50, 3, '#38bdf8');
    rect(ctx, 232, 22, 24, 24, pal.sunHalo);
    rect(ctx, 235, 25, 18, 18, pal.sunOrMoon);
  } else if (theme === 'christmas') {
    // Glowing full winter moon & North Star
    rect(ctx, 244, 18, 22, 22, pal.sunHalo);
    rect(ctx, 247, 21, 16, 16, '#fef9c3');
    // Bright Bethlehem / North Star at upper center-left
    rect(ctx, 159, 14, 2, 12, '#fef08a');
    rect(ctx, 154, 19, 12, 2, '#fef08a');
    rect(ctx, 158, 18, 4, 4, '#ffffff');
    // Soft winter clouds
    const drawCloud = (x: number, y: number, w: number) => {
      rect(ctx, x, y, w, 6, pal.cloud);
      rect(ctx, x + 5, y - 3, w - 10, 4, pal.cloud);
    };
    drawCloud(22, 28, 36);
    drawCloud(194, 32, 34);
  } else if (theme !== 'theater' && theme !== 'music_stage') {
    const cx = theme === 'valparaiso_port' ? 248 : 244;
    const cy = 26;
    rect(ctx, cx - 2, cy - 2, 20, 20, pal.sunHalo);
    rect(ctx, cx, cy, 16, 16, pal.sunOrMoon);
    const drawCloud = (x: number, y: number, w: number) => {
      rect(ctx, x, y, w, 7, pal.cloud);
      rect(ctx, x + 6, y - 4, w - 12, 5, pal.cloud);
    };
    drawCloud(24, 22, 38);
    drawCloud(126, 16, 48);
    drawCloud(200, 34, 34);
  }
}

function drawSky32Bit(ctx: CanvasRenderingContext2D, pal: VariantPalette, theme: string): void {
  // Smooth 32-bit atmospheric sky gradient (640x360)
  const grad = ctx.createLinearGradient(0, 0, 0, DEMO_INTERNAL_H_32);
  grad.addColorStop(0, pal.skyTop);
  grad.addColorStop(0.42, pal.skyMid);
  grad.addColorStop(0.85, pal.skyBot);
  grad.addColorStop(1, pal.skyBot);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, DEMO_INTERNAL_W_32, DEMO_INTERNAL_H_32);

  // Subtle scanline/dither warmth for authentic 32-bit Saturn/PS1 pixel aesthetic
  ctx.fillStyle = 'rgba(255,255,255,0.02)';
  for (let y = 0; y < 220; y += 4) {
    ctx.fillRect(0, y, DEMO_INTERNAL_W_32, 1);
  }

  // Aurora ribbons for Christmas sky
  if (theme === 'christmas' && pal.starsVisible) {
    drawGlowHalo(ctx, 210, 48, 120, 'rgba(52, 211, 153, 0.26)', 'rgba(52, 211, 153, 0)');
    drawGlowHalo(ctx, 360, 44, 130, 'rgba(56, 189, 248, 0.24)', 'rgba(56, 189, 248, 0)');
    drawGlowHalo(ctx, 470, 56, 100, 'rgba(168, 85, 247, 0.2)', 'rgba(168, 85, 247, 0)');
  }

  // High-density twinkling starfield
  if (pal.starsVisible || theme === 'space') {
    const starCount = theme === 'space' ? 140 : 105;
    for (let i = 0; i < starCount; i += 1) {
      const sx = (i * 89 + 23) % 634;
      const sy = (i * 47 + 11) % 192;
      const bright = i % 7 === 0;
      rect(ctx, sx, sy, bright ? 2 : 1, bright ? 2 : 1, i % 3 === 0 ? '#fef9c3' : '#f1f5f9');
      if (bright) {
        ctx.fillStyle = 'rgba(254, 249, 195, 0.35)';
        ctx.fillRect(sx - 2, sy, 6, 2);
        ctx.fillRect(sx, sy - 2, 2, 6);
      }
    }
  }

  if (theme === 'space') {
    drawGlowHalo(ctx, 180, 68, 120, 'rgba(124, 58, 237, 0.45)', 'rgba(124, 58, 237, 0)');
    drawGlowHalo(ctx, 490, 74, 86, 'rgba(129, 140, 248, 0.38)', 'rgba(129, 140, 248, 0)');
    // Ringed planet in crisp 32-bit
    drawGlowHalo(ctx, 138, 82, 48, 'rgba(99, 102, 241, 0.45)', 'rgba(99, 102, 241, 0)');
    ctx.fillStyle = '#6366f1';
    ctx.beginPath();
    ctx.arc(138, 82, 28, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#818cf8';
    ctx.beginPath();
    ctx.arc(132, 76, 20, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.ellipse(138, 84, 54, 10, -0.22, 0, Math.PI * 2);
    ctx.stroke();
    // Moon/eclipse orb
    drawGlowHalo(ctx, 490, 74, 48, pal.sunHalo, 'rgba(0,0,0,0)');
    ctx.fillStyle = pal.sunOrMoon;
    ctx.beginPath();
    ctx.arc(490, 74, 20, 0, Math.PI * 2);
    ctx.fill();
  } else if (theme === 'christmas') {
    // Full winter moon + radiant Bethlehem star
    drawGlowHalo(ctx, 510, 60, 72, 'rgba(254, 249, 195, 0.42)', 'rgba(254, 249, 195, 0)');
    ctx.fillStyle = '#fef9c3';
    ctx.beginPath();
    ctx.arc(510, 60, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(504, 54, 12, 0, Math.PI * 2);
    ctx.fill();
    // Radiant North Star
    drawGlowHalo(ctx, 320, 42, 44, 'rgba(254, 240, 138, 0.55)', 'rgba(254, 240, 138, 0)');
    rect(ctx, 318, 22, 4, 40, '#fef08a');
    rect(ctx, 300, 40, 40, 4, '#fef08a');
    rect(ctx, 316, 38, 8, 8, '#ffffff');
  } else if (theme !== 'theater' && theme !== 'music_stage') {
    const cx = theme === 'valparaiso_port' ? 512 : 504;
    const cy = 66;
    drawGlowHalo(ctx, cx, cy, 78, `${pal.sunHalo}99`, 'rgba(0,0,0,0)');
    ctx.fillStyle = pal.sunOrMoon;
    ctx.beginPath();
    ctx.arc(cx, cy, 20, 0, Math.PI * 2);
    ctx.fill();
    // Layered 32-bit shaded pixel clouds
    const drawCloud32 = (x: number, y: number, w: number) => {
      rect(ctx, x, y + 6, w, 10, `${pal.cloud}99`);
      rect(ctx, x + 6, y, w - 12, 12, pal.cloud);
      rect(ctx, x + 14, y - 6, w - 28, 8, '#ffffff');
    };
    drawCloud32(48, 44, 86);
    drawCloud32(252, 32, 108);
    drawCloud32(396, 68, 76);
  }
}

function drawValparaisoPortLayers(
  farCtx: CanvasRenderingContext2D,
  midCtx: CanvasRenderingContext2D,
  fgCtx: CanvasRenderingContext2D,
  pal: VariantPalette,
): void {
  // FAR LAYER: Valparaíso amphitheater hills (Cerros Alegre, Concepción, Barón)
  const hillHeights = [80, 70, 62, 68, 58, 66, 74, 82];
  for (let i = 0; i < hillHeights.length; i += 1) {
    const hx = i * 42 - 8;
    const hy = hillHeights[i];
    rect(farCtx, hx, hy, 58, 114 - hy, i % 2 === 0 ? pal.farMain : pal.farShadow);
    rect(farCtx, hx + 8, hy - 8, 38, 10, pal.farMain);
  }

  // Iconic Valparaíso colorful hillside houses (amarillo, celeste, coral, menta, terracota, lila)
  const houseColors = [
    '#facc15',
    '#38bdf8',
    '#fb7185',
    '#4ade80',
    '#c084fc',
    '#fb923c',
    '#f472b6',
    '#ef4444',
    '#2dd4bf',
  ];
  for (let row = 0; row < 4; row += 1) {
    for (let i = 0; i < 18; i += 1) {
      const hx = 2 + i * 18 + (row % 2) * 4;
      const hy = 66 + row * 10 + ((i * 7) % 5);
      const col = houseColors[(i + row * 3) % houseColors.length];
      rect(farCtx, hx, hy, 13, 10, col);
      rect(farCtx, hx - 1, hy - 2, 15, 2, '#1e293b'); // sloped tin roof
      rect(farCtx, hx + 2, hy + 3, 3, 3, pal.lightsOn ? pal.windowGlow : '#0f172a');
      rect(farCtx, hx + 7, hy + 3, 3, 3, pal.lightsOn ? pal.windowGlow : '#0f172a');
    }
  }

  // Iconic Valparaíso funicular (Ascensor porteño diagonal track on left hillside)
  for (let s = 0; s < 14; s += 1) {
    rect(farCtx, 74 + s * 2, 68 + s * 3, 4, 2, '#0f172a');
    rect(farCtx, 75 + s * 2, 68 + s * 3, 2, 1, '#94a3b8');
  }
  // Funicular wooden car halfway up the cerro
  rect(farCtx, 86, 84, 9, 7, '#b45309');
  rect(farCtx, 88, 86, 5, 3, pal.lightsOn ? '#fde047' : '#bae6fd');

  // MID LAYER: Pacific Ocean Bay + Port Cranes + Stacked Containers + Cargo Ship & Tugboat
  rect(midCtx, 0, 108, 320, 32, pal.waterTop);
  rect(midCtx, 0, 124, 320, 22, pal.waterBot);
  // Water pixel glints & reflections
  for (let i = 0; i < 28; i += 1) {
    const gx = (i * 27 + 9) % 306;
    const gy = 111 + (i % 5) * 5;
    rect(midCtx, gx, gy, 8 + (i % 3) * 4, 2, pal.waterGlint);
  }

  // Harbor cranes on left & right (blue & crimson Valparaíso TPS gantry cranes, leaving center open)
  const drawCrane = (x: number, flip: number, body: string, boom: string) => {
    rect(midCtx, x, 76, 4, 38, body);
    rect(midCtx, x + 8, 80, 3, 34, body);
    rect(midCtx, x + 3, 92, 6, 2, boom);
    rect(midCtx, x - (flip < 0 ? 22 : 4), 74, 36, 3, boom);
    rect(midCtx, x + (flip < 0 ? -18 : 26), 77, 2, 15, '#cbd5e1');
    // Crane warning beacon
    rect(midCtx, x + 1, 72, 2, 2, '#ef4444');
  };
  drawCrane(12, 1, '#e11d48', '#f43f5e');
  drawCrane(44, 1, '#0284c7', '#38bdf8');
  drawCrane(278, -1, '#e11d48', '#f43f5e');

  // Port container stacks along far-left & far-right docks
  rect(midCtx, 2, 108, 16, 7, '#0ea5e9');
  rect(midCtx, 20, 108, 16, 7, '#f59e0b');
  rect(midCtx, 10, 101, 16, 7, '#22c55e');
  rect(midCtx, 286, 108, 18, 7, '#ef4444');
  rect(midCtx, 294, 101, 16, 7, '#facc15');

  // Large cargo container ship sailing across left-center bay
  rect(midCtx, 72, 111, 48, 8, '#0f172a');
  rect(midCtx, 74, 117, 44, 2, '#dc2626');
  rect(midCtx, 76, 105, 10, 6, '#38bdf8');
  rect(midCtx, 87, 105, 10, 6, '#facc15');
  rect(midCtx, 98, 105, 9, 6, '#22c55e');
  rect(midCtx, 82, 99, 10, 6, '#fb7185');
  rect(midCtx, 107, 101, 11, 10, '#f8fafc');
  rect(midCtx, 110, 96, 4, 5, '#ef4444');

  // Small white & blue Valparaíso bay boat / lancha on right
  rect(midCtx, 214, 116, 26, 6, '#f8fafc');
  rect(midCtx, 216, 120, 22, 2, '#0284c7');
  rect(midCtx, 224, 111, 9, 5, '#e2e8f0');
  rect(midCtx, 226, 112, 5, 3, pal.lightsOn ? '#fde047' : '#38bdf8');

  // FOREGROUND LAYER: Wide harbor pier floor (clean stage for Marcelo/Lili/Duke/Logo)
  rect(fgCtx, 0, 138, 320, 42, pal.groundMain);
  rect(fgCtx, 0, 138, 320, 4, pal.groundLine);
  rect(fgCtx, 0, 158, 320, 22, pal.groundDark);
  // Subtle pier timber planks
  for (let x = 0; x < 320; x += 24) {
    rect(fgCtx, x, 142, 1, 38, 'rgba(15, 23, 42, 0.3)');
  }
  // Wooden pier bollards & chains on far edges
  for (const bx of [16, 48, 270, 302]) {
    rect(fgCtx, bx, 132, 6, 8, '#1e293b');
    rect(fgCtx, bx - 1, 130, 8, 3, '#64748b');
  }
  // Vintage porteño harbor lampposts on far edges
  for (const lx of [28, 290]) {
    rect(fgCtx, lx, 94, 3, 44, '#1e293b');
    rect(fgCtx, lx - 3, 90, 9, 5, pal.lightsOn ? '#fde047' : '#94a3b8');
  }
}

function drawChristmasVillageLayers(
  farCtx: CanvasRenderingContext2D,
  midCtx: CanvasRenderingContext2D,
  fgCtx: CanvasRenderingContext2D,
  pal: VariantPalette,
): void {
  // FAR LAYER: Snowy alpine mountains & pine ridge
  const peaks = [
    { cx: 48, top: 54, baseW: 112 },
    { cx: 156, top: 44, baseW: 138 },
    { cx: 268, top: 52, baseW: 118 },
  ];
  for (const pk of peaks) {
    const steps = 18;
    for (let s = 0; s < steps; s += 1) {
      const y = pk.top + s * 4;
      const w = Math.round(((s + 1) / steps) * pk.baseW);
      rect(farCtx, pk.cx - w / 2, y, w, 5, pal.farMain);
      rect(farCtx, pk.cx, y, w / 2, 5, pal.farShadow);
      if (s < 7) {
        rect(farCtx, pk.cx - w / 2, y, w, 4, '#f1f5f9');
      }
    }
  }
  // Distant snow-covered hill crest
  rect(farCtx, 0, 108, 320, 26, '#cbd5e1');
  rect(farCtx, 0, 114, 320, 22, '#94a3b8');

  // MID LAYER: Cozy wooden winter cottages with snowy roofs + illuminated Christmas trees on flanks
  const drawCottage = (x: number, y: number, w: number, h: number, wallCol: string) => {
    rect(midCtx, x, y, w, h, wallCol);
    // Chimney + tiny puff
    rect(midCtx, x + w - 10, y - 14, 6, 12, '#7f1d1d');
    rect(midCtx, x + w - 9, y - 19, 4, 4, 'rgba(226, 232, 240, 0.65)');
    // Sloped snowy roof
    for (let r = 0; r < 8; r += 1) {
      rect(midCtx, x - 3 + r * 2, y - r * 2, w + 6 - r * 4, 3, '#991b1b');
      rect(midCtx, x - 3 + r * 2, y - r * 2 - 1, w + 6 - r * 4, 2, '#f8fafc');
    }
    // Warm glowing arched windows & red door
    rect(midCtx, x + 5, y + 6, 8, 8, '#fde047');
    rect(midCtx, x + 8, y + 6, 2, 8, '#78350f');
    rect(midCtx, x + 5, y + 9, 8, 2, '#78350f');
    if (w >= 40) {
      rect(midCtx, x + w - 13, y + 6, 8, 8, '#fde047');
      rect(midCtx, x + w - 10, y + 6, 2, 8, '#78350f');
      rect(midCtx, x + Math.floor(w / 2) - 4, y + h - 13, 8, 13, '#b91c1c');
      // Wreath on door
      rect(midCtx, x + Math.floor(w / 2) - 2, y + h - 10, 4, 4, '#22c55e');
    }
  };

  drawCottage(4, 102, 46, 30, '#7c2d12');
  drawCottage(268, 102, 48, 30, '#6b21a8');
  drawCottage(108, 108, 34, 22, '#9a3412');
  drawCottage(180, 108, 34, 22, '#7c2d12');

  // Grand illuminated Christmas Trees on left-mid & right-mid (leaving center clear for characters!)
  const ornamentColors = ['#ef4444', '#facc15', '#38bdf8', '#f472b6', '#ffffff'];
  const drawChristmasTree = (cx: number, baseY: number, scale: number) => {
    // Trunk
    rect(midCtx, cx - 3 * scale, baseY - 8 * scale, 6 * scale, 10 * scale, '#451a03');
    // Layered evergreen boughs with snow frost
    const tiers = [
      { dy: 12, w: 34, h: 12 },
      { dy: 22, w: 28, h: 11 },
      { dy: 31, w: 22, h: 10 },
      { dy: 39, w: 15, h: 9 },
      { dy: 46, w: 8, h: 8 },
    ];
    for (let t = 0; t < tiers.length; t += 1) {
      const tier = tiers[t];
      const tw = Math.round(tier.w * scale);
      const th = Math.round(tier.h * scale);
      const ty = Math.round(baseY - tier.dy * scale);
      rect(midCtx, cx - tw / 2, ty, tw, th, '#14532d');
      rect(midCtx, cx - tw / 2 + 2, ty + 1, tw - 4, Math.max(2, th - 4), '#15803d');
      // Snow frosting on bough tips
      rect(midCtx, cx - tw / 2, ty + th - 2, 4, 2, '#f8fafc');
      rect(midCtx, cx + tw / 2 - 4, ty + th - 2, 4, 2, '#f8fafc');
      // Colorful glowing Christmas ornaments
      const count = Math.max(1, 3 - Math.floor(t / 2));
      for (let o = 0; o < count; o += 1) {
        const ox = cx - Math.floor(tw * 0.3) + o * Math.max(4, Math.floor((tw * 0.6) / Math.max(1, count - 1)));
        const oy = ty + Math.floor(th * 0.45);
        rect(midCtx, ox, oy, 2, 2, ornamentColors[(t + o) % ornamentColors.length]);
      }
    }
    // Golden star topper
    const starY = Math.round(baseY - 52 * scale);
    rect(midCtx, cx - 3, starY, 6, 2, '#fde047');
    rect(midCtx, cx - 1, starY - 2, 2, 6, '#fde047');
    rect(midCtx, cx - 1, starY, 2, 2, '#ffffff');
    // Wrapped gift boxes beneath tree
    rect(midCtx, cx - 12, baseY - 5, 8, 6, '#ef4444');
    rect(midCtx, cx - 9, baseY - 5, 2, 6, '#facc15');
    rect(midCtx, cx + 5, baseY - 6, 9, 7, '#38bdf8');
    rect(midCtx, cx + 8, baseY - 6, 2, 7, '#f43f5e');
  };

  drawChristmasTree(68, 134, 1.0);
  drawChristmasTree(250, 134, 1.0);

  // Festive overhead string lights garland across top corners
  for (let x = 10; x < 312; x += 14) {
    const sag = Math.round(Math.sin((x / 320) * Math.PI) * 10);
    rect(midCtx, x, 24 + sag, 14, 1, '#334155');
    rect(midCtx, x + 5, 25 + sag, 3, 3, ornamentColors[Math.floor(x / 14) % ornamentColors.length]);
  }

  // FOREGROUND LAYER: Snow-covered festive plaza (wide open center for characters & logo)
  rect(fgCtx, 0, 134, 320, 46, '#e2e8f0');
  rect(fgCtx, 0, 134, 320, 4, '#ffffff');
  rect(fgCtx, 0, 158, 320, 22, '#cbd5e1');
  // Subtle snowy cobblestone plaza center path
  rect(fgCtx, 96, 140, 128, 22, '#94a3b8');
  rect(fgCtx, 100, 142, 120, 18, '#cbd5e1');
  // Vintage festive lampposts with red ribbon bows on far edges
  for (const lx of [22, 296]) {
    rect(fgCtx, lx, 94, 3, 44, '#1e293b');
    rect(fgCtx, lx - 3, 90, 9, 5, '#fef08a');
    rect(fgCtx, lx - 1, 106, 5, 3, '#ef4444'); // festive red bow
    rect(fgCtx, lx - 2, 109, 7, 2, '#22c55e'); // holly sprig
  }
  // Cute pixel snowman on far-left edge (unobtrusive)
  rect(fgCtx, 36, 130, 10, 9, '#f8fafc');
  rect(fgCtx, 38, 123, 6, 7, '#ffffff');
  rect(fgCtx, 37, 129, 8, 2, '#ef4444'); // red scarf
  rect(fgCtx, 40, 125, 2, 1, '#f97316'); // carrot nose
  rect(fgCtx, 38, 120, 6, 3, '#0f172a'); // top hat
}

function drawValparaisoAvenueLayers(
  farCtx: CanvasRenderingContext2D,
  midCtx: CanvasRenderingContext2D,
  fgCtx: CanvasRenderingContext2D,
  pal: VariantPalette,
): void {
  rect(farCtx, 0, 74, 110, 50, pal.farShadow);
  rect(farCtx, 95, 64, 130, 60, pal.farMain);
  rect(farCtx, 215, 76, 110, 48, pal.farShadow);

  const buildings = [
    { x: 4, w: 46, h: 78, col: '#b45309', awning: '#22c55e' },
    { x: 54, w: 48, h: 68, col: '#1d4ed8', awning: '#f43f5e' },
    { x: 108, w: 50, h: 62, col: '#7e22ce', awning: '#38bdf8' },
    { x: 164, w: 48, h: 66, col: '#0f766e', awning: '#facc15' },
    { x: 218, w: 46, h: 74, col: '#be123c', awning: '#22c55e' },
    { x: 268, w: 48, h: 80, col: '#334155', awning: '#fb923c' },
  ];
  for (const b of buildings) {
    const top = 126 - b.h;
    rect(midCtx, b.x, top, b.w, b.h, b.col);
    rect(midCtx, b.x - 1, top, b.w + 2, 4, '#0f172a');
    for (let wy = top + 10; wy < 102; wy += 16) {
      for (let wx = b.x + 6; wx < b.x + b.w - 10; wx += 12) {
        rect(midCtx, wx, wy, 7, 9, pal.lightsOn ? pal.windowGlow : '#93c5fd');
      }
    }
    rect(midCtx, b.x + 2, 108, b.w - 4, 5, b.awning);
    rect(midCtx, b.x + 4, 113, b.w - 8, 13, pal.lightsOn ? '#fef3c7' : '#1e293b');
  }

  rect(midCtx, 26, 118, 34, 13, '#f59e0b');
  rect(midCtx, 30, 121, 8, 5, '#bae6fd');
  rect(midCtx, 42, 121, 8, 5, '#bae6fd');
  rect(midCtx, 30, 130, 6, 4, '#09090b');
  rect(midCtx, 48, 130, 6, 4, '#09090b');

  rect(fgCtx, 0, 128, 320, 18, '#64748b');
  rect(fgCtx, 0, 128, 320, 2, '#94a3b8');
  rect(fgCtx, 0, 146, 320, 34, '#1e293b');
  for (let x = 12; x < 310; x += 28) {
    rect(fgCtx, x, 160, 14, 3, '#facc15');
  }

  rect(fgCtx, 294, 88, 3, 42, '#0f172a');
  rect(fgCtx, 291, 82, 9, 18, '#1e293b');
  rect(fgCtx, 294, 84, 3, 3, '#ef4444');
  rect(fgCtx, 294, 89, 3, 3, '#facc15');
  rect(fgCtx, 294, 94, 3, 3, '#22c55e');

  rect(fgCtx, 14, 88, 3, 42, '#0f172a');
  rect(fgCtx, 11, 84, 9, 5, pal.lightsOn ? '#fde047' : '#cbd5e1');
}

function drawMountainsLayers(
  farCtx: CanvasRenderingContext2D,
  midCtx: CanvasRenderingContext2D,
  fgCtx: CanvasRenderingContext2D,
  pal: VariantPalette,
): void {
  const peaks = [
    { cx: 52, top: 44, baseW: 112 },
    { cx: 148, top: 32, baseW: 130 },
    { cx: 256, top: 48, baseW: 116 },
  ];
  for (const pk of peaks) {
    const steps = 22;
    for (let s = 0; s < steps; s += 1) {
      const y = pk.top + s * 4;
      const w = Math.round(((s + 1) / steps) * pk.baseW);
      rect(farCtx, pk.cx - w / 2, y, w, 5, pal.farMain);
      rect(farCtx, pk.cx, y, w / 2, 5, pal.farShadow);
      if (s < 6) {
        rect(farCtx, pk.cx - w / 2, y, w, 4, pal.farSnow);
      }
    }
  }

  rect(midCtx, 0, 116, 320, 26, pal.waterTop);
  rect(midCtx, 0, 128, 320, 16, pal.waterBot);
  rect(midCtx, 258, 86, 12, 34, '#7dd3fc');
  rect(midCtx, 262, 86, 4, 34, '#e0f2fe');
  for (const tx of [12, 26, 40, 58, 224, 240, 282, 298]) {
    rect(midCtx, tx + 4, 112, 3, 10, '#451a03');
    rect(midCtx, tx, 102, 11, 11, pal.midDark);
    rect(midCtx, tx + 2, 94, 7, 9, pal.midMain);
    rect(midCtx, tx + 4, 88, 3, 7, pal.midAccent);
  }

  rect(fgCtx, 0, 138, 320, 42, pal.groundMain);
  rect(fgCtx, 0, 138, 320, 4, pal.groundLine);
  rect(fgCtx, 0, 156, 320, 24, pal.groundDark);
  rect(fgCtx, 18, 142, 14, 7, '#64748b');
  rect(fgCtx, 286, 141, 16, 8, '#475569');
}

function drawBeachLayers(
  farCtx: CanvasRenderingContext2D,
  midCtx: CanvasRenderingContext2D,
  fgCtx: CanvasRenderingContext2D,
  pal: VariantPalette,
): void {
  rect(farCtx, 36, 98, 56, 12, pal.farMain);
  rect(farCtx, 48, 92, 30, 8, pal.farShadow);
  rect(farCtx, 224, 96, 66, 14, pal.farMain);
  rect(farCtx, 240, 88, 34, 10, pal.farShadow);

  rect(midCtx, 0, 106, 320, 34, pal.waterTop);
  rect(midCtx, 0, 124, 320, 18, pal.waterBot);
  for (let i = 0; i < 18; i += 1) {
    rect(midCtx, (i * 34 + 6) % 304, 110 + (i % 4) * 6, 14, 2, pal.waterGlint);
  }
  rect(midCtx, 254, 120, 66, 6, '#78350f');
  rect(midCtx, 264, 126, 4, 14, '#451a03');
  rect(midCtx, 294, 126, 4, 14, '#451a03');

  const sandMain = pal.lightsOn ? '#92734b' : '#f5d08a';
  const sandDark = pal.lightsOn ? '#6e5435' : '#d9a75a';
  rect(fgCtx, 0, 136, 320, 44, sandMain);
  rect(fgCtx, 0, 136, 320, 3, '#e0f2fe');
  rect(fgCtx, 0, 156, 320, 24, sandDark);

  const drawPalm = (baseX: number, dir: number) => {
    for (let i = 0; i < 10; i += 1) {
      rect(fgCtx, baseX + dir * Math.floor(i * 0.8), 134 - i * 6, 5, 7, '#78350f');
    }
    const topX = baseX + dir * 7;
    const topY = 74;
    rect(fgCtx, topX - 18, topY, 40, 5, '#15803d');
    rect(fgCtx, topX - 12, topY - 5, 28, 5, '#22c55e');
    rect(fgCtx, topX - 22, topY + 4, 14, 4, '#166534');
    rect(fgCtx, topX + 12, topY + 4, 14, 4, '#166534');
  };
  drawPalm(18, 1);
  drawPalm(294, -1);
}

function drawMeadowLayers(
  farCtx: CanvasRenderingContext2D,
  midCtx: CanvasRenderingContext2D,
  fgCtx: CanvasRenderingContext2D,
  pal: VariantPalette,
): void {
  rect(farCtx, 0, 92, 160, 40, pal.farMain);
  rect(farCtx, 24, 84, 90, 12, pal.farMain);
  rect(farCtx, 140, 88, 180, 44, pal.farShadow);
  rect(farCtx, 180, 78, 100, 14, pal.farShadow);

  rect(midCtx, 0, 114, 320, 28, pal.midMain);
  rect(midCtx, 38, 82, 18, 36, '#d97706');
  rect(midCtx, 40, 76, 14, 6, '#991b1b');
  rect(midCtx, 45, 74, 4, 24, '#f8fafc');
  rect(midCtx, 35, 84, 24, 4, '#f8fafc');
  rect(midCtx, 254, 98, 36, 20, '#b91c1c');
  rect(midCtx, 250, 92, 44, 7, '#451a03');
  rect(midCtx, 266, 106, 10, 12, pal.lightsOn ? pal.windowGlow : '#fef3c7');

  rect(fgCtx, 0, 134, 320, 46, pal.groundMain);
  rect(fgCtx, 0, 152, 320, 28, pal.groundDark);
  rect(fgCtx, 118, 138, 84, 20, pal.lightsOn ? '#574636' : '#b48a5a');
  const flowerColors = ['#facc15', '#f472b6', '#38bdf8', '#ffffff'];
  for (let i = 0; i < 12; i += 1) {
    const fx = i < 6 ? 12 + i * 14 : 228 + (i - 6) * 14;
    rect(fgCtx, fx, 142 + (i % 3) * 6, 3, 3, flowerColors[i % flowerColors.length]);
  }
}

function drawSpaceLayers(
  farCtx: CanvasRenderingContext2D,
  midCtx: CanvasRenderingContext2D,
  fgCtx: CanvasRenderingContext2D,
  pal: VariantPalette,
): void {
  rect(farCtx, 130, 42, 54, 4, '#94a3b8');
  rect(farCtx, 152, 36, 10, 16, '#cbd5e1');
  rect(farCtx, 134, 34, 12, 20, '#1d4ed8');
  rect(farCtx, 168, 34, 12, 20, '#1d4ed8');
  rect(farCtx, 0, 104, 320, 30, pal.farShadow);
  rect(farCtx, 40, 96, 90, 12, pal.farMain);
  rect(farCtx, 210, 94, 80, 14, pal.farMain);

  rect(midCtx, 0, 118, 320, 24, pal.midDark);
  rect(midCtx, 30, 122, 26, 6, pal.midMain);
  rect(midCtx, 244, 120, 32, 7, pal.midMain);

  rect(fgCtx, 0, 136, 320, 44, pal.groundMain);
  rect(fgCtx, 0, 136, 320, 3, pal.groundLine);
  rect(fgCtx, 0, 156, 320, 24, pal.groundDark);
  rect(fgCtx, 24, 146, 22, 6, '#334155');
  rect(fgCtx, 270, 144, 26, 7, '#334155');
}

function drawTheaterLayers(
  farCtx: CanvasRenderingContext2D,
  midCtx: CanvasRenderingContext2D,
  fgCtx: CanvasRenderingContext2D,
  pal: VariantPalette,
): void {
  rect(farCtx, 0, 0, 320, 140, pal.skyTop);
  rect(farCtx, 0, 0, 320, 14, '#1e293b');
  for (let x = 44; x <= 276; x += 58) {
    rect(farCtx, x, 10, 12, 8, '#334155');
    rect(farCtx, x + 2, 16, 8, 4, '#fef08a');
  }
  farCtx.fillStyle = pal.lightsOn ? 'rgba(250, 204, 21, 0.14)' : 'rgba(254, 240, 138, 0.22)';
  for (const x of [72, 160, 248]) {
    farCtx.beginPath();
    farCtx.moveTo(x - 6, 18);
    farCtx.lineTo(x + 6, 18);
    farCtx.lineTo(x + 42, 142);
    farCtx.lineTo(x - 42, 142);
    farCtx.closePath();
    farCtx.fill();
  }

  rect(midCtx, 0, 0, 320, 16, '#991b1b');
  rect(midCtx, 0, 14, 320, 4, '#facc15');
  for (let fold = 0; fold < 4; fold += 1) {
    rect(midCtx, fold * 10, 16, 8, 126, fold % 2 === 0 ? '#b91c1c' : '#7f1d1d');
    rect(midCtx, 312 - fold * 10, 16, 8, 126, fold % 2 === 0 ? '#b91c1c' : '#7f1d1d');
  }

  rect(fgCtx, 0, 134, 320, 46, '#78350f');
  rect(fgCtx, 0, 134, 320, 4, '#b45309');
  for (let y = 144; y < 180; y += 8) {
    rect(fgCtx, 0, y, 320, 1, '#451a03');
  }
  for (let x = 20; x < 305; x += 28) {
    rect(fgCtx, x, 171, 8, 5, '#fef08a');
  }
}

function drawMusicStageLayers(
  farCtx: CanvasRenderingContext2D,
  midCtx: CanvasRenderingContext2D,
  fgCtx: CanvasRenderingContext2D,
  pal: VariantPalette,
): void {
  rect(farCtx, 48, 22, 224, 96, '#090d1a');
  rect(farCtx, 46, 20, 228, 4, '#38bdf8');
  const eqColors = ['#22c55e', '#38bdf8', '#a855f7', '#ec4899', '#facc15'];
  for (let i = 0; i < 16; i += 1) {
    const h = 18 + ((i * 23) % 52);
    rect(farCtx, 58 + i * 13, 114 - h, 9, h, eqColors[i % eqColors.length]);
  }

  for (const sx of [6, 278]) {
    rect(midCtx, sx, 16, 36, 122, '#1e293b');
    rect(midCtx, sx + 4, 24, 28, 24, '#0f172a');
    rect(midCtx, sx + 10, 30, 16, 12, '#334155');
    rect(midCtx, sx + 4, 56, 28, 28, '#0f172a');
    rect(midCtx, sx + 10, 62, 16, 16, '#334155');
    rect(midCtx, sx + 4, 92, 28, 32, '#0f172a');
    rect(midCtx, sx + 10, 98, 16, 20, '#334155');
  }
  rect(midCtx, 0, 8, 320, 8, '#1e293b');
  for (let i = 0; i < 10; i += 1) {
    rect(midCtx, 22 + i * 30, 14, 8, 5, eqColors[i % eqColors.length]);
  }

  rect(fgCtx, 0, 134, 320, 46, pal.groundMain);
  rect(fgCtx, 0, 134, 320, 3, pal.groundLine);
  for (let x = 0; x < 320; x += 20) {
    rect(fgCtx, x, 137, 1, 43, 'rgba(56, 189, 248, 0.22)');
  }
  for (let y = 148; y < 180; y += 12) {
    rect(fgCtx, 0, y, 320, 1, 'rgba(168, 85, 247, 0.25)');
  }
}

/**
 * 32-bit Hi-Bit HD Detail Pass (640x360):
 * Adds smooth specular water glints, luminous lamp/window/tree halos, architectural micro-trims,
 * and rich depth shading that distinguish 32-bit scenarios from classic 16-bit editions.
 */
function apply32BitEnhancementPass(
  theme: string,
  farCtx: CanvasRenderingContext2D,
  midCtx: CanvasRenderingContext2D,
  fgCtx: CanvasRenderingContext2D,
  pal: VariantPalette,
): void {
  // Subtle depth highlight on foreground floor rim across all themes
  const fgRim = fgCtx.createLinearGradient(0, 266, 0, 360);
  fgRim.addColorStop(0, 'rgba(255, 255, 255, 0.08)');
  fgRim.addColorStop(0.25, 'rgba(255, 255, 255, 0)');
  fgRim.addColorStop(1, 'rgba(0, 0, 0, 0.24)');
  fgCtx.fillStyle = fgRim;
  fgCtx.fillRect(0, 272, DEMO_INTERNAL_W_32, 88);

  if (theme === 'valparaiso_port') {
    // Smooth Pacific Ocean gradient shimmer + double-density water glints
    const waterGrad = midCtx.createLinearGradient(0, 216, 0, 290);
    waterGrad.addColorStop(0, 'rgba(255, 255, 255, 0.14)');
    waterGrad.addColorStop(0.5, 'rgba(56, 189, 248, 0.06)');
    waterGrad.addColorStop(1, 'rgba(2, 6, 23, 0.28)');
    midCtx.fillStyle = waterGrad;
    midCtx.fillRect(0, 216, DEMO_INTERNAL_W_32, 74);

    for (let i = 0; i < 42; i += 1) {
      const gx = (i * 37 + 13) % 618;
      const gy = 220 + (i % 7) * 8;
      rect(midCtx, gx, gy, 14 + (i % 4) * 5, 1, 'rgba(254, 249, 195, 0.55)');
    }
    // Warm porteño hillside lights & pier lamp halos
    if (pal.lightsOn) {
      for (let i = 0; i < 22; i += 1) {
        drawGlowHalo(
          farCtx,
          20 + i * 28,
          150 + (i % 3) * 20,
          14,
          'rgba(253, 224, 71, 0.28)',
          'rgba(253, 224, 71, 0)',
        );
      }
      drawGlowHalo(fgCtx, 59, 184, 34, 'rgba(253, 224, 71, 0.48)', 'rgba(253, 224, 71, 0)');
      drawGlowHalo(fgCtx, 583, 184, 34, 'rgba(253, 224, 71, 0.48)', 'rgba(253, 224, 71, 0)');
    }
    // Fine 32-bit pier plank grain
    for (let y = 282; y < 358; y += 12) {
      rect(fgCtx, 0, y, DEMO_INTERNAL_W_32, 1, 'rgba(255, 255, 255, 0.08)');
    }
  } else if (theme === 'christmas') {
    // Warm golden glows on cottage windows, Christmas tree stars, and festive lampposts
    drawGlowHalo(midCtx, 136, 164, 34, 'rgba(254, 240, 138, 0.52)', 'rgba(254, 240, 138, 0)');
    drawGlowHalo(midCtx, 500, 164, 34, 'rgba(254, 240, 138, 0.52)', 'rgba(254, 240, 138, 0)');
    for (const [cx, cy] of [
      [26, 224],
      [76, 224],
      [234, 232],
      [378, 232],
      [554, 224],
      [604, 224],
    ]) {
      drawGlowHalo(midCtx, cx, cy, 26, 'rgba(253, 224, 71, 0.36)', 'rgba(253, 224, 71, 0)');
    }
    // String lights warm bokeh halos across overhead garland
    const bokehCols = [
      'rgba(239, 68, 68, 0.42)',
      'rgba(250, 204, 21, 0.42)',
      'rgba(56, 189, 248, 0.42)',
      'rgba(244, 114, 182, 0.42)',
    ];
    for (let i = 0; i < 20; i += 1) {
      const gx = 24 + i * 30;
      const gy = 52 + Math.round(Math.sin((gx / 640) * Math.PI) * 20);
      drawGlowHalo(midCtx, gx, gy, 14, bokehCols[i % bokehCols.length], 'rgba(0,0,0,0)');
    }
    drawGlowHalo(fgCtx, 47, 184, 38, 'rgba(254, 240, 138, 0.52)', 'rgba(254, 240, 138, 0)');
    drawGlowHalo(fgCtx, 595, 184, 38, 'rgba(254, 240, 138, 0.52)', 'rgba(254, 240, 138, 0)');
    // Sparkly snow glints across plaza floor
    for (let i = 0; i < 40; i += 1) {
      rect(fgCtx, (i * 47 + 15) % 634, 276 + (i % 8) * 9, 2, 2, '#ffffff');
    }
  } else if (theme === 'valparaiso_avenue') {
    if (pal.lightsOn) {
      drawGlowHalo(fgCtx, 31, 174, 36, 'rgba(253, 224, 71, 0.45)', 'rgba(253, 224, 71, 0)');
      drawGlowHalo(fgCtx, 591, 190, 24, 'rgba(34, 197, 94, 0.35)', 'rgba(34, 197, 94, 0)');
      for (let x = 40; x < 600; x += 108) {
        drawGlowHalo(midCtx, x, 236, 30, 'rgba(254, 243, 199, 0.26)', 'rgba(254, 243, 199, 0)');
      }
    }
  } else if (theme === 'music_stage' || theme === 'theater') {
    const beamColors =
      theme === 'music_stage'
        ? ['rgba(56, 189, 248, 0.24)', 'rgba(168, 85, 247, 0.24)', 'rgba(236, 72, 153, 0.24)']
        : ['rgba(254, 240, 138, 0.22)', 'rgba(250, 204, 21, 0.22)', 'rgba(254, 240, 138, 0.22)'];
    for (let i = 0; i < 3; i += 1) {
      drawGlowHalo(farCtx, 144 + i * 176, 44, 72, beamColors[i], 'rgba(0,0,0,0)');
    }
    drawGlowHalo(fgCtx, 320, 310, 180, 'rgba(255,255,255,0.08)', 'rgba(0,0,0,0)');
  } else {
    // Mountains, Beach, Meadow, Space: atmospheric horizon mist & crisp specular flecks
    const mist = farCtx.createLinearGradient(0, 190, 0, 270);
    mist.addColorStop(0, 'rgba(255,255,255,0)');
    mist.addColorStop(1, 'rgba(255,255,255,0.12)');
    farCtx.fillStyle = mist;
    farCtx.fillRect(0, 190, DEMO_INTERNAL_W_32, 80);

    for (let i = 0; i < 28; i += 1) {
      rect(
        midCtx,
        (i * 43 + 19) % 624,
        228 + (i % 5) * 9,
        10,
        1,
        'rgba(255,255,255,0.28)',
      );
    }
  }
}

const bundleCache = new Map<string, GeneratedDemoSceneBundle>();

export function getDemoSceneBundle(
  sceneId: string,
  demoThemeKey: string,
  variant: LightingVariantId,
): GeneratedDemoSceneBundle | null {
  if (typeof document === 'undefined') return null;

  const cacheKey = `${sceneId}:${variant}`;
  const cached = bundleCache.get(cacheKey);
  if (cached) return cached;

  const is32Bit = sceneId.endsWith('_32bit');
  const pal = getPalette(variant);

  // First synthesize the 16-bit architectural/terrain layers at 320x180
  const [sky16, sky16Ctx] = makeCanvas(DEMO_INTERNAL_W, DEMO_INTERNAL_H);
  const [far16, far16Ctx] = makeCanvas(DEMO_INTERNAL_W, DEMO_INTERNAL_H);
  const [mid16, mid16Ctx] = makeCanvas(DEMO_INTERNAL_W, DEMO_INTERNAL_H);
  const [fg16, fg16Ctx] = makeCanvas(DEMO_INTERNAL_W, DEMO_INTERNAL_H);

  drawSkyBands(sky16Ctx, pal, demoThemeKey);

  switch (demoThemeKey) {
    case 'valparaiso_port':
      drawValparaisoPortLayers(far16Ctx, mid16Ctx, fg16Ctx, pal);
      break;
    case 'christmas':
      drawChristmasVillageLayers(far16Ctx, mid16Ctx, fg16Ctx, pal);
      break;
    case 'valparaiso_avenue':
      drawValparaisoAvenueLayers(far16Ctx, mid16Ctx, fg16Ctx, pal);
      break;
    case 'mountains':
      drawMountainsLayers(far16Ctx, mid16Ctx, fg16Ctx, pal);
      break;
    case 'beach':
      drawBeachLayers(far16Ctx, mid16Ctx, fg16Ctx, pal);
      break;
    case 'meadow':
      drawMeadowLayers(far16Ctx, mid16Ctx, fg16Ctx, pal);
      break;
    case 'space':
      drawSpaceLayers(far16Ctx, mid16Ctx, fg16Ctx, pal);
      break;
    case 'theater':
      drawTheaterLayers(far16Ctx, mid16Ctx, fg16Ctx, pal);
      break;
    case 'music_stage':
    default:
      drawMusicStageLayers(far16Ctx, mid16Ctx, fg16Ctx, pal);
      break;
  }

  let skyCanvas = sky16;
  let farCanvas = far16;
  let midCanvas = mid16;
  let fgCanvas = fg16;

  if (is32Bit) {
    // Upgrade to native 640x360 32-bit HD layered canvases
    const [sky32, sky32Ctx] = makeCanvas(DEMO_INTERNAL_W_32, DEMO_INTERNAL_H_32);
    const [far32, far32Ctx] = makeCanvas(DEMO_INTERNAL_W_32, DEMO_INTERNAL_H_32);
    const [mid32, mid32Ctx] = makeCanvas(DEMO_INTERNAL_W_32, DEMO_INTERNAL_H_32);
    const [fg32, fg32Ctx] = makeCanvas(DEMO_INTERNAL_W_32, DEMO_INTERNAL_H_32);

    drawSky32Bit(sky32Ctx, pal, demoThemeKey);

    // Crisp 2x transfer of layered pixel architecture/terrain
    far32Ctx.imageSmoothingEnabled = false;
    mid32Ctx.imageSmoothingEnabled = false;
    fg32Ctx.imageSmoothingEnabled = false;
    far32Ctx.drawImage(far16, 0, 0, DEMO_INTERNAL_W_32, DEMO_INTERNAL_H_32);
    mid32Ctx.drawImage(mid16, 0, 0, DEMO_INTERNAL_W_32, DEMO_INTERNAL_H_32);
    fg32Ctx.drawImage(fg16, 0, 0, DEMO_INTERNAL_W_32, DEMO_INTERNAL_H_32);

    // Apply 32-bit atmospheric lighting, halos, specular water & micro-detail
    apply32BitEnhancementPass(demoThemeKey, far32Ctx, mid32Ctx, fg32Ctx, pal);

    skyCanvas = sky32;
    farCanvas = far32;
    midCanvas = mid32;
    fgCanvas = fg32;
  }

  // Composite thumbnail preview (160x90 pixelated for 16-bit, 240x135 crisp HD for 32-bit)
  const thumb = document.createElement('canvas');
  thumb.width = is32Bit ? 240 : 160;
  thumb.height = is32Bit ? 135 : 90;
  const tCtx = thumb.getContext('2d');
  if (tCtx) {
    tCtx.imageSmoothingEnabled = is32Bit;
    tCtx.drawImage(skyCanvas, 0, 0, thumb.width, thumb.height);
    tCtx.drawImage(farCanvas, 0, 0, thumb.width, thumb.height);
    tCtx.drawImage(midCanvas, 0, 0, thumb.width, thumb.height);
    tCtx.drawImage(fgCanvas, 0, 0, thumb.width, thumb.height);
  }

  const bundle: GeneratedDemoSceneBundle = {
    sceneId,
    variant,
    layerCanvases: {
      sky: skyCanvas,
      far: farCanvas,
      mid: midCanvas,
      foreground: fgCanvas,
    },
    thumbnailDataUrl: thumb.toDataURL('image/png'),
  };

  bundleCache.set(cacheKey, bundle);
  return bundle;
}

const hdSceneImageCache = new Map<string, HTMLImageElement>();
let hdSceneHydratePromise: Promise<Record<string, HTMLImageElement>> | null = null;

/**
 * Loads all built-in High-Definition (Alta Calidad, non-pixel-art) scenario images asynchronously
 * and returns a map keyed by `hd_scene:<sceneId>` for SceneEngine and Stage 6 Video Export.
 */
export function hydrateBuiltInHdSceneAssets(): Promise<Record<string, HTMLImageElement>> {
  if (typeof window === 'undefined' || typeof Image === 'undefined') {
    return Promise.resolve({});
  }

  if (hdSceneHydratePromise) return hdSceneHydratePromise;

  const hdScenes = getBuiltInDemoSceneMetadata().filter(
    (s): s is SceneLibraryItem & { hdImageUrl: string } =>
      s.bitDepth === 'hd' && Boolean(s.hdImageUrl),
  );

  hdSceneHydratePromise = Promise.all(
    hdScenes.map(
      (scene) =>
        new Promise<[string, HTMLImageElement] | null>((resolve) => {
          const cached = hdSceneImageCache.get(scene.id);
          if (cached) {
            resolve([getHdSceneAssetKey(scene.id), cached]);
            return;
          }
          const img = new Image();
          img.crossOrigin = 'anonymous';
          img.onload = () => {
            hdSceneImageCache.set(scene.id, img);
            resolve([getHdSceneAssetKey(scene.id), img]);
          };
          img.onerror = () => resolve(null);
          img.src = scene.hdImageUrl;
        }),
    ),
  ).then((entries) => {
    const out: Record<string, HTMLImageElement> = {};
    for (const pair of entries) {
      if (pair) {
        out[pair[0]] = pair[1];
      }
    }
    return out;
  });

  return hdSceneHydratePromise;
}
