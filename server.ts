/**
 * Express + Vite full-stack server for PIXEL MUSIC STUDIO.
 *
 * Exposes same-origin `/api/export/*` routes for local FFmpeg video encoding
 * (prioritizing AMD Radeon AMF `h264_amf` / `hevc_amf` on Windows, with automatic
 * support for NVIDIA NVENC, Intel QSV, and CPU `libx264` / `libvpx-vp9`).
 */

import { Buffer } from 'node:buffer';
import { execFile, spawn, type ChildProcessByStdio } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';
import type { Readable, Writable } from 'node:stream';
import { promisify } from 'node:util';
import express, { type Request, type Response } from 'express';
import {
  applyVerifiedHardwareEncoders,
  buildFfmpegExportArgs,
  parseFfmpegEncodersOutput,
  resolveFfmpegVideoEncoder,
  validateFfmpegSessionRequest,
  type FfmpegSessionRequest,
  type ResolvedConcreteEncoder,
} from './src/services/ffmpegCommandBuilder.ts';
import type { LocalFfmpegCapabilities } from './src/types/export.ts';

const execFileAsync = promisify(execFile);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_ACTIVE_SESSIONS = 4;
const IDLE_SESSION_TTL_MS = 3 * 60 * 1000;
const SESSION_TTL_MS = 10 * 60 * 1000;
const CAPS_CACHE_TTL_MS = 30_000;

const EXPORT_TEMP_ROOT = path.resolve(os.tmpdir(), 'pixel-music-studio-ffmpeg-exports');
fs.mkdirSync(EXPORT_TEMP_ROOT, { recursive: true });

type FfmpegChildProcess = ChildProcessByStdio<Writable, null, Readable>;

interface FfmpegExportSession {
  id: string;
  dir: string;
  outputPath: string;
  audioPath: string | null;
  request: FfmpegSessionRequest;
  resolvedEncoder: ResolvedConcreteEncoder;
  resolvedEncoderLabel: string;
  isGpuHardware: boolean;
  child: FfmpegChildProcess | null;
  exitPromise: Promise<{ code: number | null; signal: NodeJS.Signals | null }> | null;
  stderrChunks: string[];
  finished: boolean;
  aborted: boolean;
  lastActivityAt: number;
}

const activeSessions = new Map<string, FfmpegExportSession>();

let cachedCapabilities: { expiresAt: number; data: LocalFfmpegCapabilities } | null = null;

function isPathInsideExportRoot(targetPath: string): boolean {
  const resolved = path.resolve(targetPath);
  return resolved.startsWith(EXPORT_TEMP_ROOT + path.sep);
}

async function testFfmpegGpuEncoderRuntime(
  encoder: 'h264_amf' | 'hevc_amf' | 'h264_nvenc' | 'h264_qsv',
): Promise<boolean> {
  try {
    await execFileAsync(
      'ffmpeg',
      [
        '-hide_banner',
        '-loglevel',
        'error',
        '-f',
        'lavfi',
        '-i',
        'color=c=black:s=256x256:d=0.04',
        '-frames:v',
        '1',
        '-c:v',
        encoder,
        '-f',
        'null',
        '-',
      ],
      {
        timeout: 3500,
        windowsHide: true,
        maxBuffer: 256 * 1024,
      },
    );
    return true;
  } catch {
    return false;
  }
}

