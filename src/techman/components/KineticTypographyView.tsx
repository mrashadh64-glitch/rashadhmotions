import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Download,
  FolderPlus,
  Loader2,
  Pause,
  Play,
  RotateCcw,
  Scissors,
  SlidersHorizontal,
  Type,
} from 'lucide-react';
import { STUDIO_MEDIA_ASSETS } from '../data';
import { formatTimecodeDisplay } from '../storage';
import type {
  AspectRatioOption,
  GenerationJobRecord,
  MediaAssetItem,
  ServerIntegrationSnapshot,
  StudioProject,
} from '../types';
import { exportCanvasVideoFile, getStageDimensions } from '../videoExport';

interface KineticTypographyViewProps {
  activeProject: StudioProject;
  mediaLibrary: MediaAssetItem[];
  serverSnapshot: ServerIntegrationSnapshot;
  onSaveAsProject: (project: StudioProject) => void;
  onSendToEditor: (project: StudioProject) => void;
  onLogJob: (job: GenerationJobRecord) => void;
}

type KineticAnimationMode =
  | 'word-by-word'
  | 'letter-by-letter'
  | 'typewriter'
  | 'pop'
  | 'bounce'
  | 'slam'
  | 'glitch'
  | 'reveal';

type KineticTransitionType = 'slide-up' | 'zoom-pop' | 'fade-cut' | 'drop-in';
type KineticBackgroundMode = 'obsidian-grid' | 'crimson-glow' | 'pure-black' | 'violet-aura';

interface KineticTemplatePreset {
  id: string;
  name: string;
  summary: string;
  mode: KineticAnimationMode;
  entrance: KineticTransitionType;
  exit: KineticTransitionType;
  bg: KineticBackgroundMode;
  fontFamily: string;
  textColor: string;
  accentColor: string;
  speed: number;
}

const KINETIC_TEMPLATES: KineticTemplatePreset[] = [
  {
    id: 'crimson-slam',
    name: 'Crimson Slam Hook',
    summary: 'Heavy impact words with crimson accent strikes',
    mode: 'slam',
    entrance: 'zoom-pop',
    exit: 'fade-cut',
    bg: 'crimson-glow',
    fontFamily: '"Anton", "Noto Sans Tamil", sans-serif',
    textColor: '#FFFFFF',
    accentColor: '#EF233C',
    speed: 1.2,
  },
  {
    id: 'typewriter-tech',
    name: 'Typewriter Studio Brief',
    summary: 'Sharp letter typing with blinking cursor',
    mode: 'typewriter',
    entrance: 'fade-cut',
    exit: 'slide-up',
    bg: 'obsidian-grid',
    fontFamily: '"JetBrains Mono", monospace',
    textColor: '#F4F5F7',
    accentColor: '#EF233C',
    speed: 1.0,
  },
  {
    id: 'word-bounce',
    name: 'Word Bounce Burst',
    summary: 'Playful elastic word-by-word social cadence',
    mode: 'bounce',
    entrance: 'slide-up',
    exit: 'fade-cut',
    bg: 'violet-aura',
    fontFamily: '"Plus Jakarta Sans", "Noto Sans Tamil", sans-serif',
    textColor: '#FFFFFF',
    accentColor: '#A78BFA',
    speed: 1.15,
  },
  {
    id: 'cyber-glitch',
    name: 'Cyber RGB Glitch',
    summary: 'Split chromatic offsets and quick stutter cuts',
    mode: 'glitch',
    entrance: 'zoom-pop',
    exit: 'fade-cut',
    bg: 'pure-black',
    fontFamily: '"Anton", sans-serif',
    textColor: '#FFFFFF',
    accentColor: '#EF233C',
    speed: 1.35,
  },
  {
    id: 'letter-cascade',
    name: 'Letter Cascade',
    summary: 'Sequential character reveals across every line',
    mode: 'letter-by-letter',
    entrance: 'drop-in',
    exit: 'fade-cut',
    bg: 'obsidian-grid',
    fontFamily: '"Poppins", "Hind Madurai", sans-serif',
    textColor: '#F8FAFC',
    accentColor: '#38BDF8',
    speed: 1.0,
  },
  {
    id: 'editorial-reveal',
    name: 'Masked Line Reveal',
    summary: 'Clean upward mask reveal for brand storytelling',
    mode: 'reveal',
    entrance: 'slide-up',
    exit: 'slide-up',
    bg: 'crimson-glow',
    fontFamily: '"Playfair Display", "Noto Sans Tamil", serif',
    textColor: '#F6F3EC',
    accentColor: '#EF233C',
    speed: 0.9,
  },
];

