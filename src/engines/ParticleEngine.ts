/**
 * ParticleEngine — High-performance pixel-art particle & ambient effect simulation engine.
 * Covers all 5 effect families (Climate, Nature, Sky, Marine, Musical) on a single crisp canvas
 * with zero DOM particle nodes and automatic quality scaling (low / medium / high).
 */

import type {
  EnvironmentEffectCatalogEntry,
  EnvironmentEffectConfig,
  EnvironmentEffectType,
  RenderQualityLevel,
} from '../types/environmentEffect';

export interface ParticleItem {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  phase: number;
  life: number;
  maxLife: number;
  color: string;
}

export interface EffectRuntimeState {
  effectId: string;
  type: EnvironmentEffectType;
  particles: ParticleItem[];
  flashTimer: number;
  flashIntensity: number;
}

export const QUALITY_PARTICLE_MULTIPLIER: Record<RenderQualityLevel, number> = {
  low: 0.45,
  medium: 0.75,
  high: 1.0,
};

export const ENVIRONMENT_EFFECT_CATALOG: EnvironmentEffectCatalogEntry[] = [
  // Climate
  {
    type: 'rain',
    category: 'climate',
    label: 'Lluvia',
    defaultConfig: { intensity: 1.0, speed: 1.2, amount: 55, size: 1.0, opacity: 0.72, placement: 'front-characters' },
  },
  {
    type: 'heavy-rain',
    category: 'climate',
    label: 'Lluvia intensa',
    defaultConfig: { intensity: 1.4, speed: 1.8, amount: 95, size: 1.15, opacity: 0.85, placement: 'front-characters' },
  },
  {
    type: 'snow',
    category: 'climate',
    label: 'Nieve',
    defaultConfig: { intensity: 1.0, speed: 0.8, amount: 60, size: 1.2, opacity: 0.88, placement: 'front-characters' },
  },
  {
    type: 'wind',
    category: 'climate',
    label: 'Viento',
    defaultConfig: { intensity: 1.0, speed: 1.5, amount: 24, size: 1.1, opacity: 0.45, placement: 'front-characters' },
  },
  {
    type: 'fog',
    category: 'climate',
    label: 'Niebla',
    defaultConfig: { intensity: 0.9, speed: 0.5, amount: 14, size: 1.5, opacity: 0.35, placement: 'behind-characters' },
  },
  {
    type: 'storm',
    category: 'climate',
    label: 'Tormenta',
    defaultConfig: { intensity: 1.5, speed: 1.9, amount: 90, size: 1.2, opacity: 0.85, placement: 'front-characters' },
  },
  // Nature
  {
    type: 'leaves',
    category: 'nature',
    label: 'Hojas volando',
    defaultConfig: { intensity: 1.0, speed: 0.9, amount: 28, size: 1.2, opacity: 0.9, placement: 'front-characters' },
  },
  {
    type: 'petals',
    category: 'nature',
    label: 'Pétalos',
    defaultConfig: { intensity: 1.0, speed: 0.75, amount: 34, size: 1.1, opacity: 0.9, placement: 'front-characters' },
  },
  {
    type: 'fireflies',
    category: 'nature',
    label: 'Luciérnagas',
    defaultConfig: { intensity: 1.1, speed: 0.7, amount: 30, size: 1.1, opacity: 0.92, placement: 'front-characters' },
  },
  {
    type: 'butterflies',
    category: 'nature',
    label: 'Mariposas',
    defaultConfig: { intensity: 1.0, speed: 0.85, amount: 14, size: 1.2, opacity: 0.95, placement: 'behind-characters' },
  },
  {
    type: 'dust',
    category: 'nature',
    label: 'Polvo flotante',
    defaultConfig: { intensity: 0.8, speed: 0.5, amount: 40, size: 0.9, opacity: 0.5, placement: 'front-characters' },
  },
  {
    type: 'light-particles',
    category: 'nature',
    label: 'Partículas de luz',
    defaultConfig: { intensity: 1.1, speed: 0.8, amount: 36, size: 1.1, opacity: 0.85, placement: 'front-characters' },
  },
  // Sky
  {
    type: 'stars',
    category: 'sky',
    label: 'Estrellas',
    defaultConfig: { intensity: 1.0, speed: 0.8, amount: 55, size: 1.0, opacity: 0.9, placement: 'behind-characters' },
  },
  {
    type: 'shooting-stars',
    category: 'sky',
    label: 'Estrellas fugaces',
    defaultConfig: { intensity: 1.1, speed: 1.4, amount: 10, size: 1.1, opacity: 0.95, placement: 'behind-characters' },
  },
  {
    type: 'meteors',
    category: 'sky',
    label: 'Meteoritos',
    defaultConfig: { intensity: 1.2, speed: 1.5, amount: 12, size: 1.4, opacity: 0.95, placement: 'behind-characters' },
  },
  {
    type: 'clouds',
    category: 'sky',
    label: 'Nubes en movimiento',
    defaultConfig: { intensity: 0.9, speed: 0.55, amount: 10, size: 1.3, opacity: 0.65, placement: 'behind-characters' },
  },
  {
    type: 'lightning',
    category: 'sky',
    label: 'Relámpagos',
    defaultConfig: { intensity: 1.2, speed: 1.0, amount: 8, size: 1.2, opacity: 0.9, placement: 'behind-characters' },
  },
  {
    type: 'sparkles',
    category: 'sky',
    label: 'Destellos',
    defaultConfig: { intensity: 1.0, speed: 1.0, amount: 32, size: 1.1, opacity: 0.88, placement: 'front-characters' },
  },
  // Marine
  {
    type: 'waves',
    category: 'marine',
    label: 'Olas',
    defaultConfig: { intensity: 1.0, speed: 1.0, amount: 18, size: 1.2, opacity: 0.72, placement: 'behind-characters' },
  },
  {
    type: 'foam',
    category: 'marine',
    label: 'Espuma marina',
    defaultConfig: { intensity: 1.0, speed: 0.9, amount: 26, size: 1.1, opacity: 0.75, placement: 'behind-characters' },
  },
  {
    type: 'water-reflections',
    category: 'marine',
    label: 'Reflejos en agua',
    defaultConfig: { intensity: 1.0, speed: 0.9, amount: 30, size: 1.1, opacity: 0.65, placement: 'behind-characters' },
  },
  {
    type: 'seagulls',
    category: 'marine',
    label: 'Gaviotas volando',
    defaultConfig: { intensity: 1.0, speed: 0.85, amount: 10, size: 1.2, opacity: 0.95, placement: 'behind-characters' },
  },
  // Music
  {
    type: 'concert-lights',
    category: 'music',
    label: 'Luces de concierto',
    defaultConfig: { intensity: 1.1, speed: 1.0, amount: 16, size: 1.2, opacity: 0.62, placement: 'behind-characters' },
  },
  {
    type: 'moving-spotlights',
    category: 'music',
    label: 'Focos móviles',
    defaultConfig: { intensity: 1.1, speed: 1.1, amount: 12, size: 1.3, opacity: 0.55, placement: 'behind-characters' },
  },
  {
    type: 'flashes',
    category: 'music',
    label: 'Destellos de cámara',
    defaultConfig: { intensity: 1.0, speed: 1.2, amount: 18, size: 1.2, opacity: 0.82, placement: 'front-characters' },
  },
  {
    type: 'confetti',
    category: 'music',
    label: 'Confeti',
    defaultConfig: { intensity: 1.1, speed: 1.0, amount: 55, size: 1.2, opacity: 0.95, placement: 'front-characters' },
  },
  {
    type: 'fireworks',
    category: 'music',
    label: 'Fuegos artificiales',
    defaultConfig: { intensity: 1.2, speed: 1.1, amount: 36, size: 1.2, opacity: 0.92, placement: 'behind-characters' },
  },
  {
    type: 'stage-smoke',
    category: 'music',
    label: 'Humo de escenario',
    defaultConfig: { intensity: 1.0, speed: 0.6, amount: 16, size: 1.5, opacity: 0.42, placement: 'behind-characters' },
  },
  {
    type: 'light-beams',
    category: 'music',
    label: 'Rayos de luz',
    defaultConfig: { intensity: 1.0, speed: 0.9, amount: 10, size: 1.2, opacity: 0.5, placement: 'behind-characters' },
  },
  // Musical props, Audio Visualizers & Top-Center Title
  {
    type: 'vinyl-disc',
    category: 'music',
    label: 'Disco de Vinilo',
    defaultConfig: {
      intensity: 1.0,
      speed: 1.0,
      amount: 10,
      size: 1.0,
      opacity: 0.96,
      placement: 'front-characters',
      positionX: 14,
      positionY: 27,
      titleColor: '#ef4444',
    },
  },
  {
    type: 'cassette-tape',
    category: 'music',
    label: 'Cassette animado',
    defaultConfig: {
      intensity: 1.0,
      speed: 1.0,
      amount: 10,
      size: 1.0,
      opacity: 0.96,
      placement: 'front-characters',
      positionX: 16,
      positionY: 62,
      titleColor: '#f59e0b',
    },
  },
  {
    type: 'dvd-disc',
    category: 'music',
    label: 'Disco DVD rotando',
    defaultConfig: {
      intensity: 1.0,
      speed: 1.2,
      amount: 10,
      size: 1.0,
      opacity: 0.96,
      placement: 'front-characters',
      positionX: 86,
      positionY: 27,
      titleColor: '#38bdf8',
    },
  },
  {
    type: 'audio-wave',
    category: 'music',
    label: 'Onda visual de audio',
    defaultConfig: {
      intensity: 1.15,
      speed: 1.1,
      amount: 48,
      size: 1.0,
      opacity: 0.92,
      placement: 'front-characters',
      positionX: 50,
      positionY: 85,
      titleColor: '#38bdf8',
    },
  },
  {
    type: 'audio-bars',
    category: 'music',
    label: 'Barras de audio (EQ)',
    defaultConfig: {
      intensity: 1.15,
      speed: 1.15,
      amount: 28,
      size: 1.0,
      opacity: 0.92,
      placement: 'front-characters',
      positionX: 50,
      positionY: 94,
      titleColor: '#22c55e',
    },
  },
  {
    type: 'top-title',
    category: 'music',
    label: 'Título superior',
    defaultConfig: {
      intensity: 1.0,
      speed: 1.0,
      amount: 10,
      size: 1.0,
      opacity: 0.96,
      placement: 'front-characters',
      titleText: 'TÍTULO DEL VIDEOCLIP',
      titleColor: '#f8fafc',
      positionX: 50,
      positionY: 9,
    },
  },
];

