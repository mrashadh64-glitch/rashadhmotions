import { useState } from 'react';
import { AlertCircle, CheckCircle2, Film, FolderPlus, Loader2, Scissors, Sparkles } from 'lucide-react';
import { STUDIO_MEDIA_ASSETS } from '../data';
import type {
  AspectRatioOption,
  CameraMovementOption,
  GenerationJobRecord,
  GenerationModelId,
  StudioProject,
  VideoQualityOption,
  VisualMoodOption,
} from '../types';
import { MotionCanvasStage } from './MotionCanvasStage';

interface TextToVideoViewProps {
  geminiConfigured: boolean;
  onLogJob: (job: GenerationJobRecord) => void;
  onSaveAsProject: (project: StudioProject) => void;
  onSendToEditor: (project: StudioProject) => void;
}

const VIDEO_STYLES = [
  'Cinematic Realism',
  '3D Product Animation',
  'Commercial Promo',
  'Documentary Visual',
  'Anime Motion',
  'Cyber Noir',
  'Minimal Kinetic',
];

const CAMERA_MOVES: CameraMovementOption[] = [
  'Slow Push In',
  'Orbit Pan',
  'Drone Reveal',
  'Whip Pan',
  'Handheld Tracking',
  'Static Tripod',
];

const VISUAL_MOODS: VisualMoodOption[] = [
  'Dark Dramatic',
  'Warm Golden Hour',
  'Neon Electric',
  'Clean Editorial',
  'Moody Teal',
];

