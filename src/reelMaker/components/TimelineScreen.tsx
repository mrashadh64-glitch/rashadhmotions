import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Film,
  Grid,
  Loader2,
  Music,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Upload,
} from 'lucide-react';
import { audioBufferToWavBlob, renderMixedAudioBuffer } from '../audioEngine';
import { renderReelFrame } from '../canvasRenderer';
import { SIGNATURE_MOTION_PRESET_IDS } from '../creatorPack';
import {
  ANIMATION_LABELS,
  FPS,
  STYLE_PRESET_LIST,
  TEMPLATE_DEFINITIONS,
  compileTimelineScenes,
  formatTimecode,
  getEffectiveTotalDuration,
  isAssetSelectableForScene,
  rebalanceReferenceTimings,
} from '../rules';
import type {
  AnimationType,
  AudioMixSettings,
  BgKeyMode,
  BrandSettings,
  CutoutMotionType,
  MediaAssetMeta,
  MusicStyleId,
  ReelProject,
  ScriptLine,
  StylePresetId,
  TemplateId,
} from '../types';
import { GuardedInput, GuardedTextarea } from './EmojiGuardInput';

interface TimelineScreenProps {
  project: ReelProject;
  brand: BrandSettings;
  imageMap: Map<string, HTMLImageElement>;
  videoMap: Map<string, HTMLVideoElement>;
  brandAvatarImage?: HTMLImageElement | null;
  voiceBuffer: AudioBuffer | null;
  uploadedMusicBuffer: AudioBuffer | null;
  onUpdateProject: (patch: Partial<ReelProject>) => void;
  onUpdateLine: (lineId: string, patch: Partial<ScriptLine>) => void;
  onReplaceLines: (lines: ScriptLine[]) => void;
  onUpdateAsset: (assetId: string, patch: Partial<MediaAssetMeta>) => void;
  onAutoPairCutouts: () => void;
  onUpdateAudio: (patch: Partial<AudioMixSettings>) => void;
  onUploadMusicFile: (file: File) => Promise<void>;
  onEmojiRejected: (msg: string) => void;
  onStatusMessage: (msg: string, tone?: 'info' | 'error') => void;
}

const MUSIC_STYLES: Array<{ id: MusicStyleId; label: string }> = [
  { id: 'none', label: 'No music' },
  { id: 'pulse-minimal', label: 'Minimal pulse' },
  { id: 'warm-ambient', label: 'Warm ambient' },
  { id: 'kinetic-perc', label: 'Kinetic percussion' },
  { id: 'uploaded', label: 'Uploaded track' },
];