export const SMOOTH_VECTOR_EFFECT_TYPES = new Set<EnvironmentEffectType>([
  'vinyl-disc',
  'cassette-tape',
  'dvd-disc',
  'audio-wave',
  'audio-bars',
  'top-title',
]);

export function isSmoothVectorEffect(type: EnvironmentEffectType): boolean {
  return SMOOTH_VECTOR_EFFECT_TYPES.has(type);
}

/**
 * Pure deterministic equalizer bar level calculation (0..1 per bar).
 * Uses real Web Audio frequency bins when provided and active, and falls back to
 * lively multi-band musical bounce driven by timeSec & audioPulse for preview/export.
 */
export function computeAudioBarLevels(
  barCount: number,
  timeSec: number,
  speed: number,
  intensity: number,
  audioPulse: number,
  frequencyBins?: Uint8Array | null,
): number[] {
  const count = Math.max(6, Math.min(64, Math.round(barCount)));
  const levels = new Array<number>(count);
  const hasRealAudio =
    Boolean(frequencyBins && frequencyBins.length >= 8) &&
    (() => {
      let peak = 0;
      for (let i = 0; i < Math.min(32, frequencyBins!.length); i += 1) {
        if (frequencyBins![i] > peak) peak = frequencyBins![i];
      }
      return peak > 6;
    })();

  const t = timeSec * Math.max(0.2, speed);
  const pulseBoost = 0.55 + Math.max(0, Math.min(1, audioPulse)) * 0.85;

  for (let i = 0; i < count; i += 1) {
    const norm = count > 1 ? i / (count - 1) : 0.5;
    // Slight bell-shaped musical envelope (stronger bass/mids, energetic highs)
    const arch = 0.65 + 0.35 * Math.sin(norm * Math.PI);
    let val = 0;

    if (hasRealAudio && frequencyBins) {
      const usableBins = Math.max(8, Math.floor(frequencyBins.length * 0.65));
      const binIdx = Math.min(usableBins - 1, Math.floor(Math.pow(norm, 1.25) * usableBins));
      const raw = (frequencyBins[binIdx] ?? 0) / 255;
      const neighbor = (frequencyBins[Math.min(usableBins - 1, binIdx + 1)] ?? 0) / 255;
      val = (raw * 0.72 + neighbor * 0.28) * intensity * 1.15;
    } else {
      const waveA = Math.abs(Math.sin(t * 4.4 + i * 0.55));
      const waveB = Math.abs(Math.cos(t * 7.2 - i * 0.92));
      const waveC = 0.5 + 0.5 * Math.sin(t * 2.6 + norm * Math.PI * 3.0);
      const kick = Math.pow(0.5 + 0.5 * Math.sin(t * 6.283), 3) * (1 - norm * 0.55);
      val = (waveA * 0.42 + waveB * 0.28 + waveC * 0.2 + kick * 0.38) * arch * pulseBoost * intensity;
    }

    levels[i] = Math.max(0.06, Math.min(1, val));
  }

  return levels;
}

