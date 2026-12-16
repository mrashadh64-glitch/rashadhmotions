import { useEffect, useMemo, useRef, useState } from 'react';
import { Download, Loader2, Music, Plus, Scissors, Trash2, Type } from 'lucide-react';
import { downloadTextFile, subtitlesToSrt } from '../storage';
import type {
  EditorEffect,
  EditorOverlay,
  EditorTransition,
  ExperienceMode,
  GenerationJobRecord,
  MediaAssetItem,
  ScriptScene,
  ServerIntegrationSnapshot,
  StudioProject,
  SubtitleCue,
  VideoQualityOption,
} from '../types';
import { drawStudioFrame, MotionCanvasStage } from './MotionCanvasStage';

interface VideoEditorViewProps {
  project: StudioProject;
  serverSnapshot: ServerIntegrationSnapshot;
  mediaLibrary?: MediaAssetItem[];
  experienceMode?: ExperienceMode;
  isUnlimitedPlan?: boolean;
  maxExportResolution?: VideoQualityOption;
  onCheckExportQuota?: () => boolean;
  onUpdateProject: (project: StudioProject) => void;
  onLogJob: (job: GenerationJobRecord) => void;
}

const TRANSITIONS: EditorTransition[] = ['Cut', 'Crossfade', 'Slide Left', 'Whip Pan', 'Zoom Reveal'];
const EFFECTS: EditorEffect[] = ['None', 'Cinema Letterbox', 'Film Grain', 'Vignette', 'Warm Grade', 'Cool Noir'];
const MUSIC_BEDS = ['Cinematic Pulse', 'Dark Tension', 'Soft Corporate', 'Emotional Piano', 'None'];

const RES_RANK: Record<VideoQualityOption, number> = { '720p': 1, '1080p': 2, '4k': 3 };

