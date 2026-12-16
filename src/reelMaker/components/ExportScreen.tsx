import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Download,
  FileText,
  Film,
  Image as ImageIcon,
  Loader2,
  ShieldAlert,
  X,
} from 'lucide-react';
import {
  renderCoverFrame,
  renderInstagramPostFrame,
  renderReelFrame,
} from '../canvasRenderer';
import {
  downloadBlob,
  downloadSrtSubtitles,
  downloadVoiceoverSheet,
  exportCoverPng,
  exportInstagramPostPng,
  exportReelMp4,
  exportReelWebm,
  fetchExportCapabilities,
  slugifyFilename,
} from '../exporter';
import type { ExportProgress } from '../exporter';
import {
  EXPORT_MP4_FPS,
  FPS,
  POST_HEIGHT,
  POST_WIDTH,
  REEL_HEIGHT,
  REEL_WIDTH,
  evaluateExportReadiness,
  getEffectiveTotalDuration,
} from '../rules';
import type { BrandSettings, ReelProject } from '../types';

interface ExportScreenProps {
  project: ReelProject;
  brand: BrandSettings;
  imageMap: Map<string, HTMLImageElement>;
  videoMap: Map<string, HTMLVideoElement>;
  brandAvatarImage?: HTMLImageElement | null;
  voiceBuffer: AudioBuffer | null;
  uploadedMusicBuffer: AudioBuffer | null;
  onGoToScript: () => void;
  onGoToLibrary: () => void;
  onStatusMessage: (msg: string, tone?: 'info' | 'error') => void;
}