/**
 * Pure deterministic waveform sample array (-1..1 per sample) for `audio-wave`.
 * Reads real time-domain PCM bytes when playing, or synthesizes a multi-harmonic audio wave.
 */
export function computeAudioWaveSamples(
  sampleCount: number,
  timeSec: number,
  speed: number,
  intensity: number,
  audioPulse: number,
  timeDomain?: Uint8Array | null,
): number[] {
  const count = Math.max(16, Math.min(128, Math.round(sampleCount)));
  const out = new Array<number>(count);

  let maxDev = 0;
  if (timeDomain && timeDomain.length >= 16) {
    for (let i = 0; i < timeDomain.length; i += 4) {
      const dev = Math.abs(timeDomain[i] - 128);
      if (dev > maxDev) maxDev = dev;
    }
  }
  const hasRealWave = maxDev > 3 && Boolean(timeDomain);
  const t = timeSec * Math.max(0.2, speed);
  const energy = 0.48 + Math.max(0, Math.min(1, audioPulse)) * 0.75;

  for (let i = 0; i < count; i += 1) {
    const u = count > 1 ? i / (count - 1) : 0.5;
    // Taper smoothly at left & right edges so the ribbon frames the stage gracefully
    const windowEnv = Math.sin(u * Math.PI);
    let sample = 0;

    if (hasRealWave && timeDomain) {
      const idx = Math.min(timeDomain.length - 1, Math.floor(u * (timeDomain.length - 1)));
      sample = ((timeDomain[idx] - 128) / 128) * 1.45 * intensity;
    } else {
      const carrier = Math.sin(u * Math.PI * 6 - t * 5.2) * 0.52;
      const harmonic2 = Math.sin(u * Math.PI * 13 + t * 8.4) * 0.28;
      const harmonic3 = Math.cos(u * Math.PI * 21 - t * 11.1) * 0.16;
      const beatMod = 0.65 + 0.35 * Math.sin(t * 4.5);
      sample = (carrier + harmonic2 + harmonic3) * beatMod * energy * intensity;
    }

    out[i] = Math.max(-1, Math.min(1, sample * windowEnv));
  }

  return out;
}

