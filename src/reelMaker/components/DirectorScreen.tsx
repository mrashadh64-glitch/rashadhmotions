import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  Clapperboard,
  Copy,
  Download,
  Film,
  Image as ImageIcon,
  Loader2,
  Mic,
  PackagePlus,
  RefreshCw,
  Sparkles,
} from 'lucide-react';
import { CREATOR_REFERENCE_STYLES } from '../creatorPack';
import {
  TECHMAN_AI_LABEL_REMINDER,
  TECHMAN_COURSES,
  buildDirectorPlan,
  getCourseBlueprint,
  getSelectableDirectorAssets,
  normalizeAiDirectorPayload,
  parseVoiceTimingInput,
  validateDirectorPlan,
  type DirectorBuildInput,
  type DirectorReelPlan,
  type RawAiDirectorPayload,
  type TechmanCourseId,
} from '../director';
import { downloadBlob, slugifyFilename } from '../exporter';
import { STYLE_PRESET_LIST, sanitizeCtaKeyword } from '../rules';
import type { MusicStyleId, ReelProject, SceneTransitionType, StylePresetId } from '../types';
import { GuardedInput, GuardedTextarea } from './EmojiGuardInput';

interface DirectorScreenProps {
  project: ReelProject;
  onApplyDirectorPlan: (plan: DirectorReelPlan, options?: { autoPairCutouts?: boolean }) => void;
  onLoadCreatorPack: () => void;
  onGoToLibrary: () => void;
  onEmojiRejected: (msg: string) => void;
  onStatusMessage: (msg: string, tone?: 'info' | 'error') => void;
}

const TRANSITION_OPTIONS: Array<{
  id: Exclude<SceneTransitionType, 'none'>;
  label: string;
  note: string;
}> = [
  { id: 'circle-wipe', label: 'Circle wipe', note: 'Expanding accent reveal' },
  { id: 'whoosh', label: 'Whoosh slide', note: 'Fast directional cut' },
];

const MUSIC_OPTIONS: Array<{ id: Exclude<MusicStyleId, 'none' | 'uploaded'>; label: string }> = [
  { id: 'pulse-minimal', label: 'Minimal pulse' },
  { id: 'warm-ambient', label: 'Warm ambient' },
  { id: 'kinetic-perc', label: 'Kinetic beat' },
];