export function ExportScreen({
  project,
  brand,
  imageMap,
  videoMap,
  brandAvatarImage,
  voiceBuffer,
  uploadedMusicBuffer,
  onGoToScript,
  onGoToLibrary,
  onStatusMessage,
}: ExportScreenProps) {
  const [progress, setProgress] = useState<ExportProgress | null>(null);
  const [exportMode, setExportMode] = useState<'mp4' | 'webm' | null>(null);
  const [ffmpegAvailable, setFfmpegAvailable] = useState<boolean | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const [exportWarnings, setExportWarnings] = useState<string[]>([]);
  const [lastVideo, setLastVideo] = useState<{
    url: string;
    sizeMb: string;
    durationSec: number;
    fps: number;
    filename: string;
  } | null>(null);
  const [busyPng, setBusyPng] = useState<'post' | 'cover' | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const lastVideoUrlRef = useRef<string | null>(null);
  const reelThumbRef = useRef<HTMLCanvasElement | null>(null);
  const postThumbRef = useRef<HTMLCanvasElement | null>(null);
  const coverThumbRef = useRef<HTMLCanvasElement | null>(null);

  const isExportingVideo = exportMode !== null;
  const readiness = evaluateExportReadiness(project);
  const totalDuration = getEffectiveTotalDuration(project.lines, project.voice);
  const totalMp4Frames = Math.ceil(totalDuration * EXPORT_MP4_FPS);

  useEffect(() => {
    let active = true;
    void fetchExportCapabilities().then((caps) => {
      if (active) setFfmpegAvailable(caps.ffmpegAvailable);
    });
    return () => {
      active = false;
      abortRef.current?.abort();
      if (lastVideoUrlRef.current) URL.revokeObjectURL(lastVideoUrlRef.current);
    };
  }, []);

  useEffect(() => {
    const rCtx = reelThumbRef.current?.getContext('2d');
    if (rCtx) {
      renderReelFrame({
        ctx: rCtx,
        width: 270,
        height: 480,
        t: 0,
        project,
        brand,
        imageMap,
        videoMap,
        brandAvatarImage,
        showSafeZones: false,
      });
    }
    const pCtx = postThumbRef.current?.getContext('2d');
    if (pCtx) {
      renderInstagramPostFrame({
        ctx: pCtx,
        width: 270,
        height: 338,
        project,
        brand,
        imageMap,
      });
    }
    const cCtx = coverThumbRef.current?.getContext('2d');
    if (cCtx) {
      renderCoverFrame({
        ctx: cCtx,
        width: 270,
        height: 480,
        project,
        brand,
        imageMap,
      });
    }
  }, [project, brand, imageMap, videoMap, brandAvatarImage]);

  const handleExportMp4 = async () => {
    if (!readiness.canExport) return;
    setExportError(null);
    setExportWarnings([]);
    const controller = new AbortController();
    abortRef.current = controller;
    setExportMode('mp4');

    try {
      const result = await exportReelMp4({
        project,
        brand,
        imageMap,
        videoMap,
        brandAvatarImage,
        voiceBuffer,
        uploadedMusicBuffer,
        signal: controller.signal,
        onProgress: setProgress,
      });
      const filename = `${slugifyFilename(project.name)}-1080x1920-${result.fps}fps.${result.extension}`;
      downloadBlob(result.blob, filename);
      if (lastVideoUrlRef.current) URL.revokeObjectURL(lastVideoUrlRef.current);
      const url = URL.createObjectURL(result.blob);
      lastVideoUrlRef.current = url;
      setLastVideo({
        url,
        sizeMb: (result.blob.size / (1024 * 1024)).toFixed(2),
        durationSec: result.durationSec,
        fps: result.fps,
        filename,
      });
      setExportWarnings(result.warnings);
      onStatusMessage(
        `Exported ${filename} (${result.durationSec.toFixed(1)} s @ ${result.fps} fps).`
      );
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        onStatusMessage('Video export cancelled.');
      } else {
        const message = err instanceof Error ? err.message : 'MP4 export failed.';
        setExportError(message);
        onStatusMessage(message, 'error');
      }
    } finally {
      setExportMode(null);
      setProgress(null);
      abortRef.current = null;
    }
  };

  const handleExportWebm = async () => {
    if (!readiness.canExport) return;
    setExportError(null);
    setExportWarnings([]);
    const controller = new AbortController();
    abortRef.current = controller;
    setExportMode('webm');

    try {
      const result = await exportReelWebm({
        project,
        brand,
        imageMap,
        videoMap,
        brandAvatarImage,
        voiceBuffer,
        uploadedMusicBuffer,
        signal: controller.signal,
        onProgress: setProgress,
      });
      const filename = `${slugifyFilename(project.name)}-1080x1920.webm`;
      downloadBlob(result.blob, filename);
      if (lastVideoUrlRef.current) URL.revokeObjectURL(lastVideoUrlRef.current);
      const url = URL.createObjectURL(result.blob);
      lastVideoUrlRef.current = url;
      setLastVideo({
        url,
        sizeMb: (result.blob.size / (1024 * 1024)).toFixed(2),
        durationSec: result.durationSec,
        fps: result.fps,
        filename,
      });
      setExportWarnings(result.warnings);
      onStatusMessage(`Exported ${filename} (${result.durationSec.toFixed(1)} s @ ${FPS} fps).`);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        onStatusMessage('Video export cancelled.');
      } else {
        const message = err instanceof Error ? err.message : 'WebM export failed.';
        setExportError(message);
        onStatusMessage(message, 'error');
      }
    } finally {
      setExportMode(null);
      setProgress(null);
      abortRef.current = null;
    }
  };

  const handleExportPostPng = async () => {
    if (!readiness.canExport) return;
    setExportError(null);
    setBusyPng('post');
    try {
      const blob = await exportInstagramPostPng(project, brand, imageMap);
      const filename = `${slugifyFilename(project.name)}-instagram-1080x1350.png`;
      downloadBlob(blob, filename);
      onStatusMessage(`Downloaded ${filename}.`);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Instagram picture export failed.';
      setExportError(message);
      onStatusMessage(message, 'error');
    } finally {
      setBusyPng(null);
    }
  };

  const handleExportCoverPng = async () => {
    if (!readiness.canExport) return;
    setExportError(null);
    setBusyPng('cover');
    try {
      const blob = await exportCoverPng(project, brand, imageMap);
      const filename = `${slugifyFilename(project.name)}-cover-1080x1920.png`;
      downloadBlob(blob, filename);
      onStatusMessage(`Downloaded ${filename}.`);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Cover PNG export failed.';
      setExportError(message);
      onStatusMessage(message, 'error');
    } finally {
      setBusyPng(null);
    }
  };

  return (
    <div className="space-y-7">
      <div className="flex flex-col gap-3 border-b border-white/10 pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-medium text-[#9CA3AF]">
            Module F · Deterministic browser render
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-[#F5F6F3] sm:text-3xl">
            Export deliverables
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm text-[#A1A6B3]">
            Export a 1080×1920 MP4 reel at 30 fps with your voiceover mixed in (plus offline WebM fallback), matching 1080×1350 Instagram picture PNG, 1080×1920 cover PNG, and timed subtitle files.
          </p>
        </div>
        <span className="font-mono text-xs text-[#C5C9D3] tabular-nums shrink-0">
          {totalDuration.toFixed(1)} s · {totalMp4Frames} frames · {EXPORT_MP4_FPS} fps
        </span>
      </div>

      {/* Pre-export readiness panel */}
      <section
        data-testid="export-readiness-panel"
        className={`rounded-xl border p-5 space-y-3 ${
          readiness.canExport
            ? 'border-[#C6FF3D]/35 bg-[#13180F]'
            : 'border-amber-400/40 bg-amber-500/10'
        }`}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-2.5">
            {readiness.canExport ? (
              <Check className="mt-0.5 h-5 w-5 shrink-0 text-[#C6FF3D]" aria-hidden="true" />
            ) : (
              <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-amber-300" aria-hidden="true" />
            )}
            <div>
              <h2 className="text-sm font-semibold text-[#F5F6F3]">
                {readiness.canExport
                  ? 'All pre-export checks passed'
                  : 'Export blocked until required checks are cleared'}
              </h2>
              <p className="mt-0.5 text-xs text-[#C5C9D3]">
                {readiness.canExport
                  ? project.voice
                    ? `Voice track attached (${project.voice.durationSec.toFixed(1)} s) with ducked audio mix ready.`
                    : 'No voice uploaded. Video will export as a silent preview with your selected music bed and Tamil captions.'
                  : 'Resolve the items below to unlock video, picture, and cover downloads.'}
              </p>
            </div>
          </div>
        </div>

        {readiness.blockers.length > 0 && (
          <ul className="space-y-2 pt-1 text-xs text-amber-100">
            {readiness.blockers.map((blocker, i) => (
              <li key={i} className="flex flex-wrap items-center justify-between gap-2">
                <span>· {blocker}</span>
                {blocker.includes('fact-check') || blocker.includes('hook') ? (
                  <button
                    type="button"
                    onClick={onGoToScript}
                    className="font-semibold text-[#C6FF3D] hover:underline cursor-pointer"
                  >
                    Open Script &amp; Fact Check
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onGoToLibrary}
                    className="font-semibold text-[#C6FF3D] hover:underline cursor-pointer"
                  >
                    Open Library
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}

        {readiness.ctaPromises.length > 0 && (
          <div className="flex items-start gap-2 border-t border-white/10 pt-3 text-xs text-amber-200">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-300" aria-hidden="true" />
            <span>
              Reminder: your CTA promises {readiness.ctaPromises.join(', ')}. Have it ready to deliver once posted.
            </span>
          </div>
        )}
      </section>

      {exportError && (
        <div
          role="alert"
          className="rounded-xl border border-red-400/40 bg-red-500/10 p-4 text-xs text-red-200"
        >
          {exportError}
        </div>
      )}

      {/* Active WebM export progress bar */}
      {isExportingVideo && progress && (
        <div
          role="status"
          data-testid="export-progress-box"
          className="rounded-xl border border-[#C6FF3D]/40 bg-[#111317] p-5 space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex items-center gap-2 text-sm font-semibold text-[#F5F6F3]">
              <Loader2 className="h-4 w-4 animate-spin text-[#C6FF3D]" aria-hidden="true" />
              <span>
                {progress.phase === 'fonts' && 'Loading Tamil and display fonts...'}
                {progress.phase === 'audio' && 'Mixing voiceover and music with ducking...'}
                {progress.phase === 'recording' &&
                  `Rendering frame ${progress.currentFrame} of ${progress.totalFrames}`}
                {progress.phase === 'encoding' && 'Encoding 1080×1920 H.264 MP4 (30 fps)...'}
                {progress.phase === 'finalizing' &&
                  (exportMode === 'mp4' ? 'Finalizing MP4 download...' : 'Finalizing WebM file...')}
              </span>
            </div>
            <div className="flex items-center gap-3 font-mono text-xs tabular-nums text-[#C5C9D3]">
              <span>{progress.percent}%</span>
              {progress.etaSec > 0 && <span>Est. {progress.etaSec.toFixed(0)}s left</span>}
              <button
                type="button"
                onClick={() => abortRef.current?.abort()}
                className="inline-flex min-h-[32px] items-center gap-1 rounded-md border border-white/20 px-2.5 py-1 text-xs font-sans font-semibold text-white hover:border-red-400 hover:text-red-300 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
                Cancel
              </button>
            </div>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
            <div
              style={{ width: `${progress.percent}%` }}
              className="h-full bg-[#C6FF3D] transition-[width] duration-150"
            />
          </div>
        </div>
      )}

      {/* Three visual output cards */}
      <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
        <div className="flex flex-col justify-between rounded-xl border border-white/10 bg-[#111317] p-5 space-y-4">
          <div className="space-y-3">
            <div className="flex items-baseline justify-between">
              <h2 className="text-sm font-semibold text-[#F5F6F3]">Reel video (MP4 · 30 fps)</h2>
              <span className="font-mono text-[11px] text-[#9CA3AF] tabular-nums">
                {REEL_WIDTH}×{REEL_HEIGHT}
              </span>
            </div>
            <div className="flex justify-center rounded-lg bg-[#090A0C] p-3 border border-white/8">
              <canvas
                ref={reelThumbRef}
                width={270}
                height={480}
                className="h-56 w-auto rounded"
              />
            </div>
            <p className="font-mono text-[11px] text-[#9CA3AF] tabular-nums">
              {EXPORT_MP4_FPS} fps · {totalDuration.toFixed(1)}s · {project.voice ? 'VO mixed' : 'Music + captions'}
              {ffmpegAvailable === true ? ' · H.264 ready' : ffmpegAvailable === false ? ' · Offline fallback' : ''}
            </p>
          </div>
          <div className="space-y-2">
            <button
              type="button"
              disabled={!readiness.canExport || isExportingVideo}
              data-testid="export-mp4-btn"
              onClick={() => void handleExportMp4()}
              className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-lg bg-[#C6F432] px-4 py-2 text-xs font-bold text-[#0B0C1E] hover:bg-[#D5FA5D] disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
            >
              <Film className="h-4 w-4" aria-hidden="true" />
              {exportMode === 'mp4' ? 'Exporting MP4...' : 'Export MP4 (30 fps)'}
            </button>
            <button
              type="button"
              disabled={!readiness.canExport || isExportingVideo}
              data-testid="export-webm-btn"
              onClick={() => void handleExportWebm()}
              className="inline-flex min-h-[36px] w-full items-center justify-center gap-1.5 rounded-lg border border-white/15 bg-[#171A20] px-3 py-1.5 text-[11px] font-semibold text-[#D5D9E2] hover:border-white/35 hover:text-white disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
            >
              {exportMode === 'webm' ? 'Rendering WebM...' : 'Export WebM (offline)'}
            </button>
          </div>
        </div>

        <div className="flex flex-col justify-between rounded-xl border border-white/10 bg-[#111317] p-5 space-y-4">
          <div className="space-y-3">
            <div className="flex items-baseline justify-between">
              <h2 className="text-sm font-semibold text-[#F5F6F3]">Instagram picture</h2>
              <span className="font-mono text-[11px] text-[#9CA3AF] tabular-nums">
                {POST_WIDTH}×{POST_HEIGHT}
              </span>
            </div>
            <div className="flex justify-center rounded-lg bg-[#090A0C] p-3 border border-white/8">
              <canvas
                ref={postThumbRef}
                width={270}
                height={338}
                className="h-56 w-auto rounded"
              />
            </div>
            <p className="font-mono text-[11px] text-[#9CA3AF] tabular-nums">
              4:5 portrait PNG · Built from active scenes
            </p>
          </div>
          <button
            type="button"
            disabled={!readiness.canExport || busyPng !== null}
            data-testid="export-post-png-btn"
            onClick={() => void handleExportPostPng()}
            className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-lg border border-white/15 bg-[#171A20] px-4 py-2 text-xs font-semibold text-[#F5F6F3] hover:border-[#C6FF3D] hover:text-[#C6FF3D] disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
          >
            <ImageIcon className="h-4 w-4" aria-hidden="true" />
            {busyPng === 'post' ? 'Preparing PNG...' : 'Export 1080×1350 PNG'}
          </button>
        </div>

        <div className="flex flex-col justify-between rounded-xl border border-white/10 bg-[#111317] p-5 space-y-4">
          <div className="space-y-3">
            <div className="flex items-baseline justify-between">
              <h2 className="text-sm font-semibold text-[#F5F6F3]">Reel cover image</h2>
              <span className="font-mono text-[11px] text-[#9CA3AF] tabular-nums">
                {REEL_WIDTH}×{REEL_HEIGHT}
              </span>
            </div>
            <div className="flex justify-center rounded-lg bg-[#090A0C] p-3 border border-white/8">
              <canvas
                ref={coverThumbRef}
                width={270}
                height={480}
                className="h-56 w-auto rounded"
              />
            </div>
            <p className="font-mono text-[11px] text-[#9CA3AF] tabular-nums">
              9:16 PNG · Center-framed for profile grid
            </p>
          </div>
          <button
            type="button"
            disabled={!readiness.canExport || busyPng !== null}
            data-testid="export-cover-png-btn"
            onClick={() => void handleExportCoverPng()}
            className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-lg border border-white/15 bg-[#171A20] px-4 py-2 text-xs font-semibold text-[#F5F6F3] hover:border-[#C6FF3D] hover:text-[#C6FF3D] disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
          >
            <ImageIcon className="h-4 w-4" aria-hidden="true" />
            {busyPng === 'cover' ? 'Preparing PNG...' : 'Export cover PNG'}
          </button>
        </div>
      </div>

      {/* Latest exported WebM preview */}
      {lastVideo && (
        <section className="rounded-xl border border-white/10 bg-[#111317] p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-[#F5F6F3]">Latest render</h2>
              <p className="font-mono text-xs text-[#9CA3AF] tabular-nums">
                {lastVideo.filename} · {lastVideo.sizeMb} MB · {lastVideo.durationSec.toFixed(1)} s · {lastVideo.fps} fps
              </p>
            </div>
            <a
              href={lastVideo.url}
              download={lastVideo.filename}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-white/15 px-3 py-1.5 text-xs font-semibold text-[#C6FF3D] hover:border-[#C6FF3D]"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Download again
            </a>
          </div>
          <video controls src={lastVideo.url} className="max-h-72 rounded-lg bg-[#090A0C]" />
          {exportWarnings.length > 0 && (
            <div className="text-xs text-amber-200 space-y-1">
              {exportWarnings.map((w, i) => (
                <p key={i}>· {w}</p>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Voiceover sheet + optional FFmpeg server helper note */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="flex flex-col justify-between gap-3 rounded-xl border border-white/10 bg-[#111317] p-5 sm:flex-row sm:items-center">
          <div>
            <h2 className="text-sm font-semibold text-[#F5F6F3]">Voiceover timing sheet</h2>
            <p className="mt-0.5 text-xs text-[#9CA3AF]">
              Plain text file listing every line with start and end timecodes for recording outside the browser.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              data-testid="export-srt-btn"
              onClick={() => {
                downloadSrtSubtitles(project);
                onStatusMessage('Downloaded timed subtitles (.srt) for CapCut, Premiere, or Instagram.');
              }}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-[#C6FF3D] px-3.5 py-2 text-xs font-bold text-[#090A0C] hover:bg-[#D5FF6B] cursor-pointer whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Download .srt
            </button>
            <button
              type="button"
              onClick={() => {
                downloadVoiceoverSheet(project, brand);
                onStatusMessage('Downloaded voiceover timing sheet (.txt).');
              }}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-white/15 px-3.5 py-2 text-xs font-semibold text-[#F5F6F3] hover:border-[#C6FF3D] hover:text-[#C6FF3D] cursor-pointer whitespace-nowrap"
            >
              <FileText className="h-3.5 w-3.5" aria-hidden="true" />
              Download .txt
            </button>
          </div>
        </div>

        <div className="rounded-xl border border-white/10 bg-[#111317] p-5 space-y-1.5">
          <h2 className="text-sm font-semibold text-[#F5F6F3]">Built-in H.264 MP4 encoder</h2>
          <p className="text-xs leading-relaxed text-[#9CA3AF]">
            {ffmpegAvailable
              ? 'Server-side FFmpeg is active. Export MP4 renders 1080×1920 at 30 fps with mixed voiceover and music, then wraps it as Instagram-ready H.264/AAC MP4 with faststart metadata.'
              : 'If the MP4 encoder is offline, the exporter automatically saves a browser-recorded MP4 (when supported) or WebM video.'}
          </p>
          <p className="pt-1 font-mono text-[11px] text-[#A1A6B3]">
            Reach depends on watch time, saves and shares.
          </p>
        </div>
      </div>
    </div>
  );
}