export function VideoEditorView({
  project,
  serverSnapshot,
  mediaLibrary = [],
  experienceMode = 'beginner',
  isUnlimitedPlan = false,
  maxExportResolution = '4k',
  onCheckExportQuota,
  onUpdateProject,
  onLogJob,
}: VideoEditorViewProps) {
  const [selectedSceneId, setSelectedSceneId] = useState<string>(project.scenes[0]?.id ?? '');
  const [currentTimeSec, setCurrentTimeSec] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [exportResolution, setExportResolution] = useState<VideoQualityOption>(
    maxExportResolution === '720p' ? '720p' : '1080p'
  );
  const [addWatermark, setAddWatermark] = useState<boolean>(!isUnlimitedPlan);
  const [isExporting, setIsExporting] = useState(false);
  const [exportProgressPct, setExportProgressPct] = useState(0);
  const [exportStatus, setExportStatus] = useState<string | null>(null);
  const voiceAudioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    setAddWatermark(!isUnlimitedPlan);
  }, [isUnlimitedPlan]);

  useEffect(() => {
    if (RES_RANK[exportResolution] > RES_RANK[maxExportResolution]) {
      setExportResolution(maxExportResolution);
    }
  }, [maxExportResolution, exportResolution]);

  const totalDurationSec = useMemo(
    () =>
      Math.max(
        1,
        project.scenes.reduce((sum, sc) => {
          const clipLen = Math.max(0.5, (sc.trimEndSec || sc.durationSec) - (sc.trimStartSec || 0));
          return sum + clipLen;
        }, 0)
      ),
    [project.scenes]
  );

  const selectedScene = project.scenes.find((s) => s.id === selectedSceneId) ?? project.scenes[0];

  // Sync voice audio speed, scrubbing, and playback state
  useEffect(() => {
    const audio = voiceAudioRef.current;
    if (!audio) return;
    audio.playbackRate = Math.max(0.5, Math.min(2.0, project.voiceSpeed || 1));
    if (isPlaying) {
      if (Math.abs(audio.currentTime - currentTimeSec) > 0.35) {
        audio.currentTime = Math.min(audio.duration || currentTimeSec, currentTimeSec);
      }
      if (audio.paused) {
        void audio.play().catch(() => {});
      }
    } else {
      audio.pause();
      if (Math.abs(audio.currentTime - currentTimeSec) > 0.25) {
        audio.currentTime = Math.min(audio.duration || currentTimeSec, currentTimeSec);
      }
    }
  }, [isPlaying, currentTimeSec, project.voiceSpeed]);

  const updateScene = (sceneId: string, patch: Partial<ScriptScene>) => {
    const nextScenes = project.scenes.map((s) => (s.id === sceneId ? { ...s, ...patch } : s));
    const total = nextScenes.reduce(
      (sum, sc) => sum + Math.max(0.5, (sc.trimEndSec || sc.durationSec) - (sc.trimStartSec || 0)),
      0
    );
    onUpdateProject({
      ...project,
      durationSec: Number(total.toFixed(1)),
      scenes: nextScenes,
      updatedAt: new Date().toISOString(),
    });
  };

  const splitSelectedScene = () => {
    if (!selectedScene) return;
    const clipStart = selectedScene.trimStartSec || 0;
    const clipEnd = selectedScene.trimEndSec || selectedScene.durationSec;
    const clipLen = Math.max(0.5, clipEnd - clipStart);
    if (clipLen < 1.2) {
      setExportStatus('Clip is too short to split (minimum 1.2s required).');
      return;
    }

    // Compute offset of playhead inside selected scene or fall back to midpoint
    let acc = 0;
    let sceneOffset = clipLen / 2;
    for (const sc of project.scenes) {
      const len = Math.max(0.5, (sc.trimEndSec || sc.durationSec) - (sc.trimStartSec || 0));
      if (sc.id === selectedScene.id) {
        if (currentTimeSec > acc + 0.5 && currentTimeSec < acc + len - 0.5) {
          sceneOffset = currentTimeSec - acc;
        }
        break;
      }
      acc += len;
    }

    const splitPoint = Number((clipStart + sceneOffset).toFixed(1));
    const partA: ScriptScene = {
      ...selectedScene,
      trimEndSec: splitPoint,
      durationSec: Number((splitPoint - clipStart).toFixed(1)),
    };
    const partB: ScriptScene = {
      ...selectedScene,
      id: `${selectedScene.id}-b-${Date.now().toString(36)}`,
      title: `${selectedScene.title} (Part B)`,
      trimStartSec: 0,
      trimEndSec: Number((clipEnd - splitPoint).toFixed(1)),
      durationSec: Number((clipEnd - splitPoint).toFixed(1)),
    };

    const nextScenes: ScriptScene[] = [];
    for (const sc of project.scenes) {
      if (sc.id === selectedScene.id) {
        nextScenes.push(partA, partB);
      } else {
        nextScenes.push(sc);
      }
    }
    const reindexed = nextScenes.map((sc, i) => ({ ...sc, index: i + 1 }));
    onUpdateProject({
      ...project,
      scenes: reindexed,
      updatedAt: new Date().toISOString(),
    });
    setSelectedSceneId(partB.id);
    setExportStatus(`Split "${selectedScene.title}" into two editable clips.`);
  };

  const addOverlay = () => {
    const ov: EditorOverlay = {
      id: `ov-${Date.now()}`,
      text: 'NEW TEXT OVERLAY',
      startSec: Number(currentTimeSec.toFixed(1)),
      endSec: Number(Math.min(totalDurationSec, currentTimeSec + 3).toFixed(1)),
      position: 'top',
      color: '#FFFFFF',
      fontSizePx: 22,
    };
    onUpdateProject({
      ...project,
      overlays: [...project.overlays, ov],
      updatedAt: new Date().toISOString(),
    });
  };

  const updateOverlay = (id: string, patch: Partial<EditorOverlay>) => {
    onUpdateProject({
      ...project,
      overlays: project.overlays.map((o) => (o.id === id ? { ...o, ...patch } : o)),
      updatedAt: new Date().toISOString(),
    });
  };

  const removeOverlay = (id: string) => {
    onUpdateProject({
      ...project,
      overlays: project.overlays.filter((o) => o.id !== id),
      updatedAt: new Date().toISOString(),
    });
  };

  const updateSubtitle = (id: string, text: string) => {
    const nextSubs: SubtitleCue[] = project.subtitles.map((c) => (c.id === id ? { ...c, text } : c));
    onUpdateProject({
      ...project,
      subtitles: nextSubs,
      updatedAt: new Date().toISOString(),
    });
  };

  const handleRealRenderExport = async (preferMp4: boolean) => {
    if (RES_RANK[exportResolution] > RES_RANK[maxExportResolution]) {
      setExportStatus(
        `${exportResolution.toUpperCase()} export requires an upgraded plan (Business Plan for 4K UHD, Starter+ for 1080p). Visit Account & Billing to upgrade.`
      );
      return;
    }
    if (onCheckExportQuota && !onCheckExportQuota()) return;
    setIsExporting(true);
    setExportProgressPct(10);
    setExportStatus(`Rendering ${exportResolution.toUpperCase()} timeline frames in browser canvas…`);

    try {
      const dims = (() => {
        if (exportResolution === '4k') {
          if (project.aspectRatio === '9:16') return { width: 2160, height: 3840 };
          if (project.aspectRatio === '1:1') return { width: 2160, height: 2160 };
          return { width: 3840, height: 2160 };
        }
        if (exportResolution === '1080p') {
          if (project.aspectRatio === '9:16') return { width: 1080, height: 1920 };
          if (project.aspectRatio === '1:1') return { width: 1080, height: 1080 };
          return { width: 1920, height: 1080 };
        }
        if (project.aspectRatio === '9:16') return { width: 720, height: 1280 };
        if (project.aspectRatio === '1:1') return { width: 720, height: 720 };
        return { width: 1280, height: 720 };
      })();
      const { width, height } = dims;
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas 2D context unavailable.');

      const imageMap = new Map<string, HTMLImageElement>();
      const urlsToLoad = Array.from(
        new Set(
          project.scenes
            .flatMap((sc) => [sc.mediaUrl, sc.pipMediaUrl])
            .filter((u): u is string => Boolean(u))
        )
      );
      await Promise.all(
        urlsToLoad.map(
          (url) =>
            new Promise<void>((resolve) => {
              const img = new Image();
              img.crossOrigin = 'anonymous';
              img.onload = () => {
                imageMap.set(url, img);
                resolve();
              };
              img.onerror = () => resolve();
              img.src = url;
            })
        )
      );

      const stream = canvas.captureStream(25);
      const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
        ? 'video/webm;codecs=vp9'
        : 'video/webm';
      const recorder = new MediaRecorder(stream, {
        mimeType,
        videoBitsPerSecond: exportResolution === '4k' ? 12_000_000 : exportResolution === '1080p' ? 6_000_000 : 4_000_000,
      });
      const chunks: Blob[] = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunks.push(ev.data);
      };

      const renderDuration = Math.min(20, Math.max(2, totalDurationSec));
      const fps = 25;
      const totalFrames = Math.round(renderDuration * fps);

      recorder.start();
      for (let f = 0; f <= totalFrames; f += 1) {
        const t = (f / totalFrames) * renderDuration;
        drawStudioFrame({
          ctx,
          width,
          height,
          timeSec: t,
          durationSec: renderDuration,
          imageMap,
          fallbackImageUrl: project.thumbnailUrl,
          cameraMovement: 'Slow Push In',
          mood: project.mood,
          effect: project.scenes[0]?.effect ?? 'Vignette',
          scenes: project.scenes,
          subtitles: project.subtitles,
          overlays: project.overlays,
          watermarkText: addWatermark ? 'TECHMAN PRO STUDIO · FREE' : undefined,
        });
        if (f % 10 === 0) {
          setExportProgressPct(15 + Math.round((f / totalFrames) * 65));
        }
        await new Promise((r) => setTimeout(r, 1000 / fps));
      }

      const webmBlob = await new Promise<Blob>((resolve) => {
        recorder.onstop = () => resolve(new Blob(chunks, { type: 'video/webm' }));
        recorder.stop();
      });

      let finalUrl = '';
      let downloadExt = 'webm';

      if (preferMp4 && serverSnapshot.ffmpegAvailable) {
        setExportProgressPct(88);
        setExportStatus('Transcoding WebM render to H.264 MP4 via server FFmpeg…');
        const mp4Resp = await fetch('/api/export/mp4?fps=30', {
          method: 'POST',
          headers: { 'Content-Type': 'video/webm' },
          body: webmBlob,
        });
        if (mp4Resp.ok) {
          const mp4Blob = await mp4Resp.blob();
          finalUrl = URL.createObjectURL(mp4Blob);
          downloadExt = 'mp4';
        }
      }

      if (!finalUrl) {
        finalUrl = URL.createObjectURL(webmBlob);
      }

      const link = document.createElement('a');
      link.href = finalUrl;
      link.download = `${project.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.${downloadExt}`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

      setExportProgressPct(100);
      setExportStatus(`Export complete (${exportResolution.toUpperCase()} .${downloadExt.toUpperCase()})!`);
      onLogJob({
        id: `job-${Date.now()}`,
        kind: 'export',
        title: `${project.name} (${exportResolution.toUpperCase()} .${downloadExt})`,
        model: `Canvas 2D · ${exportResolution.toUpperCase()} + ${downloadExt.toUpperCase()}`,
        status: 'completed',
        isDemo: false,
        aspectRatio: project.aspectRatio,
        durationSec: renderDuration,
        createdAt: new Date().toISOString(),
        outputUrl: finalUrl,
      });
    } catch (err) {
      setExportStatus(err instanceof Error ? err.message : 'Export failed.');
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold text-[#A78BFA]">Post-Production Timeline</p>
          <h1 className="text-2xl font-bold text-white">AI Video Editor</h1>
          <p className="text-sm text-white/60">
            Edit multi-track video scenes, trim durations, customize transitions, overlays, effects, audio ducking, and subtitles.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Export Resolution"
            data-testid="video-export-res-select"
            value={exportResolution}
            onChange={(e) => setExportResolution(e.target.value as VideoQualityOption)}
            className="min-h-[40px] rounded-lg border border-white/12 bg-[#0B0C12] px-3 py-2 text-xs font-semibold text-white"
          >
            <option value="720p">720p HD</option>
            <option value="1080p" disabled={RES_RANK['1080p'] > RES_RANK[maxExportResolution]}>
              1080p Full HD {RES_RANK['1080p'] > RES_RANK[maxExportResolution] ? '(Starter+)' : ''}
            </option>
            <option value="4k" disabled={RES_RANK['4k'] > RES_RANK[maxExportResolution]}>
              4K UHD {RES_RANK['4k'] > RES_RANK[maxExportResolution] ? '(Business)' : ''}
            </option>
          </select>
          <label className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-white/12 bg-[#0B0C12] px-3 py-2 text-xs text-white/80 cursor-pointer">
            <input
              type="checkbox"
              checked={addWatermark}
              onChange={(e) => setAddWatermark(e.target.checked)}
              className="accent-[#3B82F6]"
            />
            <span>Watermark</span>
          </label>
          <button
            type="button"
            disabled={isExporting}
            onClick={() => void handleRealRenderExport(true)}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-[#3B82F6] px-4 py-2 text-xs font-semibold text-white hover:bg-[#2563EB] disabled:opacity-60 cursor-pointer"
          >
            {isExporting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
            <span>{serverSnapshot.ffmpegAvailable ? `Export ${exportResolution.toUpperCase()} MP4` : `Export ${exportResolution.toUpperCase()} WebM`}</span>
          </button>
          <button
            type="button"
            onClick={() => downloadTextFile(`${project.name}.srt`, subtitlesToSrt(project.subtitles))}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-white/12 bg-white/6 px-3.5 py-2 text-xs font-medium text-white hover:bg-white/12 cursor-pointer"
          >
            <span>Download .SRT</span>
          </button>
        </div>
      </div>

      {project.voiceAudioUrl && <audio ref={voiceAudioRef} src={project.voiceAudioUrl} className="hidden" />}

      {exportStatus && (
        <div className="rounded-xl border border-[#7C3AED]/35 bg-[#7C3AED]/10 p-3 text-xs text-white flex items-center justify-between gap-4">
          <span>{exportStatus}</span>
          {isExporting && <span className="font-mono tabular-nums">{exportProgressPct}%</span>}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Stage Monitor */}
        <section className="techman-surface rounded-2xl p-5 xl:col-span-6">
          <MotionCanvasStage
            aspectRatio={project.aspectRatio}
            durationSec={totalDurationSec}
            scenes={project.scenes}
            subtitles={project.subtitles}
            overlays={project.overlays}
            mood={project.mood}
            currentTimeSec={currentTimeSec}
            onTimeUpdate={setCurrentTimeSec}
            externalPlaying={isPlaying}
            onTogglePlaying={setIsPlaying}
            isDemoPreview={false}
            previewBadgeLabel={`Editor composition · ${project.name}`}
          />
        </section>

        {/* Clip & Effects Inspector */}
        <section className="techman-glass rounded-2xl p-5 xl:col-span-6 space-y-5">
          <div className="flex items-center justify-between border-b border-white/8 pb-3">
            <h2 className="text-sm font-semibold text-white">
              Scene Inspector · {selectedScene?.title || 'No clip'}
            </h2>
            <span className="font-mono text-xs text-white/50 tabular-nums">
              {project.scenes.length} clips · {totalDurationSec.toFixed(1)}s
            </span>
          </div>

          {selectedScene && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="block text-xs text-white/70">Transition In</label>
                  <select
                    value={selectedScene.transition}
                    onChange={(e) => updateScene(selectedScene.id, { transition: e.target.value as EditorTransition })}
                    className="w-full rounded-lg border border-white/12 bg-[#101114] px-3 py-2 text-xs text-white"
                  >
                    {TRANSITIONS.map((tr) => (
                      <option key={tr} value={tr}>
                        {tr}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="block text-xs text-white/70">Visual Effect</label>
                  <select
                    value={selectedScene.effect}
                    onChange={(e) => updateScene(selectedScene.id, { effect: e.target.value as EditorEffect })}
                    className="w-full rounded-lg border border-white/12 bg-[#101114] px-3 py-2 text-xs text-white"
                  >
                    {EFFECTS.map((ef) => (
                      <option key={ef} value={ef}>
                        {ef}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Scene Trimming */}
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="text-white/70">Trim Start</span>
                    <span className="font-mono tabular-nums text-white">{(selectedScene.trimStartSec || 0).toFixed(1)}s</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={Math.max(0.5, (selectedScene.trimEndSec || selectedScene.durationSec) - 0.5)}
                    step={0.5}
                    value={selectedScene.trimStartSec || 0}
                    onChange={(e) => updateScene(selectedScene.id, { trimStartSec: Number(e.target.value) })}
                    className="techman-range w-full"
                  />
                </div>
                <div className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="text-white/70">Trim End</span>
                    <span className="font-mono tabular-nums text-white">
                      {(selectedScene.trimEndSec || selectedScene.durationSec).toFixed(1)}s
                    </span>
                  </div>
                  <input
                    type="range"
                    min={Math.max(1, (selectedScene.trimStartSec || 0) + 0.5)}
                    max={Math.max(10, selectedScene.durationSec + 4)}
                    step={0.5}
                    value={selectedScene.trimEndSec || selectedScene.durationSec}
                    onChange={(e) => updateScene(selectedScene.id, { trimEndSec: Number(e.target.value) })}
                    className="techman-range w-full"
                  />
                </div>
              </div>

              {/* Speed & Crop/Zoom Controls */}
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="text-white/70">Clip Speed</span>
                    <span className="font-mono tabular-nums text-white">{(selectedScene.speed ?? 1).toFixed(2)}x</span>
                  </div>
                  <input
                    type="range"
                    min={0.5}
                    max={2}
                    step={0.25}
                    value={selectedScene.speed ?? 1}
                    onChange={(e) => updateScene(selectedScene.id, { speed: Number(e.target.value) })}
                    className="techman-range w-full"
                  />
                </div>
                <div className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="text-white/70">Start Zoom</span>
                    <span className="font-mono tabular-nums text-white">{selectedScene.zoomPct ?? 100}%</span>
                  </div>
                  <input
                    type="range"
                    min={100}
                    max={180}
                    step={5}
                    value={selectedScene.zoomPct ?? 100}
                    onChange={(e) => updateScene(selectedScene.id, { zoomPct: Number(e.target.value) })}
                    className="techman-range w-full"
                  />
                </div>
              </div>

              {/* Color Grading + Keyframe Interpolation + V2 PiP Overlay */}
              <div className="space-y-3 rounded-xl border border-white/10 bg-[#101114] p-3.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-white">
                    Color Grading, Keyframes &amp; V2 PiP Overlay
                  </span>
                  <span className="text-[11px] text-white/50">
                    {experienceMode === 'advanced' ? 'Full controls active' : 'Pro visual grading'}
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-2.5">
                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px]">
                      <span className="text-white/65">Bright</span>
                      <span className="font-mono text-white">{selectedScene.brightnessPct ?? 100}%</span>
                    </div>
                    <input
                      type="range"
                      data-testid="video-brightness-slider"
                      min={50}
                      max={160}
                      step={5}
                      value={selectedScene.brightnessPct ?? 100}
                      onChange={(e) => updateScene(selectedScene.id, { brightnessPct: Number(e.target.value) })}
                      className="techman-range w-full"
                    />
                  </div>
                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px]">
                      <span className="text-white/65">Contrast</span>
                      <span className="font-mono text-white">{selectedScene.contrastPct ?? 100}%</span>
                    </div>
                    <input
                      type="range"
                      min={50}
                      max={160}
                      step={5}
                      value={selectedScene.contrastPct ?? 100}
                      onChange={(e) => updateScene(selectedScene.id, { contrastPct: Number(e.target.value) })}
                      className="techman-range w-full"
                    />
                  </div>
                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px]">
                      <span className="text-white/65">Saturate</span>
                      <span className="font-mono text-white">{selectedScene.saturatePct ?? 100}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={180}
                      step={5}
                      value={selectedScene.saturatePct ?? 100}
                      onChange={(e) => updateScene(selectedScene.id, { saturatePct: Number(e.target.value) })}
                      className="techman-range w-full"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px]">
                      <span className="text-white/65">Keyframe End Zoom</span>
                      <span className="font-mono text-white">{selectedScene.keyframeEndZoomPct ?? selectedScene.zoomPct ?? 100}%</span>
                    </div>
                    <input
                      type="range"
                      min={100}
                      max={160}
                      step={5}
                      value={selectedScene.keyframeEndZoomPct ?? selectedScene.zoomPct ?? 100}
                      onChange={(e) => updateScene(selectedScene.id, { keyframeEndZoomPct: Number(e.target.value) })}
                      className="techman-range w-full"
                    />
                  </div>
                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px]">
                      <span className="text-white/65">Keyframe End Opacity</span>
                      <span className="font-mono text-white">{selectedScene.keyframeEndOpacityPct ?? 100}%</span>
                    </div>
                    <input
                      type="range"
                      min={20}
                      max={100}
                      step={5}
                      value={selectedScene.keyframeEndOpacityPct ?? 100}
                      onChange={(e) => updateScene(selectedScene.id, { keyframeEndOpacityPct: Number(e.target.value) })}
                      className="techman-range w-full"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <div className="space-y-1">
                    <label className="block text-[11px] text-white/65">V2 Picture-in-Picture Overlay</label>
                    <select
                      data-testid="video-pip-select"
                      value={selectedScene.pipMediaUrl ?? ''}
                      onChange={(e) =>
                        updateScene(selectedScene.id, { pipMediaUrl: e.target.value || undefined })
                      }
                      className="w-full rounded-lg border border-white/12 bg-[#17181C] px-2.5 py-1.5 text-xs text-white"
                    >
                      <option value="">None</option>
                      {mediaLibrary
                        .filter((m) => m.kind === 'image' && m.url)
                        .map((imgAsset) => (
                          <option key={imgAsset.id} value={imgAsset.url}>
                            {imgAsset.name}
                          </option>
                        ))}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px]">
                      <span className="text-white/65">V2 PiP Scale</span>
                      <span className="font-mono text-white">{selectedScene.pipScalePct ?? 26}%</span>
                    </div>
                    <input
                      type="range"
                      min={15}
                      max={45}
                      step={2}
                      value={selectedScene.pipScalePct ?? 26}
                      onChange={(e) => updateScene(selectedScene.id, { pipScalePct: Number(e.target.value) })}
                      className="techman-range w-full"
                    />
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={splitSelectedScene}
                  data-testid="video-split-clip-btn"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/8 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/15 cursor-pointer"
                >
                  <Scissors className="h-3.5 w-3.5 text-[#3B82F6]" />
                  Split Clip at Playhead
                </button>
                <span className="text-[11px] text-white/50">
                  Splits active clip into 2 timeline segments
                </span>
              </div>

              <div className="space-y-1">
                <label className="block text-xs text-white/70">Scene Title Overlay</label>
                <input
                  type="text"
                  value={selectedScene.overlayText || ''}
                  onChange={(e) => updateScene(selectedScene.id, { overlayText: e.target.value })}
                  className="w-full rounded-lg border border-white/12 bg-[#101114] px-3 py-2 text-xs text-white"
                />
              </div>

              <div className="space-y-2">
                <label className="block text-xs text-white/70">Background Music Layer &amp; Volume</label>
                <div className="flex items-center gap-3">
                  <select
                    value={project.musicTrack}
                    onChange={(e) => onUpdateProject({ ...project, musicTrack: e.target.value })}
                    className="flex-1 rounded-lg border border-white/12 bg-[#101114] px-3 py-2 text-xs text-white"
                  >
                    {MUSIC_BEDS.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                  <span className="font-mono text-xs text-white/65 tabular-nums w-12 text-right">
                    {project.musicVolumePct}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={2}
                  value={project.musicVolumePct}
                  onChange={(e) =>
                    onUpdateProject({ ...project, musicVolumePct: Number(e.target.value) })
                  }
                  aria-label="Background music volume"
                  className="techman-range w-full"
                />
              </div>
            </div>
          )}

          {/* Text Overlays Editor */}
          <div className="space-y-2 border-t border-white/8 pt-4">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-white">
                <Type className="h-3.5 w-3.5 text-[#3B82F6]" />
                <span>Text Overlays ({project.overlays.length})</span>
              </span>
              <button
                type="button"
                onClick={addOverlay}
                className="inline-flex items-center gap-1 rounded-lg border border-white/12 bg-white/6 px-2.5 py-1 text-xs text-white hover:bg-white/12 cursor-pointer"
              >
                <Plus className="h-3 w-3" />
                <span>Add Overlay</span>
              </button>
            </div>
            {project.overlays.map((ov) => (
              <div key={ov.id} className="flex items-center gap-2 rounded-lg border border-white/10 bg-[#101114] p-2">
                <input
                  type="text"
                  value={ov.text}
                  onChange={(e) => updateOverlay(ov.id, { text: e.target.value })}
                  className="min-w-0 flex-1 bg-transparent text-xs text-white focus:outline-none"
                />
                <select
                  value={ov.position}
                  onChange={(e) => updateOverlay(ov.id, { position: e.target.value as 'top' | 'center' | 'bottom' })}
                  className="rounded border border-white/10 bg-[#17181C] px-2 py-1 text-[11px] text-white"
                >
                  <option value="top">Top</option>
                  <option value="center">Center</option>
                  <option value="bottom">Bottom</option>
                </select>
                <button
                  type="button"
                  onClick={() => removeOverlay(ov.id)}
                  aria-label="Remove overlay"
                  className="p-1 text-white/50 hover:text-red-400 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Multi-Track Timeline Strip */}
      <section className="techman-surface rounded-2xl p-5 space-y-3">
        <div className="flex items-center justify-between text-xs">
          <span className="font-semibold text-white inline-flex items-center gap-2">
            <Scissors className="h-3.5 w-3.5 text-[#3B82F6]" />
            Multi-Track Timeline
          </span>
          <span className="font-mono text-white/55 tabular-nums">
            Playhead {currentTimeSec.toFixed(1)}s / {totalDurationSec.toFixed(1)}s
          </span>
        </div>

        {/* Video Track */}
        <div className="space-y-1.5">
          <p className="text-[11px] font-medium text-white/55">V1 · Video Clips</p>
          <div className="flex gap-2 overflow-x-auto pb-1 techman-scroll">
            {project.scenes.map((sc) => {
              const len = Math.max(0.5, (sc.trimEndSec || sc.durationSec) - (sc.trimStartSec || 0));
              const active = selectedScene?.id === sc.id;
              return (
                <button
                  key={sc.id}
                  type="button"
                  onClick={() => setSelectedSceneId(sc.id)}
                  style={{ minWidth: `${Math.max(120, Math.round(len * 36))}px` }}
                  className={`rounded-lg border p-2.5 text-left transition-colors cursor-pointer ${
                    active
                      ? 'border-[#3B82F6] bg-[#3B82F6]/18 text-white'
                      : 'border-white/10 bg-[#101114] text-white/75 hover:border-white/25'
                  }`}
                >
                  <p className="truncate text-xs font-semibold">
                    {sc.index}. {sc.title}
                  </p>
                  <p className="font-mono text-[10px] text-white/50 tabular-nums">
                    {len.toFixed(1)}s · {sc.transition}
                  </p>
                </button>
              );
            })}
          </div>
        </div>

        {/* V2 Picture-in-Picture Layer Track */}
        <div className="space-y-1.5">
          <p className="text-[11px] font-medium text-white/55">
            V2 · Picture-in-Picture Overlays ({project.scenes.filter((s) => Boolean(s.pipMediaUrl)).length} active)
          </p>
          <div className="flex gap-2 overflow-x-auto pb-1 techman-scroll">
            {project.scenes.map((sc) => (
              <button
                key={`v2-${sc.id}`}
                type="button"
                onClick={() => setSelectedSceneId(sc.id)}
                className={`min-w-[160px] rounded-lg border px-3 py-1.5 text-left text-[11px] cursor-pointer ${
                  sc.pipMediaUrl
                    ? 'border-[#7C3AED]/45 bg-[#7C3AED]/14 text-white'
                    : 'border-white/10 bg-[#101114] text-white/45'
                }`}
              >
                {sc.pipMediaUrl ? `PiP active (${sc.pipScalePct ?? 26}%)` : `Scene ${sc.index} · Empty V2`}
              </button>
            ))}
          </div>
        </div>

        {/* Subtitle Track */}
        <div className="space-y-1.5">
          <p className="text-[11px] font-medium text-white/55">T1 · Subtitles ({project.subtitles.length})</p>
          <div className="flex gap-2 overflow-x-auto pb-1 techman-scroll">
            {project.subtitles.map((cue) => (
              <div
                key={cue.id}
                className="min-w-[200px] rounded-lg border border-[#7C3AED]/30 bg-[#7C3AED]/10 p-2"
              >
                <p className="font-mono text-[10px] text-[#A78BFA] tabular-nums">
                  {cue.startSec.toFixed(1)}s → {cue.endSec.toFixed(1)}s
                </p>
                <input
                  type="text"
                  value={cue.text}
                  onChange={(e) => updateSubtitle(cue.id, e.target.value)}
                  className="mt-1 w-full bg-transparent text-xs text-white focus:outline-none"
                />
              </div>
            ))}
          </div>
        </div>

        {/* Audio Layers */}
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <div className="flex items-center justify-between rounded-lg border border-white/10 bg-[#101114] px-3 py-2 text-xs">
            <span className="text-white/75">A1 · Voiceover ({project.voiceLanguage})</span>
            <span className="font-mono text-white/55">
              {project.voiceAudioUrl ? 'Audio attached' : 'Demo / Pending VO'}
            </span>
          </div>
          <div className="flex items-center justify-between rounded-lg border border-white/10 bg-[#101114] px-3 py-2 text-xs">
            <span className="inline-flex items-center gap-1.5 text-white/75">
              <Music className="h-3.5 w-3.5 text-[#A78BFA]" />
              A2 · {project.musicTrack}
            </span>
            <span className="font-mono text-white/55 tabular-nums">{project.musicVolumePct}% mix</span>
          </div>
        </div>
      </section>
    </div>
  );
}