export function TextToVideoView({
  geminiConfigured,
  onLogJob,
  onSaveAsProject,
  onSendToEditor,
}: TextToVideoViewProps) {
  const [prompt, setPrompt] = useState(
    'A precision robotics engineering desk under dramatic crimson rim lights, slow cinematic push in toward a glowing prototype circuit board.'
  );
  const [style, setStyle] = useState(VIDEO_STYLES[0]);
  const [aspectRatio, setAspectRatio] = useState<AspectRatioOption>('16:9');
  const [durationSec, setDurationSec] = useState<number>(6);
  const [quality, setQuality] = useState<VideoQualityOption>('1080p');
  const [cameraMovement, setCameraMovement] = useState<CameraMovementOption>('Slow Push In');
  const [mood, setMood] = useState<VisualMoodOption>('Dark Dramatic');
  const [modelId, setModelId] = useState<GenerationModelId>('demo-motion');

  const [isGenerating, setIsGenerating] = useState(false);
  const [progressPct, setProgressPct] = useState(0);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [generatedVideoUrl, setGeneratedVideoUrl] = useState<string | null>(null);
  const [isDemoOutput, setIsDemoOutput] = useState(true);

  const buildComposedProject = (): StudioProject => {
    const now = new Date().toISOString();
    return {
      id: `proj-t2v-${Date.now()}`,
      name: prompt.trim().slice(0, 42) || 'Text to Video Scene',
      category: style,
      aspectRatio,
      durationSec,
      thumbnailUrl: STUDIO_MEDIA_ASSETS.cyberWorkstation,
      mood,
      musicTrack: 'Cinematic Pulse',
      musicVolumePct: 24,
      voiceLanguage: 'english',
      voiceGender: 'male',
      voiceSpeed: 1,
      createdAt: now,
      updatedAt: now,
      scenes: [
        {
          id: `sc-${Date.now()}`,
          index: 1,
          title: style,
          narration: prompt.trim(),
          visualPrompt: `${style} · ${cameraMovement} · ${mood}`,
          imagePrompt: prompt.trim(),
          videoPrompt: `${prompt.trim()} (${cameraMovement}, ${quality})`,
          durationSec,
          trimStartSec: 0,
          trimEndSec: durationSec,
          transition: 'Crossfade',
          effect: 'Cinema Letterbox',
          mediaUrl: STUDIO_MEDIA_ASSETS.cyberWorkstation,
          overlayText: `${style.toUpperCase()} · ${quality}`,
        },
      ],
      subtitles: [{ id: 'sub-1', startSec: 0, endSec: durationSec, text: prompt.trim().slice(0, 90) }],
      overlays: [],
    };
  };

  const handleGenerate = async () => {
    if (!prompt.trim() || prompt.trim().length < 5) {
      setErrorMessage('Enter a descriptive scene prompt (at least 5 characters) before generating.');
      return;
    }

    setErrorMessage(null);
    setStatusMessage(null);
    setGeneratedVideoUrl(null);
    setIsGenerating(true);
    setProgressPct(18);

    const modelLabel =
      modelId === 'google-veo'
        ? 'Google Veo (Gemini Omni)'
        : modelId === 'kling-ai'
          ? 'Kling AI Connector'
          : modelId === 'openai-sora'
            ? 'OpenAI Sora Connector'
            : 'Local Motion Demo Preview';

    if (modelId === 'google-veo') {
      try {
        setProgressPct(42);
        const resp = await fetch('/api/video/generate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            prompt: `${style}. ${cameraMovement}. Mood: ${mood}. ${prompt.trim()}`,
            aspectRatio: aspectRatio === '1:1' ? '9:16' : aspectRatio,
            duration: `${Math.max(3, Math.min(15, durationSec))}s`,
            resolution: quality === '4k' ? '1080p' : quality,
          }),
        });
        const data = (await resp.json()) as {
          error?: string;
          videoBase64?: string;
          videoUri?: string;
          mimeType?: string;
        };
        if (!resp.ok) {
          throw new Error(data.error || 'Google Veo server proxy could not render this clip.');
        }

        const outUrl = data.videoBase64
          ? `data:${data.mimeType || 'video/mp4'};base64,${data.videoBase64}`
          : data.videoUri || null;

        if (!outUrl) {
          throw new Error('Provider returned without video data.');
        }

        setGeneratedVideoUrl(outUrl);
        setIsDemoOutput(false);
        setProgressPct(100);
        setStatusMessage('Cloud video generated via connected server provider.');
        onLogJob({
          id: `job-${Date.now()}`,
          kind: 'text-to-video',
          title: prompt.trim().slice(0, 48),
          model: modelLabel,
          status: 'completed',
          isDemo: false,
          aspectRatio,
          durationSec,
          createdAt: new Date().toISOString(),
          outputUrl: outUrl,
        });
        setIsGenerating(false);
        return;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Provider request failed.';
        setIsDemoOutput(true);
        setProgressPct(100);
        setErrorMessage(`${msg} Showing interactive demo motion preview instead — connect a billing-enabled provider in Settings for real cloud video rendering.`);
        onLogJob({
          id: `job-${Date.now()}`,
          kind: 'text-to-video',
          title: prompt.trim().slice(0, 48),
          model: modelLabel,
          status: 'needs-provider',
          isDemo: true,
          aspectRatio,
          durationSec,
          createdAt: new Date().toISOString(),
          note: msg,
        });
        setIsGenerating(false);
        return;
      }
    }

    // Explicit Demo Preview or unlinked external connector (Kling AI / OpenAI Sora)
    await new Promise((r) => setTimeout(r, 420));
    setProgressPct(65);
    await new Promise((r) => setTimeout(r, 380));
    setProgressPct(100);
    setIsDemoOutput(true);

    if (modelId === 'kling-ai' || modelId === 'openai-sora') {
      setStatusMessage(
        `${modelLabel} is not connected to a live backend worker yet. Loaded an interactive Demo Motion Preview matching your prompt, camera move, and mood.`
      );
    } else {
      setStatusMessage(
        'Demo Motion Preview ready. Connect Google Veo, Kling AI, or OpenAI in Settings for cloud video synthesis.'
      );
    }

    onLogJob({
      id: `job-${Date.now()}`,
      kind: 'text-to-video',
      title: prompt.trim().slice(0, 48),
      model: modelLabel,
      status: 'demo-ready',
      isDemo: true,
      aspectRatio,
      durationSec,
      createdAt: new Date().toISOString(),
      note: 'Local interactive motion composition preview',
    });
    setIsGenerating(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold text-[#3B82F6]">AI Creation Suite</p>
          <h1 className="text-2xl font-bold text-white">Text to Video</h1>
          <p className="text-sm text-white/60">
            Configure scene prompts, camera movement, mood, and aspect ratio for cloud synthesis or local motion preview.
          </p>
        </div>
        <span className="font-mono text-xs text-white/55 tabular-nums">
          {aspectRatio} · {durationSec}s · {quality}
        </span>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Controls Column */}
        <section className="techman-glass rounded-2xl p-5 sm:p-6 xl:col-span-5 space-y-5">
          <div className="space-y-2">
            <label htmlFor="t2v-prompt" className="block text-xs font-semibold text-white/85">
              Video Prompt
            </label>
            <textarea
              id="t2v-prompt"
              data-testid="t2v-prompt-input"
              rows={4}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="Describe subject, lighting, environment, and action..."
              className="w-full rounded-xl border border-white/12 bg-[#101114] p-3 text-sm text-white placeholder:text-white/35 focus:border-[#3B82F6] focus:outline-none"
            />
            <div className="flex flex-wrap gap-2">
              {[
                'Luxury smartwatch rotating in dark crimson fog, macro lens',
                'South Asian founder walking through neon-lit studio corridor',
                'Golden hour drone shot over modern tech campus courtyard',
              ].map((sample) => (
                <button
                  key={sample}
                  type="button"
                  onClick={() => setPrompt(sample)}
                  className="rounded-md border border-white/10 bg-white/5 px-2.5 py-1 text-[11px] text-white/70 hover:bg-white/10 hover:text-white cursor-pointer text-left"
                >
                  {sample.slice(0, 36)}...
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label htmlFor="t2v-style" className="block text-xs font-medium text-white/75">
                Video Style
              </label>
              <select
                id="t2v-style"
                value={style}
                onChange={(e) => setStyle(e.target.value)}
                className="w-full rounded-lg border border-white/12 bg-[#101114] px-3 py-2 text-xs text-white focus:border-[#3B82F6] focus:outline-none"
              >
                {VIDEO_STYLES.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="t2v-camera" className="block text-xs font-medium text-white/75">
                Camera Movement
              </label>
              <select
                id="t2v-camera"
                value={cameraMovement}
                onChange={(e) => setCameraMovement(e.target.value as CameraMovementOption)}
                className="w-full rounded-lg border border-white/12 bg-[#101114] px-3 py-2 text-xs text-white focus:border-[#3B82F6] focus:outline-none"
              >
                {CAMERA_MOVES.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="t2v-mood" className="block text-xs font-medium text-white/75">
                Visual Mood
              </label>
              <select
                id="t2v-mood"
                value={mood}
                onChange={(e) => setMood(e.target.value as VisualMoodOption)}
                className="w-full rounded-lg border border-white/12 bg-[#101114] px-3 py-2 text-xs text-white focus:border-[#3B82F6] focus:outline-none"
              >
                {VISUAL_MOODS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="t2v-quality" className="block text-xs font-medium text-white/75">
                Video Quality
              </label>
              <select
                id="t2v-quality"
                value={quality}
                onChange={(e) => setQuality(e.target.value as VideoQualityOption)}
                className="w-full rounded-lg border border-white/12 bg-[#101114] px-3 py-2 text-xs text-white focus:border-[#3B82F6] focus:outline-none"
              >
                <option value="720p">720p HD</option>
                <option value="1080p">1080p Full HD</option>
                <option value="4k">4K Ultra</option>
              </select>
            </div>
          </div>

          {/* Aspect Ratio Segmented Control */}
          <div className="space-y-1.5">
            <span className="block text-xs font-medium text-white/75">Aspect Ratio</span>
            <div className="grid grid-cols-3 gap-2">
              {(['16:9', '9:16', '1:1'] as AspectRatioOption[]).map((ratio) => (
                <button
                  key={ratio}
                  type="button"
                  onClick={() => setAspectRatio(ratio)}
                  className={`rounded-lg border py-2 text-xs font-mono font-semibold transition-colors cursor-pointer ${
                    aspectRatio === ratio
                      ? 'border-[#3B82F6] bg-[#3B82F6]/18 text-white'
                      : 'border-white/10 bg-[#101114] text-white/65 hover:text-white'
                  }`}
                >
                  {ratio}
                </button>
              ))}
            </div>
          </div>

          {/* Duration + Model */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <span className="block text-xs font-medium text-white/75">Duration ({durationSec}s)</span>
              <input
                type="range"
                min={3}
                max={15}
                step={1}
                value={durationSec}
                onChange={(e) => setDurationSec(Number(e.target.value))}
                className="techman-range w-full"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="t2v-model" className="block text-xs font-medium text-white/75">
                Generation Model
              </label>
              <select
                id="t2v-model"
                value={modelId}
                onChange={(e) => setModelId(e.target.value as GenerationModelId)}
                className="w-full rounded-lg border border-white/12 bg-[#101114] px-3 py-2 text-xs text-white focus:border-[#3B82F6] focus:outline-none"
              >
                <option value="demo-motion">Demo Motion Preview</option>
                <option value="google-veo">
                  Google Veo {geminiConfigured ? '(Ready)' : '(Key Req.)'}
                </option>
                <option value="kling-ai">Kling AI (Connector)</option>
                <option value="openai-sora">OpenAI Sora (Connector)</option>
              </select>
            </div>
          </div>

          <button
            type="button"
            data-testid="t2v-generate-btn"
            disabled={isGenerating}
            onClick={handleGenerate}
            className="flex w-full min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#3B82F6] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#2563EB] disabled:opacity-60 cursor-pointer"
          >
            {isGenerating ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                <span>Generating ({progressPct}%)</span>
              </>
            ) : (
              <>
                <Sparkles className="h-4 w-4" aria-hidden="true" />
                <span>Generate Video</span>
              </>
            )}
          </button>

          {isGenerating && (
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
              <div
                className="h-full bg-[#3B82F6] transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          )}

          {errorMessage && (
            <div className="flex items-start gap-2.5 rounded-xl border border-amber-500/35 bg-amber-500/10 p-3 text-xs text-amber-200">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" aria-hidden="true" />
              <p>{errorMessage}</p>
            </div>
          )}

          {statusMessage && (
            <div className="flex items-start gap-2.5 rounded-xl border border-[#7C3AED]/35 bg-[#7C3AED]/10 p-3 text-xs text-white/85">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#A78BFA]" aria-hidden="true" />
              <p>{statusMessage}</p>
            </div>
          )}
        </section>

        {/* Live Stage Column */}
        <section className="techman-surface rounded-2xl p-5 sm:p-6 xl:col-span-7 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/8 pb-3">
            <div className="flex items-center gap-2">
              <Film className="h-4 w-4 text-[#3B82F6]" aria-hidden="true" />
              <h2 className="text-sm font-semibold text-white">Studio Stage Monitor</h2>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onSaveAsProject(buildComposedProject())}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 bg-white/5 px-3 py-1.5 text-xs font-medium text-white hover:bg-white/10 cursor-pointer whitespace-nowrap"
              >
                <FolderPlus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Save Project</span>
              </button>
              <button
                type="button"
                onClick={() => onSendToEditor(buildComposedProject())}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#7C3AED] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#6D28D9] cursor-pointer whitespace-nowrap"
              >
                <Scissors className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Open in Video Editor</span>
              </button>
            </div>
          </div>

          <MotionCanvasStage
            aspectRatio={aspectRatio}
            durationSec={durationSec}
            title={`${style} · ${cameraMovement}`}
            subtitleText={prompt}
            imageUrl={STUDIO_MEDIA_ASSETS.cyberWorkstation}
            videoUrl={generatedVideoUrl}
            cameraMovement={cameraMovement}
            mood={mood}
            isDemoPreview={isDemoOutput}
            testId="t2v-preview-stage"
          />
        </section>
      </div>
    </div>
  );
}
