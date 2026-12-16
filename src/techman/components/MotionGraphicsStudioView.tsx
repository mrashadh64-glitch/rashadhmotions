import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookmarkPlus,
  Download,
  FolderPlus,
  Image as ImageIcon,
  Loader2,
  Pause,
  Play,
  RotateCcw,
  Scissors,
  Shapes,
  SlidersHorizontal,
  Trash2,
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

interface MotionGraphicsStudioViewProps {
  activeProject: StudioProject;
  mediaLibrary: MediaAssetItem[];
  serverSnapshot: ServerIntegrationSnapshot;
  onSaveAsProject: (project: StudioProject) => void;
  onSendToEditor: (project: StudioProject) => void;
  onLogJob: (job: GenerationJobRecord) => void;
}

type MotionTemplateKind =
  | 'lower-third'
  | 'logo-stinger'
  | 'minimal-intro'
  | 'creator-outro'
  | 'social-callout'
  | 'kinetic-title';

interface KeyframePose {
  xPct: number;
  yPct: number;
  scalePct: number;
  rotationDeg: number;
  opacityPct: number;
}

interface MotionPresetSaved {
  id: string;
  name: string;
  templateKind: MotionTemplateKind;
  accentColor: string;
  primaryColor: string;
  bgColor: string;
  durationSec: number;
  kfStart: KeyframePose;
  kfMid: KeyframePose;
  kfEnd: KeyframePose;
}

const MOTION_PRESETS_STORAGE_KEY = 'techman_motion_presets_v1';

const BUILTIN_TEMPLATES: Array<{
  kind: MotionTemplateKind;
  name: string;
  summary: string;
  accentColor: string;
  primaryColor: string;
  bgColor: string;
  kfStart: KeyframePose;
  kfMid: KeyframePose;
  kfEnd: KeyframePose;
}> = [
  {
    kind: 'lower-third',
    name: 'Broadcast Lower Third',
    summary: 'Sleek slide-in name & role bar for presenters',
    accentColor: '#EF233C',
    primaryColor: '#FFFFFF',
    bgColor: '#0A0B10',
    kfStart: { xPct: -32, yPct: 30, scalePct: 92, rotationDeg: 0, opacityPct: 0 },
    kfMid: { xPct: 0, yPct: 30, scalePct: 100, rotationDeg: 0, opacityPct: 100 },
    kfEnd: { xPct: -18, yPct: 30, scalePct: 96, rotationDeg: 0, opacityPct: 0 },
  },
  {
    kind: 'logo-stinger',
    name: 'Brand Logo Stinger',
    summary: 'Zoom-pop emblem reveal with expanding ring pulse',
    accentColor: '#7C3AED',
    primaryColor: '#FFFFFF',
    bgColor: '#07070A',
    kfStart: { xPct: 0, yPct: 0, scalePct: 45, rotationDeg: -14, opacityPct: 0 },
    kfMid: { xPct: 0, yPct: 0, scalePct: 106, rotationDeg: 0, opacityPct: 100 },
    kfEnd: { xPct: 0, yPct: 0, scalePct: 122, rotationDeg: 6, opacityPct: 0 },
  },
  {
    kind: 'minimal-intro',
    name: 'Minimal Dark Intro',
    summary: 'Editorial studio opener with crimson rule divider',
    accentColor: '#EF233C',
    primaryColor: '#F4F5F7',
    bgColor: '#09090D',
    kfStart: { xPct: 0, yPct: 12, scalePct: 94, rotationDeg: 0, opacityPct: 0 },
    kfMid: { xPct: 0, yPct: 0, scalePct: 100, rotationDeg: 0, opacityPct: 100 },
    kfEnd: { xPct: 0, yPct: -8, scalePct: 104, rotationDeg: 0, opacityPct: 0 },
  },
  {
    kind: 'creator-outro',
    name: 'Creator Outro Endcard',
    summary: 'Subscribe, watch-next card & social handle lockup',
    accentColor: '#EF233C',
    primaryColor: '#FFFFFF',
    bgColor: '#0D0B14',
    kfStart: { xPct: 0, yPct: 16, scalePct: 90, rotationDeg: 0, opacityPct: 0 },
    kfMid: { xPct: 0, yPct: 0, scalePct: 100, rotationDeg: 0, opacityPct: 100 },
    kfEnd: { xPct: 0, yPct: 0, scalePct: 100, rotationDeg: 0, opacityPct: 100 },
  },
  {
    kind: 'social-callout',
    name: 'Social Follow Callout',
    summary: 'Animated badge prompt for Reels, Shorts & TikTok',
    accentColor: '#10B981',
    primaryColor: '#FFFFFF',
    bgColor: '#070B0C',
    kfStart: { xPct: 0, yPct: 26, scalePct: 75, rotationDeg: -4, opacityPct: 0 },
    kfMid: { xPct: 0, yPct: 0, scalePct: 104, rotationDeg: 0, opacityPct: 100 },
    kfEnd: { xPct: 0, yPct: -14, scalePct: 90, rotationDeg: 3, opacityPct: 0 },
  },
  {
    kind: 'kinetic-title',
    name: 'Kinetic Title Card',
    summary: 'Diagonal geometric accent bar with bold headline',
    accentColor: '#F59E0B',
    primaryColor: '#FFFFFF',
    bgColor: '#09080A',
    kfStart: { xPct: -14, yPct: 0, scalePct: 118, rotationDeg: -3, opacityPct: 0 },
    kfMid: { xPct: 0, yPct: 0, scalePct: 100, rotationDeg: 0, opacityPct: 100 },
    kfEnd: { xPct: 14, yPct: 0, scalePct: 95, rotationDeg: 2, opacityPct: 0 },
  },
];

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

