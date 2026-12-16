import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Captions,
  Download,
  FolderPlus,
  Loader2,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Scissors,
  SlidersHorizontal,
  Trash2,
  Upload,
} from 'lucide-react';
import { STUDIO_MEDIA_ASSETS } from '../data';
import {
  downloadTextFile,
  formatTimecodeDisplay,
  subtitlesToSrt,
  subtitlesToVtt,
} from '../storage';
import type {
  AspectRatioOption,
  GenerationJobRecord,
  MediaAssetItem,
  ServerIntegrationSnapshot,
  StudioProject,
  SubtitleCue,
  VoiceLanguage,
} from '../types';
import { exportCanvasVideoFile, getStageDimensions, parseSrtOrVtt } from '../videoExport';

interface CaptionStudioViewProps {
  activeProject: StudioProject;
  mediaLibrary: MediaAssetItem[];
  serverSnapshot: ServerIntegrationSnapshot;
  onSaveAsProject: (project: StudioProject) => void;
  onSendToEditor: (project: StudioProject) => void;
  onLogJob: (job: GenerationJobRecord) => void;
}

type CaptionTemplateId =
  | 'crimson-pop'
  | 'obsidian-glass'
  | 'gradient-gold'
  | 'neon-glow'
  | 'broadcast-bar'
  | 'clean-shadow';

type CaptionGranularity = 'phrase' | 'word';
type CaptionPosition = 'top' | 'middle' | 'bottom';

interface CaptionStyleConfig {
  templateId: CaptionTemplateId;
  granularity: CaptionGranularity;
  fontFamily: string;
  fontSizePx: number;
  uppercase: boolean;
  textColor: string;
  highlightColor: string;
  useGradient: boolean;
  gradientEndColor: string;
  outlineWidth: number;
  shadowBlur: number;
  glowStrength: number;
  bgOpacityPct: number;
  position: CaptionPosition;
  verticalOffsetPct: number;
}

const CAPTION_TEMPLATES: Array<{
  id: CaptionTemplateId;
  name: string;
  summary: string;
  style: Partial<CaptionStyleConfig>;
}> = [
  {
    id: 'crimson-pop',
    name: 'Crimson Word Pop',
    summary: 'Bold kinetic highlights in TECHMAN crimson',
    style: {
      fontFamily: '"Plus Jakarta Sans", sans-serif',
      fontSizePx: 34,
      textColor: '#FFFFFF',
      highlightColor: '#EF233C',
      useGradient: false,
      outlineWidth: 4,
      shadowBlur: 10,
      glowStrength: 8,
      bgOpacityPct: 68,
      position: 'bottom',
    },
  },
  {
    id: 'obsidian-glass',
    name: 'Obsidian Glass Pill',
    summary: 'Dark translucent backdrop with crisp white type',
    style: {
      fontFamily: '"Poppins", "Hind Madurai", sans-serif',
      fontSizePx: 28,
      textColor: '#F8FAFC',
      highlightColor: '#A78BFA',
      useGradient: false,
      outlineWidth: 0,
      shadowBlur: 6,
      glowStrength: 0,
      bgOpacityPct: 86,
      position: 'bottom',
    },
  },
  {
    id: 'gradient-gold',
    name: 'Gradient Gold Reel',
    summary: 'Warm metallic gradient fill with dark stroke',
    style: {
      fontFamily: '"Anton", "Noto Sans Tamil", sans-serif',
      fontSizePx: 38,
      textColor: '#FDE047',
      highlightColor: '#EF233C',
      useGradient: true,
      gradientEndColor: '#F97316',
      outlineWidth: 5,
      shadowBlur: 12,
      glowStrength: 6,
      bgOpacityPct: 20,
      position: 'middle',
    },
  },
  {
    id: 'neon-glow',
    name: 'Neon Glow Highlight',
    summary: 'Electric violet glow behind active spoken words',
    style: {
      fontFamily: '"Plus Jakarta Sans", sans-serif',
      fontSizePx: 32,
      textColor: '#E9D5FF',
      highlightColor: '#7C3AED',
      useGradient: true,
      gradientEndColor: '#EC4899',
      outlineWidth: 2,
      shadowBlur: 16,
      glowStrength: 22,
      bgOpacityPct: 35,
      position: 'bottom',
    },
  },
  {
    id: 'broadcast-bar',
    name: 'Broadcast Multilingual',
    summary: 'High-legibility Tamil, Sinhala & English bar',
    style: {
      fontFamily: '"Hind Madurai", "Noto Sans Tamil", "Poppins", sans-serif',
      fontSizePx: 28,
      textColor: '#FFFFFF',
      highlightColor: '#10B981',
      useGradient: false,
      outlineWidth: 1,
      shadowBlur: 4,
      glowStrength: 0,
      bgOpacityPct: 92,
      position: 'bottom',
    },
  },
  {
    id: 'clean-shadow',
    name: 'Minimal Shadow Text',
    summary: 'No box clutter, pure drop-shadow contrast',
    style: {
      fontFamily: '"Poppins", sans-serif',
      fontSizePx: 30,
      textColor: '#FFFFFF',
      highlightColor: '#EF233C',
      useGradient: false,
      outlineWidth: 3,
      shadowBlur: 14,
      glowStrength: 4,
      bgOpacityPct: 0,
      position: 'bottom',
    },
  },
];

