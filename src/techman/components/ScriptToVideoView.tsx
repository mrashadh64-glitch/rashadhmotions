import { useMemo, useState } from 'react';
import {
  Check,
  ChevronRight,
  Download,
  FolderPlus,
  Loader2,
  Plus,
  Scissors,
  Trash2,
  Wand2,
} from 'lucide-react';
import { STUDIO_MEDIA_ASSETS } from '../data';
import { downloadTextFile, subtitlesToSrt } from '../storage';
import type {
  AspectRatioOption,
  GenerationJobRecord,
  ScriptScene,
  StudioProject,
  SubtitleCue,
  VoiceGender,
  VoiceLanguage,
} from '../types';
import { MotionCanvasStage } from './MotionCanvasStage';

interface ScriptToVideoViewProps {
  activeProject: StudioProject;
  geminiConfigured: boolean;
  onUpdateProject: (project: StudioProject) => void;
  onSaveAsProject: (project: StudioProject) => void;
  onSendToEditor: (project: StudioProject) => void;
  onLogJob: (job: GenerationJobRecord) => void;
}

const PIPELINE_STEPS = [
  'Script',
  'Scene Breakdown',
  'Visual Prompts',
  'Video Clips',
  'Voiceover',
  'Subtitles',
  'Final Video',
] as const;

const MUSIC_OPTIONS = [
  'Cinematic Pulse',
  'Dark Tension',
  'Soft Corporate',
  'Emotional Piano',
  'Upbeat Tech',
  'None',
];