export function DirectorScreen({
  project,
  onApplyDirectorPlan,
  onLoadCreatorPack,
  onGoToLibrary,
  onEmojiRejected,
  onStatusMessage,
}: DirectorScreenProps) {
  const [assetTab, setAssetTab] = useState<'images' | 'videos'>('images');
  const [autoPairOnApply, setAutoPairOnApply] = useState<boolean>(true);
  const selectableAssets = useMemo(
    () => getSelectableDirectorAssets(project.assets, true),
    [project.assets]
  );
  const assetById = useMemo(
    () => new Map(project.assets.map((a) => [a.id, a])),
    [project.assets]
  );
  const filteredSelectable = useMemo(
    () =>
      selectableAssets.filter((a) =>
        assetTab === 'videos' ? a.kind === 'video' : a.kind === 'image'
      ),
    [selectableAssets, assetTab]
  );
  const unmaskedPosterCount = useMemo(
    () =>
      project.assets.filter(
        (a) => a.tag === 'poster' && !selectableAssets.some((s) => s.id === a.id)
      ).length,
    [project.assets, selectableAssets]
  );

  const savedPlan = useMemo<DirectorReelPlan | null>(() => {
    if (!project.directorPlanJson?.trim()) return null;
    try {
      const parsed = JSON.parse(project.directorPlanJson) as DirectorReelPlan;
      if (parsed && Array.isArray(parsed.scenes) && parsed.scenes.length >= 5) {
        return parsed;
      }
    } catch {
      // Ignore malformed stored string; editor shows parse alert directly
    }
    return null;
  }, [project.directorPlanJson]);

  const savedContentCount = savedPlan
    ? savedPlan.scenes.filter((s) => s.role === 'content').length
    : 4;
  const initialContentCount: 3 | 4 | 5 =
    savedContentCount === 3 || savedContentCount === 5 ? savedContentCount : 4;

  const [courseArea, setCourseArea] = useState<TechmanCourseId>(
    savedPlan?.course_area ?? 'web-development'
  );
  const [topic, setTopic] = useState<string>(savedPlan?.topic ?? TECHMAN_COURSES[3].defaultTopic);
  const [ctaKeyword, setCtaKeyword] = useState<string>(
    savedPlan?.caption?.cta_keyword ?? TECHMAN_COURSES[3].defaultKeyword
  );
  const [stylePreset, setStylePreset] = useState<StylePresetId>(
    savedPlan?.style?.preset_id ?? project.stylePreset
  );
  const [referenceNote, setReferenceNote] = useState<string>('');
  const [transition, setTransition] = useState<Exclude<SceneTransitionType, 'none'>>(
    savedPlan?.style?.default_transition === 'whoosh' || project.sceneTransition === 'whoosh'
      ? 'whoosh'
      : 'circle-wipe'
  );
  const [contentSceneCount, setContentSceneCount] = useState<3 | 4 | 5>(initialContentCount);
  const [musicStyle, setMusicStyle] = useState<Exclude<MusicStyleId, 'none' | 'uploaded'>>(
    project.audio.musicStyle === 'warm-ambient' || project.audio.musicStyle === 'kinetic-perc'
      ? project.audio.musicStyle
      : 'pulse-minimal'
  );
  const [voiceTimingText, setVoiceTimingText] = useState<string>(() =>
    savedPlan?.voice_over?.synced_to_timings
      ? savedPlan.voice_over.lines.map((l) => l.start_sec.toFixed(1)).join(', ')
      : ''
  );
  const [containsRealisticAi, setContainsRealisticAi] = useState<boolean>(
    Boolean(savedPlan?.contains_realistic_ai_content ?? project.captionCover.containsRealisticAi)
  );
  const [excludedAssetIds, setExcludedAssetIds] = useState<string[]>([]);
  const [isDraftingAi, setIsDraftingAi] = useState<boolean>(false);
  const [copied, setCopied] = useState<boolean>(false);

  const includedAssets = useMemo(
    () =>
      selectableAssets.filter(
        (a) => a.id !== 'pack-img-brain-alt' && !excludedAssetIds.includes(a.id)
      ),
    [selectableAssets, excludedAssetIds]
  );

  const [jsonText, setJsonText] = useState<string>(() => {
    if (project.directorPlanJson?.trim()) return project.directorPlanJson;
    const initial = buildDirectorPlan({
      courseArea: 'web-development',
      topic: TECHMAN_COURSES[3].defaultTopic,
      stylePreset: project.stylePreset,
      transition: 'circle-wipe',
      contentSceneCount: 4,
      ctaKeyword: TECHMAN_COURSES[3].defaultKeyword,
      availableAssets: getSelectableDirectorAssets(project.assets),
      containsRealisticAi: false,
      musicStyle: 'pulse-minimal',
    });
    return JSON.stringify(initial, null, 2);
  });

  const buildCurrentInput = (overrides?: Partial<DirectorBuildInput>): DirectorBuildInput => ({
    courseArea,
    topic,
    stylePreset,
    referenceNote,
    transition,
    contentSceneCount,
    ctaKeyword,
    availableAssets: includedAssets,
    voiceStartTimings: parseVoiceTimingInput(voiceTimingText),
    containsRealisticAi,
    musicStyle,
    ...overrides,
  });

  const handleSelectCourse = (id: TechmanCourseId) => {
    setCourseArea(id);
    if (id !== 'custom') {
      const bp = getCourseBlueprint(id);
      setTopic(bp.defaultTopic);
      setCtaKeyword(bp.defaultKeyword);
      const next = buildDirectorPlan(
        buildCurrentInput({
          courseArea: id,
          topic: bp.defaultTopic,
          ctaKeyword: bp.defaultKeyword,
        })
      );
      setJsonText(JSON.stringify(next, null, 2));
    }
  };

  const handleBuildStructuredJson = (overrides?: Partial<DirectorBuildInput>) => {
    const built = buildDirectorPlan(buildCurrentInput(overrides));
    setJsonText(JSON.stringify(built, null, 2));
    onStatusMessage(
      `Generated Techman College Director JSON (${built.scenes.length} scenes · ${built.format.duration_sec.toFixed(1)} s).`
    );
  };

  const handleDraftWithAi = async () => {
    const input = buildCurrentInput();
    if (input.topic.trim().length < 3) {
      onStatusMessage('Enter a topic with at least 3 characters before drafting with AI.', 'error');
      return;
    }
    setIsDraftingAi(true);
    try {
      const preset = STYLE_PRESET_LIST.find((p) => p.id === input.stylePreset);
      const courseLabel =
        input.courseArea === 'custom' ? 'Custom topic' : getCourseBlueprint(input.courseArea).label;
      const response = await fetch('/api/director-plan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          courseLabel,
          topic: input.topic,
          styleName: preset?.name ?? 'Dark + Lime',
          referenceNote: input.referenceNote,
          ctaKeyword: input.ctaKeyword,
          contentSceneCount: input.contentSceneCount,
          availableAssets: input.availableAssets.map((a) => ({ name: a.name, tag: a.tag })),
          voiceStartTimings: input.voiceStartTimings,
        }),
      });
      const payload = (await response.json()) as {
        plan?: RawAiDirectorPayload;
        error?: string;
      };
      if (!response.ok || !payload.plan) {
        onStatusMessage(
          payload.error || 'AI Director request failed. Check your connection or use Build Director JSON.',
          'error'
        );
        return;
      }
      const normalized = normalizeAiDirectorPayload(payload.plan, input);
      setJsonText(JSON.stringify(normalized, null, 2));
      onStatusMessage(
        `Drafted verified Techman College Director JSON (${normalized.scenes.length} scenes · ${normalized.format.duration_sec.toFixed(1)} s).`
      );
    } catch (err) {
      onStatusMessage(
        err instanceof Error ? err.message : 'Unable to reach AI Director route.',
        'error'
      );
    } finally {
      setIsDraftingAi(false);
    }
  };

  const handlePullVoiceTimings = () => {
    if (!project.voice || project.voice.mappings.length === 0) {
      onStatusMessage('Upload or record audio in Voice first to import line start seconds.', 'error');
      return;
    }
    const starts = project.voice.mappings.map((m) => m.speechStartSec.toFixed(2)).join(', ');
    setVoiceTimingText(starts);
    const parsed = parseVoiceTimingInput(starts);
    const built = buildDirectorPlan(buildCurrentInput({ voiceStartTimings: parsed }));
    setJsonText(JSON.stringify(built, null, 2));
    onStatusMessage(`Synced Director scene starts to ${parsed.length} voice-over timings.`);
  };

  const parsedState = useMemo(() => {
    try {
      const parsed = JSON.parse(jsonText) as DirectorReelPlan;
      if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.scenes)) {
        return { plan: null, error: 'JSON must be a Director plan object containing a scenes array.' };
      }
      return { plan: parsed, error: null };
    } catch (err) {
      return {
        plan: null,
        error: err instanceof Error ? `Invalid JSON: ${err.message}` : 'Invalid JSON syntax.',
      };
    }
  }, [jsonText]);

  const ruleChecks = useMemo(() => {
    if (!parsedState.plan) return [];
    return validateDirectorPlan(
      parsedState.plan,
      includedAssets.map((a) => a.name)
    );
  }, [parsedState.plan, includedAssets]);

  const passedCount = ruleChecks.filter((c) => c.passed).length;

  const handleCopyJson = async () => {
    try {
      await navigator.clipboard.writeText(jsonText);
      setCopied(true);
      onStatusMessage('Copied Director JSON to clipboard.');
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      onStatusMessage('Clipboard copy was blocked. Select the JSON box to copy manually.', 'error');
    }
  };

  const handleDownloadJson = () => {
    const blob = new Blob([jsonText], { type: 'application/json;charset=utf-8' });
    const name = slugifyFilename(parsedState.plan?.topic || topic || 'techman-reel');
    downloadBlob(blob, `techman-director-${name}.json`);
    onStatusMessage('Downloaded Director JSON file.');
  };

  const handleSelectReferenceStyle = (style: (typeof CREATOR_REFERENCE_STYLES)[number]) => {
    setStylePreset(style.id);
    setTransition(style.defaultTransition === 'whoosh' ? 'whoosh' : 'circle-wipe');
    const built = buildDirectorPlan(
      buildCurrentInput({
        stylePreset: style.id,
        transition: style.defaultTransition === 'whoosh' ? 'whoosh' : 'circle-wipe',
        referenceNote: `${style.name}: ${style.tagline} (style only, no copied logos).`,
        availableAssets: includedAssets.filter((a) => a.kind === 'image'),
      })
    );
    setReferenceNote(`${style.name}: ${style.tagline} (style only).`);
    setJsonText(JSON.stringify(built, null, 2));
    onStatusMessage(`Selected "${style.name}" motion preset (${style.defaultTransition} transition).`);
  };

  const handleApply = () => {
    if (!parsedState.plan) {
      onStatusMessage(parsedState.error || 'Fix JSON syntax before applying to Timeline.', 'error');
      return;
    }
    onApplyDirectorPlan(parsedState.plan, { autoPairCutouts: autoPairOnApply });
  };

  const parsedTimingsCount = parseVoiceTimingInput(voiceTimingText).length;
  const requiredSceneCount = contentSceneCount + 2;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 border-b border-white/10 pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#C6FF3D]">
            TECHMAN COLLEGE · TAMIL REELS DIRECTOR
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-[#F5F6F3] sm:text-3xl">
            Video director JSON
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm text-[#A1A6B3]">
            Generates schema-validated 9:16 JSON (24 to 35 s) with Tamil plus English tech phrasing, word-by-word blur pop timings, circle-wipe or whoosh cues, SFX hits, missing real-asset lists, and a 5-hashtag caption.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {project.assets.length < 19 && (
            <button
              type="button"
              onClick={onLoadCreatorPack}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-lg border border-white/18 bg-[#111317] px-3.5 py-2 text-xs font-semibold text-[#F5F6F3] hover:border-[#C6FF3D] hover:text-[#C6FF3D] cursor-pointer whitespace-nowrap"
            >
              <PackagePlus className="h-3.5 w-3.5" aria-hidden="true" />
              Load 19-file pack
            </button>
          )}
          <button
            type="button"
            data-testid="director-apply-btn"
            disabled={!parsedState.plan}
            onClick={handleApply}
            className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-lg bg-[#C6FF3D] px-4 py-2 text-xs font-bold text-[#090A0C] hover:bg-[#D5FF6B] disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer whitespace-nowrap"
          >
            Apply to Timeline
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* 5 Uploaded Reference Motion Style Strip */}
      <section data-testid="director-ref-styles" className="space-y-2.5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-[#C5C9D3]">
            Uploaded reference motion styles (hover to preview)
          </h2>
          <label className="inline-flex items-center gap-2 text-xs text-[#C5C9D3] cursor-pointer">
            <input
              type="checkbox"
              data-testid="director-autopair-toggle"
              checked={autoPairOnApply}
              onChange={(e) => setAutoPairOnApply(e.target.checked)}
              className="accent-[#C6FF3D]"
            />
            Auto-pair transparent cutouts on Apply
          </label>
        </div>
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
          {CREATOR_REFERENCE_STYLES.map((style) => {
            const active = stylePreset === style.id;
            return (
              <button
                key={style.id}
                type="button"
                data-testid={`director-ref-style-${style.id}`}
                onClick={() => handleSelectReferenceStyle(style)}
                onMouseEnter={(e) => {
                  const vid = e.currentTarget.querySelector('video');
                  if (vid) void vid.play().catch(() => undefined);
                }}
                onMouseLeave={(e) => {
                  const vid = e.currentTarget.querySelector('video');
                  if (vid) {
                    vid.pause();
                    vid.currentTime = 0.4;
                  }
                }}
                className={`group overflow-hidden rounded-xl border text-left transition-colors cursor-pointer ${
                  active
                    ? 'border-[#C6FF3D] bg-[#182012]'
                    : 'border-white/10 bg-[#111317] hover:border-white/30'
                }`}
              >
                <div className="relative aspect-[16/10] w-full overflow-hidden bg-[#07080A]">
                  <video
                    src={style.videoUrl}
                    muted
                    loop
                    playsInline
                    preload="metadata"
                    className="h-full w-full object-cover opacity-90 transition-transform duration-300 group-hover:scale-105"
                  />
                  <div className="absolute inset-x-0 bottom-0 flex gap-0.5 p-1.5 bg-gradient-to-t from-black/80 to-transparent">
                    {style.swatches.map((hex, i) => (
                      <span
                        key={i}
                        style={{ backgroundColor: hex }}
                        className="h-1.5 flex-1 rounded-xs"
                      />
                    ))}
                  </div>
                </div>
                <div className="p-2.5 space-y-0.5">
                  <p className="truncate text-xs font-semibold text-[#F5F6F3]">{style.name}</p>
                  <p className="truncate text-[10px] text-[#9CA3AF]">{style.tagline}</p>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12 items-start">
        {/* Director Brief Inputs */}
        <div className="xl:col-span-5 space-y-5">
          <section className="rounded-xl border border-white/10 bg-[#111317] p-5 space-y-4">
            <div className="space-y-2">
              <span className="text-xs font-semibold text-[#F5F6F3]">Course track</span>
              <div className="flex flex-wrap gap-1.5">
                {TECHMAN_COURSES.map((course) => {
                  const active = courseArea === course.id;
                  return (
                    <button
                      key={course.id}
                      type="button"
                      data-testid={`director-course-${course.id}`}
                      onClick={() => handleSelectCourse(course.id)}
                      className={`min-h-[34px] rounded-md border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                        active
                          ? 'border-[#C6FF3D] bg-[#C6FF3D] text-[#090A0C] font-bold'
                          : 'border-white/12 bg-[#090A0C] text-[#C5C9D3] hover:border-white/30 hover:text-white'
                      }`}
                    >
                      {course.label}
                    </button>
                  );
                })}
                <button
                  type="button"
                  data-testid="director-course-custom"
                  onClick={() => handleSelectCourse('custom')}
                  className={`min-h-[34px] rounded-md border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    courseArea === 'custom'
                      ? 'border-[#C6FF3D] bg-[#C6FF3D] text-[#090A0C] font-bold'
                      : 'border-white/12 bg-[#090A0C] text-[#C5C9D3] hover:border-white/30 hover:text-white'
                  }`}
                >
                  Custom
                </button>
              </div>
            </div>

            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-[#F5F6F3]">Topic</span>
              <GuardedInput
                type="text"
                data-testid="director-topic-input"
                value={topic}
                onChangeValue={setTopic}
                onEmojiRejected={onEmojiRejected}
                placeholder="Example: Business Website உருவாக்கும் படிகள்"
                className="w-full min-h-[40px] rounded-lg border border-white/12 bg-[#090A0C] px-3 py-2 text-sm text-[#F5F6F3] focus:border-[#C6FF3D] focus:outline-none"
              />
            </label>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="block space-y-1.5">
                <span className="text-xs font-semibold text-[#F5F6F3]">Comment keyword</span>
                <GuardedInput
                  type="text"
                  data-testid="director-keyword-input"
                  value={ctaKeyword}
                  onChangeValue={(v) => setCtaKeyword(sanitizeCtaKeyword(v))}
                  onEmojiRejected={onEmojiRejected}
                  placeholder="WEB"
                  className="w-full min-h-[38px] rounded-lg border border-white/12 bg-[#090A0C] px-3 py-1.5 font-mono text-xs uppercase text-[#C6FF3D] focus:border-[#C6FF3D] focus:outline-none"
                />
              </label>

              <label className="block space-y-1.5">
                <span className="text-xs font-semibold text-[#F5F6F3]">Content scenes (3-5)</span>
                <select
                  data-testid="director-scene-count"
                  value={contentSceneCount}
                  onChange={(e) => {
                    const next = Number(e.target.value) as 3 | 4 | 5;
                    setContentSceneCount(next);
                  }}
                  className="w-full min-h-[38px] rounded-lg border border-white/12 bg-[#090A0C] px-2.5 text-xs text-[#F5F6F3] focus:border-[#C6FF3D] focus:outline-none"
                >
                  <option value={3}>3 content beats (24.0 s total)</option>
                  <option value={4}>4 content beats (27.7 s total)</option>
                  <option value={5}>5 content beats (30.5 s total)</option>
                </select>
              </label>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="block space-y-1.5">
                <span className="text-xs font-semibold text-[#F5F6F3]">Reference style</span>
                <select
                  data-testid="director-style-select"
                  value={stylePreset}
                  onChange={(e) => setStylePreset(e.target.value as StylePresetId)}
                  className="w-full min-h-[38px] rounded-lg border border-white/12 bg-[#090A0C] px-2.5 text-xs text-[#F5F6F3] focus:border-[#C6FF3D] focus:outline-none"
                >
                  {STYLE_PRESET_LIST.map((preset) => (
                    <option key={preset.id} value={preset.id}>
                      {preset.name}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1.5">
                <span className="text-xs font-semibold text-[#F5F6F3]">Quiet music bed</span>
                <select
                  value={musicStyle}
                  onChange={(e) =>
                    setMusicStyle(e.target.value as Exclude<MusicStyleId, 'none' | 'uploaded'>)
                  }
                  className="w-full min-h-[38px] rounded-lg border border-white/12 bg-[#090A0C] px-2.5 text-xs text-[#F5F6F3] focus:border-[#C6FF3D] focus:outline-none"
                >
                  {MUSIC_OPTIONS.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="space-y-1.5">
              <span className="text-xs font-semibold text-[#F5F6F3]">Scene transition</span>
              <div className="grid grid-cols-2 gap-2">
                {TRANSITION_OPTIONS.map((opt) => {
                  const active = transition === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      data-testid={`director-transition-${opt.id}`}
                      onClick={() => setTransition(opt.id)}
                      className={`rounded-lg border px-3 py-2 text-left transition-colors cursor-pointer ${
                        active
                          ? 'border-[#C6FF3D] bg-[#182012] text-[#F5F6F3]'
                          : 'border-white/12 bg-[#090A0C] text-[#A1A6B3] hover:text-white'
                      }`}
                    >
                      <p className="text-xs font-semibold">{opt.label}</p>
                      <p className="mt-0.5 text-[11px] text-[#8E95A4]">{opt.note}</p>
                    </button>
                  );
                })}
              </div>
            </div>

            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-[#F5F6F3]">
                Style reference note (optional)
              </span>
              <GuardedInput
                type="text"
                value={referenceNote}
                onChangeValue={setReferenceNote}
                onEmojiRejected={onEmojiRejected}
                placeholder="Palette & shapes only — never copy logos or characters"
                className="w-full min-h-[38px] rounded-lg border border-white/12 bg-[#090A0C] px-3 py-1.5 text-xs text-[#F5F6F3] focus:border-[#C6FF3D] focus:outline-none"
              />
            </label>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#F5F6F3]">
                  Voice-over line start seconds (optional)
                </span>
                {project.voice && (
                  <button
                    type="button"
                    onClick={handlePullVoiceTimings}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#C6FF3D] hover:underline cursor-pointer"
                  >
                    <Mic className="h-3 w-3" aria-hidden="true" />
                    Load from Voice track
                  </button>
                )}
              </div>
              <GuardedInput
                type="text"
                data-testid="director-voice-timings-input"
                value={voiceTimingText}
                onChangeValue={setVoiceTimingText}
                onEmojiRejected={onEmojiRejected}
                placeholder={`Comma-separated (${requiredSceneCount} values), e.g. 0, 3.5, 8.2, 13.0, 17.8, 22.6`}
                className="w-full min-h-[38px] rounded-lg border border-white/12 bg-[#090A0C] px-3 py-1.5 font-mono text-xs text-[#F5F6F3] focus:border-[#C6FF3D] focus:outline-none"
              />
              {parsedTimingsCount > 0 && parsedTimingsCount < requiredSceneCount && (
                <p className="text-[11px] text-amber-300">
                  Provide {requiredSceneCount} start seconds (1 hook + {contentSceneCount} beats + 1 CTA); currently {parsedTimingsCount}.
                </p>
              )}
            </div>

            <div className="space-y-2 border-t border-white/10 pt-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#F5F6F3]">
                  Available real assets ({includedAssets.length})
                </span>
                <div className="flex items-center gap-2">
                  <div className="inline-flex rounded-md border border-white/12 bg-[#090A0C] p-0.5 text-[10px]">
                    <button
                      type="button"
                      onClick={() => setAssetTab('images')}
                      className={`rounded px-2 py-0.5 font-semibold cursor-pointer ${
                        assetTab === 'images' ? 'bg-[#C6FF3D] text-[#090A0C]' : 'text-[#9CA3AF]'
                      }`}
                    >
                      Images ({selectableAssets.filter((a) => a.kind === 'image').length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setAssetTab('videos')}
                      className={`rounded px-2 py-0.5 font-semibold cursor-pointer ${
                        assetTab === 'videos' ? 'bg-[#C6FF3D] text-[#090A0C]' : 'text-[#9CA3AF]'
                      }`}
                    >
                      Videos ({selectableAssets.filter((a) => a.kind === 'video').length})
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={onGoToLibrary}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#C6FF3D] hover:underline cursor-pointer"
                  >
                    <ImageIcon className="h-3 w-3" aria-hidden="true" />
                    Library
                  </button>
                </div>
              </div>
              {filteredSelectable.length === 0 ? (
                <p className="text-xs text-[#8E95A4]">
                  No {assetTab} loaded yet. Scenes use bold kinetic typography and populate{' '}
                  <span className="font-mono text-[#D5D9E2]">missing_assets</span> honestly.
                </p>
              ) : (
                <div className="max-h-40 space-y-1.5 overflow-y-auto pr-1">
                  {filteredSelectable.map((asset) => {
                    const meta = assetById.get(asset.id);
                    const checked = !excludedAssetIds.includes(asset.id);
                    return (
                      <label
                        key={asset.id}
                        className="flex items-center justify-between gap-2 rounded-md border border-white/10 bg-[#090A0C] px-2 py-1.5 text-xs cursor-pointer"
                      >
                        <span className="inline-flex min-w-0 items-center gap-2">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              setExcludedAssetIds((prev) =>
                                prev.includes(asset.id)
                                  ? prev.filter((id) => id !== asset.id)
                                  : [...prev, asset.id]
                              )
                            }
                            className="accent-[#C6FF3D]"
                          />
                          {asset.kind === 'video' ? (
                            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded bg-[#181B21]">
                              <Film className="h-3.5 w-3.5 text-[#C6FF3D]" aria-hidden="true" />
                            </span>
                          ) : (
                            <img
                              src={meta?.thumbnailDataUrl || meta?.sourceUrl || ''}
                              alt=""
                              referrerPolicy="no-referrer"
                              className="h-7 w-7 shrink-0 rounded bg-[#181B21] object-cover"
                            />
                          )}
                          <span className="truncate text-[#E5E7EB]">{asset.name}</span>
                        </span>
                        <span className="shrink-0 font-mono text-[10px] text-[#8E95A4]">
                          {meta?.bgKeyMode && meta.bgKeyMode !== 'none'
                            ? `key:${meta.bgKeyMode}`
                            : asset.tag}
                        </span>
                      </label>
                    );
                  })}
                </div>
              )}
              {unmaskedPosterCount > 0 && (
                <p className="text-[11px] text-amber-300">
                  {unmaskedPosterCount} dated poster{unmaskedPosterCount === 1 ? '' : 's'} excluded until masked in Library.
                </p>
              )}
            </div>

            <label className="flex items-start gap-2.5 rounded-lg border border-white/10 bg-[#090A0C] p-3 text-xs text-[#D5D9E2] cursor-pointer">
              <input
                type="checkbox"
                data-testid="director-ai-label-toggle"
                checked={containsRealisticAi}
                onChange={(e) => {
                  const checked = e.target.checked;
                  setContainsRealisticAi(checked);
                  handleBuildStructuredJson({ containsRealisticAi: checked });
                }}
                className="mt-0.5 accent-[#C6FF3D]"
              />
              <span>
                This reel includes AI-generated people or realistic AI content (adds the Instagram AI label reminder).
              </span>
            </label>

            <div className="flex flex-col gap-2 pt-1 sm:flex-row">
              <button
                type="button"
                data-testid="director-build-btn"
                onClick={() => handleBuildStructuredJson()}
                className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-2 rounded-lg bg-[#C6FF3D] px-3.5 py-2 text-xs font-bold text-[#090A0C] hover:bg-[#D5FF6B] cursor-pointer whitespace-nowrap"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                Build Director JSON
              </button>
              <button
                type="button"
                data-testid="director-ai-draft-btn"
                disabled={isDraftingAi}
                onClick={() => void handleDraftWithAi()}
                className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-2 rounded-lg border border-white/18 bg-[#090A0C] px-3.5 py-2 text-xs font-semibold text-[#F5F6F3] hover:border-[#C6FF3D] hover:text-[#C6FF3D] disabled:opacity-50 cursor-pointer whitespace-nowrap"
              >
                {isDraftingAi ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                {isDraftingAi ? 'Drafting...' : 'Draft fresh with AI'}
              </button>
            </div>
          </section>

          {/* Missing Real Assets Checklist */}
          <section
            data-testid="director-missing-assets"
            className="rounded-xl border border-white/10 bg-[#111317] p-5 space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-[#F5F6F3]">
                Missing real assets ({parsedState.plan?.missing_assets?.length ?? 0})
              </h2>
              <button
                type="button"
                onClick={onGoToLibrary}
                className="text-xs font-semibold text-[#C6FF3D] hover:underline cursor-pointer"
              >
                Upload photos
              </button>
            </div>
            {!parsedState.plan || parsedState.plan.missing_assets.length === 0 ? (
              <p className="text-xs text-[#9CA3AF]">
                Every scene is assigned a real uploaded asset from your Library.
              </p>
            ) : (
              <ul className="divide-y divide-white/8 text-xs">
                {parsedState.plan.missing_assets.map((item, idx) => (
                  <li key={`${item.scene_index}-${idx}`} className="py-2.5 first:pt-0 last:pb-0">
                    <p className="font-medium text-[#F5F6F3]">
                      <span className="font-mono text-[#C6FF3D] mr-1.5">
                        S{String(item.scene_index).padStart(2, '0')}
                      </span>
                      {item.needed}
                    </p>
                    <p className="mt-0.5 text-[11px] text-[#8E95A4]">{item.reason}</p>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        {/* Strict Valid JSON Output + 13-Rule Verification Table */}
        <div className="xl:col-span-7 space-y-5">
          {parsedState.plan?.contains_realistic_ai_content && (
            <div
              role="alert"
              data-testid="director-ai-label-banner"
              className="flex items-start gap-2.5 rounded-xl border border-amber-400/40 bg-amber-500/10 px-4 py-3 text-xs text-amber-100"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" aria-hidden="true" />
              <span>{parsedState.plan.ai_label_reminder || TECHMAN_AI_LABEL_REMINDER}</span>
            </div>
          )}

          <section className="rounded-xl border border-white/10 bg-[#111317] p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Clapperboard className="h-4 w-4 text-[#C6FF3D]" aria-hidden="true" />
                <h2 className="text-sm font-semibold text-[#F5F6F3]">Director JSON output</h2>
                {parsedState.plan && (
                  <span className="font-mono text-[11px] text-[#9CA3AF] tabular-nums">
                    {parsedState.plan.format.width}×{parsedState.plan.format.height} ·{' '}
                    {parsedState.plan.format.duration_sec.toFixed(1)}s ·{' '}
                    {parsedState.plan.voice_over.estimated_wps.toFixed(1)} wps
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleCopyJson()}
                  className="inline-flex min-h-[34px] items-center gap-1.5 rounded-md border border-white/15 px-2.5 py-1 text-xs font-medium text-[#E5E7EB] hover:border-[#C6FF3D] hover:text-[#C6FF3D] cursor-pointer whitespace-nowrap"
                >
                  {copied ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-[#C6FF3D]" aria-hidden="true" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      Copy JSON
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={handleDownloadJson}
                  className="inline-flex min-h-[34px] items-center gap-1.5 rounded-md border border-white/15 px-2.5 py-1 text-xs font-medium text-[#E5E7EB] hover:border-white/35 hover:text-white cursor-pointer whitespace-nowrap"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  Download
                </button>
              </div>
            </div>

            {parsedState.error && (
              <p role="alert" className="rounded-lg border border-red-400/40 bg-red-500/10 px-3 py-2 text-xs text-red-200">
                {parsedState.error}
              </p>
            )}

            <GuardedTextarea
              aria-label="Director JSON output"
              data-testid="director-json-output"
              spellCheck={false}
              rows={20}
              value={jsonText}
              onChangeValue={setJsonText}
              onEmojiRejected={onEmojiRejected}
              className="w-full rounded-lg border border-white/12 bg-[#07080A] p-3.5 font-mono text-[11px] leading-relaxed text-[#E5E7EB] focus:border-[#C6FF3D] focus:outline-none"
            />
          </section>

          {/* Compact Director Rule Checks */}
          <section
            data-testid="director-rule-checks"
            className="rounded-xl border border-white/10 bg-[#111317] p-5 space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-[#F5F6F3]">Director rule check</h2>
              <span
                className={`font-mono text-xs tabular-nums ${
                  parsedState.plan && passedCount === ruleChecks.length
                    ? 'text-[#C6FF3D]'
                    : 'text-amber-300'
                }`}
              >
                {parsedState.plan ? `${passedCount} / ${ruleChecks.length} passed` : 'Invalid JSON'}
              </span>
            </div>
            {parsedState.plan && (
              <div className="grid grid-cols-1 gap-x-6 gap-y-2 sm:grid-cols-2">
                {ruleChecks.map((check) => (
                  <div
                    key={check.id}
                    className="flex items-start justify-between gap-2 border-b border-white/6 py-1.5 text-xs"
                  >
                    <span className="inline-flex items-start gap-2 min-w-0">
                      {check.passed ? (
                        <CheckCircle2
                          className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#C6FF3D]"
                          aria-hidden="true"
                        />
                      ) : (
                        <AlertTriangle
                          className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-300"
                          aria-hidden="true"
                        />
                      )}
                      <span className="font-medium text-[#E5E7EB]">{check.label}</span>
                    </span>
                    <span className="text-right font-mono text-[10px] leading-snug text-[#8E95A4] shrink-0 max-w-[185px]">
                      {check.detail}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
