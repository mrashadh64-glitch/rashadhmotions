import crypto from 'node:crypto';
import { execFile, execFileSync } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import express from 'express';
import type { Request, Response } from 'express';
import { trackProviderCall } from './providerRegistry.ts';

const execFileAsync = promisify(execFile);
const EXPORT_TMP_DIR = path.resolve(os.tmpdir(), 'rms-mp4-export');
const MAX_UPLOAD_BYTES = 85 * 1024 * 1024; // 85 MB cap

function resolveFfmpegBinary(): string | null {
  for (const candidate of ['/usr/bin/ffmpeg', '/usr/local/bin/ffmpeg', 'ffmpeg']) {
    try {
      execFileSync(candidate, ['-version'], { stdio: 'ignore', timeout: 3000 });
      return candidate;
    } catch {
      // Try next location
    }
  }
  return null;
}

const FFMPEG_BIN = resolveFfmpegBinary();

export function createMp4ExportRouter() {
  const router = express.Router();

  router.get('/api/export/capabilities', (_req: Request, res: Response) => {
    res.json({
      ffmpegAvailable: Boolean(FFMPEG_BIN),
      defaultFps: 30,
      width: 1080,
      height: 1920,
    });
  });

  router.post(
    '/api/export/mp4',
    express.raw({
      type: ['video/webm', 'video/mp4', 'application/octet-stream'],
      limit: MAX_UPLOAD_BYTES,
    }),
    async (req: Request, res: Response) => {
      if (!FFMPEG_BIN) {
        res.status(501).json({ error: 'Server MP4 encoder is unavailable. Use browser WebM download instead.' });
        return;
      }

      const rawBody = req.body;
      if (!Buffer.isBuffer(rawBody) || rawBody.length < 128) {
        res.status(400).json({ error: 'Uploaded video payload is empty or invalid.' });
        return;
      }
      if (rawBody.length > MAX_UPLOAD_BYTES) {
        res.status(413).json({ error: 'Uploaded video exceeds the 85 MB conversion limit.' });
        return;
      }

      const requestedFps = Number(req.query.fps);
      const safeFps = requestedFps === 25 ? '25' : '30';
      const jobId = crypto.randomUUID();

      await fs.mkdir(EXPORT_TMP_DIR, { recursive: true });
      const inputPath = path.resolve(EXPORT_TMP_DIR, `${jobId}.in.webm`);
      const outputPath = path.resolve(EXPORT_TMP_DIR, `${jobId}.out.mp4`);

      // Enforce strict tmp directory containment
      const prefix = `${EXPORT_TMP_DIR}${path.sep}`;
      if (!inputPath.startsWith(prefix) || !outputPath.startsWith(prefix)) {
        res.status(400).json({ error: 'Invalid export path.' });
        return;
      }

      try {
        await fs.writeFile(inputPath, rawBody);
        await trackProviderCall('ffmpeg_encoder', () =>
          execFileAsync(
            FFMPEG_BIN,
            [
              '-y',
              '-i',
              inputPath,
              '-vf',
              'scale=1080:1920:force_original_aspect_ratio=decrease,pad=1080:1920:(ow-iw)/2:(oh-ih)/2,format=yuv420p',
              '-c:v',
              'libx264',
              '-preset',
              'veryfast',
              '-crf',
              '21',
              '-r',
              safeFps,
              '-c:a',
              'aac',
              '-b:a',
              '192k',
              '-ar',
              '48000',
              '-movflags',
              '+faststart',
              outputPath,
            ],
            { timeout: 120_000, maxBuffer: 4 * 1024 * 1024 }
          )
        );

        const mp4Bytes = await fs.readFile(outputPath);
        res.setHeader('Content-Type', 'video/mp4');
        res.setHeader('Content-Length', String(mp4Bytes.length));
        res.setHeader('Content-Disposition', 'attachment; filename="reel-1080x1920-30fps.mp4"');
        res.status(200).send(mp4Bytes);
      } catch (err) {
        const status = (err as { statusCode?: number })?.statusCode === 503 ? 503 : 500;
        res.status(status).json({
          error:
            status === 503 && err instanceof Error
              ? err.message
              : 'MP4 encoding failed on the server. Try exporting again or use WebM download.',
        });
      } finally {
        await Promise.all([
          fs.rm(inputPath, { force: true }).catch(() => undefined),
          fs.rm(outputPath, { force: true }).catch(() => undefined),
        ]);
      }
    }
  );

  return router;
}
