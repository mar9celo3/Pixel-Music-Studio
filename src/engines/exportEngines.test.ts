import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildAudioMixSchedule,
  computePerFrameEnergyFromPcm,
} from './AudioMixEngine';
import { DEFAULT_LIGHTING_SETTINGS } from './LightingEngine';
import { DEFAULT_PARALLAX_SETTINGS } from './ParallaxEngine';
import { computeExportStageViewport } from './VideoFrameRenderEngine';
import {
  buildAudioBitrateCandidates,
  buildExportFileName,
  buildHardwarePreferenceFallbackOrder,
  buildReviewCheckpoints,
  calculateExactFrameCount,
  computeAspectRatioLabel,
  computeDefaultVideoBitrateBps,
  computeFrameTimestampSec,
  createDefaultExportConfig,
  estimateExportFileSize,
  estimateExportMemory,
  formatWebCodecsAccelerationLabel,
  normalizeAudioEncoderBitrateBps,
  normalizeExportDimensions,
  validateExportProjectSnapshot,
} from '../services/exportConfigService';
import {
  applyVerifiedHardwareEncoders,
  buildFfmpegExportArgs,
  encodePcmToWavBytes,
  parseFfmpegEncodersOutput,
  resolveFfmpegVideoEncoder,
  validateFfmpegSessionRequest,
} from '../services/ffmpegCommandBuilder';
import { DEFAULT_SCENE_ANIMATION_SETTINGS } from '../services/sceneService';
import { DEFAULT_SUBTITLE_STYLE } from '../services/subtitleStyleService';
import {
  buildDemoTestComposition,
  createEmptyTimelineData,
} from '../services/timelineService';
import type { CodecSupportReport, ExportCompositionSnapshot } from '../types/export';

function makeBaseSnapshot(empty = false): ExportCompositionSnapshot {
  const demo = empty
    ? { timeline: createEmptyTimelineData(), generatedSubtitles: [] }
    : buildDemoTestComposition({
        audioFileName: null,
        audioDurationSec: 0,
        existingSubtitles: [],
      });

  return {
    projectName: 'Videoclip Valparaiso 16-bit',
    durationSec: demo.timeline.durationSec,
    sourceAspectRatio: '16:9',
    timeline: demo.timeline,
    subtitles: demo.generatedSubtitles ?? [],
    globalSubtitleStyle: DEFAULT_SUBTITLE_STYLE,
    sceneComposition: {
      sceneId: 'demo_valparaiso_hills',
      lighting: { ...DEFAULT_LIGHTING_SETTINGS, variant: 'sunset' },
      parallax: { ...DEFAULT_PARALLAX_SETTINGS },
      animation: { ...DEFAULT_SCENE_ANIMATION_SETTINGS },
      effects: [],
      quality: 'high',
      transitions: [],
      layers: [],
      showCharacterSafeZone: false,
    },
    sceneLibrary: [],
    characterLibrary: [],
    sceneAssetSources: {},
    characterAssetSources: {},
    mainAudioFile: null,
    mainAudioFileName: null,
  };
}