async function probeLocalFfmpegCapabilities(forceRefresh = false): Promise<LocalFfmpegCapabilities> {
  if (!forceRefresh && cachedCapabilities && Date.now() < cachedCapabilities.expiresAt) {
    return cachedCapabilities.data;
  }

  const platform = process.platform;
  try {
    const [versionRes, encodersRes] = await Promise.all([
      execFileAsync('ffmpeg', ['-version'], {
        timeout: 6000,
        windowsHide: true,
        maxBuffer: 512 * 1024,
      }),
      execFileAsync('ffmpeg', ['-hide_banner', '-encoders'], {
        timeout: 6000,
        windowsHide: true,
        maxBuffer: 2 * 1024 * 1024,
      }),
    ]);

    const parsed = parseFfmpegEncodersOutput(
      encodersRes.stdout ?? '',
      versionRes.stdout ?? '',
      platform,
    );

    // Verify compiled-in GPU encoders actually initialize against real hardware/drivers
    const [h264AmfOk, hevcAmfOk, nvencOk, qsvOk] = await Promise.all([
      parsed.encoders.h264_amf ? testFfmpegGpuEncoderRuntime('h264_amf') : Promise.resolve(false),
      parsed.encoders.hevc_amf ? testFfmpegGpuEncoderRuntime('hevc_amf') : Promise.resolve(false),
      parsed.encoders.h264_nvenc ? testFfmpegGpuEncoderRuntime('h264_nvenc') : Promise.resolve(false),
      parsed.encoders.h264_qsv ? testFfmpegGpuEncoderRuntime('h264_qsv') : Promise.resolve(false),
    ]);

    const verified = applyVerifiedHardwareEncoders(parsed, {
      h264_amf: h264AmfOk,
      hevc_amf: hevcAmfOk,
      h264_nvenc: nvencOk,
      h264_qsv: qsvOk,
    });

    cachedCapabilities = {
      expiresAt: Date.now() + CAPS_CACHE_TTL_MS,
      data: verified,
    };
    return verified;
  } catch {
    const missing: LocalFfmpegCapabilities = {
      serverReachable: true,
      ffmpegAvailable: false,
      ffmpegVersion: null,
      platform,
      encoders: {
        h264_amf: false,
        hevc_amf: false,
        h264_nvenc: false,
        h264_qsv: false,
        libx264: false,
        libvpx_vp9: false,
        aac: false,
        libopus: false,
      },
      recommendedMp4Encoder: null,
      recommendedWebmEncoder: null,
      recommendedLabel: 'FFmpeg no instalado',
      installHint:
        platform === 'win32'
          ? 'Instala FFmpeg en Windows abriendo PowerShell y ejecutando: winget install Gyan.FFmpeg (luego reinicia INICIAR.bat).'
          : 'Instala FFmpeg en tu sistema (por ejemplo: sudo apt install ffmpeg o brew install ffmpeg) y recarga.',
    };
    cachedCapabilities = {
      expiresAt: Date.now() + 5_000,
      data: missing,
    };
    return missing;
  }
}

function cleanupSession(sessionId: string): void {
  const session = activeSessions.get(sessionId);
  if (!session) return;
  activeSessions.delete(sessionId);
  session.aborted = true;

  if (session.child && !session.child.killed) {
    try {
      session.child.stdin.destroy();
    } catch {
      // ignore
    }
    try {
      session.child.kill('SIGKILL');
    } catch {
      // ignore
    }
  }

  if (isPathInsideExportRoot(session.dir)) {
    fs.rm(session.dir, { recursive: true, force: true }, () => {
      // ignore cleanup error
    });
  }
}

function getValidatedSession(rawId: unknown): FfmpegExportSession | null {
  if (typeof rawId !== 'string' || !UUID_REGEX.test(rawId)) return null;
  const session = activeSessions.get(rawId);
  if (!session || session.aborted) return null;
  session.lastActivityAt = Date.now();
  return session;
}

