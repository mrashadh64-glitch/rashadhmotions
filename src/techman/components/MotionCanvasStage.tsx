import { useEffect, useMemo, useRef, useState } from 'react';
import { Download, Pause, Play, RotateCcw } from 'lucide-react';
import type {
  AspectRatioOption,
  CameraMovementOption,
  EditorEffect,
  EditorOverlay,
  EditorTransition,
  ScriptScene,
  SubtitleCue,
  VisualMoodOption,
} from '../types';
import { formatTimecodeDisplay } from '../storage';

export interface MotionCanvasStageProps {
  aspectRatio: AspectRatioOption;
  durationSec: number;
  title?: string;
  subtitleText?: string;
  imageUrl?: string | null;
  videoUrl?: string | null;
  cameraMovement?: CameraMovementOption;
  mood?: VisualMoodOption;
  effect?: EditorEffect;
  transition?: EditorTransition;
  scenes?: ScriptScene[];
  subtitles?: SubtitleCue[];
  overlays?: EditorOverlay[];
  isDemoPreview?: boolean;
  previewBadgeLabel?: string;
  currentTimeSec?: number;
  onTimeUpdate?: (sec: number) => void;
  externalPlaying?: boolean;
  onTogglePlaying?: (playing: boolean) => void;
  testId?: string;
}

const MOOD_COLORS: Record<VisualMoodOption, { bgA: string; bgB: string; accent: string; glow: string }> = {
  'Dark Dramatic': { bgA: '#07070A', bgB: '#16111B', accent: '#EF233C', glow: 'rgba(239, 35, 60, 0.28)' },
  'Warm Golden Hour': { bgA: '#130D09', bgB: '#26180F', accent: '#F59E0B', glow: 'rgba(245, 158, 11, 0.25)' },
  'Neon Electric': { bgA: '#070812', bgB: '#140F28', accent: '#8B5CF6', glow: 'rgba(139, 92, 246, 0.3)' },
  'Clean Editorial': { bgA: '#0D0E13', bgB: '#1B1D26', accent: '#E5E7EB', glow: 'rgba(255, 255, 255, 0.14)' },
  'Moody Teal': { bgA: '#060E10', bgB: '#0F1F24', accent: '#14B8A6', glow: 'rgba(20, 184, 166, 0.25)' },
};

function getCanvasResolution(aspect: AspectRatioOption): { width: number; height: number } {
  if (aspect === '9:16') return { width: 540, height: 960 };
  if (aspect === '1:1') return { width: 640, height: 640 };
  return { width: 854, height: 480 };
}

function wrapText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let line = words[0];
  for (let i = 1; i < words.length; i += 1) {
    const candidate = `${line} ${words[i]}`;
    if (ctx.measureText(candidate).width <= maxWidth) {
      line = candidate;
    } else {
      lines.push(line);
      line = words[i];
    }
  }
  lines.push(line);
  return lines;
}