const DEFAULT_STYLE: CaptionStyleConfig = {
  templateId: 'crimson-pop',
  granularity: 'word',
  fontFamily: '"Plus Jakarta Sans", "Noto Sans Tamil", sans-serif',
  fontSizePx: 34,
  uppercase: false,
  textColor: '#FFFFFF',
  highlightColor: '#EF233C',
  useGradient: false,
  gradientEndColor: '#F97316',
  outlineWidth: 4,
  shadowBlur: 10,
  glowStrength: 8,
  bgOpacityPct: 68,
  position: 'bottom',
  verticalOffsetPct: 82,
};

const LANGUAGE_SAMPLES: Record<VoiceLanguage, string[]> = {
  english: [
    'Every great reel hooks the viewer in two seconds.',
    'Use crisp captions so silent scrollers still watch.',
    'Export your final video ready for social feeds.',
  ],
  tamil: [
    'முதல் இரண்டு நொடியில் பார்வையாளர்களை கவரும் வசனம்.',
    'தமிழ் மற்றும் ஆங்கிலத்தில் தெளிவான Captions சேர்க்கலாம்.',
    'இப்போதே உங்கள் வீடியோவை எளிதாக Export செய்யுங்கள்.',
  ],
  sinhala: [
    'පළමු තත්පර දෙකේදී ප්‍රේක්ෂක අවධානය දිනාගන්න.',
    'සිංහල, දෙමළ සහ ඉංග්‍රීසි උපසිරැසි පහසුවෙන් එක් කරන්න.',
    'ඔබේ වීඩියෝව සූදානම් කර බාගන්න.',
  ],
};

