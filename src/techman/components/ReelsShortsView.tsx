import { useState } from 'react';
import { Film, FolderPlus, Layers, Scissors } from 'lucide-react';
import { REFERENCE_VIDEOS } from '../../data/referenceVideos';
import { ReelMakerStudio } from '../../reelMaker/components/ReelMakerStudio';
import { REEL_TEMPLATE_CATEGORIES, STUDIO_MEDIA_ASSETS } from '../data';
import type { ShortTemplateCategory, StudioProject } from '../types';
import { MotionCanvasStage } from './MotionCanvasStage';

interface ReelsShortsViewProps {
  onSaveAsProject: (project: StudioProject) => void;
  onSendToEditor: (project: StudioProject) => void;
  onNotify: (msg: string, tone?: 'info' | 'error') => void;
}

export function ReelsShortsView({
  onSaveAsProject,
  onSendToEditor,
}: ReelsShortsViewProps) {
  const [mode, setMode] = useState<'templates' | 'kinetic-studio'>('templates');
  const [categoryId, setCategoryId] = useState<ShortTemplateCategory>('instagram-reels');

  const activeTemplate =
    REEL_TEMPLATE_CATEGORIES.find((t) => t.id === categoryId) ?? REEL_TEMPLATE_CATEGORIES[0];

  const [headline, setHeadline] = useState(activeTemplate.sampleHeadline);
  const [hookText, setHookText] = useState(activeTemplate.sampleHook);
  const [bodyText, setBodyText] = useState(activeTemplate.sampleBody);
  const [ctaText, setCtaText] = useState(activeTemplate.sampleCta);

  const selectTemplate = (tpl: (typeof REEL_TEMPLATE_CATEGORIES)[number]) => {
    setCategoryId(tpl.id);
    setHeadline(tpl.sampleHeadline);
    setHookText(tpl.sampleHook);
    setBodyText(tpl.sampleBody);
    setCtaText(tpl.sampleCta);
  };

  const toShortProject = (): StudioProject => {
    const now = new Date().toISOString();
    return {
      id: `proj-short-${Date.now()}`,
      name: `${activeTemplate.name} · ${hookText.slice(0, 26)}`,
      category: activeTemplate.name,
      aspectRatio: '9:16',
      durationSec: 12,
      thumbnailUrl: STUDIO_MEDIA_ASSETS.heroBackdrop,
      mood: 'Dark Dramatic',
      musicTrack: 'Cinematic Pulse',
      musicVolumePct: 20,
      voiceLanguage: 'tamil',
      voiceGender: 'male',
      voiceSpeed: 1,
      createdAt: now,
      updatedAt: now,
      scenes: [
        {
          id: 'rs-1',
          index: 1,
          title: 'Hook',
          narration: hookText,
          visualPrompt: 'Bold vertical opening frame',
          imagePrompt: hookText,
          videoPrompt: 'Fast push in',
          durationSec: 3,
          trimStartSec: 0,
          trimEndSec: 3,
          transition: 'Cut',
          effect: 'Vignette',
          mediaUrl: STUDIO_MEDIA_ASSETS.heroBackdrop,
          overlayText: hookText,
        },
        {
          id: 'rs-2',
          index: 2,
          title: 'Core Point',
          narration: `${headline}. ${bodyText}`,
          visualPrompt: 'Vertical feature demonstration',
          imagePrompt: headline,
          videoPrompt: 'Parallax drift',
          durationSec: 6,
          trimStartSec: 0,
          trimEndSec: 6,
          transition: 'Slide Left',
          effect: 'Vignette',
          mediaUrl: STUDIO_MEDIA_ASSETS.cyberWorkstation,
          overlayText: headline,
        },
        {
          id: 'rs-3',
          index: 3,
          title: 'Call to Action',
          narration: ctaText,
          visualPrompt: 'Clean closing CTA card',
          imagePrompt: ctaText,
          videoPrompt: 'Hold frame',
          durationSec: 3,
          trimStartSec: 0,
          trimEndSec: 3,
          transition: 'Zoom Reveal',
          effect: 'Cinema Letterbox',
          mediaUrl: STUDIO_MEDIA_ASSETS.avatarMale,
          overlayText: ctaText,
        },
      ],
      subtitles: [
        { id: 'rs-sub-1', startSec: 0, endSec: 3, text: hookText },
        { id: 'rs-sub-2', startSec: 3, endSec: 9, text: bodyText },
        { id: 'rs-sub-3', startSec: 9, endSec: 12, text: ctaText },
      ],
      overlays: [],
    };
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold text-[#3B82F6]">Vertical Social Suite</p>
          <h1 className="text-2xl font-bold text-white">Reels &amp; Shorts Creator</h1>
          <p className="text-sm text-white/60">
            Customize vertical 9:16 templates or launch the full Kinetic Reel Studio with Tamil/Tanglish waveform sync and 30 fps MP4 export.
          </p>
        </div>

        <div className="inline-flex rounded-xl border border-white/12 bg-[#17181C] p-1 shrink-0">
          <button
            type="button"
            onClick={() => setMode('templates')}
            className={`rounded-lg px-3.5 py-2 text-xs font-semibold cursor-pointer whitespace-nowrap ${
              mode === 'templates' ? 'bg-[#3B82F6] text-white' : 'text-white/65 hover:text-white'
            }`}
          >
            Platform Templates (6)
          </button>
          <button
            type="button"
            onClick={() => setMode('kinetic-studio')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold cursor-pointer whitespace-nowrap ${
              mode === 'kinetic-studio' ? 'bg-[#7C3AED] text-white' : 'text-white/65 hover:text-white'
            }`}
          >
            <Layers className="h-3.5 w-3.5" />
            <span>Full Kinetic Reel Studio</span>
          </button>
        </div>
      </div>

      {mode === 'kinetic-studio' ? (
        <div className="overflow-hidden rounded-2xl border border-white/10">
          <ReelMakerStudio referenceVideos={REFERENCE_VIDEOS} incomingDayDraft={null} />
        </div>
      ) : (
        <div className="space-y-6">
          {/* 6 Template Category Cards */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {REEL_TEMPLATE_CATEGORIES.map((tpl) => {
              const active = tpl.id === categoryId;
              return (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => selectTemplate(tpl)}
                  className={`rounded-xl border p-3.5 text-left transition-colors cursor-pointer ${
                    active
                      ? 'border-[#3B82F6] bg-[#3B82F6]/14 text-white'
                      : 'border-white/10 bg-[#17181C] text-white/75 hover:border-white/25 hover:text-white'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className="h-2.5 w-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: tpl.accentHex }}
                      aria-hidden="true"
                    />
                    <span className="font-mono text-[10px] text-white/50">9:16</span>
                  </div>
                  <p className="mt-2 text-xs font-semibold">{tpl.name}</p>
                  <p className="mt-0.5 text-[11px] text-white/50">{tpl.durationLabel}</p>
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
            <section className="techman-glass rounded-2xl p-5 sm:p-6 xl:col-span-6 space-y-4">
              <div className="flex items-center justify-between border-b border-white/8 pb-3">
                <div className="flex items-center gap-2">
                  <Film className="h-4 w-4 text-[#3B82F6]" />
                  <h2 className="text-sm font-semibold text-white">{activeTemplate.name} Preset</h2>
                </div>
                <span className="font-mono text-xs text-white/55">{activeTemplate.durationLabel}</span>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs text-white/75">Opening Hook</label>
                <input
                  type="text"
                  value={hookText}
                  onChange={(e) => setHookText(e.target.value)}
                  className="w-full rounded-lg border border-white/12 bg-[#101114] px-3 py-2 text-xs text-white"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs text-white/75">Main Headline</label>
                <input
                  type="text"
                  value={headline}
                  onChange={(e) => setHeadline(e.target.value)}
                  className="w-full rounded-lg border border-white/12 bg-[#101114] px-3 py-2 text-xs text-white"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs text-white/75">Caption / Spoken Beat</label>
                <textarea
                  rows={3}
                  value={bodyText}
                  onChange={(e) => setBodyText(e.target.value)}
                  className="w-full rounded-lg border border-white/12 bg-[#101114] p-3 text-xs text-white"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs text-white/75">Closing CTA</label>
                <input
                  type="text"
                  value={ctaText}
                  onChange={(e) => setCtaText(e.target.value)}
                  className="w-full rounded-lg border border-white/12 bg-[#101114] px-3 py-2 text-xs text-white"
                />
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => onSaveAsProject(toShortProject())}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 bg-white/6 px-4 py-2 text-xs font-semibold text-white hover:bg-white/12 cursor-pointer"
                >
                  <FolderPlus className="h-3.5 w-3.5" />
                  <span>Save Template Project</span>
                </button>
                <button
                  type="button"
                  onClick={() => onSendToEditor(toShortProject())}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#3B82F6] px-4 py-2 text-xs font-semibold text-white hover:bg-[#2563EB] cursor-pointer"
                >
                  <Scissors className="h-3.5 w-3.5" />
                  <span>Edit &amp; Export 9:16</span>
                </button>
              </div>
            </section>

            <section className="techman-surface rounded-2xl p-5 sm:p-6 xl:col-span-6">
              <MotionCanvasStage
                aspectRatio="9:16"
                durationSec={12}
                scenes={toShortProject().scenes}
                subtitles={toShortProject().subtitles}
                isDemoPreview
                previewBadgeLabel={`Vertical 9:16 preview · ${activeTemplate.name}`}
              />
            </section>
          </div>
        </div>
      )}
    </div>
  );
}
