import { renderMixedAudioBuffer } from './audioEngine';
import {
  renderCoverFrame,
  renderInstagramPostFrame,
  renderReelFrame,
} from './canvasRenderer';
import {
  EXPORT_MP4_FPS,
  FPS,
  POST_HEIGHT,
  POST_WIDTH,
  REEL_HEIGHT,
  REEL_WIDTH,
  evaluateExportReadiness,
  formatVoiceoverTimingSheet,
  getEffectiveTotalDuration,
  sanitizePlainText,
  serializeProjectBundle,
} from './rules';
import { formatSrtSubtitles } from './creatorPack';
import type { BrandSettings, ReelProject } from './types';

export interface ExportProgress {
  phase: 'fonts' | 'audio' | 'recording' | 'encoding' | 'finalizing';
  currentFrame: number;
  totalFrames: number;
  percent: number;
  etaSec: number;
}

export function slugifyFilename(name: string): string {
  const cleaned = sanitizePlainText(name)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return cleaned || 'reel-project';
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}

function pickWebmMimeType(): string {
  if (typeof MediaRecorder === 'undefined') {
    throw new Error('MediaRecorder is not supported in this browser. Try Chrome, Edge, or Firefox on desktop.');
  }
  const candidates = [
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp8,opus',
    'video/webm;codecs=vp9',
    'video/webm;codecs=vp8',
    'video/webm',
  ];
  for (const type of candidates) {
    if (MediaRecorder.isTypeSupported(type)) return type;
  }
  throw new Error('This browser does not support WebM video recording.');
}

async function waitForFonts() {
  if (document.fonts && document.fonts.ready) {
    await document.fonts.ready.catch(() => undefined);
  }
}

function pickNativeMp4MimeType(): string | null {
  if (typeof MediaRecorder === 'undefined') return null;
  const candidates = [
    'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
    'video/mp4;codecs=avc1,mp4a.40.2',
    'video/mp4',
  ];
  for (const type of candidates) {
    if (MediaRecorder.isTypeSupported(type)) return type;
  }
  return null;
}

export async function fetchExportCapabilities(): Promise<{
  ffmpegAvailable: boolean;
  defaultFps: number;
}> {
  try {
    const res = await fetch('/api/export/capabilities');
    if (!res.ok) return { ffmpegAvailable: false, defaultFps: EXPORT_MP4_FPS };
    const data = (await res.json()) as { ffmpegAvailable?: boolean; defaultFps?: number };
    return {
      ffmpegAvailable: Boolean(data.ffmpegAvailable),
      defaultFps: data.defaultFps === 25 ? 25 : EXPORT_MP4_FPS,
    };
  } catch {
    return { ffmpegAvailable: false, defaultFps: EXPORT_MP4_FPS };
  }
}

