import { useState } from 'react';
import { ArrowRight, BookOpen, FolderPlus, Loader2, Sparkles } from 'lucide-react';
import { STORY_FORMATS, STUDIO_MEDIA_ASSETS } from '../data';
import type {
  GenerationJobRecord,
  ScriptScene,
  StoryFormatId,
  StudioProject,
  VoiceLanguage,
} from '../types';

interface StoryGeneratorViewProps {
  geminiConfigured: boolean;
  onSendToScriptPipeline: (project: StudioProject) => void;
  onSaveAsProject: (project: StudioProject) => void;
  onLogJob: (job: GenerationJobRecord) => void;
}

export function StoryGeneratorView({
  geminiConfigured,
  onSendToScriptPipeline,
  onSaveAsProject,
  onLogJob,
}: StoryGeneratorViewProps) {
  const [formatId, setFormatId] = useState<StoryFormatId>('short-film');
  const [topic, setTopic] = useState('A young engineer builds an assistive robotics tool for a small coastal clinic.');
  const [language, setLanguage] = useState<VoiceLanguage>('english');
  const [tone, setTone] = useState('Reflective and cinematic');
  const [durationLabel, setDurationLabel] = useState('60s');
  const [isGenerating, setIsGenerating] = useState(false);
  const [sourceNote, setSourceNote] = useState<string | null>(null);
  const [generatedScenes, setGeneratedScenes] = useState<ScriptScene[]>(() => [
    {
      id: 'st-1',
      index: 1,
      title: 'Cold Open',
      narration: 'Late night rain taps against the clinic window as the power meter flickers.',
      visualPrompt: 'Wide moody shot of coastal clinic desk lit by single amber lamp',
      imagePrompt: 'Rain-streaked glass, dark room, warm practical tungsten glow',
      videoPrompt: 'Slow push in toward hands sketching mechanical hinge on notebook',
      durationSec: 5,
      trimStartSec: 0,
      trimEndSec: 5,
      transition: 'Crossfade',
      effect: 'Cinema Letterbox',
      mediaUrl: STUDIO_MEDIA_ASSETS.heroBackdrop,
    },
    {
      id: 'st-2',
      index: 2,
      title: 'Prototype Moment',
      narration: 'Using salvaged servo motors, Tariq calibrates the lightweight stabilizer.',
      visualPrompt: 'Close-up macro shot of robotics workstation and glowing indicator LED',
      imagePrompt: 'Metallic actuator arm on dark desk with crimson edge highlight',
      videoPrompt: 'Orbit pan around robotic wrist joint under studio key light',
      durationSec: 5,
      trimStartSec: 0,
      trimEndSec: 5,
      transition: 'Slide Left',
      effect: 'Vignette',
      mediaUrl: STUDIO_MEDIA_ASSETS.cyberWorkstation,
    },
  ]);

  const activeFormat = STORY_FORMATS.find((f) => f.id === formatId) ?? STORY_FORMATS[0];

  const handleGenerateStory = async () => {
    if (!topic.trim()) return;
    setIsGenerating(true);
    setSourceNote(null);

    if (geminiConfigured) {
      try {
        const resp = await fetch('/api/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            model: 'gemini-4-hydrogen',
            mode: 'chat',
            message: `Create a ${activeFormat.label} video story outline in ${language} about: "${topic}". Tone: ${tone}. Target duration: ${durationLabel}. Return exactly 5 short beats separated by newlines in format: Title | Spoken narration line | Visual camera cue. No markdown, no emoji.`,
          }),
        });
        const data = (await resp.json()) as { text?: string };
        if (resp.ok && data.text) {
          const parsedLines = data.text
            .split('\n')
            .map((l) => l.trim())
            .filter((l) => l.includes('|'))
            .slice(0, 6);
          if (parsedLines.length >= 3) {
            const starterImgs = [
              STUDIO_MEDIA_ASSETS.heroBackdrop,
              STUDIO_MEDIA_ASSETS.cyberWorkstation,
              STUDIO_MEDIA_ASSETS.avatarMale,
              STUDIO_MEDIA_ASSETS.avatarFemale,
            ];
            const mapped: ScriptScene[] = parsedLines.map((line, i) => {
              const [title, narration, visual] = line.split('|').map((p) => p.trim());
              return {
                id: `st-ai-${Date.now()}-${i}`,
                index: i + 1,
                title: title || activeFormat.beats[i] || `Beat ${i + 1}`,
                narration: narration || line,
                visualPrompt: visual || `Cinematic ${tone} visual composition`,
                imagePrompt: visual || `${activeFormat.label} still frame`,
                videoPrompt: `Smooth studio camera movement for ${title || 'beat'}`,
                durationSec: 5,
                trimStartSec: 0,
                trimEndSec: 5,
                transition: 'Crossfade',
                effect: 'Cinema Letterbox',
                mediaUrl: starterImgs[i % starterImgs.length],
              };
            });
            setGeneratedScenes(mapped);
            setSourceNote(`Generated via Gemini story engine (${activeFormat.label}).`);
            onLogJob({
              id: `job-${Date.now()}`,
              kind: 'story',
              title: `${activeFormat.label}: ${topic.slice(0, 34)}`,
              model: 'Gemini Story Engine',
              status: 'completed',
              isDemo: false,
              aspectRatio: formatId === 'instagram-reel' ? '9:16' : '16:9',
              durationSec: mapped.reduce((a, b) => a + b.durationSec, 0),
              createdAt: new Date().toISOString(),
            });
            setIsGenerating(false);
            return;
          }
        }
      } catch {
        // Fallback cleanly to deterministic blueprint generator
      }
    }

    const starterImgs = [
      STUDIO_MEDIA_ASSETS.heroBackdrop,
      STUDIO_MEDIA_ASSETS.cyberWorkstation,
      STUDIO_MEDIA_ASSETS.avatarMale,
      STUDIO_MEDIA_ASSETS.avatarFemale,
    ];
    const templateScenes: ScriptScene[] = activeFormat.beats.map((beat, idx) => ({
      id: `st-tpl-${Date.now()}-${idx}`,
      index: idx + 1,
      title: beat,
      narration: `${beat}: ${topic} (${language} · ${tone}).`,
      visualPrompt: `${activeFormat.label} framing for "${beat}" — ${activeFormat.hookHint}`,
      imagePrompt: `Editorial dark keyframe representing ${beat} for ${topic}`,
      videoPrompt: `Measured camera glide highlighting ${beat}`,
      durationSec: 5,
      trimStartSec: 0,
      trimEndSec: 5,
      transition: idx === 0 ? 'Cut' : 'Crossfade',
      effect: 'Cinema Letterbox',
      mediaUrl: starterImgs[idx % starterImgs.length],
    }));

    setGeneratedScenes(templateScenes);
    setSourceNote(`Generated using built-in ${activeFormat.label} narrative blueprint.`);
    onLogJob({
      id: `job-${Date.now()}`,
      kind: 'story',
      title: `${activeFormat.label}: ${topic.slice(0, 34)}`,
      model: 'Studio Story Blueprint',
      status: 'demo-ready',
      isDemo: true,
      aspectRatio: formatId === 'instagram-reel' ? '9:16' : '16:9',
      durationSec: templateScenes.reduce((a, b) => a + b.durationSec, 0),
      createdAt: new Date().toISOString(),
    });
    setIsGenerating(false);
  };

  const toProject = (): StudioProject => {
    const now = new Date().toISOString();
    const totalSec = generatedScenes.reduce((sum, s) => sum + s.durationSec, 0);
    return {
      id: `proj-story-${Date.now()}`,
      name: `${activeFormat.label} · ${topic.slice(0, 28)}`,
      category: activeFormat.label,
      aspectRatio: formatId === 'instagram-reel' ? '9:16' : '16:9',
      durationSec: totalSec,
      thumbnailUrl: generatedScenes[0]?.mediaUrl || STUDIO_MEDIA_ASSETS.heroBackdrop,
      mood: 'Dark Dramatic',
      musicTrack: formatId === 'islamic-educational' ? 'Emotional Piano' : 'Cinematic Pulse',
      musicVolumePct: 20,
      voiceLanguage: language,
      voiceGender: 'male',
      voiceSpeed: 1,
      scenes: generatedScenes,
      subtitles: [],
      overlays: [],
      createdAt: now,
      updatedAt: now,
    };
  };

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-semibold text-[#A78BFA]">AI Creation Suite</p>
        <h1 className="text-2xl font-bold text-white">AI Story Generator</h1>
        <p className="text-sm text-white/60">
          Select a production format across 8 story modes and build beat-by-beat narrative scripts ready for video production.
        </p>
      </div>

      {/* 8 Story Format Selector */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {STORY_FORMATS.map((fmt) => {
          const active = fmt.id === formatId;
          return (
            <button
              key={fmt.id}
              type="button"
              onClick={() => {
                setFormatId(fmt.id);
                setDurationLabel(fmt.defaultDuration);
              }}
              className={`rounded-xl border p-3.5 text-left transition-colors cursor-pointer ${
                active
                  ? 'border-[#3B82F6] bg-[#3B82F6]/14 text-white'
                  : 'border-white/10 bg-[#17181C] text-white/75 hover:border-white/25 hover:text-white'
              }`}
            >
              <p className="text-xs font-semibold">{fmt.label}</p>
              <p className="mt-1 text-[11px] text-white/50">{fmt.audience}</p>
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <section className="techman-glass rounded-2xl p-5 sm:p-6 xl:col-span-5 space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="story-topic" className="block text-xs font-semibold text-white/85">
              Story Topic or Brief
            </label>
            <textarea
              id="story-topic"
              rows={4}
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              className="w-full rounded-xl border border-white/12 bg-[#101114] p-3 text-sm text-white focus:border-[#3B82F6] focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <label className="block text-xs text-white/70">Language</label>
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value as VoiceLanguage)}
                className="w-full rounded-lg border border-white/12 bg-[#101114] px-3 py-2 text-xs text-white"
              >
                <option value="english">English</option>
                <option value="tamil">Tamil</option>
                <option value="sinhala">Sinhala</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="block text-xs text-white/70">Target Length</label>
              <select
                value={durationLabel}
                onChange={(e) => setDurationLabel(e.target.value)}
                className="w-full rounded-lg border border-white/12 bg-[#101114] px-3 py-2 text-xs text-white"
              >
                <option value="30s">30s</option>
                <option value="60s">60s</option>
                <option value="90s">90s</option>
                <option value="3 min">3 min</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="block text-xs text-white/70">Tone</label>
              <input
                type="text"
                value={tone}
                onChange={(e) => setTone(e.target.value)}
                className="w-full rounded-lg border border-white/12 bg-[#101114] px-3 py-2 text-xs text-white"
              />
            </div>
          </div>

          <p className="rounded-lg border border-white/8 bg-white/4 p-3 text-xs text-white/65">
            Direction note: {activeFormat.hookHint}
          </p>

          <button
            type="button"
            disabled={isGenerating}
            onClick={handleGenerateStory}
            className="flex w-full min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#3B82F6] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#2563EB] disabled:opacity-60 cursor-pointer"
          >
            {isGenerating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
            <span>{isGenerating ? 'Drafting Story Structure…' : `Generate ${activeFormat.label}`}</span>
          </button>

          {sourceNote && <p className="text-xs text-[#A78BFA]">{sourceNote}</p>}
        </section>

        <section className="techman-surface rounded-2xl p-5 sm:p-6 xl:col-span-7 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/8 pb-3">
            <div className="flex items-center gap-2">
              <BookOpen className="h-4 w-4 text-[#3B82F6]" aria-hidden="true" />
              <h2 className="text-sm font-semibold text-white">Generated Narrative Beats</h2>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onSaveAsProject(toProject())}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 bg-white/5 px-3 py-1.5 text-xs font-medium text-white hover:bg-white/10 cursor-pointer"
              >
                <FolderPlus className="h-3.5 w-3.5" />
                <span>Save Project</span>
              </button>
              <button
                type="button"
                onClick={() => onSendToScriptPipeline(toProject())}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#7C3AED] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#6D28D9] cursor-pointer"
              >
                <span>Send to Script to Video</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <div className="space-y-3">
            {generatedScenes.map((beat) => (
              <div key={beat.id} className="rounded-xl border border-white/8 bg-[#101114] p-4 space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-white">
                    0{beat.index}. {beat.title}
                  </span>
                  <span className="font-mono text-white/50 tabular-nums">{beat.durationSec}s</span>
                </div>
                <p className="text-sm text-white/85">{beat.narration}</p>
                <p className="text-xs text-[#A78BFA]/90">Visual cue: {beat.visualPrompt}</p>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