export function CaptionStudioView({
  activeProject,
  mediaLibrary,
  serverSnapshot,
  onSaveAsProject,
  onSendToEditor,
  onLogJob,
}: CaptionStudioViewProps) {
  const savedPayload =
    activeProject.studioTool === 'caption-studio' && activeProject.toolPayload
      ? (activeProject.toolPayload as { style?: Partial<CaptionStyleConfig>; language?: VoiceLanguage })
      : null;

  const [advancedMode, setAdvancedMode] = useState(false);
  const [aspectRatio, setAspectRatio] = useState<AspectRatioOption>(
    activeProject.studioTool === 'caption-studio' ? activeProject.aspectRatio : '9:16'
  );
  const [language, setLanguage] = useState<VoiceLanguage>(
    savedPayload?.language ?? activeProject.voiceLanguage ?? 'english'
  );
  const [style, setStyle] = useState<CaptionStyleConfig>(() => ({
    ...DEFAULT_STYLE,
    ...(savedPayload?.style ?? {}),
  }));
  const [cues, setCues] = useState<SubtitleCue[]>(() =>
    activeProject.subtitles.length > 0
      ? activeProject.subtitles
      : [
          { id: 'cap-1', startSec: 0, endSec: 3, text: LANGUAGE_SAMPLES.english[0] },
          { id: 'cap-2', startSec: 3, endSec: 6.2, text: LANGUAGE_SAMPLES.english[1] },
          { id: 'cap-3', startSec: 6.2, endSec: 9.5, text: LANGUAGE_SAMPLES.english[2] },
        ]
  );
  const [projectTitle, setProjectTitle] = useState(
    activeProject.studioTool === 'caption-studio' ? activeProject.name : 'TECHMAN Captioned Video'
  );

  // Source media state (optional uploaded video or audio, or studio backdrop)
  const [uploadedMediaUrl, setUploadedMediaUrl] = useState<string | null>(null);
  const [uploadedMediaKind, setUploadedMediaKind] = useState<'video' | 'audio' | null>(null);
  const [uploadedFileName, setUploadedFileName] = useState<string | null>(null);
  const [backdropUrl, setBackdropUrl] = useState<string>(
    activeProject.thumbnailUrl || STUDIO_MEDIA_ASSETS.cyberWorkstation
  );

  const [transcriptDraft, setTranscriptDraft] = useState(() => cues.map((c) => c.text).join('\n'));
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const [currentTimeSec, setCurrentTimeSec] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [exportProgressPct, setExportProgressPct] = useState(0);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const videoElRef = useRef<HTMLVideoElement | null>(null);
  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const backdropImgRef = useRef<HTMLImageElement | null>(null);
  const mediaInputRef = useRef<HTMLInputElement | null>(null);
  const srtInputRef = useRef<HTMLInputElement | null>(null);
  const [imageTick, setImageTick] = useState(0);

  // Sync if user reopens a saved Caption Studio project from My Projects
  useEffect(() => {
    if (activeProject.studioTool === 'caption-studio') {
      setProjectTitle(activeProject.name);
      setAspectRatio(activeProject.aspectRatio);
      if (activeProject.subtitles.length > 0) {
        setCues(activeProject.subtitles);
        setTranscriptDraft(activeProject.subtitles.map((c) => c.text).join('\n'));
      }
      const payload = activeProject.toolPayload as
        | { style?: Partial<CaptionStyleConfig>; language?: VoiceLanguage }
        | undefined;
      if (payload?.style) {
        setStyle((prev) => ({ ...prev, ...payload.style }));
      }
      if (payload?.language) setLanguage(payload.language);
    }
  }, [activeProject.id]);

  const totalDurationSec = useMemo(
    () => Math.max(4, cues[cues.length - 1]?.endSec ?? 9),
    [cues]
  );

  const { width, height } = useMemo(() => getStageDimensions(aspectRatio), [aspectRatio]);

  // Preload backdrop image
  useEffect(() => {
    if (!backdropUrl) return;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      backdropImgRef.current = img;
      setImageTick((n) => n + 1);
    };
    img.src = backdropUrl;
  }, [backdropUrl]);

  const applyTemplate = (tplId: CaptionTemplateId) => {
    const found = CAPTION_TEMPLATES.find((t) => t.id === tplId);
    if (!found) return;
    setStyle((prev) => ({
      ...prev,
      ...found.style,
      templateId: tplId,
      verticalOffsetPct:
        found.style.position === 'top' ? 18 : found.style.position === 'middle' ? 50 : 82,
    }));
  };

  const handleMediaUpload = async (file: File | null) => {
    if (!file) return;
    const objUrl = URL.createObjectURL(file);
    const kind = file.type.startsWith('video/') ? 'video' : 'audio';
    setUploadedMediaUrl(objUrl);
    setUploadedMediaKind(kind);
    setUploadedFileName(file.name);
    setIsPlaying(false);
    setCurrentTimeSec(0);

    // Attempt speech transcription if audio or small video under 16 MB and Gemini configured
    if (serverSnapshot.geminiConfigured && file.size <= 16 * 1024 * 1024) {
      setIsTranscribing(true);
      setStatusMessage(`Transcribing speech from "${file.name}"...`);
      try {
        const buf = await file.arrayBuffer();
        const bytes = new Uint8Array(buf);
        let bin = '';
        for (let i = 0; i < bytes.length; i += 1) bin += String.fromCharCode(bytes[i]);
        const resp = await fetch('/api/transcribe', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            audioBase64: btoa(bin),
            mimeType: file.type.startsWith('audio/') ? file.type : 'audio/mp3',
            instruction: `Transcribe cleanly in ${language} (preserving Tamil, Sinhala, or English words). Return short natural lines.`,
          }),
        });
        const data = (await resp.json()) as { transcript?: string };
        if (resp.ok && data.transcript?.trim()) {
          setTranscriptDraft(data.transcript.trim());
          buildCuesFromLines(data.transcript.trim(), style.granularity);
          setStatusMessage(`Auto-transcribed "${file.name}" and generated timed captions.`);
          setIsTranscribing(false);
          return;
        }
      } catch {
        // Clean fallback message
      }
      setIsTranscribing(false);
    }

    setStatusMessage(
      `Loaded "${file.name}". Edit or paste your transcript lines below, or import an .SRT/.VTT file.`
    );
  };

  const buildCuesFromLines = (rawText: string, granularity: CaptionGranularity) => {
    const lines = rawText
      .split(/\n+/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length === 0) return;

    let cursor = 0;
    const nextCues: SubtitleCue[] = [];

    if (granularity === 'word') {
      const words = lines.join(' ').split(/\s+/).filter(Boolean);
      const step = 0.45;
      words.forEach((word, idx) => {
        nextCues.push({
          id: `cap-w-${Date.now()}-${idx}`,
          startSec: Number(cursor.toFixed(2)),
          endSec: Number((cursor + step).toFixed(2)),
          text: word,
        });
        cursor += step;
      });
    } else {
      lines.forEach((line, idx) => {
        const wc = Math.max(2, line.split(/\s+/).length);
        const dur = Math.max(1.8, Math.min(5.5, Number((wc / 2.6).toFixed(1))));
        nextCues.push({
          id: `cap-p-${Date.now()}-${idx}`,
          startSec: Number(cursor.toFixed(2)),
          endSec: Number((cursor + dur).toFixed(2)),
          text: line,
        });
        cursor += dur;
      });
    }

    setCues(nextCues);
    setCurrentTimeSec(0);
  };

  const handleImportSrtVtt = async (file: File | null) => {
    if (!file) return;
    const text = await file.text();
    const parsed = parseSrtOrVtt(text);
    if (parsed.length === 0) {
      setStatusMessage(`Could not find valid SRT/VTT timecodes in "${file.name}".`);
      return;
    }
    setCues(parsed);
    setTranscriptDraft(parsed.map((c) => c.text).join('\n'));
    setStatusMessage(`Imported ${parsed.length} timed captions from "${file.name}".`);
  };

  // Render single captioned frame onto any target canvas
  const drawCaptionedFrame = (
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    tSec: number
  ) => {
    // 1. Background (uploaded video frame OR backdrop image)
    ctx.fillStyle = '#07070A';
    ctx.fillRect(0, 0, w, h);

    const videoEl = videoElRef.current;
    if (uploadedMediaKind === 'video' && videoEl && videoEl.readyState >= 2 && videoEl.videoWidth > 0) {
      const vRatio = videoEl.videoWidth / videoEl.videoHeight;
      const cRatio = w / h;
      let dw = w;
      let dh = h;
      if (vRatio > cRatio) {
        dh = h;
        dw = h * vRatio;
      } else {
        dw = w;
        dh = w / vRatio;
      }
      ctx.drawImage(videoEl, (w - dw) / 2, (h - dh) / 2, dw, dh);
    } else if (backdropImgRef.current && backdropImgRef.current.naturalWidth > 0) {
      const img = backdropImgRef.current;
      const iRatio = img.naturalWidth / img.naturalHeight;
      const cRatio = w / h;
      let dw = w;
      let dh = h;
      if (iRatio > cRatio) {
        dh = h;
        dw = h * iRatio;
      } else {
        dw = w;
        dh = w / iRatio;
      }
      ctx.save();
      const zoom = 1 + Math.sin(tSec * 0.4) * 0.03;
      ctx.translate(w / 2, h / 2);
      ctx.scale(zoom, zoom);
      ctx.drawImage(img, -dw / 2, -dh / 2, dw, dh);
      ctx.restore();
    }

    // Subtle legibility scrim
    const scrim = ctx.createLinearGradient(0, 0, 0, h);
    scrim.addColorStop(0, 'rgba(7,7,10,0.3)');
    scrim.addColorStop(0.6, 'rgba(7,7,10,0.18)');
    scrim.addColorStop(1, 'rgba(7,7,10,0.75)');
    ctx.fillStyle = scrim;
    ctx.fillRect(0, 0, w, h);

    // 2. Active cue + active word highlight calculation
    const activeCue = cues.find((c) => tSec >= c.startSec && tSec <= c.endSec);
    if (!activeCue || !activeCue.text.trim()) return;

    const cueDur = Math.max(0.2, activeCue.endSec - activeCue.startSec);
    const cueProgress = Math.min(1, Math.max(0, (tSec - activeCue.startSec) / cueDur));
    const popScale = cueProgress < 0.14 ? 0.9 + (cueProgress / 0.14) * 0.14 : 1;

    const rawDisplay = style.uppercase ? activeCue.text.toUpperCase() : activeCue.text;
    const words = rawDisplay.trim().split(/\s+/).filter(Boolean);
    const activeWordIdx = Math.min(words.length - 1, Math.floor(cueProgress * words.length));

    const scaleFactor = w / 540;
    const fontSize = Math.round(style.fontSizePx * scaleFactor);
    ctx.save();
    ctx.font = `800 ${fontSize}px ${style.fontFamily}`;
    ctx.textBaseline = 'middle';

    // Word wrapping into max 2 lines
    const maxLineW = w * 0.86;
    const lines: Array<{ word: string; isActive: boolean }[]> = [[]];
    let currW = 0;
    const spaceW = ctx.measureText(' ').width;

    words.forEach((word, idx) => {
      const ww = ctx.measureText(word).width;
      if (lines[lines.length - 1].length > 0 && currW + spaceW + ww > maxLineW) {
        lines.push([]);
        currW = 0;
      }
      lines[lines.length - 1].push({ word, isActive: idx === activeWordIdx });
      currW += (lines[lines.length - 1].length > 1 ? spaceW : 0) + ww;
    });

    const visibleLines = lines.slice(0, 3);
    const lineH = fontSize * 1.32;
    const blockH = visibleLines.length * lineH;
    const yPct =
      style.position === 'top' ? 0.18 : style.position === 'middle' ? 0.5 : style.verticalOffsetPct / 100;
    const centerY = h * yPct;

    ctx.translate(w / 2, centerY);
    ctx.scale(popScale, popScale);

    // Background pill box if opacity > 0
    if (style.bgOpacityPct > 0) {
      const maxActualW = Math.max(
        ...visibleLines.map((ln) => {
          const joined = ln.map((item) => item.word).join(' ');
          return ctx.measureText(joined).width;
        })
      );
      const padX = 22 * scaleFactor;
      const padY = 14 * scaleFactor;
      ctx.fillStyle = `rgba(7, 7, 10, ${(style.bgOpacityPct / 100).toFixed(2)})`;
      ctx.beginPath();
      ctx.roundRect(-maxActualW / 2 - padX, -blockH / 2 - padY, maxActualW + padX * 2, blockH + padY * 2, 14);
      ctx.fill();
    }

    // Draw each line word by word
    visibleLines.forEach((ln, lineIdx) => {
      const lineStr = ln.map((item) => item.word).join(' ');
      const totalLineW = ctx.measureText(lineStr).width;
      let cursorX = -totalLineW / 2;
      const y = -blockH / 2 + lineIdx * lineH + lineH / 2;

      ln.forEach((item) => {
        const ww = ctx.measureText(item.word).width;
        ctx.save();
        ctx.textAlign = 'left';

        if (style.glowStrength > 0) {
          ctx.shadowColor = item.isActive ? style.highlightColor : style.textColor;
          ctx.shadowBlur = item.isActive ? style.glowStrength * 1.5 : style.shadowBlur;
        } else if (style.shadowBlur > 0) {
          ctx.shadowColor = 'rgba(0,0,0,0.88)';
          ctx.shadowBlur = style.shadowBlur;
        }

        if (style.outlineWidth > 0) {
          ctx.strokeStyle = '#050507';
          ctx.lineWidth = style.outlineWidth * scaleFactor;
          ctx.lineJoin = 'round';
          ctx.strokeText(item.word, cursorX, y);
        }

        if (item.isActive) {
          ctx.fillStyle = style.highlightColor;
        } else if (style.useGradient) {
          const grad = ctx.createLinearGradient(cursorX, y - fontSize / 2, cursorX, y + fontSize / 2);
          grad.addColorStop(0, style.textColor);
          grad.addColorStop(1, style.gradientEndColor);
          ctx.fillStyle = grad;
        } else {
          ctx.fillStyle = style.textColor;
        }

        ctx.fillText(item.word, cursorX, y);
        ctx.restore();
        cursorX += ww + spaceW;
      });
    });

    ctx.restore();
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

  // Sync media elements with play/pause
  useEffect(() => {
    const mediaEl = uploadedMediaKind === 'video' ? videoElRef.current : audioElRef.current;
    if (!mediaEl) return;
    if (isPlaying) {
      mediaEl.currentTime = Math.min(mediaEl.duration || currentTimeSec, currentTimeSec);
      void mediaEl.play().catch(() => {});
    } else {
      mediaEl.pause();
    }
  }, [isPlaying, uploadedMediaKind]);

  // Paint preview canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    drawCaptionedFrame(ctx, width, height, currentTimeSec);
  }, [width, height, currentTimeSec, cues, style, uploadedMediaKind, imageTick]);

  const buildStudioProject = (): StudioProject => {
    const now = new Date().toISOString();
    return {
      id:
        activeProject.studioTool === 'caption-studio'
          ? activeProject.id
          : `proj-cap-${Date.now()}`,
      name: projectTitle.trim() || 'TECHMAN Captioned Video',
      category: 'Caption Studio',
      aspectRatio,
      durationSec: Number(totalDurationSec.toFixed(1)),
      thumbnailUrl: backdropUrl,
      mood: 'Dark Dramatic',
      musicTrack: 'None',
      musicVolumePct: 0,
      voiceLanguage: language,
      voiceGender: 'female',
      voiceSpeed: 1,
      scenes: [
        {
          id: `cap-sc-${Date.now()}`,
          index: 1,
          title: 'Captioned Sequence',
          narration: cues.map((c) => c.text).join(' '),
          visualPrompt: 'Caption Studio rendered composition',
          imagePrompt: 'Studio captioned stage',
          videoPrompt: 'Captioned video playback',
          durationSec: Number(totalDurationSec.toFixed(1)),
          trimStartSec: 0,
          trimEndSec: Number(totalDurationSec.toFixed(1)),
          transition: 'Crossfade',
          effect: 'Vignette',
          mediaUrl: backdropUrl,
          overlayText: '',
        },
      ],
      subtitles: cues,
      overlays: [],
      studioTool: 'caption-studio',
      toolPayload: { style, language },
      createdAt:
        activeProject.studioTool === 'caption-studio' ? activeProject.createdAt : now,
      updatedAt: now,
    };
  };

  const handleExportCaptionedVideo = async () => {
    setIsExporting(true);
    setExportProgressPct(5);
    try {
      const res = await exportCanvasVideoFile({
        aspectRatio,
        durationSec: totalDurationSec,
        fps: 24,
        preferMp4: true,
        ffmpegAvailable: serverSnapshot.ffmpegAvailable,
        filenameBase: projectTitle || 'techman-captioned',
        renderFrame: drawCaptionedFrame,
        onProgress: (pct, msg) => {
          setExportProgressPct(pct);
          setStatusMessage(msg);
        },
      });
      onLogJob({
        id: `job-cap-${Date.now()}`,
        kind: 'caption',
        title: `${projectTitle} (.${res.ext})`,
        model: `Caption Studio · ${res.ext.toUpperCase()}`,
        status: 'completed',
        isDemo: false,
        aspectRatio,
        durationSec: totalDurationSec,
        createdAt: new Date().toISOString(),
        outputUrl: res.url,
        outputMime: res.mimeType,
      });
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : 'Caption export failed.');
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold text-[#3B82F6]">TECHMAN CAPTION STUDIO</p>
          <h1 className="text-2xl font-bold text-white">Caption Studio</h1>
          <p className="text-sm text-white/60">
            1. Pick template · 2. Upload media or enter script · 3. Style captions · 4. Preview · 5. Export SRT, VTT &amp; MP4.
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
            data-testid="caption-save-project-btn"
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
            data-testid="caption-export-video-btn"
            disabled={isExporting}
            onClick={() => void handleExportCaptionedVideo()}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#3B82F6] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#2563EB] disabled:opacity-60 cursor-pointer"
          >
            {isExporting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
            <span>{serverSnapshot.ffmpegAvailable ? 'Export Captioned MP4' : 'Export Captioned Video'}</span>
          </button>
        </div>
      </div>

      {uploadedMediaUrl && uploadedMediaKind === 'video' && (
        <video ref={videoElRef} src={uploadedMediaUrl} muted playsInline className="hidden" />
      )}
      {uploadedMediaUrl && uploadedMediaKind === 'audio' && (
        <audio ref={audioElRef} src={uploadedMediaUrl} className="hidden" />
      )}

      {statusMessage && (
        <div className="rounded-xl border border-[#7C3AED]/35 bg-[#7C3AED]/12 px-4 py-2.5 text-xs text-white flex items-center justify-between gap-4">
          <span>{statusMessage}</span>
          {isExporting && <span className="font-mono tabular-nums">{exportProgressPct}%</span>}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Left Controls */}
        <section className="techman-glass rounded-2xl p-5 xl:col-span-6 space-y-5">
          {/* Step 1: Templates */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold text-white">1. Animated Caption Template</p>
              <input
                type="text"
                value={projectTitle}
                onChange={(e) => setProjectTitle(e.target.value)}
                aria-label="Caption project name"
                className="w-48 rounded-lg border border-white/12 bg-[#101114] px-2.5 py-1 text-xs text-white"
              />
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {CAPTION_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => applyTemplate(tpl.id)}
                  className={`rounded-xl border p-2.5 text-left transition-colors cursor-pointer ${
                    style.templateId === tpl.id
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

          {/* Step 2: Upload Video/Audio + Language + Import SRT/VTT */}
          <div className="space-y-3 border-t border-white/8 pt-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-semibold text-white">2. Upload Video/Audio or Enter Script</p>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  ref={mediaInputRef}
                  type="file"
                  accept="video/*,audio/*"
                  className="hidden"
                  onChange={(e) => {
                    void handleMediaUpload(e.target.files?.[0] ?? null);
                    e.target.value = '';
                  }}
                />
                <button
                  type="button"
                  disabled={isTranscribing}
                  onClick={() => mediaInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/8 px-3 py-1.5 text-xs font-medium text-white hover:bg-white/14 cursor-pointer"
                >
                  {isTranscribing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
                  <span>{uploadedFileName ? 'Replace Media' : 'Upload Video/Audio'}</span>
                </button>

                <input
                  ref={srtInputRef}
                  type="file"
                  accept=".srt,.vtt,.txt"
                  className="hidden"
                  onChange={(e) => {
                    void handleImportSrtVtt(e.target.files?.[0] ?? null);
                    e.target.value = '';
                  }}
                />
                <button
                  type="button"
                  onClick={() => srtInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 bg-white/5 px-3 py-1.5 text-xs font-medium text-white hover:bg-white/10 cursor-pointer"
                >
                  <span>Import SRT/VTT</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <select
                aria-label="Caption language"
                value={language}
                onChange={(e) => {
                  const next = e.target.value as VoiceLanguage;
                  setLanguage(next);
                  const sample = LANGUAGE_SAMPLES[next].join('\n');
                  setTranscriptDraft(sample);
                  buildCuesFromLines(sample, style.granularity);
                }}
                className="rounded-lg border border-white/12 bg-[#101114] px-3 py-2 text-xs text-white"
              >
                <option value="english">English</option>
                <option value="tamil">Tamil (தமிழ்)</option>
                <option value="sinhala">Sinhala (සිංහල)</option>
              </select>

              <div className="grid grid-cols-2 gap-1 rounded-lg border border-white/12 bg-[#101114] p-1">
                {(['word', 'phrase'] as CaptionGranularity[]).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => {
                      setStyle((prev) => ({ ...prev, granularity: mode }));
                      buildCuesFromLines(transcriptDraft, mode);
                    }}
                    className={`rounded-md py-1 text-xs font-medium capitalize cursor-pointer ${
                      style.granularity === mode
                        ? 'bg-[#3B82F6] text-white'
                        : 'text-white/65 hover:text-white'
                    }`}
                  >
                    {mode === 'word' ? 'Word-by-Word' : 'Phrase Lines'}
                  </button>
                ))}
              </div>
            </div>

            <textarea
              rows={3}
              value={transcriptDraft}
              onChange={(e) => setTranscriptDraft(e.target.value)}
              placeholder="Paste spoken lines in Tamil, English, or Sinhala..."
              className="w-full rounded-xl border border-white/12 bg-[#101114] p-3 text-xs text-white"
            />
            <button
              type="button"
              data-testid="caption-apply-lines-btn"
              onClick={() => buildCuesFromLines(transcriptDraft, style.granularity)}
              className="inline-flex w-full min-h-[38px] items-center justify-center gap-2 rounded-lg bg-[#7C3AED] px-4 py-2 text-xs font-semibold text-white hover:bg-[#6D28D9] cursor-pointer"
            >
              <Captions className="h-3.5 w-3.5" />
              <span>Generate {style.granularity === 'word' ? 'Word-by-Word' : 'Phrase'} Captions</span>
            </button>
          </div>

          {/* Step 3: Customize Typography, Colors, Glow & Position */}
          <div className="space-y-3 border-t border-white/8 pt-4">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-white">3. Design &amp; Typography</p>
              <span className="inline-flex items-center gap-1 text-[11px] text-white/50">
                <SlidersHorizontal className="h-3 w-3" />
                {advancedMode ? 'Full Inspector' : 'Core Controls'}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-[11px] text-white/65">Font Family</label>
                <select
                  value={style.fontFamily}
                  onChange={(e) => setStyle((p) => ({ ...p, fontFamily: e.target.value }))}
                  className="w-full rounded-lg border border-white/12 bg-[#101114] px-2.5 py-1.5 text-xs text-white"
                >
                  <option value='"Plus Jakarta Sans", "Noto Sans Tamil", sans-serif'>Plus Jakarta Sans</option>
                  <option value='"Poppins", "Hind Madurai", sans-serif'>Poppins / Hind Madurai</option>
                  <option value='"Anton", "Noto Sans Tamil", sans-serif'>Anton Bold</option>
                  <option value='"JetBrains Mono", monospace'>JetBrains Mono</option>
                </select>
              </div>

              <div>
                <label className="mb-1 block text-[11px] text-white/65">Position</label>
                <select
                  value={style.position}
                  onChange={(e) => setStyle((p) => ({ ...p, position: e.target.value as CaptionPosition }))}
                  className="w-full rounded-lg border border-white/12 bg-[#101114] px-2.5 py-1.5 text-xs text-white"
                >
                  <option value="bottom">Bottom Safe Zone</option>
                  <option value="middle">Center Stage</option>
                  <option value="top">Top Third</option>
                </select>
              </div>

              <div>
                <label className="mb-1 block text-[11px] text-white/65">Aspect Ratio</label>
                <select
                  value={aspectRatio}
                  onChange={(e) => setAspectRatio(e.target.value as AspectRatioOption)}
                  className="w-full rounded-lg border border-white/12 bg-[#101114] px-2.5 py-1.5 text-xs text-white"
                >
                  <option value="9:16">9:16 Reels / Shorts</option>
                  <option value="16:9">16:9 YouTube</option>
                  <option value="1:1">1:1 Square</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <label className="flex items-center justify-between rounded-lg border border-white/10 bg-[#101114] px-2.5 py-1.5 text-xs text-white/75">
                <span>Text</span>
                <input
                  type="color"
                  value={style.textColor}
                  onChange={(e) => setStyle((p) => ({ ...p, textColor: e.target.value }))}
                  className="h-5 w-7 cursor-pointer bg-transparent"
                />
              </label>
              <label className="flex items-center justify-between rounded-lg border border-white/10 bg-[#101114] px-2.5 py-1.5 text-xs text-white/75">
                <span>Highlight</span>
                <input
                  type="color"
                  value={style.highlightColor}
                  onChange={(e) => setStyle((p) => ({ ...p, highlightColor: e.target.value }))}
                  className="h-5 w-7 cursor-pointer bg-transparent"
                />
              </label>
              <label className="flex items-center gap-2 rounded-lg border border-white/10 bg-[#101114] px-2.5 py-1.5 text-xs text-white/75 cursor-pointer">
                <input
                  type="checkbox"
                  checked={style.useGradient}
                  onChange={(e) => setStyle((p) => ({ ...p, useGradient: e.target.checked }))}
                  className="accent-[#3B82F6]"
                />
                <span>Gradient</span>
              </label>
              <label className="flex items-center gap-2 rounded-lg border border-white/10 bg-[#101114] px-2.5 py-1.5 text-xs text-white/75 cursor-pointer">
                <input
                  type="checkbox"
                  checked={style.uppercase}
                  onChange={(e) => setStyle((p) => ({ ...p, uppercase: e.target.checked }))}
                  className="accent-[#3B82F6]"
                />
                <span>ALL CAPS</span>
              </label>
            </div>

            {advancedMode && (
              <div className="grid grid-cols-2 gap-3 rounded-xl border border-white/10 bg-[#101114] p-3 sm:grid-cols-4">
                <div>
                  <span className="block text-[10px] text-white/60">Size ({style.fontSizePx}px)</span>
                  <input
                    type="range"
                    min={18}
                    max={52}
                    value={style.fontSizePx}
                    onChange={(e) => setStyle((p) => ({ ...p, fontSizePx: Number(e.target.value) }))}
                    className="techman-range w-full"
                  />
                </div>
                <div>
                  <span className="block text-[10px] text-white/60">Outline ({style.outlineWidth}px)</span>
                  <input
                    type="range"
                    min={0}
                    max={8}
                    value={style.outlineWidth}
                    onChange={(e) => setStyle((p) => ({ ...p, outlineWidth: Number(e.target.value) }))}
                    className="techman-range w-full"
                  />
                </div>
                <div>
                  <span className="block text-[10px] text-white/60">Glow ({style.glowStrength})</span>
                  <input
                    type="range"
                    min={0}
                    max={30}
                    value={style.glowStrength}
                    onChange={(e) => setStyle((p) => ({ ...p, glowStrength: Number(e.target.value) }))}
                    className="techman-range w-full"
                  />
                </div>
                <div>
                  <span className="block text-[10px] text-white/60">Box Opacity ({style.bgOpacityPct}%)</span>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={style.bgOpacityPct}
                    onChange={(e) => setStyle((p) => ({ ...p, bgOpacityPct: Number(e.target.value) }))}
                    className="techman-range w-full"
                  />
                </div>
              </div>
            )}

            {/* Backdrop picker when no video uploaded */}
            {!uploadedMediaUrl && (
              <div className="flex items-center gap-2 overflow-x-auto pb-1 techman-scroll">
                <span className="text-[11px] text-white/55 shrink-0">Stage Backdrop:</span>
                {mediaLibrary
                  .filter((m) => m.kind === 'image' && m.url)
                  .slice(0, 6)
                  .map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setBackdropUrl(m.url)}
                      className={`h-9 w-14 shrink-0 overflow-hidden rounded border cursor-pointer ${
                        backdropUrl === m.url ? 'border-[#3B82F6]' : 'border-white/12'
                      }`}
                    >
                      <img src={m.url} alt={m.name} className="h-full w-full object-cover" />
                    </button>
                  ))}
              </div>
            )}
          </div>
        </section>

        {/* Right Preview & Step 5 Export */}
        <section className="techman-surface rounded-2xl p-5 xl:col-span-6 space-y-4">
          <div className="flex items-center justify-between border-b border-white/8 pb-3">
            <h2 className="text-sm font-semibold text-white">4. Live Captioned Preview</h2>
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
                aspectRatio === '9:16' ? 'max-h-[410px] w-auto' : 'max-h-[380px] w-full object-contain'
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
              aria-label="Caption preview timeline"
              className="techman-range flex-1 min-w-[100px]"
            />
          </div>

          {/* Step 5 Export Formats */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/8 pt-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => downloadTextFile(`${projectTitle}.srt`, subtitlesToSrt(cues))}
                className="inline-flex items-center gap-1 rounded-lg border border-white/12 bg-white/5 px-3 py-1.5 text-xs font-medium text-white hover:bg-white/10 cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Export .SRT</span>
              </button>
              <button
                type="button"
                onClick={() => downloadTextFile(`${projectTitle}.vtt`, subtitlesToVtt(cues))}
                className="inline-flex items-center gap-1 rounded-lg border border-white/12 bg-white/5 px-3 py-1.5 text-xs font-medium text-white hover:bg-white/10 cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Export .VTT</span>
              </button>
            </div>
            <button
              type="button"
              onClick={() => onSendToEditor(buildStudioProject())}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#7C3AED] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#6D28D9] cursor-pointer"
            >
              <Scissors className="h-3.5 w-3.5" />
              <span>Open in Video Editor</span>
            </button>
          </div>
        </section>
      </div>

      {/* Caption Timeline Editor */}
      <section className="techman-surface rounded-2xl p-5 space-y-3">
        <div className="flex items-center justify-between border-b border-white/8 pb-3">
          <h2 className="text-sm font-semibold text-white">Caption Timeline Editor ({cues.length} cues)</h2>
          <button
            type="button"
            onClick={() => {
              const last = cues[cues.length - 1]?.endSec ?? 0;
              setCues((prev) => [
                ...prev,
                {
                  id: `cap-new-${Date.now()}`,
                  startSec: Number(last.toFixed(1)),
                  endSec: Number((last + 2.5).toFixed(1)),
                  text: 'New caption text',
                },
              ]);
            }}
            className="inline-flex items-center gap-1 rounded-lg border border-white/12 bg-white/6 px-3 py-1.5 text-xs text-white hover:bg-white/12 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add Cue</span>
          </button>
        </div>

        <div className="grid grid-cols-1 gap-2 md:grid-cols-2 max-h-[260px] overflow-y-auto pr-1 techman-scroll">
          {cues.map((cue) => (
            <div key={cue.id} className="flex items-center gap-2 rounded-xl border border-white/8 bg-[#101114] p-2.5">
              <input
                type="number"
                step={0.1}
                value={cue.startSec}
                onChange={(e) =>
                  setCues((prev) =>
                    prev.map((c) => (c.id === cue.id ? { ...c, startSec: Math.max(0, Number(e.target.value) || 0) } : c))
                  )
                }
                className="w-14 rounded border border-white/10 bg-[#17181C] px-1.5 py-1 font-mono text-[11px] text-white"
              />
              <span className="text-[11px] text-white/40">→</span>
              <input
                type="number"
                step={0.1}
                value={cue.endSec}
                onChange={(e) =>
                  setCues((prev) =>
                    prev.map((c) => (c.id === cue.id ? { ...c, endSec: Math.max(0.2, Number(e.target.value) || 0.2) } : c))
                  )
                }
                className="w-14 rounded border border-white/10 bg-[#17181C] px-1.5 py-1 font-mono text-[11px] text-white"
              />
              <input
                type="text"
                value={cue.text}
                onChange={(e) =>
                  setCues((prev) =>
                    prev.map((c) => (c.id === cue.id ? { ...c, text: e.target.value } : c))
                  )
                }
                className="min-w-0 flex-1 rounded border border-white/10 bg-[#17181C] px-2.5 py-1 text-xs text-white"
              />
              <button
                type="button"
                aria-label="Delete caption cue"
                onClick={() => setCues((prev) => prev.filter((c) => c.id !== cue.id))}
                className="p-1 text-white/45 hover:text-red-400 cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