export async function exportReelWebm(params: {
  project: ReelProject;
  brand: BrandSettings;
  imageMap: Map<string, HTMLImageElement>;
  videoMap?: Map<string, HTMLVideoElement>;
  brandAvatarImage?: HTMLImageElement | null;
  voiceBuffer: AudioBuffer | null;
  uploadedMusicBuffer: AudioBuffer | null;
  fps?: number;
  preferredMimeType?: string;
  progressScale?: number;
  signal: AbortSignal;
  onProgress: (progress: ExportProgress) => void;
}): Promise<{ blob: Blob; mimeType: string; durationSec: number; fps: number; warnings: string[] }> {
  const {
    project,
    brand,
    imageMap,
    videoMap,
    brandAvatarImage,
    voiceBuffer,
    uploadedMusicBuffer,
    fps = FPS,
    preferredMimeType,
    progressScale = 1,
    signal,
    onProgress,
  } = params;

  const readiness = evaluateExportReadiness(project);
  if (!readiness.canExport) {
    throw new Error(readiness.blockers[0] || 'Export is blocked until all checks pass.');
  }

  const renderFps = fps === 30 ? 30 : FPS;
  const mimeType = preferredMimeType || pickWebmMimeType();
  const totalDurationSec = Math.max(1, getEffectiveTotalDuration(project.lines, project.voice));
  const totalFrames = Math.max(1, Math.ceil(totalDurationSec * renderFps));

  onProgress({ phase: 'fonts', currentFrame: 0, totalFrames, percent: Math.round(2 * progressScale), etaSec: totalDurationSec });
  await waitForFonts();
  if (signal.aborted) throw new DOMException('Export cancelled.', 'AbortError');

  onProgress({ phase: 'audio', currentFrame: 0, totalFrames, percent: Math.round(8 * progressScale), etaSec: totalDurationSec });
  const { buffer: mixedAudio } = await renderMixedAudioBuffer(
    project,
    brand,
    voiceBuffer,
    uploadedMusicBuffer
  );
  if (signal.aborted) throw new DOMException('Export cancelled.', 'AbortError');

  const canvas = document.createElement('canvas');
  canvas.width = REEL_WIDTH;
  canvas.height = REEL_HEIGHT;
  const ctx = canvas.getContext('2d');
  if (!ctx || typeof canvas.captureStream !== 'function') {
    throw new Error('Canvas stream capture is not supported in this browser.');
  }

  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) {
    throw new Error('Web Audio API is required to attach mixed audio during export.');
  }

  const liveAudioCtx = new AudioCtx();
  const dest = liveAudioCtx.createMediaStreamDestination();
  const source = liveAudioCtx.createBufferSource();
  source.buffer = mixedAudio;
  source.connect(dest);

  const canvasStream = canvas.captureStream(renderFps);
  const combinedStream = new MediaStream([
    ...canvasStream.getVideoTracks(),
    ...dest.stream.getAudioTracks(),
  ]);

  const chunks: BlobPart[] = [];
  const recorder = new MediaRecorder(combinedStream, {
    mimeType,
    videoBitsPerSecond: 6_500_000,
    audioBitsPerSecond: 192_000,
  });

  recorder.ondataavailable = (event) => {
    if (event.data && event.data.size > 0) {
      chunks.push(event.data);
    }
  };

  const stopPromise = new Promise<Blob>((resolve, reject) => {
    recorder.onstop = () => resolve(new Blob(chunks, { type: mimeType }));
    recorder.onerror = () => reject(new Error('Video recording encountered an encoding error.'));
  });

  const warningSet = new Set<string>();
  const videoTrack = canvasStream.getVideoTracks()[0] as MediaStreamTrack & {
    requestFrame?: () => void;
  };

  // Paint frame 0 before starting recorder so hook is guaranteed visible on the very first frame
  const firstFrame = renderReelFrame({
    ctx,
    width: REEL_WIDTH,
    height: REEL_HEIGHT,
    t: 0,
    project,
    brand,
    imageMap,
    videoMap,
    brandAvatarImage,
    showSafeZones: false,
  });
  firstFrame.overflowWarnings.forEach((w) => warningSet.add(w));
  if (typeof videoTrack?.requestFrame === 'function') videoTrack.requestFrame();

  const cleanup = () => {
    try {
      source.stop();
    } catch {
      // Already stopped
    }
    combinedStream.getTracks().forEach((track) => track.stop());
    void liveAudioCtx.close().catch(() => undefined);
  };

  try {
    if (liveAudioCtx.state === 'suspended') {
      await liveAudioCtx.resume();
    }
    recorder.start(250);
    source.start(0);

    const startWall = performance.now();
    const frameIntervalMs = 1000 / renderFps;

    for (let frame = 0; frame < totalFrames; frame += 1) {
      if (signal.aborted) {
        if (recorder.state !== 'inactive') recorder.stop();
        cleanup();
        throw new DOMException('Export cancelled.', 'AbortError');
      }
      const targetTimeSec = frame / renderFps;
      if (videoMap && videoMap.size > 0) {
        for (const vid of videoMap.values()) {
          if (vid.readyState >= 2 && Number.isFinite(vid.duration) && vid.duration > 0.1) {
            const desired = targetTimeSec % vid.duration;
            if (Math.abs(vid.currentTime - desired) > 0.08 && !vid.seeking) {
              vid.currentTime = desired;
            }
          }
        }
      }
      const result = renderReelFrame({
        ctx,
        width: REEL_WIDTH,
        height: REEL_HEIGHT,
        t: targetTimeSec,
        project,
        brand,
        imageMap,
        videoMap,
        brandAvatarImage,
        showSafeZones: false,
      });
      result.overflowWarnings.forEach((w) => warningSet.add(w));
      if (typeof videoTrack?.requestFrame === 'function') videoTrack.requestFrame();

      const elapsedMs = performance.now() - startWall;
      const expectedMs = (frame + 1) * frameIntervalMs;
      const waitMs = expectedMs - elapsedMs;

      if (frame % 3 === 0 || frame === totalFrames - 1) {
        const ratio = (frame + 1) / totalFrames;
        const estTotalMs = elapsedMs > 80 ? elapsedMs / Math.max(0.01, ratio) : totalDurationSec * 1000;
        const etaSec = Math.max(0, (estTotalMs - elapsedMs) / 1000);
        onProgress({
          phase: 'recording',
          currentFrame: frame + 1,
          totalFrames,
          percent: Math.min(Math.round(97 * progressScale), Math.round((10 + ratio * 87) * progressScale)),
          etaSec: Number(etaSec.toFixed(1)),
        });
      }

      if (waitMs > 2) {
        await new Promise<void>((resolve) => {
          const timer = window.setTimeout(resolve, waitMs);
          signal.addEventListener(
            'abort',
            () => {
              window.clearTimeout(timer);
              resolve();
            },
            { once: true }
          );
        });
      } else if (frame % 5 === 0) {
        await new Promise<void>((resolve) => window.setTimeout(resolve, 0));
      }
    }

    onProgress({
      phase: 'finalizing',
      currentFrame: totalFrames,
      totalFrames,
      percent: 99,
      etaSec: 0,
    });
    if (recorder.state !== 'inactive') {
      recorder.stop();
    }
    const blob = await stopPromise;
    cleanup();
    onProgress({
      phase: 'finalizing',
      currentFrame: totalFrames,
      totalFrames,
      percent: 100,
      etaSec: 0,
    });
    return {
      blob,
      mimeType,
      durationSec: totalDurationSec,
      fps: renderFps,
      warnings: Array.from(warningSet),
    };
  } catch (err) {
    if (recorder.state !== 'inactive') {
      try {
        recorder.stop();
      } catch {
        // Ignore
      }
    }
    cleanup();
    throw err;
  }
}