describe('Stage 6 Export Config & Deterministic Timing', () => {
  it('calculates exact deterministic frame counts (60s @ 30 FPS = 1800)', () => {
    assert.equal(calculateExactFrameCount(60, 30), 1800);
    assert.equal(calculateExactFrameCount(10, 24), 240);
    assert.equal(calculateExactFrameCount(10, 60), 600);
    assert.equal(calculateExactFrameCount(3, 25), 75);
  });

  it('computes monotonically increasing timestamps bounded by range', () => {
    const total = calculateExactFrameCount(10, 30);
    const first = computeFrameTimestampSec(0, total, 10, 30, 2.5);
    const mid = computeFrameTimestampSec(150, total, 10, 30, 2.5);
    const last = computeFrameTimestampSec(total - 1, total, 10, 30, 2.5);

    assert.equal(first, 2.5);
    assert.equal(mid, 7.5);
    assert.ok(last > mid && last < 12.5);
  });

  it('normalizes custom dimensions to even integers within codec bounds', () => {
    assert.deepEqual(normalizeExportDimensions(1281, 721), { width: 1280, height: 720 });
    assert.deepEqual(normalizeExportDimensions(100, 9999), { width: 256, height: 3840 });
    assert.deepEqual(normalizeExportDimensions(1080, 1920), { width: 1080, height: 1920 });
  });

  it('computes human-readable aspect ratios accurately', () => {
    assert.equal(computeAspectRatioLabel(1920, 1080), '16:9');
    assert.equal(computeAspectRatioLabel(1080, 1920), '9:16');
    assert.equal(computeAspectRatioLabel(1080, 1080), '1:1');
    assert.equal(computeAspectRatioLabel(1440, 1080), '4:3');
  });

  it('sanitizes filenames cleanly and appends correct extension', () => {
    assert.equal(buildExportFileName('Mi Canción: Demo 1.mp4', 'mp4', false), 'Mi_Canción__Demo_1.mp4');
    assert.equal(buildExportFileName('Mi Canción', 'webm', true), 'Mi_Canción_muestra.webm');
    assert.equal(buildExportFileName('   ', 'mp4', false), 'pixel_music_videoclip.mp4');
  });

  it('scales default bitrate sensibly with resolution, FPS, and quality profile', () => {
    const b720Eco = computeDefaultVideoBitrateBps(1280, 720, 24, 'economic');
    const b1080High = computeDefaultVideoBitrateBps(1920, 1080, 30, 'high');
    const b4kMax = computeDefaultVideoBitrateBps(3840, 2160, 60, 'maximum');
    assert.ok(b720Eco < b1080High);
    assert.ok(b1080High < b4kMax);
  });

  it('estimates file size range and memory assessment', () => {
    const cfg = createDefaultExportConfig('Demo', '16:9');
    const est = estimateExportFileSize(cfg, 60, true);
    assert.ok(est.minBytes < est.expectedBytes && est.expectedBytes < est.maxBytes);
    assert.ok(est.formattedExpected.startsWith('~'));

    const mem720 = estimateExportMemory({ ...cfg, width: 1280, height: 720 }, 15);
    assert.equal(mem720.level, 'ok');

    const mem4k = estimateExportMemory(
      { ...cfg, width: 3840, height: 2160, videoBitrateBps: 35_000_000 },
      180,
    );
    assert.ok(mem4k.level === 'caution' || mem4k.level === 'heavy');
  });

  it('extracts review checkpoints for start, middle, end, transition, effects, characters, subtitles', () => {
    const snap = makeBaseSnapshot(false);
    const cps = buildReviewCheckpoints(snap);
    const ids = cps.map((c) => c.id);
    assert.ok(ids.includes('start'));
    assert.ok(ids.includes('middle'));
    assert.ok(ids.includes('end'));
    assert.ok(ids.includes('transition'));
    assert.ok(ids.includes('effects'));
    assert.ok(ids.includes('characters'));
    assert.ok(ids.includes('subtitles'));
  });

  it('validates empty timeline as blocking error and unsupported codec as blocking error', () => {
    const emptySnap = makeBaseSnapshot(true);
    const cfg = createDefaultExportConfig('Empty', '16:9');
    const unsupportedCaps: CodecSupportReport = {
      webCodecsAvailable: false,
      mp4H264Supported: false,
      mp4H264CodecString: null,
      mp4Vp9Supported: false,
      mp4AacSupported: false,
      mp4OpusSupported: false,
      webmVp9Supported: false,
      webmVp8Supported: false,
      webmOpusSupported: false,
      mediaRecorderAvailable: false,
      mediaRecorderMp4Mime: null,
      mediaRecorderWebmMime: null,
      requestedHardwarePreference: 'prefer-hardware',
      hardwareAccelerationUsed: 'prefer-hardware',
      hardwareEncoderSupported: false,
      recommendedEngine: 'unsupported',
      resolvedVideoCodecLabel: 'No disponible',
      resolvedAudioCodecLabel: 'Sin audio',
      resolvedAccelerationLabel: 'GPU (Aceleración por hardware)',
      resolvedFormat: null,
      warningMessage: null,
    };

    const issues = validateExportProjectSnapshot(emptySnap, cfg, unsupportedCaps);
    assert.ok(issues.some((i) => i.id === 'empty-composition' && i.severity === 'error'));
    assert.ok(issues.some((i) => i.id === 'unsupported-codecs' && i.severity === 'error'));
  });
});

