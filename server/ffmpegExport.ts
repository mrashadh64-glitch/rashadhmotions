import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';

export interface Mp4TranscodeOptions {
  inputPath: string;
  outputPath: string;
  fps?: number;
  width?: number;
  height?: number;
  videoBitrate?: string;
}

/**
 * Optional server-side FFmpeg helper for converting a browser-exported WebM
 * into H.264 MP4 (1080x1920, 25 fps, 9 Mbps, faststart). Uses spawn with an
 * argument array so file paths are never evaluated by a shell.
 */
export async function checkFfmpegAvailable(): Promise<boolean> {
  return new Promise((resolve) => {
    const proc = spawn('ffmpeg', ['-version'], { stdio: 'ignore' });
    proc.on('error', () => resolve(false));
    proc.on('close', (code) => resolve(code === 0));
  });
}

export async function transcodeWebmToMp4(options: Mp4TranscodeOptions): Promise<string> {
  const available = await checkFfmpegAvailable();
  if (!available) {
    throw new Error('FFmpeg is not installed on this machine. Install ffmpeg to convert WebM exports to H.264 MP4.');
  }

  const input = path.resolve(options.inputPath);
  const output = path.resolve(options.outputPath);
  await fs.access(input);

  const fps = String(options.fps ?? 25);
  const width = options.width ?? 1080;
  const height = options.height ?? 1920;
  const bitrate = options.videoBitrate ?? '9M';

  const args = [
    '-y',
    '-i',
    input,
    '-vf',
    `scale=${width}:${height}:force_original_aspect_ratio=decrease,pad=${width}:${height}:(ow-iw)/2:(oh-ih)/2,fps=${fps}`,
    '-c:v',
    'libx264',
    '-pix_fmt',
    'yuv420p',
    '-b:v',
    bitrate,
    '-maxrate',
    bitrate,
    '-bufsize',
    '18M',
    '-c:a',
    'aac',
    '-b:a',
    '192k',
    '-movflags',
    '+faststart',
    output,
  ];

  await new Promise<void>((resolve, reject) => {
    const proc = spawn('ffmpeg', args, { stdio: ['ignore', 'ignore', 'pipe'] });
    let stderr = '';
    proc.stderr.on('data', (chunk: Buffer) => {
      stderr += chunk.toString('utf8').slice(-400);
    });
    proc.on('error', (err) => reject(err));
    proc.on('close', (code) => {
      if (code === 0) {
        resolve();
      } else {
        reject(new Error(`FFmpeg exited with code ${code}: ${stderr.trim()}`));
      }
    });
  });

  return output;
}