function interpolateKeyframes(
  kfStart: KeyframePose,
  kfMid: KeyframePose,
  kfEnd: KeyframePose,
  progress: number
): KeyframePose {
  if (progress <= 0.25) {
    const t = easeOutCubic(Math.min(1, progress / 0.25));
    return {
      xPct: lerp(kfStart.xPct, kfMid.xPct, t),
      yPct: lerp(kfStart.yPct, kfMid.yPct, t),
      scalePct: lerp(kfStart.scalePct, kfMid.scalePct, t),
      rotationDeg: lerp(kfStart.rotationDeg, kfMid.rotationDeg, t),
      opacityPct: lerp(kfStart.opacityPct, kfMid.opacityPct, t),
    };
  }
  if (progress <= 0.78) {
    return kfMid;
  }
  const t = easeOutCubic(Math.min(1, (progress - 0.78) / 0.22));
  return {
    xPct: lerp(kfMid.xPct, kfEnd.xPct, t),
    yPct: lerp(kfMid.yPct, kfEnd.yPct, t),
    scalePct: lerp(kfMid.scalePct, kfEnd.scalePct, t),
    rotationDeg: lerp(kfMid.rotationDeg, kfEnd.rotationDeg, t),
    opacityPct: lerp(kfMid.opacityPct, kfEnd.opacityPct, t),
  };
}