export function KineticTypographyView({
  activeProject,
  serverSnapshot,
  onSaveAsProject,
  onSendToEditor,
  onLogJob,
}: KineticTypographyViewProps) {
  const savedPayload =
    activeProject.studioTool === 'kinetic-typography' && activeProject.toolPayload
      ? (activeProject.toolPayload as Record<string, unknown>)
      : null;

  const [advancedMode, setAdvancedMode] = useState(false);
  const [projectTitle, setProjectTitle] = useState(
    activeProject.studioTool === 'kinetic-typography'
      ? activeProject.name
      : 'TECHMAN Kinetic Sequence'
  );
  const [aspectRatio, setAspectRatio] = useState<AspectRatioOption>(
    activeProject.studioTool === 'kinetic-typography' ? activeProject.aspectRatio : '9:16'
  );
  const [scriptLines, setScriptLines] = useState<string>(() =>
    typeof savedPayload?.scriptLines === 'string'
      ? savedPayload.scriptLines
      : 'STOP SCROLLING.\nTURN WORDS INTO MOTION.\nTECHMAN AI STUDIO.'
  );
  const [subline, setSubline] = useState<string>(() =>
    typeof savedPayload?.subline === 'string'
      ? savedPayload.subline
      : 'Kinetic Typography Engine'
  );

  const [templateId, setTemplateId] = useState<string>(
    typeof savedPayload?.templateId === 'string' ? savedPayload.templateId : 'crimson-slam'
  );
  const [animMode, setAnimMode] = useState<KineticAnimationMode>(
    (savedPayload?.animMode as KineticAnimationMode) ?? 'slam'
  );
  const [entranceType, setEntranceType] = useState<KineticTransitionType>(
    (savedPayload?.entranceType as KineticTransitionType) ?? 'zoom-pop'
  );
  const [exitType, setExitType] = useState<KineticTransitionType>(
    (savedPayload?.exitType as KineticTransitionType) ?? 'fade-cut'
  );
  const [bgMode, setBgMode] = useState<KineticBackgroundMode>(
    (savedPayload?.bgMode as KineticBackgroundMode) ?? 'crimson-glow'
  );
  const [fontFamily, setFontFamily] = useState<string>(
    typeof savedPayload?.fontFamily === 'string'
      ? savedPayload.fontFamily
      : '"Anton", "Noto Sans Tamil", sans-serif'
  );
  const [fontSizePx, setFontSizePx] = useState<number>(
    typeof savedPayload?.fontSizePx === 'number' ? savedPayload.fontSizePx : 48
  );
  const [textColor, setTextColor] = useState<string>(
    typeof savedPayload?.textColor === 'string' ? savedPayload.textColor : '#FFFFFF'
  );
  const [accentColor, setAccentColor] = useState<string>(
    typeof savedPayload?.accentColor === 'string' ? savedPayload.accentColor : '#EF233C'
  );
  const [speed, setSpeed] = useState<number>(
    typeof savedPayload?.speed === 'number' ? savedPayload.speed : 1.1
  );
  const [beatDurationSec, setBeatDurationSec] = useState<number>(
    typeof savedPayload?.beatDurationSec === 'number' ? savedPayload.beatDurationSec : 2.6
  );

  const [isPlaying, setIsPlaying] = useState(true);
  const [currentTimeSec, setCurrentTimeSec] = useState(0);
  const [isExporting, setIsExporting] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (activeProject.studioTool === 'kinetic-typography' && activeProject.toolPayload) {
      const p = activeProject.toolPayload as Record<string, unknown>;
      setProjectTitle(activeProject.name);
      setAspectRatio(activeProject.aspectRatio);
      if (typeof p.scriptLines === 'string') setScriptLines(p.scriptLines);
      if (typeof p.subline === 'string') setSubline(p.subline);
      if (typeof p.animMode === 'string') setAnimMode(p.animMode as KineticAnimationMode);
      if (typeof p.textColor === 'string') setTextColor(p.textColor);
      if (typeof p.accentColor === 'string') setAccentColor(p.accentColor);
    }
  }, [activeProject.id]);

  const beats = useMemo(() => {
    const parsed = scriptLines
      .split(/\n+/)
      .map((l) => l.trim())
      .filter(Boolean);
    return parsed.length > 0 ? parsed : ['TECHMAN KINETIC STUDIO'];
  }, [scriptLines]);

  const totalDurationSec = useMemo(
    () => Math.max(2, Number((beats.length * beatDurationSec).toFixed(1))),
    [beats.length, beatDurationSec]
  );

  const { width, height } = useMemo(() => getStageDimensions(aspectRatio), [aspectRatio]);

  const applyTemplate = (tpl: KineticTemplatePreset) => {
    setTemplateId(tpl.id);
    setAnimMode(tpl.mode);
    setEntranceType(tpl.entrance);
    setExitType(tpl.exit);
    setBgMode(tpl.bg);
    setFontFamily(tpl.fontFamily);
    setTextColor(tpl.textColor);
    setAccentColor(tpl.accentColor);
    setSpeed(tpl.speed);
  };

  const drawKineticFrame = (
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    tSec: number
  ) => {
    // Background
    ctx.fillStyle = '#07070A';
    ctx.fillRect(0, 0, w, h);

    if (bgMode === 'crimson-glow') {
      const g = ctx.createRadialGradient(w * 0.5, h * 0.45, 20, w * 0.5, h * 0.5, Math.max(w, h) * 0.72);
      g.addColorStop(0, 'rgba(239, 35, 60, 0.28)');
      g.addColorStop(1, '#07070A');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    } else if (bgMode === 'violet-aura') {
      const g = ctx.createRadialGradient(w * 0.5, h * 0.48, 20, w * 0.5, h * 0.5, Math.max(w, h) * 0.7);
      g.addColorStop(0, 'rgba(124, 58, 237, 0.28)');
      g.addColorStop(1, '#07070A');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    } else if (bgMode === 'obsidian-grid') {
      ctx.strokeStyle = 'rgba(255,255,255,0.06)';
      ctx.lineWidth = 1;
      const step = Math.round(w / 10);
      const drift = (tSec * 24) % step;
      for (let x = -step; x < w + step; x += step) {
        ctx.beginPath();
        ctx.moveTo(x + drift, 0);
        ctx.lineTo(x + drift, h);
        ctx.stroke();
      }
      for (let y = 0; y < h; y += step) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }
    }

    // Active beat calculation
    const beatIdx = Math.min(beats.length - 1, Math.floor(tSec / beatDurationSec));
    const beatTime = tSec - beatIdx * beatDurationSec;
    const rawProgress = Math.min(1, Math.max(0, (beatTime / beatDurationSec) * speed));
    const exitStart = 0.84;
    const exitFrac = beatTime / beatDurationSec > exitStart ? (beatTime / beatDurationSec - exitStart) / (1 - exitStart) : 0;

    const lineText = beats[beatIdx];
    const scaleFactor = w / 540;
    const fs = Math.round(fontSizePx * scaleFactor);

    // Top small brand header
    if (subline.trim()) {
      ctx.save();
      ctx.font = `600 ${Math.round(13 * scaleFactor)}px "Plus Jakarta Sans", sans-serif`;
      ctx.fillStyle = accentColor;
      ctx.textAlign = 'center';
      ctx.fillText(subline.toUpperCase(), w / 2, h * 0.14);
      ctx.restore();
    }

    // Entrance & Exit transforms
    let globalAlpha = 1;
    let offsetY = 0;
    let globalScale = 1;

    if (rawProgress < 0.22) {
      const e = rawProgress / 0.22;
      if (entranceType === 'slide-up') {
        offsetY = (1 - e) * 42 * scaleFactor;
        globalAlpha = e;
      } else if (entranceType === 'zoom-pop') {
        globalScale = 0.72 + e * 0.28;
        globalAlpha = e;
      } else if (entranceType === 'drop-in') {
        offsetY = -(1 - e) * 48 * scaleFactor;
        globalAlpha = e;
      } else {
        globalAlpha = e;
      }
    }

    if (exitFrac > 0) {
      globalAlpha *= Math.max(0, 1 - exitFrac);
      if (exitType === 'slide-up') offsetY -= exitFrac * 36 * scaleFactor;
      if (exitType === 'zoom-pop') globalScale *= 1 + exitFrac * 0.15;
    }

    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, globalAlpha));
    ctx.translate(w / 2, h / 2 + offsetY);
    ctx.scale(globalScale, globalScale);
    ctx.font = `800 ${fs}px ${fontFamily}`;
    ctx.textBaseline = 'middle';

    if (animMode === 'typewriter') {
      const charCount = Math.max(1, Math.floor(Math.min(1, rawProgress * 1.4) * lineText.length));
      const shown = lineText.slice(0, charCount);
      const cursor = Math.floor(tSec * 3) % 2 === 0 ? '|' : '';
      ctx.fillStyle = textColor;
      ctx.textAlign = 'center';
      ctx.fillText(`${shown}${cursor}`, 0, 0, w * 0.88);
    } else if (animMode === 'letter-by-letter') {
      const chars = Array.from(lineText);
      const totalW = ctx.measureText(lineText).width;
      const fitScale = totalW > w * 0.86 ? (w * 0.86) / totalW : 1;
      ctx.scale(fitScale, fitScale);
      let cx = -totalW / 2;
      chars.forEach((ch, i) => {
        const cw = ctx.measureText(ch).width;
        const p = Math.min(1, Math.max(0, rawProgress * 2.2 - i * 0.04));
        ctx.save();
        ctx.globalAlpha *= p;
        ctx.textAlign = 'left';
        ctx.fillStyle = i % 5 === 0 ? accentColor : textColor;
        ctx.fillText(ch, cx, (1 - p) * -22);
        ctx.restore();
        cx += cw;
      });
    } else if (animMode === 'glitch') {
      const jitter = Math.sin(tSec * 52) * 7 * scaleFactor;
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(239, 35, 60, 0.78)';
      ctx.fillText(lineText, jitter, -2, w * 0.88);
      ctx.fillStyle = 'rgba(56, 189, 248, 0.72)';
      ctx.fillText(lineText, -jitter, 2, w * 0.88);
      ctx.fillStyle = textColor;
      ctx.fillText(lineText, 0, 0, w * 0.88);
    } else if (animMode === 'slam') {
      const slamT = Math.min(1, rawProgress * 3.2);
      const slamScale = slamT < 1 ? 1.55 - slamT * 0.55 : 1;
      ctx.scale(slamScale, slamScale);
      ctx.textAlign = 'center';
      ctx.fillStyle = beatIdx % 2 === 1 ? accentColor : textColor;
      ctx.fillText(lineText, 0, 0, w * 0.88);
    } else if (animMode === 'reveal') {
      const clipW = w * Math.min(1, rawProgress * 1.6);
      ctx.beginPath();
      ctx.rect(-clipW / 2, -fs, clipW, fs * 2);
      ctx.clip();
      ctx.textAlign = 'center';
      ctx.fillStyle = textColor;
      ctx.fillText(lineText, 0, 0, w * 0.88);
    } else {
      // word-by-word, pop, bounce
      const words = lineText.split(/\s+/).filter(Boolean);
      const lineStr = words.join(' ');
      const totalW = ctx.measureText(lineStr).width;
      const fitScale = totalW > w * 0.86 ? (w * 0.86) / totalW : 1;
      ctx.scale(fitScale, fitScale);
      const spaceW = ctx.measureText(' ').width;
      let cx = -totalW / 2;
      words.forEach((word, i) => {
        const ww = ctx.measureText(word).width;
        const p = Math.min(1, Math.max(0, rawProgress * 2 - i * 0.14));
        const wordScale =
          animMode === 'bounce'
            ? p < 1
              ? 0.5 + Math.sin(p * Math.PI * 0.8) * 0.65
              : 1
            : animMode === 'pop'
              ? 0.7 + p * 0.3
              : 1;
        ctx.save();
        ctx.globalAlpha *= p;
        ctx.translate(cx + ww / 2, 0);
        ctx.scale(wordScale, wordScale);
        ctx.textAlign = 'center';
        ctx.fillStyle = i === words.length - 1 ? accentColor : textColor;
        ctx.fillText(word, 0, 0);
        ctx.restore();
        cx += ww + spaceW;
      });
    }
    ctx.restore();

    // Bottom beat indicator bar
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.fillRect(0, h - 4, w, 4);
    ctx.fillStyle = accentColor;
    ctx.fillRect(0, h - 4, w * (tSec / totalDurationSec), 4);
  };

  // Animation loop
  useEffect(() => {
    if (!isPlaying) return;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      setCurrentTimeSec((prev) => (prev + dt >= totalDurationSec ? 0 : prev + dt));
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [isPlaying, totalDurationSec]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    drawKineticFrame(ctx, width, height, currentTimeSec);
  }, [
    width,
    height,
    currentTimeSec,
    beats,
    subline,
    animMode,
    entranceType,
    exitType,
    bgMode,
    fontFamily,
    fontSizePx,
    textColor,
    accentColor,
    speed,
    beatDurationSec,
  ]);

  const buildStudioProject = (): StudioProject => {
    const now = new Date().toISOString();
    return {
      id:
        activeProject.studioTool === 'kinetic-typography'
          ? activeProject.id
          : `proj-kin-${Date.now()}`,
      name: projectTitle.trim() || 'TECHMAN Kinetic Typography',
      category: 'Kinetic Typography',
      aspectRatio,
      durationSec: totalDurationSec,
      thumbnailUrl: STUDIO_MEDIA_ASSETS.heroBackdrop,
      mood: 'Dark Dramatic',
      musicTrack: 'Cinematic Pulse',
      musicVolumePct: 24,
      voiceLanguage: 'english',
      voiceGender: 'male',
      voiceSpeed: 1,
      scenes: beats.map((line, idx) => ({
        id: `kin-sc-${idx + 1}`,
        index: idx + 1,
        title: `Beat ${idx + 1}`,
        narration: line,
        visualPrompt: `${animMode} kinetic typography (${bgMode})`,
        imagePrompt: line,
        videoPrompt: `${animMode} · ${entranceType}`,
        durationSec: beatDurationSec,
        trimStartSec: 0,
        trimEndSec: beatDurationSec,
        transition: 'Cut',
        effect: 'None',
        mediaUrl: STUDIO_MEDIA_ASSETS.heroBackdrop,
        overlayText: line,
      })),
      subtitles: beats.map((line, idx) => ({
        id: `kin-sub-${idx + 1}`,
        startSec: Number((idx * beatDurationSec).toFixed(1)),
        endSec: Number(((idx + 1) * beatDurationSec).toFixed(1)),
        text: line,
      })),
      overlays: [],
      studioTool: 'kinetic-typography',
      toolPayload: {
        templateId,
        scriptLines,
        subline,
        animMode,
        entranceType,
        exitType,
        bgMode,
        fontFamily,
        fontSizePx,
        textColor,
        accentColor,
        speed,
        beatDurationSec,
      },
      createdAt:
        activeProject.studioTool === 'kinetic-typography' ? activeProject.createdAt : now,
      updatedAt: now,
    };
  };

  const handleExportVideo = async () => {
    setIsExporting(true);
    try {
      const res = await exportCanvasVideoFile({
        aspectRatio,
        durationSec: totalDurationSec,
        fps: 24,
        preferMp4: true,
        ffmpegAvailable: serverSnapshot.ffmpegAvailable,
        filenameBase: projectTitle || 'techman-kinetic-type',
        renderFrame: drawKineticFrame,
        onProgress: (_pct, msg) => setStatusMessage(msg),
      });
      onLogJob({
        id: `job-kin-${Date.now()}`,
        kind: 'kinetic',
        title: `${projectTitle} (.${res.ext})`,
        model: `Kinetic Typography · ${animMode}`,
        status: 'completed',
        isDemo: false,
        aspectRatio,
        durationSec: totalDurationSec,
        createdAt: new Date().toISOString(),
        outputUrl: res.url,
        outputMime: res.mimeType,
      });
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : 'Export failed.');
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold text-[#A78BFA]">TECHMAN KINETIC TYPOGRAPHY</p>
          <h1 className="text-2xl font-bold text-white">Kinetic Typography</h1>
          <p className="text-sm text-white/60">
            1. Choose motion preset · 2. Enter text · 3. Set animation &amp; speed · 4. Preview · 5. Export video.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-white/12 bg-[#0B0C12] p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setAdvancedMode(false)}
              className={`rounded-md px-3 py-1.5 font-medium cursor-pointer ${
                !advancedMode ? 'bg-[#3B82F6] text-white' : 'text-white/65 hover:text-white'
              }`}
            >
              Simple
            </button>
            <button
              type="button"
              onClick={() => setAdvancedMode(true)}
              className={`rounded-md px-3 py-1.5 font-medium cursor-pointer ${
                advancedMode ? 'bg-[#7C3AED] text-white' : 'text-white/65 hover:text-white'
              }`}
            >
              Advanced
            </button>
          </div>

          <button
            type="button"
            data-testid="kinetic-save-project-btn"
            onClick={() => {
              onSaveAsProject(buildStudioProject());
              setStatusMessage(`Saved "${projectTitle}" to My Projects.`);
            }}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-white/12 bg-white/6 px-3 py-1.5 text-xs font-medium text-white hover:bg-white/12 cursor-pointer"
          >
            <FolderPlus className="h-3.5 w-3.5" />
            <span>Save to My Projects</span>
          </button>

          <button
            type="button"
            data-testid="kinetic-export-btn"
            disabled={isExporting}
            onClick={() => void handleExportVideo()}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#3B82F6] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#2563EB] disabled:opacity-60 cursor-pointer"
          >
            {isExporting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
            <span>{serverSnapshot.ffmpegAvailable ? 'Export MP4' : 'Export Video'}</span>
          </button>
        </div>
      </div>

      {statusMessage && (
        <p className="rounded-xl border border-[#7C3AED]/35 bg-[#7C3AED]/12 px-4 py-2.5 text-xs text-white">
          {statusMessage}
        </p>
      )}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Controls Column */}
        <section className="techman-glass rounded-2xl p-5 xl:col-span-6 space-y-5">
          {/* Step 1: Presets */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold text-white">1. Select Animation Preset</p>
              <input
                type="text"
                value={projectTitle}
                onChange={(e) => setProjectTitle(e.target.value)}
                aria-label="Kinetic project name"
                className="w-48 rounded-lg border border-white/12 bg-[#101114] px-2.5 py-1 text-xs text-white"
              />
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {KINETIC_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => applyTemplate(tpl)}
                  className={`rounded-xl border p-2.5 text-left transition-colors cursor-pointer ${
                    templateId === tpl.id
                      ? 'border-[#3B82F6] bg-[#3B82F6]/16 text-white'
                      : 'border-white/10 bg-[#101114] text-white/75 hover:border-white/25'
                  }`}
                >
                  <p className="text-xs font-semibold truncate">{tpl.name}</p>
                  <p className="mt-0.5 text-[11px] text-white/50 line-clamp-1">{tpl.summary}</p>
                </button>
              ))}
            </div>
          </div>

          {/* Step 2: Text Content */}
          <div className="space-y-2.5 border-t border-white/8 pt-4">
            <p className="text-xs font-semibold text-white">2. Enter Animated Text Lines (1 beat per line)</p>
            <textarea
              rows={4}
              data-testid="kinetic-text-input"
              value={scriptLines}
              onChange={(e) => setScriptLines(e.target.value)}
              placeholder="Enter one kinetic phrase per line..."
              className="w-full rounded-xl border border-white/12 bg-[#101114] p-3 text-sm font-semibold text-white"
            />
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <input
                type="text"
                value={subline}
                onChange={(e) => setSubline(e.target.value)}
                placeholder="Top kicker label..."
                className="rounded-lg border border-white/12 bg-[#101114] px-3 py-2 text-xs text-white"
              />
              <div className="flex gap-1.5">
                {[
                  { label: 'EN', text: 'STOP SCROLLING.\nBUILD FASTER.\nTECHMAN AI.' },
                  { label: 'தமிழ்', text: 'வேகமாக உருவாக்குங்கள்.\nதமிழ் AI ஸ்டுடியோ.\nஇன்றே தொடங்குங்கள்.' },
                  { label: 'සිංහල', text: 'අදම අරඹන්න.\nවේගවත් නිර්මාණ.\nTECHMAN AI.' },
                ].map((sample) => (
                  <button
                    key={sample.label}
                    type="button"
                    onClick={() => setScriptLines(sample.text)}
                    className="flex-1 rounded-lg border border-white/12 bg-white/5 py-1.5 text-xs text-white/80 hover:bg-white/12 cursor-pointer"
                  >
                    {sample.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Step 3: Customize Animation & Timing */}
          <div className="space-y-3 border-t border-white/8 pt-4">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-white">3. Motion, Timing &amp; Styling</p>
              <span className="inline-flex items-center gap-1 text-[11px] text-white/50">
                <SlidersHorizontal className="h-3 w-3" />
                {advancedMode ? 'Timing & Font' : 'Essentials'}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-[11px] text-white/65">Animation Style</label>
                <select
                  value={animMode}
                  onChange={(e) => setAnimMode(e.target.value as KineticAnimationMode)}
                  className="w-full rounded-lg border border-white/12 bg-[#101114] px-2.5 py-2 text-xs text-white"
                >
                  <option value="word-by-word">Word-by-Word</option>
                  <option value="letter-by-letter">Letter Cascade</option>
                  <option value="typewriter">Typewriter</option>
                  <option value="pop">Pop Scale</option>
                  <option value="bounce">Elastic Bounce</option>
                  <option value="slam">Impact Slam</option>
                  <option value="glitch">RGB Glitch</option>
                  <option value="reveal">Mask Reveal</option>
                </select>
              </div>

              <div>
                <label className="mb-1 block text-[11px] text-white/65">Background</label>
                <select
                  value={bgMode}
                  onChange={(e) => setBgMode(e.target.value as KineticBackgroundMode)}
                  className="w-full rounded-lg border border-white/12 bg-[#101114] px-2.5 py-2 text-xs text-white"
                >
                  <option value="crimson-glow">Crimson Glow</option>
                  <option value="obsidian-grid">Obsidian Grid</option>
                  <option value="violet-aura">Violet Aura</option>
                  <option value="pure-black">Pure Black</option>
                </select>
              </div>

              <div>
                <label className="mb-1 block text-[11px] text-white/65">Aspect Ratio</label>
                <select
                  value={aspectRatio}
                  onChange={(e) => setAspectRatio(e.target.value as AspectRatioOption)}
                  className="w-full rounded-lg border border-white/12 bg-[#101114] px-2.5 py-2 text-xs text-white"
                >
                  <option value="9:16">9:16 Vertical</option>
                  <option value="16:9">16:9 Widescreen</option>
                  <option value="1:1">1:1 Square</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <label className="flex items-center justify-between rounded-lg border border-white/10 bg-[#101114] px-2.5 py-1.5 text-xs text-white/75">
                <span>Text</span>
                <input
                  type="color"
                  value={textColor}
                  onChange={(e) => setTextColor(e.target.value)}
                  className="h-5 w-7 cursor-pointer bg-transparent"
                />
              </label>
              <label className="flex items-center justify-between rounded-lg border border-white/10 bg-[#101114] px-2.5 py-1.5 text-xs text-white/75">
                <span>Accent</span>
                <input
                  type="color"
                  value={accentColor}
                  onChange={(e) => setAccentColor(e.target.value)}
                  className="h-5 w-7 cursor-pointer bg-transparent"
                />
              </label>
              <div className="col-span-2 space-y-1 rounded-lg border border-white/10 bg-[#101114] px-3 py-1.5">
                <div className="flex justify-between text-[11px]">
                  <span className="text-white/65">Animation Speed</span>
                  <span className="font-mono text-white tabular-nums">{speed.toFixed(2)}x</span>
                </div>
                <input
                  type="range"
                  min={0.5}
                  max={2.4}
                  step={0.05}
                  value={speed}
                  onChange={(e) => setSpeed(Number(e.target.value))}
                  className="techman-range w-full"
                />
              </div>
            </div>

            {advancedMode && (
              <div className="grid grid-cols-2 gap-3 rounded-xl border border-white/10 bg-[#101114] p-3 sm:grid-cols-4">
                <div>
                  <label className="mb-1 block text-[10px] text-white/60">Entrance</label>
                  <select
                    value={entranceType}
                    onChange={(e) => setEntranceType(e.target.value as KineticTransitionType)}
                    className="w-full rounded border border-white/10 bg-[#17181C] px-2 py-1 text-xs text-white"
                  >
                    <option value="zoom-pop">Zoom Pop</option>
                    <option value="slide-up">Slide Up</option>
                    <option value="drop-in">Drop In</option>
                    <option value="fade-cut">Fade Cut</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[10px] text-white/60">Exit</label>
                  <select
                    value={exitType}
                    onChange={(e) => setExitType(e.target.value as KineticTransitionType)}
                    className="w-full rounded border border-white/10 bg-[#17181C] px-2 py-1 text-xs text-white"
                  >
                    <option value="fade-cut">Fade Cut</option>
                    <option value="slide-up">Slide Up</option>
                    <option value="zoom-pop">Zoom Pop</option>
                  </select>
                </div>
                <div>
                  <span className="block text-[10px] text-white/60">Font Size ({fontSizePx}px)</span>
                  <input
                    type="range"
                    min={24}
                    max={72}
                    value={fontSizePx}
                    onChange={(e) => setFontSizePx(Number(e.target.value))}
                    className="techman-range w-full"
                  />
                </div>
                <div>
                  <span className="block text-[10px] text-white/60">Beat Time ({beatDurationSec}s)</span>
                  <input
                    type="range"
                    min={1.2}
                    max={5}
                    step={0.2}
                    value={beatDurationSec}
                    onChange={(e) => setBeatDurationSec(Number(e.target.value))}
                    className="techman-range w-full"
                  />
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Right Preview Column */}
        <section className="techman-surface rounded-2xl p-5 xl:col-span-6 space-y-4">
          <div className="flex items-center justify-between border-b border-white/8 pb-3">
            <div className="flex items-center gap-2">
              <Type className="h-4 w-4 text-[#3B82F6]" />
              <h2 className="text-sm font-semibold text-white">4. Live Kinetic Preview</h2>
            </div>
            <span className="font-mono text-xs text-white/55 tabular-nums">
              {formatTimecodeDisplay(currentTimeSec)} / {formatTimecodeDisplay(totalDurationSec)}
            </span>
          </div>

          <div className="flex items-center justify-center rounded-xl border border-white/10 bg-[#050507] p-3">
            <canvas
              ref={canvasRef}
              width={width}
              height={height}
              className={`rounded-lg ${
                aspectRatio === '9:16' ? 'max-h-[420px] w-auto' : 'max-h-[380px] w-full object-contain'
              }`}
            />
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => setIsPlaying(!isPlaying)}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#3B82F6] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#2563EB] cursor-pointer"
            >
              {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              <span>{isPlaying ? 'Pause' : 'Play'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setIsPlaying(false);
                setCurrentTimeSec(0);
              }}
              aria-label="Reset playback"
              className="inline-flex min-h-[38px] items-center gap-1 rounded-lg border border-white/12 bg-white/5 px-3 py-1.5 text-xs text-white/80 hover:bg-white/10 cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Reset</span>
            </button>
            <input
              type="range"
              min={0}
              max={totalDurationSec}
              step={0.05}
              value={Math.min(totalDurationSec, currentTimeSec)}
              onChange={(e) => {
                setIsPlaying(false);
                setCurrentTimeSec(Number(e.target.value));
              }}
              aria-label="Kinetic timeline scrubber"
              className="techman-range flex-1 min-w-[100px]"
            />
            <button
              type="button"
              onClick={() => onSendToEditor(buildStudioProject())}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#7C3AED] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#6D28D9] cursor-pointer"
            >
              <Scissors className="h-3.5 w-3.5" />
              <span>Open in Editor</span>
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