export async function exportReelMp4(params: {
  project: ReelProject;
  brand: BrandSettings;
  imageMap: Map<string, HTMLImageElement>;
  videoMap?: Map<string, HTMLVideoElement>;
  brandAvatarImage?: HTMLImageElement | null;
  voiceBuffer: AudioBuffer | null;
  uploadedMusicBuffer: AudioBuffer | null;
  signal: AbortSignal;
  onProgress: (progress: ExportProgress) => void;
}): Promise<{
  blob: Blob;
  extension: 'mp4' | 'webm';
  mimeType: string;
  durationSec: number;
  fps: number;
  warnings: string[];
}> {
  const caps = await fetchExportCapabilities();
  const targetFps = EXPORT_MP4_FPS;
  const nativeMp4Mime = !caps.ffmpegAvailable ? pickNativeMp4MimeType() : null;

  const recorded = await exportReelWebm({
    ...params,
    fps: targetFps,
    preferredMimeType: nativeMp4Mime ?? undefined,
    progressScale: caps.ffmpegAvailable ? 0.78 : 1,
  });

  if (nativeMp4Mime && !caps.ffmpegAvailable) {
    return {
      blob: recorded.blob,
      extension: 'mp4',
      mimeType: nativeMp4Mime,
      durationSec: recorded.durationSec,
      fps: targetFps,
      warnings: recorded.warnings,
    };
  }

  if (caps.ffmpegAvailable) {
    const totalFrames = Math.max(1, Math.ceil(recorded.durationSec * targetFps));
    params.onProgress({
      phase: 'encoding',
      currentFrame: totalFrames,
      totalFrames,
      percent: 86,
      etaSec: Math.max(2, Math.round(recorded.durationSec * 0.28)),
    });
    const res = await fetch(`/api/export/mp4?fps=${targetFps}`, {
      method: 'POST',
      headers: { 'Content-Type': recorded.blob.type.startsWith('video/mp4') ? 'video/mp4' : 'video/webm' },
      body: recorded.blob,
      signal: params.signal,
    });
    if (res.ok) {
      const mp4Blob = await res.blob();
      params.onProgress({
        phase: 'finalizing',
        currentFrame: totalFrames,
        totalFrames,
        percent: 100,
        etaSec: 0,
      });
      return {
        blob: mp4Blob,
        extension: 'mp4',
        mimeType: 'video/mp4',
        durationSec: recorded.durationSec,
        fps: targetFps,
        warnings: recorded.warnings,
      };
    }
    const warnings = [
      ...recorded.warnings,
      'MP4 conversion failed on the server, so your 30 fps WebM render was saved instead.',
    ];
    return {
      blob: recorded.blob,
      extension: 'webm',
      mimeType: recorded.mimeType,
      durationSec: recorded.durationSec,
      fps: targetFps,
      warnings,
    };
  }

  return {
    blob: recorded.blob,
    extension: 'webm',
    mimeType: recorded.mimeType,
    durationSec: recorded.durationSec,
    fps: targetFps,
    warnings: [
      ...recorded.warnings,
      'Direct MP4 encoding is unavailable offline in this browser, so your 30 fps WebM file was downloaded instead.',
    ],
  };
}

