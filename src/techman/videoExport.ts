import type { AspectRatioOption, SubtitleCue } from './types';

export function getStageDimensions(aspectRatio: AspectRatioOption): { width: number; height: number } {
  if (aspectRatio === '9:16') return { width: 540, height: 960 };
  if (aspectRatio === '1:1') return { width: 640, height: 640 };
  return { width: 854, height: 480 };
}

export function getExportDimensions(aspectRatio: AspectRatioOption): { width: number; height: number } {
  if (aspectRatio === '9:16') return { width: 720, height: 1280 };
  if (aspectRatio === '1:1') return { width: 720, height: 720 };
  return { width: 1280, height: 720 };
}

function parseTimestampSec(raw: string): number {
  const cleaned = raw.trim().replace(',', '.');
  const parts = cleaned.split(':').map((p) => Number(p));
  if (parts.some((n) => Number.isNaN(n))) return 0;
  if (parts.length === 3) {
    return parts[0] * 3600 + parts[1] * 60 + parts[2];
  }
  if (parts.length === 2) {
    return parts[0] * 60 + parts[1];
  }
  return parts[0] || 0;
}

export function parseSrtOrVtt(content: string): SubtitleCue[] {
  const normalized = content.replace(/\r\n/g, '\n').replace(/^WEBVTT[^\n]*\n+/i, '').trim();
  if (!normalized) return [];

  const blocks = normalized.split(/\n{2,}/);
  const cues: SubtitleCue[] = [];

  blocks.forEach((block, idx) => {
    const lines = block
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    const arrowIdx = lines.findIndex((l) => l.includes('-->'));
    if (arrowIdx === -1) return;

    const timeLine = lines[arrowIdx];
    const [rawStart, rawEnd] = timeLine.split('-->');
    if (!rawStart || !rawEnd) return;

    const startSec = Number(parseTimestampSec(rawStart).toFixed(2));
    const endSec = Number(Math.max(startSec + 0.3, parseTimestampSec(rawEnd.split(/\s+/)[0])).toFixed(2));
    const text = lines
      .slice(arrowIdx + 1)
      .join(' ')
      .replace(/<[^>]+>/g, '')
      .trim();
    if (!text) return;

    cues.push({
      id: `imp-cue-${Date.now()}-${idx}`,
      startSec,
      endSec,
      text,
    });
  });

  return cues;
}

export async function exportCanvasVideoFile(params: {
  aspectRatio: AspectRatioOption;
  durationSec: number;
  fps?: number;
  preferMp4?: boolean;
  ffmpegAvailable?: boolean;
  filenameBase: string;
  renderFrame: (ctx: CanvasRenderingContext2D, width: number, height: number, timeSec: number) => void;
  onProgress?: (pct: number, status: string) => void;
}): Promise<{ url: string; ext: 'mp4' | 'webm'; mimeType: string }> {
  const {
    aspectRatio,
    durationSec,
    fps = 24,
    preferMp4 = true,
    ffmpegAvailable = false,
    filenameBase,
    renderFrame,
    onProgress,
  } = params;

  const { width, height } = getExportDimensions(aspectRatio);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context is unavailable in this browser.');

  const stream = canvas.captureStream(fps);
  const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
    ? 'video/webm;codecs=vp9'
    : 'video/webm';
  const recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 4_000_000 });
  const chunks: Blob[] = [];
  recorder.ondataavailable = (ev) => {
    if (ev.data.size > 0) chunks.push(ev.data);
  };

  const renderDur = Math.min(20, Math.max(2, durationSec));
  const totalFrames = Math.round(renderDur * fps);

  onProgress?.(10, 'Rendering frames to video stream...');
  recorder.start();

  for (let f = 0; f <= totalFrames; f += 1) {
    const t = (f / totalFrames) * durationSec;
    renderFrame(ctx, width, height, t);
    if (f % 6 === 0) {
      onProgress?.(15 + Math.round((f / totalFrames) * 65), `Encoding frame ${f} / ${totalFrames}...`);
    }
    await new Promise((r) => setTimeout(r, 1000 / fps));
  }

  const webmBlob = await new Promise<Blob>((resolve) => {
    recorder.onstop = () => resolve(new Blob(chunks, { type: 'video/webm' }));
    recorder.stop();
  });

  let finalUrl = '';
  let ext: 'mp4' | 'webm' = 'webm';
  let finalMime = 'video/webm';

  if (preferMp4 && ffmpegAvailable) {
    onProgress?.(88, 'Transcoding video to H.264 MP4 via server FFmpeg...');
    try {
      const resp = await fetch(`/api/export/mp4?fps=${fps}`, {
        method: 'POST',
        headers: { 'Content-Type': 'video/webm' },
        body: webmBlob,
      });
      if (resp.ok) {
        const mp4Blob = await resp.blob();
        finalUrl = URL.createObjectURL(mp4Blob);
        ext = 'mp4';
        finalMime = 'video/mp4';
      }
    } catch {
      // Cleanly fall back to WebM download
    }
  }

  if (!finalUrl) {
    finalUrl = URL.createObjectURL(webmBlob);
  }

  const safeName = filenameBase.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'techman-export';
  const link = document.createElement('a');
  link.href = finalUrl;
  link.download = `${safeName}.${ext}`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);

  onProgress?.(100, `Export complete (.${ext.toUpperCase()}).`);
  return { url: finalUrl, ext, mimeType: finalMime };
}