const PALETTES: Partial<Record<EnvironmentEffectType, string[]>> = {
  rain: ['#7dd3fc', '#bae6fd', '#38bdf8'],
  'heavy-rain': ['#7dd3fc', '#e0f2fe', '#38bdf8'],
  storm: ['#93c5fd', '#e0f2fe', '#60a5fa'],
  snow: ['#ffffff', '#e2e8f0', '#dbeafe'],
  wind: ['#cbd5e1', '#94a3b8'],
  fog: ['#cbd5e1', '#94a3b8'],
  leaves: ['#4ade80', '#f59e0b', '#fb923c', '#22c55e'],
  petals: ['#f9a8d4', '#fbcfe8', '#f472b6', '#ffffff'],
  fireflies: ['#fde047', '#bef264', '#4ade80'],
  butterflies: ['#f472b6', '#38bdf8', '#facc15', '#c084fc'],
  dust: ['#fef3c7', '#e2e8f0'],
  'light-particles': ['#38bdf8', '#c084fc', '#4ade80', '#fef08a'],
  stars: ['#ffffff', '#bae6fd', '#fef08a', '#e9d5ff'],
  'shooting-stars': ['#ffffff', '#7dd3fc', '#fef08a'],
  meteors: ['#fb923c', '#facc15', '#f87171', '#ffffff'],
  clouds: ['#e2e8f0', '#cbd5e1', '#f8fafc'],
  lightning: ['#ffffff', '#bae6fd'],
  sparkles: ['#fef08a', '#7dd3fc', '#f0abfc', '#ffffff'],
  waves: ['#38bdf8', '#7dd3fc', '#0ea5e9'],
  foam: ['#ffffff', '#e0f2fe'],
  'water-reflections': ['#fef08a', '#7dd3fc', '#ffffff'],
  seagulls: ['#f8fafc', '#cbd5e1'],
  'concert-lights': ['#22c55e', '#38bdf8', '#a855f7', '#ec4899'],
  'moving-spotlights': ['#38bdf8', '#a855f7', '#4ade80', '#facc15'],
  flashes: ['#ffffff', '#e0f2fe', '#fef08a'],
  confetti: ['#22c55e', '#38bdf8', '#f43f5e', '#facc15', '#a855f7', '#fb923c'],
  fireworks: ['#f43f5e', '#facc15', '#38bdf8', '#4ade80', '#c084fc'],
  'stage-smoke': ['#94a3b8', '#cbd5e1', '#a78bfa'],
  'light-beams': ['#38bdf8', '#c084fc', '#4ade80'],
};