export async function exportInstagramPostPng(
  project: ReelProject,
  brand: BrandSettings,
  imageMap: Map<string, HTMLImageElement>
): Promise<Blob> {
  const readiness = evaluateExportReadiness(project);
  if (!readiness.canExport) {
    throw new Error(readiness.blockers[0] || 'Export is blocked until all checks pass.');
  }
  await waitForFonts();
  const canvas = document.createElement('canvas');
  canvas.width = POST_WIDTH;
  canvas.height = POST_HEIGHT;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context is unavailable.');
  renderInstagramPostFrame({
    ctx,
    width: POST_WIDTH,
    height: POST_HEIGHT,
    project,
    brand,
    imageMap,
  });
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Could not encode 1080x1350 PNG.'))),
      'image/png'
    );
  });
}

export async function exportCoverPng(
  project: ReelProject,
  brand: BrandSettings,
  imageMap: Map<string, HTMLImageElement>
): Promise<Blob> {
  const readiness = evaluateExportReadiness(project);
  if (!readiness.canExport) {
    throw new Error(readiness.blockers[0] || 'Export is blocked until all checks pass.');
  }
  await waitForFonts();
  const canvas = document.createElement('canvas');
  canvas.width = REEL_WIDTH;
  canvas.height = REEL_HEIGHT;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context is unavailable.');
  renderCoverFrame({
    ctx,
    width: REEL_WIDTH,
    height: REEL_HEIGHT,
    project,
    brand,
    imageMap,
  });
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Could not encode 1080x1920 cover PNG.'))),
      'image/png'
    );
  });
}

export function downloadVoiceoverSheet(project: ReelProject, brand: BrandSettings) {
  const text = formatVoiceoverTimingSheet(project, brand);
  const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
  downloadBlob(blob, `${slugifyFilename(project.name)}-voiceover.txt`);
}

export function downloadProjectJson(project: ReelProject, brand: BrandSettings) {
  const json = serializeProjectBundle(project, brand);
  const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
  downloadBlob(blob, `${slugifyFilename(project.name)}.reelmaker.json`);
}

export function downloadSrtSubtitles(project: ReelProject) {
  const srt = formatSrtSubtitles(project);
  const blob = new Blob([srt], { type: 'application/x-subrip;charset=utf-8' });
  downloadBlob(blob, `${slugifyFilename(project.name)}.srt`);
}