export function drawStudioFrame(params: {
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  timeSec: number;
  durationSec: number;
  imageMap: Map<string, HTMLImageElement>;
  fallbackImageUrl?: string | null;
  cameraMovement: CameraMovementOption;
  mood: VisualMoodOption;
  effect: EditorEffect;
  title?: string;
  subtitleText?: string;
  scenes?: ScriptScene[];
  subtitles?: SubtitleCue[];
  overlays?: EditorOverlay[];
  watermarkText?: string;
}) {
  const {
    ctx,
    width,
    height,
    timeSec,
    durationSec,
    imageMap,
    fallbackImageUrl,
    cameraMovement,
    mood,
    effect,
    title,
    subtitleText,
    scenes,
    subtitles,
    overlays,
    watermarkText,
  } = params;

  const palette = MOOD_COLORS[mood] || MOOD_COLORS['Dark Dramatic'];
  const progress = durationSec > 0 ? Math.min(1, Math.max(0, timeSec / durationSec)) : 0;

  // Determine active scene if multi-scene
  let activeScene: ScriptScene | undefined;
  let sceneProgress = progress;
  if (scenes && scenes.length > 0) {
    let cursor = 0;
    for (const sc of scenes) {
      const clipStart = sc.trimStartSec ?? 0;
      const clipEnd = sc.trimEndSec ?? sc.durationSec;
      const len = Math.max(0.5, clipEnd - clipStart);
      if (timeSec >= cursor && timeSec <= cursor + len) {
        activeScene = sc;
        sceneProgress = Math.min(1, Math.max(0, (timeSec - cursor) / len));
        break;
      }
      cursor += len;
    }
    if (!activeScene) {
      activeScene = scenes[scenes.length - 1];
      sceneProgress = 1;
    }
  }

  // Background
  const grad = ctx.createLinearGradient(0, 0, width, height);
  grad.addColorStop(0, palette.bgA);
  grad.addColorStop(1, palette.bgB);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Ambient studio rim glow
  const glow = ctx.createRadialGradient(
    width * (0.28 + 0.16 * Math.sin(progress * Math.PI)),
    height * 0.35,
    12,
    width * 0.4,
    height * 0.45,
    Math.max(width, height) * 0.72
  );
  glow.addColorStop(0, palette.glow);
  glow.addColorStop(1, 'rgba(7,7,10,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, width, height);

  // Determine camera transform
  let scale = 1.06;
  let offsetX = 0;
  let offsetY = 0;
  switch (cameraMovement) {
    case 'Slow Push In':
      scale = 1.0 + sceneProgress * 0.16;
      break;
    case 'Zoom Out':
      scale = 1.18 - sceneProgress * 0.15;
      break;
    case 'Orbit Pan':
      scale = 1.12;
      offsetX = (sceneProgress - 0.5) * width * 0.08;
      break;
    case 'Drone Reveal':
      scale = 1.15 - sceneProgress * 0.12;
      offsetY = (0.5 - sceneProgress) * height * 0.06;
      break;
    case 'Whip Pan':
      scale = 1.14;
      offsetX = Math.sin(sceneProgress * Math.PI * 2) * width * 0.05;
      break;
    case 'Handheld Tracking':
      scale = 1.09;
      offsetX = Math.sin(timeSec * 3.1) * 6;
      offsetY = Math.cos(timeSec * 2.3) * 4;
      break;
    case 'Tilt Up':
      scale = 1.12;
      offsetY = (0.5 - sceneProgress) * height * 0.08;
      break;
    case '3D Parallax Drift':
      scale = 1.14 + Math.sin(sceneProgress * Math.PI) * 0.05;
      offsetX = (sceneProgress - 0.5) * width * 0.07;
      offsetY = (0.5 - sceneProgress) * height * 0.04;
      break;
    default:
      scale = 1.02;
      break;
  }

  // Draw active image if available
  const imgUrl = activeScene?.mediaUrl || fallbackImageUrl || '';
  const img = imgUrl ? imageMap.get(imgUrl) : undefined;
  if (img && img.complete && img.naturalWidth > 0) {
    ctx.save();
    const startZoomFactor = (activeScene?.zoomPct ?? 100) / 100;
    const endZoomFactor = (activeScene?.keyframeEndZoomPct ?? activeScene?.zoomPct ?? 100) / 100;
    const keyframeScale = startZoomFactor + (endZoomFactor - startZoomFactor) * sceneProgress;
    const endOpacityFactor = (activeScene?.keyframeEndOpacityPct ?? 100) / 100;
    const keyframeOpacity = 1 + (endOpacityFactor - 1) * sceneProgress;

    const activeTransition = activeScene?.transition ?? 'Crossfade';
    let transAlpha = 1;
    if (activeTransition === 'Crossfade' && sceneProgress < 0.14) {
      transAlpha = Math.max(0.2, sceneProgress / 0.14);
    } else if (activeTransition === 'Slide Left' && sceneProgress < 0.18) {
      const slideFrac = 1 - sceneProgress / 0.18;
      ctx.translate(slideFrac * width * 0.25, 0);
    } else if (activeTransition === 'Zoom Reveal' && sceneProgress < 0.18) {
      const extra = 1 + (1 - sceneProgress / 0.18) * 0.12;
      ctx.translate(width / 2, height / 2);
      ctx.scale(extra, extra);
      ctx.translate(-width / 2, -height / 2);
    }
    ctx.globalAlpha = Math.max(0.05, Math.min(1, transAlpha * keyframeOpacity));

    const b = activeScene?.brightnessPct ?? 100;
    const c = activeScene?.contrastPct ?? 100;
    const s = activeScene?.saturatePct ?? 100;
    if (b !== 100 || c !== 100 || s !== 100) {
      ctx.filter = `brightness(${b}%) contrast(${c}%) saturate(${s}%)`;
    }

    const imgRatio = img.naturalWidth / img.naturalHeight;
    const canvasRatio = width / height;
    let drawW = width;
    let drawH = height;
    if (imgRatio > canvasRatio) {
      drawH = height;
      drawW = height * imgRatio;
    } else {
      drawW = width;
      drawH = width / imgRatio;
    }

    ctx.translate(width / 2 + offsetX, height / 2 + offsetY);
    ctx.scale(scale * keyframeScale, scale * keyframeScale);
    ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
    ctx.filter = 'none';
    ctx.restore();
  } else {
    // Architectural motion grid when pure text prompt
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,0.06)';
    ctx.lineWidth = 1;
    const step = Math.round(width / 10);
    const drift = (timeSec * 14) % step;
    for (let x = -step; x < width + step; x += step) {
      ctx.beginPath();
      ctx.moveTo(x + drift, 0);
      ctx.lineTo(x + drift, height);
      ctx.stroke();
    }
    for (let y = 0; y < height; y += step) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Effects layer
  const activeEffect = activeScene?.effect ?? effect;
  if (activeEffect === 'Warm Grade') {
    ctx.fillStyle = 'rgba(245, 158, 11, 0.12)';
    ctx.fillRect(0, 0, width, height);
  } else if (activeEffect === 'Cool Noir') {
    ctx.fillStyle = 'rgba(99, 102, 241, 0.14)';
    ctx.fillRect(0, 0, width, height);
  }

  // Contrast scrim for text legibility
  const scrim = ctx.createLinearGradient(0, 0, 0, height);
  scrim.addColorStop(0, 'rgba(7,7,10,0.62)');
  scrim.addColorStop(0.45, 'rgba(7,7,10,0.18)');
  scrim.addColorStop(1, 'rgba(7,7,10,0.84)');
  ctx.fillStyle = scrim;
  ctx.fillRect(0, 0, width, height);

  if (activeEffect === 'Vignette') {
    const vig = ctx.createRadialGradient(
      width / 2,
      height / 2,
      Math.min(width, height) * 0.28,
      width / 2,
      height / 2,
      Math.max(width, height) * 0.72
    );
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, 'rgba(0,0,0,0.68)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, width, height);
  }

  if (activeEffect === 'Cinema Letterbox') {
    const bar = Math.round(height * 0.085);
    ctx.fillStyle = '#040406';
    ctx.fillRect(0, 0, width, bar);
    ctx.fillRect(0, height - bar, width, bar);
  }

  // Top progress hairline
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.fillRect(0, 0, width, 3);
  ctx.fillStyle = palette.accent;
  ctx.fillRect(0, 0, width * progress, 3);

  // Scene overlay or title
  const topText = activeScene?.overlayText || title || '';
  if (topText) {
    ctx.save();
    ctx.font = `700 ${Math.max(15, Math.round(width * 0.03))}px "Plus Jakarta Sans", sans-serif`;
    ctx.fillStyle = '#F4F5F7';
    ctx.textAlign = 'left';
    ctx.fillText(topText.slice(0, 56), Math.round(width * 0.055), Math.round(height * 0.13));
    ctx.restore();
  }

  // Custom Editor Overlays
  if (overlays && overlays.length > 0) {
    for (const ov of overlays) {
      if (timeSec >= ov.startSec && timeSec <= ov.endSec && ov.text.trim()) {
        ctx.save();
        ctx.font = `700 ${Math.max(14, Math.round((ov.fontSizePx / 24) * width * 0.032))}px "Plus Jakarta Sans", sans-serif`;
        ctx.fillStyle = ov.color || '#FFFFFF';
        ctx.textAlign = 'center';
        const yPos =
          ov.position === 'top'
            ? height * 0.2
            : ov.position === 'center'
              ? height * 0.52
              : height * 0.78;
        ctx.fillText(ov.text.trim().slice(0, 48), width / 2, yPos);
        ctx.restore();
      }
    }
  }

  // Active subtitle or scene narration
  const matchedCue = subtitles?.find((c) => timeSec >= c.startSec && timeSec <= c.endSec);
  const bottomCaption = matchedCue?.text || activeScene?.narration || subtitleText || '';
  if (bottomCaption.trim()) {
    ctx.save();
    const fontSize = Math.max(13, Math.round(width * 0.026));
    ctx.font = `600 ${fontSize}px "Poppins", "Hind Madurai", "Noto Sans Tamil", sans-serif`;
    const lines = wrapText(ctx, bottomCaption, width * 0.82).slice(0, 2);
    const lineHeight = fontSize * 1.38;
    const boxPadY = 10;
    const boxHeight = lines.length * lineHeight + boxPadY * 2;
    const boxWidth = Math.min(
      width * 0.88,
      Math.max(...lines.map((l) => ctx.measureText(l).width)) + 32
    );
    const boxX = (width - boxWidth) / 2;
    const boxY = height - boxHeight - Math.round(height * 0.11);

    ctx.fillStyle = 'rgba(7, 7, 10, 0.82)';
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.18)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(boxX, boxY, boxWidth, boxHeight, 10);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#F8FAFC';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    lines.forEach((line, idx) => {
      ctx.fillText(line, width / 2, boxY + boxPadY + idx * lineHeight);
    });
    ctx.restore();
  }

  // V2 Picture-in-Picture Overlay Layer
  if (activeScene?.pipMediaUrl) {
    const pipImg = imageMap.get(activeScene.pipMediaUrl);
    if (pipImg && pipImg.complete && pipImg.naturalWidth > 0) {
      ctx.save();
      const pipFrac = Math.max(0.15, Math.min(0.45, (activeScene.pipScalePct ?? 26) / 100));
      const pipW = Math.round(width * pipFrac);
      const pipAspect = pipImg.naturalWidth / pipImg.naturalHeight;
      const pipH = Math.round(pipW / Math.max(0.5, Math.min(2.2, pipAspect)));
      const margin = Math.round(width * 0.045);
      const pipX = width - pipW - margin;
      const pipY = Math.round(height * 0.12);

      ctx.beginPath();
      ctx.roundRect(pipX, pipY, pipW, pipH, 12);
      ctx.clip();
      ctx.drawImage(pipImg, pipX, pipY, pipW, pipH);
      ctx.restore();

      ctx.save();
      ctx.strokeStyle = 'rgba(255,255,255,0.32)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(pipX, pipY, pipW, pipH, 12);
      ctx.stroke();
      ctx.restore();
    }
  }

  // Optional Free-Tier Watermark Stamp
  if (watermarkText) {
    ctx.save();
    ctx.font = `700 ${Math.max(11, Math.round(width * 0.018))}px "Plus Jakarta Sans", sans-serif`;
    ctx.fillStyle = 'rgba(255,255,255,0.58)';
    ctx.textAlign = 'right';
    ctx.fillText(watermarkText, width - Math.round(width * 0.04), height - Math.round(height * 0.04));
    ctx.restore();
  }
}