function ensureFfmpegChildStarted(session: FfmpegExportSession): FfmpegChildProcess {
  if (session.child) return session.child;

  const args = buildFfmpegExportArgs({
    request: session.request,
    resolvedEncoder: session.resolvedEncoder,
    audioWavPath: session.audioPath,
    outputPath: session.outputPath,
  });

  const child = spawn('ffmpeg', args, {
    shell: false,
    windowsHide: true,
    stdio: ['pipe', 'ignore', 'pipe'],
  });

  // Prevent unhandled EPIPE crashes if FFmpeg terminates early
  child.stdin.on('error', () => {
    // Handled via exitPromise
  });

  child.stderr.on('data', (chunk: Buffer) => {
    const text = chunk.toString('utf8');
    if (session.stderrChunks.length < 40) {
      session.stderrChunks.push(text.slice(0, 600));
    }
  });

  session.exitPromise = new Promise((resolve) => {
    child.on('error', (err) => {
      session.stderrChunks.push(err.message);
      resolve({ code: -1, signal: null });
    });
    child.on('close', (code, signal) => {
      resolve({ code, signal });
    });
  });

  session.child = child;
  return child;
}

function writeBufferWithBackpressure(
  child: FfmpegChildProcess,
  data: Buffer,
): Promise<void> {
  return new Promise((resolve, reject) => {
    if (child.stdin.destroyed || !child.stdin.writable) {
      reject(new Error('El proceso FFmpeg cerró la entrada inesperadamente.'));
      return;
    }
    const ok = child.stdin.write(data, (err) => {
      if (err) reject(err);
    });
    if (ok) {
      resolve();
    } else {
      const onDrain = () => {
        cleanup();
        resolve();
      };
      const onError = (err: Error) => {
        cleanup();
        reject(err);
      };
      const onClose = () => {
        cleanup();
        reject(new Error('El flujo de FFmpeg se cerró durante la escritura de fotogramas.'));
      };
      const cleanup = () => {
        child.stdin.off('drain', onDrain);
        child.stdin.off('error', onError);
        child.stdin.off('close', onClose);
      };
      child.stdin.once('drain', onDrain);
      child.stdin.once('error', onError);
      child.stdin.once('close', onClose);
    }
  });
}

// Reap stale/abandoned sessions automatically
const reaperInterval = setInterval(() => {
  const now = Date.now();
  for (const [id, session] of activeSessions.entries()) {
    if (now - session.lastActivityAt > SESSION_TTL_MS) {
      cleanupSession(id);
    }
  }
}, 60_000);
reaperInterval.unref();