describe('Stage 6 Export Viewport Geometry (Zero Aspect Distortion)', () => {
  it('preserves 16:9 stage ratio inside 9:16 vertical export for fit & extended-bg modes', () => {
    const fitVp = computeExportStageViewport(1080, 1920, '16:9', 'fit');
    assert.equal(fitVp.stageW, 1080);
    assert.equal(fitVp.stageH, 608);
    assert.equal(fitVp.bgW, 1080);
    assert.equal(fitVp.bgH, 608);

    const extVp = computeExportStageViewport(1080, 1920, '16:9', 'extended-bg');
    assert.equal(extVp.bgW, 1080);
    assert.equal(extVp.bgH, 1920);
    assert.equal(extVp.stageW, 1080);
    assert.ok(extVp.stageH <= 1920 && extVp.stageH >= 608);
  });

  it('fills 16:9 output identically for 16:9 source', () => {
    const fillVp = computeExportStageViewport(1920, 1080, '16:9', 'fill');
    assert.equal(fillVp.stageX, 0);
    assert.equal(fillVp.stageY, 0);
    assert.equal(fillVp.stageW, 1920);
    assert.equal(fillVp.stageH, 1080);
    assert.equal(fillVp.bgW, 1920);
    assert.equal(fillVp.bgH, 1080);
  });

  it('handles 1:1 square output with crop mode centered cleanly', () => {
    const cropVp = computeExportStageViewport(1080, 1080, '16:9', 'crop');
    assert.equal(cropVp.stageH, 1080);
    assert.equal(cropVp.stageW, 1920);
    assert.equal(cropVp.stageX, -420);
    assert.equal(cropVp.stageY, 0);
  });
});