export function MotionGraphicsStudioView({
  activeProject,
  mediaLibrary,
  serverSnapshot,
  onSaveAsProject,
  onSendToEditor,
  onLogJob,
}: MotionGraphicsStudioViewProps) {
  const savedPayload =
    activeProject.studioTool === 'motion-graphics' && activeProject.toolPayload
      ? (activeProject.toolPayload as Record<string, unknown>)
      : null;

  const [advancedMode, setAdvancedMode] = useState(false);
  const [projectTitle, setProjectTitle] = useState(
    activeProject.studioTool === 'motion-graphics'
      ? activeProject.name
      : 'TECHMAN Broadcast Motion Pack'
  );
  const [aspectRatio, setAspectRatio] = useState<AspectRatioOption>(
    activeProject.studioTool === 'motion-graphics' ? activeProject.aspectRatio : '16:9'
  );
  const [templateKind, setTemplateKind] = useState<MotionTemplateKind>(
    (savedPayload?.templateKind as MotionTemplateKind) ?? 'lower-third'
  );
  const [headline, setHeadline] = useState<string>(
    typeof savedPayload?.headline === 'string' ? savedPayload.headline : 'MOHAMMED RASHADH'
  );
  const [subline, setSubline] = useState<string>(
    typeof savedPayload?.subline === 'string'
      ? savedPayload.subline
      : 'Creative Director · TECHMAN AI Studio'
  );
  const [badgeText, setBadgeText] = useState<string>(
    typeof savedPayload?.badgeText === 'string' ? savedPayload.badgeText : '@techman.ai'
  );

  const [accentColor, setAccentColor] = useState<string>(
    typeof savedPayload?.accentColor === 'string' ? savedPayload.accentColor : '#EF233C'
  );
  const [primaryColor, setPrimaryColor] = useState<string>(
    typeof savedPayload?.primaryColor === 'string' ? savedPayload.primaryColor : '#FFFFFF'
  );
  const [bgColor, setBgColor] = useState<string>(
    typeof savedPayload?.bgColor === 'string' ? savedPayload.bgColor : '#0A0B10'
  );
  const [durationSec, setDurationSec] = useState<number>(
    typeof savedPayload?.durationSec === 'number' ? savedPayload.durationSec : 5
  );

  const [logoUrl, setLogoUrl] = useState<string>(
    typeof savedPayload?.logoUrl === 'string'
      ? savedPayload.logoUrl
      : STUDIO_MEDIA_ASSETS.heroBackdrop
  );
  const [activeKeyframeTab, setActiveKeyframeTab] = useState<'start' | 'mid' | 'end'>('mid');
  const [kfStart, setKfStart] = useState<KeyframePose>(
    (savedPayload?.kfStart as KeyframePose) ?? BUILTIN_TEMPLATES[0].kfStart
  );
  const [kfMid, setKfMid] = useState<KeyframePose>(
    (savedPayload?.kfMid as KeyframePose) ?? BUILTIN_TEMPLATES[0].kfMid
  );
  const [kfEnd, setKfEnd] = useState<KeyframePose>(
    (savedPayload?.kfEnd as KeyframePose) ?? BUILTIN_TEMPLATES[0].kfEnd
  );

  const [savedPresets, setSavedPresets] = useState<MotionPresetSaved[]>(() => {
    try {
      const raw = localStorage.getItem(MOTION_PRESETS_STORAGE_KEY);
      return raw ? (JSON.parse(raw) as MotionPresetSaved[]) : [];
    } catch {
      return [];
    }
  });
  const [presetNameDraft, setPresetNameDraft] = useState('');

  const [isPlaying, setIsPlaying] = useState(true);
  const [currentTimeSec, setCurrentTimeSec] = useState(0);
  const [isExporting, setIsExporting] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const logoImgRef = useRef<HTMLImageElement | null>(null);
  const [imgTick, setImgTick] = useState(0);

  useEffect(() => {
    try {
      localStorage.setItem(MOTION_PRESETS_STORAGE_KEY, JSON.stringify(savedPresets));
    } catch {
      // ignore storage quota errors
    }
  }, [savedPresets]);

  useEffect(() => {
    if (activeProject.studioTool === 'motion-graphics' && activeProject.toolPayload) {
      const p = activeProject.toolPayload as Record<string, unknown>;
      setProjectTitle(activeProject.name);
      setAspectRatio(activeProject.aspectRatio);
      if (typeof p.templateKind === 'string') setTemplateKind(p.templateKind as MotionTemplateKind);
      if (typeof p.headline === 'string') setHeadline(p.headline);
      if (typeof p.subline === 'string') setSubline(p.subline);
      if (typeof p.badgeText === 'string') setBadgeText(p.badgeText);
      if (typeof p.accentColor === 'string') setAccentColor(p.accentColor);
      if (typeof p.primaryColor === 'string') setPrimaryColor(p.primaryColor);
      if (p.kfStart) setKfStart(p.kfStart as KeyframePose);
      if (p.kfMid) setKfMid(p.kfMid as KeyframePose);
      if (p.kfEnd) setKfEnd(p.kfEnd as KeyframePose);
    }
  }, [activeProject.id]);

  useEffect(() => {
    if (!logoUrl) return;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      logoImgRef.current = img;
      setImgTick((n) => n + 1);
    };
    img.src = logoUrl;
  }, [logoUrl]);

  const { width, height } = useMemo(() => getStageDimensions(aspectRatio), [aspectRatio]);

  const applyTemplate = (tpl: (typeof BUILTIN_TEMPLATES)[number]) => {
    setTemplateKind(tpl.kind);
    setAccentColor(tpl.accentColor);
    setPrimaryColor(tpl.primaryColor);
    setBgColor(tpl.bgColor);
    setKfStart(tpl.kfStart);
    setKfMid(tpl.kfMid);
    setKfEnd(tpl.kfEnd);
    setCurrentTimeSec(0);
  };

  const drawMotionFrame = (
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    tSec: number
  ) => {
    const progress = Math.min(1, Math.max(0, tSec / Math.max(1, durationSec)));
    const pose = interpolateKeyframes(kfStart, kfMid, kfEnd, progress);
    const sf = w / 640;

    // Background stage
    ctx.fillStyle = bgColor;
    ctx.fillRect(0, 0, w, h);

    // Subtle studio radial vignette
    const grad = ctx.createRadialGradient(w * 0.5, h * 0.45, 20, w * 0.5, h * 0.5, Math.max(w, h) * 0.72);
    grad.addColorStop(0, `${accentColor}26`);
    grad.addColorStop(1, 'rgba(0,0,0,0.65)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Grid reference marks
    ctx.strokeStyle = 'rgba(255,255,255,0.05)';
    ctx.lineWidth = 1;
    for (let x = 0; x < w; x += Math.round(40 * sf)) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }

    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, pose.opacityPct / 100));
    ctx.translate(w / 2 + (pose.xPct / 100) * w, h / 2 + (pose.yPct / 100) * h);
    ctx.rotate((pose.rotationDeg * Math.PI) / 180);
    ctx.scale(pose.scalePct / 100, pose.scalePct / 100);

    if (templateKind === 'lower-third') {
      const barW = w * 0.68;
      const barH = 82 * sf;
      ctx.fillStyle = 'rgba(13, 14, 20, 0.92)';
      ctx.strokeStyle = 'rgba(255,255,255,0.14)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(-barW / 2, -barH / 2, barW, barH, 12 * sf);
      ctx.fill();
      ctx.stroke();

      // Left crimson vertical bar
      ctx.fillStyle = accentColor;
      ctx.beginPath();
      ctx.roundRect(-barW / 2, -barH / 2, 8 * sf, barH, [12 * sf, 0, 0, 12 * sf]);
      ctx.fill();

      ctx.textAlign = 'left';
      ctx.fillStyle = primaryColor;
      ctx.font = `800 ${Math.round(22 * sf)}px "Plus Jakarta Sans", sans-serif`;
      ctx.fillText(headline, -barW / 2 + 26 * sf, -4 * sf, barW - 44 * sf);

      ctx.fillStyle = 'rgba(255,255,255,0.72)';
      ctx.font = `500 ${Math.round(13 * sf)}px "Plus Jakarta Sans", sans-serif`;
      ctx.fillText(subline, -barW / 2 + 26 * sf, 20 * sf, barW - 44 * sf);
    } else if (templateKind === 'logo-stinger') {
      const r = 56 * sf;
      // Outer expanding ring
      ctx.strokeStyle = accentColor;
      ctx.lineWidth = 3 * sf;
      ctx.beginPath();
      ctx.arc(0, -18 * sf, r + Math.sin(progress * Math.PI) * 14 * sf, 0, Math.PI * 2);
      ctx.stroke();

      if (logoImgRef.current && logoImgRef.current.naturalWidth > 0) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(0, -18 * sf, r, 0, Math.PI * 2);
        ctx.clip();
        ctx.drawImage(logoImgRef.current, -r, -18 * sf - r, r * 2, r * 2);
        ctx.restore();
      } else {
        ctx.fillStyle = accentColor;
        ctx.beginPath();
        ctx.arc(0, -18 * sf, r, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.textAlign = 'center';
      ctx.fillStyle = primaryColor;
      ctx.font = `800 ${Math.round(26 * sf)}px "Plus Jakarta Sans", sans-serif`;
      ctx.fillText(headline, 0, 68 * sf, w * 0.8);
      ctx.fillStyle = accentColor;
      ctx.font = `600 ${Math.round(13 * sf)}px "JetBrains Mono", monospace`;
      ctx.fillText(badgeText, 0, 92 * sf, w * 0.7);
    } else if (templateKind === 'creator-outro') {
      const cardW = w * 0.74;
      const cardH = h * 0.44;
      ctx.fillStyle = 'rgba(13, 14, 20, 0.9)';
      ctx.strokeStyle = accentColor;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-cardW / 2, -cardH / 2, cardW, cardH, 16 * sf);
      ctx.fill();
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.fillStyle = accentColor;
      ctx.font = `700 ${Math.round(13 * sf)}px "JetBrains Mono", monospace`;
      ctx.fillText('NEXT EPISODE · SUBSCRIBE', 0, -cardH * 0.25);

      ctx.fillStyle = primaryColor;
      ctx.font = `800 ${Math.round(28 * sf)}px "Plus Jakarta Sans", sans-serif`;
      ctx.fillText(headline, 0, 0, cardW * 0.85);

      ctx.fillStyle = 'rgba(255,255,255,0.72)';
      ctx.font = `500 ${Math.round(14 * sf)}px "Plus Jakarta Sans", sans-serif`;
      ctx.fillText(`${subline} · ${badgeText}`, 0, cardH * 0.25, cardW * 0.85);
    } else if (templateKind === 'social-callout') {
      const pillW = Math.min(w * 0.78, 340 * sf);
      const pillH = 66 * sf;
      ctx.fillStyle = accentColor;
      ctx.beginPath();
      ctx.roundRect(-pillW / 2, -pillH / 2, pillW, pillH, 999);
      ctx.fill();

      ctx.textAlign = 'center';
      ctx.fillStyle = '#07070A';
      ctx.font = `800 ${Math.round(20 * sf)}px "Plus Jakarta Sans", sans-serif`;
      ctx.fillText(headline, 0, -4 * sf, pillW * 0.85);
      ctx.font = `700 ${Math.round(12 * sf)}px "JetBrains Mono", monospace`;
      ctx.fillText(badgeText, 0, 17 * sf, pillW * 0.85);
    } else {
      // minimal-intro & kinetic-title
      const ruleW = 140 * sf * Math.min(1, progress * 3);
      ctx.fillStyle = accentColor;
      ctx.fillRect(-ruleW / 2, -38 * sf, ruleW, 4 * sf);

      ctx.textAlign = 'center';
      ctx.fillStyle = primaryColor;
      ctx.font = `800 ${Math.round(32 * sf)}px "Plus Jakarta Sans", sans-serif`;
      ctx.fillText(headline, 0, 4 * sf, w * 0.84);

      ctx.fillStyle = 'rgba(255,255,255,0.72)';
      ctx.font = `500 ${Math.round(15 * sf)}px "Plus Jakarta Sans", sans-serif`;
      ctx.fillText(subline, 0, 36 * sf, w * 0.82);
    }

    ctx.restore();

    // Keyframe progress rail at bottom
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.fillRect(0, h - 4, w, 4);
    ctx.fillStyle = accentColor;
    ctx.fillRect(0, h - 4, w * progress, 4);
  };

  useEffect(() => {
    if (!isPlaying) return;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      setCurrentTimeSec((prev) => (prev + dt >= durationSec ? 0 : prev + dt));
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [isPlaying, durationSec]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    drawMotionFrame(ctx, width, height, currentTimeSec);
  }, [
    width,
    height,
    currentTimeSec,
    templateKind,
    headline,
    subline,
    badgeText,
    accentColor,
    primaryColor,
    bgColor,
    durationSec,
    kfStart,
    kfMid,
    kfEnd,
    imgTick,
  ]);

  const activePose =
    activeKeyframeTab === 'start' ? kfStart : activeKeyframeTab === 'mid' ? kfMid : kfEnd;

  const updateActivePose = (patch: Partial<KeyframePose>) => {
    if (activeKeyframeTab === 'start') setKfStart((p) => ({ ...p, ...patch }));
    else if (activeKeyframeTab === 'mid') setKfMid((p) => ({ ...p, ...patch }));
    else setKfEnd((p) => ({ ...p, ...patch }));
  };

  const handleSaveReusablePreset = () => {
    const name = presetNameDraft.trim() || `${headline.slice(0, 18)} Preset`;
    const next: MotionPresetSaved = {
      id: `m-pre-${Date.now()}`,
      name,
      templateKind,
      accentColor,
      primaryColor,
      bgColor,
      durationSec,
      kfStart,
      kfMid,
      kfEnd,
    };
    setSavedPresets((prev) => [next, ...prev]);
    setPresetNameDraft('');
    setStatusMessage(`Saved reusable motion preset "${name}".`);
  };

  const buildStudioProject = (): StudioProject => {
    const now = new Date().toISOString();
    return {
      id:
        activeProject.studioTool === 'motion-graphics'
          ? activeProject.id
          : `proj-mg-${Date.now()}`,
      name: projectTitle.trim() || 'TECHMAN Motion Graphic',
      category: 'Motion Graphics',
      aspectRatio,
      durationSec,
      thumbnailUrl: logoUrl || STUDIO_MEDIA_ASSETS.heroBackdrop,
      mood: 'Dark Dramatic',
      musicTrack: 'None',
      musicVolumePct: 0,
      voiceLanguage: 'english',
      voiceGender: 'male',
      voiceSpeed: 1,
      scenes: [
        {
          id: `mg-sc-${Date.now()}`,
          index: 1,
          title: headline || 'Motion Overlay',
          narration: subline,
          visualPrompt: `${templateKind} motion graphics preset`,
          imagePrompt: headline,
          videoPrompt: `${templateKind} keyframe animation`,
          durationSec,
          trimStartSec: 0,
          trimEndSec: durationSec,
          transition: 'Crossfade',
          effect: 'None',
          mediaUrl: logoUrl || STUDIO_MEDIA_ASSETS.heroBackdrop,
          overlayText: headline,
        },
      ],
      subtitles: [],
      overlays: [
        {
          id: `mg-ov-${Date.now()}`,
          text: headline,
          startSec: 0,
          endSec: durationSec,
          position: templateKind === 'lower-third' ? 'bottom' : 'center',
          color: primaryColor,
          fontSizePx: 28,
        },
      ],
      studioTool: 'motion-graphics',
      toolPayload: {
        templateKind,
        headline,
        subline,
        badgeText,
        accentColor,
        primaryColor,
        bgColor,
        durationSec,
        logoUrl,
        kfStart,
        kfMid,
        kfEnd,
      },
      createdAt:
        activeProject.studioTool === 'motion-graphics' ? activeProject.createdAt : now,
      updatedAt: now,
    };
  };

  const handleExportVideo = async () => {
    setIsExporting(true);
    try {
      const res = await exportCanvasVideoFile({
        aspectRatio,
        durationSec,
        fps: 24,
        preferMp4: true,
        ffmpegAvailable: serverSnapshot.ffmpegAvailable,
        filenameBase: projectTitle || 'techman-motion-graphic',
        renderFrame: drawMotionFrame,
        onProgress: (_pct, msg) => setStatusMessage(msg),
      });
      onLogJob({
        id: `job-mg-${Date.now()}`,
        kind: 'motion-graphics',
        title: `${projectTitle} (.${res.ext})`,
        model: `Motion Graphics · ${templateKind}`,
        status: 'completed',
        isDemo: false,
        aspectRatio,
        durationSec,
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
          <p className="text-xs font-semibold text-[#A78BFA]">TECHMAN MOTION GRAPHICS STUDIO</p>
          <h1 className="text-2xl font-bold text-white">Motion Graphics Studio</h1>
          <p className="text-sm text-white/60">
            1. Select template · 2. Enter text &amp; logo asset · 3. Adjust keyframes &amp; motion · 4. Preview · 5. Export.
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
              Keyframes
            </button>
          </div>

          <button
            type="button"
            data-testid="motion-save-project-btn"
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
            data-testid="motion-export-btn"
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
        {/* Left: Templates, Content & Keyframes */}
        <section className="techman-glass rounded-2xl p-5 xl:col-span-6 space-y-5">
          {/* Step 1: Motion Templates */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold text-white">1. Motion Graphics Templates</p>
              <input
                type="text"
                value={projectTitle}
                onChange={(e) => setProjectTitle(e.target.value)}
                aria-label="Motion project name"
                className="w-48 rounded-lg border border-white/12 bg-[#101114] px-2.5 py-1 text-xs text-white"
              />
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {BUILTIN_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.kind}
                  type="button"
                  onClick={() => applyTemplate(tpl)}
                  className={`rounded-xl border p-2.5 text-left transition-colors cursor-pointer ${
                    templateKind === tpl.kind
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

          {/* Step 2: Content & Logo Asset Picker */}
          <div className="space-y-2.5 border-t border-white/8 pt-4">
            <p className="text-xs font-semibold text-white">2. Content &amp; Brand Logo Asset</p>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <input
                type="text"
                data-testid="motion-headline-input"
                value={headline}
                onChange={(e) => setHeadline(e.target.value)}
                placeholder="Primary title or name..."
                className="rounded-lg border border-white/12 bg-[#101114] px-3 py-2 text-xs font-semibold text-white"
              />
              <input
                type="text"
                value={badgeText}
                onChange={(e) => setBadgeText(e.target.value)}
                placeholder="@handle or CTA badge..."
                className="rounded-lg border border-white/12 bg-[#101114] px-3 py-2 text-xs text-white"
              />
            </div>
            <input
              type="text"
              value={subline}
              onChange={(e) => setSubline(e.target.value)}
              placeholder="Role, tagline, or secondary line..."
              className="w-full rounded-lg border border-white/12 bg-[#101114] px-3 py-2 text-xs text-white"
            />

            <div className="flex items-center gap-2 overflow-x-auto pb-1 techman-scroll">
              <span className="text-[11px] text-white/55 shrink-0">Logo / Asset:</span>
              {mediaLibrary
                .filter((m) => m.kind === 'image' && m.url)
                .slice(0, 6)
                .map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setLogoUrl(m.url)}
                    className={`h-9 w-12 shrink-0 overflow-hidden rounded border cursor-pointer ${
                      logoUrl === m.url ? 'border-[#3B82F6]' : 'border-white/12'
                    }`}
                  >
                    <img src={m.url} alt={m.name} className="h-full w-full object-cover" />
                  </button>
                ))}
            </div>
          </div>

          {/* Step 3: Design + Keyframe Controls */}
          <div className="space-y-3 border-t border-white/8 pt-4">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-white">3. Colors, Duration &amp; Keyframes</p>
              <span className="inline-flex items-center gap-1 text-[11px] text-white/50">
                <SlidersHorizontal className="h-3 w-3" />
                {advancedMode ? 'Keyframe Timeline' : 'Quick Customize'}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <label className="flex items-center justify-between rounded-lg border border-white/10 bg-[#101114] px-2.5 py-1.5 text-xs text-white/75">
                <span>Accent</span>
                <input
                  type="color"
                  value={accentColor}
                  onChange={(e) => setAccentColor(e.target.value)}
                  className="h-5 w-7 cursor-pointer bg-transparent"
                />
              </label>
              <label className="flex items-center justify-between rounded-lg border border-white/10 bg-[#101114] px-2.5 py-1.5 text-xs text-white/75">
                <span>Text</span>
                <input
                  type="color"
                  value={primaryColor}
                  onChange={(e) => setPrimaryColor(e.target.value)}
                  className="h-5 w-7 cursor-pointer bg-transparent"
                />
              </label>
              <select
                aria-label="Motion aspect ratio"
                value={aspectRatio}
                onChange={(e) => setAspectRatio(e.target.value as AspectRatioOption)}
                className="rounded-lg border border-white/12 bg-[#101114] px-2.5 py-1.5 text-xs text-white"
              >
                <option value="16:9">16:9 Landscape</option>
                <option value="9:16">9:16 Vertical</option>
                <option value="1:1">1:1 Square</option>
              </select>
              <select
                aria-label="Motion duration"
                value={durationSec}
                onChange={(e) => setDurationSec(Number(e.target.value))}
                className="rounded-lg border border-white/12 bg-[#101114] px-2.5 py-1.5 text-xs text-white"
              >
                <option value={3}>3s Stinger</option>
                <option value={5}>5s Standard</option>
                <option value={8}>8s Outro</option>
              </select>
            </div>

            {/* Keyframe Timeline Editor */}
            {advancedMode && (
              <div
                data-testid="motion-keyframe-panel"
                className="rounded-xl border border-white/10 bg-[#101114] p-3.5 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold text-white">Animation Keyframes</span>
                  <div className="inline-flex rounded-lg border border-white/12 bg-[#17181C] p-0.5 text-[11px]">
                    {(
                      [
                        { id: 'start', label: 'Start (0%)', time: 0 },
                        { id: 'mid', label: 'Hold (50%)', time: durationSec * 0.5 },
                        { id: 'end', label: 'Exit (100%)', time: durationSec * 0.96 },
                      ] as const
                    ).map((k) => (
                      <button
                        key={k.id}
                        type="button"
                        onClick={() => {
                          setActiveKeyframeTab(k.id);
                          setIsPlaying(false);
                          setCurrentTimeSec(k.time);
                        }}
                        className={`rounded-md px-2.5 py-1 font-medium cursor-pointer ${
                          activeKeyframeTab === k.id ? 'bg-[#7C3AED] text-white' : 'text-white/65'
                        }`}
                      >
                        {k.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
                  <div>
                    <span className="block text-[10px] text-white/60">Pos X ({activePose.xPct}%)</span>
                    <input
                      type="range"
                      min={-45}
                      max={45}
                      value={activePose.xPct}
                      onChange={(e) => updateActivePose({ xPct: Number(e.target.value) })}
                      className="techman-range w-full"
                    />
                  </div>
                  <div>
                    <span className="block text-[10px] text-white/60">Pos Y ({activePose.yPct}%)</span>
                    <input
                      type="range"
                      min={-40}
                      max={40}
                      value={activePose.yPct}
                      onChange={(e) => updateActivePose({ yPct: Number(e.target.value) })}
                      className="techman-range w-full"
                    />
                  </div>
                  <div>
                    <span className="block text-[10px] text-white/60">Scale ({activePose.scalePct}%)</span>
                    <input
                      type="range"
                      min={40}
                      max={160}
                      value={activePose.scalePct}
                      onChange={(e) => updateActivePose({ scalePct: Number(e.target.value) })}
                      className="techman-range w-full"
                    />
                  </div>
                  <div>
                    <span className="block text-[10px] text-white/60">Rotate ({activePose.rotationDeg}°)</span>
                    <input
                      type="range"
                      min={-30}
                      max={30}
                      value={activePose.rotationDeg}
                      onChange={(e) => updateActivePose({ rotationDeg: Number(e.target.value) })}
                      className="techman-range w-full"
                    />
                  </div>
                  <div>
                    <span className="block text-[10px] text-white/60">Opacity ({activePose.opacityPct}%)</span>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={activePose.opacityPct}
                      onChange={(e) => updateActivePose({ opacityPct: Number(e.target.value) })}
                      className="techman-range w-full"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* Reusable Presets Saver */}
            <div className="space-y-2 border-t border-white/8 pt-3">
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={presetNameDraft}
                  onChange={(e) => setPresetNameDraft(e.target.value)}
                  placeholder="Preset name to save..."
                  className="flex-1 rounded-lg border border-white/12 bg-[#101114] px-2.5 py-1.5 text-xs text-white"
                />
                <button
                  type="button"
                  data-testid="motion-save-preset-btn"
                  onClick={handleSaveReusablePreset}
                  className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/8 px-3 py-1.5 text-xs font-medium text-white hover:bg-white/14 cursor-pointer shrink-0"
                >
                  <BookmarkPlus className="h-3.5 w-3.5 text-[#A78BFA]" />
                  <span>Save Reusable Preset</span>
                </button>
              </div>
              {savedPresets.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {savedPresets.map((preset) => (
                    <div
                      key={preset.id}
                      className="inline-flex items-center gap-1 rounded-lg border border-white/12 bg-[#101114] pl-2.5 pr-1 py-1 text-[11px]"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setTemplateKind(preset.templateKind);
                          setAccentColor(preset.accentColor);
                          setPrimaryColor(preset.primaryColor);
                          setBgColor(preset.bgColor);
                          setDurationSec(preset.durationSec);
                          setKfStart(preset.kfStart);
                          setKfMid(preset.kfMid);
                          setKfEnd(preset.kfEnd);
                          setStatusMessage(`Applied preset "${preset.name}".`);
                        }}
                        className="text-white/85 hover:text-white cursor-pointer"
                      >
                        {preset.name}
                      </button>
                      <button
                        type="button"
                        aria-label={`Delete preset ${preset.name}`}
                        onClick={() => setSavedPresets((prev) => prev.filter((p) => p.id !== preset.id))}
                        className="rounded p-0.5 text-white/45 hover:text-red-400 cursor-pointer"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </section>

        {/* Right: Preview Stage & Export */}
        <section className="techman-surface rounded-2xl p-5 xl:col-span-6 space-y-4">
          <div className="flex items-center justify-between border-b border-white/8 pb-3">
            <div className="flex items-center gap-2">
              <Shapes className="h-4 w-4 text-[#A78BFA]" />
              <h2 className="text-sm font-semibold text-white">4. Live Motion Graphics Stage</h2>
            </div>
            <span className="font-mono text-xs text-white/55 tabular-nums">
              {formatTimecodeDisplay(currentTimeSec)} / {formatTimecodeDisplay(durationSec)}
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
              aria-label="Reset animation"
              className="inline-flex min-h-[38px] items-center gap-1 rounded-lg border border-white/12 bg-white/5 px-3 py-1.5 text-xs text-white/80 hover:bg-white/10 cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Reset</span>
            </button>
            <input
              type="range"
              min={0}
              max={durationSec}
              step={0.05}
              value={Math.min(durationSec, currentTimeSec)}
              onChange={(e) => {
                setIsPlaying(false);
                setCurrentTimeSec(Number(e.target.value));
              }}
              aria-label="Motion timeline scrubber"
              className="techman-range flex-1 min-w-[100px]"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/8 pt-3">
            <button
              type="button"
              onClick={() => {
                const canvas = canvasRef.current;
                if (!canvas) return;
                const link = document.createElement('a');
                link.href = canvas.toDataURL('image/png');
                link.download = `${projectTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.png`;
                link.click();
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 bg-white/5 px-3 py-1.5 text-xs font-medium text-white hover:bg-white/10 cursor-pointer"
            >
              <ImageIcon className="h-3.5 w-3.5" />
              <span>Export PNG Frame</span>
            </button>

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
    </div>
  );
}