export function TimelineScreen({
  project,
  brand,
  imageMap,
  videoMap,
  brandAvatarImage,
  voiceBuffer,
  uploadedMusicBuffer,
  onUpdateProject,
  onUpdateLine,
  onReplaceLines,
  onUpdateAsset,
  onAutoPairCutouts,
  onUpdateAudio,
  onUploadMusicFile,
  onEmojiRejected,
  onStatusMessage,
}: TimelineScreenProps) {
  const [currentTime, setCurrentTime] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [showSafeZones, setShowSafeZones] = useState(true);
  const [selectedLineId, setSelectedLineId] = useState<string>(project.lines[0]?.id ?? '');
  const [overflowWarnings, setOverflowWarnings] = useState<string[]>([]);
  const [isRenderingMix, setIsRenderingMix] = useState(false);
  const [mixPreviewUrl, setMixPreviewUrl] = useState<string | null>(null);
  const [resizingLineIdx, setResizingLineIdx] = useState<number | null>(null);
  const [videoPaintTick, setVideoPaintTick] = useState(0);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const musicInputRef = useRef<HTMLInputElement | null>(null);
  const playStartWallRef = useRef<number>(0);
  const playStartCtxRef = useRef<number | null>(null);
  const playStartTimeRef = useRef<number>(0);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const audioSourceRef = useRef<AudioBufferSourceNode | null>(null);
  const rafRef = useRef<number | null>(null);
  const mixUrlRef = useRef<string | null>(null);

  const scenes = useMemo(() => compileTimelineScenes(project, brand), [project, brand]);
  const totalDuration = useMemo(
    () => Math.max(0.5, getEffectiveTotalDuration(project.lines, project.voice)),
    [project.lines, project.voice]
  );

  useEffect(() => {
    if (currentTime > totalDuration) setCurrentTime(0);
  }, [currentTime, totalDuration]);

  useEffect(() => {
    if (!project.lines.some((l) => l.id === selectedLineId) && project.lines[0]) {
      setSelectedLineId(project.lines[0].id);
    }
  }, [project.lines, selectedLineId]);

  useEffect(() => {
    return () => {
      if (mixUrlRef.current) URL.revokeObjectURL(mixUrlRef.current);
      if (rafRef.current !== null) window.cancelAnimationFrame(rafRef.current);
      if (audioSourceRef.current) {
        try {
          audioSourceRef.current.stop();
          audioSourceRef.current.disconnect();
        } catch {
          // Ignore
        }
        audioSourceRef.current = null;
      }
      if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
        void audioCtxRef.current.close().catch(() => undefined);
      }
    };
  }, []);

  // Keep assigned scene video element synced to the playhead
  useEffect(() => {
    const active =
      scenes.find((s) => currentTime >= s.outStartSec && currentTime < s.outEndSec) ??
      scenes[scenes.length - 1];
    if (!active) return;
    const localT = Math.max(0, currentTime - active.outStartSec);
    const cleanups: Array<() => void> = [];
    for (const el of active.elements) {
      if (el.kind !== 'image' || !el.assetId) continue;
      const vid = videoMap.get(el.assetId);
      if (!vid) continue;
      const bump = () => setVideoPaintTick((n) => n + 1);
      vid.addEventListener('seeked', bump);
      vid.addEventListener('loadeddata', bump);
      cleanups.push(() => {
        vid.removeEventListener('seeked', bump);
        vid.removeEventListener('loadeddata', bump);
      });
      if (vid.readyState >= 1 && Number.isFinite(vid.duration) && vid.duration > 0.1) {
        const target = (localT + 0.35) % vid.duration;
        if (Math.abs(vid.currentTime - target) > 0.09 && !vid.seeking) {
          vid.currentTime = target;
        }
      }
    }
    return () => cleanups.forEach((fn) => fn());
  }, [currentTime, scenes, videoMap]);

  // Deterministic preview paint driven strictly by `currentTime`
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const result = renderReelFrame({
      ctx,
      width: 540,
      height: 960,
      t: currentTime,
      project,
      brand,
      imageMap,
      videoMap,
      brandAvatarImage,
      showSafeZones,
    });
    setOverflowWarnings(result.overflowWarnings);
  }, [currentTime, project, brand, imageMap, videoMap, brandAvatarImage, showSafeZones, videoPaintTick]);

  useEffect(() => {
    const stopAudio = () => {
      if (audioSourceRef.current) {
        try {
          audioSourceRef.current.stop();
          audioSourceRef.current.disconnect();
        } catch {
          // Already stopped
        }
        audioSourceRef.current = null;
      }
      playStartCtxRef.current = null;
    };

    if (!isPlaying) {
      stopAudio();
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      return;
    }

    const startOffset = currentTime >= totalDuration - 0.05 ? 0 : currentTime;
    playStartWallRef.current = performance.now();
    playStartTimeRef.current = startOffset;
    stopAudio();

    if (voiceBuffer && startOffset < voiceBuffer.duration - 0.02) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        if (!audioCtxRef.current || audioCtxRef.current.state === 'closed') {
          audioCtxRef.current = new AudioCtx();
        }
        const ctx = audioCtxRef.current;
        if (ctx.state === 'suspended') {
          void ctx.resume().catch(() => undefined);
        }
        const source = ctx.createBufferSource();
        source.buffer = voiceBuffer;
        source.connect(ctx.destination);
        source.start(0, startOffset);
        audioSourceRef.current = source;
        playStartCtxRef.current = ctx.currentTime;
      }
    }

    const tick = (now: number) => {
      const ctx = audioCtxRef.current;
      const elapsed =
        ctx && ctx.state === 'running' && playStartCtxRef.current !== null
          ? Math.max(0, ctx.currentTime - playStartCtxRef.current)
          : (now - playStartWallRef.current) / 1000;
      const next = playStartTimeRef.current + elapsed;
      if (next >= totalDuration) {
        setCurrentTime(totalDuration);
        setIsPlaying(false);
        return;
      }
      setCurrentTime(next);
      rafRef.current = window.requestAnimationFrame(tick);
    };
    rafRef.current = window.requestAnimationFrame(tick);
    return () => {
      stopAudio();
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [isPlaying, totalDuration, voiceBuffer]);

  const activeScene =
    scenes.find((s) => currentTime >= s.outStartSec && currentTime < s.outEndSec) ??
    scenes[scenes.length - 1] ??
    null;

  const selectedLine =
    project.lines.find((l) => l.id === selectedLineId) ?? project.lines[0] ?? null;

  const handleTrackScrub = (clientX: number) => {
    if (!trackRef.current) return;
    const rect = trackRef.current.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
    setIsPlaying(false);
    setCurrentTime(Number((ratio * totalDuration).toFixed(3)));
  };

  const handleResizeDrag = (clientX: number) => {
    if (resizingLineIdx === null || !trackRef.current || project.voice) return;
    const rect = trackRef.current.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
    const pointerSec = ratio * totalDuration;
    const target = project.lines[resizingLineIdx];
    if (!target) return;
    const newDur = Math.max(1.2, Math.min(15, Number((pointerSec - target.refStartSec).toFixed(1))));
    const updated = project.lines.map((line, idx) =>
      idx === resizingLineIdx ? { ...line, refEndSec: line.refStartSec + newDur } : line
    );
    onReplaceLines(rebalanceReferenceTimings(updated));
  };

  const adjustSelectedDuration = (deltaSec: number) => {
    if (!selectedLine) return;
    const updated = project.lines.map((line) =>
      line.id === selectedLine.id
        ? {
            ...line,
            refEndSec: Math.max(
              line.refStartSec + 1.0,
              Number((line.refEndSec + deltaSec).toFixed(1))
            ),
          }
        : line
    );
    onReplaceLines(rebalanceReferenceTimings(updated));
  };

  const handleRenderMixPreview = async () => {
    setIsRenderingMix(true);
    try {
      const { buffer } = await renderMixedAudioBuffer(
        project,
        brand,
        voiceBuffer,
        uploadedMusicBuffer
      );
      const wavBlob = audioBufferToWavBlob(buffer);
      if (mixUrlRef.current) URL.revokeObjectURL(mixUrlRef.current);
      const nextUrl = URL.createObjectURL(wavBlob);
      mixUrlRef.current = nextUrl;
      setMixPreviewUrl(nextUrl);
      onStatusMessage(
        `Rendered ${buffer.duration.toFixed(1)} s stereo mix preview with voice, music, SFX, and ducking.`
      );
    } catch (err) {
      onStatusMessage(
        err instanceof Error ? err.message : 'Could not render mixed audio preview.',
        'error'
      );
    } finally {
      setIsRenderingMix(false);
    }
  };

  const frameNumber = Math.floor(currentTime * FPS);
  const selectableMedia = project.assets;
  const selectedAsset = selectedLine?.assetId
    ? project.assets.find((a) => a.id === selectedLine.assetId) ?? null
    : null;
  const orderedPresets = useMemo(
    () => [
      ...STYLE_PRESET_LIST.filter((p) => SIGNATURE_MOTION_PRESET_IDS.has(p.id)),
      ...STYLE_PRESET_LIST.filter((p) => !SIGNATURE_MOTION_PRESET_IDS.has(p.id)),
    ],
    []
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 border-b border-white/10 pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-medium text-[#9CA3AF]">
            Modules D &amp; E · Deterministic preview and audio mix
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-[#F5F6F3] sm:text-3xl">
            Timeline stage
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            data-testid="timeline-autopair-btn"
            onClick={onAutoPairCutouts}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#C6FF3D]/45 bg-[#182012] px-3 py-1.5 text-xs font-semibold text-[#C6FF3D] hover:bg-[#222E19] cursor-pointer whitespace-nowrap"
          >
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            Auto-pair cutouts
          </button>
          <select
            aria-label="Scene transition"
            data-testid="timeline-transition-select"
            value={project.sceneTransition ?? 'none'}
            onChange={(e) =>
              onUpdateProject({
                sceneTransition: e.target.value as 'none' | 'circle-wipe' | 'whoosh',
              })
            }
            className="min-h-[38px] rounded-lg border border-white/15 bg-[#111317] px-2.5 text-xs font-medium text-[#E5E7EB] focus:border-[#C6FF3D] focus:outline-none cursor-pointer"
          >
            <option value="none">Cut transition</option>
            <option value="circle-wipe">Circle wipe</option>
            <option value="whoosh">Whoosh slide</option>
          </select>
          <button
            type="button"
            aria-pressed={Boolean(project.topProgressBar)}
            data-testid="timeline-topbar-toggle"
            onClick={() => onUpdateProject({ topProgressBar: !project.topProgressBar })}
            className={`inline-flex min-h-[38px] items-center rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              project.topProgressBar
                ? 'border-[#C6FF3D]/60 bg-[#C6FF3D]/12 text-[#C6FF3D]'
                : 'border-white/15 bg-[#111317] text-[#C5C9D3] hover:text-white'
            }`}
          >
            Top bar {project.topProgressBar ? 'on' : 'off'}
          </button>
          <button
            type="button"
            aria-pressed={showSafeZones}
            onClick={() => setShowSafeZones((v) => !v)}
            className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              showSafeZones
                ? 'border-[#C6FF3D]/60 bg-[#C6FF3D]/12 text-[#C6FF3D]'
                : 'border-white/15 bg-[#111317] text-[#C5C9D3] hover:text-white'
            }`}
          >
            <Grid className="h-3.5 w-3.5" aria-hidden="true" />
            Safe zones {showSafeZones ? 'on' : 'off'}
          </button>
          <span className="font-mono text-xs text-[#9CA3AF] tabular-nums">
            {project.voice ? 'Voice time-warp active' : 'Reference timing'}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12 items-start">
        {/* Dominant 9:16 Deterministic Canvas Preview */}
        <div className="xl:col-span-5 flex flex-col items-center space-y-4 rounded-xl border border-white/10 bg-[#111317] p-4 sm:p-5">
          <div className="w-full max-w-[330px] overflow-hidden rounded-xl border border-white/15 bg-[#090A0C]">
            <canvas
              ref={canvasRef}
              width={540}
              height={960}
              data-testid="reel-preview-canvas"
              data-time={currentTime.toFixed(2)}
              data-frame={frameNumber}
              data-scene={activeScene?.id ?? ''}
              data-duration={totalDuration.toFixed(2)}
              className="block aspect-[9/16] w-full h-auto"
            />
          </div>

          <div className="w-full max-w-[340px] space-y-2.5">
            <div className="flex items-center justify-between font-mono text-xs tabular-nums text-[#C5C9D3]">
              <span>
                {formatTimecode(currentTime)} / {formatTimecode(totalDuration)}
              </span>
              <span className="text-[#9CA3AF]">
                F{String(frameNumber).padStart(3, '0')} · {FPS} fps
              </span>
            </div>

            <input
              type="range"
              aria-label="Seek timeline playhead"
              data-testid="timeline-scrubber"
              min={0}
              max={Number(totalDuration.toFixed(2))}
              step={Number((1 / FPS).toFixed(2))}
              value={Math.min(totalDuration, currentTime)}
              onChange={(e) => {
                setIsPlaying(false);
                setCurrentTime(Number(e.target.value));
              }}
              className="h-1.5 w-full cursor-pointer appearance-none rounded-lg bg-white/15 accent-[#C6FF3D]"
            />

            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                aria-label="Restart preview to frame 0"
                onClick={() => {
                  setIsPlaying(false);
                  setCurrentTime(0);
                }}
                className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border border-white/12 bg-[#090A0C] text-[#D5D9E2] hover:border-white/30 cursor-pointer"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label="Step back one frame"
                onClick={() => {
                  setIsPlaying(false);
                  setCurrentTime((t) => Math.max(0, Number((t - 1 / FPS).toFixed(3))));
                }}
                className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border border-white/12 bg-[#090A0C] text-[#D5D9E2] hover:border-white/30 cursor-pointer"
              >
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                data-testid="timeline-play-btn"
                onClick={() => {
                  if (!isPlaying && audioCtxRef.current?.state === 'suspended') {
                    void audioCtxRef.current.resume().catch(() => undefined);
                  }
                  setIsPlaying((p) => !p);
                }}
                className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-2 rounded-lg bg-[#C6FF3D] px-4 text-xs font-bold text-[#090A0C] hover:bg-[#D5FF6B] cursor-pointer"
              >
                {isPlaying ? (
                  <>
                    <Pause className="h-4 w-4" aria-hidden="true" />
                    Pause
                  </>
                ) : (
                  <>
                    <Play className="h-4 w-4" aria-hidden="true" />
                    {voiceBuffer ? 'Play with audio' : 'Play preview'}
                  </>
                )}
              </button>
              <button
                type="button"
                aria-label="Step forward one frame"
                onClick={() => {
                  setIsPlaying(false);
                  setCurrentTime((t) => Math.min(totalDuration, Number((t + 1 / FPS).toFixed(3))));
                }}
                className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border border-white/12 bg-[#090A0C] text-[#D5D9E2] hover:border-white/30 cursor-pointer"
              >
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          {overflowWarnings.length > 0 && (
            <div
              role="status"
              className="w-full rounded-lg border border-amber-400/35 bg-amber-500/10 p-3 text-[11px] text-amber-200 space-y-1"
            >
              <p className="inline-flex items-center gap-1.5 font-semibold text-amber-100">
                <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                Text fit warning
              </p>
              {overflowWarnings.map((w, i) => (
                <p key={i}>{w}</p>
              ))}
            </div>
          )}
        </div>

        {/* Right column: Style presets, drag timeline, inspector, audio engine */}
        <div className="xl:col-span-7 space-y-5">
          {/* Style presets (5 uploaded motion references first, then classic palettes) */}
          <section className="rounded-xl border border-white/10 bg-[#111317] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-[#F5F6F3]">Motion style preset</h2>
              <span className="font-mono text-[10px] text-[#9CA3AF]">
                5 ref styles + 5 classic
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
              {orderedPresets.map((preset) => {
                const active = project.stylePreset === preset.id;
                const isRef = SIGNATURE_MOTION_PRESET_IDS.has(preset.id);
                return (
                  <button
                    key={preset.id}
                    type="button"
                    data-testid={`timeline-preset-${preset.id}`}
                    onClick={() => onUpdateProject({ stylePreset: preset.id as StylePresetId })}
                    className={`rounded-lg border p-2 text-left transition-colors cursor-pointer ${
                      active
                        ? 'border-[#C6FF3D] bg-[#181D13]'
                        : 'border-white/10 bg-[#090A0C] hover:border-white/25'
                    }`}
                  >
                    <div className="flex items-center gap-1 mb-1.5">
                      {preset.swatches.map((hex, i) => (
                        <span
                          key={i}
                          style={{ backgroundColor: hex }}
                          className="h-3 flex-1 rounded-sm border border-white/15"
                        />
                      ))}
                    </div>
                    <p className="truncate text-[11px] font-semibold leading-tight text-[#F5F6F3]">
                      {preset.name}
                    </p>
                    {isRef && (
                      <p className="mt-0.5 font-mono text-[9px] uppercase tracking-wide text-[#C6FF3D]">
                        Ref motion
                      </p>
                    )}
                  </button>
                );
              })}
            </div>
          </section>

          {/* Interactive timeline strip with drag-to-retime right handles */}
          <section className="rounded-xl border border-white/10 bg-[#111317] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-[#F5F6F3]">Scene timeline</h2>
              <span className="text-[11px] text-[#9CA3AF]">
                {project.voice
                  ? 'Retimed automatically to voice anchors · Edit boundaries in Voice'
                  : 'Click to jump · Drag scene right edge to retime'}
              </span>
            </div>

            <div
              ref={trackRef}
              onPointerDown={(e) => {
                if (resizingLineIdx === null) handleTrackScrub(e.clientX);
              }}
              onPointerMove={(e) => {
                if (resizingLineIdx !== null) {
                  handleResizeDrag(e.clientX);
                } else if (e.buttons === 1) {
                  handleTrackScrub(e.clientX);
                }
              }}
              onPointerUp={() => setResizingLineIdx(null)}
              onPointerLeave={() => setResizingLineIdx(null)}
              className="relative overflow-x-auto rounded-lg border border-white/12 bg-[#090A0C] p-2 touch-none"
            >
              <div className="relative min-w-[460px] space-y-1.5">
                <div className="flex h-16 w-full gap-1">
                  {scenes.map((scene, idx) => {
                    const dur = Math.max(0.4, scene.outEndSec - scene.outStartSec);
                    const widthPct = (dur / totalDuration) * 100;
                    const isSelected = scene.id === selectedLineId;
                    const isCurrent = activeScene?.id === scene.id;
                    return (
                      <div
                        key={scene.id}
                        style={{ flex: `${dur} 1 0%`, minWidth: scenes.length <= 6 ? '0px' : '74px' }}
                        className={`relative flex flex-col justify-between overflow-hidden rounded-md border px-2 py-1.5 text-left transition-colors ${
                          isSelected
                            ? 'border-[#C6FF3D] bg-[#1C2314]'
                            : isCurrent
                              ? 'border-white/40 bg-[#1A1D24]'
                              : 'border-white/12 bg-[#13161B]'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedLineId(scene.id);
                            setIsPlaying(false);
                            setCurrentTime(scene.outStartSec);
                          }}
                          className="absolute inset-0 text-left px-2 py-1.5 flex flex-col justify-between cursor-pointer"
                        >
                          <span className="truncate text-[11px] font-semibold text-[#F5F6F3]">
                            {String(idx + 1).padStart(2, '0')} {scene.label}
                          </span>
                          <span className="font-mono text-[10px] text-[#9CA3AF] tabular-nums">
                            {dur.toFixed(1)}s
                          </span>
                        </button>
                        {!project.voice && (
                          <button
                            type="button"
                            aria-label={`Drag edge to retime ${scene.label}`}
                            onPointerDown={(e) => {
                              e.stopPropagation();
                              e.currentTarget.setPointerCapture(e.pointerId);
                              setSelectedLineId(scene.id);
                              setResizingLineIdx(idx);
                            }}
                            className="absolute inset-y-0 right-0 z-10 w-2.5 cursor-ew-resize bg-white/10 hover:bg-[#C6FF3D]"
                          />
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Voice segment bar */}
                {project.voice && (
                  <div className="relative h-5 w-full rounded bg-[#111317]">
                    {project.voice.segments.map((seg) => {
                      const left = (seg.startSec / totalDuration) * 100;
                      const width = ((seg.endSec - seg.startSec) / totalDuration) * 100;
                      return (
                        <span
                          key={seg.id}
                          style={{ left: `${left}%`, width: `${Math.max(0.6, width)}%` }}
                          className="absolute inset-y-0.5 rounded-sm bg-[#C6FF3D]/55"
                        />
                      );
                    })}
                    <span className="relative z-10 px-2 font-mono text-[9px] leading-5 text-[#E5E7EB]">
                      Voice track (ducking active)
                    </span>
                  </div>
                )}

                {/* Playhead hairline */}
                <div
                  aria-hidden="true"
                  style={{ left: `${(currentTime / totalDuration) * 100}%` }}
                  className="pointer-events-none absolute inset-y-0 z-20 w-[2px] -translate-x-1/2 bg-[#C6FF3D]"
                />
              </div>
            </div>
          </section>

          {/* Selected scene quick inspector */}
          {selectedLine && (
            <section className="rounded-xl border border-white/10 bg-[#111317] p-4 space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-[#F5F6F3]">
                  Scene inspector · {selectedLine.label}
                </h2>
                {!project.voice && (
                  <div className="inline-flex items-center gap-1.5 font-mono text-xs tabular-nums">
                    <button
                      type="button"
                      onClick={() => adjustSelectedDuration(-0.5)}
                      className="rounded border border-white/15 px-2 py-1 text-[11px] text-[#F5F6F3] hover:border-[#C6FF3D] cursor-pointer"
                    >
                      -0.5s
                    </button>
                    <span className="text-[#C6FF3D] px-1">
                      {(selectedLine.refEndSec - selectedLine.refStartSec).toFixed(1)}s
                    </span>
                    <button
                      type="button"
                      onClick={() => adjustSelectedDuration(0.5)}
                      className="rounded border border-white/15 px-2 py-1 text-[11px] text-[#F5F6F3] hover:border-[#C6FF3D] cursor-pointer"
                    >
                      +0.5s
                    </button>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <label className="block space-y-1">
                  <span className="text-[11px] text-[#9CA3AF]">Template</span>
                  <select
                    value={selectedLine.templateId}
                    onChange={(e) =>
                      onUpdateLine(selectedLine.id, { templateId: e.target.value as TemplateId })
                    }
                    className="w-full min-h-[38px] rounded-lg border border-white/12 bg-[#090A0C] px-2.5 text-xs text-[#F5F6F3]"
                  >
                    {TEMPLATE_DEFINITIONS.map((tpl) => (
                      <option key={tpl.id} value={tpl.id}>
                        {tpl.name}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block space-y-1">
                  <span className="text-[11px] text-[#9CA3AF]">Text animation</span>
                  <select
                    value={selectedLine.animation}
                    onChange={(e) =>
                      onUpdateLine(selectedLine.id, { animation: e.target.value as AnimationType })
                    }
                    className="w-full min-h-[38px] rounded-lg border border-white/12 bg-[#090A0C] px-2.5 text-xs text-[#F5F6F3]"
                  >
                    {(Object.keys(ANIMATION_LABELS) as AnimationType[]).map((anim) => (
                      <option key={anim} value={anim}>
                        {ANIMATION_LABELS[anim]}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block space-y-1">
                  <span className="text-[11px] text-[#9CA3AF]">Cutout motion</span>
                  <select
                    data-testid="timeline-cutout-motion"
                    value={selectedLine.cutoutMotion ?? ''}
                    onChange={(e) =>
                      onUpdateLine(selectedLine.id, {
                        cutoutMotion: (e.target.value || undefined) as CutoutMotionType | undefined,
                      })
                    }
                    className="w-full min-h-[38px] rounded-lg border border-white/12 bg-[#090A0C] px-2.5 text-xs text-[#F5F6F3]"
                  >
                    <option value="">Auto by preset</option>
                    <option value="orbit">Orbit spotlight ring</option>
                    <option value="slice-assemble">Slice assemble (7 bands)</option>
                    <option value="float">Float drift + sway</option>
                    <option value="pop">Pop spotlight disc</option>
                    <option value="ken-burns">Full frame / Ken Burns</option>
                  </select>
                </label>

                <label className="block space-y-1">
                  <span className="text-[11px] text-[#9CA3AF]">BG cutout removal</span>
                  <select
                    data-testid="timeline-bg-key"
                    disabled={!selectedAsset || selectedAsset.kind !== 'image'}
                    value={selectedAsset?.kind === 'image' ? (selectedAsset.bgKeyMode ?? 'none') : 'none'}
                    onChange={(e) => {
                      if (!selectedAsset || selectedAsset.kind !== 'image') return;
                      const bgKeyMode = e.target.value as BgKeyMode;
                      onUpdateAsset(selectedAsset.id, {
                        bgKeyMode,
                        isCutoutPng: bgKeyMode !== 'none',
                      });
                    }}
                    className="w-full min-h-[38px] rounded-lg border border-white/12 bg-[#090A0C] px-2.5 text-xs text-[#F5F6F3] disabled:opacity-45"
                  >
                    <option value="none">Off (full frame)</option>
                    <option value="white">Remove white BG</option>
                    <option value="green">Remove green screen</option>
                    <option value="grey">Remove grey matte</option>
                    <option value="checker">Remove checker grid</option>
                    <option value="dark">Remove dark BG</option>
                  </select>
                </label>
              </div>

              {/* Visual media strip picker (images, cutouts, and uploaded MP4 video clips) */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] text-[#9CA3AF]">
                    Scene visual ({selectableMedia.length} assets — click any image cutout or MP4 clip)
                  </span>
                  {selectedAsset && (
                    <span className="truncate font-mono text-[10px] text-[#C6FF3D] max-w-[200px]">
                      {selectedAsset.name}
                    </span>
                  )}
                </div>
                <div
                  data-testid="timeline-asset-picker"
                  className="flex items-stretch gap-2 overflow-x-auto pb-1.5"
                >
                  <button
                    type="button"
                    onClick={() => onUpdateLine(selectedLine.id, { assetId: null })}
                    className={`flex h-20 w-16 shrink-0 flex-col items-center justify-center rounded-lg border px-1 text-center text-[10px] font-medium cursor-pointer transition-colors ${
                      !selectedLine.assetId
                        ? 'border-[#C6FF3D] bg-[#1C2314] text-[#C6FF3D]'
                        : 'border-white/12 bg-[#090A0C] text-[#9CA3AF] hover:border-white/30'
                    }`}
                  >
                    Type only
                  </button>
                  {selectableMedia.map((asset) => {
                    const active = selectedLine.assetId === asset.id;
                    const ok = isAssetSelectableForScene(asset);
                    const previewSrc = asset.thumbnailDataUrl || asset.sourceUrl || '';
                    return (
                      <button
                        key={asset.id}
                        type="button"
                        disabled={!ok}
                        title={ok ? asset.name : `${asset.name} — mask date first`}
                        data-testid={`timeline-pick-${asset.id}`}
                        onClick={() =>
                          onUpdateLine(selectedLine.id, {
                            assetId: asset.id,
                            ...(asset.kind === 'video' || !asset.bgKeyMode || asset.bgKeyMode === 'none'
                              ? { cutoutMotion: 'ken-burns' }
                              : selectedLine.cutoutMotion === 'ken-burns'
                                ? { cutoutMotion: undefined }
                                : {}),
                          })
                        }
                        className={`relative h-20 w-16 shrink-0 overflow-hidden rounded-lg border text-left transition-colors cursor-pointer disabled:opacity-40 ${
                          active
                            ? 'border-[#C6FF3D] ring-1 ring-[#C6FF3D]'
                            : 'border-white/12 bg-[#090A0C] hover:border-white/35'
                        }`}
                      >
                        {asset.kind === 'video' ? (
                          asset.sourceUrl ? (
                            <video
                              src={asset.sourceUrl}
                              muted
                              playsInline
                              preload="metadata"
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <div className="flex h-full w-full items-center justify-center bg-[#14171D]">
                              <Film className="h-4 w-4 text-[#9CA3AF]" aria-hidden="true" />
                            </div>
                          )
                        ) : (
                          <img
                            src={previewSrc}
                            alt={asset.name}
                            referrerPolicy="no-referrer"
                            className="h-full w-full object-cover bg-[#181B21]"
                          />
                        )}
                        <span className="absolute inset-x-0 bottom-0 truncate bg-black/78 px-1 py-0.5 text-[8px] font-medium text-[#F5F6F3]">
                          {asset.kind === 'video' ? `MP4 · ${asset.name}` : asset.name}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="block space-y-1">
                  <span className="text-[11px] text-[#9CA3AF]">On-screen headline (line per row)</span>
                  <GuardedTextarea
                    rows={2}
                    value={selectedLine.onScreenText}
                    onChangeValue={(onScreenText) =>
                      onUpdateLine(selectedLine.id, { onScreenText })
                    }
                    onEmojiRejected={onEmojiRejected}
                    className="w-full rounded-lg border border-white/12 bg-[#090A0C] px-3 py-2 text-xs leading-snug text-[#F5F6F3] focus:border-[#C6FF3D] focus:outline-none"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-[11px] text-[#9CA3AF]">Tamil caption pill</span>
                  <GuardedTextarea
                    rows={2}
                    value={selectedLine.captionTa}
                    onChangeValue={(captionTa) => onUpdateLine(selectedLine.id, { captionTa })}
                    onEmojiRejected={onEmojiRejected}
                    className="w-full rounded-lg border border-white/12 bg-[#090A0C] px-3 py-2 text-xs leading-snug text-[#F5F6F3] focus:border-[#C6FF3D] focus:outline-none"
                  />
                </label>
              </div>

              {selectedLine.animation === 'counter' && (
                <div className="grid grid-cols-2 gap-3">
                  <label className="block space-y-1">
                    <span className="text-[11px] text-[#9CA3AF]">
                      Counter value (confirm in Fact check)
                    </span>
                    <input
                      type="number"
                      value={selectedLine.counterTarget ?? ''}
                      onChange={(e) =>
                        onUpdateLine(selectedLine.id, {
                          counterTarget: e.target.value === '' ? null : Number(e.target.value),
                        })
                      }
                      className="w-full min-h-[36px] rounded-lg border border-white/12 bg-[#090A0C] px-3 font-mono text-xs text-[#F5F6F3]"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-[11px] text-[#9CA3AF]">Counter suffix</span>
                    <GuardedInput
                      type="text"
                      value={selectedLine.counterSuffix}
                      onChangeValue={(counterSuffix) =>
                        onUpdateLine(selectedLine.id, { counterSuffix })
                      }
                      onEmojiRejected={onEmojiRejected}
                      placeholder="Example: s or steps"
                      className="w-full min-h-[36px] rounded-lg border border-white/12 bg-[#090A0C] px-3 font-mono text-xs text-[#F5F6F3]"
                    />
                  </label>
                </div>
              )}
            </section>
          )}

          {/* Audio Engine Controls (Module E) */}
          <section className="rounded-xl border border-white/10 bg-[#111317] p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="inline-flex items-center gap-2 text-sm font-semibold text-[#F5F6F3]">
                <Music className="h-4 w-4 text-[#C6FF3D]" aria-hidden="true" />
                Audio mix, music bed, and ducking
              </h2>
              <button
                type="button"
                disabled={isRenderingMix}
                onClick={() => void handleRenderMixPreview()}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-white/15 bg-[#090A0C] px-3 py-1.5 text-xs font-semibold text-[#F5F6F3] hover:border-[#C6FF3D] hover:text-[#C6FF3D] disabled:opacity-55 cursor-pointer whitespace-nowrap"
              >
                {isRenderingMix && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
                {isRenderingMix ? 'Mixing...' : 'Preview final mix'}
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {MUSIC_STYLES.map((style) => {
                const active = project.audio.musicStyle === style.id;
                const disabled = style.id === 'uploaded' && !project.audio.uploadedMusicId;
                return (
                  <button
                    key={style.id}
                    type="button"
                    disabled={disabled}
                    onClick={() => onUpdateAudio({ musicStyle: style.id })}
                    className={`min-h-[36px] rounded-md px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer disabled:opacity-40 whitespace-nowrap ${
                      active
                        ? 'bg-[#C6FF3D] text-[#090A0C] font-bold'
                        : 'border border-white/12 bg-[#090A0C] text-[#C5C9D3] hover:text-white'
                    }`}
                  >
                    {style.label}
                  </button>
                );
              })}
              <input
                ref={musicInputRef}
                type="file"
                accept="audio/*"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void onUploadMusicFile(file);
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                onClick={() => musicInputRef.current?.click()}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-md border border-white/15 px-3 py-1.5 text-xs text-[#D5D9E2] hover:border-white/35 cursor-pointer whitespace-nowrap"
              >
                <Upload className="h-3 w-3" aria-hidden="true" />
                {project.audio.uploadedMusicName ? `Replace (${project.audio.uploadedMusicName.slice(0, 14)})` : 'Upload music'}
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 text-xs">
              <label className="space-y-1">
                <span className="flex justify-between text-[#A1A6B3] tabular-nums">
                  <span>Music level</span>
                  <span className="font-mono">{project.audio.musicVolumeDb} dB</span>
                </span>
                <input
                  type="range"
                  min={-30}
                  max={-6}
                  step={1}
                  value={project.audio.musicVolumeDb}
                  onChange={(e) => onUpdateAudio({ musicVolumeDb: Number(e.target.value) })}
                  className="w-full accent-[#C6FF3D] cursor-pointer"
                />
              </label>

              <label className="space-y-1">
                <span className="flex justify-between text-[#A1A6B3] tabular-nums">
                  <span>SFX level</span>
                  <span className="font-mono">{project.audio.sfxVolumeDb} dB</span>
                </span>
                <input
                  type="range"
                  min={-32}
                  max={-8}
                  step={1}
                  value={project.audio.sfxVolumeDb}
                  onChange={(e) => onUpdateAudio({ sfxVolumeDb: Number(e.target.value) })}
                  className="w-full accent-[#C6FF3D] cursor-pointer"
                />
              </label>

              <label className="space-y-1">
                <span className="flex justify-between text-[#A1A6B3] tabular-nums">
                  <span>Voice ducking</span>
                  <span className="font-mono">-{project.audio.duckAmountDb.toFixed(1)} dB</span>
                </span>
                <input
                  type="range"
                  min={9}
                  max={12}
                  step={0.5}
                  value={project.audio.duckAmountDb}
                  onChange={(e) => onUpdateAudio({ duckAmountDb: Number(e.target.value) })}
                  className="w-full accent-[#C6FF3D] cursor-pointer"
                />
              </label>
            </div>

            <label className="inline-flex items-center gap-2 text-xs text-[#C5C9D3] cursor-pointer">
              <input
                type="checkbox"
                checked={project.audio.sfxEnabled}
                onChange={(e) => onUpdateAudio({ sfxEnabled: e.target.checked })}
                className="h-4 w-4 accent-[#C6FF3D]"
              />
              Include subtle whoosh on scene starts, pop on list cards, low hits, and CTA riser
            </label>

            {mixPreviewUrl && <audio controls src={mixPreviewUrl} className="h-9 w-full" />}
          </section>
        </div>
      </div>
    </div>
  );
}