describe('Stage 6 Offline Audio Mix Schedule & Per-Frame Energy', () => {
  it('schedules overlapping clips, skips muted tracks/clips, and respects range trims', () => {
    const timeline = createEmptyTimelineData();
    const audioTrack = timeline.tracks.find((t) => t.type === 'audio')!;

    timeline.clips.push(
      {
        id: 'aud_1',
        trackId: audioTrack.id,
        type: 'audio',
        resourceId: 'a.mp3',
        name: 'Cancion A',
        startSec: 0,
        endSec: 8,
        durationSec: 8,
        visible: true,
        locked: false,
        audioConfig: {
          audioRole: 'main',
          fileName: 'a.mp3',
          sourceDurationSec: 12,
          trimStartSec: 1,
          volume: 0.9,
          fadeInSec: 0.5,
          fadeOutSec: 0.5,
          muted: false,
          loop: false,
        },
        keyframes: [],
      },
      {
        id: 'aud_muted',
        trackId: audioTrack.id,
        type: 'audio',
        resourceId: 'b.mp3',
        name: 'Silenciado',
        startSec: 2,
        endSec: 6,
        durationSec: 4,
        visible: true,
        locked: false,
        audioConfig: {
          audioRole: 'extra',
          fileName: 'b.mp3',
          sourceDurationSec: 6,
          trimStartSec: 0,
          volume: 1,
          fadeInSec: 0,
          fadeOutSec: 0,
          muted: true,
          loop: false,
        },
        keyframes: [],
      },
    );

    const schedule = buildAudioMixSchedule(timeline, 2, 4);
    assert.equal(schedule.length, 1);
    assert.equal(schedule[0].clipId, 'aud_1');
    assert.equal(schedule[0].outputStartSec, 0);
    assert.equal(schedule[0].sourceOffsetSec, 3); // trimStartSec(1) + (rangeStart(2) - clipStart(0))
    assert.equal(schedule[0].playDurationSec, 4);
    assert.ok(schedule[0].gainPoints.length >= 2);
    // Midpoint gain should equal 0.9 (past fadeIn, before fadeOut)
    const midGain = schedule[0].gainPoints[Math.floor(schedule[0].gainPoints.length / 2)].gain;
    assert.equal(midGain, 0.9);
  });

  it('extracts normalized per-frame RMS audio energy cleanly from PCM', () => {
    const sampleRate = 48000;
    const fps = 30;
    const totalFrames = 10;
    const totalSamples = Math.round((totalFrames / fps) * sampleRate);
    const pcm = new Float32Array(totalSamples);
    const half = Math.floor(totalSamples / 2);
    for (let i = half; i < totalSamples; i += 1) {
      pcm[i] = Math.sin((2 * Math.PI * 110 * i) / sampleRate) * 0.8;
    }

    const energy = computePerFrameEnergyFromPcm(pcm, null, sampleRate, fps, totalFrames);
    assert.equal(energy.length, totalFrames);
    assert.equal(energy[0], 0);
    assert.ok(energy[8] > 0.5);
  });

  it('clamps AAC bitrates strictly to MediaFoundation-safe {96000, 128000, 160000, 192000} while preserving Opus 256/320 kbps', () => {
    assert.equal(normalizeAudioEncoderBitrateBps(320, 'mp4a.40.2'), 192_000);
    assert.equal(normalizeAudioEncoderBitrateBps(256, 'mp4a.40.2'), 192_000);
    assert.equal(normalizeAudioEncoderBitrateBps(192, 'mp4a.40.2'), 192_000);
    assert.equal(normalizeAudioEncoderBitrateBps(160, 'mp4a.40.2'), 160_000);
    assert.equal(normalizeAudioEncoderBitrateBps(128, 'mp4a.40.2'), 128_000);
    assert.equal(normalizeAudioEncoderBitrateBps(64, 'mp4a.40.2'), 96_000);

    assert.equal(normalizeAudioEncoderBitrateBps(320, 'opus'), 320_000);
    assert.equal(normalizeAudioEncoderBitrateBps(256, 'opus'), 256_000);
    assert.deepEqual(buildAudioBitrateCandidates(256, 'mp4a.40.2'), [
      192_000, 160_000, 128_000, 96_000,
    ]);
  });
});