async function startServer(): Promise<void> {
  const app = express();
  app.disable('x-powered-by');

  const jsonParser = express.json({ limit: '64kb' });
  const audioRawParser = express.raw({
    type: 'application/octet-stream',
    limit: '200mb',
  });
  const framesRawParser = express.raw({
    type: 'application/octet-stream',
    limit: '40mb',
  });

  // 1. Probe local FFmpeg & AMD AMF / NVENC / QSV / CPU capabilities
  app.get('/api/export/capabilities', async (req: Request, res: Response) => {
    const refresh = req.query.refresh === '1' || req.query.refresh === 'true';
    const caps = await probeLocalFfmpegCapabilities(refresh);
    res.setHeader('Cache-Control', 'no-store');
    res.json(caps);
  });

  // 2. Start a streaming FFmpeg session
  app.post('/api/export/session/start', jsonParser, async (req: Request, res: Response) => {
    const now = Date.now();
    for (const [id, existing] of activeSessions.entries()) {
      if (now - existing.lastActivityAt > IDLE_SESSION_TTL_MS) {
        cleanupSession(id);
      }
    }

    if (activeSessions.size >= MAX_ACTIVE_SESSIONS) {
      res.status(429).json({
        error: 'Ya hay demasiadas exportaciones FFmpeg en curso. Espera a que termine una.',
      });
      return;
    }

    let validated: FfmpegSessionRequest;
    try {
      validated = validateFfmpegSessionRequest(req.body);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Parámetros de exportación inválidos.',
      });
      return;
    }

    const caps = await probeLocalFfmpegCapabilities(false);
    if (!caps.ffmpegAvailable) {
      res.status(503).json({
        error:
          caps.installHint ??
          'FFmpeg no está instalado en el sistema. Instálalo y reinicia INICIAR.bat.',
      });
      return;
    }

    let resolved: ReturnType<typeof resolveFfmpegVideoEncoder>;
    try {
      resolved = resolveFfmpegVideoEncoder(validated.encoder, validated.format, caps);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'No hay codificador compatible en FFmpeg.',
      });
      return;
    }

    const sessionId = crypto.randomUUID();
    const sessionDir = path.resolve(EXPORT_TEMP_ROOT, sessionId);
    if (!isPathInsideExportRoot(sessionDir)) {
      res.status(500).json({ error: 'No se pudo inicializar el directorio temporal de exportación.' });
      return;
    }
    fs.mkdirSync(sessionDir, { recursive: true });

    const outputPath = path.resolve(sessionDir, `output.${validated.format}`);
    const session: FfmpegExportSession = {
      id: sessionId,
      dir: sessionDir,
      outputPath,
      audioPath: null,
      request: validated,
      resolvedEncoder: resolved.encoder,
      resolvedEncoderLabel: resolved.label,
      isGpuHardware: resolved.isGpuHardware,
      child: null,
      exitPromise: null,
      stderrChunks: [],
      finished: false,
      aborted: false,
      lastActivityAt: Date.now(),
    };
    activeSessions.set(sessionId, session);

    res.json({
      sessionId,
      resolvedEncoder: resolved.encoder,
      resolvedEncoderLabel: resolved.label,
      isGpuHardware: resolved.isGpuHardware,
      fallbackNote: resolved.fallbackNote,
    });
  });

  // 3. Upload optional mixed 16-bit PCM WAV track before piping video frames
  app.post('/api/export/session/:id/audio', audioRawParser, async (req: Request, res: Response) => {
    const session = getValidatedSession(req.params.id);
    if (!session) {
      res.status(404).json({ error: 'Sesión de exportación FFmpeg no encontrada.' });
      return;
    }
    if (session.child) {
      res.status(409).json({ error: 'El audio debe cargarse antes de enviar fotogramas.' });
      return;
    }
    if (!Buffer.isBuffer(req.body) || req.body.byteLength < 44) {
      res.status(400).json({ error: 'Archivo WAV de audio inválido.' });
      return;
    }
    // Validate RIFF/WAVE magic header
    if (
      req.body.subarray(0, 4).toString('ascii') !== 'RIFF' ||
      req.body.subarray(8, 12).toString('ascii') !== 'WAVE'
    ) {
      res.status(400).json({ error: 'El audio enviado no es un WAV PCM válido.' });
      return;
    }

    const audioPath = path.resolve(session.dir, 'audio.wav');
    if (!isPathInsideExportRoot(audioPath)) {
      res.status(500).json({ error: 'Ruta de audio inválida.' });
      return;
    }

    await fs.promises.writeFile(audioPath, req.body);
    session.audioPath = audioPath;
    res.json({ ok: true, bytes: req.body.byteLength });
  });

  // 4. Stream a batch of raw RGBA canvas frames into FFmpeg stdin
  app.post('/api/export/session/:id/frames', framesRawParser, async (req: Request, res: Response) => {
    const session = getValidatedSession(req.params.id);
    if (!session) {
      res.status(404).json({ error: 'Sesión de exportación FFmpeg no encontrada.' });
      return;
    }
    if (session.finished) {
      res.status(409).json({ error: 'La sesión FFmpeg ya fue finalizada.' });
      return;
    }
    const expectedFrameBytes = session.request.width * session.request.height * 4;
    if (
      !Buffer.isBuffer(req.body) ||
      req.body.byteLength < expectedFrameBytes ||
      req.body.byteLength % expectedFrameBytes !== 0
    ) {
      res.status(400).json({ error: 'Lote de fotogramas RGBA inválido o incompleto.' });
      return;
    }

    try {
      const child = ensureFfmpegChildStarted(session);
      await writeBufferWithBackpressure(child, req.body);
      res.json({ ok: true });
    } catch (err) {
      const stderrTail = session.stderrChunks.join('').trim();
      cleanupSession(session.id);
      res.status(500).json({
        error: stderrTail
          ? `FFmpeg (${session.resolvedEncoder}) falló: ${stderrTail.slice(0, 320)}`
          : err instanceof Error
            ? err.message
            : 'Error al escribir fotogramas en FFmpeg.',
      });
    }
  });

  // 5. Close stdin, wait for FFmpeg to finalize muxing, and report result
  app.post('/api/export/session/:id/finish', async (req: Request, res: Response) => {
    const session = getValidatedSession(req.params.id);
    if (!session) {
      res.status(404).json({ error: 'Sesión de exportación FFmpeg no encontrada.' });
      return;
    }
    if (!session.child || !session.exitPromise) {
      cleanupSession(session.id);
      res.status(400).json({ error: 'No se recibieron fotogramas para codificar.' });
      return;
    }

    try {
      session.child.stdin.end();
      const { code } = await session.exitPromise;

      if (session.aborted) {
        res.status(499).json({ error: 'Exportación cancelada.' });
        return;
      }

      if (code !== 0) {
        const stderrTail = session.stderrChunks.join('').trim();
        cleanupSession(session.id);
        res.status(500).json({
          error: stderrTail
            ? `FFmpeg (${session.resolvedEncoder}) devolvió error: ${stderrTail.slice(0, 360)}`
            : `FFmpeg finalizó con código ${String(code)}.`,
        });
        return;
      }

      const stat = await fs.promises.stat(session.outputPath);
      if (stat.size < 256) {
        cleanupSession(session.id);
        res.status(500).json({ error: 'FFmpeg produjo un archivo vacío.' });
        return;
      }

      session.finished = true;
      res.json({
        ok: true,
        fileSizeBytes: stat.size,
        encoderUsed: session.resolvedEncoder,
        encoderLabel: session.resolvedEncoderLabel,
        isGpuHardware: session.isGpuHardware,
        format: session.request.format,
        hasAudioTrack: Boolean(session.audioPath),
      });
    } catch (err) {
      cleanupSession(session.id);
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Error al finalizar FFmpeg.',
      });
    }
  });

  // 6. Stream the finished MP4/WebM back to browser and clean temp files right after
  app.get('/api/export/session/:id/download', (req: Request, res: Response) => {
    const session = getValidatedSession(req.params.id);
    if (!session || !session.finished || !isPathInsideExportRoot(session.outputPath)) {
      res.status(404).json({ error: 'Video finalizado no encontrado o ya descargado.' });
      return;
    }

    const mimeType = session.request.format === 'mp4' ? 'video/mp4' : 'video/webm';
    res.setHeader('Content-Type', mimeType);
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="pixel_music_export.${session.request.format}"`,
    );

    const readStream = fs.createReadStream(session.outputPath);
    readStream.on('error', () => {
      cleanupSession(session.id);
      if (!res.headersSent) {
        res.status(500).json({ error: 'Error al leer el video exportado.' });
      }
    });
    res.on('close', () => {
      cleanupSession(session.id);
    });
    readStream.pipe(res);
  });

  // 7. Cancel & clean up an in-progress session
  app.delete('/api/export/session/:id', (req: Request, res: Response) => {
    const rawId = req.params.id;
    if (typeof rawId === 'string' && UUID_REGEX.test(rawId)) {
      cleanupSession(rawId);
    }
    res.json({ ok: true });
  });

  // Mount Vite dev middleware in development, or serve static dist/ in production
  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(`PIXEL MUSIC STUDIO listo en http://localhost:${PORT}`);
  });

  const shutdown = () => {
    for (const id of Array.from(activeSessions.keys())) {
      cleanupSession(id);
    }
    server.close(() => {
      process.exit(0);
    });
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

void startServer();
