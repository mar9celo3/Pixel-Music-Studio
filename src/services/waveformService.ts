/**
 * waveformService — Real audio waveform peak extraction & beat marker detection.
 * Pure peak/beat math is decoupled from Web Audio decodeAudioData so it can be unit-tested in Node.
 */

import type { WaveformData } from '../types/timeline';

/**
 * Downsamples raw PCM channel samples into normalized [0..1] peak buckets.
 */
export function computeWaveformPeaksFromChannelData(
  channelData: Float32Array | number[],
  sampleCount = 240,
): number[] {
  const targetCount = Math.max(16, Math.min(1200, Math.floor(sampleCount)));
  const len = channelData.length;
  if (len === 0) {
    return Array.from({ length: targetCount }, () => 0.05);
  }

  const blockSize = Math.max(1, Math.floor(len / targetCount));
  const rawPeaks: number[] = [];
  let maxPeak = 0;

  for (let i = 0; i < targetCount; i += 1) {
    const start = i * blockSize;
    const end = Math.min(len, start + blockSize);
    let peak = 0;
    const stride = Math.max(1, Math.floor((end - start) / 64));
    for (let j = start; j < end; j += stride) {
      const abs = Math.abs(channelData[j] ?? 0);
      if (abs > peak) peak = abs;
    }
    rawPeaks.push(peak);
    if (peak > maxPeak) maxPeak = peak;
  }

  if (maxPeak <= 0.0001) {
    return rawPeaks.map(() => 0.06);
  }

  return rawPeaks.map((v) => Math.max(0.04, Math.min(1, Number((v / maxPeak).toFixed(3)))));
}

/**
 * Simple energy-peak beat marker estimator from normalized waveform peaks.
 * Returns beat timestamps in seconds (spaced at least 0.35s apart).
 */
export function detectBeatMarkersFromPeaks(peaks: number[], durationSec: number): number[] {
  if (peaks.length < 8 || durationSec <= 0.5) return [];

  const avg = peaks.reduce((acc, v) => acc + v, 0) / peaks.length;
  const threshold = Math.min(0.92, Math.max(0.32, avg * 1.35));
  const markers: number[] = [];
  let lastMarkerSec = -1;

  for (let i = 1; i < peaks.length - 1; i += 1) {
    const cur = peaks[i];
    if (cur >= threshold && cur >= peaks[i - 1] && cur >= peaks[i + 1]) {
      const timeSec = Math.round(((i / peaks.length) * durationSec) * 100) / 100;
      if (timeSec - lastMarkerSec >= 0.38) {
        markers.push(timeSec);
        lastMarkerSec = timeSec;
      }
    }
  }

  // Ensure useful fallback markers if audio is a constant sine/flat track
  if (markers.length === 0 && durationSec >= 1) {
    for (let t = 0.5; t < durationSec; t += 0.5) {
      markers.push(Math.round(t * 100) / 100);
    }
  }

  return markers;
}

/**
 * Decodes an imported browser audio File into real normalized waveform peaks via Web Audio API.
 * Gracefully falls back if a codec or headless browser cannot decode the buffer.
 */
export async function decodeAudioFileWaveform(
  file: File,
  fallbackDurationSec: number,
  sampleCount = 260,
): Promise<WaveformData> {
  const AudioCtx =
    typeof window !== 'undefined'
      ? window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
      : undefined;

  if (!AudioCtx) {
    return buildFallbackWaveform(file.name, fallbackDurationSec, sampleCount);
  }

  let ctx: AudioContext | null = null;
  try {
    const arrayBuffer = await file.arrayBuffer();
    ctx = new AudioCtx();
    const audioBuffer = await ctx.decodeAudioData(arrayBuffer.slice(0));
    const channelData = audioBuffer.getChannelData(0);
    const peaks = computeWaveformPeaksFromChannelData(channelData, sampleCount);
    const durationSec =
      Number.isFinite(audioBuffer.duration) && audioBuffer.duration > 0
        ? audioBuffer.duration
        : Math.max(1, fallbackDurationSec);
    const beatMarkersSec = detectBeatMarkersFromPeaks(peaks, durationSec);

    return {
      peaks,
      durationSec,
      sampleCount: peaks.length,
      beatMarkersSec,
      fileName: file.name,
    };
  } catch {
    return buildFallbackWaveform(file.name, fallbackDurationSec, sampleCount);
  } finally {
    if (ctx) {
      try {
        await ctx.close();
      } catch {
        // Ignore close errors
      }
    }
  }
}

function buildFallbackWaveform(
  fileName: string,
  durationSec: number,
  sampleCount: number,
): WaveformData {
  const safeDur = Math.max(1, durationSec || 10);
  const peaks: number[] = [];
  for (let i = 0; i < sampleCount; i += 1) {
    const t = i / sampleCount;
    const envelope = Math.sin(t * Math.PI);
    const pulse = 0.35 + 0.45 * Math.abs(Math.sin(i * 0.42)) + 0.15 * Math.abs(Math.cos(i * 1.17));
    peaks.push(Math.max(0.08, Math.min(1, Number((pulse * (0.35 + 0.65 * envelope)).toFixed(3)))));
  }
  return {
    peaks,
    durationSec: safeDur,
    sampleCount: peaks.length,
    beatMarkersSec: detectBeatMarkersFromPeaks(peaks, safeDur),
    fileName,
  };
}