function seededRand(seed: number): number {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

export function getEffectiveParticleCount(
  config: EnvironmentEffectConfig,
  quality: RenderQualityLevel,
): number {
  if (SMOOTH_VECTOR_EFFECT_TYPES.has(config.type)) {
    return 0;
  }
  const mul = QUALITY_PARTICLE_MULTIPLIER[quality] ?? 0.75;
  return Math.max(3, Math.round(config.amount * config.intensity * mul));
}

export function createParticleForEffect(
  type: EnvironmentEffectType,
  index: number,
  width: number,
  height: number,
  randomFn: () => number = Math.random,
): ParticleItem {
  const colors = PALETTES[type] ?? ['#ffffff'];
  const color = colors[index % colors.length];
  const r1 = randomFn();
  const r2 = randomFn();
  const r3 = randomFn();

  switch (type) {
    case 'rain':
    case 'heavy-rain':
    case 'storm':
      return {
        x: r1 * width,
        y: r2 * height,
        vx: type === 'storm' ? -95 - r3 * 60 : -28 - r3 * 24,
        vy: type === 'rain' ? 240 + r3 * 120 : 340 + r3 * 160,
        size: 1 + Math.floor(r3 * 2),
        alpha: 0.45 + r2 * 0.45,
        phase: r1 * Math.PI * 2,
        life: 0,
        maxLife: 4,
        color,
      };
    case 'snow':
      return {
        x: r1 * width,
        y: r2 * height,
        vx: -12 + r3 * 24,
        vy: 28 + r2 * 38,
        size: 2 + Math.floor(r3 * 3),
        alpha: 0.65 + r1 * 0.35,
        phase: r2 * Math.PI * 2,
        life: 0,
        maxLife: 8,
        color,
      };
    case 'wind':
      return {
        x: r1 * width,
        y: height * (0.12 + r2 * 0.76),
        vx: 140 + r3 * 120,
        vy: -4 + r1 * 8,
        size: 16 + r3 * 28,
        alpha: 0.25 + r2 * 0.35,
        phase: r3 * Math.PI * 2,
        life: 0,
        maxLife: 3,
        color,
      };
    case 'fog':
    case 'stage-smoke':
      return {
        x: r1 * width,
        y: type === 'stage-smoke' ? height * (0.68 + r2 * 0.28) : height * (0.42 + r2 * 0.5),
        vx: 10 + r3 * 16,
        vy: type === 'stage-smoke' ? -4 - r1 * 6 : 0,
        size: 48 + r3 * 72,
        alpha: 0.16 + r2 * 0.22,
        phase: r1 * Math.PI * 2,
        life: 0,
        maxLife: 10,
        color,
      };
    case 'leaves':
    case 'petals':
    case 'confetti':
      return {
        x: r1 * width,
        y: r2 * height,
        vx: type === 'confetti' ? -25 + r3 * 50 : 28 + r3 * 38,
        vy: type === 'confetti' ? 45 + r2 * 55 : 22 + r2 * 30,
        size: 3 + Math.floor(r3 * 3),
        alpha: 0.8 + r1 * 0.2,
        phase: r2 * Math.PI * 2,
        life: 0,
        maxLife: 6,
        color,
      };
    case 'fireflies':
    case 'dust':
    case 'light-particles':
    case 'sparkles':
      return {
        x: r1 * width,
        y: r2 * height,
        vx: -14 + r3 * 28,
        vy: type === 'light-particles' ? -18 - r2 * 22 : -10 + r1 * 20,
        size: 2 + Math.floor(r3 * 2),
        alpha: 0.5 + r2 * 0.5,
        phase: r1 * Math.PI * 2,
        life: 0,
        maxLife: 5,
        color,
      };
    case 'butterflies':
    case 'seagulls':
      return {
        x: r1 * width,
        y: height * (type === 'seagulls' ? 0.1 + r2 * 0.32 : 0.35 + r2 * 0.45),
        vx: (type === 'seagulls' ? 28 : 22) + r3 * 24,
        vy: 0,
        size: type === 'seagulls' ? 6 : 4,
        alpha: 0.92,
        phase: r1 * Math.PI * 2,
        life: 0,
        maxLife: 8,
        color,
      };
    case 'stars':
      return {
        x: seededRand(index * 3 + 1) * width,
        y: seededRand(index * 3 + 2) * height * 0.62,
        vx: 0,
        vy: 0,
        size: 1 + (index % 3 === 0 ? 1 : 0),
        alpha: 0.5 + r1 * 0.5,
        phase: r2 * Math.PI * 2,
        life: 0,
        maxLife: 10,
        color,
      };
    case 'shooting-stars':
    case 'meteors':
      return {
        x: r1 * width,
        y: r2 * height * 0.45,
        vx: type === 'meteors' ? 140 + r3 * 90 : 210 + r3 * 120,
        vy: type === 'meteors' ? 95 + r2 * 60 : 80 + r2 * 50,
        size: type === 'meteors' ? 4 : 2,
        alpha: 0.9,
        phase: r1 * Math.PI * 2,
        life: r2 * 3,
        maxLife: 2.2 + r3 * 2.4,
        color,
      };
    case 'clouds':
      return {
        x: r1 * width,
        y: height * (0.06 + r2 * 0.28),
        vx: 8 + r3 * 14,
        vy: 0,
        size: 32 + r3 * 40,
        alpha: 0.45 + r2 * 0.3,
        phase: r1 * Math.PI * 2,
        life: 0,
        maxLife: 12,
        color,
      };
    case 'waves':
    case 'foam':
    case 'water-reflections':
      return {
        x: r1 * width,
        y: height * (0.64 + r2 * 0.28),
        vx: type === 'water-reflections' ? 0 : 16 + r3 * 22,
        vy: 0,
        size: 10 + r3 * 18,
        alpha: 0.45 + r2 * 0.4,
        phase: r1 * Math.PI * 2,
        life: 0,
        maxLife: 6,
        color,
      };
    case 'fireworks': {
      const cx = width * (0.18 + (index % 5) * 0.16);
      const cy = height * (0.18 + ((index * 7) % 3) * 0.12);
      const angle = (index / 12) * Math.PI * 2 + r1;
      const spd = 25 + r3 * 55;
      return {
        x: cx,
        y: cy,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd,
        size: 2 + Math.floor(r2 * 2),
        alpha: 0.95,
        phase: r1 * Math.PI * 2,
        life: r2 * 2,
        maxLife: 1.6 + r3 * 1.2,
        color,
      };
    }
    default:
      // concert-lights, moving-spotlights, flashes, light-beams, lightning
      return {
        x: r1 * width,
        y: r2 * height * 0.5,
        vx: 0,
        vy: 0,
        size: 16 + r3 * 24,
        alpha: 0.65,
        phase: r1 * Math.PI * 2,
        life: r2 * 2,
        maxLife: 2 + r3 * 2,
        color,
      };
  }
}

/**
 * Pure deterministic update step for one effect's particle pool.
 */
export function stepEffectRuntime(
  runtime: EffectRuntimeState,
  config: EnvironmentEffectConfig,
  quality: RenderQualityLevel,
  deltaSec: number,
  width: number,
  height: number,
): EffectRuntimeState {
  const safeDt = Math.max(0, Math.min(0.1, deltaSec));
  const targetCount = getEffectiveParticleCount(config, quality);
  const particles = runtime.particles;

  while (particles.length < targetCount) {
    particles.push(createParticleForEffect(config.type, particles.length, width, height));
  }
  if (particles.length > targetCount) {
    particles.length = targetCount;
  }

  const speed = Math.max(0.2, Math.min(3, config.speed));

  for (let i = 0; i < particles.length; i += 1) {
    const p = particles[i];
    p.phase += safeDt * speed * 2.8;
    p.life += safeDt * speed;

    if (config.type === 'fireworks') {
      p.x += p.vx * safeDt * speed;
      p.y += p.vy * safeDt * speed;
      p.vy += 32 * safeDt;
      if (p.life >= p.maxLife) {
        const cx = width * (0.16 + ((i + Math.floor(p.phase)) % 5) * 0.17);
        const cy = height * (0.16 + ((i * 3) % 3) * 0.12);
        const angle = (i % 16) * ((Math.PI * 2) / 16);
        const spd = 28 + ((i * 19) % 45);
        p.x = cx;
        p.y = cy;
        p.vx = Math.cos(angle) * spd;
        p.vy = Math.sin(angle) * spd;
        p.life = 0;
      }
      continue;
    }

    if (config.type === 'snow' || config.type === 'leaves' || config.type === 'petals' || config.type === 'confetti') {
      p.x += (p.vx + Math.sin(p.phase) * 20) * safeDt * speed;
      p.y += p.vy * safeDt * speed;
    } else if (config.type === 'butterflies' || config.type === 'seagulls') {
      p.x += p.vx * safeDt * speed;
      p.y += Math.sin(p.phase * 1.4) * 18 * safeDt * speed;
    } else if (config.type === 'fireflies' || config.type === 'dust' || config.type === 'light-particles') {
      p.x += (p.vx + Math.cos(p.phase) * 12) * safeDt * speed;
      p.y += (p.vy + Math.sin(p.phase * 0.9) * 10) * safeDt * speed;
    } else {
      p.x += p.vx * safeDt * speed;
      p.y += p.vy * safeDt * speed;
    }

    // Wrap cleanly inside stage bounds
    if (p.x > width + 48) p.x = -36;
    if (p.x < -48) p.x = width + 36;
    if (p.y > height + 36) {
      p.y = -14;
      p.x = ((i * 73.1 + p.phase * 19) % Math.max(1, width));
    }
    if (p.y < -48) p.y = height + 18;
  }

  // Storm / Lightning flash pulse
  let flashTimer = runtime.flashTimer - safeDt * speed;
  let flashIntensity = Math.max(0, runtime.flashIntensity - safeDt * 3.8);
  if ((config.type === 'lightning' || config.type === 'storm') && flashTimer <= 0) {
    flashTimer = 2.4 + (Math.sin(particles[0]?.phase ?? 1) + 1) * 1.8;
    flashIntensity = Math.min(0.85, 0.45 * config.intensity);
  }

  return {
    effectId: config.id,
    type: config.type,
    particles,
    flashTimer,
    flashIntensity,
  };
}