export function MotionCanvasStage({
  aspectRatio,
  durationSec,
  title,
  subtitleText,
  imageUrl,
  videoUrl,
  cameraMovement = 'Slow Push In',
  mood = 'Dark Dramatic',
  effect = 'Vignette',
  scenes,
  subtitles,
  overlays,
  isDemoPreview = true,
  previewBadgeLabel,
  currentTimeSec,
  onTimeUpdate,
  externalPlaying,
  onTogglePlaying,
  testId,
}: MotionCanvasStageProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const imageCacheRef = useRef<Map<string, HTMLImageElement>>(new Map());
  const [internalPlaying, setInternalPlaying] = useState(false);
  const [internalTime, setInternalTime] = useState(0);
  const [imageTick, setImageTick] = useState(0);

  const isPlaying = externalPlaying ?? internalPlaying;
  const activeTime = currentTimeSec ?? internalTime;
  const setTime = onTimeUpdate ?? setInternalTime;
  const setPlaying = onTogglePlaying ?? setInternalPlaying;

  const activeTimeRef = useRef(activeTime);
  activeTimeRef.current = activeTime;
  const setTimeRef = useRef(setTime);
  setTimeRef.current = setTime;

  const { width, height } = useMemo(() => getCanvasResolution(aspectRatio), [aspectRatio]);

  // Preload referenced images
  useEffect(() => {
    const urls = new Set<string>();
    if (imageUrl) urls.add(imageUrl);
    scenes?.forEach((s) => {
      if (s.mediaUrl) urls.add(s.mediaUrl);
      if (s.pipMediaUrl) urls.add(s.pipMediaUrl);
    });
    urls.forEach((url) => {
      if (!imageCacheRef.current.has(url)) {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => setImageTick((n) => n + 1);
        img.src = url;
        imageCacheRef.current.set(url, img);
        if (img.complete && img.naturalWidth > 0) {
          setImageTick((n) => n + 1);
        }
      }
    });
  }, [imageUrl, scenes]);

  // Animation loop when playing (stable deps prevent 60fps rAF teardown churn)
  useEffect(() => {
    if (!isPlaying || videoUrl) return;
    let rafId = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const cur = activeTimeRef.current;
      const next = cur + dt >= durationSec ? 0 : cur + dt;
      activeTimeRef.current = next;
      setTimeRef.current(next);
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying, durationSec, videoUrl]);

  // Render canvas frame
  useEffect(() => {
    if (videoUrl) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    drawStudioFrame({
      ctx,
      width,
      height,
      timeSec: activeTime,
      durationSec,
      imageMap: imageCacheRef.current,
      fallbackImageUrl: imageUrl,
      cameraMovement,
      mood,
      effect,
      title,
      subtitleText,
      scenes,
      subtitles,
      overlays,
    });
  }, [
    width,
    height,
    activeTime,
    durationSec,
    imageUrl,
    cameraMovement,
    mood,
    effect,
    title,
    subtitleText,
    scenes,
    subtitles,
    overlays,
    videoUrl,
    imageTick,
  ]);

  const handleDownloadFrame = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const url = canvas.toDataURL('image/png');
    const link = document.createElement('a');
    link.href = url;
    link.download = `techman-frame-${Date.now()}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div data-testid={testId} className="space-y-3">
      <div className="flex items-center justify-between gap-3 text-xs text-white/65">
        <span className="truncate font-medium text-white/85">
          {previewBadgeLabel ??
            (videoUrl
              ? 'Rendered provider video output'
              : isDemoPreview
                ? 'Demo motion preview (local canvas simulation)'
                : 'Studio monitor')}
        </span>
        <span className="font-mono tabular-nums text-white/55 shrink-0">
          {aspectRatio} · {formatTimecodeDisplay(activeTime)} / {formatTimecodeDisplay(durationSec)}
        </span>
      </div>

      <div className="relative flex items-center justify-center overflow-hidden rounded-xl border border-white/10 bg-[#050507] p-3">
        {videoUrl ? (
          <video
            src={videoUrl}
            controls
            playsInline
            className="max-h-[440px] w-auto max-w-full rounded-lg object-contain"
          />
        ) : (
          <canvas
            ref={canvasRef}
            width={width}
            height={height}
            className={`rounded-lg shadow-2xl ${
              aspectRatio === '9:16'
                ? 'max-h-[430px] w-auto'
                : aspectRatio === '1:1'
                  ? 'max-h-[400px] w-auto'
                  : 'w-full max-h-[400px] object-contain'
            }`}
          />
        )}
      </div>

      {!videoUrl && (
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => setPlaying(!isPlaying)}
            className="inline-flex min-h-[38px] items-center gap-2 rounded-lg bg-[#3B82F6] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#2563EB] whitespace-nowrap shrink-0 cursor-pointer"
          >
            {isPlaying ? <Pause className="h-3.5 w-3.5" aria-hidden="true" /> : <Play className="h-3.5 w-3.5" aria-hidden="true" />}
            <span>{isPlaying ? 'Pause' : 'Play preview'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setPlaying(false);
              setTime(0);
            }}
            aria-label="Reset playback to start"
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-white/12 bg-white/5 px-3 py-2 text-xs font-medium text-white/80 hover:bg-white/10 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Reset</span>
          </button>

          <input
            type="range"
            min={0}
            max={Math.max(1, durationSec)}
            step={0.1}
            value={Math.min(durationSec, activeTime)}
            aria-label="Preview timeline scrubber"
            onChange={(e) => {
              setPlaying(false);
              setTime(Number(e.target.value));
            }}
            className="techman-range min-w-[120px] flex-1"
          />

          <button
            type="button"
            onClick={handleDownloadFrame}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-white/12 bg-white/5 px-3 py-2 text-xs font-medium text-white/85 hover:bg-white/10 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Frame PNG</span>
          </button>
        </div>
      )}
    </div>
  );
}