export function ScriptToVideoView({
  activeProject,
  geminiConfigured,
  onUpdateProject,
  onSaveAsProject,
  onSendToEditor,
  onLogJob,
}: ScriptToVideoViewProps) {
  const [activeStepIdx, setActiveStepIdx] = useState<number>(0);
  const [scriptText, setScriptText] = useState<string>(() =>
    activeProject.scenes.map((s) => s.narration).join('\n')
  );
  const [scenes, setScenes] = useState<ScriptScene[]>(activeProject.scenes);
  const [selectedSceneId, setSelectedSceneId] = useState<string>(activeProject.scenes[0]?.id ?? '');
  const [voiceLanguage, setVoiceLanguage] = useState<VoiceLanguage>(activeProject.voiceLanguage);
  const [voiceGender, setVoiceGender] = useState<VoiceGender>(activeProject.voiceGender);
  const [musicTrack, setMusicTrack] = useState<string>(activeProject.musicTrack);
  const [aspectRatio, setAspectRatio] = useState<AspectRatioOption>(activeProject.aspectRatio);
  const [exportResolution, setExportResolution] = useState<'1080p' | '720p' | '4k'>('1080p');
  const [exportFps, setExportFps] = useState<24 | 30 | 60>(30);
  const [isDraftingAi, setIsDraftingAi] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const totalDurationSec = useMemo(
    () => scenes.reduce((sum, s) => sum + Math.max(1, s.durationSec), 0),
    [scenes]
  );

  const generatedSubtitles: SubtitleCue[] = useMemo(() => {
    let cursor = 0;
    return scenes.map((sc, i) => {
      const start = Number(cursor.toFixed(2));
      const end = Number((cursor + sc.durationSec).toFixed(2));
      cursor = end;
      return {
        id: `sub-${i + 1}`,
        startSec: start,
        endSec: end,
        text: sc.narration,
      };
    });
  }, [scenes]);

  const selectedScene = scenes.find((s) => s.id === selectedSceneId) ?? scenes[0];

  const syncIntoProject = (nextScenes: ScriptScene[], nextAspect = aspectRatio): StudioProject => {
    const duration = nextScenes.reduce((acc, s) => acc + Math.max(1, s.durationSec), 0);
    let cursor = 0;
    const subs: SubtitleCue[] = nextScenes.map((sc, idx) => {
      const startSec = Number(cursor.toFixed(2));
      const endSec = Number((cursor + sc.durationSec).toFixed(2));
      cursor = endSec;
      return { id: `sub-${idx + 1}`, startSec, endSec, text: sc.narration };
    });

    const updated: StudioProject = {
      ...activeProject,
      aspectRatio: nextAspect,
      durationSec: duration,
      scenes: nextScenes,
      subtitles: subs,
      voiceLanguage,
      voiceGender,
      musicTrack,
      updatedAt: new Date().toISOString(),
    };
    onUpdateProject(updated);
    return updated;
  };

  const handleAutoBreakdown = () => {
    const lines = scriptText
      .split(/\n+/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length === 0) return;

    const starterImages = [
      STUDIO_MEDIA_ASSETS.heroBackdrop,
      STUDIO_MEDIA_ASSETS.cyberWorkstation,
      STUDIO_MEDIA_ASSETS.avatarMale,
      STUDIO_MEDIA_ASSETS.avatarFemale,
    ];

    const built: ScriptScene[] = lines.map((line, idx) => ({
      id: `sc-auto-${Date.now()}-${idx}`,
      index: idx + 1,
      title: `Scene ${idx + 1}`,
      narration: line,
      visualPrompt: `Cinematic framing illustrating: ${line}`,
      imagePrompt: `High-contrast studio still frame depicting: ${line}`,
      videoPrompt: `Slow dolly camera motion over scene: ${line}`,
      durationSec: Math.max(3, Math.min(7, Math.ceil(line.split(/\s+/).length / 2.4))),
      trimStartSec: 0,
      trimEndSec: Math.max(3, Math.min(7, Math.ceil(line.split(/\s+/).length / 2.4))),
      transition: idx === 0 ? 'Cut' : 'Crossfade',
      effect: 'Cinema Letterbox',
      mediaUrl: starterImages[idx % starterImages.length],
      overlayText: `SCENE 0${idx + 1}`,
    }));

    setScenes(built);
    setSelectedSceneId(built[0].id);
    syncIntoProject(built);
    setActiveStepIdx(1);
    setStatusMessage(`Broken down into ${built.length} editable scenes (${built.reduce((a, b) => a + b.durationSec, 0)}s total).`);
  };

  const handleAiPolishScript = async () => {
    setIsDraftingAi(true);
    setStatusMessage(null);
    if (geminiConfigured) {
      try {
        const resp = await fetch('/api/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            model: 'gemini-4-hydrogen',
            mode: 'chat',
            message: `Rewrite the following video script into 5 crisp lines (one line per scene, no numbering, no emoji) suitable for ${voiceLanguage} narration:\n\n${scriptText}`,
          }),
        });
        const data = (await resp.json()) as { text?: string; error?: string };
        if (resp.ok && data.text) {
          setScriptText(data.text.trim());
          setStatusMessage('Script polished via server Gemini model. Click Generate Scenes next.');
          setIsDraftingAi(false);
          return;
        }
      } catch {
        // Fall through to clean local structuring
      }
    }
    const cleanLines = scriptText
      .split(/[.!?\n]+/)
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 6);
    if (cleanLines.length > 0) {
      setScriptText(cleanLines.join('\n'));
    }
    setStatusMessage('Structured script into clean single-beat lines (local assistant).');
    setIsDraftingAi(false);
  };

  const updateScene = (id: string, patch: Partial<ScriptScene>) => {
    const next = scenes.map((s) => (s.id === id ? { ...s, ...patch } : s));
    setScenes(next);
    syncIntoProject(next);
  };

  const addScene = () => {
    const nextIdx = scenes.length + 1;
    const item: ScriptScene = {
      id: `sc-${Date.now()}`,
      index: nextIdx,
      title: `Scene ${nextIdx}`,
      narration: 'Add voiceover line for this beat.',
      visualPrompt: 'Studio visual cue for this beat.',
      imagePrompt: 'Minimalist dark backdrop keyframe.',
      videoPrompt: 'Slow push in, subtle rim light.',
      durationSec: 4,
      trimStartSec: 0,
      trimEndSec: 4,
      transition: 'Crossfade',
      effect: 'Vignette',
      mediaUrl: STUDIO_MEDIA_ASSETS.heroBackdrop,
      overlayText: `SCENE 0${nextIdx}`,
    };
    const next = [...scenes, item];
    setScenes(next);
    setSelectedSceneId(item.id);
    syncIntoProject(next);
  };

  const deleteScene = (id: string) => {
    if (scenes.length <= 1) return;
    const next = scenes
      .filter((s) => s.id !== id)
      .map((s, idx) => ({ ...s, index: idx + 1 }));
    setScenes(next);
    if (selectedSceneId === id) setSelectedSceneId(next[0].id);
    syncIntoProject(next);
  };

  const handleFinalizePipeline = () => {
    const proj = syncIntoProject(scenes);
    onLogJob({
      id: `job-${Date.now()}`,
      kind: 'script-to-video',
      title: proj.name,
      model: '7-Stage Pipeline Studio',
      status: 'demo-ready',
      isDemo: true,
      aspectRatio,
      durationSec: proj.durationSec,
      createdAt: new Date().toISOString(),
    });
    setStatusMessage('Pipeline composition synced. Open in Video Editor to export WebM/MP4 or download subtitles below.');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold text-[#3B82F6]">Guided AI Workflow</p>
          <h1 className="text-2xl font-bold text-white">Script to Video</h1>
          <p className="text-sm text-white/60">
            Script to Scene Breakdown to Visual Prompts to Video Clips to Voiceover to Subtitles to Final Video.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onSaveAsProject(syncIntoProject(scenes))}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/6 px-3.5 py-2 text-xs font-semibold text-white hover:bg-white/12 cursor-pointer whitespace-nowrap"
          >
            <FolderPlus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Save Project</span>
          </button>
          <button
            type="button"
            onClick={() => onSendToEditor(syncIntoProject(scenes))}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#3B82F6] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#2563EB] cursor-pointer whitespace-nowrap"
          >
            <Scissors className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Open in Editor</span>
          </button>
        </div>
      </div>

      {/* 7-Stage Pipeline Stepper */}
      <nav aria-label="Script to Video pipeline" className="techman-surface overflow-x-auto rounded-xl p-2 techman-scroll">
        <div className="flex items-center gap-1 min-w-max">
          {PIPELINE_STEPS.map((label, idx) => {
            const active = activeStepIdx === idx;
            const completed = idx < activeStepIdx;
            return (
              <div key={label} className="flex items-center">
                <button
                  type="button"
                  onClick={() => setActiveStepIdx(idx)}
                  className={`inline-flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    active
                      ? 'bg-[#3B82F6] text-white font-semibold'
                      : completed
                        ? 'bg-white/6 text-white/85 hover:bg-white/10'
                        : 'text-white/55 hover:text-white'
                  }`}
                >
                  <span className="font-mono text-[11px] tabular-nums">
                    {completed ? <Check className="h-3 w-3 inline" aria-hidden="true" /> : `0${idx + 1}`}
                  </span>
                  <span>{label}</span>
                </button>
                {idx < PIPELINE_STEPS.length - 1 && (
                  <ChevronRight className="mx-0.5 h-3.5 w-3.5 text-white/25" aria-hidden="true" />
                )}
              </div>
            );
          })}
        </div>
      </nav>

      {statusMessage && (
        <div className="rounded-xl border border-[#7C3AED]/35 bg-[#7C3AED]/10 px-4 py-3 text-xs text-white/90">
          {statusMessage}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Main Step Workspace */}
        <section className="techman-glass rounded-2xl p-5 sm:p-6 xl:col-span-7 space-y-5">
          {activeStepIdx === 0 && (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-base font-semibold text-white">01. Script Editor</h2>
                <button
                  type="button"
                  disabled={isDraftingAi}
                  onClick={handleAiPolishScript}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#7C3AED]/45 bg-[#7C3AED]/18 px-3 py-1.5 text-xs font-medium text-white hover:bg-[#7C3AED]/30 cursor-pointer"
                >
                  {isDraftingAi ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Wand2 className="h-3.5 w-3.5" />}
                  <span>Structure Script</span>
                </button>
              </div>
              <textarea
                rows={8}
                value={scriptText}
                onChange={(e) => setScriptText(e.target.value)}
                placeholder="Paste your narration lines (one line per scene)..."
                className="w-full rounded-xl border border-white/12 bg-[#101114] p-3.5 text-sm leading-relaxed text-white focus:border-[#3B82F6] focus:outline-none"
              />
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={handleAutoBreakdown}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#3B82F6] px-4 py-2 text-xs font-semibold text-white hover:bg-[#2563EB] cursor-pointer"
                >
                  <span>Auto-Generate Scene Breakdown</span>
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          )}

          {(activeStepIdx === 1 || activeStepIdx === 2 || activeStepIdx === 3) && (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-base font-semibold text-white">
                  {activeStepIdx === 1
                    ? '02. Scene Breakdown'
                    : activeStepIdx === 2
                      ? '03. Image & Video Prompts'
                      : '04. Scene Clips & Transitions'}
                </h2>
                <button
                  type="button"
                  onClick={addScene}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 bg-white/6 px-3 py-1.5 text-xs font-medium text-white hover:bg-white/12 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Add Scene</span>
                </button>
              </div>

              <div className="flex flex-wrap gap-2">
                {scenes.map((sc) => (
                  <button
                    key={sc.id}
                    type="button"
                    onClick={() => setSelectedSceneId(sc.id)}
                    className={`rounded-lg border px-3 py-1.5 text-xs font-medium cursor-pointer ${
                      selectedScene?.id === sc.id
                        ? 'border-[#3B82F6] bg-[#3B82F6]/18 text-white'
                        : 'border-white/10 bg-[#101114] text-white/65 hover:text-white'
                    }`}
                  >
                    {sc.index}. {sc.title} ({sc.durationSec}s)
                  </button>
                ))}
              </div>

              {selectedScene && (
                <div className="space-y-4 rounded-xl border border-white/10 bg-[#101114] p-4">
                  <div className="flex items-center justify-between gap-3">
                    <input
                      type="text"
                      value={selectedScene.title}
                      onChange={(e) => updateScene(selectedScene.id, { title: e.target.value })}
                      className="rounded-lg border border-white/10 bg-[#17181C] px-3 py-1.5 text-sm font-semibold text-white focus:border-[#3B82F6] focus:outline-none"
                    />
                    <div className="flex items-center gap-2">
                      <label className="text-xs text-white/60">Duration (s)</label>
                      <input
                        type="number"
                        min={1}
                        max={20}
                        value={selectedScene.durationSec}
                        onChange={(e) =>
                          updateScene(selectedScene.id, {
                            durationSec: Math.max(1, Number(e.target.value) || 1),
                            trimEndSec: Math.max(1, Number(e.target.value) || 1),
                          })
                        }
                        className="w-16 rounded-lg border border-white/10 bg-[#17181C] px-2 py-1 font-mono text-xs text-white"
                      />
                      {scenes.length > 1 && (
                        <button
                          type="button"
                          onClick={() => deleteScene(selectedScene.id)}
                          aria-label="Delete scene"
                          className="rounded-lg p-1.5 text-white/55 hover:bg-red-500/15 hover:text-red-400 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-xs text-white/65">Scene Narration</label>
                    <textarea
                      rows={2}
                      value={selectedScene.narration}
                      onChange={(e) => updateScene(selectedScene.id, { narration: e.target.value })}
                      className="w-full rounded-lg border border-white/10 bg-[#17181C] p-2.5 text-xs text-white"
                    />
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <label className="block text-xs text-white/65">Image Generation Prompt</label>
                      <textarea
                        rows={2}
                        value={selectedScene.imagePrompt}
                        onChange={(e) => updateScene(selectedScene.id, { imagePrompt: e.target.value })}
                        className="w-full rounded-lg border border-white/10 bg-[#17181C] p-2.5 text-xs text-white"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label className="block text-xs text-white/65">Video Motion Prompt</label>
                      <textarea
                        rows={2}
                        value={selectedScene.videoPrompt}
                        onChange={(e) => updateScene(selectedScene.id, { videoPrompt: e.target.value })}
                        className="w-full rounded-lg border border-white/10 bg-[#17181C] p-2.5 text-xs text-white"
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {activeStepIdx === 4 && (
            <div className="space-y-4">
              <h2 className="text-base font-semibold text-white">05. Voiceover &amp; Background Music</h2>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div className="space-y-1.5">
                  <label className="block text-xs text-white/70">Voice Language</label>
                  <select
                    value={voiceLanguage}
                    onChange={(e) => setVoiceLanguage(e.target.value as VoiceLanguage)}
                    className="w-full rounded-lg border border-white/12 bg-[#101114] px-3 py-2 text-xs text-white"
                  >
                    <option value="tamil">Tamil</option>
                    <option value="english">English</option>
                    <option value="sinhala">Sinhala</option>
                  </select>
                </div>
                <div className="space-y-1.5">
                  <label className="block text-xs text-white/70">Voice Gender</label>
                  <select
                    value={voiceGender}
                    onChange={(e) => setVoiceGender(e.target.value as VoiceGender)}
                    className="w-full rounded-lg border border-white/12 bg-[#101114] px-3 py-2 text-xs text-white"
                  >
                    <option value="male">Male Voice</option>
                    <option value="female">Female Voice</option>
                  </select>
                </div>
                <div className="space-y-1.5">
                  <label className="block text-xs text-white/70">Background Music</label>
                  <select
                    value={musicTrack}
                    onChange={(e) => setMusicTrack(e.target.value)}
                    className="w-full rounded-lg border border-white/12 bg-[#101114] px-3 py-2 text-xs text-white"
                  >
                    {MUSIC_OPTIONS.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <p className="text-xs text-white/60">
                Use the AI Voice Studio section to synthesize and preview speech audio for these scenes, then mix levels inside the AI Video Editor.
              </p>
            </div>
          )}

          {activeStepIdx === 5 && (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-base font-semibold text-white">06. Subtitle Generation</h2>
                <button
                  type="button"
                  onClick={() => downloadTextFile('techman-subtitles.srt', subtitlesToSrt(generatedSubtitles))}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 bg-white/6 px-3 py-1.5 text-xs font-medium text-white hover:bg-white/12 cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Download .SRT</span>
                </button>
              </div>
              <div className="divide-y divide-white/8 rounded-xl border border-white/10 bg-[#101114]">
                {generatedSubtitles.map((cue) => (
                  <div key={cue.id} className="flex items-start gap-3 p-3 text-xs">
                    <span className="font-mono text-white/50 tabular-nums shrink-0">
                      {cue.startSec.toFixed(1)}s → {cue.endSec.toFixed(1)}s
                    </span>
                    <span className="text-white/90">{cue.text}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeStepIdx === 6 && (
            <div className="space-y-4">
              <h2 className="text-base font-semibold text-white">07. Export Settings</h2>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div className="space-y-1.5">
                  <label className="block text-xs text-white/70">Aspect Ratio</label>
                  <select
                    value={aspectRatio}
                    onChange={(e) => {
                      const ratio = e.target.value as AspectRatioOption;
                      setAspectRatio(ratio);
                      syncIntoProject(scenes, ratio);
                    }}
                    className="w-full rounded-lg border border-white/12 bg-[#101114] px-3 py-2 text-xs text-white"
                  >
                    <option value="16:9">16:9 Widescreen</option>
                    <option value="9:16">9:16 Vertical</option>
                    <option value="1:1">1:1 Square</option>
                  </select>
                </div>
                <div className="space-y-1.5">
                  <label className="block text-xs text-white/70">Resolution</label>
                  <select
                    value={exportResolution}
                    onChange={(e) => setExportResolution(e.target.value as '720p' | '1080p' | '4k')}
                    className="w-full rounded-lg border border-white/12 bg-[#101114] px-3 py-2 text-xs text-white"
                  >
                    <option value="720p">720p HD</option>
                    <option value="1080p">1080p Full HD</option>
                    <option value="4k">4K Master</option>
                  </select>
                </div>
                <div className="space-y-1.5">
                  <label className="block text-xs text-white/70">Frame Rate</label>
                  <select
                    value={exportFps}
                    onChange={(e) => setExportFps(Number(e.target.value) as 24 | 30 | 60)}
                    className="w-full rounded-lg border border-white/12 bg-[#101114] px-3 py-2 text-xs text-white"
                  >
                    <option value={24}>24 fps Cinema</option>
                    <option value={30}>30 fps Standard</option>
                    <option value={60}>60 fps Smooth</option>
                  </select>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={handleFinalizePipeline}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#3B82F6] px-4 py-2 text-xs font-semibold text-white hover:bg-[#2563EB] cursor-pointer"
                >
                  <span>Lock Composition &amp; Log Job</span>
                </button>
                <button
                  type="button"
                  onClick={() => onSendToEditor(syncIntoProject(scenes))}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#7C3AED] px-4 py-2 text-xs font-semibold text-white hover:bg-[#6D28D9] cursor-pointer"
                >
                  <span>Open in Video Editor to Render</span>
                </button>
              </div>
            </div>
          )}
        </section>

        {/* Live Pipeline Stage Monitor */}
        <section className="techman-surface rounded-2xl p-5 sm:p-6 xl:col-span-5">
          <MotionCanvasStage
            aspectRatio={aspectRatio}
            durationSec={totalDurationSec}
            scenes={scenes}
            subtitles={generatedSubtitles}
            isDemoPreview
            previewBadgeLabel={`Pipeline preview · ${scenes.length} scenes · ${exportResolution} @ ${exportFps}fps`}
          />
        </section>
      </div>
    </div>
  );
}