describe('WebCodecs GPU/CPU Acceleration & Local FFmpeg AMD Windows Engine', () => {
  it('defaults new export configs to WebCodecs GPU hardware acceleration first', () => {
    const cfg = createDefaultExportConfig('Demo AMD', '16:9');
    assert.equal(cfg.renderEngine, 'webcodecs');
    assert.equal(cfg.hardwareAcceleration, 'prefer-hardware');
    assert.equal(cfg.ffmpegEncoder, 'auto');

    assert.deepEqual(buildHardwarePreferenceFallbackOrder('prefer-hardware'), [
      'prefer-hardware',
      'no-preference',
      'prefer-software',
    ]);
    assert.deepEqual(buildHardwarePreferenceFallbackOrder('prefer-software'), [
      'prefer-software',
      'no-preference',
    ]);
    assert.match(
      formatWebCodecsAccelerationLabel('prefer-hardware', 'prefer-hardware'),
      /GPU/,
    );
    assert.match(
      formatWebCodecsAccelerationLabel('prefer-software', 'prefer-software'),
      /CPU/,
    );
  });

  it('parses Windows FFmpeg encoders and prioritizes AMD AMF (h264_amf) automatically', () => {
    const mockWinEncoders = [
      'Encoders:',
      ' V....D h264_amf             AMD AMF H.264 Encoder (codec h264)',
      ' V....D hevc_amf             AMD AMF HEVC encoder (codec hevc)',
      ' V..... libx264              libx264 H.264 / AVC (codec h264)',
      ' V..... libvpx-vp9           libvpx VP9 (codec vp9)',
      ' A..... aac                  AAC (codec aac)',
      ' A..... libopus              libopus Opus (codec opus)',
    ].join('\n');

    const caps = parseFfmpegEncodersOutput(
      mockWinEncoders,
      'ffmpeg version 7.1-essentials_build-www.gyan.dev Copyright (c) 2000-2024',
      'win32',
    );
    assert.equal(caps.ffmpegAvailable, true);
    assert.equal(caps.ffmpegVersion, '7.1-essentials_build-www.gyan.dev');
    assert.equal(caps.encoders.h264_amf, true);
    assert.equal(caps.encoders.hevc_amf, true);
    assert.equal(caps.recommendedMp4Encoder, 'h264_amf');

    const resolvedAuto = resolveFfmpegVideoEncoder('auto', 'mp4', caps);
    assert.equal(resolvedAuto.encoder, 'h264_amf');
    assert.equal(resolvedAuto.isGpuHardware, true);
    assert.equal(resolvedAuto.fallbackNote, null);

    const resolvedWebm = resolveFfmpegVideoEncoder('auto', 'webm', caps);
    assert.equal(resolvedWebm.encoder, 'libvpx-vp9');
    assert.equal(resolvedWebm.isGpuHardware, false);

    // When compiled-in GPU encoders fail runtime hardware probe, auto falls back cleanly to libx264
    const cpuOnlyCaps = applyVerifiedHardwareEncoders(caps, {
      h264_amf: false,
      hevc_amf: false,
      h264_nvenc: false,
      h264_qsv: false,
    });
    assert.equal(cpuOnlyCaps.recommendedMp4Encoder, 'libx264');
    assert.equal(resolveFfmpegVideoEncoder('auto', 'mp4', cpuOnlyCaps).encoder, 'libx264');
  });

  it('builds safe AMD h264_amf CLI arguments with audio and faststart', () => {
    const req = validateFfmpegSessionRequest({
      width: 1920,
      height: 1080,
      fps: 30,
      format: 'mp4',
      videoBitrateBps: 10_000_000,
      audioBitrateKbps: 192,
      includeAudio: true,
      encoder: 'h264_amf',
      quality: 'high',
    });

    const args = buildFfmpegExportArgs({
      request: req,
      resolvedEncoder: 'h264_amf',
      audioWavPath: '/tmp/audio.wav',
      outputPath: '/tmp/output.mp4',
    });

    assert.ok(args.includes('h264_amf'));
    assert.ok(args.includes('-usage'));
    assert.ok(args.includes('transcoding'));
    assert.ok(args.includes('-pix_fmt'));
    assert.ok(args.includes('yuv420p'));
    assert.ok(args.includes('-movflags'));
    assert.ok(args.includes('+faststart'));
    assert.ok(args.includes('-c:a'));
    assert.ok(args.includes('aac'));
    assert.equal(args[args.length - 1], '/tmp/output.mp4');
  });

  it('rejects untrusted or out-of-range FFmpeg session requests cleanly', () => {
    assert.throws(() =>
      validateFfmpegSessionRequest({
        width: 1921, // odd dimension rejected
        height: 1080,
        fps: 30,
        format: 'mp4',
        videoBitrateBps: 8_000_000,
        audioBitrateKbps: 192,
        includeAudio: false,
        encoder: 'auto',
        quality: 'high',
      }),
    );
    assert.throws(() =>
      validateFfmpegSessionRequest({
        width: 1280,
        height: 720,
        fps: 30,
        format: 'mp4',
        videoBitrateBps: 8_000_000,
        audioBitrateKbps: 192,
        includeAudio: false,
        encoder: 'h264_amf; rm -rf /',
        quality: 'high',
      }),
    );
  });

  it('encodes stereo PCM buffers into a valid 16-bit RIFF/WAVE header and payload', () => {
    const left = new Float32Array([0, 0.5, -0.5, 1.0]);
    const right = new Float32Array([0, -0.25, 0.25, -1.0]);
    const wav = encodePcmToWavBytes(left, right, 48000);
    assert.equal(wav.byteLength, 44 + 4 * 4);
    assert.equal(String.fromCharCode(wav[0], wav[1], wav[2], wav[3]), 'RIFF');
    assert.equal(String.fromCharCode(wav[8], wav[9], wav[10], wav[11]), 'WAVE');
    assert.equal(String.fromCharCode(wav[36], wav[37], wav[38], wav[39]), 'data');
  });
});
